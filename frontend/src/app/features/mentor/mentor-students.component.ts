import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { TPipe } from '../../core/i18n/t.pipe';
import { STAGE_KEY } from '../../shared/catalog';

@Component({
  selector: 'ac-mentor-students', imports: [RouterLink, TPipe],
  template: `
<h1 class="page-title">👥 {{ 'm.myStudents' | t }}</h1>
@if (!items().length) { <p class="empty">{{ 'm.noStudents' | t }}</p> }
<div class="list">@for (s of items(); track s.id) { <a class="item" [routerLink]="[s.id]"><div class="oh"><b>{{ s.name }}</b><span class="pill2 info">{{ stage[s.stage] | t }}</span></div>
  <small class="muted">{{ s.education }}{{ s.education && s.city ? ' • ' : '' }}{{ s.city }} · {{ s.phone }}</small><div class="small">🎯 {{ s.goal || '—' }}</div>
  <div class="pbar"><i [style.width.%]="s.progress"></i></div><div class="small muted">{{ s.done }}/{{ s.steps }} {{ 'm.stepsDone' | t }} @if (s.monthly) { · <span class="pill2 ok">🗓️ {{ 'm.monthlyOn' | t }}</span> }</div>
  @if (s.confusions.length) { <div class="tags">@for (c of s.confusions; track c) { <span class="tag2">{{ c }}</span> }</div> }</a> }</div>`,
})
export class MentorStudentsComponent implements OnInit { private api = inject(ApiService); items = signal<any[]>([]); stage = STAGE_KEY; async ngOnInit() { this.items.set((await this.api.get('/mentor/students')).items); } }
