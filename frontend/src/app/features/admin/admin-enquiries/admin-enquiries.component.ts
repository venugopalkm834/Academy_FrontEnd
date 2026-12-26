import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-enquiries', imports: [DatePipe],
  template: `
<h1 class="page-title">Enquiries</h1>
<div class="actions"><select (change)="type = $any($event.target).value; load()"><option value="">All types</option><option value="STUDENT">Student</option><option value="MENTOR">Mentor</option><option value="FRANCHISE">Franchise</option></select>
  <select (change)="status = $any($event.target).value; load()"><option value="">Any status</option>@for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }</select>
  <input class="search" placeholder="Search" (input)="q = $any($event.target).value" (keyup.enter)="load()"><button class="btn-sm yellow" type="button" (click)="load()">Search</button></div>
@if (err()) { <div class="note err">{{ err() }}</div> }
<div class="list">@for (e of items(); track e.id) { <div class="item"><div class="oh"><b>{{ e.name }}</b><span class="pill2">{{ e.type }}</span></div>
  <div class="small">📞 <a [href]="'tel:' + e.mobile">{{ e.mobile }}</a> @if (e.pincode) { · 📍 {{ e.pincode }} }</div>
  <div class="small">🎓 {{ e.qualification || '—' }} · 🎯 {{ e.goal || '—' }}</div><small class="muted">{{ e.createdAt | date:'d MMM y, h:mm a' }} @if (e.franchise) { · 🤝 {{ e.franchise.name }} }</small>
  <label>Status<select (change)="set(e, $any($event.target).value)">@for (s of statuses; track s) { <option [value]="s" [selected]="s === e.status">{{ s }}</option> }</select></label>
  <label>Note<input [value]="e.note || ''" maxlength="500" (change)="note(e, $any($event.target).value)"></label></div> }
  @if (!items().length) { <p class="empty">No enquiries.</p> }</div>`,
})
export class AdminEnquiriesComponent implements OnInit {
  private api = inject(ApiService);
  items = signal<any[]>([]); err = signal(''); type = ''; status = ''; q = ''; statuses = ['NEW', 'CONTACTED', 'FOLLOW_UP', 'JOINED', 'CLOSED'];
  async ngOnInit() { await this.load(); }
  async load() { const p = new URLSearchParams(); if (this.type) p.set('type', this.type); if (this.status) p.set('status', this.status); if (this.q) p.set('q', this.q); try { this.items.set((await this.api.get('/admin/enquiries?' + p.toString())).items); } catch (e) { this.err.set(errText(e)); } }
  async set(e: any, status: string) { try { await this.api.put(`/admin/enquiries/${e.id}`, { status }); e.status = status; } catch (x) { this.err.set(errText(x)); } }
  async note(e: any, note: string) { try { await this.api.put(`/admin/enquiries/${e.id}`, { note }); e.note = note; } catch (x) { this.err.set(errText(x)); } }
}
