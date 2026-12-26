import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { errText } from '../../core/utils/error.util';
import { C_KEY } from '../../shared/catalog';

@Component({
  selector: 'ac-mentor-consultations', imports: [CurrencyPipe, DatePipe, TPipe],
  template: `
<h1 class="page-title">📅 {{ 'm.consults' | t }}</h1>
<div class="tabs"><button type="button" [class.on]="tab() === 'BOOKED'" (click)="tab.set('BOOKED')">{{ 'c.BOOKED' | t }}</button><button type="button" [class.on]="tab() === 'DONE'" (click)="tab.set('DONE')">{{ 'm.history' | t }}</button></div>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
<div class="list">@for (c of shown(); track c.id) { <div class="item"><div class="oh"><b>{{ c.student }}</b><span class="pill2" [class.ok]="c.status === 'COMPLETED'">{{ ck[c.status] | t }}</span></div>
  <div>{{ c.minutes }} {{ 'consult.minutes' | t }} · {{ c.price | currency:'INR':'symbol':'1.0-0' }}</div><div class="small">🕒 {{ c.slot | date:'EEE, d MMM, h:mm a' }}</div>
  @if (c.topic) { <div class="small">💬 {{ c.topic }}</div> } @if (c.phone) { <a class="small" [href]="'tel:' + c.phone">📞 {{ c.phone }}</a> }
  @if (c.status === 'BOOKED') {
    <label>{{ 'm.meetLink' | t }}<input type="url" [value]="c.link || ''" placeholder="https://meet.google.com/…" (input)="links[c.id] = $any($event.target).value"></label>
    <div class="actions"><button class="btn-sm yellow" type="button" (click)="saveLink(c)">{{ 'common.save' | t }}</button>
      @if (c.link) { <a class="btn-gr" [href]="c.link" target="_blank" rel="noopener">▶ {{ 'consult.join' | t }}</a> }
      <button class="btn-ind" type="button" (click)="complete(c)">✓ {{ 'm.complete' | t }}</button><button class="btn-sm red" type="button" (click)="cancel(c)">{{ 'common.cancel' | t }}</button></div> } </div> }
  @if (!shown().length) { <p class="empty">{{ 'm.noBookings' | t }}</p> }</div>`,
})
export class MentorConsultationsComponent implements OnInit {
  private api = inject(ApiService); private i18n = inject(I18nService);
  items = signal<any[]>([]); tab = signal('BOOKED'); msg = signal(''); err = signal(''); links: Record<string, string> = {}; ck = C_KEY;
  shown() { return this.items().filter((c) => (this.tab() === 'BOOKED') === (c.status === 'BOOKED')); }
  async ngOnInit() { await this.load(); }
  async load() { this.items.set((await this.api.get('/mentor/consultations')).items); }
  private async run(fn: () => Promise<any>) { this.err.set(''); this.msg.set(''); try { await fn(); this.msg.set(this.i18n.t('common.saved')); await this.load(); } catch (e) { this.err.set(errText(e)); } }
  saveLink(c: any) { return this.run(() => this.api.put(`/mentor/consultations/${c.id}/link`, { link: (this.links[c.id] ?? c.link ?? '').trim() })); }
  complete(c: any) { return this.run(() => this.api.post(`/mentor/consultations/${c.id}/complete`, {})); }
  cancel(c: any) { if (confirm(this.i18n.t('common.sure'))) return this.run(() => this.api.post(`/mentor/consultations/${c.id}/cancel`, {})); return; }
}
