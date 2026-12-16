import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { APP_VERSION } from '../../core/config/version';
import { Role } from '../../core/models/user.model';
import { NotificationBellComponent } from '../../shared/components/notification-bell/notification-bell.component';
import { WhatsappFabComponent } from '../../shared/components/whatsapp-fab/whatsapp-fab.component';
import { MENUS } from './menus';

@Component({
  selector: 'ac-dashboard-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NotificationBellComponent, WhatsappFabComponent],
  templateUrl: './dashboard-layout.component.html',
  styleUrl: './dashboard-layout.component.scss',
})
export class DashboardLayoutComponent {
  auth = inject(AuthService);
  open = false;
  version = APP_VERSION;
  role = inject(ActivatedRoute).snapshot.data['role'] as Role;
  menu = MENUS[this.role];
  bottom = MENUS[this.role].slice(0, this.role === 'MEMBER' ? 5 : 4); // main items sit in the phone bottom bar (member: Home / Wallet / Entertainment / Coupons / Refer), the rest under "More"
  private shortNames: Record<string, string> = { dashboard: 'Home', entertainment: 'Events', coupons: 'Coupons', wallet: 'Wallet', refer: 'Refer', wallets: 'Wallets', referrals: 'Referrals', membership: 'PRIME', profile: 'Profile', plans: 'Plans', members: 'Members', payments: 'Top-ups', franchises: 'Franchise', earnings: 'Earnings', withdraw: 'Withdraw' };
  short = (m: { path: string; label: string }) => this.shortNames[m.path] || m.label;
  roleName = this.role;
}
