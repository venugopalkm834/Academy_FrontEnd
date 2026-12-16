import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { errText } from '../../core/utils/error.util';

const TYPE: Record<string, string> = { FRANCHISE_COMMISSION: 'Commission', WITHDRAWAL: 'Withdrawal requested', WITHDRAWAL_REFUND: 'Withdrawal returned', ADMIN: 'Admin adjustment' };

@Component({
  selector: 'ac-franchise-earnings', imports: [CurrencyPipe, DatePipe],
  template: `
<h1 class="page-title">Earnings &amp; Wallet History 💰</h1>
@if (error()) { <div class="note err">{{ error() }}</div> }
@if (items() && !items()!.length) { <p class="empty">Nothing yet. Commission appears when your members top up.</p> }
<div class="list">
  @for (t of items() || []; track t._id) {
    <article class="item row"><div><b>{{ label(t.type) }}</b><div class="small muted">{{ t.note }}</div><div class="small muted">{{ t.createdAt | date:'d MMM y, h:mm a' }}</div></div>
      <div class="amt"><b [class.cr]="t.direction === 'CREDIT'">{{ t.direction === 'CREDIT' ? '+' : '−' }}{{ t.amount | currency:'INR':'symbol':'1.0-2' }}</b><small class="muted">Balance {{ t.balanceAfter | currency:'INR':'symbol':'1.0-2' }}</small></div></article>
  }
</div>`,
  styles: [`.row{flex-direction:row!important;justify-content:space-between;align-items:center;gap:10px}.amt{text-align:right;display:flex;flex-direction:column}.cr{color:var(--green)}`],
})
export class FranchiseEarningsComponent implements OnInit {
  private api = inject(ApiService);
  items = signal<any[] | null>(null); error = signal(''); label = (t: string) => TYPE[t] || t;
  async ngOnInit() { try { this.items.set((await this.api.get('/franchise/earnings')).items); } catch (e) { this.error.set(errText(e)); } }
}
