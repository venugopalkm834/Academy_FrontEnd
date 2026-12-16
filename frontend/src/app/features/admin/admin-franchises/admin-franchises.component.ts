import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-franchises', imports: [ReactiveFormsModule, CurrencyPipe, DatePipe],
  template: `
<div class="top"><h1 class="page-title">Franchise Partners</h1><button class="btn-yellow sm" type="button" (click)="openForm()">＋ Add Franchise Partner</button></div>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
@if (d(); as x) {
  <div class="stats">
    <div class="stat"><b>{{ x.stats.total }}</b><span>Total partners</span></div>
    <div class="stat"><b>{{ x.stats.active }}</b><span>Active</span></div>
    <div class="stat hot"><b>{{ x.stats.pending }}</b><span>Pending approvals</span></div>
    <div class="stat"><b>{{ x.stats.newThisMonth }}</b><span>New this month</span></div>
    <div class="stat"><b>{{ x.stats.members }}</b><span>Franchise members</span></div>
    <div class="stat"><b>{{ x.stats.revenue | currency:'INR':'symbol':'1.0-0' }}</b><span>Business (member top-ups)</span></div>
    <div class="stat"><b>{{ x.stats.royalty | currency:'INR':'symbol':'1.0-0' }}</b><span>Commission earned</span></div>
    <div class="stat"><b>{{ x.stats.walletTotal | currency:'INR':'symbol':'1.0-0' }}</b><span>In franchise wallets</span></div>
  </div>
}
@if (show()) {
  <form class="card form" [formGroup]="form" (ngSubmit)="save()">
    <h3>{{ editing() ? 'Edit partner' : 'Add Franchise Partner' }}</h3>
    <label>Business / branch name *<input formControlName="name"></label>
    <label>Owner name<input formControlName="ownerName"></label>
    <label>Login mobile number *<input formControlName="phone" inputmode="tel" placeholder="10-digit mobile"></label>
    <label>{{ editing() ? 'New login password (leave empty to keep the current one)' : 'Login password * (min 6 characters)' }}<input formControlName="password" type="text" autocomplete="off" placeholder="At least 6 characters"></label>
    <label>Email (optional)<input formControlName="email" type="email"></label>
    <label>City<input formControlName="city"></label>
    <label>State<input formControlName="state"></label>
    <label>Address<input formControlName="address"></label>
    <label>Commission % (the franchise earns this % of its members' top-ups into its wallet)<input type="number" step="0.5" formControlName="royaltyPercent"></label>
    <label>Notes<input formControlName="notes"></label>
    @if (!editing()) { <label>Status<select formControlName="status"><option value="ACTIVE">Active</option><option value="PENDING">Pending approval</option></select></label> }
    <div class="actions"><button class="btn-blue" type="submit" [disabled]="busy()">{{ editing() ? 'Save changes' : 'Add partner' }}</button><button class="btn-sm ghost" type="button" (click)="show.set(false)">Cancel</button></div>
  </form>
}
<div class="toolbar"><input class="search" type="search" placeholder="Search name, city, code…" [value]="q()" (input)="q.set($any($event.target).value)" (keyup.enter)="load()">
  <select class="field-input" [value]="st()" (change)="st.set($any($event.target).value); load()"><option value="">All status</option><option value="ACTIVE">Active</option><option value="PENDING">Pending</option><option value="SUSPENDED">Suspended</option></select></div>
@if (d() && !d().items.length) { <p class="empty">No franchise partners found.</p> }
<div class="list">
  @for (f of d()?.items || []; track f._id) {
    <article class="item">
      <div class="oh"><h3>{{ f.name }}</h3><span class="badge" [class.ok]="f.status === 'ACTIVE'" [class.warn]="f.status === 'PENDING'" [class.bad]="f.status === 'SUSPENDED'">{{ f.status === 'ACTIVE' ? 'Active' : f.status === 'PENDING' ? 'Pending' : 'Suspended' }}</span></div>
      <div class="small muted">{{ f.code }} · {{ f.city }}{{ f.state ? ', ' + f.state : '' }} · Added {{ f.createdAt | date:'d MMM y' }}</div>
      <div class="small">👤 {{ f.ownerName || '—' }} · 🔑 login: {{ f.phone || '—' }} @if (!f.hasLogin) { <span class="badge warn">no login yet</span> }</div>
      <div class="small">{{ f.members }} member(s) · business <b>{{ f.business | currency:'INR':'symbol':'1.0-0' }}</b> · commission {{ f.royaltyPercent }}% → earned <b>{{ f.earned | currency:'INR':'symbol':'1.0-0' }}</b></div>
      <div class="small">Wallet <b>{{ f.wallet | currency:'INR':'symbol':'1.0-0' }}</b> · withdrawn {{ f.withdrawn | currency:'INR':'symbol':'1.0-0' }}@if (f.pendingWithdrawal) { · <span class="warn">{{ f.pendingWithdrawal | currency:'INR':'symbol':'1.0-0' }} pending</span> } · referral reward {{ f.referralPercent || 0 }}%</div>
      <div class="actions">
        @if (f.status !== 'ACTIVE') { <button class="btn-sm green" type="button" (click)="setStatus(f, 'ACTIVE')">{{ f.status === 'PENDING' ? 'Approve' : 'Re-activate' }}</button> }
        @if (f.status === 'ACTIVE') { <button class="btn-sm" type="button" (click)="setStatus(f, 'SUSPENDED')">Suspend</button> }
        <button class="btn-sm ghost" type="button" (click)="edit(f)">View / Edit</button><button class="btn-sm" type="button" (click)="resetPw(f)">{{ f.hasLogin ? 'Reset password' : 'Create login' }}</button><button class="btn-sm red" type="button" (click)="remove(f)">Delete</button>
      </div>
    </article>
  }
</div>`,
  styles: [`.top{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.toolbar{display:flex;gap:8px;margin:10px 0;flex-wrap:wrap}.toolbar .search{flex:1;min-width:160px}`],
})
export class AdminFranchisesComponent implements OnInit {
  private fb = inject(FormBuilder); private api = inject(ApiService);
  d = signal<any>(null); msg = signal(''); err = signal(''); busy = signal(false); show = signal(false); editing = signal(''); q = signal(''); st = signal('');
  private blank = { name: '', ownerName: '', phone: '', password: '', email: '', city: '', state: '', address: '', royaltyPercent: 10, notes: '', status: 'ACTIVE' };
  form = this.fb.nonNullable.group({ name: ['', [Validators.required, Validators.minLength(2)]], ownerName: [''], phone: ['', Validators.required], password: [''], email: [''], city: [''], state: [''], address: [''], royaltyPercent: [10], notes: [''], status: ['ACTIVE'] });
  ngOnInit() { this.load(); }
  async load() { try { this.d.set(await this.api.get('/admin/franchises', { q: this.q(), status: this.st() })); } catch (e) { this.err.set(errText(e)); } }
  openForm() { this.editing.set(''); this.form.reset(this.blank as any); this.show.set(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  edit(f: any) { this.editing.set(f._id); this.form.patchValue({ ...this.blank, ...f }); this.show.set(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  async save() {
    if (this.form.invalid) { this.form.markAllAsTouched(); this.err.set('Enter the partner name and the login mobile number.'); return; }
    const pw = this.form.value.password || '';
    if ((!this.editing() && pw.length < 6) || (pw && pw.length < 6)) { this.err.set('The login password must be at least 6 characters.'); return; }
    this.busy.set(true); this.err.set(''); this.msg.set('');
    const b: any = { ...this.form.getRawValue() }; for (const k of ['ownerName', 'phone', 'email', 'city', 'state', 'address', 'notes']) if (!b[k]) delete b[k];
    if (this.editing()) delete b.status; if (!b.password) delete b.password;
    const wasEditing = !!this.editing();
    try { this.editing() ? await this.api.put('/admin/franchises/' + this.editing(), b) : await this.api.post('/admin/franchises', b); this.msg.set(wasEditing ? (pw ? 'Saved. The new password is set.' : 'Saved.') : 'Franchise created. They can log in at /franchise/login with this mobile number and password. Their member join code (FAC-…) is on the card.'); this.show.set(false); await this.load(); }
    catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
  async resetPw(f: any) { const pw = prompt(`New login password for ${f.name} (min 6 characters)?`); if (!pw) return; this.err.set(''); this.msg.set(''); try { this.msg.set((await this.api.put(`/admin/franchises/${f._id}/password`, { password: pw })).message); } catch (e) { this.err.set(errText(e)); } }
  async setStatus(f: any, status: string) { try { await this.api.put(`/admin/franchises/${f._id}/status`, { status }); this.msg.set('Updated.'); await this.load(); } catch (e) { this.err.set(errText(e)); } }
  async remove(f: any) { if (!confirm(`Delete ${f.name}? This cannot be undone.`)) return; try { await this.api.delete('/admin/franchises/' + f._id); await this.load(); } catch (e) { this.err.set(errText(e)); } }
}
