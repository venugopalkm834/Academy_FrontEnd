import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { User, Membership, Payment, WalletTxn, Withdrawal, FranchisePartner, Enquiry, ENQUIRY_STATUS, Consultation } from '../../models';
import { mobileField } from '../../services/mobile';
import { ensureReferralCode } from '../../services/referral';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { getSettings } from '../../services/settings';
import { round2 } from '../../services/wallet';
import { franchiseNumbers, referralPaid } from '../../services/franchise';
import { mountPayout } from '../../services/payout';

// The franchise partner's own panel (a sub-admin): its dashboard, members, earnings, referral %, bank details and withdrawals.
const r = Router(); r.use(authenticate, requireRole('FRANCHISE'));
const bankSchema = z.object({ accountName: z.string().trim().min(2).max(80), bankName: z.string().trim().min(2).max(80), accountNumber: z.string().trim().regex(/^\d{6,20}$/, 'Enter a valid account number'),
  ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code (e.g. SBIN0001234)'), upiId: z.string().trim().max(60).optional() });

async function me(req: any, mustBeActive = true): Promise<any> {
  const f: any = await FranchisePartner.findOne({ user: req.user!.id }).lean();
  if (!f) throw new HttpError(404, 'Your franchise record was not found. Please contact the admin.');
  if (mustBeActive && f.status !== 'ACTIVE') throw new HttpError(403, 'Your franchise is not active right now. Please contact the admin.');
  return f;
}

r.get('/dashboard', wrap(async (req, res) => {
  const f = await me(req, false); const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0); const week = new Date(Date.now() - 7 * 864e5);
  const studentIds = (await User.find({ franchise: f._id, role: 'MEMBER' }).select('_id').lean()).map((u: any) => u._id);
  const [nums, paid, recent, enq, joinedMonth, sessions, series]: any[] = await Promise.all([franchiseNumbers([f]), referralPaid(f._id),
    WalletTxn.find({ user: req.user!.id, type: 'FRANCHISE_COMMISSION' }).sort('-createdAt').limit(8).select('amount note createdAt').lean(),
    Enquiry.find({ franchise: f._id }).select('pincode status createdAt').lean(), User.countDocuments({ franchise: f._id, role: 'MEMBER', createdAt: { $gte: month } }),
    Consultation.find({ student: { $in: studentIds } }).sort('-slot').limit(4).populate('student', 'firstName lastName').lean(), commissionSeries(req.user!.id, f._id)]);
  const n = nums[String(f._id)]; const byPin = new Map<string, any>();
  for (const e of enq as any[]) { const k = e.pincode || 'Other'; const x = byPin.get(k) || { pincode: k, leads: 0, admissions: 0, fresh: 0 }; x.leads++; if (e.status === 'JOINED') x.admissions++; if (e.status === 'NEW') x.fresh++; byPin.set(k, x); }
  res.json({ partner: { name: f.name, ownerName: f.ownerName, code: f.code, status: f.status, city: f.city, state: f.state, pincodes: f.pincodes || [], commissionPercent: f.royaltyPercent, referralPercent: Math.min(f.referralPercent || 0, f.royaltyPercent || 0) }, ...n, referralPaid: paid, recent,
    leads: { total: enq.length, thisWeek: (enq as any[]).filter((e) => new Date(e.createdAt) >= week).length, fresh: (enq as any[]).filter((e) => e.status === 'NEW').length },
    admissions: { total: n.members, thisMonth: joinedMonth }, pincodes: [...byPin.values()].sort((x, y) => y.leads - x.leads).map((x) => ({ ...x, status: x.fresh > 0 ? 'FOLLOW_UP' : 'ACTIVE' })),
    sessions: (sessions as any[]).map((i) => ({ id: i._id, student: [i.student?.firstName, i.student?.lastName].filter(Boolean).join(' '), minutes: i.minutes, slot: i.slot, status: i.status })), series });
}));
// Commission credited to the partner's wallet in each of the last 6 months, and the business (top-ups) of its students in the same months.
async function commissionSeries(userId: any, partnerId: any) {
  const now = new Date(); const start = new Date(now.getFullYear(), now.getMonth() - 5, 1); const ids = (await User.find({ franchise: partnerId, role: 'MEMBER' }).select('_id').lean()).map((u: any) => u._id);
  const [com, biz]: any[] = await Promise.all([WalletTxn.aggregate([{ $match: { user: new mongoose.Types.ObjectId(String(userId)), type: 'FRANCHISE_COMMISSION', direction: 'CREDIT', createdAt: { $gte: start } } }, { $group: { _id: { y: { $year: '$createdAt' }, m: { $month: '$createdAt' } }, t: { $sum: '$amount' } } }]),
    Payment.aggregate([{ $match: { user: { $in: ids }, status: 'APPROVED', purpose: 'WALLET_TOPUP', createdAt: { $gte: start } } }, { $group: { _id: { y: { $year: '$createdAt' }, m: { $month: '$createdAt' } }, t: { $sum: '$amount' } } }])]);
  return Array.from({ length: 6 }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1); const k = (x: any) => x._id.y === d.getFullYear() && x._id.m === d.getMonth() + 1;
    return { label: d.toLocaleString('en-IN', { month: 'short' }), earned: round2(com.find(k)?.t || 0), business: round2(biz.find(k)?.t || 0) }; });
}
const studentRow = (u: any, tops: any[]) => { const t = tops.find((x) => String(x._id) === String(u._id));
  return { id: u._id, name: `${u.firstName} ${u.lastName || ''}`.trim(), phone: u.phone, city: u.city, pin: u.pin, joinedAt: u.createdAt, topups: round2(t?.t || 0), topupCount: t?.n || 0, goal: u.goal?.title || '', stage: u.goal?.stage || 'ENQUIRED', mentor: u.mentor ? 'Assigned' : '' }; };
