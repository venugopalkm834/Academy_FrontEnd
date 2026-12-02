import { Schema, model } from 'mongoose';
import { oid, T } from './_helpers';

// Direct referral, one level only: a member invited by `referrer` is `referred`. The referrer earns `reward` once; nobody further up is paid.
export const Referral = model('Referral', new Schema({
  referrer: oid('User', true), referred: { ...oid('User', true), unique: true },
  status: { type: String, enum: ['PENDING', 'REWARDED'], default: 'PENDING', index: true }, reward: { type: Number, min: 0, default: 0 }, rewardedAt: Date,
}, T));
