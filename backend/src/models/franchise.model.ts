import { Schema, model } from 'mongoose';
import { oid, S, SR, T } from './_helpers';

// A franchise partner is a sub-admin with its own login (User role FRANCHISE). Members who join with its code are its members; it earns `royaltyPercent` (set by the admin) of their wallet top-ups into its own wallet.
// From that commission the partner may pay the member who directly referred a new member: `referralPercent` (set by the partner, never above the commission %).
export const FranchisePartner = model('FranchisePartner', new Schema({
  code: { ...SR, unique: true }, name: SR, ownerName: S, phone: S, email: { ...S, lowercase: true }, city: S, state: S, address: S,
  status: { type: String, enum: ['PENDING', 'ACTIVE', 'SUSPENDED'], default: 'PENDING', index: true },
  user: oid('User'), pincodes: [String], // pin codes this partner serves: enquiries from them are assigned to the partner
   royaltyPercent: { type: Number, min: 0, max: 100, default: 10 }, referralPercent: { type: Number, min: 0, max: 100, default: 0 }, revenue: { type: Number, min: 0, default: 0 }, notes: S, approvedAt: Date,
}, T));
