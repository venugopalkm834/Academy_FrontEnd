import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';
import { ConfirmSheetComponent } from '../../../shared/components/confirm-sheet/confirm-sheet.component';

@Component({
  selector: 'ac-member-book', imports: [CurrencyPipe, RouterLink, ConfirmSheetComponent],
  template: `
<a class="back" routerLink="../../entertainment">‹ Back</a>
@if (error()) { <div class="note err">{{ error() }}</div> }
@if (ev(); as e) {
  <h1 class="page-title">{{ e.title }}</h1>
  <p class="muted small">{{ e.venue }} {{ e.eventTime }}</p>
  @if (e.description) { <p>{{ e.description }}</p> }
  <div class="card box">
    <div class="qr"><span>Tickets ({{ e.price | currency:'INR':'symbol':'1.0-0' }} each)</span>
      <div class="step"><button type="button" (click)="setQty(qty() - 1)" [disabled]="qty() <= 1">−</button><b>{{ qty() }}</b><button type="button" (click)="setQty(qty() + 1)" [disabled]="qty() >= max()">＋</button></div></div>
    <label class="cp">Coupon
      <select (change)="useCoupon($any($event.target).value)"><option value="">No coupon</option>@for (c of coupons(); track c._id) { <option [value]="c._id">{{ c.code }} – {{ c.type === 'PERCENT' ? c.value + '% off' : '₹' + c.value + ' off' }}</option> }</select></label>
    @if (q(); as x) {
      <div class="ln"><span>Subtotal</span><b>{{ x.subtotal | currency:'INR':'symbol':'1.0-2' }}</b></div>
      @if (x.discount) { <div class="ln g"><span>Coupon discount</span><b>−{{ x.discount | currency:'INR':'symbol':'1.0-2' }}</b></div> }
      @if (x.fee) { <div class="ln"><span>Booking charge ({{ x.feePercent }}%)</span><b>{{ x.fee | currency:'INR':'symbol':'1.0-2' }}</b></div> }
      <div class="ln tot"><span>Total</span><b>{{ x.amount | currency:'INR':'symbol':'1.0-2' }}</b></div>
      @if (x.cashback) { <p class="small g">👑 You get {{ x.cashback | currency:'INR':'symbol':'1.0-2' }} cashback with TAC PRIME.</p> }
      <p class="small muted">Wallet {{ x.balance | currency:'INR':'symbol':'1.0-2' }}@if (x.benefit) { + benefit credit {{ x.benefit | currency:'INR':'symbol':'1.0-2' }} }</p>
      @if (x.balance + x.benefit < x.amount) { <div class="note warn">Not enough balance. <a routerLink="../../wallet">Top up your wallet →</a></div> }
      <button class="btn-yellow" type="button" [disabled]="busy() || x.balance + x.benefit < x.amount" (click)="confirm.set(true)">Pay {{ x.amount | currency:'INR':'symbol':'1.0-0' }} &amp; Book</button>
    }
  </div>
  @if (confirm() && q()) { <ac-confirm-sheet emoji="🎟" title="Confirm booking" [message]="'Pay ' + (q().amount | currency:'INR':'symbol':'1.0-2') + ' from your wallet for ' + qty() + ' ticket(s)?'" okText="Pay & Book" (ok)="pay()" (cancel)="confirm.set(false)" /> }
}`,
  styles: [`.box{padding:14px;display:flex;flex-direction:column;gap:10px}.qr{display:flex;justify-content:space-between;align-items:center}.step{display:flex;align-items:center;gap:12px}.step button{width:34px;height:34px;border-radius:50%;border:0;background:var(--navy);color:#fff;font-size:18px}.step button:disabled{opacity:.4}
  .ln{display:flex;justify-content:space-between}.ln.tot{border-top:1px dashed #cfdcf0;padding-top:8px;font-size:18px}.g{color:var(--green)}.cp{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600}.cp select{padding:9px;border-radius:10px;border:1px solid #cfdcf0}`],
})
export class MemberBookComponent implements OnInit {
  private api = inject(ApiService); private route = inject(ActivatedRoute); private router = inject(Router);
  ev = signal<any>(null); q = signal<any>(null); coupons = signal<any[]>([]); error = signal(''); busy = signal(false); confirm = signal(false);
  qty = signal(1); mc = signal(''); id = '';
  max = () => Math.min(this.ev()?.maxPerBooking || 10, this.q()?.seatsLeft ?? 10, 50);
  async ngOnInit() {
    this.id = this.route.snapshot.paramMap.get('id') || '';
    try {
      const [list, mine]: any[] = await Promise.all([this.api.get('/member/entertainment'), this.api.get('/member/coupons/mine')]);
      this.ev.set(list.items.find((x: any) => x.id === this.id) || null);
      if (!this.ev()) { this.error.set('This event is no longer available.'); return; }
      this.coupons.set(mine.items.filter((c: any) => c.status === 'ACTIVE' && (!c.validTill || new Date(c.validTill) > new Date())));
      await this.quote();
    } catch (e) { this.error.set(errText(e)); }
  }
  setQty(n: number) { this.qty.set(Math.max(1, Math.min(n, this.max()))); this.quote(); }
  useCoupon(v: string) { this.mc.set(v); this.quote(); }
  async quote() { this.error.set(''); try { this.q.set(await this.api.get(`/member/entertainment/${this.id}/quote`, { qty: this.qty(), coupon: this.mc() })); } catch (e) { this.error.set(errText(e)); this.mc.set(''); this.q.set(null); try { this.q.set(await this.api.get(`/member/entertainment/${this.id}/quote`, { qty: this.qty() })); } catch { /* shown above */ } } }
  async pay() {
    this.confirm.set(false); this.busy.set(true); this.error.set('');
    try { await this.api.post('/member/entertainment/bookings', { entertainmentId: this.id, qty: this.qty(), memberCouponId: this.mc() || undefined }); this.router.navigate(['/member/bookings'], { queryParams: { done: 1 } }); }
    catch (e) { this.error.set(errText(e)); this.busy.set(false); }
  }
}
