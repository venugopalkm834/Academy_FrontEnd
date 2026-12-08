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
  if (s.referralRewardOn === 'REGISTRATION') await rewardReferral(newUser._id, 'REGISTRATION');
}
// Pays the referrer once. `when` says which event happened; it must match the admin's setting (default: when the friend's membership is paid).
export async function rewardReferral(referredId: any, when: 'REGISTRATION' | 'MEMBERSHIP') {
  const s = await getSettings();
  if (s.referralEnabled === false || (s.referralRewardOn || 'MEMBERSHIP') !== when) return;
  const reward = Number(s.referralReward ?? 100) || 0; if (!(reward > 0)) return;
  const r: any = await Referral.findOneAndUpdate({ referred: referredId, status: 'PENDING' }, { status: 'REWARDED', reward, rewardedAt: new Date() }); // atomic: only one caller wins
  if (!r) return;
  const friend: any = await User.findById(referredId).select('firstName');
  await credit(r.referrer, reward, 'REFERRAL', `Referral bonus: ${friend?.firstName || 'your friend'} joined The Academic Club.`, `REFERRAL:${referredId}`);
}

// A referred friend's confirmed Club Entertainment booking pays the referrer a share (admin sets the %). One credit per payment, never twice.
export async function rewardBooking(payment: any) {
  const s = await getSettings();
  const pct = Number(s.referralBookingPercent ?? 5) || 0; if (s.referralEnabled === false || !(pct > 0)) return;
  const u: any = await User.findById(payment.user).select('referredBy firstName'); if (!u?.referredBy) return;
  const amount = Math.round(Number(payment.amount) * pct) / 100; if (!(amount > 0)) return;
  await credit(u.referredBy, amount, 'REFERRAL', `Referral income: ${u.firstName || 'your friend'} booked a Club Entertainment event.`, `REFBOOK:${payment._id}`);
}
