import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-spin', imports: [RouterLink, CurrencyPipe, DatePipe],
  template: `
<h1 class="page-title">Spin &amp; Win</h1>
<p class="muted small">The member pays the entry fee from the wallet for each spin, and the prize is added to the wallet. Set the fee, and the prizes. Set a daily limit per member (0 = no limit); otherwise a member can spin as long as the wallet balance covers the fee and how likely each one is. Chance is a weight: a prize with 30 comes up three times as often as one with 10.</p>
@if (stats()) { <div class="note">Today: {{ stats().spins }} spin(s), {{ stats().paid | currency:'INR':'symbol':'1.0-0' }} paid out. Average payout per spin with these prizes: <b>{{ average() | currency:'INR':'symbol':'1.0-2' }}</b></div> }
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
<div class="card form">
  <label class="chk"><input type="checkbox" [checked]="enabled()" (change)="enabled.set($any($event.target).checked)"> Spin &amp; Win is on</label>
  <div class="grid"><label>Entry fee per spin (₹)<input type="number" min="0" [value]="cost()" (input)="cost.set(+$any($event.target).value)"></label><label>Spins per member per day (0 = no limit)<input type="number" min="0" step="1" [value]="perDay()" (input)="perDay.set(+$any($event.target).value)"></label></div>
  @if (total() > 0 && average() > cost()) { <div class="note warn">With these prizes the average payout ({{ average() | currency:'INR':'symbol':'1.0-2' }}) is higher than the entry fee ({{ cost() | currency:'INR':'symbol':'1.0-0' }}), so the club loses money on every spin on average. Lower the prizes or their chances.</div> }
  <h3>Prizes</h3>
  @for (p of prizes(); track $index) {
    <div class="prow">
      <input [value]="p.label" (input)="set($index, 'label', $any($event.target).value)" [placeholder]="p.gift ? 'Goa trip / Wonderla trip package' : 'Label'">
      <select [value]="p.gift ? 'GIFT' : 'CASH'" (change)="setGift($index, $any($event.target).value === 'GIFT')" title="Prize type"><option value="CASH">Wallet money</option><option value="GIFT">Package (trip, gift)</option></select>
      @if (p.gift) { <span class="small muted">no cash</span> } @else { <input type="number" min="0" [value]="p.amount" (input)="set($index, 'amount', +$any($event.target).value)" title="Amount (₹)"> }
      <input type="number" min="0" [value]="p.weight" (input)="set($index, 'weight', +$any($event.target).value)" title="Chance weight">
      <span class="small muted">{{ chance(p) }}%</span><button class="btn-sm red" type="button" (click)="remove($index)">✕</button>
    </div>
  }
  <p class="small muted">Each row: label · type · amount ₹ (money prizes only) · chance weight · chance %. Use <b>＋ Add package</b> for prizes like “Goa trip” or “Wonderla trip package”: the winner pays the entry fee, sees the package under My packages, and you arrange it from <b>Spin Packages</b>.</p>
  <div class="actions"><button class="btn-sm ghost" type="button" (click)="add()" [disabled]="prizes().length >= 12">＋ Add money prize</button><button class="btn-sm ghost" type="button" (click)="addGift()" [disabled]="prizes().length >= 12">＋ Add package</button><button class="btn-sm ghost" type="button" (click)="prizes.set(defaults())">Reset to default</button><button class="btn-blue" type="button" [disabled]="busy()" (click)="save()">Save</button></div>
</div>
<p class="note">🎁 Packages won by members are in <a routerLink="../spin-packages"><b>Spin Packages →</b></a></p>
<h2 class="sub">Recent spins</h2>
@if (!items().length) { <p class="empty">No spins yet.</p> }
<div class="list">@for (x of items(); track x._id) { <article class="item row"><div><b>{{ x.user?.name }}</b> <span class="small muted">{{ x.user?.phone }} · {{ x.createdAt | date:'d MMM, h:mm a' }}</span></div><b>{{ x.gift ? '🎁 ' + x.label + (x.giftStatus === 'DELIVERED' ? ' ✓' : ' (pending)') : x.amount > 0 ? (x.amount | currency:'INR':'symbol':'1.0-0') : x.label }}</b></article> }</div>`,
  styles: ['.gift{white-space:nowrap}.prow{display:grid;grid-template-columns:2fr 1.4fr 1fr 1fr auto auto;gap:6px;align-items:center;margin:6px 0}.prow input{min-width:0}.row{display:flex;justify-content:space-between;gap:8px}'],
})
export class AdminSpinComponent implements OnInit {
  private api = inject(ApiService);
  enabled = signal(true); cost = signal(100); perDay = signal(0); prizes = signal<any[]>([]); defaults = signal<any[]>([]); items = signal<any[]>([]); gifts = signal<any[]>([]); stats = signal<any>(null); msg = signal(''); err = signal(''); busy = signal(false);
  total = () => this.prizes().reduce((a, p) => a + (+p.weight || 0), 0);
  chance = (p: any) => (this.total() > 0 ? Math.round(((+p.weight || 0) / this.total()) * 1000) / 10 : 0);
  average = () => (this.total() > 0 ? this.prizes().reduce((a, p) => a + (p.gift ? 0 : +p.amount || 0) * (+p.weight || 0), 0) / this.total() : 0);
  ngOnInit() { this.load(); }
  async load() { try { const r = await this.api.get('/admin/spin'); this.enabled.set(r.enabled); this.cost.set(r.cost ?? 100); this.perDay.set(r.perDay ?? 0); this.prizes.set(r.prizes.map((p: any) => ({ ...p }))); this.defaults.set(r.defaults); this.items.set(r.items); this.gifts.set(r.gifts || []); this.stats.set(r.today); } catch (e) { this.err.set(errText(e)); } }
  set(i: number, k: string, v: any) { this.prizes.update((a) => a.map((p, j) => (j === i ? { ...p, [k]: v } : p))); }
  setGift(i: number, v: boolean) { this.prizes.update((a) => a.map((p, j) => (j === i ? { ...p, gift: v, amount: v ? 0 : p.amount } : p))); }
  async deliver(g: any) { const note = prompt('Note for the member (optional, e.g. booking details):') ?? null; if (note === null) return; this.busy.set(true); this.err.set(''); try { await this.api.put(`/admin/spin/${g._id}/deliver`, { note: note || undefined }); await this.load(); } catch (e) { this.err.set(errText(e)); } this.busy.set(false); }
  add() { this.prizes.update((a) => [...a, { label: '₹50', amount: 50, weight: 1, gift: false }]); }
  addGift() { this.prizes.update((a) => [...a, { label: 'Goa trip', amount: 0, weight: 1, gift: true }]); }
  remove(i: number) { this.prizes.update((a) => a.filter((_, j) => j !== i)); }
  async save() {
    this.busy.set(true); this.err.set(''); this.msg.set('');
    try { await this.api.put('/admin/spin', { enabled: this.enabled(), cost: this.cost(), perDay: Math.max(0, Math.floor(this.perDay() || 0)), prizes: this.prizes() }); this.msg.set('Saved. Members see the new prizes on their next visit to Spin & Win.'); await this.load(); } catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
}
