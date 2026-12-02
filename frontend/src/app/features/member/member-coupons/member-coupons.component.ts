import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

const ST: Record<string, string> = { ACTIVE: 'Active', USED: 'Used', CANCELLED: 'Cancelled', EXPIRED: 'Expired' };

@Component({
  selector: 'ac-member-coupons', imports: [CurrencyPipe, DatePipe, RouterLink],
  template: `
<h1 class="page-title">Pay &amp; Get Discount Coupon 🎟</h1>
<p class="muted small">Pay from your wallet and get a discount coupon instantly. Wallet balance: <b>{{ balance() | currency:'INR':'symbol':'1.0-2' }}</b> · <a routerLink="../wallet">Top up</a></p>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (error()) { <div class="note err">{{ error() }}</div> }
<h2 class="sub">Available coupons</h2>
@if (loaded() && !plans().length) { <p class="empty">No coupons are on sale right now.</p> }
<div class="grid3">
  @for (p of plans(); track p._id) {
    <article class="cpn">
      @if (p.imageUrl) { <img [src]="p.imageUrl" [alt]="p.title" loading="lazy"> }
      <div class="body"><h3>{{ p.title }}</h3>@if (p.brand) { <div class="small muted">{{ p.brand }}</div> }
        <p class="deal">Pay <b>{{ p.price | currency:'INR':'symbol':'1.0-0' }}</b> → get <b>{{ p.value | currency:'INR':'symbol':'1.0-0' }}</b> off</p>
        @if (p.description) { <p class="small">{{ p.description }}</p> }
        <p class="small muted">Valid {{ p.validityDays }} days after purchase@if (p.left !== null) { · {{ p.left }} left }</p>
        @if (p.terms) { <p class="small muted">T&amp;C: {{ p.terms }}</p> }
        <button class="btn-blue" type="button" [disabled]="p.soldOut || busy() === p._id" (click)="buy(p)">{{ p.soldOut ? 'Sold out' : busy() === p._id ? 'Please wait…' : 'Pay ' + (p.price | currency:'INR':'symbol':'1.0-0') + ' & get coupon' }}</button></div>
    </article>
  }
</div>
<h2 class="sub">My coupons</h2>
@if (!mine().length) { <p class="empty">You have not bought any coupon yet.</p> }
<div class="list">
  @for (c of mine(); track c._id) {
    <article class="item"><div class="oh"><h3>{{ c.title }}</h3><span class="badge" [class.ok]="c.status === 'ACTIVE'" [class.bad]="c.status !== 'ACTIVE'">{{ st(c.status) }}</span></div>
      <div class="cp"><code>{{ c.code }}</code><button class="btn-sm" type="button" (click)="copy(c.code)">{{ copied() === c.code ? 'Copied ✓' : 'Copy' }}</button></div>
      <p class="small muted">Worth {{ c.value | currency:'INR':'symbol':'1.0-0' }} · {{ c.status === 'USED' ? 'Used ' + (c.usedAt | date:'d MMM y') : 'Valid till ' + (c.expiresAt | date:'d MMM y') }}</p>
      @if (c.terms) { <p class="small muted">T&amp;C: {{ c.terms }}</p> }</article>
  }
</div>`,
  styles: [`.grid3{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px} .cpn{background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 3px 12px #062b5518} .cpn img{width:100%;height:130px;object-fit:cover;display:block}
  .body{padding:12px 14px;display:flex;flex-direction:column;gap:6px} .body h3{margin:0} .deal{margin:0;font-size:15px;color:var(--navy)} .cp{display:inline-flex;gap:8px;align-items:center;border:1px dashed var(--navy);border-radius:10px;padding:6px 10px;margin:6px 0} code{font-weight:700;letter-spacing:1px}`],
})
export class MemberCouponsComponent implements OnInit {
  private api = inject(ApiService);
  plans = signal<any[]>([]); mine = signal<any[]>([]); balance = signal(0); msg = signal(''); error = signal(''); busy = signal(''); copied = signal(''); loaded = signal(false);
  st = (s: string) => ST[s] || s;
  ngOnInit() { this.load(); }
  async load() {
    try {
      const [p, m, w] = await Promise.all([this.api.get('/member/coupons/plans'), this.api.get('/member/coupons/mine'), this.api.get('/member/wallet')]);
      this.plans.set(p.items); this.mine.set(m.items); this.balance.set(w.balance);
    } catch (e) { this.error.set(errText(e)); }
    this.loaded.set(true);
  }
  async buy(p: any) {
    if (!confirm(`Pay ₹${p.price} from your wallet for "${p.title}"?`)) return;
    this.error.set(''); this.msg.set(''); this.busy.set(p._id);
    try { const r = await this.api.post('/member/coupons/buy', { planId: p._id }); this.msg.set(`Done! Your coupon code is ${r.coupon.code}.`); }
    catch (e: any) { this.error.set(e?.status === 402 ? errText(e) + ' Please top up your wallet first.' : errText(e)); }
    this.busy.set(''); await this.load();
  }
  async copy(t: string) { try { await navigator.clipboard.writeText(t); this.copied.set(t); setTimeout(() => this.copied.set(''), 1500); } catch { /* clipboard unavailable */ } }
}
