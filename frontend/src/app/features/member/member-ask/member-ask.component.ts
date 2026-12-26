import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { errText } from '../../../core/utils/error.util';
import { Q_KEY } from '../../../shared/catalog';
import { ConfirmSheetComponent } from '../../../shared/components/confirm-sheet/confirm-sheet.component';

@Component({
  selector: 'ac-member-ask', imports: [ReactiveFormsModule, DatePipe, RouterLink, TPipe, ConfirmSheetComponent],
  template: `
<h1 class="page-title">❓ {{ 'ask.title' | t }}</h1><p class="muted">{{ 'ask.sub' | t:{ price: price() } }}</p>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}@if (low()) { <a routerLink="../wallet"> {{ 'common.topUp' | t }}</a> }</div> }
<form class="card form" [formGroup]="f" (ngSubmit)="ask()"><label>{{ 'ask.yourQ' | t }}<textarea formControlName="text" rows="4" [placeholder]="'ask.ph' | t"></textarea></label><button class="btn-ind" [disabled]="busy()">{{ 'ask.send' | t:{ price: price() } }}</button></form>
<h2 class="sub">{{ 'ask.history' | t }}</h2>
@if (!items().length) { <p class="empty">{{ 'ask.none' | t }}</p> }
<div class="list">@for (q of items(); track q.id) { <article class="item qa"><div class="oh"><b>{{ q.text }}</b><span class="pill2" [class.ok]="q.status === 'ANSWERED'" [class.warn]="q.status === 'PENDING'" [class.bad]="q.status === 'REFUNDED'">{{ key[q.status] | t }}</span></div>
  <small class="muted">{{ q.createdAt | date:'d MMM, h:mm a' }}</small>@if (q.answer) { <div class="a">💬 {{ q.answer }}</div> }</article> }</div>
@if (confirm()) { <ac-confirm-sheet emoji="❓" [title]="'ask.confirm' | t" [message]="'ask.confirmMsg' | t:{ price: price() }" [okText]="'common.pay' | t" (ok)="go()" (cancel)="confirm.set(false)" /> }`,
})
export class MemberAskComponent implements OnInit {
  private fb = inject(FormBuilder); private api = inject(ApiService); private i18n = inject(I18nService);
  f = this.fb.nonNullable.group({ text: ['', [Validators.required, Validators.minLength(5)]] }); items = signal<any[]>([]); price = signal(10); key = Q_KEY;
  msg = signal(''); err = signal(''); busy = signal(false); confirm = signal(false); low = signal(false);
  async ngOnInit() { await this.load(); }
  async load() { const d = await this.api.get('/member/questions'); this.items.set(d.items); this.price.set(d.price); }
  ask() { this.msg.set(''); this.err.set(''); if (this.f.invalid) { this.f.markAllAsTouched(); this.err.set(this.i18n.t('ask.short')); return; } this.confirm.set(true); }
  async go() {
    this.confirm.set(false); this.busy.set(true); this.low.set(false);
    try { await this.api.post('/member/questions', this.f.getRawValue()); this.msg.set(this.i18n.t('ask.sent')); this.f.reset({ text: '' }); await this.load(); }
    catch (e: any) { this.err.set(errText(e)); this.low.set(e?.status === 402); } finally { this.busy.set(false); }
  }
}
