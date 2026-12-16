import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-home', imports: [RouterLink, CurrencyPipe],
  template: `
<h1 class="page-title">Admin Dashboard</h1>
@if (error()) { <div class="note err">{{ error() }}</div> }
@if (d(); as x) {
  <h2 class="sub">Needs your attention</h2>
  <div class="stats">
    <a class="stat hot" routerLink="../payments"><b>{{ x.pendingTopups }}</b><span>Top-ups to verify</span></a>
    <a class="stat hot" routerLink="../withdrawals"><b>{{ x.withdrawalsPending }}</b><span>Withdrawals to pay</span></a>
    <a class="stat hot" routerLink="../coupons"><b>{{ x.couponSells }}</b><span>Coupon sell requests</span></a>
    <a class="stat hot" routerLink="../franchises"><b>{{ x.franchises.pending }}</b><span>Franchise approvals</span></a>
  </div>
  <h2 class="sub">Coupons &amp; wallet credits</h2>
  <div class="stats">
    <a class="stat" routerLink="../coupons"><b>{{ x.coupons.active }}</b><span>Active coupons ({{ x.coupons.expiringSoon }} expiring soon)</span></a>
    <a class="stat" routerLink="../coupons"><b>{{ x.coupons.salesRevenue | currency:'INR':'symbol':'1.0-0' }}</b><span>Coupon sales revenue</span></a>
    <a class="stat" routerLink="../wallets"><b>{{ x.coupons.creditsIssued | currency:'INR':'symbol':'1.0-0' }}</b><span>Wallet credits issued on coupon sell</span></a>
    <a class="stat" routerLink="../wallets"><b>{{ x.coupons.creditsThisMonth | currency:'INR':'symbol':'1.0-0' }}</b><span>Credits this month · avg {{ x.coupons.avgCredit | currency:'INR':'symbol':'1.0-0' }}</span></a>
  </div>
  <div class="actions"><a class="btn-yellow sm" routerLink="../coupons">＋ Add new coupon</a></div>
  <h2 class="sub">Franchise partners</h2>
  <div class="stats">
    <a class="stat" routerLink="../franchises"><b>{{ x.franchises.total }}</b><span>Total partners</span></a>
    <a class="stat" routerLink="../franchises"><b>{{ x.franchises.active }}</b><span>Active</span></a>
    <a class="stat" routerLink="../franchises"><b>{{ x.franchises.revenue | currency:'INR':'symbol':'1.0-0' }}</b><span>Member business</span></a>
    <a class="stat" routerLink="../franchises"><b>{{ x.franchises.royalty | currency:'INR':'symbol':'1.0-0' }}</b><span>Commission earned</span></a>
  </div>
  <h2 class="sub">Members &amp; wallets</h2>
  <div class="stats">
    <a class="stat" routerLink="../members"><b>{{ x.members }}</b><span>Registered members</span></a>
    <a class="stat" routerLink="../members"><b>{{ x.primeMembers }}</b><span>TAC PRIME members</span></a>
    <a class="stat" routerLink="../wallets"><b>{{ x.walletTotal | currency:'INR':'symbol':'1.0-0' }}</b><span>In member wallets</span></a>
    <a class="stat" routerLink="../wallets"><b>{{ x.benefitTotal | currency:'INR':'symbol':'1.0-0' }}</b><span>Benefit credit issued</span></a>
    <a class="stat" routerLink="../bookings"><b>{{ x.bookings }}</b><span>Entertainment bookings</span></a>
    <a class="stat" routerLink="../referrals"><b>{{ x.referralsRewarded }} / {{ x.referrals }}</b><span>Referrals rewarded</span></a>
  </div>
  <h2 class="sub">Revenue</h2>
  <div class="stats">
    <div class="stat"><b>{{ x.revenue.topups | currency:'INR':'symbol':'1.0-0' }}</b><span>Wallet top-ups</span></div>
    <div class="stat"><b>{{ x.revenue.plans | currency:'INR':'symbol':'1.0-0' }}</b><span>TAC PRIME sales</span></div>
    <div class="stat"><b>{{ x.revenue.bookings | currency:'INR':'symbol':'1.0-0' }}</b><span>Entertainment bookings</span></div>
  </div>
  <div class="actions"><a class="btn-sm yellow" routerLink="../franchises">Franchise partners</a><a class="btn-sm yellow" routerLink="../plans">Membership plans</a><a class="btn-sm ghost" routerLink="../settings">Settings</a></div>
}`,
})
export class AdminHomeComponent implements OnInit {
  private api = inject(ApiService);
  d = signal<any>(null); error = signal('');
  async ngOnInit() { try { this.d.set(await this.api.get('/admin/dashboard')); } catch (e) { this.error.set(errText(e)); } }
}
