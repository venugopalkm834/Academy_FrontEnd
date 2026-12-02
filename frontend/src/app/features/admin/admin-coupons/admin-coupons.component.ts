import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { shrinkImage } from '../../../core/utils/image';
import { errText } from '../../../core/utils/error.util';

const day = (d: any) => (d ? String(d).slice(0, 10) : '');

@Component({
  selector: 'ac-admin-coupons', imports: [ReactiveFormsModule, CurrencyPipe, DatePipe],
  template: `
<h1 class="page-title">Pay &amp; Get Discount Coupons</h1>
<p class="muted small">Create coupons members buy from their wallet (e.g. pay ₹200, get a ₹800 discount coupon). Below, find an issued coupon by code or mobile number and mark it as used when the member redeems it.</p>
<form class="card form" [formGroup]="form" (ngSubmit)="save()">
  <h3>{{ editing() ? 'Edit coupon' : 'New coupon' }}</h3>
  <div class="grid">
    <label class="full">Title *<input formControlName="title" placeholder="e.g. ₹800 off at Sunrise Tours"></label>
    <label>Brand / shop name<input formControlName="brand"></label>
    <label>Member pays (₹) *<input type="number" min="0" formControlName="price"></label>
    <label>Discount value (₹) *<input type="number" min="0" formControlName="value"></label>
    <label>Valid for (days after purchase)<input type="number" min="1" formControlName="validityDays"></label>
    <label>Stock (0 = unlimited)<input type="number" min="0" formControlName="stock"></label>
    <label>On sale from<input type="date" formControlName="startsAt"></label>
    <label>On sale till<input type="date" formControlName="expiresAt"></label>
    <label>Display order<input type="number" formControlName="order"></label>
    <label class="full">Description<textarea rows="2" formControlName="description"></textarea></label>
    <label class="full">Terms &amp; conditions<textarea rows="2" formControlName="terms"></textarea></label>
    <label class="full">Image<input type="file" accept="image/*" (change)="pick($event)"></label>
  </div>
  @if (form.value.imageUrl) { <img class="prev" [src]="form.value.imageUrl" alt="Coupon image"> }
  <label class="chk"><input type="checkbox" formControlName="active"> On sale</label>
  @if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
  <div class="actions"><button class="btn-blue" [disabled]="busy() || uploading()">{{ editing() ? 'Save changes' : 'Create coupon' }}</button>@if (editing()) { <button type="button" class="btn-sm ghost" (click)="reset()">Cancel edit</button> }</div>
</form>
<h2 class="sub">Coupons on sale</h2>
@if (!plans().length) { <p class="empty">No coupons yet.</p> }
<div class="list">
  @for (p of plans(); track p._id) {
    <article class="item"><div class="oh"><h3>{{ p.title }}</h3><span class="badge" [class.ok]="p.active" [class.bad]="!p.active">{{ p.active ? 'On sale' : 'Off' }}</span></div>
      <p class="small">Pay {{ p.price | currency:'INR':'symbol':'1.0-0' }} → worth {{ p.value | currency:'INR':'symbol':'1.0-0' }} · {{ p.validityDays }} days · sold {{ p.sold }}{{ p.stock ? ' / ' + p.stock : '' }}</p>
      <div class="actions"><button class="btn-sm ghost" type="button" (click)="edit(p)">Edit</button><button class="btn-sm" type="button" (click)="toggle(p)">{{ p.active ? 'Turn off' : 'Turn on' }}</button><button class="btn-sm red" type="button" (click)="remove(p)">Delete</button></div></article>
  }
</div>
<h2 class="sub">Issued coupons</h2>
<div class="search"><input type="search" placeholder="Coupon code, member name or mobile" [value]="q()" (input)="q.set($any($event.target).value)" (keyup.enter)="loadIssued()">
  <select (change)="status.set($any($event.target).value); loadIssued()"><option value="">All</option><option value="ACTIVE">Active</option><option value="USED">Used</option><option value="CANCELLED">Cancelled</option><option value="EXPIRED">Expired</option></select>
  <button class="btn-blue sm" type="button" (click)="loadIssued()">Search</button></div>
@if (!issued().length) { <p class="empty">No coupons found.</p> }
<div class="list">
  @for (c of issued(); track c._id) {
    <article class="item"><div class="oh"><h3>{{ c.code }}</h3><span class="badge" [class.ok]="c.status === 'ACTIVE'" [class.bad]="c.status !== 'ACTIVE'">{{ c.status }}</span></div>
      <p class="small">{{ c.title }} · paid {{ c.price | currency:'INR':'symbol':'1.0-0' }}, worth {{ c.value | currency:'INR':'symbol':'1.0-0' }}</p>
      <p class="small muted">{{ c.user?.name }} · {{ c.user?.phone }} · bought {{ c.createdAt | date:'d MMM y' }} · valid till {{ c.expiresAt | date:'d MMM y' }}{{ c.usedNote ? ' · ' + c.usedNote : '' }}</p>
      @if (c.status === 'ACTIVE') { <div class="actions"><button class="btn-sm" type="button" (click)="use(c)">Mark as used</button><button class="btn-sm red" type="button" (click)="cancel(c)">Cancel &amp; refund</button></div> }</article>
  }
</div>`,
  styles: ['.prev{max-width:240px;border-radius:10px;margin:8px 0;display:block}'],
})
export class AdminCouponsComponent implements OnInit {
  private fb = inject(FormBuilder); private api = inject(ApiService);
  plans = signal<any[]>([]); issued = signal<any[]>([]); editing = signal(''); msg = signal(''); err = signal(''); busy = signal(false); uploading = signal(false); q = signal(''); status = signal('');
  private blank = { title: '', brand: '', price: 0, value: 0, validityDays: 30, stock: 0, startsAt: '', expiresAt: '', order: 0, description: '', terms: '', imageUrl: '', active: true };
  form = this.fb.nonNullable.group({ ...this.blank, title: ['', [Validators.required, Validators.minLength(2)]] });
  ngOnInit() { this.load(); this.loadIssued(); }
  async load() { try { this.plans.set((await this.api.get('/admin/coupon-plans')).items); } catch (e) { this.err.set(errText(e)); } }
  async loadIssued() { try { this.issued.set((await this.api.get('/admin/coupons', { q: this.q(), status: this.status() })).items); } catch (e) { this.err.set(errText(e)); } }
  async pick(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0]; if (!f) return; this.err.set(''); this.uploading.set(true);
    try { const blob = await shrinkImage(f, 1200); this.form.patchValue({ imageUrl: (await this.api.upload(new File([blob], 'coupon.jpg', { type: 'image/jpeg' }))).url }); } catch (e) { this.err.set(errText(e)); } finally { this.uploading.set(false); }
  }
  edit(p: any) { this.editing.set(p._id); this.form.reset({ ...this.blank, ...p, brand: p.brand || '', description: p.description || '', terms: p.terms || '', imageUrl: p.imageUrl || '', startsAt: day(p.startsAt), expiresAt: day(p.expiresAt) }); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  reset() { this.editing.set(''); this.form.reset(this.blank); }
  async save() {
    if (this.form.invalid) { this.form.markAllAsTouched(); this.err.set('Please enter the coupon title.'); return; }
    this.busy.set(true); this.err.set(''); this.msg.set('');
    const b: any = { ...this.form.getRawValue() };
    for (const k of ['startsAt', 'expiresAt']) if (!b[k]) delete b[k]; else if (k === 'expiresAt') b[k] = b[k] + 'T23:59:59';
    try { this.editing() ? await this.api.put('/admin/coupon-plans/' + this.editing(), b) : await this.api.post('/admin/coupon-plans', b); this.msg.set('Coupon saved.'); this.reset(); await this.load(); }
    catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
  async toggle(p: any) { try { await this.api.put('/admin/coupon-plans/' + p._id, { active: !p.active }); await this.load(); } catch (e) { this.err.set(errText(e)); } }
  async remove(p: any) { if (!confirm(`Delete "${p.title}"? Coupons already sold stay valid.`)) return; try { await this.api.delete('/admin/coupon-plans/' + p._id); await this.load(); } catch (e) { this.err.set(errText(e)); } }
  async use(c: any) { const note = prompt('Note (optional), e.g. where it was used:') ; if (note === null) return; try { await this.api.put(`/admin/coupons/${c._id}/use`, { note: note || undefined }); await this.loadIssued(); } catch (e) { this.err.set(errText(e)); } }
  async cancel(c: any) { if (!confirm(`Cancel ${c.code} and return ₹${c.price} to the member's wallet?`)) return; try { this.msg.set((await this.api.put(`/admin/coupons/${c._id}/cancel`)).message); await this.loadIssued(); } catch (e) { this.err.set(errText(e)); } }
}
