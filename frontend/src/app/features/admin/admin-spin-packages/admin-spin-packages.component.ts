import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-spin-packages', imports: [DatePipe],
  template: `
<h1 class="page-title">Spin Packages 🎁</h1>
<p class="muted small">Members who won a package (Goa trip, Wonderla trip…) on Spin &amp; Win. Arrange it with the member, then mark it as arranged. Add prizes in Spin &amp; Win with the <b>Package</b> tick.</p>
<div class="chips"><button type="button" class="chip" [class.on]="status() === 'PENDING'" (click)="status.set('PENDING'); load()">Pending approval{{ pending() ? ' (' + pending() + ')' : '' }}</button><button type="button" class="chip" [class.on]="status() === 'DELIVERED'" (click)="status.set('DELIVERED'); load()">Arranged</button></div>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
@if (loaded() && !items().length) { <p class="empty">{{ status() === 'PENDING' ? 'No packages waiting.' : 'Nothing arranged yet.' }}</p> }
<div class="list">
  @for (g of items(); track g._id) {
    <article class="item row"><div>🎁 <b>{{ g.label }}</b><div class="small muted">{{ g.user?.name }} {{ g.user?.phone }} · won {{ g.createdAt | date:'d MMM y, h:mm a' }}@if (g.deliveredAt) { · arranged {{ g.deliveredAt | date:'d MMM y' }} }</div>@if (g.adminNote) { <div class="small">Note: {{ g.adminNote }}</div> }</div>
      @if (g.giftStatus === 'PENDING') { <button class="btn-sm" type="button" [disabled]="busy()" (click)="deliver(g)">Mark arranged</button> }</article>
  }
</div>`,
  styles: ['.row{display:flex;justify-content:space-between;gap:10px;align-items:center}.chip.on{background:var(--navy);color:#fff}'],
})
export class AdminSpinPackagesComponent implements OnInit {
  private api = inject(ApiService);
  items = signal<any[]>([]); status = signal('PENDING'); pending = signal(0); msg = signal(''); err = signal(''); busy = signal(false); loaded = signal(false);
  ngOnInit() { this.load(); }
  async load() { try { const r = await this.api.get('/admin/spin-packages', { status: this.status() }); this.items.set(r.items); this.pending.set(r.pending); } catch (e) { this.err.set(errText(e)); } this.loaded.set(true); }
  async deliver(g: any) {
    const note = prompt('Note for the member (optional, e.g. travel dates):'); if (note === null) return;
    this.busy.set(true); this.err.set(''); this.msg.set('');
    try { await this.api.put(`/admin/spin/${g._id}/deliver`, { note: note || undefined }); this.msg.set('Marked as arranged. The member was notified.'); } catch (e) { this.err.set(errText(e)); }
    this.busy.set(false); await this.load();
  }
}
