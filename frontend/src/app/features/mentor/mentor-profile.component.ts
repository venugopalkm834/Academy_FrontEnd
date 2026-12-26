import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { errText } from '../../core/utils/error.util';

@Component({
  selector: 'ac-mentor-profile', imports: [ReactiveFormsModule, TPipe],
  template: `
<h1 class="page-title">👤 {{ 'nav.profile' | t }}</h1>
<p class="muted">{{ name() }} · {{ phone() }}</p>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
<form class="card form" [formGroup]="f" (ngSubmit)="save()">
  <label>{{ 'm.pTitle' | t }}<input formControlName="title" maxlength="60" placeholder="Career Mentor"></label>
  <label>{{ 'm.pExp' | t }}<input formControlName="experience" maxlength="40" placeholder="8 years"></label>
  <label>WhatsApp<input formControlName="whatsapp" inputmode="numeric" maxlength="15" placeholder="9876543210"></label>
  <label>{{ 'm.pBio' | t }}<textarea rows="3" formControlName="bio" maxlength="400"></textarea></label>
  <button class="btn-ind" [disabled]="busy()">{{ 'common.save' | t }}</button></form>`,
})
export class MentorProfileComponent implements OnInit {
  private api = inject(ApiService); private fb = inject(FormBuilder); private i18n = inject(I18nService);
  name = signal(''); phone = signal(''); msg = signal(''); err = signal(''); busy = signal(false);
  f = this.fb.nonNullable.group({ title: [''], experience: [''], whatsapp: [''], bio: [''] });
  async ngOnInit() { const p = await this.api.get('/mentor/profile'); this.name.set(p.name); this.phone.set(p.phone); this.f.patchValue({ title: p.title || '', experience: p.experience || '', whatsapp: p.whatsapp || '', bio: p.bio || '' }); }
  async save() { this.busy.set(true); this.err.set(''); this.msg.set(''); try { await this.api.put('/mentor/profile', this.f.getRawValue()); this.msg.set(this.i18n.t('common.saved')); } catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); } }
}
