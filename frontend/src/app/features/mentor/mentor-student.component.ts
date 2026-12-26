import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { errText } from '../../core/utils/error.util';
import { STAGE_KEY, STEP_KEY } from '../../shared/catalog';

@Component({
  selector: 'ac-mentor-student', imports: [ReactiveFormsModule, RouterLink, TPipe],
  template: `
<a routerLink=".." class="back">← {{ 'common.back' | t }}</a>
@if (s(); as s) {
<section class="gc"><div class="who2"><div class="avatar" style="font-weight:700;color:var(--navy)">{{ s.name.slice(0, 2).toUpperCase() }}</div><div><b>{{ s.name }}</b><small>{{ s.education }}{{ s.education && s.city ? ' • ' : '' }}{{ s.city }}</small><small>📞 {{ s.phone }}</small></div></div>
  <div class="small">🎯 <b>{{ s.goal || '—' }}</b> {{ s.detail }}</div>@if (s.confusions.length) { <div class="tags">@for (c of s.confusions; track c) { <span class="tag2">{{ c }}</span> }</div> }
  <label>{{ 'm.stage' | t }}<select [value]="s.stage" (change)="stage($any($event.target).value)">@for (k of stages; track k) { <option [value]="k" [selected]="k === s.stage">{{ key[k] | t }}</option> }</select></label>
  <div class="actions"><a class="btn-gr" [href]="'https://wa.me/91' + s.phone" target="_blank" rel="noopener">💬 WhatsApp</a><a class="btn-sm ghost" [href]="'tel:' + s.phone">📞</a></div></section>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
<h2 class="sub">🧭 {{ 'steps.title' | t }}</h2>
<section class="gc"><ol class="stepl">@for (x of s.steps; track x.id; let i = $index) { <li [class]="x.status"><span class="no">{{ x.status === 'COMPLETED' ? '✓' : i + 1 }}</span><span class="tx"><b>{{ x.title }}</b>@if (x.detail) { <small>{{ x.detail }}</small> }</span>
  <select [value]="x.status" (change)="setStatus(x, $any($event.target).value)" style="width:auto;min-height:36px">@for (k of statuses; track k) { <option [value]="k" [selected]="k === x.status">{{ stepKey[k] | t }}</option> }</select><button class="btn-sm red" type="button" (click)="del(x)">✕</button></li> }
  @if (!s.steps.length) { <li><span class="tx"><small>{{ 'home.noSteps' | t }}</small></span></li> }</ol></section>
<form class="card form" [formGroup]="f" (ngSubmit)="add()" style="margin-top:12px"><h3>＋ {{ 'm.addUpdate' | t }}</h3>
  <label>{{ 'm.stepTitle' | t }}<input formControlName="title" [placeholder]="'m.stepPh' | t"></label><label>{{ 'm.stepDetail' | t }}<input formControlName="detail"></label>
  <label>{{ 'm.stepStatus' | t }}<select formControlName="status">@for (k of statuses; track k) { <option [value]="k">{{ stepKey[k] | t }}</option> }</select></label>
  <button class="btn-ind" [disabled]="busy()">{{ 'm.addStep' | t }}</button></form>
@if (s.hasSub) { <form class="card form" style="margin-top:12px" (submit)="$event.preventDefault(); checkIn()"><h3>📍 {{ 'm.checkIn' | t }}</h3><label>{{ 'm.checkInDate' | t }}<input type="date" [value]="ci" (input)="ci = $any($event.target).value"></label><button class="btn-sm yellow" type="submit">{{ 'common.save' | t }}</button></form> }
}`,
})
export class MentorStudentComponent implements OnInit {
  private api = inject(ApiService); private fb = inject(FormBuilder); private i18n = inject(I18nService); id = inject(ActivatedRoute).snapshot.paramMap.get('id') as string;
  s = signal<any>(null); msg = signal(''); err = signal(''); busy = signal(false); ci = ''; key = STAGE_KEY; stepKey = STEP_KEY;
  stages = ['ENQUIRED', 'FOLLOW_UP', 'INTERESTED', 'GUIDED']; statuses = ['UPCOMING', 'IN_PROGRESS', 'COMPLETED'];
  f = this.fb.nonNullable.group({ title: ['', [Validators.required, Validators.minLength(2)]], detail: [''], status: ['UPCOMING'] });
  async ngOnInit() { await this.load(); }
  async load() { const s = await this.api.get(`/mentor/students/${this.id}`); const subs = (await this.api.get('/mentor/subscribers')).items; this.s.set({ ...s, hasSub: subs.some((x: any) => x.id === this.id) }); }
  private async run(fn: () => Promise<any>) { this.err.set(''); this.msg.set(''); try { await fn(); this.msg.set(this.i18n.t('common.saved')); await this.load(); } catch (e) { this.err.set(errText(e)); } }
  stage(v: string) { return this.run(() => this.api.put(`/mentor/students/${this.id}/stage`, { stage: v })); }
  add() { if (this.f.invalid) { this.f.markAllAsTouched(); return; } this.busy.set(true); return this.run(async () => { await this.api.post(`/mentor/students/${this.id}/steps`, this.f.getRawValue()); this.f.reset({ title: '', detail: '', status: 'UPCOMING' }); }).finally(() => this.busy.set(false)); }
  setStatus(x: any, v: string) { return this.run(() => this.api.put(`/mentor/steps/${x.id}`, { status: v })); }
  del(x: any) { if (confirm(this.i18n.t('common.sure'))) return this.run(() => this.api.delete(`/mentor/steps/${x.id}`)); return; }
  checkIn() { if (!this.ci) return; return this.run(() => this.api.put(`/mentor/students/${this.id}/check-in`, { nextCheckIn: this.ci })); }
}
