import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ApiService } from '../../../core/services/api.service';
import { shrinkImage } from '../../../core/utils/image';
import { errText } from '../../../core/utils/error.util';

const day = (d: any) => (d ? String(d).slice(0, 10) : '');
const BLANK = { title: '', description: '', terms: '', rewardText: '', rewardAmount: 0, kind: 'REFERRALS', target: 10, countOn: 'MEMBER', startsAt: '', expiresAt: '', order: 0, imageUrl: '', active: true };

@Component({
  selector: 'ac-admin-tasks', imports: [ReactiveFormsModule, CurrencyPipe, DatePipe],
  template: `
<h1 class="page-title">Task &amp; Earn</h1>
<p class="muted small">Create tasks such as “Refer 10 people and get a Goa trip free”. A <b>referral task</b> tracks the member's referrals automatically (from the start date). A <b>manual task</b> (for example “Refer a friend who buys the Python course”) is claimed with details and you check it. When you approve a claim, any wallet reward amount is credited; for a prize like a trip, arrange it yourself.</p>
<form class="card form" [formGroup]="form" (ngSubmit)="save()">
  <h3>{{ editing() ? 'Edit task' : 'New task' }}</h3>
  <div class="grid">
    <label class="full">Title *<input formControlName="title" placeholder="Refer 10 people and get a Goa trip free"></label>
    <label>Type<select formControlName="kind"><option value="REFERRALS">Referral task (automatic count)</option><option value="MANUAL">Manual task (admin checks)</option></select></label>
    @if (form.value.kind === 'REFERRALS') {
      <label>Friends needed<input type="number" min="1" formControlName="target"></label>
      <label>Count friends who<select formControlName="countOn"><option value="MEMBER">became active members</option><option value="REGISTERED">just registered</option></select></label>
    }
    <label>Reward (shown to members)<input formControlName="rewardText" placeholder="Free Goa trip / 10% reward"></label>
    <label>Wallet reward on approval (₹, 0 = none)<input type="number" min="0" formControlName="rewardAmount"></label>
    <label>Starts<input type="date" formControlName="startsAt"></label>
    <label>Ends<input type="date" formControlName="expiresAt"></label>
    <label>Display order<input type="number" formControlName="order"></label>
    <label class="full">Description<textarea rows="2" formControlName="description"></textarea></label>
    <label class="full">Terms &amp; conditions<textarea rows="2" formControlName="terms"></textarea></label>
    <label class="full">Image<input type="file" accept="image/*" (change)="pick($event)"></label>
  </div>
  @if (form.value.imageUrl) { <img class="prev" [src]="form.value.imageUrl" alt="Task image"> }
  <label class="chk"><input type="checkbox" formControlName="active"> Visible to members</label>
  @if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
  <div class="actions"><button class="btn-blue" [disabled]="busy() || uploading()">{{ editing() ? 'Save changes' : 'Add task' }}</button>@if (editing()) { <button type="button" class="btn-sm ghost" (click)="reset()">Cancel edit</button> }</div>
</form>

<h2 class="sub">Claims to review ({{ claims().length }})</h2>
@if (!claims().length) { <p class="empty">No pending claims.</p> }
<div class="list">
  @for (c of claims(); track c._id) {
    <article class="item"><b>{{ c.task?.title }}</b>
      <p class="small muted">{{ c.user?.name }} {{ c.user?.phone }} · {{ c.createdAt | date:'d MMM, h:mm a' }}{{ c.task?.kind === 'REFERRALS' ? ' · progress ' + c.progress + '/' + c.task?.target : '' }}</p>
      @if (c.note) { <p class="small">“{{ c.note }}”</p> }
      <div class="actions"><button class="btn-sm" type="button" [disabled]="busy()" (click)="review(c, 'approve')">Approve{{ c.task?.rewardAmount ? ' & pay ' + (c.task.rewardAmount | currency:'INR':'symbol':'1.0-0') : '' }}</button><button class="btn-sm red" type="button" [disabled]="busy()" (click)="review(c, 'reject')">Reject</button></div></article>
  }
</div>

<h2 class="sub">All tasks ({{ items().length }})</h2>
@if (!items().length) { <p class="empty">No tasks yet.</p> }
<div class="list">
  @for (t of items(); track t._id) {
    <article class="item"><div class="oh"><h3>{{ t.title }}</h3><span class="badge" [class.ok]="t.active" [class.bad]="!t.active">{{ t.active ? 'Live' : 'Hidden' }}</span></div>
      <p class="small muted">{{ t.kind === 'REFERRALS' ? 'Refer ' + t.target : 'Manual' }}{{ t.rewardText ? ' · ' + t.rewardText : '' }}{{ t.rewardAmount ? ' · ₹' + t.rewardAmount : '' }} · pending {{ t.pending }} · approved {{ t.approved }}</p>
      <div class="actions"><button class="btn-sm ghost" type="button" (click)="edit(t)">Edit</button><button class="btn-sm" type="button" (click)="toggle(t)">{{ t.active ? 'Hide' : 'Show' }}</button><button class="btn-sm red" type="button" (click)="remove(t)">Delete</button></div></article>
  }
</div>`,
  styles: ['.prev{max-width:240px;border-radius:10px;margin:8px 0;display:block}.oh{display:flex;justify-content:space-between;gap:8px}.oh h3{margin:0}'],
})
export class AdminTasksComponent implements OnInit {
  private fb = inject(FormBuilder); private api = inject(ApiService);
  items = signal<any[]>([]); claims = signal<any[]>([]); editing = signal(''); msg = signal(''); err = signal(''); busy = signal(false); uploading = signal(false);
  form = this.fb.nonNullable.group({ title: ['', [Validators.required, Validators.minLength(2)]], description: [''], terms: [''], rewardText: [''], rewardAmount: [0], kind: ['REFERRALS'], target: [10], countOn: ['MEMBER'], startsAt: [''], expiresAt: [''], order: [0], imageUrl: [''], active: [true] });
  ngOnInit() { this.load(); }
  async load() { try { const [t, c] = await Promise.all([this.api.get('/admin/tasks'), this.api.get('/admin/task-claims', { status: 'PENDING' })]); this.items.set(t.items); this.claims.set(c.items); } catch (e) { this.err.set(errText(e)); } }
  async pick(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0]; if (!f) return; this.err.set(''); this.uploading.set(true);
    try { const blob = await shrinkImage(f, 1200); this.form.patchValue({ imageUrl: (await this.api.upload(new File([blob], 'task.jpg', { type: 'image/jpeg' }))).url }); } catch (e) { this.err.set(errText(e)); } finally { this.uploading.set(false); }
  }
  edit(t: any) { this.editing.set(t._id); this.form.reset({ ...BLANK, title: t.title, description: t.description || '', terms: t.terms || '', rewardText: t.rewardText || '', rewardAmount: t.rewardAmount || 0, kind: t.kind, target: t.target || 1, countOn: t.countOn || 'MEMBER', startsAt: day(t.startsAt), expiresAt: day(t.expiresAt), order: t.order || 0, imageUrl: t.imageUrl || '', active: t.active !== false }); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  reset() { this.editing.set(''); this.form.reset(BLANK); }
  async save() {
    if (this.form.invalid) { this.form.markAllAsTouched(); this.err.set('Please enter the task title.'); return; }
    this.busy.set(true); this.err.set(''); this.msg.set('');
    const b: any = { ...this.form.getRawValue() };
    for (const k of ['startsAt', 'expiresAt']) if (!b[k]) delete b[k]; else if (k === 'expiresAt') b[k] = b[k] + 'T23:59:59';
    try { this.editing() ? await this.api.put('/admin/tasks/' + this.editing(), b) : await this.api.post('/admin/tasks', b); this.msg.set('Task saved.'); this.reset(); await this.load(); }
    catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
  async toggle(t: any) { try { await this.api.put('/admin/tasks/' + t._id, { active: !t.active }); await this.load(); } catch (e) { this.err.set(errText(e)); } }
  async remove(t: any) { if (!confirm(`Delete "${t.title}"?`)) return; try { await this.api.delete('/admin/tasks/' + t._id); await this.load(); } catch (e) { this.err.set(errText(e)); } }
  async review(c: any, action: 'approve' | 'reject') {
    let note: string | undefined; if (action === 'reject') { note = prompt('Reason for rejecting (the member will see it):') || ''; if (!note) return; }
    this.busy.set(true); this.err.set(''); this.msg.set('');
    try { await this.api.put(`/admin/task-claims/${c._id}/review`, { action, note }); this.msg.set(action === 'approve' ? 'Claim approved.' : 'Claim rejected.'); } catch (e) { this.err.set(errText(e)); }
    this.busy.set(false); await this.load();
  }
}
