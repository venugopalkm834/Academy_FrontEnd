import { Component, OnInit, inject, signal } from '@angular/core';
import { ApiService } from '../../../core/services/api.service';
import { TPipe } from '../../../core/i18n/t.pipe';
import { STEP_KEY } from '../../../shared/catalog';

@Component({
  selector: 'ac-member-steps', imports: [TPipe],
  template: `
<h1 class="page-title">🧭 {{ 'steps.title' | t }}</h1>
@if (d(); as d) { <section class="gc"><div class="gh"><b>{{ 'steps.progress' | t }}</b><b>{{ d.progress }}%</b></div><div class="pbar"><i [style.width.%]="d.progress"></i></div></section>
  @if (!d.items.length) { <p class="empty">{{ 'home.noSteps' | t }}</p> }
  <section class="gc" style="margin-top:12px"><ol class="stepl">@for (s of d.items; track s.id; let i = $index) { <li [class]="s.status"><span class="no">{{ s.status === 'COMPLETED' ? '✓' : i + 1 }}</span><span class="tx"><b>{{ s.title }}</b>@if (s.detail) { <small>{{ s.detail }}</small> }</span><span class="pill2" [class]="s.status">{{ key[s.status] | t }}</span></li> }</ol></section> }`,
})
export class MemberStepsComponent implements OnInit { private api = inject(ApiService); d = signal<any>(null); key = STEP_KEY; async ngOnInit() { this.d.set(await this.api.get('/member/steps')); } }
