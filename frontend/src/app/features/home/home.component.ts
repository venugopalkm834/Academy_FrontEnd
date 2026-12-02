import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { homeFor } from '../../core/auth/auth.helpers';
import { BannerSliderComponent } from '../../shared/components/banner-slider/banner-slider.component';
import { EntertainmentSliderComponent } from '../../shared/components/entertainment-slider/entertainment-slider.component';
import { StatCountersComponent } from '../../shared/components/stat-counters/stat-counters.component';

@Component({ selector: 'ac-home', imports: [RouterLink, StatCountersComponent, BannerSliderComponent, EntertainmentSliderComponent], templateUrl: './home.component.html', styleUrl: './home.component.scss' })
export class HomeComponent {
  auth = inject(AuthService);
  home = homeFor;
  img = true; // hides the optional hero photo if public/hero.svg is missing
  tiles = [
    { ico: '🎓', name: 'Every Week Get Discounts on Courses', bg: '#b9cdfa' }, { ico: '🛍️', name: 'Shopping Discounts', bg: '#fbb6c2' },
    { ico: '🎟️', name: 'Event Tickets Discounts', bg: '#cfb6f2' }, { ico: '🧳', name: 'Tourism Packages Discounts', bg: '#8ddbd8' },
  ];
  benefits = [{ i: '🏷', t: 'Exclusive Offers' }, { i: '👛', t: 'Wallet & Coupons' }, { i: '🎁', t: 'Refer & Earn' }, { i: '🪪', t: 'Digital ID Card' }];
}
