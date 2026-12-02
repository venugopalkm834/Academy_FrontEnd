// Decides what a member must pay, from the admin's settings. Pure function: easy to test.
export type PayAt = 'NONE' | 'REGISTRATION';
export interface Access {
  requiredAt: PayAt; inTrial: boolean; trialEndsAt: Date | null; daysLeft: number;
  membershipStatus: string; membershipActive: boolean; membershipId?: string; membershipExpiresAt?: Date;
  needsMembershipPayment: boolean; membershipFee: number; validityDays: number;
}
export function computeAccess(s: any, m: any, now = new Date()): Access {
  const trialEnd: Date | null = m?.trialEndsAt ? new Date(m.trialEndsAt) : null;
  const inTrial = !!trialEnd && trialEnd.getTime() > now.getTime();
  const daysLeft = inTrial ? Math.ceil((trialEnd!.getTime() - now.getTime()) / 864e5) : 0;
  const active = m?.status === 'ACTIVE' && (!m.expiresAt || new Date(m.expiresAt).getTime() > now.getTime());
  const requiredAt: PayAt = s?.paymentRequiredAt === 'REGISTRATION' ? 'REGISTRATION' : 'NONE';
  return {
    requiredAt, inTrial, trialEndsAt: trialEnd, daysLeft, membershipStatus: active ? 'ACTIVE' : m?.status === 'ACTIVE' ? 'EXPIRED' : m?.status || 'NONE', membershipActive: active,
    membershipId: m?.membershipId, membershipExpiresAt: m?.expiresAt,
    needsMembershipPayment: requiredAt === 'REGISTRATION' && !inTrial && !active,
    membershipFee: s?.membershipFee ?? 0, validityDays: s?.membershipValidityDays ?? 365,
  };
}
