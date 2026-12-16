import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-member-withdraw', imports: [ReactiveFormsModule, CurrencyPipe, DatePipe, RouterLink],
  template: `
<h1 class="page-title">{{ fr ? 'Withdraw Commission' : 'Withdraw Your Earnings' }} 🏦</h1>
@if (d(); as x) {
  <div class="bal"><small>You can withdraw</small><b>{{ x.available | currency:'INR':'symbol':'1.0-2' }}</b>
    <em>{{ fr ? 'Commission earned' : 'Earned (referral + coupon sales + cashback)' }} {{ x.earned | currency:'INR':'symbol':'1.0-0' }} · already withdrawn {{ x.withdrawn | currency:'INR':'symbol':'1.0-0' }}</em></div>
  @if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }

  <form class="card form" [formGroup]="bank" (ngSubmit)="saveBank()">
    <h3>1. Bank details</h3>
    <p class="muted small">The admin pays your withdrawal to this account. Check the details carefully.</p>
    <div class="grid">
      <label>Account holder name *<input formControlName="accountName"></label>
      <label>Bank name *<input formControlName="bankName"></label>
      <label>Account number *<input inputmode="numeric" formControlName="accountNumber">@if (bad('accountNumber')) { <small class="err">6 to 20 digits</small> }</label>
      <label>IFSC code *<input formControlName="ifsc" style="text-transform:uppercase" maxlength="11">@if (bad('ifsc')) { <small class="err">Like SBIN0001234</small> }</label>
      <label class="full">UPI ID (optional)<input formControlName="upiId"></label>
    </div>
    <div class="actions"><button class="btn-blue" [disabled]="busy()">{{ x.bank ? 'Update bank details' : 'Save bank details' }}</button></div>
  </form>

  <form class="card form" [formGroup]="wd" (ngSubmit)="withdraw()">
    <h3>2. Withdraw</h3>
    @if (!x.bank) { <p class="note warn">Save your bank details first.</p> }
    @else if (x.available < x.min) { <p class="note">You can withdraw once you have at least {{ x.min | currency:'INR':'symbol':'1.0-0' }} of withdrawable earnings. <a [routerLink]="fr ? '../members' : '../refer'">{{ fr ? 'See your members →' : 'Invite friends →' }}</a></p> }
    @else {
      <label>Amount (₹), minimum {{ x.min }}<input type="number" formControlName="amount" [min]="x.min" [max]="x.available"></label>
      <div class="actions"><button type="button" class="btn-sm ghost" (click)="wd.patchValue({ amount: x.available })">Withdraw all</button><button class="btn-blue" [disabled]="busy()">Request withdrawal</button></div>
    }
    <p class="muted small">{{ fr ? 'Your franchise wallet holds your commission. The admin pays each request to your bank account and shares the reference number.' : 'Only referral earnings, coupon sale money and PRIME cashback can be withdrawn. Wallet top-ups and benefit credit stay in the wallet for bookings, coupons and plans.' }}</p>
  </form>

  <h2 class="sub">Withdrawal history</h2>
  @if (!x.items.length) { <p class="empty">No withdrawals yet.</p> }
  <div class="list">@for (w of x.items; track w._id) {
    <article class="item"><div class="oh"><h3>{{ w.amount | currency:'INR':'symbol':'1.0-0' }}</h3><span class="badge" [class.ok]="w.status === 'PAID'" [class.bad]="w.status === 'REJECTED'">{{ w.status === 'PAID' ? 'Paid' : w.status === 'REJECTED' ? 'Rejected' : 'Waiting for admin' }}</span></div>
      <p class="small muted">{{ w.createdAt | date:'d MMM y, h:mm a' }}{{ w.utr ? ' · Ref ' + w.utr : '' }}{{ w.adminNote ? ' · ' + w.adminNote : '' }}</p></article> }</div>
}`,
  styles: ['.bal{color:#fff;padding:18px;border-radius:18px;background:linear-gradient(135deg,#16a34a,#0d9488);margin:10px 0;small{display:block;opacity:.9} b{font-size:32px;display:block} em{font-style:normal;font-size:12px;opacity:.9}}'],
})
export class MemberWithdrawComponent implements OnInit {
  private fb = inject(FormBuilder); private api = inject(ApiService); base = (inject(ActivatedRoute).snapshot.data['base'] as string) || '/member'; fr = this.base === '/franchise';
  d = signal<any>(null); msg = signal(''); err = signal(''); busy = signal(false);
  bank = this.fb.nonNullable.group({ accountName: ['', [Validators.required, Validators.minLength(2)]], bankName: ['', [Validators.required, Validators.minLength(2)]], accountNumber: ['', [Validators.required, Validators.pattern(/^\d{6,20}$/)]], ifsc: ['', [Validators.required, Validators.pattern(/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/)]], upiId: [''] });
  wd = this.fb.nonNullable.group({ amount: [0, [Validators.required, Validators.min(1)]] });
  bad(n: string) { const c = this.bank.get(n); return !!c && c.invalid && c.touched; }
  ngOnInit() { this.load(); }
  async load() {
    try { const x = await this.api.get(this.base + '/withdrawals'); this.d.set(x); if (x.bank) this.bank.patchValue({ ...x.bank, upiId: x.bank.upiId || '' }); } catch (e) { this.err.set(errText(e)); }
  }
  async saveBank() {
    if (this.bank.invalid) { this.bank.markAllAsTouched(); this.err.set('Please fix the bank details.'); return; }
    this.busy.set(true); this.err.set(''); this.msg.set('');
    const b: any = this.bank.getRawValue(); if (!b.upiId) delete b.upiId;
    try { this.msg.set((await this.api.put(this.base + '/bank', b)).message); await this.load(); } catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
  async withdraw() {
    const a = this.wd.getRawValue().amount; if (!confirm(`Withdraw ₹${a} to your bank account?`)) return;
    this.busy.set(true); this.err.set(''); this.msg.set('');
    try { this.msg.set((await this.api.post(this.base + '/withdrawals', { amount: a })).message); await this.load(); } catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
}
