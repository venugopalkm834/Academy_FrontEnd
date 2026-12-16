import { Role } from '../../core/models/user.model';

export interface MenuItem { label: string; path: string; icon: string }
// Member: the first 5 items form the phone bottom bar. Admin: the first 4.
export const MENUS: Record<Role, MenuItem[]> = {
  MEMBER: [
    { label: 'Home', path: 'dashboard', icon: '🏠' }, { label: 'Wallet', path: 'wallet', icon: '👛' }, { label: 'Entertainment', path: 'entertainment', icon: '🎭' },
    { label: 'Coupons', path: 'coupons', icon: '🎟' }, { label: 'Refer & Earn', path: 'refer', icon: '🎁' },
    { label: 'My Bookings', path: 'bookings', icon: '🧾' }, { label: 'TAC PRIME', path: 'membership', icon: '👑' }, { label: 'Withdraw', path: 'withdraw', icon: '🏦' },
    { label: 'My Profile', path: 'profile', icon: '👤' }, { label: 'Help & Contact', path: 'help', icon: '💬' },
  ],
  FRANCHISE: [
    { label: 'Dashboard', path: 'dashboard', icon: '🏠' }, { label: 'My Members', path: 'members', icon: '👥' }, { label: 'Earnings', path: 'earnings', icon: '💰' }, { label: 'Withdraw', path: 'withdraw', icon: '🏦' },
    { label: 'Help & Contact', path: 'help', icon: '💬' },
  ],
  ADMIN: [
    { label: 'Dashboard', path: 'dashboard', icon: '🏠' }, { label: 'Franchise Partners', path: 'franchises', icon: '🤝' }, { label: 'Members', path: 'members', icon: '👥' }, { label: 'Top-ups', path: 'payments', icon: '💰' },
    { label: 'Membership Plans', path: 'plans', icon: '👑' }, { label: 'Entertainment', path: 'entertainment', icon: '🎭' }, { label: 'Bookings', path: 'bookings', icon: '🧾' }, { label: 'Coupons', path: 'coupons', icon: '🎟' },
    { label: 'Wallets', path: 'wallets', icon: '👛' }, { label: 'Withdrawals', path: 'withdrawals', icon: '🏦' }, { label: 'Referrals', path: 'referrals', icon: '🎁' },
    { label: 'Contact & Email Settings', path: 'site', icon: '☎️' }, { label: 'Email Templates', path: 'emails', icon: '✉️' }, { label: 'Settings', path: 'settings', icon: '⚙️' },
  ],
};
