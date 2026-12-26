import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { errText } from '../../../core/utils/error.util';
import { C_KEY } from '../../../shared/catalog';
import { ConfirmSheetComponent } from '../../../shared/components/confirm-sheet/confirm-sheet.component';

const pad = (n: number) => String(n).padStart(2, '0');
const local = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

@Component({
  selector: 'ac-member-consult', imports: [FormsModule, CurrencyPipe, DatePipe, RouterLink, TPipe, ConfirmSheetComponent],
  template: `
<h1 class="page-title">📅 {{ 'consult.title' | t }}</h1>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}@if (low()) { <a routerLink="../wallet"> {{ 'common.topUp' | t }}</a> }</div> }
<section class="card form"><div class="g2">
  <label class="opt" [class.on]="minutes() === 15"><input type="radio" name="m" [checked]="minutes() === 15" (change)="minutes.set(15)">⏱ {{ 'consult.min15' | t }} · {{ prices().consult15 | currency:'INR':'symbol':'1.0-0' }}</label>
  <label class="opt" [class.on]="minutes() === 30"><input type="radio" name="m" [checked]="minutes() === 30" (change)="minutes.set(30)">⏱ {{ 'consult.min30' | t }} · {{ prices().consult30 | currency:'INR':'symbol':'1.0-0' }}</label></div>
  <label>{{ 'consult.when' | t }}<input type="datetime-local" [min]="min" [(ngModel)]="slot" name="slot"></label>
  <label>{{ 'consult.topic' | t }}<input [(ngModel)]="topic" name="topic" maxlength="200" [placeholder]="'consult.topicPh' | t"></label>
  <button class="btn-or" type="button" [disabled]="busy()" (click)="ask()">{{ 'consult.book' | t:{ price: price() } }}</button></section>
<h2 class="sub">{{ 'consult.mine' | t }}</h2>
@if (!items().length) { <p class="empty">{{ 'consult.none' | t }}</p> }
<div class="list">@for (c of items(); track c.id) { <article class="item"><div class="oh"><b>{{ c.minutes }} {{ 'consult.minutes' | t }} · {{ c.mentor }}</b><span class="pill2" [class.ok]="c.status === 'COMPLETED'" [class.warn]="c.status === 'BOOKED'" [class.bad]="c.status === 'CANCELLED'">{{ key[c.status] | t }}</span></div>
  <div class="small">🗓 {{ c.slot | date:'EEE, d MMM y, h:mm a' }} · {{ c.price | currency:'INR':'symbol':'1.0-0' }}</div>@if (c.topic) { <div class="small muted">{{ c.topic }}</div> }
  @if (c.status === 'BOOKED') { <div class="actions">@if (c.link) { <a class="btn-gr" [href]="c.link" target="_blank" rel="noopener">▶ {{ 'consult.join' | t }}</a> } @else { <small class="muted">{{ 'consult.noLink' | t }}</small> }<button class="btn-sm red" type="button" (click)="cancel(c)">{{ 'common.cancel' | t }}</button></div> }</article> }</div>
@if (confirm()) { <ac-confirm-sheet emoji="📅" [title]="'consult.confirm' | t" [message]="'consult.confirmMsg' | t:{ minutes: minutes(), price: price() }" [detail]="slot" [okText]="'common.pay' | t" (ok)="go()" (cancel)="confirm.set(false)" /> }`,
})
export class MemberConsultComponent implements OnInit {
  private api = inject(ApiService); private i18n = inject(I18nService);
  minutes = signal<15 | 30>(15); prices = signal({ consult15: 99, consult30: 199 }); items = signal<any[]>([]); key = C_KEY; slot = ''; topic = ''; min = local(new Date(Date.now() + 31 * 60e3));
  msg = signal(''); err = signal(''); busy = signal(false); confirm = signal(false); low = signal(false);
  price = () => (this.minutes() === 15 ? this.prices().consult15 : this.prices().consult30);
  async ngOnInit() { await this.load(); }
  async load() { const d = await this.api.get('/member/consultations'); this.items.set(d.items); this.prices.set(d.prices); }
  ask() { this.msg.set(''); this.err.set(''); if (!this.slot) { this.err.set(this.i18n.t('consult.pick')); return; } this.confirm.set(true); }
  async go() {
    this.confirm.set(false); this.busy.set(true); this.low.set(false);
    try { await this.api.post('/member/consultations', { minutes: this.minutes(), slot: new Date(this.slot).toISOString(), topic: this.topic }); this.msg.set(this.i18n.t('consult.booked')); this.slot = ''; this.topic = ''; await this.load(); }
    catch (e: any) { this.err.set(errText(e)); this.low.set(e?.status === 402); } finally { this.busy.set(false); }
  }
  async cancel(c: any) { this.err.set(''); try { await this.api.post(`/member/consultations/${c.id}/cancel`, {}); this.msg.set(this.i18n.t('consult.cancelled')); await this.load(); } catch (e) { this.err.set(errText(e)); } }
}
