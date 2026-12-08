import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-member-bookings', imports: [CurrencyPipe, DatePipe, RouterLink],
  template: `
<h1 class="page-title">My Bookings 🧾</h1>
<p class="muted small">Your bookings are paid from the wallet. The admin confirms each booking. If a booking is cancelled, your money returns to the wallet.</p>
@if (error()) { <div class="note err">{{ error() }}</div> }
@if (loaded() && !items().length) { <p class="empty">No bookings yet. <a routerLink="../offers">Browse the Offer Zone →</a></p> }
<div class="list">
  @for (b of items(); track b._id) {
    <article class="item">
      <div class="oh"><h3>{{ b.title }}</h3><span class="badge" [class.ok]="b.status === 'CONFIRMED'" [class.bad]="b.status === 'CANCELLED'">{{ b.status === 'PENDING' ? 'Waiting for confirmation' : b.status === 'CONFIRMED' ? 'Confirmed' : 'Cancelled' }}</span></div>
      <p class="small muted">{{ b.bookingNo }} · {{ b.createdAt | date:'d MMM y, h:mm a' }}</p>
      <p>{{ b.qty }} × {{ b.unitPrice | currency:'INR':'symbol':'1.0-0' }} = <b>{{ b.amount | currency:'INR':'symbol':'1.0-0' }}</b></p>
      @if (b.note) { <p class="small muted">Your note: {{ b.note }}</p> }
      @if (b.adminNote) { <p class="small">Admin: {{ b.adminNote }}</p> }
    </article>
  }
</div>`,
  styles: ['.oh{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}.oh h3{margin:0}'],
})
export class MemberBookingsComponent implements OnInit {
  private api = inject(ApiService);
  items = signal<any[]>([]); error = signal(''); loaded = signal(false);
  async ngOnInit() { try { this.items.set((await this.api.get('/member/bookings')).items); } catch (e) { this.error.set(errText(e)); } this.loaded.set(true); }
}
