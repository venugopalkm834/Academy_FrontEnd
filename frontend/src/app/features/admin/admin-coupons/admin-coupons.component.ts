import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-coupons', imports: [ReactiveFormsModule, CurrencyPipe, DatePipe],
  template: `
<h1 class="page-title">Coupons</h1>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
<div class="chips"><button class="chip" type="button" [class.on]="tab() === 'sells'" (click)="tab.set('sells'); loadSells()">💰 Sell requests @if (pend()) { ({{ pend() }}) }</button><button class="chip" type="button" [class.on]="tab() === 'list'" (click)="tab.set('list')">🎟 Coupons</button></div>
@if (tab() === 'sells') {
  @if (!sells().length) { <p class="empty">No pending sell requests.</p> }
  <div class="list">
    @for (s of sells(); track s._id) {
      <article class="item"><div class="oh"><h3>{{ s.code }}</h3><span class="badge warn">Sell {{ s.sellPrice | currency:'INR':'symbol':'1.0-0' }}</span></div>
        <div class="small">{{ s.title }} · {{ s.type === 'PERCENT' ? s.value + '%' : '₹' + s.value }} off</div>
        <div class="small muted">👤 {{ s.user?.name }} · {{ s.user?.phone }} · requested {{ s.sellRequestedAt | date:'d MMM y, h:mm a' }}</div>
        <div class="actions"><button class="btn-sm green" type="button" (click)="review(s, 'approve')">Approve &amp; pay {{ s.sellPrice | currency:'INR':'symbol':'1.0-0' }}</button><button class="btn-sm red" type="button" (click)="review(s, 'reject')">Decline</button></div></article>
    }
  </div>
} @else {
  <form class="card form" [formGroup]="form" (ngSubmit)="save()">
    <h3>{{ editing() ? 'Edit coupon' : 'Add coupon' }}</h3>
    <label>Code<input formControlName="code" placeholder="FLAT20"></label>
    <label>Title<input formControlName="title" placeholder="Flat ₹200 off on movies"></label>
    <label>Description<input formControlName="description"></label>
    <label>Category<select formControlName="category">@for (c of cats; track c[0]) { <option [value]="c[0]">{{ c[1] }}</option> }</select></label>
    <label>Type<select formControlName="type"><option value="FLAT">Flat amount (₹)</option><option value="PERCENT">Percent (%)</option></select></label>
    <label>Value<input type="number" formControlName="value"></label>
    <label>Max discount (₹, percent only, 0 = no cap)<input type="number" formControlName="maxDiscount"></label>
    <label>Minimum spend (₹)<input type="number" formControlName="minSpend"></label>
    <label>Price to redeem (₹, 0 = free)<input type="number" formControlName="claimCost"></label>
    <label>Sell price (₹ credited to the member's wallet when they tap Sell, 0 = cannot be sold)<input type="number" formControlName="sellPrice"></label>
    <label>Stock (0 = unlimited)<input type="number" formControlName="stock"></label>
    <label>Per member limit<input type="number" formControlName="perMemberLimit"></label>
    <label>Valid till<input type="date" formControlName="validTill"></label>
    <label class="chk"><input type="checkbox" formControlName="primeOnly"> TAC PRIME members only</label>
    <label class="chk"><input type="checkbox" formControlName="sellEnabled"> User wallet credit on coupon sell (members can sell it back)</label>
    <label class="chk"><input type="checkbox" formControlName="sellApproval"> Admin must approve each sale (otherwise one tap credits the wallet at once)</label>
    <p class="small muted">Careful: if redeem price is lower than the sell-back price, members earn money from every coupon.</p>
    <div class="actions"><button class="btn-blue" type="submit" [disabled]="busy()">{{ editing() ? 'Save & publish' : 'Publish coupon' }}</button><button class="btn-sm" type="button" [disabled]="busy()" (click)="save(false)">Save as draft</button>@if (editing()) { <button class="btn-sm ghost" type="button" (click)="reset()">Cancel</button> }</div>
  </form>
  <div class="list">
    @for (c of items(); track c._id) {
      <article class="item"><div class="oh"><h3>{{ c.code }}</h3><span class="badge" [class.ok]="c.active">{{ c.active ? 'Active' : 'Draft / hidden' }}</span></div>
        <div class="small"><span class="badge">{{ catLabel(c.category) }}</span> {{ c.title }} · {{ c.type === 'PERCENT' ? c.value + '%' : '₹' + c.value }} off@if (c.primeOnly) { · PRIME only }</div>
        <div class="small muted">Redeem {{ c.claimCost | currency:'INR':'symbol':'1.0-0' }} · Sell back {{ c.sellPrice | currency:'INR':'symbol':'1.0-0' }} · claimed {{ c.claimed }}{{ c.stock ? '/' + c.stock : '' }}</div>
        <div class="actions"><button class="btn-sm" type="button" (click)="edit(c)">Edit</button><button class="btn-sm" type="button" (click)="toggle(c)">{{ c.active ? 'Hide' : 'Show' }}</button><button class="btn-sm red" type="button" (click)="remove(c)">Delete</button></div></article>
    }
  </div>
}`,
})
export class AdminCouponsComponent implements OnInit {
  private fb = inject(FormBuilder); private api = inject(ApiService);
  tab = signal<'sells' | 'list'>('sells'); items = signal<any[]>([]); sells = signal<any[]>([]); pend = signal(0); editing = signal(''); msg = signal(''); err = signal(''); busy = signal(false);
  cats: [string, string][] = [['TOURS', 'Tours'], ['DINEOUT', 'Dineout'], ['RESORT', 'Resort'], ['TREKKING', 'Trekking'], ['FAMILY_TOUR', 'Family Tour'], ['SHOPPING', 'Shopping'], ['ENTERTAINMENT', 'Entertainment'], ['OTHER', 'Other']];
  catLabel = (v: string) => this.cats.find((c) => c[0] === v)?.[1] || 'Other';
  private blank = { category: 'OTHER', sellEnabled: true, sellApproval: false, code: '', title: '', description: '', type: 'FLAT', value: 0, maxDiscount: 0, minSpend: 0, claimCost: 0, sellPrice: 0, stock: 0, perMemberLimit: 1, validTill: '', primeOnly: false, active: true };
  form = this.fb.nonNullable.group({ category: ['OTHER'], sellEnabled: [true], sellApproval: [false], code: ['', [Validators.required, Validators.minLength(3)]], title: ['', [Validators.required, Validators.minLength(2)]], description: [''], type: ['FLAT'], value: [0, Validators.min(1)], maxDiscount: [0], minSpend: [0], claimCost: [0], sellPrice: [0], stock: [0], perMemberLimit: [1], validTill: [''], primeOnly: [false], active: [true] });
  ngOnInit() { this.load(); this.loadSells(); }
  async load() { try { const r = await this.api.get('/admin/coupons'); this.items.set(r.items); this.pend.set(r.pendingSells); } catch (e) { this.err.set(errText(e)); } }
  async loadSells() { try { this.sells.set((await this.api.get('/admin/coupon-sells', { status: 'SELL_PENDING' })).items); } catch (e) { this.err.set(errText(e)); } }
  edit(c: any) { this.editing.set(c._id); this.form.patchValue({ ...this.blank, ...c, description: c.description || '', validTill: c.validTill ? String(c.validTill).slice(0, 10) : '' }); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  reset() { this.editing.set(''); this.form.reset(this.blank as any); }
  async save(publish = true) {
    if (this.form.invalid) { this.form.markAllAsTouched(); this.err.set('Check the code, title and value.'); return; }
    this.busy.set(true); this.err.set(''); this.msg.set('');
    const b: any = { ...this.form.getRawValue(), active: publish }; if (!b.validTill) delete b.validTill; if (!b.description) delete b.description;
    try { this.editing() ? await this.api.put('/admin/coupons/' + this.editing(), b) : await this.api.post('/admin/coupons', b); this.msg.set(publish ? 'Coupon published. Members can see it now.' : 'Saved as draft. Members cannot see it yet.'); this.reset(); await this.load(); } catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
  async toggle(c: any) { try { await this.api.put('/admin/coupons/' + c._id, { active: !c.active }); await this.load(); } catch (e) { this.err.set(errText(e)); } }
  async remove(c: any) { if (!confirm(`Delete coupon ${c.code}?`)) return; try { await this.api.delete('/admin/coupons/' + c._id); await this.load(); } catch (e) { this.err.set(errText(e)); } }
  async review(s: any, action: 'approve' | 'reject') {
    let note: string | undefined;
    if (action === 'reject') { const n = prompt('Reason for declining?'); if (!n) return; note = n; } else if (!confirm(`Pay ₹${s.sellPrice} to ${s.user?.name} for ${s.code}?`)) return;
    this.err.set(''); try { this.msg.set((await this.api.put(`/admin/coupon-sells/${s._id}/review`, { action, note })).message); await this.loadSells(); await this.load(); } catch (e) { this.err.set(errText(e)); }
  }
}
