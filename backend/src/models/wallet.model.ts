import { Schema, model } from 'mongoose';
import { oid, S, T } from './_helpers';

// One wallet per member. `balance` is cash (top-ups, earnings); `benefit` is the TAC PRIME benefit credit (spendable on bookings and coupons, never withdrawable).
// Both change only through services/wallet.ts (atomic), never by saving this document directly.
export const Wallet = model('Wallet', new Schema({ user: { ...oid('User', true), unique: true }, balance: { type: Number, min: 0, default: 0 }, benefit: { type: Number, min: 0, default: 0 } }, T));

// Every rupee in or out of a wallet. `key` (optional) makes a credit idempotent: the same key can never be applied twice.
// `benefitPart` = how much of this amount moved on the benefit balance (the rest moved on cash).
export const WalletTxn = model('WalletTxn', new Schema({
  user: oid('User', true), direction: { type: String, enum: ['CREDIT', 'DEBIT'], required: true },
  type: { type: String, enum: ['TOPUP', 'REFERRAL', 'ADMIN', 'WITHDRAWAL', 'WITHDRAWAL_REFUND', 'PRIME', 'PRIME_BENEFIT', 'BOOKING', 'BOOKING_REFUND', 'COUPON_BUY', 'COUPON_SELL', 'CASHBACK', 'FRANCHISE_COMMISSION', 'GUIDE_QUESTION', 'GUIDE_CONSULT', 'GUIDE_MONTHLY', 'GUIDE_JOB', 'GUIDE_REFUND', 'MENTOR_EARNING'], required: true },
  amount: { type: Number, min: 0.01, required: true }, benefitPart: { type: Number, min: 0, default: 0 }, balanceAfter: { type: Number, min: 0, required: true }, note: S,
  key: { type: String, unique: true, sparse: true },
}, T));

// A member asks to take earnings out of the wallet. The money is held (debited) at once; the admin pays it by bank / UPI and marks it PAID, or REJECTS it and the money returns.
export const Withdrawal = model('Withdrawal', new Schema({
  user: oid('User', true), amount: { type: Number, min: 1, required: true },
  status: { type: String, enum: ['PENDING', 'PAID', 'REJECTED'], default: 'PENDING', index: true },
  bank: { accountName: S, bankName: S, accountNumber: S, ifsc: S, upiId: S }, // copy of the member's details at the time of the request
  utr: S, adminNote: S, reviewedAt: Date, reviewedBy: oid('User'),
}, T));
