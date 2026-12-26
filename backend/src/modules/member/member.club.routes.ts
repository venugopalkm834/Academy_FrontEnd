import { Router } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { User, Payment, Wallet, WalletTxn, Withdrawal, Referral, Notification } from '../../models';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { getSettings } from '../../services/settings';
import { createOrder, fetchPayment, gatewayEnabled, gatewayKeyId, verifyCheckoutSignature } from '../../services/gateway';
import { settleGatewayPayment } from '../../services/settle';
import { onPaymentSubmitted } from '../../services/events';
import { credit, debit, pay, unpay, round2 } from '../../services/wallet';
import { ensureReferralCode } from '../../services/referral';

// Member side of: Wallet (top-up), Refer & Earn, Withdrawals. Courses, applications and interviews are in member.learning.routes.ts.
const r = Router(); r.use(authenticate, requireRole('MEMBER'));
const isId = (v: string) => /^[0-9a-f]{24}$/i.test(v);
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rnd = (n: number) => Array.from(crypto.randomBytes(n), (b: number) => ALPHABET[b % ALPHABET.length]).join('');
const tellAdmins = async (title: string, body: string) => { try { const a: any[] = await User.find({ role: 'ADMIN' }).select('_id').lean(); if (a.length) await Notification.insertMany(a.map((x) => ({ user: x._id, type: 'ADMIN', title, body }))); } catch (e: any) { console.error('Notification failed:', e.message); } };
const liveNow = (): any => ({ active: true, deletedAt: null, $and: [{ $or: [{ startsAt: null }, { startsAt: { $exists: false } }, { startsAt: { $lte: new Date() } }] }, { $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gte: new Date() } }] }] });

// ---- Wallet
r.get('/wallet', wrap(async (req, res) => {
  const uid = req.user!.id; const s = await getSettings();
  const [w, txns, pending]: any[] = await Promise.all([Wallet.findOne({ user: uid }).lean(), WalletTxn.find({ user: uid }).sort('-createdAt').limit(50).select('-key').lean(),
    Payment.find({ user: uid, purpose: 'WALLET_TOPUP', status: 'UNDER_REVIEW' }).sort('-createdAt').select('amount createdAt transactionId').lean()]);
  res.json({ balance: w?.balance || 0, benefit: w?.benefit || 0, topupMin: s.topupMin || 100, withdrawMin: s.withdrawMin || 100, txns, pending, gateway: { enabled: gatewayEnabled(), keyId: gatewayEnabled() ? gatewayKeyId() : undefined } });
}));
const parseAmount = (v: unknown, min: number): number => {
  const n = round2(Number(v));
  if (!Number.isFinite(n) || n < min) throw new HttpError(400, `The minimum top-up is Rs. ${min}`);
  if (n > 100000) throw new HttpError(400, 'The maximum top-up is Rs. 1,00,000');
  return n;
};
const topupMin = async () => (await getSettings()).topupMin || 100;
// Manual UPI / bank top-up: the admin verifies the screenshot, then the money is added.
r.post('/wallet/topup/manual', validate(z.object({ amount: z.coerce.number(), transactionId: z.string().trim().min(6, 'Enter the transaction / UTR ID').max(40), proofKey: z.string().regex(/^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/, 'Please upload your payment screenshot') })), wrap(async (req, res) => {
  const amount = parseAmount(req.body.amount, await topupMin());
  if ((await Payment.countDocuments({ user: req.user!.id, purpose: 'WALLET_TOPUP', status: 'UNDER_REVIEW' })) >= 3) throw new HttpError(409, 'You already have 3 top-ups waiting for verification. Please wait for the admin to verify them.');
  const p = await Payment.create({ user: req.user!.id, purpose: 'WALLET_TOPUP', amount, method: 'MANUAL', status: 'UNDER_REVIEW', transactionId: req.body.transactionId, proofKey: req.body.proofKey });
  await onPaymentSubmitted(p); res.status(201).json(p);
}));
// Online top-up (Razorpay): step 1 creates the order, step 2 verifies it. Money is added only after the gateway confirms.
r.post('/wallet/topup/checkout', validate(z.object({ amount: z.coerce.number() })), wrap(async (req, res) => {
  const amount = parseAmount(req.body.amount, await topupMin());
  if (!gatewayEnabled()) throw new HttpError(400, 'Online payment is not set up yet. Please use the manual UPI / bank option.');
  const payment: any = new Payment({ user: req.user!.id, purpose: 'WALLET_TOPUP', amount, method: 'GATEWAY', status: 'CREATED', transactionId: 'PENDING-' + crypto.randomUUID() });
  const order = await createOrder(amount, String(payment._id), { purpose: 'WALLET_TOPUP', user: String(req.user!.id) });
  payment.gatewayOrderId = order.id; payment.transactionId = order.id; await payment.save();
  const u: any = await User.findById(req.user!.id).select('firstName lastName email phone');
  res.json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId: gatewayKeyId(), planName: 'Wallet top-up', prefill: { name: [u.firstName, u.lastName].join(' ').trim(), email: u.email, contact: u.phone } });
}));
r.post('/wallet/topup/verify', validate(z.object({ razorpay_order_id: z.string(), razorpay_payment_id: z.string(), razorpay_signature: z.string() })), wrap(async (req, res) => {
  const { razorpay_order_id: orderId, razorpay_payment_id: payId, razorpay_signature: sig } = req.body;
  const p: any = await Payment.findOne({ gatewayOrderId: orderId, user: req.user!.id, purpose: 'WALLET_TOPUP' }); if (!p) throw new HttpError(404, 'Order not found');
  if (p.status === 'APPROVED') return res.json({ message: 'Top-up already confirmed.' });
  if (!verifyCheckoutSignature(orderId, payId, sig)) { await Payment.updateOne({ _id: p._id, status: 'CREATED' }, { status: 'FAILED' }); throw new HttpError(400, 'Payment verification failed.'); }
  const gp = await fetchPayment(payId);
  if (gp.order_id !== orderId || gp.status !== 'captured') throw new HttpError(402, 'Your payment is not confirmed yet. If money was deducted, it will be added to your wallet automatically within a few minutes.');
  const r2 = await settleGatewayPayment(orderId, payId, gp.amount); res.json({ message: r2.message || 'Top-up confirmed.' });
}));
// ---- Refer & Earn (direct referral only: you earn a % of the friend's first top-up; nothing from your friend's own referrals)
r.get('/referral', wrap(async (req, res) => {
  const uid = req.user!.id; const s = await getSettings(); const code = await ensureReferralCode(uid);
  const rows: any[] = await Referral.find({ referrer: uid }).sort('-createdAt').limit(200).populate('referred', 'firstName lastName phone').lean();
  const rewarded = rows.filter((x) => x.status === 'REWARDED');
  res.json({ enabled: s.referralEnabled !== false, code, percent: s.referralPercent ?? 5,
    stats: { invited: rows.length, rewarded: rewarded.length, pending: rows.length - rewarded.length, earned: round2(rewarded.reduce((a, x) => a + (x.reward || 0), 0)) },
    items: rows.map((x) => ({ name: [x.referred?.firstName, (x.referred?.lastName || '').charAt(0) && (x.referred?.lastName || '').charAt(0) + '.'].filter(Boolean).join(' ') || 'Member', phone: x.referred?.phone ? 'XXXXXX' + String(x.referred.phone).slice(-4) : '', joinedAt: x.createdAt, status: x.status, reward: x.reward || 0 })) });
}));

