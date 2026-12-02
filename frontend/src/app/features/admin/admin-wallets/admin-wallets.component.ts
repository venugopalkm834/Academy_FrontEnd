import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-wallets', imports: [ReactiveFormsModule, CurrencyPipe, DatePipe],
  template: `
<h1 class="page-title">Member Wallets</h1>
<p class="muted small">Total in all member wallets: <b>{{ total() | currency:'INR':'symbol':'1.0-2' }}</b>. Top-ups are approved under Payments.</p>
<form class="card form" [formGroup]="form" (ngSubmit)="adjust()">
  <h3>Add or deduct money manually</h3>
  <div class="grid">
    <label>Member mobile *<input formControlName="mobile" inputmode="numeric" maxlength="10" placeholder="10-digit mobile"></label>
    <label>Action<select formControlName="direction"><option value="CREDIT">Add money</option><option value="DEBIT">Deduct money</option></select></label>
    <label>Amount (₹) *<input type="number" min="1" formControlName="amount"></label>
    <label class="full">Reason * (shown to the member)<input formControlName="note"></label>
  </div>
  @if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
  <div class="actions"><button class="btn-blue" [disabled]="busy()">Apply</button></div>
</form>
<h2 class="sub">Transactions</h2>
<div class="search"><input type="search" placeholder="Member name or mobile" [value]="q()" (input)="q.set($any($event.target).value)" (keyup.enter)="load()"><button class="btn-blue sm" type="button" (click)="load()">Search</button></div>
@if (!items().length) { <p class="empty">No transactions.</p> }
<div class="list">
  @for (t of items(); track t._id) {
    <article class="item tx"><div><b>{{ t.user?.name }}</b> <span class="small muted">{{ t.user?.phone }}</span><div class="small muted">{{ t.type }} · {{ t.note }} · {{ t.createdAt | date:'d MMM y, h:mm a' }}</div></div>
      <div class="amt" [class.cr]="t.direction === 'CREDIT'" [class.dr]="t.direction === 'DEBIT'">{{ t.direction === 'CREDIT' ? '+' : '−' }}{{ t.amount | currency:'INR':'symbol':'1.0-2' }}</div></article>
  }
</div>`,
  styles: ['.tx{display:flex;justify-content:space-between;gap:10px;align-items:center}.amt{font-weight:700}.cr{color:var(--green)}.dr{color:var(--red)}'],
})
export class AdminWalletsComponent implements OnInit {
  private fb = inject(FormBuilder); private api = inject(ApiService);
  items = signal<any[]>([]); total = signal(0); q = signal(''); msg = signal(''); err = signal(''); busy = signal(false);
  form = this.fb.nonNullable.group({ mobile: ['', [Validators.required, Validators.pattern(/^\d{10}$/)]], direction: ['CREDIT'], amount: [0, [Validators.required, Validators.min(1)]], note: ['', [Validators.required, Validators.minLength(3)]] });
  ngOnInit() { this.load(); }
  async load() { try { const r = await this.api.get('/admin/wallets/txns', { q: this.q() }); this.items.set(r.items); this.total.set(r.total); } catch (e) { this.err.set(errText(e)); } }
  async adjust() {
    if (this.form.invalid) { this.form.markAllAsTouched(); this.err.set('Enter a 10-digit mobile number, an amount and a reason.'); return; }
    const v = this.form.getRawValue(); if (!confirm(`${v.direction === 'CREDIT' ? 'Add' : 'Deduct'} ₹${v.amount} ${v.direction === 'CREDIT' ? 'to' : 'from'} ${v.mobile}?`)) return;
    this.busy.set(true); this.err.set(''); this.msg.set('');
    try { this.msg.set((await this.api.post('/admin/wallets/adjust', v)).message); this.form.patchValue({ amount: 0, note: '' }); await this.load(); } catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
}
