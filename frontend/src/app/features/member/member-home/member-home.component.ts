import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AccessService } from '../../../core/services/access.service';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { BannerSliderComponent } from '../../../shared/components/banner-slider/banner-slider.component';

const ICON: Record<string, string> = { COURSES: '📚', SHOPPING: '🛍', TOUR: '🧳', EVENTS: '📅' };
const SUB: Record<string, string> = { COURSES: 'Learning & courses', SHOPPING: 'Products & gear', TOUR: 'Travel & tours', EVENTS: 'Workshops & events' };

@Component({
  selector: 'ac-member-home', imports: [BannerSliderComponent, RouterLink, CurrencyPipe], styleUrl: './member-home.component.scss',
  template: `
<ac-banner-slider placement="MEMBER" />
<h1 class="page-title">Hi, {{ auth.user()?.firstName }} 👋</h1>
<p class="muted small">Welcome back to your dashboard</p>
@if (acc(); as a) {
  @if (a.inTrial && a.requiredAt !== 'NONE') { <div class="note ok">🎁 Free access: {{ a.daysLeft }} day(s) left.</div> }
  @if (a.needsMembershipPayment) { <div class="note warn">Your free period has ended. <a routerLink="../membership"><b>Pay the membership fee ({{ a.membershipFee | currency:'INR':'symbol':'1.0-0' }}) →</b></a></div> }
  @else if (!a.membershipActive) { <div class="note warn">🪪 Activate your membership for your digital ID card. <a routerLink="../membership"><b>Choose a plan →</b></a></div> }
}
<div class="wallet">
  <div class="wcard"><span class="wi">👛</span><div><small>Wallet Balance</small><b>{{ (h()?.balance || 0) | currency:'INR':'symbol':'1.0-2' }}</b><em>Available to spend</em></div></div>
  <a class="topup" routerLink="../wallet">＋ Top Up</a>
</div>
<a class="zone" routerLink="../offers"><div><h3>Club Free Offer Zone 🔥</h3><p>Exclusive member deals and offers just for you{{ h()?.offers ? ' · ' + h().offers + ' live' : '' }}</p></div><span>View All »</span></a>
<div class="tiles">
  <a routerLink="../coupons"><span>🎟</span><b>Pay &amp; Get Discount Coupon</b><small>Pay now &amp; get coupon{{ h()?.activeCoupons ? ' · ' + h().activeCoupons + ' active' : '' }}</small></a>
  @if (h()?.referral?.enabled !== false) { <a routerLink="../refer"><span>🎁</span><b>Refer &amp; Earn</b><small>Invite friends, earn ₹{{ h()?.referral?.reward ?? 100 }}</small></a> }
  <a routerLink="../wallet"><span>👛</span><b>My Wallet</b><small>Top up &amp; history</small></a>
</div>
<h2 class="sub">Explore Offers</h2>
<p class="muted small">Choose a category to see member discounts</p>
<div class="cats">
  @for (c of cats(); track c.value) { <a class="cat" [routerLink]="'../offers'" [queryParams]="{ category: c.value }"><span>{{ icon(c.value) }}</span><b>{{ c.label }}</b><small>{{ sub(c.value) }}</small></a> }
</div>`,
})
export class MemberHomeComponent implements OnInit {
  private svc = inject(AccessService); private api = inject(ApiService);
  auth = inject(AuthService);
  acc = signal<any>(null); h = signal<any>(null);
  cats = () => (this.h()?.categories || []).filter((c: any) => ICON[c.value]);
  icon = (v: string) => ICON[v] || '🏷'; sub = (v: string) => SUB[v] || '';
  async ngOnInit() {
    try { this.acc.set(await this.svc.load()); } catch { /* optional */ }
    try { this.h.set(await this.api.get('/member/home')); } catch { /* optional */ }
  }
}
