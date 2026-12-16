import mongoose from 'mongoose';
import { User, Wallet, WalletTxn, Payment, Referral, Withdrawal, FranchisePartner } from '../models';

const oid = (v: any) => new mongoose.Types.ObjectId(String(v));
const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

// Numbers for franchise partners (one or many), computed from real data: their members, the top-ups those members made, the commission credited to the partner's wallet.
export async function franchiseNumbers(partners: any[]) {
  const ids = partners.map((p) => oid(p._id)), userIds = partners.filter((p) => p.user).map((p) => oid(p.user));
  const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  const [members, business, businessMonth, earned, wallets, wd]: any[] = await Promise.all([
    User.aggregate([{ $match: { franchise: { $in: ids }, role: 'MEMBER', deletedAt: null } }, { $group: { _id: '$franchise', n: { $sum: 1 } } }]),
    Payment.aggregate([{ $match: { status: 'APPROVED', purpose: 'WALLET_TOPUP' } }, { $lookup: { from: 'users', localField: 'user', foreignField: '_id', as: 'u' } }, { $unwind: '$u' }, { $match: { 'u.franchise': { $in: ids } } }, { $group: { _id: '$u.franchise', t: { $sum: '$amount' }, n: { $sum: 1 } } }]),
    Payment.aggregate([{ $match: { status: 'APPROVED', purpose: 'WALLET_TOPUP', createdAt: { $gte: month } } }, { $lookup: { from: 'users', localField: 'user', foreignField: '_id', as: 'u' } }, { $unwind: '$u' }, { $match: { 'u.franchise': { $in: ids } } }, { $group: { _id: '$u.franchise', t: { $sum: '$amount' } } }]),
    WalletTxn.aggregate([{ $match: { user: { $in: userIds }, type: 'FRANCHISE_COMMISSION', direction: 'CREDIT' } }, { $group: { _id: '$user', t: { $sum: '$amount' } } }]),
    Wallet.find({ user: { $in: userIds } }).select('user balance').lean(),
    Withdrawal.aggregate([{ $match: { user: { $in: userIds }, status: { $in: ['PENDING', 'PAID'] } } }, { $group: { _id: { u: '$user', s: '$status' }, t: { $sum: '$amount' } } }]),
  ]);
  const by = (arr: any[], k: any, f = 't') => Number(arr.find((x) => String(x._id) === String(k))?.[f] || 0);
  return Object.fromEntries(partners.map((p) => {
    const u = String(p.user || '');
    return [String(p._id), {
      members: by(members, p._id, 'n'), business: round2(by(business, p._id)), topups: by(business, p._id, 'n'), businessThisMonth: round2(by(businessMonth, p._id)),
      earned: round2(by(earned, u)), wallet: round2(Number((wallets as any[]).find((w) => String(w.user) === u)?.balance || 0)),
      withdrawn: round2(Number((wd as any[]).find((x) => String(x._id.u) === u && x._id.s === 'PAID')?.t || 0)), pendingWithdrawal: round2(Number((wd as any[]).find((x) => String(x._id.u) === u && x._id.s === 'PENDING')?.t || 0)),
    }];
  }));
}
// What the partner has paid out as direct-referral rewards (taken from its commission).
export async function referralPaid(partnerId: any): Promise<number> {
  const ids = (await User.find({ franchise: partnerId, role: 'MEMBER' }).select('_id').lean()).map((u: any) => u._id);
  const r: any[] = await Referral.aggregate([{ $match: { referred: { $in: ids }, status: 'REWARDED' } }, { $group: { _id: null, t: { $sum: '$reward' } } }]);
  return round2(r[0]?.t || 0);
}
export const partnerOf = (userId: any) => FranchisePartner.findOne({ user: userId });
