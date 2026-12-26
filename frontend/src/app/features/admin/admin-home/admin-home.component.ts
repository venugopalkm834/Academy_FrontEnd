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
    <a class="stat hot" routerLink="../students"><b>{{ x.unassigned }}</b><span>Students without a mentor</span></a>
    <a class="stat hot" routerLink="../enquiries"><b>{{ x.enquiries.new }}</b><span>New enquiries</span></a>
    <a class="stat hot" routerLink="../payments"><b>{{ x.pendingTopups }}</b><span>Top-ups to verify</span></a>
    <a class="stat hot" routerLink="../withdrawals"><b>{{ x.withdrawalsPending }}</b><span>Withdrawals to pay</span></a>
    <a class="stat hot" routerLink="../franchises"><b>{{ x.franchises.pending }}</b><span>Franchise approvals</span></a>
    <a class="stat hot" routerLink="../services"><b>{{ x.questions.pending }}</b><span>Questions waiting</span></a>
  </div>
  <h2 class="sub">People</h2>
  <div class="stats">
    <a class="stat" routerLink="../students"><b>{{ x.students }}</b><span>Students</span></a>
    <a class="stat" routerLink="../mentors"><b>{{ x.mentors }}</b><span>Mentors</span></a>
    <a class="stat" routerLink="../franchises"><b>{{ x.franchises.active }} / {{ x.franchises.total }}</b><span>Franchise partners active</span></a>
    <a class="stat" routerLink="../wallets"><b>{{ x.walletTotal | currency:'INR':'symbol':'1.0-0' }}</b><span>In wallets</span></a>
    <a class="stat" routerLink="../referrals"><b>{{ x.referralsRewarded }} / {{ x.referrals }}</b><span>Referrals rewarded</span></a>
    <a class="stat" routerLink="../enquiries"><b>{{ x.enquiries.total }}</b><span>Total enquiries</span></a>
  </div>
  <h2 class="sub">Services</h2>
  <div class="stats">
    <a class="stat" routerLink="../services"><b>{{ x.consultations.booked }}</b><span>Consultations booked</span></a>
    <a class="stat" routerLink="../services"><b>{{ x.consultations.completed }}</b><span>Consultations completed</span></a>
    <a class="stat" routerLink="../services"><b>{{ x.subscriptions }}</b><span>Active monthly students</span></a>
    <a class="stat" routerLink="../services"><b>{{ x.jobSupportOpen }}</b><span>Job support open</span></a>
  </div>
  <h2 class="sub">Sales</h2>
  <div class="stats">
    <div class="stat"><b>{{ x.sales.total | currency:'INR':'symbol':'1.0-0' }}</b><span>Total service sales</span></div>
    <div class="stat"><b>{{ x.sales.questions | currency:'INR':'symbol':'1.0-0' }}</b><span>Questions</span></div>
    <div class="stat"><b>{{ x.sales.consultations | currency:'INR':'symbol':'1.0-0' }}</b><span>Consultations</span></div>
    <div class="stat"><b>{{ x.sales.monthly | currency:'INR':'symbol':'1.0-0' }}</b><span>Monthly guidance</span></div>
    <div class="stat"><b>{{ x.topups | currency:'INR':'symbol':'1.0-0' }}</b><span>Wallet top-ups</span></div>
  </div>
  <div class="actions"><a class="btn-sm yellow" routerLink="../mentors">Mentors</a><a class="btn-sm yellow" routerLink="../enquiries">Enquiries</a><a class="btn-sm ghost" routerLink="../settings">Prices &amp; settings</a></div>
}`,
})
export class AdminHomeComponent implements OnInit {
  private api = inject(ApiService);
  d = signal<any>(null); error = signal('');
  async ngOnInit() { try { this.d.set(await this.api.get('/admin/dashboard')); } catch (e) { this.error.set(errText(e)); } }
}
