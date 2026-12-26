import { Router, Response } from 'express';
import path from 'path';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { franchiseNumbers } from '../../services/franchise';
import { User, Payment, Membership, Wallet, WalletTxn, Referral, FranchisePartner, Withdrawal, Enquiry, Question, Consultation, Subscription, JobSupport } from '../../models';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { maskAadhaar } from '../../services/aadhaar';
import { membershipView } from '../../services/membership';
import { PRIVATE_DIR } from '../../config/storage';

const r = Router(); r.use(authenticate, requireRole('ADMIN'));
const oid = (id: string) => { if (!isValidObjectId(id)) throw new HttpError(400, 'Invalid id'); return id; };
const esc = (s: string) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const csv = (res: Response, name: string, head: string[], rows: any[][]) => {
  const cell = (v: any) => { const t = v == null ? '' : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  res.type('text/csv').set('Content-Disposition', `attachment; filename="${name}"`).send('\ufeff' + [head, ...rows].map((x) => x.map(cell).join(',')).join('\n'));
};
const paging = (q: any, max = 100) => { const limit = Math.min(max, Math.max(1, +q.limit || 20)), page = Math.max(1, +q.page || 1); return { limit, page, skip: (page - 1) * limit }; };

// ---- Dashboard
r.get('/dashboard', wrap(async (_req, res) => {
  const [students, mentors, unassigned, pendingTopups, wallets, referrals, rewarded, withdrawalsPending, fp, topups, enqTotal, enqNew, qPending, qTotal, consBooked, consDone, subsActive, jobOpen, revenue]: any[] = await Promise.all([
    User.countDocuments({ role: 'MEMBER', deletedAt: null }), User.countDocuments({ role: 'MENTOR', deletedAt: null }), User.countDocuments({ role: 'MEMBER', deletedAt: null, mentor: null }), Payment.countDocuments({ status: 'UNDER_REVIEW' }),
    Wallet.aggregate([{ $group: { _id: null, balance: { $sum: '$balance' } } }]), Referral.countDocuments({}), Referral.countDocuments({ status: 'REWARDED' }), Withdrawal.countDocuments({ status: 'PENDING' }), FranchisePartner.find({}).lean(),
    Payment.aggregate([{ $match: { status: 'APPROVED', purpose: 'WALLET_TOPUP' } }, { $group: { _id: null, t: { $sum: '$amount' } } }]), Enquiry.countDocuments({}), Enquiry.countDocuments({ status: 'NEW' }),
    Question.countDocuments({ status: 'PENDING' }), Question.countDocuments({}), Consultation.countDocuments({ status: 'BOOKED' }), Consultation.countDocuments({ status: 'COMPLETED' }), Subscription.countDocuments({ endsAt: { $gt: new Date() } }), JobSupport.countDocuments({ status: { $in: ['OPEN', 'IN_PROGRESS'] } }),
    WalletTxn.aggregate([{ $match: { direction: 'DEBIT', type: { $in: ['GUIDE_QUESTION', 'GUIDE_CONSULT', 'GUIDE_MONTHLY', 'GUIDE_JOB'] } } }, { $group: { _id: '$type', t: { $sum: '$amount' } } }]),
  ]);
  const f = fp as any[]; const fnums: any = await franchiseNumbers(f); const fsum = (k: string) => Math.round(Object.values(fnums).reduce((a: number, x: any) => a + (x[k] || 0), 0) * 100) / 100;
  const earn = (t: string) => (revenue as any[]).find((x) => x._id === t)?.t || 0; const sales = Math.round((revenue as any[]).reduce((a, x) => a + x.t, 0) * 100) / 100;
  res.json({ students, mentors, unassigned, pendingTopups, withdrawalsPending, referrals, referralsRewarded: rewarded, walletTotal: wallets[0]?.balance || 0, topups: topups[0]?.t || 0, enquiries: { total: enqTotal, new: enqNew },
    questions: { pending: qPending, total: qTotal }, consultations: { booked: consBooked, completed: consDone }, subscriptions: subsActive, jobSupportOpen: jobOpen, sales: { total: sales, questions: earn('GUIDE_QUESTION'), consultations: earn('GUIDE_CONSULT'), monthly: earn('GUIDE_MONTHLY'), job: earn('GUIDE_JOB') },
    franchises: { total: f.length, active: f.filter((x) => x.status === 'ACTIVE').length, pending: f.filter((x) => x.status === 'PENDING').length, business: fsum('business'), commission: fsum('earned'), members: fsum('members'), walletTotal: fsum('wallet') } });
}));

// ---- Members: search + filters + pagination
async function memberQuery(q: any) {
  const filter: any = { role: 'MEMBER', deletedAt: null };
  if (q.status === 'SUSPENDED') filter.status = 'SUSPENDED';
  const s = String(q.q || '').trim();
  if (s) {
    const rx = new RegExp(esc(s), 'i'); const byId: any[] = await Membership.find({ membershipId: rx }).select('user').lean();
    filter.$or = [{ firstName: rx }, { lastName: rx }, { phone: rx }, { email: rx }, { pin: rx }, { city: rx }, { _id: { $in: byId.map((m) => m.user) } }];
  }
  return filter;
}
const memberRow = (u: any, m: any) => { const v = membershipView(m); return { _id: u._id, name: [u.firstName, u.lastName].filter(Boolean).join(' '), phone: u.phone, email: u.email, city: u.city, state: u.state, district: u.district, pin: u.pin,
  status: u.status, membershipStatus: v.status, tier: v.tier, membershipId: m?.membershipId, planName: v.planName, lifetime: v.lifetime, validUntil: v.validUntil, createdAt: u.createdAt, hasPhoto: !!u.photoKey }; };
r.get('/members', wrap(async (req, res) => {
  const { limit, page, skip } = paging(req.query); const filter = await memberQuery(req.query);
  const [rows, total]: any[] = await Promise.all([User.find(filter).sort('-createdAt').skip(skip).limit(limit).lean(), User.countDocuments(filter)]);
  const ms: any[] = await Membership.find({ user: { $in: rows.map((u: any) => u._id) } }).lean();
  let items = rows.map((u: any) => memberRow(u, ms.find((m) => String(m.user) === String(u._id))));
  if (req.query.membership) items = items.filter((i: any) => i.membershipStatus === req.query.membership); // filtered after paging: fine for an admin list
  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
}));
r.get('/members/export.csv', wrap(async (req, res) => {
  const rows: any[] = await User.find(await memberQuery(req.query)).sort('-createdAt').limit(20000).lean(); const ms: any[] = await Membership.find({ user: { $in: rows.map((u) => u._id) } }).lean();
  csv(res, 'members.csv', ['Name', 'Mobile', 'Email', 'City', 'State', 'PIN', 'Account', 'Membership', 'Member ID', 'Plan', 'Valid until', 'Registered'],
    rows.map((u) => { const i = memberRow(u, ms.find((m) => String(m.user) === String(u._id))); return [i.name, i.phone, i.email, i.city, i.state, i.pin, i.status, i.membershipStatus, i.membershipId, i.planName, i.lifetime ? 'Lifetime' : i.validUntil ? new Date(i.validUntil).toISOString().slice(0, 10) : '', new Date(i.createdAt).toISOString().slice(0, 10)]; }));
}));
r.get('/members/:id', wrap(async (req, res) => {
  const u: any = await User.findOne({ _id: oid(req.params.id), role: 'MEMBER' }).lean(); if (!u) throw new HttpError(404, 'Member not found');
  const m: any = await Membership.findOne({ user: u._id }).lean(); const pays = await Payment.find({ user: u._id }).sort('-createdAt').select('-proofKey').lean();
  res.json({ ...memberRow(u, m), address: u.address, aadhaarMasked: maskAadhaar(u.aadhaarLast4), startsAt: m?.startsAt, payments: pays }); // full Aadhaar is never exposed, even to admins
}));
r.get('/members/:id/photo', wrap(async (req, res) => {
  const u: any = await User.findOne({ _id: oid(req.params.id), role: 'MEMBER' }).select('photoKey'); if (!u?.photoKey) throw new HttpError(404, 'No photo');
  res.sendFile(path.join(PRIVATE_DIR, path.basename(u.photoKey)));
}));
r.put('/members/:id/status', validate(z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']) })), wrap(async (req, res) => {
  const u = await User.findOneAndUpdate({ _id: oid(req.params.id), role: 'MEMBER' }, { status: req.body.status }, { new: true }); if (!u) throw new HttpError(404, 'Member not found'); res.json({ status: u.status });
}));

