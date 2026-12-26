import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { errText } from '../../core/utils/error.util';

@Component({
  selector: 'ac-franchise-leads', imports: [DatePipe],
  template: `
<h1 class="page-title">Enquiry Leads 📍</h1>
<p class="muted small">Students who filled the enquiry form with a pin code you serve. Call them and update the status.</p>
@if (error()) { <div class="note err">{{ error() }}</div> }
<div class="actions"><select (change)="pin = $any($event.target).value; load()"><option value="">All pin codes</option>@for (p of pins(); track p) { <option [value]="p">{{ p }}</option> }</select>
  <select (change)="status = $any($event.target).value; load()"><option value="">Any status</option>@for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }</select></div>
@if (!items().length) { <p class="empty">No leads yet.</p> }
<div class="list">@for (e of items(); track e.id) { <article class="item"><div class="oh"><b>{{ e.name }}</b><span class="badge">{{ e.status }}</span></div>
  <div class="small">📞 <a [href]="'tel:' + e.mobile">{{ e.mobile }}</a> · 📍 {{ e.pincode }}</div><div class="small">🎯 {{ e.goal || '—' }}</div><div class="small muted">{{ e.createdAt | date:'d MMM y, h:mm a' }}</div>
  <label>Status<select (change)="set(e, $any($event.target).value)">@for (s of statuses; track s) { <option [value]="s" [selected]="s === e.status">{{ s }}</option> }</select></label>
  <label>Note<input [value]="e.note || ''" maxlength="500" (change)="note(e, $any($event.target).value)"></label></article> }</div>`,
})
export class FranchiseLeadsComponent implements OnInit {
  private api = inject(ApiService);
  items = signal<any[]>([]); pins = signal<string[]>([]); error = signal(''); pin = ''; status = ''; statuses = ['NEW', 'CONTACTED', 'FOLLOW_UP', 'JOINED', 'CLOSED'];
  async ngOnInit() { await this.load(); }
  async load() { const p = new URLSearchParams(); if (this.pin) p.set('pincode', this.pin); if (this.status) p.set('status', this.status); try { const r = await this.api.get('/franchise/leads?' + p.toString()); this.items.set(r.items); this.pins.set(r.pincodes); } catch (e) { this.error.set(errText(e)); } }
  async set(e: any, status: string) { try { await this.api.put(`/franchise/leads/${e.id}`, { status }); e.status = status; } catch (x) { this.error.set(errText(x)); } }
  async note(e: any, note: string) { try { await this.api.put(`/franchise/leads/${e.id}`, { note }); e.note = note; } catch (x) { this.error.set(errText(x)); } }
}
