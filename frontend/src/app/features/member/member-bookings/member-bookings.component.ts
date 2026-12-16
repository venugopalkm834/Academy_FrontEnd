import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-member-bookings', imports: [CurrencyPipe, DatePipe, RouterLink],
  template: `
<h1 class="page-title">My Bookings 🧾</h1>
@if (done) { <div class="note ok">🎉 Booking confirmed! Your tickets are listed below.</div> }
@if (error()) { <div class="note err">{{ error() }}</div> }
@if (items() && !items()!.length) { <p class="empty">No bookings yet. <a routerLink="../entertainment">Book an event →</a></p> }
<div class="list">
  @for (b of items() || []; track b._id) {
    <article class="item">
      <div class="oh"><h3>{{ b.snapshot?.title }}</h3><span class="badge" [class.ok]="b.status === 'CONFIRMED'" [class.bad]="b.status === 'CANCELLED'">{{ b.status === 'CONFIRMED' ? 'Confirmed' : 'Cancelled' }}</span></div>
      <div class="small muted">{{ b.bookingNo }} · {{ b.qty }} ticket(s) @if (b.snapshot?.eventDate) { · {{ b.snapshot.eventDate | date:'d MMM y' }} {{ b.snapshot.eventTime }} }</div>
      <div class="small">Paid {{ b.amount | currency:'INR':'symbol':'1.0-2' }}@if (b.fromBenefit) { (benefit credit {{ b.fromBenefit | currency:'INR':'symbol':'1.0-2' }}) }@if (b.couponCode) { · coupon {{ b.couponCode }} }</div>
      @if (b.cashback) { <div class="small g">👑 Cashback {{ b.cashback | currency:'INR':'symbol':'1.0-2' }}</div> }
      @if (b.status === 'CANCELLED') { <div class="small err">Refunded to your wallet.{{ b.adminNote ? ' ' + b.adminNote : '' }}</div> }
      <div class="small muted">Booked {{ b.createdAt | date:'d MMM y, h:mm a' }}</div>
    </article>
  }
</div>
<p class="small muted">To cancel a booking please contact the club; refunds go back to your wallet.</p>`,
  styles: [`.g{color:var(--green)}`],
})
export class MemberBookingsComponent implements OnInit {
  private api = inject(ApiService); done = !!inject(ActivatedRoute).snapshot.queryParamMap.get('done');
  items = signal<any[] | null>(null); error = signal('');
  async ngOnInit() { try { this.items.set((await this.api.get('/member/entertainment/bookings')).items); } catch (e) { this.error.set(errText(e)); } }
}
