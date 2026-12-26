import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { APP_VERSION } from '../../core/config/version';
import { Role } from '../../core/models/user.model';
import { LangSwitchComponent } from '../../core/i18n/lang-switch.component';
import { TPipe } from '../../core/i18n/t.pipe';
import { NotificationBellComponent } from '../../shared/components/notification-bell/notification-bell.component';
import { WhatsappFabComponent } from '../../shared/components/whatsapp-fab/whatsapp-fab.component';
import { MENUS } from './menus';

@Component({
  selector: 'ac-dashboard-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NotificationBellComponent, WhatsappFabComponent, LangSwitchComponent, TPipe],
  templateUrl: './dashboard-layout.component.html',
  styleUrl: './dashboard-layout.component.scss',
})
export class DashboardLayoutComponent {
  auth = inject(AuthService);
  open = false;
  version = APP_VERSION;
  role = inject(ActivatedRoute).snapshot.data['role'] as Role;
  menu = MENUS[this.role];
  bottom = MENUS[this.role].slice(0, this.role === 'MEMBER' ? 5 : 4); // main items sit in the phone bottom bar, the rest under the menu button
  roleKey = `role.${this.role}`;
  translated = this.role === 'MEMBER' || this.role === 'MENTOR'; // student and mentor panels follow the chosen language; admin and franchise are English
}
