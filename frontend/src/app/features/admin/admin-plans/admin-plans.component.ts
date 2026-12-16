import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-plans', imports: [ReactiveFormsModule, CurrencyPipe],
  template: `
<h1 class="page-title">Membership Plans</h1>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
<form class="card form" [formGroup]="form" (ngSubmit)="save()">
  <h3>{{ editing() ? 'Edit plan' : 'Add plan' }}</h3>
  <label>Plan name<input formControlName="name" placeholder="TAC PRIME"></label>
  <label>Tier<select formControlName="tier"><option value="PRIME">PRIME (paid)</option><option value="BASIC">BASIC (free)</option></select></label>
  <label>Price the member pays (₹)<input type="number" formControlName="price"></label>
  <label>Benefit credit the member gets (₹) – e.g. pay 10,000 get 20,000<input type="number" formControlName="benefitAmount"></label>
  <label>Validity (days, 0 = lifetime)<input type="number" formControlName="validityDays"></label>
  <label>Cashback on bookings (%)<input type="number" formControlName="bookingCashbackPercent"></label>
  <label class="chk"><input type="checkbox" formControlName="waiveBookingFee"> No booking / convenience fee</label>
  <label>Short description<input formControlName="description"></label>
  <label>Perks (comma separated)<input formControlName="perks" placeholder="Exclusive coupons, Early access"></label>
  <label class="chk"><input type="checkbox" formControlName="popular"> Show "POPULAR"</label>
  <label class="chk"><input type="checkbox" formControlName="active"> Active</label>
  <label>Order<input type="number" formControlName="order"></label>
  <div class="actions"><button class="btn-blue" type="submit" [disabled]="busy()">{{ editing() ? 'Save changes' : 'Add plan' }}</button>@if (editing()) { <button class="btn-sm ghost" type="button" (click)="reset()">Cancel</button> }</div>
</form>
<div class="list">
  @for (p of items(); track p._id) {
    <article class="item"><div class="oh"><h3>{{ p.name }}</h3><span class="badge" [class.ok]="p.active">{{ p.active ? 'Active' : 'Hidden' }}</span></div>
      <div class="small">{{ p.tier }} · {{ p.price | currency:'INR':'symbol':'1.0-0' }}@if (p.benefitAmount) { → benefit {{ p.benefitAmount | currency:'INR':'symbol':'1.0-0' }} } · {{ p.validityDays ? p.validityDays + ' days' : 'lifetime' }} · {{ p.members }} member(s)</div>
      <div class="small muted">@if (p.bookingCashbackPercent) { {{ p.bookingCashbackPercent }}% cashback · }@if (p.waiveBookingFee) { no booking fee · }{{ (p.perks || []).join(', ') }}</div>
      <div class="actions"><button class="btn-sm" type="button" (click)="edit(p)">Edit</button><button class="btn-sm" type="button" (click)="toggle(p)">{{ p.active ? 'Hide' : 'Show' }}</button><button class="btn-sm ghost" type="button" (click)="remove(p)">Delete</button></div></article>
  }
</div>`,
})
export class AdminPlansComponent implements OnInit {
  private fb = inject(FormBuilder); private api = inject(ApiService);
  items = signal<any[]>([]); editing = signal(''); msg = signal(''); err = signal(''); busy = signal(false);
  private blank = { name: '', tier: 'PRIME', price: 0, benefitAmount: 0, validityDays: 365, bookingCashbackPercent: 0, waiveBookingFee: false, description: '', perks: '', popular: false, active: true, order: 0 };
  form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]], tier: ['PRIME'], price: [0, [Validators.required, Validators.min(0)]], benefitAmount: [0], validityDays: [365], bookingCashbackPercent: [0],
    waiveBookingFee: [false], description: [''], perks: [''], popular: [false], active: [true], order: [0],
  });
  ngOnInit() { this.load(); }
  async load() { try { this.items.set((await this.api.get('/admin/plans')).items); } catch (e) { this.err.set(errText(e)); } }
  edit(p: any) { this.editing.set(p._id); this.form.patchValue({ ...this.blank, ...p, perks: (p.perks || []).join(', '), description: p.description || '' }); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  reset() { this.editing.set(''); this.form.reset(this.blank as any); }
  async save() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.busy.set(true); this.err.set(''); this.msg.set('');
    const b: any = { ...this.form.getRawValue() }; b.perks = String(b.perks).split(',').map((s: string) => s.trim()).filter(Boolean); if (!b.description) delete b.description;
    try { this.editing() ? await this.api.put('/admin/plans/' + this.editing(), b) : await this.api.post('/admin/plans', b); this.msg.set('Plan saved. Members see it immediately.'); this.reset(); await this.load(); }
    catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
  async toggle(p: any) { try { await this.api.put('/admin/plans/' + p._id, { active: !p.active }); await this.load(); } catch (e) { this.err.set(errText(e)); } }
  async remove(p: any) { if (!confirm(`Delete "${p.name}"?`)) return; try { this.msg.set((await this.api.delete('/admin/plans/' + p._id)).message); await this.load(); } catch (e) { this.err.set(errText(e)); } }
}
