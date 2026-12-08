import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-member-refer', imports: [CurrencyPipe, DatePipe, RouterLink],
  template: `
<h1 class="page-title">Refer &amp; Earn 🎁</h1>
@if (error()) { <div class="note err">{{ error() }}</div> }
@if (d(); as r) {
  @if (!r.enabled) { <div class="note">The referral program is paused right now.</div> }
  @else {
    <div class="hero"><h2>Invite friends, earn {{ r.reward | currency:'INR':'symbol':'1.0-0' }}</h2>
      <p>You earn {{ r.reward | currency:'INR':'symbol':'1.0-0' }} in your wallet for every friend who joins using your code{{ r.rewardOn === 'MEMBERSHIP' ? ' and activates their membership' : '' }}. Direct referrals only. Income is added automatically when the admin approves their payment.</p>
      <div class="code"><b>{{ r.code }}</b><button class="btn-sm" type="button" (click)="copy(r.code)">{{ copied() === r.code ? 'Copied ✓' : 'Copy code' }}</button></div>
      <div class="actions"><a class="btn-yellow" routerLink="../withdraw">🏦 Withdraw income</a><a class="btn-blue" [href]="wa(r)" target="_blank" rel="noopener">Share on WhatsApp</a><button class="btn-sm ghost" type="button" (click)="copy(link(r))">{{ copied() === link(r) ? 'Link copied ✓' : 'Copy invite link' }}</button></div></div>
    <div class="stats">
      <div class="stat"><b>{{ r.stats.invited }}</b><span>Invited</span></div><div class="stat"><b>{{ r.stats.rewarded }}</b><span>Rewarded</span></div>
      <div class="stat"><b>{{ r.stats.pending }}</b><span>Pending</span></div><div class="stat"><b>{{ r.stats.earned | currency:'INR':'symbol':'1.0-0' }}</b><span>Earned</span></div>
    </div>
    <h2 class="sub">Your referrals</h2>
    @if (!r.items.length) { <p class="empty">No one has joined with your code yet. Share it to start earning.</p> }
    <div class="list">@for (x of r.items; track $index) { <article class="item row"><div><b>{{ x.name }}</b><div class="small muted">{{ x.phone }} · {{ x.joinedAt | date:'d MMM y' }}</div></div>
      <span class="badge" [class.ok]="x.status === 'REWARDED'">{{ x.status === 'REWARDED' ? '+' + (x.reward | currency:'INR':'symbol':'1.0-0') : 'Pending' }}</span></article> }</div>
  }
}`,
  styles: [`.hero{background:linear-gradient(135deg,#7c3aed,#5b7cfa);color:#fff;border-radius:18px;padding:18px;margin:10px 0} .hero h2{margin:0 0 6px} .hero p{margin:0 0 12px;font-size:14px}
  .code{display:flex;gap:10px;align-items:center;background:#fff2;border:2px dashed #fff9;border-radius:12px;padding:10px 14px;margin-bottom:12px;justify-content:space-between} .code b{font-size:24px;letter-spacing:2px} .row{display:flex;justify-content:space-between;align-items:center;gap:8px}`],
})
export class MemberReferComponent implements OnInit {
  private api = inject(ApiService);
  d = signal<any>(null); error = signal(''); copied = signal('');
  link = (r: any) => `${location.origin}/member/register?ref=${r.code}`;
  wa = (r: any) => `https://wa.me/?text=${encodeURIComponent(`Join The Academic Club and get discounts on courses, shopping, events and tours! Use my referral code ${r.code}: ${this.link(r)}`)}`;
  async ngOnInit() { try { this.d.set(await this.api.get('/member/referral')); } catch (e) { this.error.set(errText(e)); } }
  async copy(t: string) { try { await navigator.clipboard.writeText(t); this.copied.set(t); setTimeout(() => this.copied.set(''), 1500); } catch { /* clipboard unavailable */ } }
}
