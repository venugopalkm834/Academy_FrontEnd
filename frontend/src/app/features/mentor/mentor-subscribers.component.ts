import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { TPipe } from '../../core/i18n/t.pipe';

@Component({
  selector: 'ac-mentor-subscribers', imports: [RouterLink, DatePipe, TPipe],
  template: `
<h1 class="page-title">🗓️ {{ 'm.monthlyStudents' | t }}</h1>
<div class="list">@for (s of items(); track s.id) { <a class="item" [routerLink]="['../students', s.id]"><div class="oh"><b>{{ s.name }}</b><small class="muted">{{ s.phone }}</small></div>
  <div class="small">{{ 'monthly.until' | t }}: {{ s.endsAt | date:'d MMM y' }}</div>@if (s.nextCheckIn) { <div class="small">📍 {{ 'monthly.nextCheck' | t }}: {{ s.nextCheckIn | date:'EEE, d MMM' }}</div> }</a> }
  @if (!items().length) { <p class="empty">{{ 'm.noSubs' | t }}</p> }</div>`,
})
export class MentorSubscribersComponent implements OnInit { private api = inject(ApiService); items = signal<any[]>([]); async ngOnInit() { this.items.set((await this.api.get('/mentor/subscribers')).items); } }
