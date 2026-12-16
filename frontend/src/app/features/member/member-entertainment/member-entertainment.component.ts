import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

const CATS = [{ v: '', l: 'All' }, { v: 'MOVIES', l: '🎬 Movies' }, { v: 'CONCERTS', l: '🎤 Concerts' }, { v: 'THEATRE', l: '🎭 Theatre' }, { v: 'SPORTS', l: '🏏 Sports' }, { v: 'OTHER', l: '✨ Other' }];

@Component({
  selector: 'ac-member-entertainment', imports: [RouterLink, CurrencyPipe, DatePipe],
  template: `
<h1 class="page-title">Entertainment 🎭</h1>
<input class="search" type="search" placeholder="Search movies, concerts, events…" [value]="q()" (input)="q.set($any($event.target).value)" (keyup.enter)="load()">
<div class="chips">@for (c of cats; track c.v) { <button type="button" class="chip" [class.on]="cat() === c.v" (click)="cat.set(c.v); load()">{{ c.l }}</button> }</div>
@if (error()) { <div class="note err">{{ error() }}</div> }
@if (d()?.feePercent > 0) { <p class="small muted">A {{ d().feePercent }}% booking charge applies (waived for TAC PRIME where the plan includes it).</p> }
@if (d() && !d().items.length) { <p class="empty">Nothing to book here right now. Please check back soon.</p> }
<div class="grid">
  @for (e of d()?.items || []; track e.id) {
    <article class="ev">
      <div class="img" [style.background-image]="e.imageUrl ? 'url(' + e.imageUrl + ')' : ''">@if (!e.imageUrl) { <span>🎭</span> } @if (e.originalPrice) { <em>{{ off(e) }}% OFF</em> }</div>
      <div class="bd"><h3>{{ e.title }}</h3>
        <div class="small muted">{{ e.venue }}@if (e.eventDate) { · {{ e.eventDate | date:'d MMM y' }} {{ e.eventTime }} }</div>
        <div class="pr"><b>{{ e.price | currency:'INR':'symbol':'1.0-0' }}</b>@if (e.originalPrice) { <s>{{ e.originalPrice | currency:'INR':'symbol':'1.0-0' }}</s> }</div>
        @if (e.seatsLeft !== null && e.seatsLeft <= 10) { <div class="small warn">{{ e.seatsLeft > 0 ? 'Only ' + e.seatsLeft + ' left' : 'Sold out' }}</div> }
        <a class="btn-yellow sm" [class.dis]="e.seatsLeft === 0" [routerLink]="e.seatsLeft === 0 ? null : ['../book', e.id]">{{ e.seatsLeft === 0 ? 'Sold out' : 'Book Now' }}</a>
      </div>
    </article>
  }
</div>
<p class="small muted">Separate booking charges &amp; taxes may apply. Paid from your wallet.</p>`,
  styles: [`.chips{display:flex;gap:8px;overflow-x:auto;padding:8px 0}.chip{white-space:nowrap;border:1px solid #cfdcf0;background:#fff;border-radius:99px;padding:6px 12px;font-weight:600;cursor:pointer}.chip.on{background:var(--navy);color:#fff;border-color:var(--navy)}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}.ev{background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 2px 10px #0a2a5a14}
  .img{height:140px;background:#dbe7f7 center/cover;position:relative;display:flex;align-items:center;justify-content:center;font-size:40px}.img em{position:absolute;top:8px;right:8px;background:var(--green);color:#fff;font-style:normal;font-weight:700;font-size:12px;border-radius:99px;padding:3px 9px}
  .bd{padding:12px}.bd h3{margin:0 0 2px}.pr{margin:6px 0}.pr b{font-size:20px;color:var(--navy)}.pr s{margin-left:6px;color:#8a97ab}.warn{color:#b45309;font-weight:700}.dis{opacity:.5;pointer-events:none}`],
})
export class MemberEntertainmentComponent implements OnInit {
  private api = inject(ApiService);
  cats = CATS; d = signal<any>(null); error = signal(''); cat = signal(''); q = signal('');
  off = (e: any) => Math.round(((e.originalPrice - e.price) / e.originalPrice) * 100);
  ngOnInit() { this.load(); }
  async load() { this.error.set(''); try { this.d.set(await this.api.get('/member/entertainment', { category: this.cat(), q: this.q() })); } catch (e) { this.error.set(errText(e)); } }
}
