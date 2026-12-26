import { Pipe, PipeTransform, inject } from '@angular/core';
import { I18nService } from './i18n.service';

// {{ 'nav.home' | t }}  or  {{ 'greet' | t:{ name: user.name } }}. Impure on purpose: it must re-run when the language signal changes.
@Pipe({ name: 't', pure: false })
export class TPipe implements PipeTransform {
  private i18n = inject(I18nService);
  transform(key: string, params?: Record<string, string | number>): string { this.i18n.lang(); return this.i18n.t(key, params); }
}
