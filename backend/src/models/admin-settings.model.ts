import { Schema, model } from 'mongoose';
import { S, T } from './_helpers';

export const AdminSettings = model('AdminSettings', new Schema({
  key: { type: String, default: 'global', unique: true },
  // When is payment required from members? NONE | REGISTRATION (membership fee)
  paymentRequiredAt: { type: String, enum: ['NONE', 'REGISTRATION'], default: 'NONE' },
  freeTrialDays: { type: Number, min: 0, default: 7 }, // free days from the member's registration
  membershipFee: { type: Number, min: 0, default: 999 }, membershipValidityDays: { type: Number, min: 1, default: 365 }, membershipBenefits: [String],
  emailFrom: S, notifyEmail: S, // sender address of automatic emails (e.g. info@academicclub.com) and where admin alerts are emailed
  upiId: S, upiQrUrl: S, showQr: { type: Boolean, default: true }, showBank: { type: Boolean, default: false },
  bank: { accountName: S, bankName: S, accountNumber: S, ifsc: S, branch: S }, paymentInstructions: S,
  requireAadhaar: { type: Boolean, default: true }, // collect Aadhaar at member registration
  statsMembersOverride: { type: Number, min: 0, default: 0 }, // landing-page number, 0 = use the real count
  // Wallet and direct referral (one level only: the person who invited you is rewarded, nobody above them)
  spinEnabled: { type: Boolean, default: true }, spinCost: { type: Number, min: 0, default: 100 }, // entry fee taken from the wallet for each spin
  spinPrizes: { type: [{ label: String, amount: { type: Number, min: 0 }, weight: { type: Number, min: 0 }, gift: Boolean, _id: false }], default: undefined }, // empty = the built-in defaults in services/spin.ts
  topupMin: { type: Number, min: 1, default: 100 }, withdrawMin: { type: Number, min: 1, default: 100 }, referralBookingPercent: { type: Number, min: 0, max: 100, default: 5 }, // % of a referred friend's confirmed booking paid to the referrer
  referralEnabled: { type: Boolean, default: true }, referralReward: { type: Number, min: 0, default: 100 },
  referralRewardOn: { type: String, enum: ['REGISTRATION', 'MEMBERSHIP'], default: 'MEMBERSHIP' }, // reward when the friend registers, or when the friend's membership is paid
  site: { about: S, contactEmail: S, contactPhone: S, whatsapp: S, whatsappMessage: S, workingHours: S, address: S, tagline: S, social: { youtube: S, facebook: S, instagram: S, telegram: S, linkedin: S } },
}, T));
