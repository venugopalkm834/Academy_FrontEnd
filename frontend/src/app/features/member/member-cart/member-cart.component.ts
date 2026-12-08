import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { CartService } from '../../../core/services/cart.service';
import { errText } from '../../../core/utils/error.util';
import { ConfirmSheetComponent } from '../../../shared/components/confirm-sheet/confirm-sheet.component';

@Component({
  selector: 'ac-member-cart', imports: [CurrencyPipe, RouterLink, ConfirmSheetComponent],
  template: `
<p><a routerLink="../shop">← Back to shopping</a></p>
<h1 class="page-title">Your cart 🛒</h1>
@if (done(); as d) {
  <div class="note ok">🎉 Order placed! {{ d.bookings.length }} booking(s), {{ d.total | currency:'INR':'symbol':'1.0-2' }} paid from your wallet. Booking numbers: <b>{{ numbers(d) }}</b>. The admin will confirm them. <a routerLink="../bookings">See My Bookings →</a></div>
} @else if (!cart.lines().length) {
  <p class="empty">Your cart is empty. <a routerLink="../shop">Start shopping →</a></p>
} @else {
  @if (cart.saved() > 0) { <div class="saved">Yay! You saved <b>{{ cart.saved() | currency:'INR':'symbol':'1.0-0' }}</b> on this order</div> }
  <div class="box">
    @for (l of cart.lines(); track l.id) {
      <div class="line">
        @if (l.imageUrl) { <img [src]="l.imageUrl" [alt]="l.title"> } @else { <span class="ph">🛍</span> }
        <div class="mid"><b>{{ l.title }}</b><small>{{ l.unitLabel || 'each' }}</small>@if (cart.problem(l)) { <small class="bad">{{ cart.problem(l) }}</small> }</div>
        <div class="right">
          <div class="step"><button type="button" (click)="cart.dec(l.id)" aria-label="Less">−</button><b>{{ l.qty }}</b><button type="button" (click)="more(l)" aria-label="More">+</button></div>
          <div class="pr">@if (l.originalPrice > l.price) { <s>{{ l.originalPrice * l.qty | currency:'INR':'symbol':'1.0-0' }}</s> } <b>{{ l.price * l.qty | currency:'INR':'symbol':'1.0-0' }}</b></div>
          <button class="rm" type="button" (click)="cart.remove(l.id)">Remove</button>
        </div>
      </div>
    }
  </div>
  <label class="note-l">Note for the admin (optional)<textarea rows="2" [value]="note()" (input)="note.set($any($event.target).value)" placeholder="Delivery details, phone…"></textarea></label>
  <div class="card sum">
    <div class="r"><span>Your wallet balance</span><b [class.bad]="balance() < cart.total()">{{ balance() | currency:'INR':'symbol':'1.0-2' }}</b></div>
    <div class="r"><span>To pay</span><b class="big">{{ cart.total() | currency:'INR':'symbol':'1.0-2' }}</b></div>
    @if (blocked()) { <div class="note warn">{{ blocked() }}</div> }
    @else if (balance() < cart.total()) { <div class="note warn">Your wallet needs ₹{{ cart.total() - balance() }} more. <a routerLink="../wallet"><b>Top up the wallet →</b></a></div> }
    @if (error()) { <div class="note err">{{ error() }}</div> }
    <button class="pay" type="button" [disabled]="busy() || !!blocked() || balance() < cart.total()" (click)="asking.set(true)">{{ busy() ? 'Please wait…' : 'Pay ' + (cart.total() | currency:'INR':'symbol':'1.0-0') + ' from wallet' }}</button>
  </div>
}
@if (asking()) { <ac-confirm-sheet emoji="🛒" title="Place your order?" [message]="'Pay from your wallet for ' + cart.count() + ' item(s).'" [detail]="'Total ₹' + cart.total()" okText="Pay now" (ok)="pay()" (cancel)="asking.set(false)" /> }`,
  styles: [`.saved{background:#e3f7e9;color:#0f7a3b;border-radius:10px;padding:8px 12px;text-align:center;margin:8px 0}.box{background:#fff;border-radius:16px;box-shadow:0 2px 10px #0001}
  .line{display:flex;gap:12px;padding:14px;border-bottom:1px solid #edf1f7;align-items:center}.line:last-child{border:0}.line img,.ph{width:64px;height:64px;border-radius:10px;object-fit:cover;background:#eef3fa;display:flex;align-items:center;justify-content:center;font-size:28px;flex:none}
  .mid{flex:1;min-width:0;display:flex;flex-direction:column}.mid small{color:#6b7488}.bad{color:#d32f2f}.right{display:flex;flex-direction:column;align-items:flex-end;gap:5px}
  .step{display:flex;align-items:center;gap:10px;background:#fde8f0;color:#e11d63;border-radius:10px;padding:4px 8px}.step button{background:none;border:0;color:#e11d63;font-size:20px;font-weight:700;width:22px;cursor:pointer}
  .pr s{color:#8a94a6;font-size:13px;margin-right:4px}.pr b{color:#0f7a3b}.rm{background:#fff;border:1px solid #d6dde8;border-radius:8px;padding:3px 10px;font-size:12px;cursor:pointer}
  .note-l{display:block;margin:12px 0}.note-l textarea{width:100%}.sum .r{display:flex;justify-content:space-between;padding:6px 0}.big{font-size:22px}
  .pay{width:100%;margin-top:8px;border:0;border-radius:14px;padding:14px;background:#e11d63;color:#fff;font-weight:800;font-size:16px;cursor:pointer}.pay:disabled{opacity:.5}`],
})
export class MemberCartComponent implements OnInit {
  private api = inject(ApiService); cart = inject(CartService);
  balance = signal(0); note = signal(''); error = signal(''); busy = signal(false); asking = signal(false); done = signal<any>(null);
  numbers = (d: any) => d.bookings.map((b: any) => b.bookingNo).join(', ');
  blocked = () => { for (const l of this.cart.lines()) { const p = this.cart.problem(l); if (p) return `${l.title}: ${p}`; } return ''; };
  more(l: any) { this.cart.add({ _id: l.id, title: l.title, price: l.price, originalPrice: l.originalPrice, minQty: l.minQty, maxQty: l.maxQty, minAmount: l.minAmount, left: l.left, unitLabel: l.unitLabel, imageUrl: l.imageUrl }); }
  async ngOnInit() { try { this.balance.set((await this.api.get('/member/wallet')).balance || 0); } catch { /* shown after paying */ } }
  async pay() {
    this.asking.set(false); this.busy.set(true); this.error.set('');
    try { const r = await this.api.post('/member/cart/checkout', { items: this.cart.lines().map((l) => ({ offer: l.id, qty: l.qty })), note: this.note() || undefined }); this.cart.clear(); this.done.set(r); this.balance.set(r.balance); }
    catch (e) { this.error.set(errText(e)); try { this.balance.set((await this.api.get('/member/wallet')).balance || 0); } catch { /* ignore */ } }
    this.busy.set(false);
  }
}
