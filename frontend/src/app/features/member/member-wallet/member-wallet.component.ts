import { Component, NgZone, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { PaymentFormComponent } from '../../../shared/components/payment-form/payment-form.component';
import { loadRazorpay } from '../../../core/utils/razorpay';
import { errText } from '../../../core/utils/error.util';

const TYPE: Record<string, string> = { TOPUP: 'Wallet top-up', REFERRAL: 'Referral bonus', ADMIN: 'Admin adjustment', WITHDRAWAL: 'Withdrawal', WITHDRAWAL_REFUND: 'Withdrawal refund', PRIME: 'TAC PRIME plan', PRIME_BENEFIT: 'TAC PRIME benefit credit', BOOKING: 'Entertainment booking', BOOKING_REFUND: 'Booking refund', COUPON_BUY: 'Coupon purchase', COUPON_SELL: 'Coupon sold', CASHBACK: 'PRIME cashback' };

@Component({
  selector: 'ac-member-wallet', imports: [PaymentFormComponent, CurrencyPipe, DatePipe, RouterLink],
  template: `
<h1 class="page-title">My Wallet</h1>
<div class="bal"><small>Wallet Balance</small><b>{{ (d()?.balance || 0) | currency:'INR':'symbol':'1.0-2' }}</b><em>Available for bookings, coupons and plans</em>@if (d()?.benefit > 0) { <span class="ben">👑 Benefit credit: {{ d().benefit | currency:'INR':'symbol':'1.0-2' }} (used first on bookings)</span> }<a class="wd" routerLink="../withdraw">🏦 Withdraw earnings</a></div>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (error()) { <div class="note err">{{ error() }}</div> }
@if (d()?.pending?.length) { <div class="note">⏳ {{ d().pending.length }} top-up(s) waiting for admin verification.</div> }
<form class="card form" (submit)="$event.preventDefault()">
  <button type="button" class="hd" (click)="topOpen.set(!topOpen())"><span>＋ Top Up</span><small>{{ topOpen() ? 'Hide ▴' : 'Show ▾' }}</small></button>
  @if (topOpen()) {
  <div class="chips">@for (a of quick; track a) { <button type="button" class="chip" [class.on]="amount() === a" (click)="amount.set(a)">₹{{ a }}</button> }</div>
  <label>Amount (₹) – minimum {{ d()?.topupMin || 100 }}<input type="number" min="1" [value]="amount() || ''" (input)="amount.set(+$any($event.target).value)"></label>
  @if (valid()) {
    <div class="actions">
      @if (d()?.gateway?.enabled) { <button type="button" class="btn-blue" [disabled]="busy()" (click)="payOnline()">Pay online (UPI / card)</button> }
      <button type="button" class="btn-sm ghost" (click)="manual.set(!manual())">{{ manual() ? 'Hide' : 'Pay by UPI & upload screenshot' }}</button>
    </div>
    @if (manual()) { <ac-payment-form payUrl="/member/wallet/topup/manual" [extra]="{ amount: amount() }" [amount]="amount()" (paid)="paidManual()" /> }
  } @else { <p class="muted small">Enter an amount of at least ₹{{ d()?.topupMin || 100 }} to continue.</p> }
  }
</form>
<button type="button" class="hd hist" (click)="histOpen.set(!histOpen())"><span>History</span><small>{{ histOpen() ? 'Hide ▴' : 'Show ▾' }}</small></button>
@if (histOpen()) {
@if (!d()?.txns?.length) { <p class="empty">No wallet activity yet.</p> }
<div class="list sm">
  @for (t of d()?.txns || []; track t._id) {
    <article class="item tx"><div><b>{{ label(t.type) }}</b><div class="small muted">{{ t.note }} · {{ t.createdAt | date:'d MMM y, h:mm a' }}</div></div>
      <div class="amt" [class.cr]="t.direction === 'CREDIT'" [class.dr]="t.direction === 'DEBIT'">{{ t.direction === 'CREDIT' ? '+' : '−' }}{{ t.amount | currency:'INR':'symbol':'1.0-2' }}<div class="small muted">Bal {{ t.balanceAfter | currency:'INR':'symbol':'1.0-2' }}</div></div></article>
  }
</div>
}`,
  styles: [`.ben{display:block;margin-top:6px;color:#ffd75e;font-size:13px;font-weight:700}.hd{display:flex;width:100%;justify-content:space-between;align-items:center;background:none;border:0;padding:2px 0;font-size:15px;font-weight:700;color:var(--navy);cursor:pointer}.hd small{font-size:12px;font-weight:600;color:#5b6b85}.hist{margin:14px 0 4px}.sm .item{padding:8px 10px}.sm .tx b{font-size:13px}.sm .small{font-size:11.5px}.sm .amt{font-size:13px}.wd{display:inline-block;margin-top:8px;margin-left:10px;color:#fff;background:#fff3;padding:4px 10px;border-radius:8px;text-decoration:none;font-size:13px}.bal { color:#fff; padding:18px; border-radius:18px; background:linear-gradient(135deg,#5b7cfa,#8b5cf6); margin:10px 0; small{display:block;opacity:.9} b{font-size:32px;display:block} em{font-style:normal;font-size:12px;opacity:.9} }
  .chip.on { background: var(--navy); color:#fff; } .tx { display:flex; justify-content:space-between; gap:10px; align-items:center; } .amt { text-align:right; font-weight:700; } .cr { color: var(--green); } .dr { color: var(--red); }`],
})
export class MemberWalletComponent implements OnInit {
  private api = inject(ApiService); private zone = inject(NgZone);
  d = signal<any>(null); msg = signal(''); error = signal(''); busy = signal(false); manual = signal(false); topOpen = signal(true); histOpen = signal(true); amount = signal(0);
  quick = [100, 250, 500, 1000, 2000];
  label = (t: string) => TYPE[t] || t;
  valid = () => this.amount() >= (this.d()?.topupMin || 100);
  ngOnInit() { this.load(); }
  async load() { try { this.d.set(await this.api.get('/member/wallet')); } catch (e) { this.error.set(errText(e)); } }
  async paidManual() { this.manual.set(false); this.amount.set(0); this.msg.set('Top-up submitted. Your balance updates as soon as the admin verifies it.'); await this.load(); }
  async payOnline() {
    this.error.set(''); this.msg.set(''); this.busy.set(true);
    try {
      const o = await this.api.post('/member/wallet/topup/checkout', { amount: this.amount() });
      await loadRazorpay();
      const rz = new window.Razorpay({
        key: o.keyId, amount: o.amount, currency: o.currency, order_id: o.orderId, name: 'The Academic Club', description: o.planName, prefill: o.prefill, theme: { color: '#062B55' },
        // The browser only reports the result; the server verifies the signature before crediting anything.
        handler: (r: any) => this.zone.run(async () => { try { this.msg.set((await this.api.post('/member/wallet/topup/verify', r)).message); this.amount.set(0); } catch (e) { this.error.set(errText(e)); } this.busy.set(false); await this.load(); }),
        modal: { ondismiss: () => this.zone.run(() => this.busy.set(false)) },
      });
      rz.on('payment.failed', (r: any) => this.zone.run(() => { this.error.set(r?.error?.description || 'The payment failed. Please try again.'); this.busy.set(false); }));
      rz.open();
    } catch (e) { this.error.set(errText(e)); this.busy.set(false); }
  }
}
