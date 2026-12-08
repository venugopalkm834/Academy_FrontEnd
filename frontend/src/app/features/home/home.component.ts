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
    { ico: '🎓', name: 'Every Day Get Discounts on Courses', bg: '#b9cdfa' }, { ico: '🛍️', name: 'Shopping Discounts', bg: '#fbb6c2' },
    { ico: '🎟️', name: 'Event Tickets Discounts', bg: '#cfb6f2' }, { ico: '🧳', name: 'Tourism Packages Discounts', bg: '#8ddbd8' },
  ];
  steps = [{ i: '📝', t: 'Join free', d: 'Register with your mobile number' }, { i: '🏷', t: 'Learn & save', d: 'Offers on courses, shopping, events and tours' }, { i: '🎡', t: 'Spin & Win daily', d: 'One free spin every day, prize goes to your wallet' }, { i: '🎁', t: 'Refer friends', d: 'Share your code' }, { i: '👛', t: 'Earn', d: 'Referral and spin income goes to your wallet. Withdraw it to your bank.' }];
}
