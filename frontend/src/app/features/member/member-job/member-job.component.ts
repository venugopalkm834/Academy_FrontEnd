import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { errText } from '../../../core/utils/error.util';
import { J_KEY } from '../../../shared/catalog';

@Component({
  selector: 'ac-member-job', imports: [ReactiveFormsModule, CurrencyPipe, DatePipe, RouterLink, TPipe],
  template: `
<h1 class="page-title">💼 {{ 'job.title' | t }}</h1><p class="muted">{{ 'job.sub' | t }} @if (price() > 0) { <b>{{ price() | currency:'INR':'symbol':'1.0-0' }}</b> } @else { <b>{{ 'job.free' | t }}</b> }</p>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}@if (low()) { <a routerLink="../wallet"> {{ 'common.topUp' | t }}</a> }</div> }
<form class="card form" [formGroup]="f" (ngSubmit)="send()"><label>{{ 'job.need' | t }}<textarea formControlName="note" rows="4" [placeholder]="'job.ph' | t"></textarea></label><button class="btn-gr" [disabled]="busy()">{{ 'job.send' | t }}</button></form>
<h2 class="sub">{{ 'job.mine' | t }}</h2>
@if (!items().length) { <p class="empty">{{ 'job.none' | t }}</p> }
<div class="list">@for (j of items(); track j.id) { <article class="item"><div class="oh"><b>{{ j.note }}</b><span class="pill2" [class.ok]="j.status === 'DONE'" [class.warn]="j.status !== 'DONE'">{{ key[j.status] | t }}</span></div><small class="muted">{{ j.createdAt | date:'d MMM y' }}</small>@if (j.reply) { <div class="qa"><div class="a">💬 {{ j.reply }}</div></div> }</article> }</div>`,
})
export class MemberJobComponent implements OnInit {
  private fb = inject(FormBuilder); private api = inject(ApiService); private i18n = inject(I18nService);
  f = this.fb.nonNullable.group({ note: ['', [Validators.required, Validators.minLength(5)]] }); items = signal<any[]>([]); price = signal(0); key = J_KEY; msg = signal(''); err = signal(''); busy = signal(false); low = signal(false);
  async ngOnInit() { await this.load(); }
  async load() { const d = await this.api.get('/member/job-support'); this.items.set(d.items); this.price.set(d.price); }
  async send() {
    if (this.f.invalid) { this.f.markAllAsTouched(); this.err.set(this.i18n.t('ask.short')); return; }
    this.busy.set(true); this.err.set(''); this.msg.set(''); this.low.set(false);
    try { await this.api.post('/member/job-support', this.f.getRawValue()); this.msg.set(this.i18n.t('job.sent')); this.f.reset({ note: '' }); await this.load(); } catch (e: any) { this.err.set(errText(e)); this.low.set(e?.status === 402); } finally { this.busy.set(false); }
  }
}
