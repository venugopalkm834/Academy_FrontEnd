import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';
import { ConfirmSheetComponent } from '../../../shared/components/confirm-sheet/confirm-sheet.component';

@Component({
  selector: 'ac-member-offer-pay', imports: [CurrencyPipe, DatePipe, RouterLink, ConfirmSheetComponent],
  template: `
<p><a routerLink="/member/offers">← Back to Offer Zone</a></p>
@if (error() && !d()) { <div class="note err">{{ error() }}</div> }
@if (d(); as x) {
  <article class="page card">
    @if (x.offer.imageUrl) { <img [src]="x.offer.imageUrl" [alt]="x.offer.title"> }
    @if (x.offer.discountText) { <span class="tag">{{ x.offer.discountText }}</span> }
    <h1 class="page-title">{{ x.offer.title }}</h1>@if (x.offer.brand) { <div class="muted">{{ x.offer.brand }}</div> }
    @if (x.offer.description) { <p>{{ x.offer.description }}</p> }
    @if (x.offer.terms) { <p class="small muted">T&amp;C: {{ x.offer.terms }}</p> }
    @if (x.offer.expiresAt) { <p class="small muted">Valid till {{ x.offer.expiresAt | date:'d MMM y' }}</p> }

    @if (done()) {
      <div class="note ok">🎉 Booking sent! Your booking number is <b>{{ done().booking.bookingNo }}</b>. The admin will confirm it. Track it in <a routerLink="/member/bookings">My Bookings</a>.</div>
    } @else if (x.offer.price > 0) {
      <div class="pay">
        <h3>Book this</h3>
        <div class="line"><span>Price{{ x.offer.unitLabel ? ' per ' + x.offer.unitLabel : '' }}</span><b>{{ x.offer.price | currency:'INR':'symbol':'1.0-0' }}@if (x.offer.originalPrice > x.offer.price) { <s class="muted small"> {{ x.offer.originalPrice | currency:'INR':'symbol':'1.0-0' }}</s> }</b></div>
        @if (x.offer.minQty > 1) { <div class="line"><span>Minimum quantity</span><b>{{ x.offer.minQty }}</b></div> }
        @if (x.offer.maxQty > 0) { <div class="line"><span>Maximum quantity</span><b>{{ x.offer.maxQty }}</b></div> }
        @if (x.offer.minAmount > 0) { <div class="line"><span>Minimum booking amount</span><b>{{ x.offer.minAmount | currency:'INR':'symbol':'1.0-0' }}</b></div> }
        @if (x.offer.left !== null) { <div class="line"><span>Available</span><b>{{ x.offer.left }}</b></div> }
        @if (x.offer.soldOut) { <div class="note err">Sorry, this is sold out.</div> }
        @else {
          <label class="qty">Quantity<input type="number" [min]="x.offer.minQty || 1" [value]="qty()" (input)="qty.set(+$any($event.target).value)"></label>
          <label class="qty">Note for the admin (optional)<textarea rows="2" [value]="note()" (input)="note.set($any($event.target).value)" placeholder="Preferred date, names, phone…"></textarea></label>
          <div class="line"><span>Total</span><b>{{ total() | currency:'INR':'symbol':'1.0-2' }}</b></div>
          <div class="line"><span>Your wallet balance</span><b [class.low]="x.balance < total()">{{ x.balance | currency:'INR':'symbol':'1.0-2' }}</b></div>
          @if (problem()) { <div class="note warn">{{ problem() }}</div> }
          @else if (x.balance < total()) { <div class="note warn">Your wallet needs ₹{{ total() - x.balance }} more. <a routerLink="/member/wallet"><b>Top up the wallet →</b></a></div> }
          @if (error()) { <div class="note err">{{ error() }}</div> }
          <button class="btn-blue" type="button" [disabled]="busy() || !!problem() || x.balance < total()" (click)="asking.set(true)">{{ busy() ? 'Please wait…' : 'Book & pay ' + (total() | currency:'INR':'symbol':'1.0-0') + ' from wallet' }}</button>
        }
      </div>
    } @else {
      <div class="pay"><h3>Claim this offer</h3>
        @if (x.offer.code) { <div class="cp"><code>{{ x.offer.code }}</code><button class="btn-sm" type="button" (click)="copy(x.offer.code)">{{ copied() ? 'Copied ✓' : 'Copy code' }}</button></div> }
        @if (x.offer.linkUrl) { <a class="btn-blue" [href]="x.offer.linkUrl" target="_blank" rel="noopener">Go to offer ↗</a> }
        @if (!x.offer.code && !x.offer.linkUrl) { <p class="muted">Show your membership ID card to avail this offer.</p> }
      </div>
    }
  </article>
}
@if (asking()) { <ac-confirm-sheet emoji="🧾" title="Confirm booking" [message]="'Book ' + qty() + ' and pay from your wallet?'" [detail]="'Total ₹' + total()" okText="Book & pay" (ok)="pay()" (cancel)="asking.set(false)" /> }`,
  styles: [`.page{max-width:560px;margin:0 auto} .page img{width:100%;max-height:220px;object-fit:cover;border-radius:12px} .tag{background:var(--yellow);color:#3a2a00;font-weight:700;font-size:12px;padding:3px 10px;border-radius:999px}
  .pay{border-top:1px solid #e3eaf4;margin-top:14px;padding-top:10px} .line{display:flex;justify-content:space-between;padding:6px 0} .low{color:var(--red)} .qty{display:block;margin:8px 0} .qty input,.qty textarea{width:100%} .cp{display:inline-flex;gap:8px;align-items:center;border:1px dashed var(--navy);border-radius:10px;padding:6px 10px;margin:6px 0} code{font-weight:700;letter-spacing:1px}`],
})
export class MemberOfferPayComponent implements OnInit {
  private api = inject(ApiService); private route = inject(ActivatedRoute);
  asking = signal(false); qty = signal(1); note = signal(''); d = signal<any>(null); done = signal<any>(null); error = signal(''); busy = signal(false); copied = signal(false);
  async ngOnInit() { await this.load(); }
  load = async () => { try { const r = await this.api.get('/member/offers/' + this.route.snapshot.paramMap.get('id')); this.d.set(r); if (this.qty() < (r.offer.minQty || 1)) this.qty.set(r.offer.minQty || 1); } catch (e) { this.error.set(errText(e)); } };
  total = () => Math.round((this.d()?.offer.price || 0) * (this.qty() || 0) * 100) / 100;
  problem = () => {
    const o = this.d()?.offer; const q = this.qty(); if (!o) return '';
    if (!Number.isInteger(q) || q < 1) return 'Enter a whole number quantity.';
    if (q < (o.minQty || 1)) return `Minimum quantity is ${o.minQty}.`;
    if (o.maxQty > 0 && q > o.maxQty) return `Maximum quantity is ${o.maxQty}.`;
    if (o.left !== null && q > o.left) return `Only ${o.left} left.`;
    if (this.total() < (o.minAmount || 0)) return `Minimum booking amount is ₹${o.minAmount}. Increase the quantity.`;
    return '';
  };
  async pay() {
    this.asking.set(false);
    this.busy.set(true); this.error.set('');
    try { this.done.set(await this.api.post(`/member/offers/${this.d().offer._id}/book`, { qty: this.qty(), note: this.note() || undefined })); } catch (e) { this.error.set(errText(e)); await this.load(); } finally { this.busy.set(false); }
  }
  async copy(t: string) { try { await navigator.clipboard.writeText(t); this.copied.set(true); } catch { /* clipboard unavailable */ } }
}
