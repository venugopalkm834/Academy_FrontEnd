import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-mentors', imports: [ReactiveFormsModule, CurrencyPipe],
  template: `
<h1 class="page-title">Mentors</h1>
<div class="actions"><button class="btn-yellow sm" type="button" (click)="open()">＋ Add mentor</button></div>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
@if (show()) {
<form class="card form" [formGroup]="f" (ngSubmit)="save()"><h3>{{ editId() ? 'Edit mentor' : 'New mentor' }}</h3>
  <div class="grid">
    <label>Full name *<input formControlName="name"></label>
    <label>Mobile (login) *<input formControlName="mobile" inputmode="numeric" maxlength="10" [readonly]="!!editId()"></label>
    <label>Email<input formControlName="email" type="email"></label>
    <label>City<input formControlName="city"></label>
    <label>Title<input formControlName="title" placeholder="Career Mentor"></label>
    <label>Experience<input formControlName="experience" placeholder="8 years"></label>
    <label>WhatsApp<input formControlName="whatsapp" inputmode="numeric" maxlength="15"></label>
    <label>{{ editId() ? 'New password (leave empty to keep)' : 'Password *' }}<input formControlName="password" type="text" autocomplete="new-password"></label>
    <label class="full">About<textarea rows="2" formControlName="bio"></textarea></label>
  </div>
  <div class="actions"><button class="btn-blue" [disabled]="busy()">Save</button><button class="btn-sm ghost" type="button" (click)="show.set(false)">Cancel</button></div></form> }
<div class="list">@for (m of items(); track m.id) { <div class="item"><div class="oh"><b>{{ m.name }}</b><span class="pill2" [class.ok]="m.status === 'ACTIVE'">{{ m.status }}</span></div>
  <small class="muted">{{ m.title }} {{ m.experience ? '· ' + m.experience : '' }} · 📞 {{ m.phone }}</small><div class="small">👥 {{ m.students }} students · 💰 {{ m.wallet | currency:'INR':'symbol':'1.0-0' }} in wallet</div>
  <div class="actions"><button class="btn-sm yellow" type="button" (click)="open(m)">Edit / reset password</button>
    <button class="btn-sm ghost" type="button" (click)="toggle(m)">{{ m.status === 'ACTIVE' ? 'Suspend' : 'Activate' }}</button><button class="btn-sm red" type="button" (click)="del(m)">Delete</button></div></div> }
  @if (!items().length) { <p class="empty">No mentors yet. Add one so students can be assigned.</p> }</div>`,
})
export class AdminMentorsComponent implements OnInit {
  private api = inject(ApiService); private fb = inject(FormBuilder);
  items = signal<any[]>([]); show = signal(false); editId = signal(''); msg = signal(''); err = signal(''); busy = signal(false);
  f = this.fb.nonNullable.group({ name: ['', [Validators.required, Validators.minLength(2)]], mobile: ['', [Validators.required, Validators.pattern(/^[6-9]\d{9}$/)]], email: [''], city: [''], title: [''], experience: [''], whatsapp: [''], bio: [''], password: [''] });
  async ngOnInit() { await this.load(); }
  async load() { this.items.set((await this.api.get('/admin/mentors')).items); }
  open(m?: any) { this.err.set(''); this.msg.set(''); this.editId.set(m?.id || ''); this.f.reset({ name: m?.name || '', mobile: m?.phone || '', email: m?.email || '', city: m?.city || '', title: m?.title || '', experience: m?.experience || '', whatsapp: m?.whatsapp || '', bio: m?.bio || '', password: '' }); this.show.set(true); }
  async save() {
    this.err.set(''); this.msg.set(''); const v: any = this.f.getRawValue();
    if (this.f.controls.name.invalid || this.f.controls.mobile.invalid) { this.f.markAllAsTouched(); this.err.set('Enter the name and a 10-digit mobile number.'); return; }
    if (!this.editId() && (v.password || '').length < 6) { this.err.set('Password must be at least 6 characters.'); return; }
    if (this.editId() && !v.password) delete v.password; if (this.editId()) delete v.mobile;
    this.busy.set(true);
    try { const r: any = this.editId() ? await this.api.put(`/admin/mentors/${this.editId()}`, v) : await this.api.post('/admin/mentors', v); this.msg.set(r?.message || 'Saved.'); this.show.set(false); await this.load(); }
    catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
  async toggle(m: any) { try { await this.api.put(`/admin/mentors/${m.id}/status`, { status: m.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' }); await this.load(); } catch (e) { this.err.set(errText(e)); } }
  async del(m: any) { if (!confirm(`Delete ${m.name}?`)) return; try { await this.api.delete(`/admin/mentors/${m.id}`); await this.load(); } catch (e) { this.err.set(errText(e)); } }
}
