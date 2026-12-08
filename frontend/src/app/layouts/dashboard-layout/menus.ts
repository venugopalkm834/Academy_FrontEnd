import { Role } from '../../core/models/user.model';

export interface MenuItem { label: string; path: string; icon: string }
export const MENUS: Record<Role, MenuItem[]> = {
  MEMBER: [{ label: 'Dashboard', path: 'dashboard', icon: '🏠' }, { label: 'Offer Zone', path: 'offers', icon: '🏷' }, { label: 'Wallet', path: 'wallet', icon: '👛' }, { label: 'Refer & Earn', path: 'refer', icon: '🎁' },
    { label: 'My Profile', path: 'profile', icon: '👤' }, { label: 'Shopping', path: 'shop', icon: '🛍' }, { label: 'Task & Earn', path: 'tasks', icon: '🎯' }, { label: 'Spin & Win', path: 'spin', icon: '🎡' }, { label: 'My Bookings', path: 'bookings', icon: '🧾' }, { label: 'Withdraw', path: 'withdraw', icon: '🏦' }, { label: 'My Membership', path: 'membership', icon: '🪪' }, { label: 'My ID Card', path: 'id-card', icon: '🆔' },
    { label: 'Club Entertainment', path: 'entertainment', icon: '🎭' }, { label: 'Help & Contact', path: 'help', icon: '💬' }],
  ADMIN: [{ label: 'Dashboard', path: 'dashboard', icon: '🏠' }, { label: 'Members', path: 'members', icon: '👥' }, { label: 'Payments', path: 'payments', icon: '💰' }, { label: 'Offer Zone', path: 'offers', icon: '🏷' },
    { label: 'Bookings', path: 'bookings', icon: '🧾' }, { label: 'Tasks', path: 'tasks', icon: '🎯' }, { label: 'Wallets', path: 'wallets', icon: '👛' }, { label: 'Referrals', path: 'referrals', icon: '🎁' }, { label: 'Withdrawals', path: 'withdrawals', icon: '🏦' }, { label: 'Spin & Win', path: 'spin', icon: '🎡' }, { label: 'Membership Plans', path: 'plans', icon: '🪪' },
    { label: 'Club Entertainment', path: 'entertainment', icon: '🎭' }, { label: 'Contact & Email Settings', path: 'site', icon: '☎️' },
    { label: 'Email Templates', path: 'emails', icon: '✉️' }, { label: 'Payment Settings', path: 'settings', icon: '⚙️' }],
};
