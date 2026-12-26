export type Role = 'ADMIN' | 'MEMBER' | 'FRANCHISE' | 'MENTOR';
export interface SessionUser { id: string; role: Role; email: string; firstName: string; status: string; emailVerified: boolean }
