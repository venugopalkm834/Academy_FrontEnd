import { Payment, User, FranchisePartner } from '../models';
import { HttpError } from '../middleware';
import { credit } from './wallet';
import { rewardFirstTopup } from './referral';

// Adds an approved top-up to the wallet (once: the key makes it idempotent) and pays the friend-who-invited cashback on the first top-up.
export async function applyTopup(p: any): Promise<string> {
  await credit(p.user, p.amount, 'TOPUP', 'Wallet top-up.', `TOPUP:${p._id}`);
  const u: any = await User.findById(p.user).select('franchise').lean();
  const fr: any = u?.franchise ? await FranchisePartner.findOne({ _id: u.franchise, status: 'ACTIVE' }).lean() : null;
  const paid = await rewardFirstTopup(p, fr || undefined).catch((e) => { console.error('Referral cashback failed:', e.message); return 0; });
  if (fr?.user) { // the franchise earns its commission on this top-up, minus the referral reward it pays to the member who invited this one
    const commission = Math.round(Number(p.amount) * (Number(fr.royaltyPercent) || 0)) / 100, net = Math.round((commission - paid) * 100) / 100;
    if (net > 0) await credit(fr.user, net, 'FRANCHISE_COMMISSION', `Commission ${fr.royaltyPercent}% on a Rs. ${p.amount} top-up by your member${paid ? ` (after Rs. ${paid} referral reward)` : ''}.`, `FRCOM:${p._id}`, { silent: true }).catch((e) => console.error('Franchise commission failed:', e.message));
  }
  return `Rs. ${p.amount} has been added to your wallet.`;
}
// Marks a gateway payment successful exactly once (atomic status change), then applies its effects. Safe to call from both the
// checkout callback and the webhook: whichever arrives second does nothing.
export async function settleGatewayPayment(orderId: string, paymentId: string, amountPaise?: number): Promise<{ done: boolean; message?: string }> {
  const cur: any = await Payment.findOne({ gatewayOrderId: orderId });
  if (!cur) return { done: false };
  if (amountPaise !== undefined && amountPaise !== Math.round(cur.amount * 100)) throw new HttpError(400, 'Paid amount does not match the order');
  const p: any = await Payment.findOneAndUpdate({ _id: cur._id, status: { $in: ['CREATED', 'FAILED'] } }, { status: 'APPROVED', gatewayPaymentId: paymentId, paidAt: new Date() }, { new: true });
  if (!p) return { done: false, message: 'already processed' };
  const message = p.purpose === 'WALLET_TOPUP' ? await applyTopup(p) : undefined;
  return { done: true, message };
}