r.get('/members', wrap(async (req, res) => {
  const f = await me(req); const users: any[] = await User.find({ franchise: f._id, role: 'MEMBER', deletedAt: null }).sort('-createdAt').limit(500).select('firstName lastName phone city pin createdAt goal mentor').lean(); const ids = users.map((u) => u._id);
  const tops: any[] = await Payment.aggregate([{ $match: { user: { $in: ids }, status: 'APPROVED', purpose: 'WALLET_TOPUP' } }, { $group: { _id: '$user', t: { $sum: '$amount' }, n: { $sum: 1 } } }]);
  res.json({ items: users.map((u) => studentRow(u, tops)) });
}));

// ---- Enquiry leads from the landing page for the pin codes this partner serves
r.get('/leads', wrap(async (req, res) => {
  const f = await me(req, false); const q: any = { franchise: f._id }; if (req.query.pincode) q.pincode = String(req.query.pincode); if (req.query.status) q.status = String(req.query.status);
  const items: any[] = await Enquiry.find(q).sort('-createdAt').limit(300).lean();
  res.json({ pincodes: f.pincodes || [], items: items.map((e) => ({ id: e._id, name: e.name, mobile: e.mobile, pincode: e.pincode, goal: e.goal, status: e.status, note: e.note, createdAt: e.createdAt })) });
}));
r.put('/leads/:id', validate(z.object({ status: z.enum(ENQUIRY_STATUS).optional(), note: z.string().trim().max(500).optional() })), wrap(async (req, res) => {
  const f = await me(req); if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Lead not found');
  const e = await Enquiry.findOneAndUpdate({ _id: req.params.id, franchise: f._id }, req.body, { new: true }); if (!e) throw new HttpError(404, 'Lead not found'); res.json({ message: 'Saved' });
}));

// ---- New student: the partner registers a student (with a first password). The admin then assigns a mentor.
r.post('/students', validate(z.object({ name: z.string().trim().min(2).max(80), mobile: mobileField, email: z.string().trim().email().or(z.literal('')).optional(), pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a 6-digit pincode').or(z.literal('')).optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').max(60) })), wrap(async (req, res) => {
  const f = await me(req); const b = req.body; const email = (b.email || `${b.mobile}@students.invalid`).toLowerCase();
  if (await User.exists({ $or: [{ phone: b.mobile }, { email }] })) throw new HttpError(409, 'A student with this mobile number or email already exists.');
  const [first, ...rest] = b.name.split(/\s+/);
  const u: any = await User.create({ role: 'MEMBER', firstName: first, lastName: rest.join(' '), phone: b.mobile, email, pin: b.pincode || '', franchise: f._id, status: 'ACTIVE', emailVerified: !b.email, passwordHash: await bcrypt.hash(b.password, 12), acceptedTermsAt: new Date() });
  await Membership.create({ user: u._id, status: 'NONE' }); await ensureReferralCode(u._id);
  await Enquiry.updateMany({ franchise: f._id, mobile: b.mobile }, { status: 'JOINED', user: u._id });
  res.status(201).json({ message: `${b.name} is registered. Share the mobile number and password with the student so they can log in. The admin will assign a mentor.` });
}));
r.put('/referral-percent', validate(z.object({ percent: z.coerce.number().min(0).max(100) })), wrap(async (req, res) => {
  const f = await me(req); const p = round2(req.body.percent);
  if (p > (f.royaltyPercent || 0)) throw new HttpError(400, `The referral reward is paid out of your commission, so it cannot be more than your commission (${f.royaltyPercent}%).`);
  await FranchisePartner.updateOne({ _id: f._id }, { referralPercent: p });
  res.json({ message: p > 0 ? `Done. A member who directly invites a new member now earns ${p}% of the new member's first top-up, paid from your commission.` : 'Direct referral reward switched off.', percent: p });
}));
mountPayout(r, (req, strict) => me(req, strict));
export default r;
