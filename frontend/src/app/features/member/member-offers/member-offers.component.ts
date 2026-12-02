import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-member-offers', imports: [DatePipe],
  template: `
<h1 class="page-title">Club Free Offer Zone 🔥</h1>
<p class="muted small">Exclusive member deals. Show the code or follow the link to claim.</p>
<div class="search"><input type="search" placeholder="Search offers…" [value]="q()" (input)="q.set($any($event.target).value)" (keyup.enter)="load()"><button class="btn-blue sm" type="button" (click)="load()">Search</button></div>
<div class="chips"><button type="button" class="chip" [class.on]="!cat()" (click)="pick('')">All</button>
  @for (c of cats(); track c.value) { <button type="button" class="chip" [class.on]="cat() === c.value" (click)="pick(c.value)">{{ c.label }}</button> }</div>
@if (error()) { <div class="note err">{{ error() }}</div> }
@if (loaded() && !items().length) { <p class="empty">No offers here yet. Please check back soon.</p> }
<div class="grid3">
  @for (o of items(); track o._id) {
    <article class="offer" [class.feat]="o.featured">
      @if (o.imageUrl) { <img [src]="o.imageUrl" [alt]="o.title" loading="lazy"> }
      <div class="body">
        @if (o.discountText) { <span class="tag">{{ o.discountText }}</span> }
        <h3>{{ o.title }}</h3>@if (o.brand) { <div class="small muted">{{ o.brand }}</div> }
        @if (o.description) { <p class="small">{{ o.description }}</p> }
        @if (o.code) { <div class="cp"><code>{{ o.code }}</code><button class="btn-sm" type="button" (click)="copy(o.code)">{{ copied() === o.code ? 'Copied ✓' : 'Copy' }}</button></div> }
        @if (o.terms) { <p class="small muted">T&amp;C: {{ o.terms }}</p> }
        @if (o.expiresAt) { <p class="small muted">Valid till {{ o.expiresAt | date:'d MMM y' }}</p> }
        @if (o.linkUrl) { <a class="btn-blue sm" [href]="o.linkUrl" target="_blank" rel="noopener">Get this offer</a> }
      </div>
    </article>
  }
</div>`,
  styles: [`.grid3{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px;margin-top:12px} .offer{background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 3px 12px #062b5518} .offer.feat{outline:2px solid var(--yellow)}
  .offer img{width:100%;height:140px;object-fit:cover;display:block;background:#e8eef7} .body{padding:12px 14px;display:flex;flex-direction:column;gap:6px;align-items:flex-start} .body h3{margin:0}
  .tag{background:var(--yellow);color:#3a2a00;font-weight:700;font-size:12px;padding:3px 10px;border-radius:999px} .cp{display:flex;gap:8px;align-items:center;border:1px dashed var(--navy);border-radius:10px;padding:6px 10px} code{font-weight:700;letter-spacing:1px}
  .chip.on{background:var(--navy);color:#fff}`],
})
export class MemberOffersComponent implements OnInit {
  private api = inject(ApiService); private route = inject(ActivatedRoute);
  items = signal<any[]>([]); cats = signal<any[]>([]); cat = signal(''); q = signal(''); error = signal(''); copied = signal(''); loaded = signal(false);
  ngOnInit() { this.cat.set(this.route.snapshot.queryParamMap.get('category') || ''); this.load(); }
  pick(c: string) { this.cat.set(c); this.load(); }
  async load() {
    try { const r = await this.api.get('/member/offers', { category: this.cat(), q: this.q() }); this.items.set(r.items); this.cats.set(r.categories); this.error.set(''); } catch (e) { this.error.set(errText(e)); }
    this.loaded.set(true);
  }
  async copy(t: string) { try { await navigator.clipboard.writeText(t); this.copied.set(t); setTimeout(() => this.copied.set(''), 1500); } catch { /* clipboard unavailable */ } }
}
