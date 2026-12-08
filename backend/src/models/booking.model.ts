import { Schema, model } from 'mongoose';
import { S, SR, oid, soft, T } from './_helpers';

// A member books an offer / course / shopping item / tour package. The money is taken from the wallet when booking and the admin then confirms or cancels (cancel = refund).
export const OfferBooking = model('OfferBooking', new Schema({
  bookingNo: { ...SR, unique: true }, user: oid('User', true), offer: oid('ClubOffer', true),
  title: SR, brand: S, category: S, unitPrice: { type: Number, min: 0, required: true }, qty: { type: Number, min: 1, required: true }, amount: { type: Number, min: 0, required: true },
  note: S, // member's message (preferred date, size, number of people…)
  status: { type: String, enum: ['PENDING', 'CONFIRMED', 'CANCELLED'], default: 'PENDING', index: true },
  adminNote: S, confirmedAt: Date, cancelledAt: Date,
}, T));

// "Task & Earn": the admin adds tasks (refer 10 people and win a Goa trip; refer and buy a course, get 10% back…). A member claims a finished task and the admin approves it.
export const Task = model('Task', new Schema({
  title: SR, description: S, imageUrl: S, terms: S,
  rewardText: S, // what the member wins, e.g. "Free Goa trip" or "10% reward"
  rewardAmount: { type: Number, min: 0, default: 0 }, // optional wallet money paid on approval
  kind: { type: String, enum: ['REFERRALS', 'MANUAL'], default: 'REFERRALS' }, // REFERRALS: progress is counted automatically. MANUAL: the member describes what they did and the admin checks it.
  target: { type: Number, min: 1, default: 1 }, countOn: { type: String, enum: ['MEMBER', 'REGISTERED'], default: 'MEMBER' }, // REFERRALS: friends who became active members / friends who only registered
  startsAt: Date, expiresAt: Date, order: { type: Number, default: 0 }, active: { type: Boolean, default: true, index: true }, ...soft,
}, T));
export const TaskClaim = model('TaskClaim', new Schema({
  user: oid('User', true), task: oid('Task', true), status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING', index: true },
  note: S, adminNote: S, progress: { type: Number, default: 0 }, reviewedAt: Date,
  claimKey: { type: String, unique: true, sparse: true }, // held while PENDING / APPROVED so a task is claimed once; released on rejection so the member can try again
}, T));
