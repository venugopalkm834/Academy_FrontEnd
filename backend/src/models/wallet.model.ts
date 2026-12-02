import { Schema, model } from 'mongoose';
import { oid, S, T } from './_helpers';

// One wallet per member. The balance only changes through services/wallet.ts (atomic), never by saving this document directly.
export const Wallet = model('Wallet', new Schema({ user: { ...oid('User', true), unique: true }, balance: { type: Number, min: 0, default: 0 } }, T));

// Every rupee in or out of a wallet. `key` (optional) makes a credit idempotent: the same key can never be applied twice.
export const WalletTxn = model('WalletTxn', new Schema({
  user: oid('User', true), direction: { type: String, enum: ['CREDIT', 'DEBIT'], required: true },
  type: { type: String, enum: ['TOPUP', 'REFERRAL', 'COUPON', 'COUPON_REFUND', 'ADMIN'], required: true },
  amount: { type: Number, min: 0.01, required: true }, balanceAfter: { type: Number, min: 0, required: true }, note: S,
  key: { type: String, unique: true, sparse: true },
}, T));