// ---- Withdraw earnings (referral income) to a bank / UPI account
const bankSchema = z.object({ accountName: z.string().trim().min(2).max(80), bankName: z.string().trim().min(2).max(80), accountNumber: z.string().trim().regex(/^\d{6,20}$/, 'Enter a valid account number'),
  ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code (e.g. SBIN0001234)'), upiId: z.string().trim().max(60).optional() });
// What can be withdrawn: referral, coupon-sale and cashback income earned, minus what was already asked for, and never more than the balance (top-ups cannot be withdrawn).
async function withdrawable(uid: string) {
  const [w, inc, out]: any[] = await Promise.all([Wallet.findOne({ user: uid }).lean(), WalletTxn.aggregate([{ $match: { user: new mongoose.Types.ObjectId(uid), type: { $in: ['REFERRAL', 'CASHBACK'] }, direction: 'CREDIT' } }, { $group: { _id: null, t: { $sum: '$amount' } } }]),
    Withdrawal.aggregate([{ $match: { user: new mongoose.Types.ObjectId(uid), status: { $in: ['PENDING', 'PAID'] } } }, { $group: { _id: null, t: { $sum: '$amount' } } }])]);
  const earned = round2(inc[0]?.t || 0), taken = round2(out[0]?.t || 0);
  return { earned, withdrawn: taken, available: Math.max(0, round2(Math.min(w?.balance || 0, earned - taken))) };
}
r.get('/withdrawals', wrap(async (req, res) => {
  const uid = req.user!.id; const s = await getSettings();
  const [u, items, wd]: any[] = await Promise.all([User.findById(uid).select('bank').lean(), Withdrawal.find({ user: uid }).sort('-createdAt').limit(100).select('-bank').lean(), withdrawable(uid)]);
  res.json({ bank: u?.bank || null, min: s.withdrawMin || 100, ...wd, items });
}));
r.put('/bank', validate(bankSchema), wrap(async (req, res) => { await User.updateOne({ _id: req.user!.id }, { bank: req.body }); res.json({ message: 'Bank details saved.' }); }));
r.post('/withdrawals', validate(z.object({ amount: z.coerce.number() })), wrap(async (req, res) => {
  const uid = req.user!.id; const s = await getSettings(); const min = s.withdrawMin || 100; const amount = round2(req.body.amount);
  if (!Number.isFinite(amount) || amount < min) throw new HttpError(400, `The minimum withdrawal is Rs. ${min}`);
  const u: any = await User.findById(uid).select('bank').lean(); if (!u?.bank?.accountNumber || !u.bank.ifsc) throw new HttpError(400, 'Please save your bank details first.');
  const wd = await withdrawable(uid); if (amount > wd.available) throw new HttpError(400, `You can withdraw up to Rs. ${wd.available} (your referral income).`);
  if (await Withdrawal.exists({ user: uid, status: 'PENDING' })) throw new HttpError(409, 'You already have a withdrawal waiting for the admin. Please wait until it is paid.');
  await debit(uid, amount, 'WITHDRAWAL', 'Withdrawal requested (held until paid).');
  try { await Withdrawal.create({ user: uid, amount, bank: u.bank }); }
  catch (e) { await credit(uid, amount, 'WITHDRAWAL_REFUND', 'Withdrawal could not be created.'); throw e; }
  res.status(201).json({ message: 'Withdrawal requested. The admin will pay it to your bank account.' });
}));

export default r;
