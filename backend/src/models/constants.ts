export const ROLES = ['ADMIN', 'MEMBER', 'FRANCHISE'] as const;
export type Role = (typeof ROLES)[number];
