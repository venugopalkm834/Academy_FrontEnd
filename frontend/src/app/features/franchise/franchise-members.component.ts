import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { errText } from '../../core/utils/error.util';

@Component({
  selector: 'ac-franchise-members', imports: [CurrencyPipe, DatePipe],
  template: `
<h1 class="page-title">My Members 👥</h1>
@if (error()) { <div class="note err">{{ error() }}</div> }
<input class="search" type="search" placeholder="Search name or mobile…" [value]="q()" (input)="q.set($any($event.target).value)">
@if (items() && !shown().length) { <p class="empty">No members yet. Share your join code from the dashboard.</p> }
<div class="list">
  @for (m of shown(); track m.id) {
    <article class="item"><div class="oh"><h3>{{ m.name }}</h3>@if (m.prime) { <span class="badge ok">👑 PRIME</span> }</div>
      <div class="small muted">📞 {{ m.phone }}@if (m.city) { · {{ m.city }} } · joined {{ m.joinedAt | date:'d MMM y' }}</div>
      <div class="small">Top-ups <b>{{ m.topups | currency:'INR':'symbol':'1.0-0' }}</b> ({{ m.topupCount }})@if (m.referredBy) { · invited by {{ m.referredBy }} }</div></article>
  }
</div>`,
})
export class FranchiseMembersComponent implements OnInit {
  private api = inject(ApiService);
  items = signal<any[] | null>(null); error = signal(''); q = signal('');
  shown = () => (this.items() || []).filter((m) => !this.q() || (m.name + ' ' + m.phone).toLowerCase().includes(this.q().toLowerCase()));
  async ngOnInit() { try { this.items.set((await this.api.get('/franchise/members')).items); } catch (e) { this.error.set(errText(e)); } }
}
