import { Router } from 'express';
import { isValidObjectId, Types } from 'mongoose';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User, Wallet, Enquiry, ENQUIRY_STATUS, Question, Consultation, Subscription, JobSupport, FranchisePartner } from '../../models';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { mobileField } from '../../services/mobile';
import { credit } from '../../services/wallet';
import { personName } from '../../services/guidance';
import { notifyUser } from '../../services/events';

// Admin side of career guidance: mentors (with logins), assigning a mentor to each student, enquiries, and an overview of every paid service.
const r = Router(); r.use(authenticate, requireRole('ADMIN'));
const oid = (id: string) => { if (!isValidObjectId(id)) throw new HttpError(400, 'Invalid id'); return id; };
const esc = (s: string) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const P = (u: any) => (u ? { id: u._id, name: personName(u), phone: u.phone } : null);

// ---- Mentors
const mentorBase = z.object({ name: z.string().trim().min(2).max(80), mobile: mobileField, email: z.string().trim().email().or(z.literal('')).optional(), title: z.string().trim().max(60).optional(), experience: z.string().trim().max(40).optional(),
  whatsapp: z.string().trim().max(15).optional(), bio: z.string().trim().max(400).optional(), city: z.string().trim().max(60).optional() });
const view = (u: any, n: any = {}) => ({ id: u._id, name: personName(u), phone: u.phone, email: u.email?.endsWith('.invalid') ? '' : u.email, city: u.city, status: u.status, title: u.mentorInfo?.title || '', experience: u.mentorInfo?.experience || '', whatsapp: u.mentorInfo?.whatsapp || '', bio: u.mentorInfo?.bio || '',
  students: n.students || 0, wallet: n.wallet || 0, createdAt: u.createdAt });
