import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { errText } from '../../core/utils/error.util';

@Component({
  selector: 'ac-franchise-dashboard', imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink],
  template: `
<p class="hi">Franchise partner</p>
<h1 class="page-title nm">{{ d()?.partner?.name }}</h1>
@if (error()) { <div class="note err">{{ error() }}</div> } @if (msg()) { <div class="note ok">{{ msg() }}</div> }
@if (d(); as x) {
  @if (x.partner.status !== 'ACTIVE') { <div class="note warn">Your franchise is not active right now, so new commission is paused. Please contact the admin.</div> }
  <div class="wallet"><small>Franchise wallet</small><b>{{ x.wallet | currency:'INR':'symbol':'1.0-2' }}</b>
    <span>Commission {{ x.partner.commissionPercent }}% on your students' top-ups</span>
    <div class="wb"><a routerLink="../withdraw">⬇ Withdraw</a><a routerLink="../earnings">Earnings</a></div></div>
  <div class="stats">
    <div class="stat"><b>{{ x.earned | currency:'INR':'symbol':'1.0-0' }}</b><span>Total earned</span></div>
    <div class="stat"><b>{{ x.business | currency:'INR':'symbol':'1.0-0' }}</b><span>Business from students (all top-ups)</span></div>
    <div class="stat"><b>{{ x.businessThisMonth | currency:'INR':'symbol':'1.0-0' }}</b><span>Business this month</span></div>
    <a class="stat" routerLink="../members"><b>{{ x.members }}</b><span>Students joined</span></a>
    <a class="stat" routerLink="../leads"><b>{{ x.leads.total }}</b><span>Enquiry leads ({{ x.leads.fresh }} new)</span></a>
    <a class="stat" routerLink="../leads"><b>{{ x.leads.thisWeek }}</b><span>Leads this week</span></a>
    <div class="stat"><b>{{ x.admissions.thisMonth }}</b><span>Joined this month</span></div>
    <div class="stat"><b>{{ x.referralPaid | currency:'INR':'symbol':'1.0-0' }}</b><span>Referral rewards paid</span></div>
    <div class="stat"><b>{{ x.withdrawn | currency:'INR':'symbol':'1.0-0' }}</b><span>Withdrawn @if (x.pendingWithdrawal) { · {{ x.pendingWithdrawal | currency:'INR':'symbol':'1.0-0' }} pending }</span></div>
  </div>

  <div class="card box"><h3>Your member join code</h3>
    <div class="code"><b>{{ x.partner.code }}</b><button class="btn-sm" type="button" (click)="copy(x.partner.code)">{{ copied() === x.partner.code ? 'Copied ✓' : 'Copy code' }}</button></div>
    <p class="small muted">Students who register with this code (or with a friend's code of one of your students) become your students. You earn commission on every top-up they make.</p>
    <div class="actions"><a class="btn-yellow sm" [href]="wa(x)" target="_blank" rel="noopener">Share on WhatsApp</a><button class="btn-sm" type="button" (click)="copy(link(x))">{{ copied() === link(x) ? 'Link copied ✓' : 'Copy join link' }}</button></div></div>

  @if (x.pincodes.length) { <div class="card box"><h3>Your pin codes</h3>
    <div class="list">@for (p of x.pincodes; track p.pincode) { <div class="oh"><b>{{ p.pincode }}</b><span class="small muted">{{ p.leads }} leads · {{ p.admissions }} joined @if (p.fresh) { · {{ p.fresh }} new }</span></div> }</div></div> }
  @if (x.sessions.length) { <div class="card box"><h3>Recent student sessions</h3>
    <div class="list">@for (s of x.sessions; track $index) { <div class="small">{{ s.student }} · {{ s.minutes }} min · {{ s.status }}</div> }</div></div> }

  <div class="card box"><h3>Direct referral commission</h3>
    <p class="small muted">When one of your members directly invites a new member, they earn this % of the new member's first top-up. It is paid from your commission ({{ x.partner.commissionPercent }}%), so it cannot be more than that. Only direct referrals are paid.</p>
    <label class="pc">Referral % <input type="number" min="0" [max]="x.partner.commissionPercent" step="0.5" [(ngModel)]="pct"></label>
    <button class="btn-blue" type="button" [disabled]="busy()" (click)="savePct()">Save referral %</button></div>

  <h2 class="sub">Latest commission</h2>
  @if (!x.recent.length) { <p class="empty">No commission yet. It appears here when your students top up their wallets.</p> }
  <div class="list">@for (t of x.recent; track $index) { <article class="item row"><div><b>+{{ t.amount | currency:'INR':'symbol':'1.0-2' }}</b><div class="small muted">{{ t.note }}</div></div><span class="small muted">{{ t.createdAt | date:'d MMM' }}</span></article> }</div>
}`,
  styles: [`.hi{margin:0;color:#5b6b85;font-size:14px}.nm{margin:0 0 12px}
  .wallet{background:linear-gradient(135deg,#062b55,#0d4f9c);color:#fff;border-radius:20px;padding:18px;box-shadow:0 8px 24px #062b5540}.wallet small{opacity:.8}.wallet b{display:block;font-size:34px;margin:2px 0 6px}.wallet span{font-size:13px;color:#ffd75e}
  .wb{display:flex;gap:10px;margin-top:14px}.wb a{flex:1;text-align:center;background:#fff;color:var(--navy);border-radius:12px;padding:10px;font-weight:700}.wb a:first-child{background:var(--yellow)}
  .box{padding:16px;margin:12px 0;display:flex;flex-direction:column;gap:8px}.box h3{margin:0}.code{display:flex;justify-content:space-between;align-items:center;gap:10px;background:#eef4fd;border:2px dashed #5aa2f0;border-radius:12px;padding:10px 14px}.code b{font-size:22px;letter-spacing:1px}
  .pc{display:flex;flex-direction:column;gap:4px;font-weight:600;font-size:13px}.pc input{padding:10px;border:1px solid #cfdcf0;border-radius:10px;font-size:16px}.row{flex-direction:row!important;justify-content:space-between;align-items:center}`],
})
export class FranchiseDashboardComponent implements OnInit {
  private api = inject(ApiService);
  d = signal<any>(null); error = signal(''); msg = signal(''); busy = signal(false); copied = signal(''); pct = 0;
  link = (x: any) => `${location.origin}/member/register?ref=${x.partner.code}`;
  wa = (x: any) => `https://wa.me/?text=${encodeURIComponent(`Get career guidance from The Academic Club. Register with my code ${x.partner.code}: ${this.link(x)}`)}`;
  async ngOnInit() { await this.load(); }
  async load() { try { const x = await this.api.get('/franchise/dashboard'); this.d.set(x); this.pct = x.partner.referralPercent; } catch (e) { this.error.set(errText(e)); } }
  async savePct() { this.busy.set(true); this.error.set(''); this.msg.set(''); try { this.msg.set((await this.api.put('/franchise/referral-percent', { percent: this.pct })).message); await this.load(); } catch (e) { this.error.set(errText(e)); } this.busy.set(false); }
  async copy(t: string) { try { await navigator.clipboard.writeText(t); this.copied.set(t); setTimeout(() => this.copied.set(''), 1500); } catch { /* clipboard unavailable */ } }
}
