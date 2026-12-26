import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { STAGE_KEY } from '../../shared/catalog';

@Component({
  selector: 'ac-mentor-home', imports: [RouterLink, CurrencyPipe, DatePipe, TPipe],
  template: `
@if (d(); as d) {
<section class="hero-m"><div class="hm-copy"><h2>{{ 'm.hello' | t }} 🙏</h2><b class="nm">{{ d.name }}</b><span class="role">{{ d.title }}</span></div>
  <div class="hm-badge"><span>🧭</span><div><b>{{ 'brand.tag' | t }}</b></div></div><div class="hm-photo" aria-hidden="true">🧑‍🏫</div>
  <div class="hm-stats"><div class="st"><span class="ic ic-g">👥</span><div><small>{{ 'm.assigned' | t }}</small><b>{{ d.studentCount }} {{ 'm.students' | t }}</b></div></div><div class="st"><span class="ic ic-o">📅</span><div><small>{{ 'm.thisWeek' | t }}</small><b>{{ d.bookingsThisWeek }} {{ 'm.bookings' | t }}</b></div></div></div></section>
<div class="gh sec-h"><div><h2>{{ 'm.report' | t }}</h2></div><a routerLink="../students" class="lnk">{{ 'home.viewAll' | t }} ›</a></div>
<section class="gc rep">@if (!d.students.length) { <p class="sm2">{{ 'm.noStudents' | t }}</p> }
  @for (s of d.students; track s.id; let i = $index) { <a [routerLink]="['../students', s.id]" class="who2 rw"><div class="avatar ini" [style.background]="tint(i)">{{ s.name.slice(0, 2).toUpperCase() }}</div><div class="grow"><b>{{ s.name }}</b><small>{{ s.education }}{{ s.education && s.city ? ' • ' : '' }}{{ s.city }}</small><small>{{ 'm.goal' | t }}: {{ s.goal || '—' }}</small></div><span class="stg" [class]="s.stage">{{ stage[s.stage] | t }}</span></a> }
  <div class="strip"><span>📊 {{ 'm.newEnq' | t:{ n: d.newEnquiriesThisWeek } }}</span><a routerLink="../students" class="btn-teal">{{ 'm.viewDetails' | t }} ›</a></div></section>
<div class="g2 mt">
  <section class="gc"><div class="gh"><h3><span class="ic ic-p">🎯</span> {{ 'm.confusion' | t }}</h3></div><p class="sm2">{{ 'm.needGuidance' | t:{ n: d.confusedStudents } }}</p><div class="tags">@for (t of d.confusionTags; track t) { <span class="tag2">{{ t }}</span> }</div><a routerLink="../students" class="lnk">{{ 'm.viewDetails' | t }} ›</a></section>
  <section class="gc"><div class="gh"><h3><span class="ic ic-o">❓</span> {{ 'm.questionsTitle' | t }}</h3></div><div class="big">{{ d.questions.price | currency:'INR':'symbol':'1.0-0' }}</div><p class="sm2">{{ 'home.perQuestion' | t }}</p>
    <div class="gh"><span class="sm2"><b>{{ d.questions.pending }}</b> {{ 'm.pending' | t }}</span><a routerLink="../questions" class="btn-teal">{{ 'm.answerNow' | t }} →</a></div></section>
</div>
<div class="gh sec-h"><h2>{{ 'm.consults' | t }}</h2><a routerLink="../consultations" class="lnk">{{ 'm.manage' | t }} ›</a></div>
<div class="g2 ct"><section class="gc c15"><div class="gh"><b>🕒 15 {{ 'consult.minutes' | t }}</b><b class="pr">{{ d.consultations.price15 | currency:'INR':'symbol':'1.0-0' }} <small>/ {{ 'home.perSession' | t }}</small></b></div><p class="sm2">{{ d.consultations.today15 }} {{ 'm.bookings' | t }} {{ 'm.today' | t }}</p></section>
  <section class="gc c30"><div class="gh"><b>🕒 30 {{ 'consult.minutes' | t }}</b><b class="pr">{{ d.consultations.price30 | currency:'INR':'symbol':'1.0-0' }} <small>/ {{ 'home.perSession' | t }}</small></b></div><p class="sm2">{{ d.consultations.today30 }} {{ 'm.bookings' | t }} {{ 'm.today' | t }}</p></section></div>
@if (d.consultations.next; as n) { <section class="gc nx"><div class="who2"><div class="avatar ini" style="background:#e9ecf5;color:#33415f">{{ n.student.slice(0, 2).toUpperCase() }}</div><div class="grow"><b>{{ n.student }} • {{ n.minutes }} {{ 'consult.minutes' | t }}</b><small>{{ n.slot | date:'EEE, d MMM, h:mm a' }}</small></div>@if (n.link) { <a class="btn-teal" [href]="n.link" target="_blank" rel="noopener">{{ 'consult.join' | t }}</a> } @else { <a routerLink="../consultations" class="btn-sm ghost">{{ 'm.addLink' | t }}</a> }</div></section> }
<section class="gc mo mt"><div class="gh"><div><h3>{{ 'm.monthlyStudents' | t }}</h3></div><span class="pill2 info">{{ d.subscribers.active }} {{ 'm.active' | t }}</span></div>
  <div class="avs">@for (s of d.subscribers.list.slice(0, 4); track s.id; let i = $index) { <span class="avatar ini sm" [style.background]="tint(i)">{{ s.name.slice(0, 1).toUpperCase() }}</span> }@if (d.subscribers.active > 4) { <span class="avatar ini sm more">+{{ d.subscribers.active - 4 }}</span> }@if (!d.subscribers.list.length) { <span class="sm2">{{ 'm.noSubs' | t }}</span> }</div>
  <div class="gh"><span class="sm2">@if (d.subscribers.nextCheckIn) { 📍 {{ 'monthly.nextCheck' | t }}: {{ d.subscribers.nextCheckIn | date:'EEE, d MMM' }} }</span><a routerLink="../subscribers" class="lnk">{{ 'm.viewList' | t }} ›</a></div></section>
<section class="gc inc mt"><div class="gh"><b>👛 {{ 'm.income' | t }}</b><a routerLink="../income" class="btn-wd">{{ 'wd.withdraw' | t }} ›</a></div>
  <div class="amt">{{ d.wallet.balance | currency:'INR':'symbol':'1.0-0' }}</div><p class="sm2">{{ 'home.available' | t }}</p>
  <div class="cols"><div><small>{{ 'm.incQuestions' | t }}</small><b>{{ d.wallet.questions.amount | currency:'INR':'symbol':'1.0-0' }}</b><small>({{ d.wallet.questions.count }})</small></div>
    <div><small>{{ 'm.incConsult' | t }}</small><b>{{ d.wallet.consult.amount | currency:'INR':'symbol':'1.0-0' }}</b><small>({{ d.wallet.consult.c15 + d.wallet.consult.c30 }})</small></div>
    <div><small>{{ 'm.incMonthly' | t }}</small><b>{{ d.wallet.monthly.amount | currency:'INR':'symbol':'1.0-0' }}</b><small>({{ d.wallet.monthly.count }})</small></div>
    <div><small>{{ 'm.incJob' | t }}</small><b>{{ d.wallet.job.amount | currency:'INR':'symbol':'1.0-0' }}</b><small>({{ d.wallet.job.count }})</small></div></div></section>
<div class="gh sec-h"><h2>{{ 'm.nextGuide' | t }}</h2><a routerLink="../students" class="lnk">{{ 'common.save' | t }} ›</a></div>
<section class="gc"><p class="sm2">💡 {{ 'm.nextGuideSub' | t }}</p><a routerLink="../students" class="btn-navyb">＋ {{ 'm.addUpdate' | t }}</a></section>
} @else if (err()) { <div class="note err">{{ err() }}</div> } @else { <p class="empty">…</p> }`,
})
export class MentorHomeComponent implements OnInit {
  private api = inject(ApiService); d = signal<any>(null); err = signal(''); stage = STAGE_KEY; tint = (i: number) => ['#e8e0fb', '#d9f1ef', '#ffe9d2', '#dfe9fb', '#fde1e6'][i % 5];
  async ngOnInit() { try { this.d.set(await this.api.get('/mentor/dashboard')); } catch (e: any) { this.err.set(e?.error?.message || 'Could not load'); } }
}
