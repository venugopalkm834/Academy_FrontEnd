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
  topupMin: { type: Number, min: 1, default: 100 }, withdrawMin: { type: Number, min: 1, default: 100 }, referralPercent: { type: Number, min: 0, max: 100, default: 5 }, // % of the referred friend's FIRST wallet top-up, paid to the referrer once
  bookingFeePercent: { type: Number, min: 0, max: 50, default: 0 }, // convenience fee added to entertainment bookings (waived for plans with waiveBookingFee)
  franchiseRoyaltyPercent: { type: Number, min: 0, max: 100, default: 10 }, // default royalty for new franchise partners
  // Career guidance prices (Rs.) and the % of each payment the mentor keeps
  guideQuestionPrice: { type: Number, min: 0, default: 10 }, guideConsult15Price: { type: Number, min: 0, default: 99 }, guideConsult30Price: { type: Number, min: 0, default: 199 },
  guideMonthlyPrice: { type: Number, min: 0, default: 499 }, guideMonthlyDays: { type: Number, min: 1, max: 365, default: 30 }, guideJobPrice: { type: Number, min: 0, default: 0 },
  mentorShareQuestion: { type: Number, min: 0, max: 100, default: 70 }, mentorShareConsult: { type: Number, min: 0, max: 100, default: 70 }, mentorShareMonthly: { type: Number, min: 0, max: 100, default: 70 }, mentorShareJob: { type: Number, min: 0, max: 100, default: 70 },
  referralEnabled: { type: Boolean, default: true },
  site: { about: S, contactEmail: S, contactPhone: S, whatsapp: S, whatsappMessage: S, workingHours: S, address: S, tagline: S, social: { youtube: S, facebook: S, instagram: S, telegram: S, linkedin: S } },
}, T));
