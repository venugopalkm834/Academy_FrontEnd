import { Component, OnInit, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { errText } from '../../../core/utils/error.util';

@Component({
  selector: 'ac-member-tasks', imports: [CurrencyPipe, DatePipe, RouterLink],
  template: `
<h1 class="page-title">Task &amp; Earn 🎯</h1>
<p class="muted small">Finish a task, claim it, and the admin sends your reward after checking.</p>
@if (msg()) { <div class="note ok">{{ msg() }}</div> } @if (error()) { <div class="note err">{{ error() }}</div> }
@if (loaded() && !items().length) { <p class="empty">No tasks right now. Please check back soon.</p> }
<div class="list">
  @for (t of items(); track t._id) {
    <article class="item">
      @if (t.imageUrl) { <img class="pic" [src]="t.imageUrl" [alt]="t.title" loading="lazy"> }
      <h3>{{ t.title }}</h3>
      @if (t.rewardText || t.rewardAmount) { <p class="reward">🎁 {{ t.rewardText }}{{ t.rewardText && t.rewardAmount ? ' + ' : '' }}{{ t.rewardAmount ? (t.rewardAmount | currency:'INR':'symbol':'1.0-0') + ' in your wallet' : '' }}</p> }
      @if (t.description) { <p class="small">{{ t.description }}</p> }
      @if (t.terms) { <p class="small muted">T&amp;C: {{ t.terms }}</p> }
      @if (t.expiresAt) { <p class="small muted">Ends {{ t.expiresAt | date:'d MMM y' }}</p> }
      @if (t.kind === 'REFERRALS') {
        <div class="bar"><i [style.width.%]="pct(t)"></i></div>
        <p class="small">{{ t.progress > t.target ? t.target : t.progress }} of {{ t.target }} {{ t.countOn === 'REGISTERED' ? 'friends joined' : 'friends became members' }} · <a routerLink="../refer">Invite friends →</a></p>
      }
      @if (t.claim?.status === 'PENDING') { <div class="note">⏳ Claimed. Waiting for admin to check.</div> }
      @else if (t.claim?.status === 'APPROVED') { <div class="note ok">✅ Approved. Your reward is on its way / paid.</div> }
      @else {
        @if (t.claim?.status === 'REJECTED') { <div class="note err">Rejected: {{ t.claim.adminNote }}. You can try again.</div> }
        @if (t.kind === 'MANUAL') { <textarea rows="2" [value]="notes[t._id] || ''" (input)="notes[t._id] = $any($event.target).value" placeholder="Describe what you did (friend's name, order number…)"></textarea> }
        <button class="btn-blue sm" type="button" [disabled]="busy() || (t.kind === 'REFERRALS' && !t.done)" (click)="claim(t)">{{ t.kind === 'REFERRALS' && !t.done ? 'Not finished yet' : 'Claim reward' }}</button>
      }
    </article>
  }
</div>`,
  styles: ['.pic{width:100%;max-height:160px;object-fit:cover;border-radius:12px}.reward{margin:4px 0;font-weight:700;color:var(--navy)}.bar{height:10px;background:#e3eaf4;border-radius:99px;overflow:hidden;margin:6px 0}.bar i{display:block;height:100%;background:var(--green,#16a34a)}textarea{width:100%;margin:6px 0}'],
})
export class MemberTasksComponent implements OnInit {
  private api = inject(ApiService);
  items = signal<any[]>([]); error = signal(''); msg = signal(''); busy = signal(false); loaded = signal(false); notes: Record<string, string> = {};
  pct = (t: any) => Math.min(100, Math.round(((t.progress || 0) / (t.target || 1)) * 100));
  ngOnInit() { this.load(); }
  async load() { try { this.items.set((await this.api.get('/member/tasks')).items); } catch (e) { this.error.set(errText(e)); } this.loaded.set(true); }
  async claim(t: any) {
    this.busy.set(true); this.error.set(''); this.msg.set('');
    try { const r = await this.api.post(`/member/tasks/${t._id}/claim`, { note: this.notes[t._id] || undefined }); this.msg.set(r.message); } catch (e) { this.error.set(errText(e)); }
    this.busy.set(false); await this.load();
  }
}
