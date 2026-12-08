import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-admin-referrals', imports: [ReactiveFormsModule, CurrencyPipe, DatePipe],
  template: `
<h1 class="page-title">Referral Program</h1>
<p class="muted small">Direct referral only: a member shares their code, and income goes to that member alone and is added to the wallet automatically (once when the friend's membership payment is approved, and a share of each confirmed Club Entertainment booking) (no multi-level commissions).</p>
<form class="card form" [formGroup]="form" (ngSubmit)="save()">
  <h3>Settings</h3>
  <div class="grid">
    <label>Reward per referral (₹)<input type="number" min="0" formControlName="referralReward"></label>
    <label>Reward is paid when the friend<select formControlName="referralRewardOn"><option value="REGISTRATION">registers</option><option value="MEMBERSHIP">activates a paid membership (admin approves the payment)</option></select></label>
    <label>Income on a friend's confirmed booking (% of the booking amount)<input type="number" min="0" max="100" formControlName="referralBookingPercent"></label>
  </div>
  <label class="chk"><input type="checkbox" formControlName="referralEnabled"> Referral program is on</label>
  @if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (err()) { <div class="note err">{{ err() }}</div> }
  <div class="actions"><button class="btn-blue" [disabled]="busy()">Save settings</button></div>
</form>
<h2 class="sub">Referrals ({{ items().length }})</h2>
@if (!items().length) { <p class="empty">No referrals yet.</p> }
<div class="list">
  @for (x of items(); track x.id) {
    <article class="item"><div class="oh"><h3>{{ x.referrer?.name }} → {{ x.referred?.name }}</h3><span class="badge" [class.ok]="x.status === 'REWARDED'">{{ x.status === 'REWARDED' ? 'Rewarded ' + (x.reward | currency:'INR':'symbol':'1.0-0') : 'Pending' }}</span></div>
      <p class="small muted">Referrer {{ x.referrer?.phone }} · Friend {{ x.referred?.phone }} · joined {{ x.createdAt | date:'d MMM y' }}{{ x.rewardedAt ? ' · paid ' + (x.rewardedAt | date:'d MMM y') : '' }}</p></article>
  }
</div>`,
})
export class AdminReferralsComponent implements OnInit {
  private fb = inject(FormBuilder); private api = inject(ApiService);
  items = signal<any[]>([]); msg = signal(''); err = signal(''); busy = signal(false);
  form = this.fb.nonNullable.group({ referralReward: [100], referralRewardOn: ['MEMBERSHIP'], referralEnabled: [true], referralBookingPercent: [5] });
  ngOnInit() { this.load(); }
  async load() { try { const r = await this.api.get('/admin/referrals'); this.items.set(r.items); this.form.patchValue(r.settings); } catch (e) { this.err.set(errText(e)); } }
  async save() {
    this.busy.set(true); this.err.set(''); this.msg.set('');
    try { await this.api.put('/admin/referral-settings', this.form.getRawValue()); this.msg.set('Saved.'); } catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
}