async function numbers(ids: any[]) {
  const [cnt, wal]: any[] = await Promise.all([User.aggregate([{ $match: { mentor: { $in: ids }, role: 'MEMBER', deletedAt: null } }, { $group: { _id: '$mentor', n: { $sum: 1 } } }]), Wallet.find({ user: { $in: ids } }).select('user balance').lean()]);
  const out: any = {}; for (const id of ids) out[String(id)] = { students: cnt.find((x: any) => String(x._id) === String(id))?.n || 0, wallet: wal.find((x: any) => String(x.user) === String(id))?.balance || 0 }; return out;
}
r.get('/mentors', wrap(async (_req, res) => { const items: any[] = await User.find({ role: 'MENTOR', deletedAt: null }).sort('-createdAt').lean(); const n = await numbers(items.map((u) => u._id)); res.json({ items: items.map((u) => view(u, n[String(u._id)])) }); }));
r.post('/mentors', validate(mentorBase.extend({ password: z.string().min(6, 'Password must be at least 6 characters').max(60) })), wrap(async (req, res) => {
  const { password, ...d } = req.body; if (await User.exists({ phone: d.mobile })) throw new HttpError(409, 'This mobile number already has an account.');
  const email = (d.email || `${d.mobile}@mentors.invalid`).toLowerCase(); if (await User.exists({ email })) throw new HttpError(409, 'This email already has an account.');
  const [first, ...rest] = d.name.split(/\s+/);
  const u: any = await User.create({ role: 'MENTOR', firstName: first, lastName: rest.join(' '), phone: d.mobile, email, city: d.city, status: 'ACTIVE', emailVerified: true, passwordHash: await bcrypt.hash(password, 12), mentorInfo: { title: d.title || 'Career Mentor', experience: d.experience || '', whatsapp: d.whatsapp || d.mobile, bio: d.bio || '' } });
  res.status(201).json({ ...view(u), message: `Mentor created. Login: mobile ${d.mobile} with the password you set, at /mentor/login.` });
}));
r.put('/mentors/:id', validate(mentorBase.partial().extend({ password: z.string().min(6).max(60).optional().or(z.literal('')) })), wrap(async (req, res) => {
  const u: any = await User.findOne({ _id: oid(req.params.id), role: 'MENTOR', deletedAt: null }); if (!u) throw new HttpError(404, 'Mentor not found'); const { password, name, mobile, email, title, experience, whatsapp, bio, city } = req.body;
  if (mobile && mobile !== u.phone) { if (await User.exists({ phone: mobile, _id: { $ne: u._id } })) throw new HttpError(409, 'This mobile number already has an account.'); u.phone = mobile; }
  if (email) { if (await User.exists({ email: email.toLowerCase(), _id: { $ne: u._id } })) throw new HttpError(409, 'This email already has an account.'); u.email = email.toLowerCase(); }
  if (name) { const [f, ...rest] = name.split(/\s+/); u.firstName = f; u.lastName = rest.join(' '); } if (city !== undefined) u.city = city;
  u.mentorInfo = { title: title ?? u.mentorInfo?.title, experience: experience ?? u.mentorInfo?.experience, whatsapp: whatsapp ?? u.mentorInfo?.whatsapp, bio: bio ?? u.mentorInfo?.bio };
  if (password) u.passwordHash = await bcrypt.hash(password, 12); await u.save(); const n = await numbers([u._id]); res.json({ ...view(u, n[String(u._id)]), message: password ? 'Saved. The password was changed.' : 'Saved.' });
}));
r.put('/mentors/:id/status', validate(z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']) })), wrap(async (req, res) => { const u = await User.findOneAndUpdate({ _id: oid(req.params.id), role: 'MENTOR', deletedAt: null }, { status: req.body.status }); if (!u) throw new HttpError(404, 'Mentor not found'); res.json({ message: 'Saved' }); }));
r.delete('/mentors/:id', wrap(async (req, res) => {
  const id = oid(req.params.id); const n = await numbers([new Types.ObjectId(id)]);
  if (n[id].students > 0) throw new HttpError(409, 'This mentor still has students. Assign them to another mentor first, or suspend the mentor.'); if (n[id].wallet > 0) throw new HttpError(409, 'This mentor still has money in the wallet. Pay it out first, or suspend the mentor.');
  const u = await User.findOneAndUpdate({ _id: id, role: 'MENTOR', deletedAt: null }, { deletedAt: new Date(), status: 'SUSPENDED' }); if (!u) throw new HttpError(404, 'Mentor not found'); res.json({ message: 'Deleted' });
}));

// ---- Students: who has which mentor
r.get('/students', wrap(async (req, res) => {
  const f: any = { role: 'MEMBER', deletedAt: null }; if (req.query.mentor === 'none') f.mentor = null; else if (req.query.mentor) f.mentor = oid(String(req.query.mentor));
  const q = String(req.query.q || '').trim(); if (q) { const rx = new RegExp(esc(q), 'i'); f.$or = [{ firstName: rx }, { lastName: rx }, { phone: rx }, { city: rx }]; }
  const items: any[] = await User.find(f).sort('-createdAt').limit(300).select('firstName lastName phone city goal mentor createdAt franchise').populate('mentor', 'firstName lastName').populate('franchise', 'name code').lean();
  const subs: any[] = await Subscription.find({ student: { $in: items.map((u) => u._id) }, endsAt: { $gt: new Date() } }).select('student').lean();
  res.json({ items: items.map((u) => ({ id: u._id, name: personName(u), phone: u.phone, city: u.city, goal: u.goal?.title || '', stage: u.goal?.stage || 'ENQUIRED', mentor: u.mentor ? { id: u.mentor._id, name: personName(u.mentor) } : null, franchise: u.franchise ? u.franchise.name : '', monthly: subs.some((s) => String(s.student) === String(u._id)), joinedAt: u.createdAt })) });
}));
r.put('/students/:id/mentor', validate(z.object({ mentorId: z.string().nullable() })), wrap(async (req, res) => {
  const { mentorId } = req.body; if (mentorId) { oid(mentorId); if (!(await User.exists({ _id: mentorId, role: 'MENTOR', status: 'ACTIVE', deletedAt: null }))) throw new HttpError(404, 'Mentor not found or suspended'); }
  const u: any = await User.findOneAndUpdate({ _id: oid(req.params.id), role: 'MEMBER', deletedAt: null }, { mentor: mentorId || null }); if (!u) throw new HttpError(404, 'Student not found');
  if (mentorId) { await notifyUser(u._id, 'Your mentor is ready', 'The admin connected you to a career mentor. See My Mentor on your dashboard.'); await notifyUser(mentorId, 'New student assigned', `${personName(u)} was assigned to you.`); }
  res.json({ message: mentorId ? 'Mentor assigned.' : 'Mentor removed.' });
}));

// ---- Enquiries (student, mentor and franchise requests from the landing page)
r.get('/enquiries', wrap(async (req, res) => {
  const f: any = {}; if (req.query.status) f.status = String(req.query.status); if (req.query.type) f.type = String(req.query.type);
  const q = String(req.query.q || '').trim(); if (q) { const rx = new RegExp(esc(q), 'i'); f.$or = [{ name: rx }, { mobile: rx }, { pincode: rx }, { goal: rx }]; }
  const items: any[] = await Enquiry.find(f).sort('-createdAt').limit(300).populate('franchise', 'name code').lean();
  res.json({ items: items.map((e) => ({ id: e._id, type: e.type, name: e.name, mobile: e.mobile, pincode: e.pincode, qualification: e.qualification, goal: e.goal, status: e.status, note: e.note, createdAt: e.createdAt, franchise: e.franchise ? { id: e.franchise._id, name: e.franchise.name, code: e.franchise.code } : null })) });
}));
r.put('/enquiries/:id', validate(z.object({ status: z.enum(ENQUIRY_STATUS).optional(), note: z.string().trim().max(500).optional(), franchise: z.string().nullable().optional() })), wrap(async (req, res) => {
  const set: any = { ...req.body }; if ('franchise' in set) { if (set.franchise) oid(set.franchise); else set.franchise = null; }
  const e = await Enquiry.findByIdAndUpdate(oid(req.params.id), set, { new: true }); if (!e) throw new HttpError(404, 'Enquiry not found'); res.json({ message: 'Saved' });
}));
r.get('/franchise-options', wrap(async (_req, res) => { const items: any[] = await FranchisePartner.find({ status: 'ACTIVE' }).select('name code').lean(); res.json({ items: items.map((f) => ({ id: f._id, name: f.name, code: f.code })) }); }));

// ---- Services overview and corrections
r.get('/questions', wrap(async (req, res) => {
  const f: any = {}; if (req.query.status) f.status = String(req.query.status);
  const items: any[] = await Question.find(f).sort('-createdAt').limit(300).populate('student', 'firstName lastName phone').populate('mentor', 'firstName lastName').lean();
  res.json({ items: items.map((q) => ({ id: q._id, student: P(q.student), mentor: personName(q.mentor), text: q.text, answer: q.answer, status: q.status, price: q.price, createdAt: q.createdAt })) });
}));
r.post('/questions/:id/refund', wrap(async (req, res) => {
  const q: any = await Question.findOneAndUpdate({ _id: oid(req.params.id), status: 'PENDING' }, { status: 'REFUNDED' }); if (!q) throw new HttpError(409, 'Only a question that is still waiting for an answer can be refunded.');
  if (q.price > 0) await credit(q.student, q.price, 'GUIDE_REFUND', 'Question refunded by admin', `QREF:${q._id}`); res.json({ message: 'Refunded to the student wallet.' });
}));
r.get('/consultations', wrap(async (req, res) => {
  const f: any = {}; if (req.query.status) f.status = String(req.query.status);
  const items: any[] = await Consultation.find(f).sort('-slot').limit(300).populate('student', 'firstName lastName phone').populate('mentor', 'firstName lastName').lean();
  res.json({ items: items.map((c) => ({ id: c._id, student: P(c.student), mentor: personName(c.mentor), minutes: c.minutes, price: c.price, slot: c.slot, status: c.status, link: c.link })) });
}));
r.post('/consultations/:id/cancel', wrap(async (req, res) => {
  const c: any = await Consultation.findOneAndUpdate({ _id: oid(req.params.id), status: 'BOOKED' }, { status: 'CANCELLED', cancelledBy: 'ADMIN' }); if (!c) throw new HttpError(409, 'This booking cannot be cancelled.');
  if (c.price > 0) await credit(c.student, c.price, 'GUIDE_REFUND', 'Consultation cancelled by admin', `CONREF:${c._id}`); res.json({ message: 'Cancelled and refunded.' });
}));
r.get('/subscriptions', wrap(async (_req, res) => {
  const items: any[] = await Subscription.find({}).sort('-createdAt').limit(300).populate('student', 'firstName lastName phone').populate('mentor', 'firstName lastName').lean();
  res.json({ items: items.map((s) => ({ id: s._id, student: P(s.student), mentor: personName(s.mentor), price: s.price, startsAt: s.startsAt, endsAt: s.endsAt, active: new Date(s.endsAt) > new Date() })) });
}));
r.get('/job-support', wrap(async (req, res) => {
  const f: any = {}; if (req.query.status) f.status = String(req.query.status);
  const items: any[] = await JobSupport.find(f).sort('-createdAt').limit(300).populate('student', 'firstName lastName phone').populate('mentor', 'firstName lastName').lean();
  res.json({ items: items.map((j) => ({ id: j._id, student: P(j.student), mentor: personName(j.mentor), note: j.note, reply: j.reply, status: j.status, createdAt: j.createdAt })) });
}));
export default r;
