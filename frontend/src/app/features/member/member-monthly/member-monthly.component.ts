import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { errText } from '../../../core/utils/error.util';
import { ConfirmSheetComponent } from '../../../shared/components/confirm-sheet/confirm-sheet.component';

@Component({
  selector: 'ac-member-monthly', imports: [CurrencyPipe, RouterLink, TPipe, ConfirmSheetComponent],
  template: `
<h1 class="page-title">🗓️ {{ 'monthly.title' | t }}</h1>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}@if (low()) { <a routerLink="../wallet"> {{ 'common.topUp' | t }}</a> }</div> }
@if (d(); as d) { <section class="gc" style="background:#f1ecff"><div class="svc"><div class="big">{{ d.prices.monthly | currency:'INR':'symbol':'1.0-0' }} <small>/ {{ d.prices.monthlyDays }} {{ 'monthly.days' | t }}</small></div>
  <ul class="sm2" style="padding-left:18px;margin:6px 0;line-height:1.9;font-size:14px"><li>✔ {{ 'home.b1' | t }}</li><li>✔ {{ 'home.b2' | t }}</li><li>✔ {{ 'home.b3' | t }}</li></ul>
  @if (d.subscription) { <span class="pill2 ok">✔ {{ 'monthly.activeTill' | t:{ date: fmt(d.subscription.endsAt) } }}</span>@if (d.subscription.nextCheckIn) { <p class="sm2">📍 {{ 'monthly.nextCheck' | t }}: <b>{{ fmt(d.subscription.nextCheckIn) }}</b></p> } }
  <button class="btn-ind" type="button" [disabled]="busy()" (click)="confirm.set(true)">{{ (d.subscription ? 'monthly.renew' : 'home.subscribe') | t }} →</button></div></section> }
@if (confirm()) { <ac-confirm-sheet emoji="🗓️" [title]="'monthly.confirm' | t" [message]="'monthly.confirmMsg' | t:{ price: d()?.prices.monthly }" [okText]="'common.pay' | t" (ok)="go()" (cancel)="confirm.set(false)" /> }`,
})
export class MemberMonthlyComponent implements OnInit {
  private api = inject(ApiService); private i18n = inject(I18nService); d = signal<any>(null); msg = signal(''); err = signal(''); busy = signal(false); confirm = signal(false); low = signal(false);
  async ngOnInit() { this.d.set(await this.api.get('/member/overview')); }
  fmt = (v: string) => new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  async go() {
    this.confirm.set(false); this.busy.set(true); this.err.set(''); this.msg.set(''); this.low.set(false);
    try { await this.api.post('/member/subscription', {}); this.msg.set(this.i18n.t('monthly.done')); this.d.set(await this.api.get('/member/overview')); } catch (e: any) { this.err.set(errText(e)); this.low.set(e?.status === 402); } finally { this.busy.set(false); }
  }
}
