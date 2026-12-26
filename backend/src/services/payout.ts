import { Router } from 'express';
import { z } from 'zod';
import { User, Wallet, WalletTxn, Withdrawal } from '../models';
import { validate, wrap, HttpError } from '../middleware';
import { getSettings } from './settings';
import { credit, debit, round2 } from './wallet';

// Earnings, bank details and withdrawals for roles whose whole wallet is earned income (mentor, franchise partner).
// `guard` runs first and throws when the person may not use the panel (e.g. a suspended franchise); `strict` is true for actions that change money.
const bankSchema = z.object({ accountName: z.string().trim().min(2).max(80), bankName: z.string().trim().min(2).max(80), accountNumber: z.string().trim().regex(/^\d{6,20}$/, 'Enter a valid account number'),
  ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code (e.g. SBIN0001234)'), upiId: z.string().trim().max(60).optional() });
const EARNED = ['FRANCHISE_COMMISSION', 'MENTOR_EARNING', 'REFERRAL'];

export function mountPayout(r: Router, guard: (req: any, strict: boolean) => Promise<any>) {
  r.get('/earnings', wrap(async (req, res) => {
    await guard(req, false); res.json({ items: await WalletTxn.find({ user: req.user!.id }).sort('-createdAt').limit(200).select('direction type amount balanceAfter note createdAt').lean() });
  }));
  r.get('/withdrawals', wrap(async (req, res) => {
    await guard(req, false); const uid = req.user!.id; const sum = (s: string) => Withdrawal.aggregate([{ $match: { user: new (require('mongoose').Types.ObjectId)(String(uid)), status: s } }, { $group: { _id: null, t: { $sum: '$amount' } } }]);
    const [u, items, w, earned, paid, pend]: any[] = await Promise.all([User.findById(uid).select('bank').lean(), Withdrawal.find({ user: uid }).sort('-createdAt').limit(100).select('-bank').lean(), Wallet.findOne({ user: uid }).lean(),
      WalletTxn.aggregate([{ $match: { user: new (require('mongoose').Types.ObjectId)(String(uid)), direction: 'CREDIT', type: { $in: EARNED } } }, { $group: { _id: null, t: { $sum: '$amount' } } }]), sum('PAID'), sum('PENDING')]);
    res.json({ bank: u?.bank || null, min: (await getSettings()).withdrawMin || 100, available: w?.balance || 0, earned: round2(earned[0]?.t || 0), withdrawn: round2(paid[0]?.t || 0), pending: round2(pend[0]?.t || 0), items });
  }));
  r.put('/bank', validate(bankSchema), wrap(async (req, res) => { await guard(req, false); await User.updateOne({ _id: req.user!.id }, { bank: req.body }); res.json({ message: 'Bank details saved.' }); }));
  r.post('/withdrawals', validate(z.object({ amount: z.coerce.number() })), wrap(async (req, res) => {
    await guard(req, true); const uid = req.user!.id; const min = (await getSettings()).withdrawMin || 100; const amount = round2(req.body.amount);
    if (!Number.isFinite(amount) || amount < min) throw new HttpError(400, `The minimum withdrawal is Rs. ${min}`);
    const u: any = await User.findById(uid).select('bank').lean(); if (!u?.bank?.accountNumber || !u.bank.ifsc) throw new HttpError(400, 'Please save your bank details first.');
    if (await Withdrawal.exists({ user: uid, status: 'PENDING' })) throw new HttpError(409, 'You already have a withdrawal waiting for the admin. Please wait until it is paid.');
    await debit(uid, amount, 'WITHDRAWAL', 'Withdrawal requested (held until paid).'); // the whole wallet is earned income, so all of it can be withdrawn; debit() refuses more than the balance
    try { await Withdrawal.create({ user: uid, amount, bank: u.bank }); } catch (e) { await credit(uid, amount, 'WITHDRAWAL_REFUND', 'Withdrawal could not be created.'); throw e; }
    res.status(201).json({ message: `Withdrawal of Rs. ${amount} requested. The admin will pay it to your bank account.` });
  }));
}
