import { Wallet, WalletTxn, Notification } from '../models';
import { HttpError } from '../middleware';

export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
export type TxnType = 'TOPUP' | 'REFERRAL' | 'ADMIN' | 'WITHDRAWAL' | 'WITHDRAWAL_REFUND' | 'PRIME' | 'PRIME_BENEFIT' | 'BOOKING' | 'BOOKING_REFUND' | 'COUPON_BUY' | 'COUPON_SELL' | 'CASHBACK' | 'FRANCHISE_COMMISSION' | 'GUIDE_QUESTION' | 'GUIDE_CONSULT' | 'GUIDE_MONTHLY' | 'GUIDE_JOB' | 'GUIDE_REFUND' | 'MENTOR_EARNING';

export async function balanceOf(user: any): Promise<{ balance: number; benefit: number }> {
  const w: any = await Wallet.findOne({ user }).lean(); return { balance: w?.balance || 0, benefit: w?.benefit || 0 };
}
// Adds cash. With a `key` the same credit can never be applied twice (returns false if it already was).
export async function credit(user: any, amount: number, type: TxnType, note: string, key?: string, opts: { silent?: boolean } = {}): Promise<boolean> {
  amount = round2(amount); if (!(amount > 0)) return false;
  if (key && (await WalletTxn.exists({ key }))) return false;
  const w: any = await Wallet.findOneAndUpdate({ user }, { $inc: { balance: amount }, $setOnInsert: { user } }, { upsert: true, new: true });
  try { await WalletTxn.create({ user, direction: 'CREDIT', type, amount, balanceAfter: round2(w.balance), note, key }); }
  catch (e: any) { if (e?.code === 11000 && key) { await Wallet.updateOne({ user }, { $inc: { balance: -amount } }); return false; } throw e; } // a parallel request used the same key: undo this one
  if (!opts.silent) await Notification.create({ user, type: 'INFO', title: 'Wallet credited', body: `Rs. ${amount} added to your wallet. ${note}` }).catch(() => {});
  return true;
}
// Adds TAC PRIME benefit credit (not withdrawable).
export async function creditBenefit(user: any, amount: number, note: string, key?: string): Promise<boolean> {
  amount = round2(amount); if (!(amount > 0)) return false;
  if (key && (await WalletTxn.exists({ key }))) return false;
  const w: any = await Wallet.findOneAndUpdate({ user }, { $inc: { benefit: amount }, $setOnInsert: { user } }, { upsert: true, new: true });
  try { await WalletTxn.create({ user, direction: 'CREDIT', type: 'PRIME_BENEFIT', amount, benefitPart: amount, balanceAfter: round2(w.balance), note, key }); }
  catch (e: any) { if (e?.code === 11000 && key) { await Wallet.updateOne({ user }, { $inc: { benefit: -amount } }); return false; } throw e; }
  return true;
}
// Takes CASH only if the balance is enough (atomic: two requests at once can never overspend). Used for withdrawals and admin debits.
export async function debit(user: any, amount: number, type: TxnType, note: string): Promise<number> {
  amount = round2(amount); if (!(amount > 0)) throw new HttpError(400, 'Invalid amount');
  const w: any = await Wallet.findOneAndUpdate({ user, balance: { $gte: amount } }, { $inc: { balance: -amount } }, { new: true });
  if (!w) throw new HttpError(402, 'Not enough wallet balance. Please top up your wallet.');
  await WalletTxn.create({ user, direction: 'DEBIT', type, amount, balanceAfter: round2(w.balance), note });
  return round2(w.balance);
}
// Spends for a purchase: the benefit credit is used first, then cash. Atomic (one conditional update). Returns the split so a refund can put it back the same way.
export async function pay(user: any, amount: number, type: TxnType, note: string): Promise<{ fromBenefit: number; fromCash: number; balance: number }> {
  amount = round2(amount); if (!(amount > 0)) throw new HttpError(400, 'Invalid amount');
  // Wallets created by older versions have no `benefit` field: treat a missing balance or benefit as 0 (a plain $add would give null and refuse every payment).
  const bal = { $ifNull: ['$balance', 0] }, ben = { $ifNull: ['$benefit', 0] };
  const before: any = await Wallet.findOneAndUpdate(
    { user, $expr: { $gte: [{ $add: [bal, ben] }, amount] } },
    [{ $set: { _useB: { $min: [ben, amount] } } }, { $set: { benefit: { $subtract: [ben, '$_useB'] }, balance: { $subtract: [bal, { $subtract: [amount, '$_useB'] }] } } }, { $unset: '_useB' }],
    { new: false });
  if (!before) throw new HttpError(402, 'Not enough wallet balance. Please top up your wallet.');
  const fromBenefit = round2(Math.min(before.benefit || 0, amount)); const fromCash = round2(amount - fromBenefit); const balance = round2((before.balance || 0) - fromCash);
  await WalletTxn.create({ user, direction: 'DEBIT', type, amount, benefitPart: fromBenefit, balanceAfter: balance, note });
  return { fromBenefit, fromCash, balance };
}
// Gives back what pay() took, to the same balances. Idempotent through `key`.
export async function unpay(user: any, split: { fromBenefit: number; fromCash: number }, type: TxnType, note: string, key: string): Promise<boolean> {
  const total = round2(split.fromBenefit + split.fromCash); if (!(total > 0)) return false;
  if (await WalletTxn.exists({ key })) return false;
  const w: any = await Wallet.findOneAndUpdate({ user }, { $inc: { balance: split.fromCash, benefit: split.fromBenefit }, $setOnInsert: { user } }, { upsert: true, new: true });
  try { await WalletTxn.create({ user, direction: 'CREDIT', type, amount: total, benefitPart: split.fromBenefit, balanceAfter: round2(w.balance), note, key }); }
  catch (e: any) { if (e?.code === 11000) { await Wallet.updateOne({ user }, { $inc: { balance: -split.fromCash, benefit: -split.fromBenefit } }); return false; } throw e; }
  await Notification.create({ user, type: 'INFO', title: 'Refund', body: `Rs. ${total} returned. ${note}` }).catch(() => {});
  return true;
}
