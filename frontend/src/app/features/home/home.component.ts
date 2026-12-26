import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { errText } from '../../core/utils/error.util';
import { GOAL_CARDS, QUALIFICATIONS } from '../../shared/catalog';

@Component({ selector: 'ac-home', imports: [ReactiveFormsModule, RouterLink, TPipe], templateUrl: './home.component.html', styleUrl: './home.component.scss' })
export class HomeComponent {
  private fb = inject(FormBuilder); private api = inject(ApiService); private i18n = inject(I18nService);
  goals = GOAL_CARDS; quals = QUALIFICATIONS;
  steps = [{ i: '📝', k: 1 }, { i: '📄', k: 2 }, { i: '👥', k: 3 }, { i: '🚩', k: 4 }];
  trust = [{ i: '🛡️', k: 'trust1' }, { i: '👥', k: 'trust2' }, { i: '🎯', k: 'trust3' }];
  mobile = [Validators.required, Validators.pattern(/^(?:\+?91[\s-]?|0)?[6-9]\d{9}$/)];
  sf = this.fb.nonNullable.group({ name: ['', [Validators.required, Validators.minLength(2)]], mobile: ['', this.mobile], qualification: [''], goal: [''], pincode: ['', Validators.pattern(/^(\d{6})?$/)] });
  mf = this.fb.nonNullable.group({ name: ['', [Validators.required, Validators.minLength(2)]], mobile: ['', this.mobile], qualification: [''] });
  picked = signal(''); msg = signal(''); err = signal(''); busy = signal(''); mMsg = signal(''); mErr = signal('');
  bad(f: any, n: string) { const c = f.controls[n]; return c.invalid && (c.touched || c.dirty); }
  goalEn = (k: string) => this.i18n.tEn('goal.' + k);
  pick(key: string) { this.picked.set(key); this.sf.patchValue({ goal: this.goalEn(key) }); document.getElementById('enquire')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  focusMentor(e: Event) { e.preventDefault(); document.getElementById('mentor-form')?.scrollIntoView({ behavior: 'smooth' }); }
  private clean(m: string) { return m.replace(/\D/g, '').slice(-10); }
  async sendStudent() {
    if (this.sf.invalid) { this.sf.markAllAsTouched(); return; }
    this.busy.set('s'); this.err.set(''); this.msg.set(''); const v = this.sf.getRawValue();
    try { const r: any = await this.api.post('/public/enquiries', { ...v, mobile: this.clean(v.mobile), type: 'STUDENT' }); this.msg.set(r?.message || this.i18n.t('enq.thanks')); this.sf.reset(); } catch (e) { this.err.set(errText(e)); } finally { this.busy.set(''); }
  }
  async sendMentor() {
    if (this.mf.invalid) { this.mf.markAllAsTouched(); return; }
    this.busy.set('m'); this.mErr.set(''); this.mMsg.set(''); const v = this.mf.getRawValue();
    try { const r: any = await this.api.post('/public/enquiries', { name: v.name, mobile: this.clean(v.mobile), qualification: v.qualification, type: 'MENTOR' }); this.mMsg.set(r?.message || this.i18n.t('enq.thanks')); this.mf.reset(); } catch (e) { this.mErr.set(errText(e)); } finally { this.busy.set(''); }
  }
}
