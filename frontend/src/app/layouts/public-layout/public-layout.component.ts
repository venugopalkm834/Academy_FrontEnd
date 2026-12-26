import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { WhatsappFabComponent } from '../../shared/components/whatsapp-fab/whatsapp-fab.component';
import { ContactService } from '../../core/services/contact.service';
import { AuthService } from '../../core/auth/auth.service';
import { APP_VERSION } from '../../core/config/version';
import { homeFor } from '../../core/auth/auth.helpers';
import { I18nService, LANGS } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';

@Component({
  selector: 'ac-public-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, WhatsappFabComponent, TPipe],
  templateUrl: './public-layout.component.html',
  styleUrl: './public-layout.component.scss',
})
export class PublicLayoutComponent {
  open = false;
  version = APP_VERSION;
  auth = inject(AuthService);
  contact = inject(ContactService);
  i18n = inject(I18nService);
  langs = ['kn', 'te', 'ta', 'ml', 'hi', 'en'].map((c) => LANGS.find((l) => l.code === c)!);
  year = new Date().getFullYear();
  constructor() { this.contact.load(); }
  home = homeFor;
}
