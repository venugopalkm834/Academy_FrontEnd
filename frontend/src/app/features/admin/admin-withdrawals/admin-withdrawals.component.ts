import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-withdrawals', imports: [CurrencyPipe, DatePipe],
  template: `
<h1 class="page-title">Withdrawals</h1>
<p class="muted small">Members ask to withdraw referral income. Pay the amount to their bank account or UPI, then mark it as paid with the UTR number. If you reject, the money returns to their wallet.</p>
<div class="card minbox"><label>Minimum withdrawal amount (₹)<input type="number" min="1" [value]="min()" (input)="min.set(+$any($event.target).value)"></label><button class="btn-blue sm" type="button" [disabled]="min() < 1" (click)="saveMin()">Save</button><span class="small muted">Members cannot request less than this.</span></div>
@if (pending().count) { <div class="note warn">{{ pending().count }} request(s) waiting · {{ pending().total | currency:'INR':'symbol':'1.0-0' }} to pay</div> }
<div class="search"><input type="search" placeholder="Name, mobile, account number or UTR" [value]="q()" (input)="q.set($any($event.target).value)" (keyup.enter)="load()">
  <select (change)="status.set($any($event.target).value); load()"><option value="PENDING">Waiting</option><option value="PAID">Paid</option><option value="REJECTED">Rejected</option><option value="">All</option></select>
  <button class="btn-blue sm" type="button" (click)="load()">Search</button></div>
@if (error()) { <div class="note err">{{ error() }}</div> } @if (msg()) { <div class="note ok">{{ msg() }}</div> }
@if (!items().length) { <p class="empty">No withdrawals.</p> }
<div class="list">
  @for (w of items(); track w._id) {
    <article class="item"><div class="oh"><h3>{{ w.amount | currency:'INR':'symbol':'1.0-0' }} · {{ w.user?.name }}</h3><span class="badge" [class.ok]="w.status === 'PAID'" [class.bad]="w.status === 'REJECTED'">{{ w.status }}</span></div>
      <p class="small">📞 {{ w.user?.phone }} · requested {{ w.createdAt | date:'d MMM y, h:mm a' }}</p>
      <div class="bank small"><b>{{ w.bank?.accountName }}</b> · {{ w.bank?.bankName }}<br>A/C <b>{{ w.bank?.accountNumber }}</b> · IFSC <b>{{ w.bank?.ifsc }}</b>@if (w.bank?.upiId) { <br>UPI <b>{{ w.bank.upiId }}</b> }</div>
      @if (w.utr || w.adminNote) { <p class="small muted">{{ w.utr ? 'UTR ' + w.utr : '' }} {{ w.adminNote }}</p> }
      @if (w.status === 'PENDING') { <div class="actions"><button class="btn-sm green" type="button" (click)="pay(w)">Mark as paid</button><button class="btn-sm red" type="button" (click)="reject(w)">Reject</button></div> }</article>
  }
</div>`,
  styles: ['.minbox{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin:10px 0}.bank{background:#f3f7fd;border-radius:10px;padding:8px 10px;margin:6px 0}'],
})
export class AdminWithdrawalsComponent implements OnInit {
  private api = inject(ApiService);
  min = signal(100); items = signal<any[]>([]); pending = signal<any>({ count: 0, total: 0 }); q = signal(''); status = signal('PENDING'); error = signal(''); msg = signal('');
  ngOnInit() { this.load(); }
  async load() { try { const r = await this.api.get('/admin/withdrawals', { q: this.q(), status: this.status() }); this.items.set(r.items); this.pending.set(r.pending); this.min.set(r.min ?? 100); this.error.set(''); } catch (e) { this.error.set(errText(e)); } }
  async saveMin() { this.error.set(''); this.msg.set(''); try { await this.api.put('/admin/withdraw-min', { min: this.min() }); this.msg.set('Minimum withdrawal saved.'); } catch (e) { this.error.set(errText(e)); } }
  async pay(w: any) {
    const utr = prompt(`After paying ₹${w.amount} to ${w.bank?.accountName}, enter the UTR / reference number:`); if (!utr) return;
    await this.review(w, { action: 'pay', utr: utr.trim() });
  }
  async reject(w: any) {
    const note = prompt('Reason for rejecting (shown to the member). The money returns to their wallet:'); if (!note) return;
    await this.review(w, { action: 'reject', note: note.trim() });
  }
  private async review(w: any, body: any) { this.error.set(''); try { this.msg.set((await this.api.put(`/admin/withdrawals/${w._id}/review`, body)).message); await this.load(); } catch (e) { this.error.set(errText(e)); } }
}
