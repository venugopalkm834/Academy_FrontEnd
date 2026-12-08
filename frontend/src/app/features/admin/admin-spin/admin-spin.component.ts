import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-spin', imports: [CurrencyPipe, DatePipe],
  template: `
<h1 class="page-title">Spin &amp; Win</h1>
<p class="muted small">The member pays the entry fee from the wallet for each spin, and the prize is added to the wallet. Set the fee, and the prizes. There is no daily limit: a member can spin as long as the wallet balance covers the fee and how likely each one is. Chance is a weight: a prize with 30 comes up three times as often as one with 10.</p>
@if (stats()) { <div class="note">Today: {{ stats().spins }} spin(s), {{ stats().paid | currency:'INR':'symbol':'1.0-0' }} paid out. Average payout per spin with these prizes: <b>{{ average() | currency:'INR':'symbol':'1.0-2' }}</b></div> }
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
<div class="card form">
  <label class="chk"><input type="checkbox" [checked]="enabled()" (change)="enabled.set($any($event.target).checked)"> Spin &amp; Win is on</label>
  <div class="grid"><label>Entry fee per spin (₹)<input type="number" min="0" [value]="cost()" (input)="cost.set(+$any($event.target).value)"></label></div>
  @if (total() > 0 && average() > cost()) { <div class="note warn">With these prizes the average payout ({{ average() | currency:'INR':'symbol':'1.0-2' }}) is higher than the entry fee ({{ cost() | currency:'INR':'symbol':'1.0-0' }}), so the club loses money on every spin on average. Lower the prizes or their chances.</div> }
  <h3>Prizes</h3>
  @for (p of prizes(); track $index) {
    <div class="prow"><input [value]="p.label" (input)="set($index, 'label', $any($event.target).value)" placeholder="Label"><input type="number" min="0" [value]="p.amount" [disabled]="p.gift" (input)="set($index, 'amount', +$any($event.target).value)" title="Amount (₹)"><input type="number" min="0" [value]="p.weight" (input)="set($index, 'weight', +$any($event.target).value)" title="Chance weight"><label class="small gift" title="A package such as a trip. No wallet money; you arrange it."><input type="checkbox" [checked]="p.gift" (change)="setGift($index, $any($event.target).checked)"> Package</label><span class="small muted">{{ chance(p) }}%</span><button class="btn-sm red" type="button" (click)="remove($index)">✕</button></div>
  }
  <p class="small muted">Columns: label · amount ₹ (0 = no prize) · chance weight · Package · chance %. Tick <b>Package</b> for a non-cash prize such as “Goa trip” or “Wonderla trip package”: the winner sees it in Spin &amp; Win, you get a notification and arrange it, then mark it delivered below.</p>
  <div class="actions"><button class="btn-sm ghost" type="button" (click)="add()" [disabled]="prizes().length >= 12">＋ Add prize</button><button class="btn-sm ghost" type="button" (click)="prizes.set(defaults())">Reset to default</button><button class="btn-blue" type="button" [disabled]="busy()" (click)="save()">Save</button></div>
</div>
<h2 class="sub">Packages to arrange ({{ gifts().length }})</h2>
@if (!gifts().length) { <p class="empty">No packages won yet.</p> }
<div class="list">@for (g of gifts(); track g._id) { <article class="item row"><div>🎁 <b>{{ g.label }}</b><div class="small muted">{{ g.user?.name }} {{ g.user?.phone }} · {{ g.createdAt | date:'d MMM, h:mm a' }}</div></div><button class="btn-sm" type="button" [disabled]="busy()" (click)="deliver(g)">Mark delivered</button></article> }</div>
<h2 class="sub">Recent spins</h2>
@if (!items().length) { <p class="empty">No spins yet.</p> }
<div class="list">@for (x of items(); track x._id) { <article class="item row"><div><b>{{ x.user?.name }}</b> <span class="small muted">{{ x.user?.phone }} · {{ x.createdAt | date:'d MMM, h:mm a' }}</span></div><b>{{ x.gift ? '🎁 ' + x.label + (x.giftStatus === 'DELIVERED' ? ' ✓' : ' (pending)') : x.amount > 0 ? (x.amount | currency:'INR':'symbol':'1.0-0') : x.label }}</b></article> }</div>`,
  styles: ['.gift{white-space:nowrap}.prow{display:grid;grid-template-columns:2fr 1fr 1fr auto auto auto;gap:6px;align-items:center;margin:6px 0}.prow input{min-width:0}.row{display:flex;justify-content:space-between;gap:8px}'],
})
export class AdminSpinComponent implements OnInit {
  private api = inject(ApiService);
  enabled = signal(true); cost = signal(100); prizes = signal<any[]>([]); defaults = signal<any[]>([]); items = signal<any[]>([]); gifts = signal<any[]>([]); stats = signal<any>(null); msg = signal(''); err = signal(''); busy = signal(false);
  total = () => this.prizes().reduce((a, p) => a + (+p.weight || 0), 0);
  chance = (p: any) => (this.total() > 0 ? Math.round(((+p.weight || 0) / this.total()) * 1000) / 10 : 0);
  average = () => (this.total() > 0 ? this.prizes().reduce((a, p) => a + (p.gift ? 0 : +p.amount || 0) * (+p.weight || 0), 0) / this.total() : 0);
  ngOnInit() { this.load(); }
  async load() { try { const r = await this.api.get('/admin/spin'); this.enabled.set(r.enabled); this.cost.set(r.cost ?? 100); this.prizes.set(r.prizes.map((p: any) => ({ ...p }))); this.defaults.set(r.defaults); this.items.set(r.items); this.gifts.set(r.gifts || []); this.stats.set(r.today); } catch (e) { this.err.set(errText(e)); } }
  set(i: number, k: string, v: any) { this.prizes.update((a) => a.map((p, j) => (j === i ? { ...p, [k]: v } : p))); }
  setGift(i: number, v: boolean) { this.prizes.update((a) => a.map((p, j) => (j === i ? { ...p, gift: v, amount: v ? 0 : p.amount } : p))); }
  async deliver(g: any) { const note = prompt('Note for the member (optional, e.g. booking details):') ?? null; if (note === null) return; this.busy.set(true); this.err.set(''); try { await this.api.put(`/admin/spin/${g._id}/deliver`, { note: note || undefined }); await this.load(); } catch (e) { this.err.set(errText(e)); } this.busy.set(false); }
  add() { this.prizes.update((a) => [...a, { label: '₹50', amount: 50, weight: 1 }]); }
  remove(i: number) { this.prizes.update((a) => a.filter((_, j) => j !== i)); }
  async save() {
    this.busy.set(true); this.err.set(''); this.msg.set('');
    try { await this.api.put('/admin/spin', { enabled: this.enabled(), cost: this.cost(), prizes: this.prizes() }); this.msg.set('Saved.'); await this.load(); } catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
}
