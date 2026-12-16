import { Schema, model } from 'mongoose';
import { oid, S, SR, T } from './_helpers';

// Paid from the wallet at booking time, so a booking is CONFIRMED at once. Only the admin cancels (with a refund).
export const EntertainmentBooking = model('EntertainmentBooking', new Schema({
  bookingNo: { ...SR, unique: true }, member: oid('User', true), entertainment: oid('Entertainment', true),
  qty: { type: Number, min: 1, default: 1 },
  subtotal: { type: Number, default: 0 }, discount: { type: Number, default: 0 }, fee: { type: Number, default: 0 }, amount: { type: Number, default: 0 }, // amount = subtotal - discount + fee (what the member paid)
  fromBenefit: { type: Number, default: 0 }, fromCash: { type: Number, default: 0 }, cashback: { type: Number, default: 0 },
  memberCoupon: oid('MemberCoupon'), couponCode: S,
  snapshot: { title: String, eventDate: Date, eventTime: String, venue: String, price: Number, category: String }, // what was booked, even if the listing changes later
  status: { type: String, enum: ['CONFIRMED', 'CANCELLED'], default: 'CONFIRMED', index: true }, adminNote: S, cancelledAt: Date,
}, T));
