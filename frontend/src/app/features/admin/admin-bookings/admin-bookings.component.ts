import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-bookings', imports: [CurrencyPipe, DatePipe],
  template: `
<h1 class="page-title">Bookings</h1>
<p class="muted small">Members pay from the wallet. Confirm a booking after you have arranged it (the referrer's booking income is paid on confirmation). Cancel to refund the member and return the stock.</p>
<div class="chips">@for (s of tabs; track s.v) { <button type="button" class="chip" [class.on]="status() === s.v" (click)="status.set(s.v); load()">{{ s.l }}{{ s.v === 'PENDING' && pending() ? ' (' + pending() + ')' : '' }}</button> }</div>
<div class="search"><input type="search" placeholder="Search booking no., name, phone…" [value]="q()" (input)="q.set($any($event.target).value)" (keyup.enter)="load()"><button class="btn-blue sm" type="button" (click)="load()">Search</button></div>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
@if (!items().length) { <p class="empty">No bookings here.</p> }
<div class="list">
  @for (b of items(); track b._id) {
    <article class="item">
      <div class="oh"><h3>{{ b.title }}</h3><span class="badge" [class.ok]="b.status === 'CONFIRMED'" [class.bad]="b.status === 'CANCELLED'">{{ b.status }}</span></div>
      <p class="small muted">{{ b.bookingNo }} · {{ b.createdAt | date:'d MMM y, h:mm a' }} · {{ b.user?.name }} {{ b.user?.phone }}</p>
      <p>{{ b.qty }} × {{ b.unitPrice | currency:'INR':'symbol':'1.0-0' }} = <b>{{ b.amount | currency:'INR':'symbol':'1.0-0' }}</b></p>
      @if (b.note) { <p class="small">Member note: {{ b.note }}</p> }
      @if (b.adminNote) { <p class="small muted">Admin note: {{ b.adminNote }}</p> }
      @if (b.status !== 'CANCELLED') {
        <div class="actions">
          @if (b.status === 'PENDING') { <button class="btn-sm" type="button" [disabled]="busy()" (click)="confirm(b)">Confirm</button> }
          <button class="btn-sm red" type="button" [disabled]="busy()" (click)="cancel(b)">Cancel &amp; refund</button>
        </div>
      }
    </article>
  }
</div>`,
  styles: ['.oh{display:flex;justify-content:space-between;gap:8px}.oh h3{margin:0}.chip.on{background:var(--navy);color:#fff}'],
})
export class AdminBookingsComponent implements OnInit {
  private api = inject(ApiService);
  tabs = [{ v: 'PENDING', l: 'Pending' }, { v: 'CONFIRMED', l: 'Confirmed' }, { v: 'CANCELLED', l: 'Cancelled' }, { v: '', l: 'All' }];
  items = signal<any[]>([]); status = signal('PENDING'); q = signal(''); pending = signal(0); msg = signal(''); err = signal(''); busy = signal(false);
  ngOnInit() { this.load(); }
  async load() { try { const r = await this.api.get('/admin/bookings', { status: this.status(), q: this.q() }); this.items.set(r.items); this.pending.set(r.pending || 0); } catch (e) { this.err.set(errText(e)); } }
  async act(fn: () => Promise<any>, ok: string) { this.busy.set(true); this.err.set(''); this.msg.set(''); try { await fn(); this.msg.set(ok); } catch (e) { this.err.set(errText(e)); } this.busy.set(false); await this.load(); }
  confirm(b: any) { return this.act(() => this.api.put(`/admin/bookings/${b._id}/confirm`, {}), 'Booking confirmed.'); }
  cancel(b: any) { const note = prompt('Reason for cancelling (the member will see it):'); if (!note) return; return this.act(() => this.api.put(`/admin/bookings/${b._id}/cancel`, { note }), 'Booking cancelled and refunded.'); }
}
