import crypto from 'crypto';
import { User, Referral } from '../models';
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
  const s = await getSettings(); if (s.referralEnabled === false) return;
  const ref: any = await User.findOne({ referralCode: c, role: 'MEMBER', deletedAt: null }).select('_id');
  if (!ref || String(ref._id) === String(newUser._id)) return;
  await User.updateOne({ _id: newUser._id }, { referredBy: ref._id });
  await Referral.create({ referrer: ref._id, referred: newUser._id }).catch(() => {});
}
// The referrer earns a % (admin sets it, default 10) of the friend's FIRST approved wallet top-up. Paid once, atomically; nobody further up is paid.
export async function rewardFirstTopup(payment: any) {
  const s = await getSettings();
  const pct = Number(s.referralPercent ?? 10) || 0; if (s.referralEnabled === false || !(pct > 0)) return;
  const amount = Math.round(Number(payment.amount) * pct) / 100; if (!(amount > 0)) return;
  const r: any = await Referral.findOneAndUpdate({ referred: payment.user, status: 'PENDING' }, { status: 'REWARDED', reward: amount, rewardedAt: new Date() }); // atomic: only the first top-up wins
  if (!r) return;
  const friend: any = await User.findById(payment.user).select('firstName');
  await credit(r.referrer, amount, 'REFERRAL', `Referral cashback: ${pct}% of ${friend?.firstName || 'your friend'}'s first top-up.`, `REFERRAL:${payment.user}`);
}
