import { Route, Routes } from '@angular/router';
import { roleGuard, guestGuard } from './core/guards/role.guard';
import { Role } from './core/models/user.model';
import { memberAccessGuard } from './core/guards/member-access.guard';

const info = (title: string, body: string[]): Route => ({ data: { title, body }, path: title.toLowerCase().split(' ')[0],
  loadComponent: () => import('./shared/components/info-page/info-page.component').then((m) => m.InfoPageComponent) });
const login = (role: Role) => ({ canActivate: [guestGuard], loadComponent: () => import('./features/auth/login/login.component').then((m) => m.LoginComponent), data: { role } });
const memberRegister = { canActivate: [guestGuard], loadComponent: () => import('./features/auth/member-register/member-register.component').then((m) => m.MemberRegisterComponent) };
const account = (mode: string) => ({ loadComponent: () => import('./features/auth/account-links/account-links.component').then((m) => m.AccountLinksComponent), data: { mode } });

const page = (path: string, load: () => Promise<any>): Route => ({ path, loadComponent: load });
const dash = (role: Role, children: Routes): Route => ({
  path: role.toLowerCase(), canActivate: [roleGuard(role)], data: { role },
  loadComponent: () => import('./layouts/dashboard-layout/dashboard-layout.component').then((m) => m.DashboardLayoutComponent),
  children: [{ path: '', pathMatch: 'full', redirectTo: 'dashboard' }, ...children],
});

export const routes: Routes = [
  { path: '', loadComponent: () => import('./layouts/public-layout/public-layout.component').then((m) => m.PublicLayoutComponent), children: [
    { path: '', pathMatch: 'full', loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent) },
    { path: 'login', ...login('MEMBER') }, { path: 'admin/login', ...login('ADMIN') },
    { path: 'member/register', ...memberRegister },
    page('verify/:code', () => import('./features/verify/verify-member/verify-member.component').then((m) => m.VerifyMemberComponent)),
    { path: 'forgot-password', ...account('forgot') }, { path: 'reset-password', ...account('reset') }, { path: 'verify-email', ...account('verify') },
    info('About Us', ['The Academic Club is a one-stop club for learning, saving and exploring. Members get daily discounts on courses, shopping, event tickets and tourism packages.', 'Join free, top up your wallet, refer friends and earn, complete tasks, and book offers from the Offer Zone.']),
    info('Events', ['No events are published yet. Please check back soon.']),
    { path: 'contact', data: { title: 'Contact Us' }, loadComponent: () => import('./features/contact/contact-info.component').then((m) => m.ContactInfoComponent) },
  ] },
  dash('MEMBER', [
    page('dashboard', () => import('./features/member/member-home/member-home.component').then((m) => m.MemberHomeComponent)),
    page('offers', () => import('./features/member/member-offers/member-offers.component').then((m) => m.MemberOffersComponent)),
    page('shop', () => import('./features/member/member-shop/member-shop.component').then((m) => m.MemberShopComponent)),
    page('cart', () => import('./features/member/member-cart/member-cart.component').then((m) => m.MemberCartComponent)),
    page('tasks', () => import('./features/member/member-tasks/member-tasks.component').then((m) => m.MemberTasksComponent)),
    page('bookings', () => import('./features/member/member-bookings/member-bookings.component').then((m) => m.MemberBookingsComponent)),
    page('offers/:id', () => import('./features/member/member-offer-pay/member-offer-pay.component').then((m) => m.MemberOfferPayComponent)),
    page('spin', () => import('./features/member/member-spin/member-spin.component').then((m) => m.MemberSpinComponent)),
    page('withdraw', () => import('./features/member/member-withdraw/member-withdraw.component').then((m) => m.MemberWithdrawComponent)),
    page('wallet', () => import('./features/member/member-wallet/member-wallet.component').then((m) => m.MemberWalletComponent)),
    page('refer', () => import('./features/member/member-refer/member-refer.component').then((m) => m.MemberReferComponent)),
    { path: 'help', data: { title: 'Help & Contact' }, loadComponent: () => import('./features/contact/contact-info.component').then((m) => m.ContactInfoComponent) },
    page('entertainment', () => import('./features/member/member-entertainment/member-entertainment.component').then((m) => m.MemberEntertainmentComponent)),
    page('id-card', () => import('./features/member/member-id-card/member-id-card.component').then((m) => m.MemberIdCardComponent)),
    page('profile', () => import('./features/member/member-profile/member-profile.component').then((m) => m.MemberProfileComponent)),
    page('membership', () => import('./features/member/member-membership/member-membership.component').then((m) => m.MemberMembershipComponent)),
  ]),
  dash('ADMIN', [
    page('dashboard', () => import('./features/admin/admin-home/admin-home.component').then((m) => m.AdminHomeComponent)),
    page('offers', () => import('./features/admin/admin-offers/admin-offers.component').then((m) => m.AdminOffersComponent)),
    page('bookings', () => import('./features/admin/admin-bookings/admin-bookings.component').then((m) => m.AdminBookingsComponent)),
    page('tasks', () => import('./features/admin/admin-tasks/admin-tasks.component').then((m) => m.AdminTasksComponent)),
    page('wallets', () => import('./features/admin/admin-wallets/admin-wallets.component').then((m) => m.AdminWalletsComponent)),
    page('referrals', () => import('./features/admin/admin-referrals/admin-referrals.component').then((m) => m.AdminReferralsComponent)),
    page('site', () => import('./features/admin/admin-site/admin-site.component').then((m) => m.AdminSiteComponent)),
    page('emails', () => import('./features/admin/admin-email-templates/admin-email-templates.component').then((m) => m.AdminEmailTemplatesComponent)),
    page('entertainment', () => import('./features/admin/admin-entertainment/admin-entertainment.component').then((m) => m.AdminEntertainmentComponent)),
    page('spin', () => import('./features/admin/admin-spin/admin-spin.component').then((m) => m.AdminSpinComponent)),
    page('withdrawals', () => import('./features/admin/admin-withdrawals/admin-withdrawals.component').then((m) => m.AdminWithdrawalsComponent)),
    page('plans', () => import('./features/admin/admin-plans/admin-plans.component').then((m) => m.AdminPlansComponent)),
    page('members', () => import('./features/admin/admin-members/admin-members.component').then((m) => m.AdminMembersComponent)),
    page('payments', () => import('./features/admin/admin-payments/admin-payments.component').then((m) => m.AdminPaymentsComponent)),
    page('settings', () => import('./features/admin/admin-settings/admin-settings.component').then((m) => m.AdminSettingsComponent)),
  ]),
  { path: '**', redirectTo: '' },
];
