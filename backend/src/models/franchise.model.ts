import { Schema, model } from 'mongoose';
import { S, SR, T } from './_helpers';

// Franchise partners are managed by the admin only (no partner login). Revenue is entered by the admin; royalty = revenue x royalty %.
export const FranchisePartner = model('FranchisePartner', new Schema({
  code: { ...SR, unique: true }, name: SR, ownerName: S, phone: S, email: { ...S, lowercase: true }, city: S, state: S, address: S,
  status: { type: String, enum: ['PENDING', 'ACTIVE', 'SUSPENDED'], default: 'PENDING', index: true },
  royaltyPercent: { type: Number, min: 0, max: 100, default: 10 }, revenue: { type: Number, min: 0, default: 0 }, notes: S, approvedAt: Date,
}, T));
