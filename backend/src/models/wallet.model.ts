import { Schema, model } from 'mongoose';
import { oid, S, T } from './_helpers';

// One wallet per member. The balance only changes through services/wallet.ts (atomic), never by saving this document directly.
export const Wallet = model('Wallet', new Schema({ user: { ...oid('User', true), unique: true }, balance: { type: Number, min: 0, default: 0 } }, T));

// Every rupee in or out of a wallet. `key` (optional) makes a credit idempotent: the same key can never be applied twice.
export const WalletTxn = model('WalletTxn', new Schema({
  user: oid('User', true), direction: { type: String, enum: ['CREDIT', 'DEBIT'], required: true },
  type: { type: String, enum: ['TOPUP', 'REFERRAL', 'COUPON', 'COUPON_REFUND', 'ADMIN', 'WITHDRAWAL', 'WITHDRAWAL_REFUND', 'SPIN', 'SPIN_REFUND', 'TASK', 'BOOKING', 'BOOKING_REFUND'], required: true },
  amount: { type: Number, min: 0.01, required: true }, balanceAfter: { type: Number, min: 0, required: true }, note: S,
  key: { type: String, unique: true, sparse: true },
}, T));

// A member asks to take referral income out of the wallet. The money is held (debited) at once; the admin pays it by bank / UPI and marks it PAID, or REJECTS it and the money returns.
export const Withdrawal = model('Withdrawal', new Schema({
  user: oid('User', true), amount: { type: Number, min: 1, required: true },
  status: { type: String, enum: ['PENDING', 'PAID', 'REJECTED'], default: 'PENDING', index: true },
  bank: { accountName: S, bankName: S, accountNumber: S, ifsc: S, upiId: S }, // copy of the member's details at the time of the request
  utr: S, adminNote: S, reviewedAt: Date, reviewedBy: oid('User'),
}, T));

// Spin & Win: one spin per member per day (IST). The unique (user, day) index is what stops a second spin, even with two taps at once.
export const SpinLog = model('SpinLog', new Schema({ user: oid('User', true), day: { type: String, required: true }, n: { type: Number, default: 1 }, amount: { type: Number, default: 0 }, label: S, gift: { type: Boolean, default: false }, giftStatus: { type: String, enum: ['PENDING', 'DELIVERED'], default: undefined }, adminNote: S, deliveredAt: Date }, T).index({ user: 1, day: 1, n: 1 }, { unique: true }));
