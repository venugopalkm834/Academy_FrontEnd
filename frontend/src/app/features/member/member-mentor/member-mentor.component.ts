import { Component, OnInit, inject, signal } from '@angular/core';
import { ApiService } from '../../../core/services/api.service';
import { TPipe } from '../../../core/i18n/t.pipe';

@Component({
  selector: 'ac-member-mentor', imports: [TPipe],
  template: `
<h1 class="page-title">🧑‍🏫 {{ 'mentor.title' | t }}</h1>
@if (m(); as m) { <section class="gc"><div class="who2"><div class="avatar">@if (m.photoUrl) { <img [src]="m.photoUrl" alt=""> } @else { 🧑‍🏫 }</div><div><small class="ok-text">✔ {{ 'home.connected' | t }}</small><b>{{ m.name }}</b><small>{{ m.title }}{{ m.experience ? ' • ' + m.experience : '' }}</small></div></div>
  <div class="actions"><a class="btn-gr" [href]="wa(m)" target="_blank" rel="noopener">💬 {{ 'home.chat' | t }}</a><a class="btn-sm ghost" [href]="'tel:' + m.phone">📞 {{ 'mentor.call' | t }}</a></div></section>
} @else if (loaded()) { <p class="empty">{{ 'home.noMentor' | t }}</p> }`,
})
export class MemberMentorComponent implements OnInit {
  private api = inject(ApiService); m = signal<any>(null); loaded = signal(false);
  async ngOnInit() { try { this.m.set((await this.api.get('/member/overview')).mentor); } finally { this.loaded.set(true); } }
  wa = (m: any) => `https://wa.me/91${String(m.whatsapp || m.phone).replace(/\D/g, '').slice(-10)}`;
}
