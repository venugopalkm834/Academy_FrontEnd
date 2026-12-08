import { Wallet, WalletTxn, Notification } from '../models';
import { HttpError } from '../middleware';

export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
type TxnType = 'TOPUP' | 'REFERRAL' | 'COUPON' | 'COUPON_REFUND' | 'ADMIN' | 'WITHDRAWAL' | 'WITHDRAWAL_REFUND' | 'SPIN' | 'SPIN_REFUND' | 'TASK' | 'BOOKING' | 'BOOKING_REFUND';

export async function balanceOf(user: any): Promise<number> {
  const w: any = await Wallet.findOne({ user }).lean(); return w?.balance || 0;
}
// Adds money. With a `key` the same credit can never be applied twice (returns false if it already was).
export async function credit(user: any, amount: number, type: TxnType, note: string, key?: string): Promise<boolean> {
  amount = round2(amount); if (!(amount > 0)) return false;
  if (key && (await WalletTxn.exists({ key }))) return false;
  const w: any = await Wallet.findOneAndUpdate({ user }, { $inc: { balance: amount }, $setOnInsert: { user } }, { upsert: true, new: true });
  try { await WalletTxn.create({ user, direction: 'CREDIT', type, amount, balanceAfter: round2(w.balance), note, key }); }
  catch (e: any) { if (e?.code === 11000 && key) { await Wallet.updateOne({ user }, { $inc: { balance: -amount } }); return false; } throw e; } // a parallel request used the same key: undo this one
  await Notification.create({ user, type: 'INFO', title: 'Wallet credited', body: `Rs. ${amount} added to your wallet. ${note}` }).catch(() => {});
  return true;
}
// Takes money only if the balance is enough (atomic: two requests at once can never overspend).
export async function debit(user: any, amount: number, type: TxnType, note: string): Promise<number> {
  amount = round2(amount); if (!(amount > 0)) throw new HttpError(400, 'Invalid amount');
  const w: any = await Wallet.findOneAndUpdate({ user, balance: { $gte: amount } }, { $inc: { balance: -amount } }, { new: true });
  if (!w) throw new HttpError(402, 'Not enough wallet balance. Please top up your wallet.');
  await WalletTxn.create({ user, direction: 'DEBIT', type, amount, balanceAfter: round2(w.balance), note });
  return round2(w.balance);
}
