import { Schema, model } from 'mongoose';
import { S, SR, soft, T } from './_helpers';

export const OFFER_CATEGORIES = [
  { value: 'COURSES', label: 'Courses', icon: '📚' }, { value: 'SHOPPING', label: 'Shopping', icon: '🛍️' },
  { value: 'TOUR', label: 'Tour Package', icon: '🧳' }, { value: 'EVENTS', label: 'Events', icon: '🎟️' }, { value: 'OTHER', label: 'Other', icon: '✨' },
];
export const OFFER_CATEGORY_KEYS = OFFER_CATEGORIES.map((c) => c.value);

// Offers & bookings: courses, shopping, tour packages and events the admin adds (any number). Members book them from the wallet.
export const ClubOffer = model('ClubOffer', new Schema({
  title: SR, brand: S, category: { type: String, enum: OFFER_CATEGORY_KEYS, default: 'OTHER', index: true }, description: S, imageUrl: S,
  discountText: S, // shown on the card, e.g. "Up to 30% OFF" or "Flat Rs. 500 off"
  code: { ...S, uppercase: true }, terms: S, linkUrl: S, // optional coupon code and website to use it on
  // Bookable item: price is per unit. price 0 = information only (code / link). minQty / minAmount / maxQty are the booking limits the admin sets.
  price: { type: Number, min: 0, default: 0 }, originalPrice: { type: Number, min: 0, default: 0 }, unitLabel: S, // e.g. "seat", "person", "course", "item"
  minQty: { type: Number, min: 1, default: 1 }, maxQty: { type: Number, min: 0, default: 0 }, minAmount: { type: Number, min: 0, default: 0 },
  stock: { type: Number, min: 0, default: 0 }, sold: { type: Number, min: 0, default: 0 },
  startsAt: Date, expiresAt: Date, order: { type: Number, default: 0 }, featured: { type: Boolean, default: false },
  active: { type: Boolean, default: true, index: true }, ...soft,
}, T));
