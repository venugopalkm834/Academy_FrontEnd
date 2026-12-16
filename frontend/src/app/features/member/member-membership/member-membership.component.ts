import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';
import { ConfirmSheetComponent } from '../../../shared/components/confirm-sheet/confirm-sheet.component';

@Component({
  selector: 'ac-member-membership', imports: [CurrencyPipe, DatePipe, RouterLink, ConfirmSheetComponent],
  template: `
<h1 class="page-title">Membership Plans 👑</h1>
@if (error()) { <div class="note err">{{ error() }}</div> } @if (msg()) { <div class="note ok">{{ msg() }}</div> }
@if (d(); as x) {
  <p class="muted small">You are on <b>{{ x.view.tier === 'PRIME' ? x.view.planName : 'Basic (Free)' }}</b>@if (x.view.tier === 'PRIME' && x.view.validUntil) { · valid till {{ x.view.validUntil | date:'d MMM y' }} }</p>
  <div class="plans">
    @for (p of x.plans; track p._id) {
      <article class="plan" [class.pr]="p.tier === 'PRIME'">
        @if (p.popular) { <em>POPULAR</em> }
        <h3>{{ p.name }}</h3>
        <div class="price">{{ p.price > 0 ? (p.price | currency:'INR':'symbol':'1.0-0') : 'Free' }}</div>
        @if (p.benefitAmount > 0) { <div class="ben">Pay {{ p.price | currency:'INR':'symbol':'1.0-0' }} • Get {{ p.benefitAmount | currency:'INR':'symbol':'1.0-0' }} Benefits</div> }
        @if (p.description) { <p class="small">{{ p.description }}</p> }
        <ul>
          @if (p.bookingCashbackPercent) { <li>{{ p.bookingCashbackPercent }}% cashback on bookings</li> }
          @if (p.waiveBookingFee) { <li>No convenience fees</li> }
          @for (b of p.perks; track b) { <li>{{ b }}</li> }
        </ul>
        <small class="muted">{{ p.price > 0 ? (p.validityDays ? p.validityDays + ' days validity' : 'Lifetime') : '' }}</small>
        @if (p.price > 0) {
          <button class="btn-yellow" type="button" [disabled]="busy()" (click)="pick.set(p)">{{ x.view.tier === 'PRIME' ? 'Renew / Extend' : 'Upgrade to ' + p.name }}</button>
        } @else { <div class="cur">{{ x.view.tier === 'PRIME' ? '' : 'Your current plan' }}</div> }
      </article>
    }
  </div>
  <p class="small muted">Wallet balance {{ x.balance | currency:'INR':'symbol':'1.0-2' }}. The plan fee is paid from your wallet. <a routerLink="../wallet">Top up →</a> Benefit credit is spent first on bookings and coupons and cannot be withdrawn.</p>
  @if (pick(); as p) { <ac-confirm-sheet emoji="👑" [title]="'Buy ' + p.name" [message]="'Pay ' + (p.price | currency:'INR':'symbol':'1.0-0') + ' from your wallet' + (p.benefitAmount ? ' and get ' + (p.benefitAmount | currency:'INR':'symbol':'1.0-0') + ' benefit credit' : '') + '?'" okText="Pay & Activate" (ok)="buy(p)" (cancel)="pick.set(null)" /> }
}`,
  styles: [`.plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px;margin:10px 0}.plan{position:relative;background:#fff;border-radius:18px;padding:16px;box-shadow:0 2px 10px #0a2a5a14;display:flex;flex-direction:column;gap:6px}
  .plan.pr{background:linear-gradient(160deg,#062b55,#0d4f9c);color:#fff}.plan h3{margin:0}.price{font-size:28px;font-weight:800}.ben{background:#ffc40026;color:#b45309;border-radius:10px;padding:6px 10px;font-weight:700;font-size:13px}.pr .ben{color:#ffd75e}
  .plan em{position:absolute;top:12px;right:12px;background:var(--yellow);color:#3b2a00;font-style:normal;font-weight:800;font-size:11px;border-radius:99px;padding:3px 9px}.plan ul{margin:4px 0;padding-left:18px}.cur{color:var(--green);font-weight:700}.pr .muted{color:#b9c9e6}`],
})
export class MemberMembershipComponent implements OnInit {
  private api = inject(ApiService);
  d = signal<any>(null); error = signal(''); msg = signal(''); busy = signal(false); pick = signal<any>(null);
  ngOnInit() { this.load(); }
  async load() { try { this.d.set(await this.api.get('/member/plans')); } catch (e) { this.error.set(errText(e)); } }
  async buy(p: any) {
    this.pick.set(null); this.busy.set(true); this.error.set(''); this.msg.set('');
    try { this.msg.set((await this.api.post('/member/membership/buy', { planId: p._id })).message || 'Plan activated!'); await this.load(); } catch (e) { this.error.set(errText(e)); }
    this.busy.set(false);
  }
}
