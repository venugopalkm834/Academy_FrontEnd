export type Role = 'ADMIN' | 'MEMBER' | 'FRANCHISE';
export interface SessionUser { id: string; role: Role; email: string; firstName: string; status: string; emailVerified: boolean }
