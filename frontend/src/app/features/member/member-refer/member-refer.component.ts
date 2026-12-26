import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';

@Component({
  selector: 'ac-member-refer', imports: [CurrencyPipe, DatePipe, RouterLink, TPipe],
  template: `
<h1 class="page-title">{{ 'refer.title' | t:{ p: d()?.percent ?? 5 } }} 🎁</h1>
@if (error()) { <div class="note err">{{ error() }}</div> }
@if (d(); as r) {
  @if (!r.enabled) { <div class="note">{{ 'refer.paused' | t }}</div> }
  @else {
    <div class="hero"><h2>{{ 'refer.invite' | t:{ p: r.percent } }}</h2>
      <p>{{ 'refer.how' | t:{ p: r.percent } }}</p>
      <div class="code"><b>{{ r.code }}</b><button class="btn-sm" type="button" (click)="copy(r.code)">{{ copied() === r.code ? ('refer.copied' | t) : ('refer.copy' | t) }}</button></div>
      <div class="actions"><a class="btn-yellow" [href]="wa(r)" target="_blank" rel="noopener">{{ 'refer.whatsapp' | t }}</a><button class="btn-sm" type="button" (click)="copy(link(r))">{{ copied() === link(r) ? ('refer.linkCopied' | t) : ('refer.shareLink' | t) }}</button></div></div>
    <div class="stats">
      <div class="stat"><b>{{ r.stats.invited }}</b><span>{{ 'refer.joined' | t }}</span></div><div class="stat"><b>{{ r.stats.rewarded }}</b><span>{{ 'refer.rewarded' | t }}</span></div>
      <div class="stat"><b>{{ r.stats.earned | currency:'INR':'symbol':'1.0-0' }}</b><span>{{ 'refer.earned' | t }}</span></div>
    </div>
    <p class="small muted">{{ 'refer.withdrawNote' | t }} <a routerLink="../withdraw">{{ 'nav.withdraw' | t }}</a></p>
    <h2 class="sub">{{ 'refer.yours' | t }}</h2>
    @if (!r.items.length) { <p class="empty">{{ 'refer.none' | t }}</p> }
    <div class="list">@for (x of r.items; track $index) { <article class="item row"><div><b>{{ x.name }}</b><div class="small muted">{{ x.phone }} · {{ x.joinedAt | date:'d MMM y' }}</div></div>
      <span class="badge" [class.ok]="x.status === 'REWARDED'">{{ x.status === 'REWARDED' ? '+' + (x.reward | currency:'INR':'symbol':'1.0-2') : ('refer.waiting' | t) }}</span></article> }</div>
  }
}`,
  styles: [`.hero{background:linear-gradient(135deg,#062b55,#0d4f9c);color:#fff;border-radius:18px;padding:18px;margin:10px 0}.hero h2{margin:0 0 6px}.hero p{margin:0 0 12px;font-size:14px}
  .code{display:flex;gap:10px;align-items:center;background:#fff2;border:2px dashed #fff9;border-radius:12px;padding:10px 14px;margin-bottom:12px;justify-content:space-between}.code b{font-size:22px;letter-spacing:1px}
  .row{display:flex;justify-content:space-between;align-items:center;gap:10px}`],
})
export class MemberReferComponent implements OnInit {
  private api = inject(ApiService); private i18n = inject(I18nService);
  d = signal<any>(null); error = signal(''); copied = signal('');
  link = (r: any) => `${location.origin}/member/register?ref=${r.code}`;
  wa = (r: any) => `https://wa.me/?text=${encodeURIComponent(this.i18n.t('refer.share', { code: r.code, link: this.link(r) }))}`;
  async ngOnInit() { try { this.d.set(await this.api.get('/member/referral')); } catch (e) { this.error.set(errText(e)); } }
  async copy(t: string) { try { await navigator.clipboard.writeText(t); this.copied.set(t); setTimeout(() => this.copied.set(''), 1500); } catch { /* clipboard unavailable */ } }
}
