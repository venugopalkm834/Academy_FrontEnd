import { Component, OnInit, inject, signal } from '@angular/core';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-students',
  template: `
<h1 class="page-title">Students</h1>
<div class="actions"><input class="search" placeholder="Search name, mobile, city" (input)="q = $any($event.target).value" (keyup.enter)="load()">
  <select (change)="flt = $any($event.target).value; load()"><option value="">All</option><option value="none">No mentor</option>@for (m of mentors(); track m.id) { <option [value]="m.id">{{ m.name }}</option> }</select>
  <button class="btn-sm yellow" type="button" (click)="load()">Search</button></div>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
<div class="list">@for (s of items(); track s.id) { <div class="item"><div class="oh"><b>{{ s.name }}</b>@if (s.monthly) { <span class="pill2 ok">Monthly</span> }</div>
  <small class="muted">📞 {{ s.phone }} · {{ s.city }} @if (s.franchise) { · 🤝 {{ s.franchise }} }</small><div class="small">🎯 {{ s.goal || '—' }} · {{ s.stage }}</div>
  <label>Mentor<select (change)="assign(s, $any($event.target).value)"><option value="" [selected]="!s.mentor">— not assigned —</option>@for (m of mentors(); track m.id) { <option [value]="m.id" [selected]="s.mentor?.id === m.id">{{ m.name }}</option> }</select></label></div> }
  @if (!items().length) { <p class="empty">No students found.</p> }</div>`,
})
export class AdminStudentsComponent implements OnInit {
  private api = inject(ApiService);
  items = signal<any[]>([]); mentors = signal<any[]>([]); msg = signal(''); err = signal(''); q = ''; flt = '';
  async ngOnInit() { this.mentors.set((await this.api.get('/admin/mentors')).items.filter((m: any) => m.status === 'ACTIVE')); await this.load(); }
  async load() { const p = new URLSearchParams(); if (this.q) p.set('q', this.q); if (this.flt) p.set('mentor', this.flt); this.items.set((await this.api.get('/admin/students?' + p.toString())).items); }
  async assign(s: any, id: string) { this.err.set(''); this.msg.set(''); try { await this.api.put(`/admin/students/${s.id}/mentor`, { mentorId: id || null }); this.msg.set(`${s.name}: mentor updated.`); await this.load(); } catch (e) { this.err.set(errText(e)); } }
}
