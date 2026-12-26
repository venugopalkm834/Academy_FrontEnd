import { Role } from '../../core/models/user.model';

// label / short are translation keys (dotted) or plain English (admin and franchise panels are English only).
export interface MenuItem { label: string; short?: string; path: string; icon: string }
// Student and mentor: the first 5 / 4 items form the phone bottom bar.
export const MENUS: Record<Role, MenuItem[]> = {
  MEMBER: [
    { label: 'nav.home', path: 'dashboard', icon: '🏠' }, { label: 'nav.steps', path: 'steps', icon: '🧭' }, { label: 'nav.ask', short: 'nav.askShort', path: 'ask', icon: '❓' }, { label: 'nav.consult', short: 'nav.consultShort', path: 'consult', icon: '📅' },
    { label: 'nav.wallet', path: 'wallet', icon: '👛' }, { label: 'nav.goal', path: 'goal', icon: '🎯' }, { label: 'nav.mentor', path: 'mentor', icon: '🧑‍🏫' }, { label: 'nav.monthly', path: 'monthly', icon: '🗓️' },
    { label: 'nav.job', path: 'job', icon: '💼' }, { label: 'nav.refer', path: 'refer', icon: '🎁' }, { label: 'nav.withdraw', path: 'withdraw', icon: '🏦' }, { label: 'nav.profile', path: 'profile', icon: '👤' }, { label: 'nav.help', path: 'help', icon: '💬' },
  ],
  MENTOR: [
    { label: 'nav.home', path: 'dashboard', icon: '🏠' }, { label: 'mnav.students', path: 'students', icon: '👥' }, { label: 'mnav.questions', short: 'mnav.questionsShort', path: 'questions', icon: '❓' }, { label: 'mnav.consults', short: 'mnav.consultsShort', path: 'consultations', icon: '📅' },
    { label: 'mnav.subscribers', path: 'subscribers', icon: '🗓️' }, { label: 'mnav.job', path: 'job', icon: '💼' }, { label: 'mnav.income', path: 'income', icon: '💰' }, { label: 'mnav.profile', path: 'profile', icon: '👤' }, { label: 'nav.help', path: 'help', icon: '💬' },
  ],
  FRANCHISE: [
    { label: 'Dashboard', path: 'dashboard', icon: '🏠' }, { label: 'Enquiry Leads', short: 'Leads', path: 'leads', icon: '📍' }, { label: 'My Students', short: 'Students', path: 'members', icon: '👥' }, { label: 'Commission', path: 'earnings', icon: '💰' },
    { label: 'Withdraw', path: 'withdraw', icon: '🏦' }, { label: 'Help & Contact', short: 'Help', path: 'help', icon: '💬' },
  ],
  ADMIN: [
    { label: 'Dashboard', path: 'dashboard', icon: '🏠' }, { label: 'Mentors', path: 'mentors', icon: '🧑‍🏫' }, { label: 'Students', path: 'students', icon: '👥' }, { label: 'Enquiries', path: 'enquiries', icon: '📨' },
    { label: 'Services', path: 'services', icon: '🧾' }, { label: 'Franchise Partners', short: 'Franchise', path: 'franchises', icon: '🤝' }, { label: 'Top-ups', path: 'payments', icon: '💰' }, { label: 'Wallets', path: 'wallets', icon: '👛' },
    { label: 'Withdrawals', path: 'withdrawals', icon: '🏦' }, { label: 'Referrals', path: 'referrals', icon: '🎁' }, { label: 'Contact & Email Settings', short: 'Contact', path: 'site', icon: '☎️' }, { label: 'Email Templates', path: 'emails', icon: '✉️' }, { label: 'Settings & Prices', short: 'Settings', path: 'settings', icon: '⚙️' },
  ],
};
