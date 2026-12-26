import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { errText } from '../../../core/utils/error.util';

// Withdrawals for students (referral earnings), mentors (income wallet) and franchise partners (commission). The route's data.base says which.
@Component({
  selector: 'ac-member-withdraw', imports: [ReactiveFormsModule, CurrencyPipe, DatePipe, RouterLink],
  template: `
<h1 class="page-title">{{ tr('wd.title.' + kind) }} 🏦</h1>
@if (d(); as x) {
  <div class="bal"><small>{{ tr('wd.canWithdraw') }}</small><b>{{ x.available | currency:'INR':'symbol':'1.0-2' }}</b>
    <em>{{ tr('wd.earned.' + kind) }} {{ x.earned | currency:'INR':'symbol':'1.0-0' }} · {{ tr('wd.already') }} {{ x.withdrawn | currency:'INR':'symbol':'1.0-0' }}</em></div>
  @if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }

  <form class="card form" [formGroup]="bank" (ngSubmit)="saveBank()">
    <h3>1. {{ tr('wd.bank') }}</h3>
    <p class="muted small">{{ tr('wd.bankNote') }}</p>
    <div class="grid">
      <label>{{ tr('wd.holder') }} *<input formControlName="accountName"></label>
      <label>{{ tr('wd.bankName') }} *<input formControlName="bankName"></label>
      <label>{{ tr('wd.account') }} *<input inputmode="numeric" formControlName="accountNumber">@if (bad('accountNumber')) { <small class="err">{{ tr('wd.digits') }}</small> }</label>
      <label>IFSC *<input formControlName="ifsc" style="text-transform:uppercase" maxlength="11">@if (bad('ifsc')) { <small class="err">SBIN0001234</small> }</label>
      <label class="full">UPI ID ({{ tr('common.optional') }})<input formControlName="upiId"></label>
    </div>
    <div class="actions"><button class="btn-blue" [disabled]="busy()">{{ x.bank ? tr('wd.update') : tr('common.save') }}</button></div>
  </form>

  <form class="card form" [formGroup]="wd" (ngSubmit)="withdraw()">
    <h3>2. {{ tr('wd.withdraw') }}</h3>
    @if (!x.bank) { <p class="note warn">{{ tr('wd.saveFirst') }}</p> }
    @else if (x.available < x.min) { <p class="note">{{ tr('wd.minNote', { min: x.min }) }} <a [routerLink]="kind === 'MEMBER' ? '../refer' : kind === 'MENTOR' ? '../students' : '../members'">→</a></p> }
    @else {
      <label>{{ tr('wd.amount', { min: x.min }) }}<input type="number" formControlName="amount" [min]="x.min" [max]="x.available"></label>
      <div class="actions"><button type="button" class="btn-sm ghost" (click)="wd.patchValue({ amount: x.available })">{{ tr('wd.all') }}</button><button class="btn-blue" [disabled]="busy()">{{ tr('wd.request') }}</button></div>
    }
    <p class="muted small">{{ tr('wd.note.' + kind) }}</p>
  </form>

  <h2 class="sub">{{ tr('wd.history') }}</h2>
  @if (!x.items.length) { <p class="empty">{{ tr('wd.none') }}</p> }
  <div class="list">@for (w of x.items; track w._id) {
    <article class="item"><div class="oh"><h3>{{ w.amount | currency:'INR':'symbol':'1.0-0' }}</h3><span class="badge" [class.ok]="w.status === 'PAID'" [class.bad]="w.status === 'REJECTED'">{{ tr(w.status === 'PAID' ? 'wd.paid' : w.status === 'REJECTED' ? 'wd.rejected' : 'wd.waiting') }}</span></div>
      <p class="small muted">{{ w.createdAt | date:'d MMM y, h:mm a' }}{{ w.utr ? ' · Ref ' + w.utr : '' }}{{ w.adminNote ? ' · ' + w.adminNote : '' }}</p></article> }</div>
}`,
  styles: ['.bal{color:#fff;padding:18px;border-radius:18px;background:linear-gradient(135deg,#16a34a,#0d9488);margin:10px 0;small{display:block;opacity:.9} b{font-size:32px;display:block} em{font-style:normal;font-size:12px;opacity:.9}}'],
})
export class MemberWithdrawComponent implements OnInit {
  private fb = inject(FormBuilder); private api = inject(ApiService); private i18n = inject(I18nService);
  base = (inject(ActivatedRoute).snapshot.data['base'] as string) || '/member'; kind: 'MEMBER' | 'MENTOR' | 'FRANCHISE' = this.base === '/franchise' ? 'FRANCHISE' : this.base === '/mentor' ? 'MENTOR' : 'MEMBER';
  tr = (k: string, p?: Record<string, string | number>) => (this.kind === 'FRANCHISE' ? this.i18n.tEn(k, p) : this.i18n.t(k, p)); // the franchise panel stays English
  d = signal<any>(null); msg = signal(''); err = signal(''); busy = signal(false);
  bank = this.fb.nonNullable.group({ accountName: ['', [Validators.required, Validators.minLength(2)]], bankName: ['', [Validators.required, Validators.minLength(2)]], accountNumber: ['', [Validators.required, Validators.pattern(/^\d{6,20}$/)]], ifsc: ['', [Validators.required, Validators.pattern(/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/)]], upiId: [''] });
  wd = this.fb.nonNullable.group({ amount: [0, [Validators.required, Validators.min(1)]] });
  bad(n: string) { const c = this.bank.get(n); return !!c && c.invalid && c.touched; }
  ngOnInit() { this.load(); }
  async load() {
    try { const x = await this.api.get(this.base + '/withdrawals'); this.d.set(x); if (x.bank) this.bank.patchValue({ ...x.bank, upiId: x.bank.upiId || '' }); } catch (e) { this.err.set(errText(e)); }
  }
  async saveBank() {
    if (this.bank.invalid) { this.bank.markAllAsTouched(); this.err.set(this.tr('wd.fixBank')); return; }
    this.busy.set(true); this.err.set(''); this.msg.set('');
    const b: any = this.bank.getRawValue(); if (!b.upiId) delete b.upiId;
    try { this.msg.set((await this.api.put(this.base + '/bank', b)).message); await this.load(); } catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
  async withdraw() {
    const a = this.wd.getRawValue().amount; if (!confirm(this.tr('wd.confirm', { amount: a }))) return;
    this.busy.set(true); this.err.set(''); this.msg.set('');
    try { this.msg.set((await this.api.post(this.base + '/withdrawals', { amount: a })).message); await this.load(); } catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
}
