import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { User, Membership, Payment, WalletTxn, Withdrawal, FranchisePartner } from '../../models';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { getSettings } from '../../services/settings';
import { credit, debit, round2 } from '../../services/wallet';
import { franchiseNumbers, referralPaid } from '../../services/franchise';

// The franchise partner's own panel (a sub-admin): its dashboard, members, earnings, referral %, bank details and withdrawals.
const r = Router(); r.use(authenticate, requireRole('FRANCHISE'));
const bankSchema = z.object({ accountName: z.string().trim().min(2).max(80), bankName: z.string().trim().min(2).max(80), accountNumber: z.string().trim().regex(/^\d{6,20}$/, 'Enter a valid account number'),
  ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code (e.g. SBIN0001234)'), upiId: z.string().trim().max(60).optional() });

async function me(req: any, mustBeActive = true): Promise<any> {
  const f: any = await FranchisePartner.findOne({ user: req.user!.id }).lean();
  if (!f) throw new HttpError(404, 'Your franchise record was not found. Please contact the admin.');
  if (mustBeActive && f.status !== 'ACTIVE') throw new HttpError(403, 'Your franchise is not active right now. Please contact the admin.');
  return f;
}

r.get('/dashboard', wrap(async (req, res) => {
  const f = await me(req, false); const [nums, paid, recent]: any[] = await Promise.all([franchiseNumbers([f]), referralPaid(f._id), WalletTxn.find({ user: req.user!.id, type: 'FRANCHISE_COMMISSION' }).sort('-createdAt').limit(8).select('amount note createdAt').lean()]);
  const n = nums[String(f._id)];
  res.json({ partner: { name: f.name, code: f.code, status: f.status, city: f.city, commissionPercent: f.royaltyPercent, referralPercent: Math.min(f.referralPercent || 0, f.royaltyPercent || 0) }, ...n, referralPaid: paid, recent });
}));
r.get('/members', wrap(async (req, res) => {
  const f = await me(req); const users: any[] = await User.find({ franchise: f._id, role: 'MEMBER', deletedAt: null }).sort('-createdAt').limit(500).select('firstName lastName phone city createdAt referredBy').lean();
  const ids = users.map((u) => u._id);
  const [tops, ships]: any[] = await Promise.all([Payment.aggregate([{ $match: { user: { $in: ids }, status: 'APPROVED', purpose: 'WALLET_TOPUP' } }, { $group: { _id: '$user', t: { $sum: '$amount' }, n: { $sum: 1 } } }]), Membership.find({ user: { $in: ids } }).select('user tier status').lean()]);
  const byId = new Map(users.map((u) => [String(u._id), u]));
  res.json({ items: users.map((u) => { const t = tops.find((x: any) => String(x._id) === String(u._id)); const m = ships.find((x: any) => String(x.user) === String(u._id));
    return { id: u._id, name: `${u.firstName} ${u.lastName || ''}`.trim(), phone: u.phone, city: u.city, joinedAt: u.createdAt, topups: round2(t?.t || 0), topupCount: t?.n || 0, prime: m?.tier === 'PRIME' && m?.status === 'ACTIVE',
      referredBy: u.referredBy && byId.get(String(u.referredBy)) ? `${byId.get(String(u.referredBy)).firstName}` : null }; }) });
}));
r.get('/earnings', wrap(async (req, res) => {
  await me(req, false); res.json({ items: await WalletTxn.find({ user: req.user!.id }).sort('-createdAt').limit(200).select('direction type amount balanceAfter note createdAt').lean() });
}));
r.put('/referral-percent', validate(z.object({ percent: z.coerce.number().min(0).max(100) })), wrap(async (req, res) => {
  const f = await me(req); const p = round2(req.body.percent);
  if (p > (f.royaltyPercent || 0)) throw new HttpError(400, `The referral reward is paid out of your commission, so it cannot be more than your commission (${f.royaltyPercent}%).`);
  await FranchisePartner.updateOne({ _id: f._id }, { referralPercent: p });
  res.json({ message: p > 0 ? `Done. A member who directly invites a new member now earns ${p}% of the new member's first top-up, paid from your commission.` : 'Direct referral reward switched off.', percent: p });
}));
r.get('/withdrawals', wrap(async (req, res) => {
  await me(req, false); const uid = req.user!.id; const [u, items, nums]: any[] = await Promise.all([User.findById(uid).select('bank').lean(), Withdrawal.find({ user: uid }).sort('-createdAt').limit(100).select('-bank').lean(), (async () => franchiseNumbers([await me(req, false)]))()]);
  const n: any = Object.values(nums)[0]; res.json({ bank: u?.bank || null, min: (await getSettings()).withdrawMin || 100, available: n.wallet, earned: n.earned, withdrawn: n.withdrawn, pending: n.pendingWithdrawal, items });
}));
r.put('/bank', validate(bankSchema), wrap(async (req, res) => { await User.updateOne({ _id: req.user!.id }, { bank: req.body }); res.json({ message: 'Bank details saved.' }); }));
r.post('/withdrawals', validate(z.object({ amount: z.coerce.number() })), wrap(async (req, res) => {
  const f = await me(req); const uid = req.user!.id; const min = (await getSettings()).withdrawMin || 100; const amount = round2(req.body.amount);
  if (!Number.isFinite(amount) || amount < min) throw new HttpError(400, `The minimum withdrawal is Rs. ${min}`);
  const u: any = await User.findById(uid).select('bank').lean(); if (!u?.bank?.accountNumber || !u.bank.ifsc) throw new HttpError(400, 'Please save your bank details first.');
  if (await Withdrawal.exists({ user: uid, status: 'PENDING' })) throw new HttpError(409, 'You already have a withdrawal waiting for the admin. Please wait until it is paid.');
  await debit(uid, amount, 'WITHDRAWAL', 'Withdrawal requested (held until paid).'); // the whole franchise wallet is commission, so all of it can be withdrawn; debit() refuses more than the balance
  try { await Withdrawal.create({ user: uid, amount, bank: u.bank }); } catch (e) { await credit(uid, amount, 'WITHDRAWAL_REFUND', 'Withdrawal could not be created.'); throw e; }
  res.status(201).json({ message: `Withdrawal of Rs. ${amount} requested. The admin will pay it to your bank account.`, franchise: f.code });
}));
export default r;
