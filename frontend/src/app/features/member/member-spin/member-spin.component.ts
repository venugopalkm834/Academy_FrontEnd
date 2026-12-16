import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';
import { ConfirmSheetComponent } from '../../../shared/components/confirm-sheet/confirm-sheet.component';

const COLORS = ['#5b7cfa', '#f59e0b', '#10b981', '#ec4899', '#8b5cf6', '#06b6d4', '#ef4444', '#84cc16', '#f97316', '#14b8a6', '#6366f1', '#d946ef'];

@Component({
  selector: 'ac-member-spin', imports: [CurrencyPipe, RouterLink, ConfirmSheetComponent],
  template: `
<h1 class="page-title">Spin &amp; Win 🎡</h1>
<p class="muted small">Spin as many times as your wallet balance allows. Each spin costs the entry fee. Whatever you win is added to your wallet at once and can be withdrawn.</p>
@if (error()) { <div class="note err">{{ error() }}</div> }
@if (d(); as x) {
  @if (!x.enabled) { <div class="note">Spin &amp; Win is not running right now. Please check back soon.</div> }
  @else {
    <div class="stage">
      <div class="pointer">▼</div>
      <div class="wheel" [style.background]="bg()" [style.transform]="'rotate(' + deg() + 'deg)'" [class.spin]="spinning()">
        @for (p of x.prizes; track $index) { <span class="lbl" [style.transform]="'rotate(' + ($index + 0.5) * 360 / x.prizes.length + 'deg) translateY(-92px)'"><i [style.transform]="'rotate(' + (($index + 0.5) * 360 / x.prizes.length < 180 ? -90 : 90) + 'deg)'">{{ short(p.label) }}</i></span> }
        <div class="hub">SPIN</div>
      </div>
    </div>
    @if (result(); as r) { <div class="note" [class.ok]="r.amount > 0 || r.gift">{{ r.gift ? '🎉 You won ' + r.label + '! The club will contact you to arrange it (see My packages).' : r.amount > 0 ? '🎉 You won ₹' + r.amount + '! It has been added to your wallet.' : '😅 ' + r.label + '. Better luck next time!' }}</div> }
    <div class="info"><span>Entry fee <b>{{ x.cost | currency:'INR':'symbol':'1.0-0' }}</b></span>@if (x.spinsLeft !== null) { <span>Spins left today <b>{{ x.spinsLeft }}</b></span> }<span>Wallet <b [class.low]="x.balance < x.cost">{{ x.balance | currency:'INR':'symbol':'1.0-2' }}</b></span></div>
    @if (x.spinsLeft === 0 && !spinning()) { <p class="note">You have used today's {{ x.perDay }} spin{{ x.perDay > 1 ? 's' : '' }}. Come back tomorrow!</p> }
    @if (x.spinsLeft !== 0 && x.balance < x.cost && !spinning()) { <div class="note warn">Your wallet needs at least {{ x.cost | currency:'INR':'symbol':'1.0-0' }} to spin. <a routerLink="../wallet"><b>Top up the wallet →</b></a></div> }
    <div class="actions"><button class="btn-blue big" type="button" [disabled]="spinning() || x.balance < x.cost || x.spinsLeft === 0" (click)="asking.set(true)">{{ spinning() ? 'Spinning…' : x.spinsLeft === 0 ? 'Come back tomorrow' : 'SPIN FOR ' + (x.cost | currency:'INR':'symbol':'1.0-0') }}</button><a class="btn-sm ghost" routerLink="../wallet">Wallet</a><a class="btn-sm ghost" routerLink="../withdraw">Withdraw</a></div>
    @if (asking()) { <ac-confirm-sheet emoji="🎡" title="Ready to spin?" message="The entry fee is taken from your wallet and any prize is added back." [detail]="'Fee ₹' + x.cost + '  ·  Wallet after: ₹' + (x.balance - x.cost)" [okText]="'Spin for ₹' + x.cost" (ok)="asking.set(false); spin()" (cancel)="asking.set(false)" /> }
    <div class="stats"><div class="stat"><b>{{ x.totalWon | currency:'INR':'symbol':'1.0-0' }}</b><span>Won so far</span></div><div class="stat"><b>{{ x.spins }}</b><span>Spins</span></div></div>
    <h2 class="sub">Recent spins</h2>
    @if (!x.history.length) { <p class="empty">No spins yet. Try your luck!</p> }
    @if (x.gifts?.length) {
      <h2 class="sub">🎁 My packages</h2>
      <div class="list">@for (g of x.gifts; track g._id) { <article class="item row"><span><b>{{ g.label }}</b><br><small class="muted">{{ g.day }}</small></span><b [class.win]="g.giftStatus === 'DELIVERED'">{{ g.giftStatus === 'DELIVERED' ? 'Arranged ✓' : 'Pending approval' }}</b></article> }</div>
    }
    <h2 class="sub">Recent spins</h2>
    <div class="list">@for (h of x.history; track $index) { @if (!h.gift) { <article class="item row"><span>{{ h.day }}</span><b [class.win]="h.amount > 0">{{ h.amount > 0 ? '+' + (h.amount | currency:'INR':'symbol':'1.0-0') : h.label }}</b></article> } }</div>
  }
}`,
  styles: [`.stage{position:relative;width:290px;height:290px;margin:18px auto}.pointer{position:absolute;top:-14px;left:50%;transform:translateX(-50%);font-size:30px;color:#dc2626;z-index:3;line-height:1}
  .wheel{position:relative;width:290px;height:290px;border-radius:50%;border:6px solid #fff;box-shadow:0 6px 24px #0003;transition:none}.wheel.spin{transition:transform 4.2s cubic-bezier(.12,.7,.1,1)}
  .lbl{position:absolute;left:50%;top:50%;width:0;height:0;display:flex;justify-content:center;align-items:center}.lbl i{font-style:normal;font-weight:700;color:#fff;font-size:11px;line-height:1;text-shadow:0 1px 2px #0006;white-space:nowrap;max-width:74px;overflow:hidden;text-overflow:ellipsis}
  .hub{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;color:var(--navy);box-shadow:0 2px 8px #0003}
  .info{display:flex;flex-wrap:wrap;gap:10px 18px;justify-content:center;margin:8px 0}.low{color:var(--red)}.big{font-size:18px;padding:12px 30px}.row{display:flex;justify-content:space-between}.win{color:var(--green)}`],
})
export class MemberSpinComponent implements OnInit {
  private api = inject(ApiService);
  d = signal<any>(null); error = signal(''); spinning = signal(false); asking = signal(false); deg = signal(0); result = signal<any>(null);
  short = (s: string) => (s.length > 11 ? s.slice(0, 10) + '…' : s);
  bg() {
    const p = this.d()?.prizes || []; const n = p.length || 1;
    return `conic-gradient(${p.map((_: any, i: number) => `${COLORS[i % COLORS.length]} ${(i * 100) / n}% ${((i + 1) * 100) / n}%`).join(',')})`;
  }
  ngOnInit() { this.load(); }
  async load() { try { this.d.set(await this.api.get('/member/spin')); } catch (e) { this.error.set(errText(e)); } }
  async spin() {
    this.error.set(''); this.result.set(null); this.spinning.set(true);
    try {
      const r = await this.api.post('/member/spin', {}); const n = this.d().prizes.length;
      // The server already chose the prize; the wheel only animates to it. Segment i is centred at (i + 0.5) * 360 / n clockwise from the top.
      this.deg.set(Math.ceil(this.deg() / 360) * 360 + 360 * 6 - (r.index + 0.5) * (360 / n));
      setTimeout(async () => { this.result.set(r.prize); this.spinning.set(false); this.d.update((v: any) => ({ ...v, balance: r.balance })); await this.load(); }, 4400);
    } catch (e) { this.spinning.set(false); this.error.set(errText(e)); await this.load(); }
  }
}
