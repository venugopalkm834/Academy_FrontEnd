import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { homeFor } from '../../core/auth/auth.helpers';
import { EntertainmentSliderComponent } from '../../shared/components/entertainment-slider/entertainment-slider.component';

@Component({ selector: 'ac-home', imports: [RouterLink, EntertainmentSliderComponent], templateUrl: './home.component.html', styleUrl: './home.component.scss' })
export class HomeComponent {
  auth = inject(AuthService);
  home = homeFor;
  img = true; // hides the optional hero photo if public/hero.svg is missing
  tiles = [
    { ico: '👛', name: 'Wallet: top up & pay', bg: '#b9cdfa' }, { ico: '👑', name: 'TAC PRIME: pay 10,000 get 20,000 benefits', bg: '#fbd98a' },
    { ico: '🎭', name: 'Entertainment Bookings', bg: '#cfb6f2' }, { ico: '🎟️', name: 'Coupons: redeem or sell', bg: '#8ddbd8' },
  ];
  steps = [{ i: '📝', t: 'Join free', d: 'Register with your mobile number' }, { i: '👛', t: 'Top up your wallet', d: 'Pay once, use it for bookings and coupons' }, { i: '🎭', t: 'Book entertainment', d: 'Movies, concerts, theatre and sports' }, { i: '🎁', t: 'Refer & earn 10%', d: 'Earn when your friend makes a first top-up' }];
}
