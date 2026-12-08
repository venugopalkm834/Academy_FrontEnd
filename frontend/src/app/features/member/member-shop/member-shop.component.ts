import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { CartService } from '../../../core/services/cart.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-member-shop', imports: [CurrencyPipe, RouterLink],
  template: `
<h1 class="page-title">Shopping 🛍</h1>
<p class="muted small">Add items to your cart and pay from your wallet.</p>
<div class="search"><input type="search" placeholder="Search products…" [value]="q()" (input)="q.set($any($event.target).value)" (keyup.enter)="load()"><button class="btn-blue sm" type="button" (click)="load()">Search</button></div>
@if (error()) { <div class="note err">{{ error() }}</div> }
@if (loaded() && !items().length) { <p class="empty">No products yet. Please check back soon.</p> }
<div class="grid">
  @for (o of items(); track o._id) {
    <article class="p">
      <div class="pic">
        @if (o.imageUrl) { <img [src]="o.imageUrl" [alt]="o.title" loading="lazy"> } @else { <span class="ph">🛍</span> }
        @if (o.soldOut) { <span class="so">Sold out</span> }
        @else if (cart.qty(o._id) === 0) { <button class="add" type="button" aria-label="Add to cart" (click)="cart.add(o)">+</button> }
        @else { <div class="step"><button type="button" aria-label="Less" (click)="cart.dec(o._id)">−</button><b>{{ cart.qty(o._id) }}</b><button type="button" aria-label="More" (click)="cart.add(o)">+</button></div> }
      </div>
      <div class="price"><span class="now">{{ o.price | currency:'INR':'symbol':'1.0-0' }}</span>@if (o.originalPrice > o.price) { <s>{{ o.originalPrice | currency:'INR':'symbol':'1.0-0' }}</s> }</div>
      @if (o.originalPrice > o.price) { <div class="off">{{ o.originalPrice - o.price | currency:'INR':'symbol':'1.0-0' }} OFF</div> }
      <div class="name">{{ o.title }}</div>
      <div class="unit">{{ o.unitLabel || 'each' }}{{ o.minQty > 1 ? ' · min ' + o.minQty : '' }}{{ o.minAmount ? ' · min ₹' + o.minAmount : '' }}</div>
    </article>
  }
</div>
@if (cart.count() > 0) {
  <div class="bar"><div class="msg"><b>Shop for {{ cart.total() | currency:'INR':'symbol':'1.0-0' }}</b><small>{{ cart.count() }} item(s)@if (cart.saved() > 0) { · saving {{ cart.saved() | currency:'INR':'symbol':'1.0-0' }} }</small></div><a class="cartbtn" routerLink="../cart">🛒 Cart <i>{{ cart.count() }}</i></a></div>
}`,
  styles: [`.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px 12px;margin:12px 0 90px}.p{min-width:0}
  .pic{position:relative;aspect-ratio:1;border-radius:14px;background:#eef3fa;overflow:visible;margin-bottom:8px}.pic img{width:100%;height:100%;object-fit:cover;border-radius:14px;display:block}.ph{display:flex;height:100%;align-items:center;justify-content:center;font-size:44px}
  .add{position:absolute;right:6px;bottom:6px;width:38px;height:38px;border-radius:10px;border:1.5px solid #e11d63;background:#fff;color:#e11d63;font-size:24px;line-height:1;font-weight:700;cursor:pointer;box-shadow:0 2px 8px #0002}
  .step{position:absolute;right:6px;bottom:6px;display:flex;align-items:center;gap:8px;background:#e11d63;color:#fff;border-radius:10px;padding:4px 6px;box-shadow:0 2px 8px #0003}.step button{background:none;border:0;color:#fff;font-size:20px;font-weight:700;width:24px;cursor:pointer}.step b{min-width:14px;text-align:center}
  .so{position:absolute;right:6px;bottom:6px;background:#0008;color:#fff;font-size:12px;border-radius:8px;padding:3px 8px}
  .price{display:flex;align-items:baseline;gap:6px}.now{background:#0f7a3b;color:#fff;font-weight:800;border-radius:7px;padding:2px 8px}.price s{color:#8a94a6;font-size:13px}
  .off{color:#0f7a3b;font-weight:700;font-size:12px;margin:5px 0 3px;display:flex;gap:6px;align-items:center}.off::after{content:'';flex:1;border-top:1px dashed #0f7a3b88}
  .name{font-weight:600;color:#111;line-height:1.25}.unit{color:#6b7488;font-size:12.5px;margin-top:2px}
  .bar{position:fixed;left:10px;right:10px;bottom:74px;z-index:20;display:flex;align-items:center;justify-content:space-between;gap:10px;background:#fff;border-radius:16px;padding:10px 10px 10px 14px;box-shadow:0 4px 20px #0003}
  .msg{display:flex;flex-direction:column}.msg small{color:#6b7488}.cartbtn{background:#e11d63;color:#fff;border-radius:12px;padding:12px 16px;font-weight:700;text-decoration:none;white-space:nowrap}.cartbtn i{background:#fff;color:#e11d63;border-radius:99px;padding:0 7px;font-style:normal;margin-left:4px}
  @media(min-width:900px){.bar{left:auto;right:24px;bottom:24px;width:380px}}`],
})
export class MemberShopComponent implements OnInit {
  private api = inject(ApiService); cart = inject(CartService);
  items = signal<any[]>([]); q = signal(''); error = signal(''); loaded = signal(false);
  ngOnInit() { this.load(); }
  async load() {
    try { const r = await this.api.get('/member/offers', { category: 'SHOPPING', q: this.q() }); this.items.set(r.items.filter((o: any) => o.price > 0)); this.error.set(''); } catch (e) { this.error.set(errText(e)); }
    this.loaded.set(true);
  }
}
