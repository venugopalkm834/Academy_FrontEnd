import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/auth/auth.service';

@Component({
  selector: 'ac-member-home', imports: [RouterLink, CurrencyPipe, DatePipe],
  template: `
<p class="hi">{{ greet() }},</p>
<h1 class="page-title nm">{{ h()?.name || auth.user()?.firstName }} 👋</h1>
<div class="wallet">
  <small>Wallet Balance</small>
  <b>{{ (h()?.balance || 0) | currency:'INR':'symbol':'1.0-2' }}</b>
  @if (h()?.benefit > 0) { <span class="ben">👑 Benefit credit {{ h().benefit | currency:'INR':'symbol':'1.0-0' }}</span> }
  <div class="wb"><a routerLink="../wallet">＋ Top Up</a><a routerLink="../withdraw">⬇ Withdraw</a></div>
</div>
@if (h()?.tier === 'PRIME') {
  <div class="prime on"><div><b>👑 {{ h().planName || 'TAC PRIME' }}</b><small>{{ h().validUntil ? 'Valid till ' + (h().validUntil | date:'d MMM y') : 'Lifetime member' }}</small></div></div>
} @else if (h()?.prime) {
  <a class="prime" routerLink="../membership"><div><em>TAC PRIME</em><b>Unlock Premium Benefits</b><small>Pay {{ h().prime.price | currency:'INR':'symbol':'1.0-0' }} • Get {{ h().prime.benefitAmount | currency:'INR':'symbol':'1.0-0' }} Benefits · Cashback · No booking fees</small></div><span>Upgrade to TAC PRIME →</span></a>
}
<h2 class="sub">Quick Actions</h2>
<div class="tiles">
  <a routerLink="../wallet"><span>👛</span><b>Wallet</b><small>Top up & history</small></a>
  <a routerLink="../bookings"><span>🧾</span><b>Bookings</b><small>{{ h()?.bookings || 0 }} active</small></a>
  @if (h()?.referral?.enabled !== false) { <a routerLink="../refer"><span>🎁</span><b>Refer &amp; Earn</b><small>Earn {{ h()?.referral?.percent ?? 10 }}%</small></a> }
  <a routerLink="../coupons"><span>🎟</span><b>Coupons</b><small>{{ h()?.coupons || 0 }} available</small></a>
</div>
<a class="zone" routerLink="../entertainment"><div><h3>Entertainment 🎭</h3><p>Movies • Concerts • Theatre • Sports</p></div><span>Book »</span></a>`,
  styles: [`.hi{margin:0;color:#5b6b85;font-size:14px}.nm{margin:0 0 12px}
  .wallet{background:linear-gradient(135deg,#062b55,#0d4f9c);color:#fff;border-radius:20px;padding:18px;box-shadow:0 8px 24px #062b5540}.wallet small{opacity:.8}.wallet b{display:block;font-size:34px;margin:2px 0 6px}
  .ben{display:inline-block;background:#ffc40026;color:#ffd75e;border-radius:99px;padding:3px 10px;font-size:12px;font-weight:700}
  .wb{display:flex;gap:10px;margin-top:14px}.wb a{flex:1;text-align:center;background:#fff;color:var(--navy);border-radius:12px;padding:10px;font-weight:700;text-decoration:none}.wb a:first-child{background:var(--yellow)}
  .prime em{font-style:normal;background:#062b55;color:#ffd75e;border-radius:6px;padding:1px 7px;font-size:11px;font-weight:800;display:inline-block;margin-bottom:4px}
  .prime{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:12px 0;background:linear-gradient(135deg,#ffd75e,#ffb300);color:#3b2a00;border-radius:16px;padding:14px 16px;text-decoration:none}
  .prime b{display:block;font-size:16px}.prime small{font-size:13px}.prime span{background:#062b55;color:#fff;border-radius:99px;padding:6px 12px;font-weight:700;font-size:13px;white-space:nowrap}.prime.on{background:linear-gradient(135deg,#062b55,#0d4f9c);color:#ffd75e}
  .tiles{display:grid;grid-template-columns:1fr 1fr;gap:10px}.tiles a{background:#fff;border-radius:16px;padding:14px;text-decoration:none;color:var(--navy);box-shadow:0 2px 10px #0a2a5a14;display:flex;flex-direction:column;gap:2px}
  .tiles span{font-size:26px}.tiles small{color:#5b6b85;font-size:12px}
  .zone{display:flex;justify-content:space-between;align-items:center;margin-top:12px;background:#fff;border:2px solid var(--yellow);border-radius:16px;padding:14px 16px;text-decoration:none;color:var(--navy)}.zone h3{margin:0}.zone p{margin:2px 0 0;font-size:13px;color:#5b6b85}.zone span{font-weight:700}`],
})
export class MemberHomeComponent implements OnInit {
  private api = inject(ApiService); auth = inject(AuthService);
  h = signal<any>(null);
  greet = () => { const t = new Date().getHours(); return t < 12 ? 'Good morning' : t < 17 ? 'Good afternoon' : 'Good evening'; };
  async ngOnInit() { try { this.h.set(await this.api.get('/member/home')); } catch { /* optional */ } }
}
