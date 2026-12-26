import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { STAGE_KEY, STEP_KEY } from '../../../shared/catalog';

@Component({
  selector: 'ac-member-home', imports: [RouterLink, CurrencyPipe, TPipe],
  template: `
@if (d(); as d) {
<div class="who2 top"><div class="avatar big">@if (d.photoUrl) { <img [src]="d.photoUrl" alt=""> } @else { 🧑‍🎓 }<i class="online"></i></div><div class="grow"><small>{{ 'home.namaste' | t }} 👋</small><b class="nm">{{ d.name }}</b><small>{{ 'home.sub' | t }}</small></div></div>
<section class="hero-s"><div class="hs-copy"><span class="badge-s">🎓 THE ACADEMIC CLUB</span><h2>{{ 'home.bannerTitle' | t }}</h2><p>{{ 'home.bannerSub' | t }}</p>
  <ul><li>✓ {{ 'home.expert' | t }}</li><li>✓ {{ 'home.trusted' | t }}</li><li>✓ {{ 'home.proven' | t }}</li></ul></div>
  <div class="hs-art" aria-hidden="true"><span class="t">🎯</span><span class="b">🧑‍🎓</span><span class="g">📈</span></div></section>
<div class="g2">
  <section class="gc"><div class="gh"><h3><span class="ic ic-g">🎯</span> {{ 'home.myGoal' | t }}</h3></div>
    @if (d.goal) { <div class="gh"><b class="gt">{{ d.goal.title }}</b><span class="pill2 ok">● {{ stage[d.goal.stage] | t }}</span></div><p class="sm2">{{ d.goal.detail }}</p><div class="pbar"><i [style.width.%]="d.progress"></i></div><div class="sm2 row2"><span>{{ d.progress }}% {{ 'home.completed' | t }}</span><b>{{ d.progress }}%</b></div> }
    @else { <p class="sm2">{{ 'home.noGoal' | t }}</p> }
    <div class="gh"><a routerLink="../goal" class="lnk">{{ d.goal ? ('home.viewGoal' | t) : ('home.setGoal' | t) }} →</a><a routerLink="../goal" class="edit" aria-label="Edit">✎</a></div></section>
  <section class="gc"><div class="gh"><h3><span class="ic ic-t">👥</span> {{ 'home.myMentor' | t }}</h3></div>
    @if (d.mentor) { <div class="who2"><div class="avatar">@if (d.mentor.photoUrl) { <img [src]="d.mentor.photoUrl" alt=""> } @else { 🧑‍🏫 }</div><div><small class="ok-text">✔ {{ 'home.connected' | t }}</small><b>{{ d.mentor.name }}</b><small>{{ d.mentor.title }}{{ d.mentor.experience ? ' • ' + d.mentor.experience : '' }}</small></div></div>
      <div class="actions two"><a class="btn-chat" [href]="wa(d.mentor)" target="_blank" rel="noopener"><span class="wa">✆</span> {{ 'home.chat' | t }}</a><a class="btn-call" [href]="'tel:' + d.mentor.phone" aria-label="Call">📞</a></div>
    } @else { <p class="sm2">{{ 'home.noMentor' | t }}</p> }</section>
</div>
<div class="gh sec-h"><h2>{{ 'home.nextStep' | t }}</h2><a routerLink="../steps" class="lnk">{{ 'home.viewAll' | t }} →</a></div>
<section class="gc steps-c">@if (!d.steps.length) { <p class="sm2">{{ 'home.noSteps' | t }}</p> }
  <ol class="stepl s2">@for (s of d.steps.slice(0, 4); track s.id; let i = $index) { <li [class]="s.status"><span class="no">{{ s.status === 'COMPLETED' ? i + 1 : i + 1 }}</span><span class="tx"><b>{{ s.title }}</b>@if (s.detail) { <small>{{ s.detail }}</small> }</span><span class="pill2" [class]="s.status">{{ stepKey[s.status] | t }}{{ s.status === 'COMPLETED' ? ' ✓' : s.status === 'IN_PROGRESS' ? ' →' : '' }}</span></li> }</ol></section>
<div class="g2 mt">
  <section class="gc wal"><div class="wl"><span class="ic ic-w">👛</span><b>{{ 'home.wallet' | t }}</b></div><div class="big">{{ d.balance | currency:'INR':'symbol':'1.0-0' }}</div><p class="sm2">{{ 'home.available' | t }}</p><div class="gh"><a routerLink="../wallet" class="btn-addm">⊕ {{ 'home.addMoney' | t }}</a><a routerLink="../wallet" class="lnkw">{{ 'home.history' | t }} →</a></div></section>
  <section class="gc mon"><div class="wl"><span class="ic ic-p">🎁</span><b>{{ 'home.monthlyTitle' | t }}</b></div><ul class="chk"><li>{{ 'home.b1' | t }}</li><li>{{ 'home.b2' | t }}</li><li>{{ 'home.b3' | t }}</li></ul>
    @if (d.subscription) { <span class="pill2 ok">✔ {{ 'home.activeTill' | t:{ date: fmt(d.subscription.endsAt) } }}</span> } @else { <a routerLink="../monthly" class="go" aria-label="Subscribe">→</a> }</section>
</div>
<div class="gh sec-h"><h2>{{ 'home.services' | t }}</h2></div>
<div class="g2 svcs">
  <section class="gc svc"><div class="srow"><span class="ic ic-b big2">❔</span><div><h3>{{ 'home.ask' | t }}</h3></div></div><div class="srow2"><div class="big">{{ d.prices.question | currency:'INR':'symbol':'1.0-0' }} <small>/ {{ 'home.perQuestion' | t }}</small></div><a routerLink="../ask" class="btn-ind">{{ 'home.askNow' | t }} →</a></div></section>
  <section class="gc svc"><div class="srow"><span class="ic ic-o big2">📅</span><div><h3>{{ 'home.consult' | t }}</h3></div></div><div class="srow2"><div class="big">{{ d.prices.consult15 | currency:'INR':'symbol':'1.0-0' }} <small>/ {{ 'home.perSession' | t }}</small></div><a routerLink="../consult" class="btn-or">{{ 'home.bookNow' | t }} →</a></div></section>
  <section class="gc svc s-pu"><h3>{{ 'home.monthlyTitle' | t }}</h3><div class="big">{{ d.prices.monthly | currency:'INR':'symbol':'1.0-0' }} <small>/ {{ 'home.perMonth' | t }}</small></div><a routerLink="../monthly" class="btn-wh">{{ 'home.subscribe' | t }} →</a><span class="deco">🗓️</span></section>
  <section class="gc svc s-gr"><h3>{{ 'home.job' | t }}</h3><p class="sm2">{{ 'home.jobSub' | t }}</p><a routerLink="../job" class="btn-gdk">{{ 'home.getSupport' | t }} →</a><span class="deco">💼</span></section>
</div>
} @else if (err()) { <div class="note err">{{ err() }}</div> } @else { <p class="empty">…</p> }`,
})
export class MemberHomeComponent implements OnInit {
  private api = inject(ApiService); d = signal<any>(null); err = signal(''); stage = STAGE_KEY; stepKey = STEP_KEY;
  async ngOnInit() { try { this.d.set(await this.api.get('/member/overview')); } catch (e: any) { this.err.set(e?.error?.message || 'Could not load'); } }
  wa = (m: any) => `https://wa.me/91${String(m.whatsapp || m.phone).replace(/\D/g, '').slice(-10)}`;
  fmt = (v: string) => new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
