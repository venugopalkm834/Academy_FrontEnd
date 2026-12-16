import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-bookings', imports: [CurrencyPipe, DatePipe],
  template: `
<h1 class="page-title">Entertainment Bookings</h1>
<p class="muted small">Members pay from their wallet and the booking is confirmed at once. Cancelling refunds the member.</p>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
<div class="chips">@for (f of filters; track f[0]) { <button class="chip" type="button" [class.on]="st() === f[0]" (click)="st.set(f[0]); load()">{{ f[1] }}</button> }</div>
<input class="search" type="search" placeholder="Search booking no, event, member…" [value]="q()" (input)="q.set($any($event.target).value)" (keyup.enter)="load()">
@if (items().length === 0) { <p class="empty">No bookings here.</p> }
<div class="list">
  @for (b of items(); track b._id) {
    <article class="item">
      <div class="oh"><h3>{{ b.snapshot?.title }}</h3><span class="badge" [class.ok]="b.status === 'CONFIRMED'" [class.bad]="b.status === 'CANCELLED'">{{ b.status === 'CONFIRMED' ? 'Confirmed' : 'Cancelled' }}</span></div>
      <p class="small">🎟 {{ b.bookingNo }} · {{ b.qty }} ticket(s) · <b>{{ b.amount | currency:'INR':'symbol':'1.0-2' }}</b>@if (b.fromBenefit) { (benefit credit {{ b.fromBenefit | currency:'INR':'symbol':'1.0-2' }}) }<br>
        👤 {{ b.member?.firstName }} {{ b.member?.lastName }} · 📞 {{ b.member?.phone }}@if (b.couponCode) { <br>Coupon {{ b.couponCode }} }<br>{{ b.createdAt | date:'d MMM y, h:mm a' }}</p>
      @if (b.adminNote) { <p class="small err">{{ b.adminNote }}</p> }
      @if (b.status === 'CONFIRMED') { <div class="actions"><button class="btn-sm red" type="button" (click)="cancel(b)">Cancel &amp; refund</button></div> }
    </article>
  }
</div>`,
})
export class AdminBookingsComponent implements OnInit {
  private api = inject(ApiService);
  filters = [['', 'All'], ['CONFIRMED', 'Confirmed'], ['CANCELLED', 'Cancelled']];
  items = signal<any[]>([]); st = signal(''); q = signal(''); msg = signal(''); err = signal('');
  ngOnInit() { this.load(); }
  async load() { try { this.items.set((await this.api.get('/admin/entertainment-bookings', { status: this.st(), q: this.q() })).items); } catch (e) { this.err.set(errText(e)); } }
  async cancel(b: any) {
    const note = prompt('Reason for cancelling (the member is refunded and sees this)?'); if (!note || note.trim().length < 3) return;
    this.err.set(''); try { this.msg.set((await this.api.put(`/admin/entertainment-bookings/${b._id}/cancel`, { note: note.trim() })).message); await this.load(); } catch (e) { this.err.set(errText(e)); }
  }
}
