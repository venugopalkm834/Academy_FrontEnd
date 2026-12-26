import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { errText } from '../../core/utils/error.util';

@Component({
  selector: 'ac-franchise-members', imports: [CurrencyPipe, DatePipe, FormsModule],
  template: `
<h1 class="page-title">My Students 👥</h1>
@if (error()) { <div class="note err">{{ error() }}</div> } @if (msg()) { <div class="note ok">{{ msg() }}</div> }
<div class="actions"><button class="btn-yellow sm" type="button" (click)="show.set(!show())">＋ Add student</button></div>
@if (show()) { <form class="card form" (submit)="$event.preventDefault(); add()"><h3>Register a student</h3>
  <label>Full name *<input [(ngModel)]="nf.name" name="n"></label><label>Mobile *<input [(ngModel)]="nf.mobile" name="m" inputmode="numeric" maxlength="10"></label>
  <label>Pin code<input [(ngModel)]="nf.pincode" name="p" inputmode="numeric" maxlength="6"></label><label>Password for the student *<input [(ngModel)]="nf.password" name="pw"></label>
  <button class="btn-blue" type="submit" [disabled]="busy()">Register</button></form> }
<input class="search" type="search" placeholder="Search name or mobile…" [value]="q()" (input)="q.set($any($event.target).value)">
@if (items() && !shown().length) { <p class="empty">No students yet. Share your join code from the dashboard.</p> }
<div class="list">
  @for (m of shown(); track m.id) {
    <article class="item"><div class="oh"><h3>{{ m.name }}</h3>@if (m.stage) { <span class="badge">{{ m.stage }}</span> }</div>
      <div class="small muted">📞 {{ m.phone }}@if (m.city) { · {{ m.city }} } · joined {{ m.joinedAt | date:'d MMM y' }}</div>
      <div class="small">🎯 {{ m.goal || '—' }} @if (m.mentor) { · 🧑‍🏫 {{ m.mentor }} }</div>
      <div class="small">Top-ups <b>{{ m.topups | currency:'INR':'symbol':'1.0-0' }}</b> ({{ m.topupCount }})@if (m.referredBy) { · invited by {{ m.referredBy }} }</div></article>
  }
</div>`,
})
export class FranchiseMembersComponent implements OnInit {
  private api = inject(ApiService);
  items = signal<any[] | null>(null); error = signal(''); msg = signal(''); busy = signal(false); show = signal(false); q = signal(''); nf = { name: '', mobile: '', pincode: '', password: '' };
  shown = () => (this.items() || []).filter((m) => !this.q() || (m.name + ' ' + m.phone).toLowerCase().includes(this.q().toLowerCase()));
  async ngOnInit() { await this.load(); }
  async load() { try { this.items.set((await this.api.get('/franchise/members')).items); } catch (e) { this.error.set(errText(e)); } }
  async add() { this.error.set(''); this.msg.set(''); this.busy.set(true); try { this.msg.set((await this.api.post('/franchise/students', this.nf)).message); this.nf = { name: '', mobile: '', pincode: '', password: '' }; this.show.set(false); await this.load(); } catch (e) { this.error.set(errText(e)); } finally { this.busy.set(false); } }
}
