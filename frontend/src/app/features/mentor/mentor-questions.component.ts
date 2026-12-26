import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { errText } from '../../core/utils/error.util';
import { Q_KEY } from '../../shared/catalog';

@Component({
  selector: 'ac-mentor-questions', imports: [CurrencyPipe, DatePipe, TPipe],
  template: `
<h1 class="page-title">❓ {{ 'm.questionsTitle' | t }}</h1>
<div class="tabs"><button type="button" [class.on]="tab() === 'PENDING'" (click)="tab.set('PENDING')">{{ 'q.PENDING' | t }}</button><button type="button" [class.on]="tab() === 'ANSWERED'" (click)="tab.set('ANSWERED')">{{ 'q.ANSWERED' | t }}</button></div>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
<div class="list">@for (q of shown(); track q.id) { <div class="item"><div class="oh"><b>{{ q.student }}</b><span class="pill2" [class.ok]="q.status === 'ANSWERED'">{{ qk[q.status] | t }}</span></div>
  <p>{{ q.text }}</p><small class="muted">{{ q.createdAt | date:'d MMM, h:mm a' }} · {{ q.price | currency:'INR':'symbol':'1.0-0' }}</small>
  @if (q.answer) { <div class="qa"><b>💬</b> {{ q.answer }}</div> }
  @if (q.status === 'PENDING') { <textarea rows="3" [placeholder]="'m.writeAnswer' | t" (input)="draft[q.id] = $any($event.target).value"></textarea><button class="btn-gr" type="button" [disabled]="busy()" (click)="send(q)">{{ 'm.sendAnswer' | t }}</button> } </div> }
  @if (!shown().length) { <p class="empty">{{ 'm.noQuestions' | t }}</p> }</div>`,
})
export class MentorQuestionsComponent implements OnInit {
  private api = inject(ApiService); private i18n = inject(I18nService);
  items = signal<any[]>([]); tab = signal('PENDING'); msg = signal(''); err = signal(''); busy = signal(false); draft: Record<string, string> = {}; qk = Q_KEY;
  shown() { return this.items().filter((q) => q.status === this.tab() || (this.tab() === 'ANSWERED' && q.status === 'REFUNDED')); }
  async ngOnInit() { await this.load(); }
  async load() { this.items.set((await this.api.get('/mentor/questions')).items); }
  async send(q: any) { this.err.set(''); this.msg.set(''); const a = (this.draft[q.id] || '').trim(); if (a.length < 3) { this.err.set(this.i18n.t('m.writeAnswer')); return; }
    this.busy.set(true); try { await this.api.post(`/mentor/questions/${q.id}/answer`, { answer: a }); this.msg.set(this.i18n.t('common.saved')); await this.load(); } catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); } }
}
