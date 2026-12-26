import { Route, Routes } from '@angular/router';
import { roleGuard, guestGuard } from './core/guards/role.guard';
import { Role } from './core/models/user.model';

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
    { path: 'login', ...login('MEMBER') }, { path: 'admin/login', ...login('ADMIN') }, { path: 'franchise/login', ...login('FRANCHISE') }, { path: 'mentor/login', ...login('MENTOR') },
    { path: 'member/register', ...memberRegister },
    { path: 'forgot-password', ...account('forgot') }, { path: 'reset-password', ...account('reset') }, { path: 'verify-email', ...account('verify') },
    { path: 'privacy', data: { title: 'Privacy Policy', body: ['We collect your name, mobile number, qualification and career goal only to guide you and to contact you about your enquiry.', 'Your details are shared only with the mentor and (where you enquired through one) the franchise partner assigned to you. We do not sell your data.', 'To remove your data, write to us from the Contact page.'] }, loadComponent: () => import('./shared/components/info-page/info-page.component').then((m) => m.InfoPageComponent) },
    { path: 'terms', data: { title: 'Terms of Use', body: ['The Academic Club connects students with mentors for career guidance. Guidance is advice and not a promise of a job or admission.', 'Service prices are shown before you pay. Paid services are charged from your wallet; a question or consultation cancelled by a mentor or by admin is refunded to your wallet.', 'Wallet top-ups are verified by the admin. Mentor and franchise earnings can be withdrawn as per the minimum set by the club.'] }, loadComponent: () => import('./shared/components/info-page/info-page.component').then((m) => m.InfoPageComponent) },
    { path: 'contact', data: { title: 'Contact Us' }, loadComponent: () => import('./features/contact/contact-info.component').then((m) => m.ContactInfoComponent) },
  ] },
  dash('MEMBER', [
    page('dashboard', () => import('./features/member/member-home/member-home.component').then((m) => m.MemberHomeComponent)),
    page('steps', () => import('./features/member/member-steps/member-steps.component').then((m) => m.MemberStepsComponent)),
    page('ask', () => import('./features/member/member-ask/member-ask.component').then((m) => m.MemberAskComponent)),
    page('consult', () => import('./features/member/member-consult/member-consult.component').then((m) => m.MemberConsultComponent)),
    page('goal', () => import('./features/member/member-goal/member-goal.component').then((m) => m.MemberGoalComponent)),
    page('mentor', () => import('./features/member/member-mentor/member-mentor.component').then((m) => m.MemberMentorComponent)),
    page('monthly', () => import('./features/member/member-monthly/member-monthly.component').then((m) => m.MemberMonthlyComponent)),
    page('job', () => import('./features/member/member-job/member-job.component').then((m) => m.MemberJobComponent)),
    page('wallet', () => import('./features/member/member-wallet/member-wallet.component').then((m) => m.MemberWalletComponent)),
    page('refer', () => import('./features/member/member-refer/member-refer.component').then((m) => m.MemberReferComponent)),
    page('profile', () => import('./features/member/member-profile/member-profile.component').then((m) => m.MemberProfileComponent)),
    { path: 'withdraw', data: { base: '/member' }, loadComponent: () => import('./features/member/member-withdraw/member-withdraw.component').then((m) => m.MemberWithdrawComponent) },
    { path: 'help', data: { title: 'Help & Contact' }, loadComponent: () => import('./features/contact/contact-info.component').then((m) => m.ContactInfoComponent) },
  ]),
  dash('MENTOR', [
    page('dashboard', () => import('./features/mentor/mentor-home.component').then((m) => m.MentorHomeComponent)),
    page('students', () => import('./features/mentor/mentor-students.component').then((m) => m.MentorStudentsComponent)),
    page('students/:id', () => import('./features/mentor/mentor-student.component').then((m) => m.MentorStudentComponent)),
    page('questions', () => import('./features/mentor/mentor-questions.component').then((m) => m.MentorQuestionsComponent)),
    page('consultations', () => import('./features/mentor/mentor-consultations.component').then((m) => m.MentorConsultationsComponent)),
    page('subscribers', () => import('./features/mentor/mentor-subscribers.component').then((m) => m.MentorSubscribersComponent)),
    page('job', () => import('./features/mentor/mentor-job.component').then((m) => m.MentorJobComponent)),
    page('profile', () => import('./features/mentor/mentor-profile.component').then((m) => m.MentorProfileComponent)),
    { path: 'income', data: { base: '/mentor' }, loadComponent: () => import('./features/member/member-withdraw/member-withdraw.component').then((m) => m.MemberWithdrawComponent) },
    { path: 'help', data: { title: 'Help & Contact' }, loadComponent: () => import('./features/contact/contact-info.component').then((m) => m.ContactInfoComponent) },
  ]),
  dash('FRANCHISE', [
    page('dashboard', () => import('./features/franchise/franchise-dashboard.component').then((m) => m.FranchiseDashboardComponent)),
    page('leads', () => import('./features/franchise/franchise-leads.component').then((m) => m.FranchiseLeadsComponent)),
    page('members', () => import('./features/franchise/franchise-members.component').then((m) => m.FranchiseMembersComponent)),
    page('earnings', () => import('./features/franchise/franchise-earnings.component').then((m) => m.FranchiseEarningsComponent)),
    { path: 'withdraw', data: { base: '/franchise' }, loadComponent: () => import('./features/member/member-withdraw/member-withdraw.component').then((m) => m.MemberWithdrawComponent) },
    { path: 'help', data: { title: 'Help & Contact' }, loadComponent: () => import('./features/contact/contact-info.component').then((m) => m.ContactInfoComponent) },
  ]),
  dash('ADMIN', [
    page('dashboard', () => import('./features/admin/admin-home/admin-home.component').then((m) => m.AdminHomeComponent)),
    page('mentors', () => import('./features/admin/admin-mentors/admin-mentors.component').then((m) => m.AdminMentorsComponent)),
    page('students', () => import('./features/admin/admin-students/admin-students.component').then((m) => m.AdminStudentsComponent)),
    page('enquiries', () => import('./features/admin/admin-enquiries/admin-enquiries.component').then((m) => m.AdminEnquiriesComponent)),
    page('services', () => import('./features/admin/admin-services/admin-services.component').then((m) => m.AdminServicesComponent)),
    page('franchises', () => import('./features/admin/admin-franchises/admin-franchises.component').then((m) => m.AdminFranchisesComponent)),
    page('payments', () => import('./features/admin/admin-payments/admin-payments.component').then((m) => m.AdminPaymentsComponent)),
    page('wallets', () => import('./features/admin/admin-wallets/admin-wallets.component').then((m) => m.AdminWalletsComponent)),
    page('withdrawals', () => import('./features/admin/admin-withdrawals/admin-withdrawals.component').then((m) => m.AdminWithdrawalsComponent)),
    page('referrals', () => import('./features/admin/admin-referrals/admin-referrals.component').then((m) => m.AdminReferralsComponent)),
    page('site', () => import('./features/admin/admin-site/admin-site.component').then((m) => m.AdminSiteComponent)),
    page('emails', () => import('./features/admin/admin-email-templates/admin-email-templates.component').then((m) => m.AdminEmailTemplatesComponent)),
    page('settings', () => import('./features/admin/admin-settings/admin-settings.component').then((m) => m.AdminSettingsComponent)),
  ]),
  { path: '**', redirectTo: '' },
];
