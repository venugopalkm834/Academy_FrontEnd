import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { shrinkImage } from '../../../core/utils/image';
import { errText } from '../../../core/utils/error.util';

const CATS = [{ v: 'COURSES', l: 'Courses' }, { v: 'SHOPPING', l: 'Shopping' }, { v: 'TOUR', l: 'Tour Package' }, { v: 'EVENTS', l: 'Events' }, { v: 'OTHER', l: 'Other' }];
const day = (d: any) => (d ? String(d).slice(0, 10) : '');

@Component({
  selector: 'ac-admin-offers', imports: [ReactiveFormsModule],
  template: `
<h1 class="page-title">Club Free Offer Zone</h1>
<p class="muted small">Add member offers (courses, shopping, tours, events). Members tap an offer to open its page. To make an item bookable, set the price per unit: the member chooses a quantity and pays from the wallet, and you confirm the booking under Bookings. You can set a minimum quantity, a maximum quantity, a minimum booking amount and stock. Leave the price 0 for an information-only offer with a code or link.</p>
<form class="card form" [formGroup]="form" (ngSubmit)="save()">
  <h3>{{ editing() ? 'Edit offer' : 'New offer' }}</h3>
  <div class="grid">
    <label class="full">Title *<input formControlName="title" placeholder="e.g. 30% off on spoken English course"></label>
    <label>Brand / shop name<input formControlName="brand"></label>
    <label>Category<select formControlName="category">@for (c of cats; track c.v) { <option [value]="c.v">{{ c.l }}</option> }</select></label>
    <label>Discount text<input formControlName="discountText" placeholder="Up to 30% OFF"></label>
    <label>Coupon code (optional)<input formControlName="code"></label>
    <label>Website link (optional)<input formControlName="linkUrl" placeholder="https://…"></label>
    <label>Valid from<input type="date" formControlName="startsAt"></label>
    <label>Valid till<input type="date" formControlName="expiresAt"></label>
    <label>Display order<input type="number" formControlName="order"></label>
    <label>Price per unit (₹, 0 = not bookable)<input type="number" min="0" formControlName="price"></label>
    <label>Original price (₹, to show a discount)<input type="number" min="0" formControlName="originalPrice"></label>
    <label>Unit name<input formControlName="unitLabel" placeholder="seat, ticket, person, kit"></label>
    <label>Minimum quantity<input type="number" min="1" formControlName="minQty"></label>
    <label>Maximum quantity (0 = no limit)<input type="number" min="0" formControlName="maxQty"></label>
    <label>Minimum booking amount (₹)<input type="number" min="0" formControlName="minAmount"></label>
    <label>Stock (0 = unlimited)<input type="number" min="0" formControlName="stock"></label>
    <label class="full">Description<textarea rows="2" formControlName="description"></textarea></label>
    <label class="full">Terms &amp; conditions<textarea rows="2" formControlName="terms"></textarea></label>
    <label class="full">Image<input type="file" accept="image/*" (change)="pick($event)"></label>
  </div>
  @if (form.value.imageUrl) { <img class="prev" [src]="form.value.imageUrl" alt="Offer image"> }
  <label class="chk"><input type="checkbox" formControlName="featured"> Featured</label>
  <label class="chk"><input type="checkbox" formControlName="active"> Visible to members</label>
  @if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
  <div class="actions"><button class="btn-blue" [disabled]="busy() || uploading()">{{ editing() ? 'Save changes' : 'Add offer' }}</button>@if (editing()) { <button type="button" class="btn-sm ghost" (click)="reset()">Cancel edit</button> }</div>
</form>
<h2 class="sub">All offers ({{ items().length }})</h2>
@if (!items().length) { <p class="empty">No offers yet.</p> }
<div class="list">
  @for (o of items(); track o._id) {
    <article class="item"><div class="oh"><h3>{{ o.title }}</h3><span class="badge" [class.ok]="o.active" [class.bad]="!o.active">{{ o.active ? 'Live' : 'Hidden' }}</span></div>
      <p class="small muted">{{ label(o.category) }}{{ o.brand ? ' · ' + o.brand : '' }}{{ o.discountText ? ' · ' + o.discountText : '' }}{{ o.price > 0 ? ' · ₹' + o.price + (o.unitLabel ? '/' + o.unitLabel : '') + (o.minQty > 1 ? ' · min ' + o.minQty : '') + (o.maxQty > 0 ? ' · max ' + o.maxQty : '') + (o.minAmount ? ' · min ₹' + o.minAmount : '') + ' · booked ' + (o.sold || 0) + (o.stock ? '/' + o.stock : '') : '' }}{{ o.code ? ' · code ' + o.code : '' }}</p>
      <div class="actions"><button class="btn-sm ghost" type="button" (click)="edit(o)">Edit</button><button class="btn-sm" type="button" (click)="toggle(o)">{{ o.active ? 'Hide' : 'Show' }}</button><button class="btn-sm red" type="button" (click)="remove(o)">Delete</button></div></article>
  }
</div>`,
  styles: ['.prev{max-width:240px;border-radius:10px;margin:8px 0;display:block}'],
})
export class AdminOffersComponent implements OnInit {
  private fb = inject(FormBuilder); private api = inject(ApiService);
  cats = CATS; items = signal<any[]>([]); editing = signal(''); msg = signal(''); err = signal(''); busy = signal(false); uploading = signal(false);
  label = (c: string) => CATS.find((x) => x.v === c)?.l || c;
  form = this.fb.nonNullable.group({ title: ['', [Validators.required, Validators.minLength(2)]], brand: [''], category: ['COURSES'], discountText: [''], code: [''], linkUrl: [''], startsAt: [''], expiresAt: [''], order: [0], price: [0], originalPrice: [0], unitLabel: [''], minQty: [1], maxQty: [0], minAmount: [0], stock: [0], description: [''], terms: [''], imageUrl: [''], featured: [false], active: [true] });
  ngOnInit() { this.load(); }
  async load() { try { this.items.set((await this.api.get('/admin/offers')).items); } catch (e) { this.err.set(errText(e)); } }
  async pick(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0]; if (!f) return; this.err.set(''); this.uploading.set(true);
    try { const blob = await shrinkImage(f, 1200); this.form.patchValue({ imageUrl: (await this.api.upload(new File([blob], 'offer.jpg', { type: 'image/jpeg' }))).url }); } catch (e) { this.err.set(errText(e)); } finally { this.uploading.set(false); }
  }
  edit(o: any) { this.editing.set(o._id); this.form.reset({ title: o.title, brand: o.brand || '', category: o.category, discountText: o.discountText || '', code: o.code || '', linkUrl: o.linkUrl || '', startsAt: day(o.startsAt), expiresAt: day(o.expiresAt), order: o.order || 0, price: o.price || 0, originalPrice: o.originalPrice || 0, unitLabel: o.unitLabel || '', minQty: o.minQty || 1, maxQty: o.maxQty || 0, minAmount: o.minAmount || 0, stock: o.stock || 0, description: o.description || '', terms: o.terms || '', imageUrl: o.imageUrl || '', featured: !!o.featured, active: o.active !== false }); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  reset() { this.editing.set(''); this.form.reset({ title: '', brand: '', category: 'COURSES', discountText: '', code: '', linkUrl: '', startsAt: '', expiresAt: '', order: 0, price: 0, originalPrice: 0, unitLabel: '', minQty: 1, maxQty: 0, minAmount: 0, stock: 0, description: '', terms: '', imageUrl: '', featured: false, active: true }); }
  async save() {
    if (this.form.invalid) { this.form.markAllAsTouched(); this.err.set('Please enter the offer title.'); return; }
    this.busy.set(true); this.err.set(''); this.msg.set('');
    const b: any = { ...this.form.getRawValue() };
    for (const k of ['startsAt', 'expiresAt']) if (!b[k]) delete b[k]; else if (k === 'expiresAt') b[k] = b[k] + 'T23:59:59'; // valid through the end of that day
    try { this.editing() ? await this.api.put('/admin/offers/' + this.editing(), b) : await this.api.post('/admin/offers', b); this.msg.set('Offer saved.'); this.reset(); await this.load(); }
    catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
  async toggle(o: any) { try { await this.api.put('/admin/offers/' + o._id, { active: !o.active }); await this.load(); } catch (e) { this.err.set(errText(e)); } }
  async remove(o: any) { if (!confirm(`Delete "${o.title}"?`)) return; try { await this.api.delete('/admin/offers/' + o._id); await this.load(); } catch (e) { this.err.set(errText(e)); } }
}
