import { Schema, model } from 'mongoose';
import { S, SR, T } from './_helpers';

// Plans are created and priced by the admin. BASIC = free (everyone). PRIME = the member pays `price` from the wallet and gets `benefitAmount` as benefit credit.
export const MembershipPlan = model('MembershipPlan', new Schema({
  name: SR, tier: { type: String, enum: ['BASIC', 'PRIME'], default: 'PRIME' }, price: { type: Number, required: true, min: 0, default: 0 },
  benefitAmount: { type: Number, min: 0, default: 0 },          // benefit credit given when the plan is bought (e.g. pay 10,000, get 20,000)
  validityDays: { type: Number, min: 0, default: 365 },         // 0 = lifetime
  bookingCashbackPercent: { type: Number, min: 0, max: 100, default: 0 }, // % cashback to the wallet on every entertainment booking
  waiveBookingFee: { type: Boolean, default: false },           // no convenience fee on bookings
  description: S, perks: [String], popular: { type: Boolean, default: false }, active: { type: Boolean, default: true, index: true }, order: { type: Number, default: 0 },
}, T));
