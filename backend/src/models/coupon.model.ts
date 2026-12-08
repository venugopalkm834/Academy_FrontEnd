import { Schema, model } from 'mongoose';
import { oid, S, SR, soft, T } from './_helpers';

// "Pay & Get Discount Coupon": the admin defines coupons a member can buy from the wallet. Pay `price`, get a coupon worth `value`.
export const CouponPlan = model('CouponPlan', new Schema({
  title: SR, brand: S, description: S, imageUrl: S, terms: S,
  price: { type: Number, min: 0, required: true },       // what the member pays (from the wallet)
  value: { type: Number, min: 0, required: true },       // what the coupon is worth, e.g. Rs. 500 off
  validityDays: { type: Number, min: 1, default: 30 },   // how long the coupon works after purchase
  stock: { type: Number, min: 0, default: 0 }, sold: { type: Number, min: 0, default: 0 }, // stock 0 = unlimited
  startsAt: Date, expiresAt: Date, order: { type: Number, default: 0 }, active: { type: Boolean, default: true, index: true }, ...soft,
}, T));

// A coupon a member has bought. The code is shown to the member and checked by the admin when it is used.
export const MemberCoupon = model('MemberCoupon', new Schema({
  user: oid('User', true), plan: oid('CouponPlan'), offer: oid('ClubOffer'), code: { ...SR, unique: true, uppercase: true },
  title: SR, brand: S, terms: S, price: { type: Number, min: 0 }, value: { type: Number, min: 0 }, expiresAt: { type: Date, required: true, index: true },
  status: { type: String, enum: ['ACTIVE', 'USED', 'CANCELLED'], default: 'ACTIVE', index: true }, usedAt: Date, usedNote: S, cancelledAt: Date,
}, T));
