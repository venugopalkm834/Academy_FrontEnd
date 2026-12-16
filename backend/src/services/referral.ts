import crypto from 'crypto';
import { User, Referral, FranchisePartner } from '../models';
import { getSettings } from './settings';
import { credit } from './wallet';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I: easy to read out loud
const makeCode = () => 'TAC' + Array.from(crypto.randomBytes(6), (b: number) => ALPHABET[b % ALPHABET.length]).join('');

// Every member gets a personal referral code (created the first time it is needed, so older members get one too).
export async function ensureReferralCode(userId: any): Promise<string> {
  const u: any = await User.findById(userId).select('referralCode'); if (!u) return '';
  if (u.referralCode) return u.referralCode;
  for (let i = 0; i < 6; i++) {
    try { const r: any = await User.findOneAndUpdate({ _id: userId, referralCode: { $exists: false } }, { referralCode: makeCode() }, { new: true }); if (r?.referralCode) return r.referralCode; return (await User.findById(userId).select('referralCode') as any)?.referralCode || ''; }
    catch (e: any) { if (e?.code !== 11000) throw e; } // code clash: try another
  }
  return '';
}
// At registration: remember who invited the new member (direct referral only). Unknown codes are ignored.
export async function linkReferral(newUser: any, code?: string) {
  const c = String(code || '').trim().toUpperCase(); if (!c) return;
  if (c.startsWith('FAC-')) { // a franchise partner's code: the new member joins that franchise
    const f: any = await FranchisePartner.findOne({ code: c, status: 'ACTIVE' }).select('_id'); if (f) await User.updateOne({ _id: newUser._id }, { franchise: f._id }); return;
  }
  const ref: any = await User.findOne({ referralCode: c, role: 'MEMBER', deletedAt: null }).select('_id franchise');
  if (!ref || String(ref._id) === String(newUser._id)) return;
  await User.updateOne({ _id: newUser._id }, { referredBy: ref._id, ...(ref.franchise ? { franchise: ref.franchise } : {}) }); // a friend of a franchise member stays in that franchise
  const s = await getSettings(); if (s.referralEnabled === false && !ref.franchise) return;
  await Referral.create({ referrer: ref._id, referred: newUser._id }).catch(() => {});
}
// The referrer earns a % of the friend's FIRST approved wallet top-up. Paid once, atomically; nobody further up is paid.
// Normal members: the % the admin sets (default 10), paid by the club. Members of a franchise: the % the franchise partner set (never above its own commission %), paid out of that commission.
// Returns the amount paid (0 if none).
export async function rewardFirstTopup(payment: any, franchise?: any): Promise<number> {
  let pct: number;
  if (franchise) pct = Math.min(Number(franchise.referralPercent) || 0, Number(franchise.royaltyPercent) || 0);
  else { const s = await getSettings(); pct = Number(s.referralPercent ?? 10) || 0; if (s.referralEnabled === false) return 0; }
  const amount = Math.round(Number(payment.amount) * pct) / 100; if (!(pct > 0) || !(amount > 0)) return 0;
  const r: any = await Referral.findOneAndUpdate({ referred: payment.user, status: 'PENDING' }, { status: 'REWARDED', reward: amount, rewardedAt: new Date() }); // atomic: only the first top-up wins
  if (!r) return 0;
  const friend: any = await User.findById(payment.user).select('firstName');
  await credit(r.referrer, amount, 'REFERRAL', `Referral cashback: ${pct}% of ${friend?.firstName || 'your friend'}'s first top-up.`, `REFERRAL:${payment.user}`);
  return amount;
}
