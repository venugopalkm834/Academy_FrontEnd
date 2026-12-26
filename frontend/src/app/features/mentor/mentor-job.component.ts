import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { errText } from '../../core/utils/error.util';
import { J_KEY } from '../../shared/catalog';

@Component({
  selector: 'ac-mentor-job', imports: [DatePipe, TPipe],
  template: `
<h1 class="page-title">💼 {{ 'm.jobTitle' | t }}</h1>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
<div class="list">@for (j of items(); track j.id) { <div class="item"><div class="oh"><b>{{ j.student }}</b><span class="pill2" [class.ok]="j.status === 'DONE'">{{ jk[j.status] | t }}</span></div>
  <p>{{ j.note }}</p><small class="muted">{{ j.createdAt | date:'d MMM y' }} · {{ j.phone }}</small>@if (j.reply) { <div class="qa">💬 {{ j.reply }}</div> }
  @if (j.status === 'OPEN' || j.status === 'IN_PROGRESS') { <textarea rows="2" [placeholder]="'m.writeAnswer' | t" (input)="draft[j.id] = $any($event.target).value"></textarea>
    <div class="actions">@if (j.status === 'OPEN') { <button class="btn-sm yellow" type="button" (click)="set(j, 'IN_PROGRESS')">{{ 'j.IN_PROGRESS' | t }}</button> }<button class="btn-gr" type="button" (click)="set(j, 'DONE')">✓ {{ 'j.DONE' | t }}</button></div> } </div> }
  @if (!items().length) { <p class="empty">{{ 'm.noJobs' | t }}</p> }</div>`,
})
export class MentorJobComponent implements OnInit {
  private api = inject(ApiService); private i18n = inject(I18nService);
  items = signal<any[]>([]); msg = signal(''); err = signal(''); draft: Record<string, string> = {}; jk = J_KEY;
  async ngOnInit() { await this.load(); }
  async load() { this.items.set((await this.api.get('/mentor/job-support')).items); }
  async set(j: any, status: string) { this.err.set(''); this.msg.set(''); try { await this.api.put(`/mentor/job-support/${j.id}`, { status, reply: this.draft[j.id] ?? j.reply ?? '' }); this.msg.set(this.i18n.t('common.saved')); await this.load(); } catch (e) { this.err.set(errText(e)); } }
}
