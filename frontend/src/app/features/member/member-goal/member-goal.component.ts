import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { errText } from '../../../core/utils/error.util';
import { CONFUSION_KEYS, GOAL_CARDS } from '../../../shared/catalog';

@Component({
  selector: 'ac-member-goal', imports: [ReactiveFormsModule, TPipe],
  template: `
<h1 class="page-title">🎯 {{ 'goal.title' | t }}</h1><p class="muted">{{ 'goal.sub' | t }}</p>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
<form class="card form" [formGroup]="f" (ngSubmit)="save()">
  <div class="tags">@for (g of cards; track g.key) { <button type="button" class="chip" [class.on]="f.value.title === label(g.key)" (click)="f.patchValue({ title: label(g.key) })">{{ g.icon }} {{ ('goal.' + g.key) | t }}</button> }</div>
  <label>{{ 'goal.yourGoal' | t }}<input formControlName="title" [placeholder]="'goal.goalPh' | t"></label>
  <label>{{ 'goal.detail' | t }}<input formControlName="detail" [placeholder]="'goal.detailPh' | t"></label>
  <label>{{ 'goal.education' | t }}<input formControlName="education" [placeholder]="'goal.educationPh' | t"></label>
  <div><b>{{ 'goal.confusions' | t }}</b><div class="tags" style="margin-top:8px">@for (c of confs; track c) { <label class="opt" [class.on]="has(c)"><input type="checkbox" [checked]="has(c)" (change)="toggle(c)">{{ ('conf.' + c) | t }}</label> }</div></div>
  <button class="btn-blue" [disabled]="busy()">{{ 'common.save' | t }}</button>
</form>`,
})
export class MemberGoalComponent implements OnInit {
  private fb = inject(FormBuilder); private api = inject(ApiService); private i18n = inject(I18nService);
  cards = GOAL_CARDS.filter((g) => g.key !== 'confused').concat(GOAL_CARDS.filter((g) => g.key === 'confused')); confs = CONFUSION_KEYS; picked = signal<string[]>([]); msg = signal(''); err = signal(''); busy = signal(false);
  f = this.fb.nonNullable.group({ title: ['', [Validators.required, Validators.minLength(2)]], detail: [''], education: [''] });
  label = (k: string) => this.i18n.t('goal.' + k); has = (c: string) => this.picked().includes(this.i18n.t('conf.' + c));
  toggle(c: string) { const t = this.i18n.t('conf.' + c); this.picked.set(this.has(c) ? this.picked().filter((x) => x !== t) : [...this.picked(), t].slice(0, 6)); }
  async ngOnInit() { try { const d = await this.api.get('/member/overview'); if (d.goal) { this.f.patchValue({ title: d.goal.title, detail: d.goal.detail, education: d.goal.education }); this.picked.set(d.goal.confusions || []); } } catch { /* new student */ } }
  async save() {
    if (this.f.invalid) { this.f.markAllAsTouched(); this.err.set(this.i18n.t('goal.enter')); return; }
    this.busy.set(true); this.err.set(''); this.msg.set('');
    try { await this.api.put('/member/goal', { ...this.f.getRawValue(), confusions: this.picked() }); this.msg.set(this.i18n.t('common.saved')); } catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
}
