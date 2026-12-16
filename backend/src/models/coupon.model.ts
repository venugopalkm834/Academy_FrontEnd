import { Schema, model } from 'mongoose';
import { oid, S, SR, T, soft } from './_helpers';

// Coupons the admin publishes. A member "redeems" (claims) one into My Coupons, uses it on an entertainment booking, or sells it back to the club for cash.
export const Coupon = model('Coupon', new Schema({
  code: { ...SR, uppercase: true, unique: true }, title: SR, description: S, category: { type: String, enum: ['TOURS','DINEOUT','RESORT','TREKKING','FAMILY_TOUR','SHOPPING','ENTERTAINMENT','OTHER'], default: 'OTHER', index: true },
  sellApproval: { type: Boolean, default: false }, // false = the member sells with one tap and the money reaches the wallet at once; true = the admin must approve first
  sellEnabled: { type: Boolean, default: true }, // admin switch: members may sell this coupon back for wallet credit
  type: { type: String, enum: ['FLAT', 'PERCENT'], default: 'FLAT' }, value: { type: Number, required: true, min: 0 }, maxDiscount: { type: Number, min: 0, default: 0 }, // maxDiscount only for PERCENT, 0 = no cap
  minSpend: { type: Number, min: 0, default: 0 }, primeOnly: { type: Boolean, default: false },
  claimCost: { type: Number, min: 0, default: 0 },   // wallet money the member pays to claim it (0 = free)
  sellPrice: { type: Number, min: 0, default: 0 },   // cash the club pays when the member sells it back (0 = cannot be sold)
  stock: { type: Number, min: 0, default: 0 }, claimed: { type: Number, min: 0, default: 0 }, perMemberLimit: { type: Number, min: 1, default: 1 }, // stock 0 = unlimited
  validTill: Date, active: { type: Boolean, default: true, index: true }, order: { type: Number, default: 0 }, ...soft,
}, T));

// A coupon a member holds. ACTIVE -> USED (on a booking) | SELL_PENDING -> SOLD (admin bought it back) or back to ACTIVE (admin declined / member withdrew).
export const MemberCoupon = model('MemberCoupon', new Schema({
  user: oid('User', true), coupon: oid('Coupon', true), code: SR, title: S,
  category: S, sellApproval: Boolean, type: { type: String, enum: ['FLAT', 'PERCENT'] }, value: Number, maxDiscount: Number, minSpend: Number, sellPrice: Number, validTill: Date, // copied when claimed
  status: { type: String, enum: ['ACTIVE', 'USED', 'SELL_PENDING', 'SOLD'], default: 'ACTIVE', index: true },
  paidCost: { type: Number, default: 0 }, sellRequestedAt: Date, soldAt: Date, adminNote: S, usedOn: oid('EntertainmentBooking'),
}, T));
