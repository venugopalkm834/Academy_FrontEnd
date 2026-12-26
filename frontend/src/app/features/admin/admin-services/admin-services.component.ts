import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-services', imports: [CurrencyPipe, DatePipe],
  template: `
<h1 class="page-title">Services</h1>
<div class="tabs">@for (t of tabs; track t.k) { <button type="button" [class.on]="tab() === t.k" (click)="go(t.k)">{{ t.l }}</button> }</div>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
<div class="list">@for (x of items(); track x.id) { <div class="item">
  <div class="oh"><b>{{ x.student }}</b><span class="pill2" [class.ok]="x.status === 'ANSWERED' || x.status === 'COMPLETED' || x.status === 'DONE' || x.active">{{ x.status || (x.active ? 'ACTIVE' : 'ENDED') }}</span></div>
  <small class="muted">Mentor: {{ x.mentor }}@if (x.price !== undefined) { · {{ x.price | currency:'INR':'symbol':'1.0-0' }} }</small>
  @if (x.text) { <p>{{ x.text }}</p> } @if (x.note) { <p>{{ x.note }}</p> } @if (x.answer) { <div class="qa">💬 {{ x.answer }}</div> } @if (x.reply) { <div class="qa">💬 {{ x.reply }}</div> }
  @if (x.slot) { <div class="small">🕒 {{ x.slot | date:'EEE, d MMM, h:mm a' }} · {{ x.minutes }} min</div> } @if (x.endsAt) { <div class="small">{{ x.startsAt | date:'d MMM' }} → {{ x.endsAt | date:'d MMM y' }}</div> }
  @if (tab() === 'questions' && x.status === 'PENDING') { <button class="btn-sm red" type="button" (click)="refund(x)">Refund student</button> }
  @if (tab() === 'consultations' && x.status === 'BOOKED') { <button class="btn-sm red" type="button" (click)="cancel(x)">Cancel &amp; refund</button> } </div> }
  @if (!items().length) { <p class="empty">Nothing here yet.</p> }</div>`,
})
export class AdminServicesComponent implements OnInit {
  private api = inject(ApiService);
  items = signal<any[]>([]); tab = signal('questions'); msg = signal(''); err = signal('');
  tabs = [{ k: 'questions', l: 'Questions' }, { k: 'consultations', l: 'Consultations' }, { k: 'subscriptions', l: 'Monthly' }, { k: 'job-support', l: 'Job support' }];
  async ngOnInit() { await this.load(); }
  async go(k: string) { this.tab.set(k); await this.load(); }
  async load() { this.err.set(''); try { this.items.set((await this.api.get(`/admin/${this.tab()}`)).items); } catch (e) { this.err.set(errText(e)); } }
  private async act(path: string) { this.err.set(''); this.msg.set(''); try { const r: any = await this.api.post(path, {}); this.msg.set(r?.message || 'Done'); await this.load(); } catch (e) { this.err.set(errText(e)); } }
  refund(x: any) { if (confirm('Refund this question to the student?')) return this.act(`/admin/questions/${x.id}/refund`); return; }
  cancel(x: any) { if (confirm('Cancel this booking and refund the student?')) return this.act(`/admin/consultations/${x.id}/cancel`); return; }
}
