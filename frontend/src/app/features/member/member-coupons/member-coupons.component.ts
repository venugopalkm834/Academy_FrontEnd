import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, TitleCasePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';
import { ConfirmSheetComponent } from '../../../shared/components/confirm-sheet/confirm-sheet.component';

@Component({
  selector: 'ac-member-coupons', imports: [CurrencyPipe, DatePipe, TitleCasePipe, RouterLink, ConfirmSheetComponent],
  template: `
<h1 class="page-title">Coupons 🎟</h1>
<div class="tabs"><button type="button" [class.on]="tab() === 'redeem'" (click)="tab.set('redeem')">Redeem</button><button type="button" [class.on]="tab() === 'mine'" (click)="tab.set('mine')">Sell &amp; My Coupons ({{ active() }})</button></div>
@if (error()) { <div class="note err">{{ error() }}</div> } @if (msg()) { <div class="note ok">{{ msg() }}</div> }
@if (tab() === 'redeem') {
  <div class="chips">@for (c of cats(); track c) { <button type="button" class="chip" [class.on]="catSel() === c" (click)="catSel.set(c)">{{ c || 'All' }}</button> }</div>
  @if (cat() && !shown().length) { <p class="empty">No coupons available right now.</p> }
  <div class="cgrid">
    @for (c of shown(); track c.id) {
      <article class="cc">
        <h3>{{ c.code }}</h3><span class="cat">{{ (c.category || 'OTHER').replace('_', ' ') | titlecase }}</span>
        <p class="t">{{ c.title }}</p>
        <p class="small muted">@if (c.validTill) { Valid till {{ c.validTill | date:'d MMM' }} }@if (c.minSpend) { • Min spend {{ c.minSpend | currency:'INR':'symbol':'1.0-0' }} }@if (c.primeOnly) { • TAC PRIME only }</p>
        @if (c.sellPrice) { <p class="small g">Sell back for {{ c.sellPrice | currency:'INR':'symbol':'1.0-0' }}</p> }
        <button class="btn-blue" type="button" [disabled]="c.locked || c.soldOut || c.claimedByMe >= c.limit || busy()" (click)="ask.set(c)">{{ c.locked ? 'PRIME only' : c.soldOut ? 'Sold out' : c.claimedByMe >= c.limit ? 'Redeemed' : c.claimCost ? 'Redeem for ' + (c.claimCost | currency:'INR':'symbol':'1.0-0') : 'Redeem now' }}</button>
      </article>
    }
  </div>
} @else {
  @if (mine() && !mine()!.length) { <p class="empty">You have no coupons yet. Redeem one from the first tab.</p> }
  <div class="cgrid">
    @for (m of mine() || []; track m._id) {
      <article class="cc" [class.sell]="m.status === 'ACTIVE' && m.sellPrice > 0">
        <h3>{{ m.code }}</h3><span class="cat">{{ label(m.status) }}</span>
        <p class="t">{{ m.title }}</p>
        <p class="small muted">@if (m.validTill) { Valid till {{ m.validTill | date:'d MMM' }} }@if (m.minSpend) { • Min spend {{ m.minSpend | currency:'INR':'symbol':'1.0-0' }} }</p>
        @if (m.status === 'ACTIVE') {
          <a class="btn-blue" routerLink="../entertainment">Use on booking</a>
          @if (m.sellPrice > 0) { <button class="btn-sell" type="button" (click)="sell.set(m)">Sell for {{ m.sellPrice | currency:'INR':'symbol':'1.0-0' }}</button> }
        }
        @if (m.status === 'SELL_PENDING') { <p class="small muted">Listed • waiting for admin approval</p><button class="btn-grey" type="button" (click)="unlist(m)">Manage: cancel sale</button> }
        @if (m.adminNote) { <p class="small err">{{ m.adminNote }}</p> }
      </article>
    }
  </div>
  <p class="small muted">Sell your unused coupons and earn cash instantly to your wallet once the admin approves.</p>
}
@if (ask(); as c) { <ac-confirm-sheet emoji="🎟" title="Redeem coupon" [message]="c.claimCost ? 'Pay ' + (c.claimCost | currency:'INR':'symbol':'1.0-0') + ' from your wallet to get ' + c.code + '?' : 'Add ' + c.code + ' to your coupons?'" okText="Redeem" (ok)="claim(c)" (cancel)="ask.set(null)" /> }
@if (sell(); as m) { <ac-confirm-sheet emoji="💰" title="Sell coupon" [message]="'Sell ' + m.code + ' for ' + (m.sellPrice | currency:'INR':'symbol':'1.0-0') + '? ' + (m.sellApproval ? 'The money reaches your wallet after the admin approves.' : 'The money is added to your wallet right away.')" [okText]="m.sellApproval ? 'Request sale' : 'Sell now'" (ok)="doSell(m)" (cancel)="sell.set(null)" /> }`,
  styles: [`.tabs{display:flex;gap:6px;background:#e3edfb;border-radius:14px;padding:4px;margin:8px 0}.tabs button{flex:1;border:0;background:none;border-radius:10px;padding:9px;font-weight:700;color:#5b6b85;cursor:pointer}.tabs button.on{background:#fff;color:#0a6fd8;box-shadow:0 1px 4px #0001}
  .chips{display:flex;gap:8px;overflow-x:auto;padding:6px 0}.chip{white-space:nowrap;border:1px solid #cfdcf0;background:#fff;border-radius:99px;padding:5px 12px;font-weight:600;cursor:pointer}.chip.on{background:var(--navy);color:#fff}
  .cgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px;margin:8px 0}
  .cc{background:#fff;border:2px dashed #5aa2f0;border-radius:16px;padding:12px;text-align:center;display:flex;flex-direction:column;gap:4px}.cc h3{margin:0;font-size:20px;color:#0a6fd8}.cc.sell h3{color:#e8760a}.cc .t{margin:0;font-weight:600;font-size:13px}.cc p{margin:0}
  .cat{align-self:center;background:#e8f1fd;color:#0a6fd8;border-radius:99px;padding:1px 9px;font-size:11px;font-weight:700}.g{color:var(--green);font-weight:700}
  .cc .btn-blue,.btn-sell,.btn-grey{margin-top:6px;border:0;border-radius:10px;padding:9px;font-weight:700;color:#fff;text-decoration:none;font-size:13px;cursor:pointer;background:#0a8cf0}.btn-sell{background:#e8760a}.btn-grey{background:#8a97ab}.cc .btn-blue:disabled{opacity:.5}`],
})
export class MemberCouponsComponent implements OnInit {
  private api = inject(ApiService);
  tab = signal<'redeem' | 'mine'>('redeem'); cat = signal<any>(null); mine = signal<any[] | null>(null); error = signal(''); msg = signal(''); busy = signal(false);
  ask = signal<any>(null); sell = signal<any>(null);
  catSel = signal('');
  cats = () => ['', ...Array.from(new Set((this.cat()?.items || []).map((c: any) => String(c.category || 'OTHER').replace('_', ' ').toLowerCase())))] as string[];
  shown = () => (this.cat()?.items || []).filter((c: any) => !this.catSel() || String(c.category || 'OTHER').replace('_', ' ').toLowerCase() === this.catSel());
  active = () => (this.mine() || []).filter((m) => m.status === 'ACTIVE').length;
  label = (s: string) => ({ ACTIVE: 'Available', USED: 'Used', SELL_PENDING: 'Sale pending approval', SOLD: 'Sold' } as any)[s] || s;
  ngOnInit() { this.load(); }
  async load() { try { const [c, m]: any[] = await Promise.all([this.api.get('/member/coupons'), this.api.get('/member/coupons/mine')]); this.cat.set(c); this.mine.set(m.items); } catch (e) { this.error.set(errText(e)); } }
  private async run(fn: () => Promise<any>) { this.error.set(''); this.msg.set(''); this.busy.set(true); try { this.msg.set((await fn())?.message || 'Done'); await this.load(); } catch (e) { this.error.set(errText(e)); } this.busy.set(false); }
  claim(c: any) { this.ask.set(null); return this.run(async () => { const r = await this.api.post(`/member/coupons/${c.id}/claim`); this.tab.set('mine'); return r; }); }
  doSell(m: any) { this.sell.set(null); return this.run(() => this.api.post(`/member/coupons/mine/${m._id}/sell`)); }
  unlist(m: any) { return this.run(() => this.api.post(`/member/coupons/mine/${m._id}/unlist`)); }
}
