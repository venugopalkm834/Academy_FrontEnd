import { Schema, model } from 'mongoose';
import { oid, S, SR, T } from './_helpers';

// A free enquiry from the landing page (student), a "Become a Mentor" request or a franchise request. It is assigned to the franchise partner that serves the pin code.
export const ENQUIRY_STATUS = ['NEW', 'CONTACTED', 'FOLLOW_UP', 'JOINED', 'CLOSED'] as const;
export const Enquiry = model('Enquiry', new Schema({
  name: SR, mobile: SR, pincode: S, qualification: S, goal: S, type: { type: String, enum: ['STUDENT', 'MENTOR', 'FRANCHISE'], default: 'STUDENT', index: true }, source: { ...S, default: 'WEBSITE' },
  franchise: oid('FranchisePartner'), status: { type: String, enum: ENQUIRY_STATUS, default: 'NEW', index: true }, note: S, user: oid('User'),
}, T));

// One step of a student's career roadmap ("My Next Step"). The mentor writes and updates them.
export const STEP_STATUS = ['COMPLETED', 'IN_PROGRESS', 'UPCOMING'] as const;
export const Step = model('Step', new Schema({ student: oid('User', true), mentor: oid('User'), title: SR, detail: S, status: { type: String, enum: STEP_STATUS, default: 'UPCOMING' }, order: { type: Number, default: 0 } }, T).index({ student: 1, order: 1 }));

// "Ask Question": the student pays per question from the wallet, the assigned mentor answers in writing and earns the mentor share.
export const Question = model('Question', new Schema({
  student: oid('User', true), mentor: oid('User', true), text: SR, answer: S, status: { type: String, enum: ['PENDING', 'ANSWERED', 'REFUNDED'], default: 'PENDING', index: true },
  price: { type: Number, min: 0, default: 0 }, mentorShare: { type: Number, min: 0, default: 0 }, answeredAt: Date,
}, T));

// "Book Consultation": a paid 15 or 30 minute session. The mentor adds the meeting link; when the session is done the mentor earns the share.
export const Consultation = model('Consultation', new Schema({
  student: oid('User', true), mentor: oid('User', true), minutes: { type: Number, enum: [15, 30], required: true }, price: { type: Number, min: 0, default: 0 }, slot: { type: Date, required: true },
  topic: S, link: S, status: { type: String, enum: ['BOOKED', 'COMPLETED', 'CANCELLED'], default: 'BOOKED', index: true }, mentorShare: { type: Number, min: 0, default: 0 }, cancelledBy: S,
}, T).index({ mentor: 1, slot: 1 }, { unique: true, partialFilterExpression: { status: { $in: ['BOOKED', 'COMPLETED'] } } })); // a mentor cannot be booked twice for the same time

// "Monthly Full Guidance": paid for a period (30 days by default). The mentor earns the share when it is bought.
export const Subscription = model('Subscription', new Schema({
  student: oid('User', true), mentor: oid('User', true), price: { type: Number, min: 0, default: 0 }, startsAt: { type: Date, required: true }, endsAt: { type: Date, required: true, index: true },
  nextCheckIn: Date, mentorShare: { type: Number, min: 0, default: 0 },
}, T));

// "Job / Settle Support": the student asks for help getting a job or settling. The mentor works on it and marks it done.
export const JobSupport = model('JobSupport', new Schema({
  student: oid('User', true), mentor: oid('User'), note: S, reply: S, price: { type: Number, min: 0, default: 0 }, mentorShare: { type: Number, min: 0, default: 0 },
  status: { type: String, enum: ['OPEN', 'IN_PROGRESS', 'DONE', 'CANCELLED'], default: 'OPEN', index: true },
}, T));
