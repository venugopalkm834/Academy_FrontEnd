export const ROLES = ['ADMIN', 'MEMBER', 'FRANCHISE', 'MENTOR'] as const;
export type Role = (typeof ROLES)[number];