// ---- Payments: filters, pagination, CSV
const payFilter = (q: any) => { const f: any = {}; for (const k of ['status', 'purpose', 'method']) if (q[k]) f[k] = String(q[k]); return f; };
r.get('/payments', wrap(async (req, res) => {
  const { limit, page, skip } = paging(req.query); const f = payFilter(req.query);
  const [items, total]: any[] = await Promise.all([Payment.find(f).sort('-createdAt').skip(skip).limit(limit).populate('user', 'firstName lastName email phone').populate('plan', 'name kind').lean(), Payment.countDocuments(f)]);
  res.json({ items: items.map((p: any) => ({ ...p, hasProof: !!p.proofKey, proofKey: undefined })), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
}));
r.get('/payments/export.csv', wrap(async (req, res) => {
  const items: any[] = await Payment.find(payFilter(req.query)).sort('-createdAt').limit(20000).populate('user', 'firstName lastName phone email').populate('plan', 'name').lean();
  csv(res, 'payments.csv', ['Date', 'Purpose', 'Plan', 'Amount (INR)', 'Status', 'Method', 'Transaction / Order ID', 'Gateway payment ID', 'Name', 'Mobile', 'Email'],
    items.map((p) => [new Date(p.createdAt).toISOString().slice(0, 16).replace('T', ' '), p.purpose, p.plan?.name, p.amount, p.status, p.method, p.transactionId, p.gatewayPaymentId, [p.user?.firstName, p.user?.lastName].filter(Boolean).join(' '), p.user?.phone, p.user?.email]));
}));
export default r;
