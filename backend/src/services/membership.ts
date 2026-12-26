import { Membership, Notification } from '../models';
import { nextSeq } from './counter';
import { HttpError } from '../middleware';

// BASIC (free) is what everyone has. PRIME is a bought plan that can expire.
export function membershipView(m: any, now = new Date()) {
  if (!m || m.status !== 'ACTIVE') return { status: 'NONE', tier: 'BASIC', lifetime: false, planName: 'Basic' } as any;
  const lifetime = m.planKind === 'LIFETIME';
  const active = lifetime || !m.expiresAt || new Date(m.expiresAt).getTime() > now.getTime();
  return { status: active ? 'ACTIVE' : 'EXPIRED', tier: active ? m.tier || 'PRIME' : 'BASIC', lifetime, validUntil: lifetime ? undefined : m.expiresAt, startsAt: m.startsAt, membershipId: m.membershipId, planName: active ? m.planName : 'Basic' };
}

// Rounded public-friendly numbers: 1,234 -> "1,200+", 10,450 -> "10,000+"
export function publicCount(n: number): string {
  if (n < 10) return String(n);
  const step = n >= 10000 ? 1000 : n >= 1000 ? 100 : n >= 100 ? 50 : 10;
  return (Math.floor(n / step) * step).toLocaleString('en-IN') + '+';
}
