import { Schema, model } from 'mongoose';
import { oid, S, SR, T } from './_helpers';

// Manual UPI / bank payment or an online gateway payment. Never trusted until the gateway confirms it or an admin approves it.
export const Payment = model('Payment', new Schema({
  user: oid('User', true), purpose: { type: String, enum: ['MEMBERSHIP', 'ENTERTAINMENT', 'WALLET_TOPUP'], required: true, index: true }, entertainmentBooking: oid('EntertainmentBooking'), plan: oid('MembershipPlan'),
  method: { type: String, enum: ['MANUAL', 'GATEWAY'], default: 'MANUAL' },
  gatewayOrderId: { type: String, unique: true, sparse: true }, gatewayPaymentId: { type: String, unique: true, sparse: true }, // unique = a payment can only be processed once
  paidAt: Date,
  amount: { type: Number, required: true, min: 0 }, transactionId: { ...SR, uppercase: true, unique: true }, proofKey: S, // proof is a private file
  status: { type: String, enum: ['CREATED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'FAILED', 'REFUNDED'], default: 'UNDER_REVIEW', index: true },
  reviewedBy: oid('User'), reviewedAt: Date, rejectionReason: S,
}, T));
