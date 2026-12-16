import { Membership, Notification } from '../models';
import { nextSeq } from './counter';
import { creditBenefit, pay, unpay, round2 } from './wallet';
import { HttpError } from '../middleware';

// BASIC (free) is what everyone has. PRIME is a bought plan that can expire.
export function membershipView(m: any, now = new Date()) {
  if (!m || m.status !== 'ACTIVE') return { status: 'NONE', tier: 'BASIC', lifetime: false, planName: 'Basic' } as any;
  const lifetime = m.planKind === 'LIFETIME';
  const active = lifetime || !m.expiresAt || new Date(m.expiresAt).getTime() > now.getTime();
  return { status: active ? 'ACTIVE' : 'EXPIRED', tier: active ? m.tier || 'PRIME' : 'BASIC', lifetime, validUntil: lifetime ? undefined : m.expiresAt, startsAt: m.startsAt, membershipId: m.membershipId, planName: active ? m.planName : 'Basic' };
}
export const isPrime = async (uid: any): Promise<boolean> => membershipView(await Membership.findOne({ user: uid }).lean()).tier === 'PRIME';

// Rounded public-friendly numbers: 1,234 -> "1,200+", 10,450 -> "10,000+"
export function publicCount(n: number): string {
  if (n < 10) return String(n);
  const step = n >= 10000 ? 1000 : n >= 1000 ? 100 : n >= 100 ? 50 : 10;
  return (Math.floor(n / step) * step).toLocaleString('en-IN') + '+';
}

// Buying a PRIME plan: the price is paid from the wallet (benefit credit first, then cash), the member becomes PRIME and the plan's benefit credit is added.
// Renewing before expiry extends from the current end date. If anything fails after the payment, the payment is returned.
export async function buyPlan(uid: any, plan: any): Promise<string> {
  if (plan.tier !== 'PRIME') throw new HttpError(400, 'Basic is free for everyone.');
  const m: any = (await Membership.findOne({ user: uid })) || new Membership({ user: uid });
  const now = new Date(); const cur = membershipView(m, now);
  if (cur.status === 'ACTIVE' && cur.lifetime) throw new HttpError(400, 'You already have a lifetime plan.');
  const stamp = `${uid}:${plan._id}:${now.getTime()}`;
  const price = round2(plan.price); let split = { fromBenefit: 0, fromCash: 0 };
  if (price > 0) split = await pay(uid, price, 'PRIME', `${plan.name} plan purchase`);
  try {
    const lifetime = !(plan.validityDays > 0);
    if (lifetime) m.expiresAt = undefined; else { const base = cur.status === 'ACTIVE' && m.expiresAt ? new Date(m.expiresAt) : now; m.expiresAt = new Date(base.getTime() + plan.validityDays * 864e5); }
    if (cur.status !== 'ACTIVE' || !m.startsAt) m.startsAt = now;
    m.status = 'ACTIVE'; m.plan = plan._id; m.tier = 'PRIME'; m.planKind = lifetime ? 'LIFETIME' : 'YEARLY'; m.planName = plan.name;
    if (!m.membershipId) m.membershipId = `TAC-${String(now.getFullYear()).slice(2)}-${String(await nextSeq('member')).padStart(6, '0')}`;
    await m.save();
    if (plan.benefitAmount > 0) await creditBenefit(uid, plan.benefitAmount, `${plan.name} benefit credit`, `PRIMEBEN:${stamp}`);
  } catch (e) { if (price > 0) await unpay(uid, split, 'BOOKING_REFUND', `${plan.name} purchase could not be completed`, `PRIMEUNDO:${stamp}`); throw e; }
  const until = !(plan.validityDays > 0) ? 'for life' : `until ${new Date(m.expiresAt).toDateString()}`;
  const msg = `Welcome to ${plan.name}! Active ${until}.${plan.benefitAmount > 0 ? ` Rs. ${plan.benefitAmount} benefit credit was added to your wallet.` : ''}`;
  await Notification.create({ user: uid, title: `${plan.name} activated`, body: msg }).catch(() => {});
  return msg;
}
