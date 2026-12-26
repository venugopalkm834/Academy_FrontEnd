import { Router } from 'express';
import { isValidObjectId, Types } from 'mongoose';
import { z } from 'zod';
import { User, Wallet, Step, STEP_STATUS, Question, Consultation, Subscription, JobSupport } from '../../models';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { credit, round2 } from '../../services/wallet';
import { payMentor, personName, prices } from '../../services/guidance';
import { mountPayout } from '../../services/payout';
import { notifyUser } from '../../services/events';

// The mentor's panel: assigned students, enquiry report, questions to answer, consultation bookings, monthly guidance students, next steps, income wallet.
const r = Router(); r.use(authenticate, requireRole('MENTOR'));
const oid = (id: string) => { if (!isValidObjectId(id)) throw new HttpError(404, 'Not found'); return id; };
const me = (req: any) => String(req.user!.id);
async function student(req: any, id: string): Promise<any> { const u: any = await User.findOne({ _id: oid(id), role: 'MEMBER', mentor: me(req), deletedAt: null }).select('firstName lastName phone city goal photoUrl createdAt').lean(); if (!u) throw new HttpError(404, 'Student not found'); return u; }
const sRow = (u: any) => ({ id: u._id, name: personName(u), phone: u.phone, city: u.city, education: u.goal?.education || '', goal: u.goal?.title || '', detail: u.goal?.detail || '', confusions: u.goal?.confusions || [], stage: u.goal?.stage || 'ENQUIRED', photoUrl: u.photoUrl || '', joinedAt: u.createdAt });
const weekAgo = () => new Date(Date.now() - 7 * 864e5);
const dayRange = () => { const a = new Date(); a.setHours(0, 0, 0, 0); return [a, new Date(a.getTime() + 864e5)]; };

// ---- Dashboard
r.get('/dashboard', wrap(async (req, res) => {
  const mid = me(req); const M = new Types.ObjectId(mid); const [d0, d1] = dayRange(); const wk = new Date(); const wkEnd = new Date(wk.getTime() + 7 * 864e5);
  const [info, students, newThisWeek, qPending, qDone, consToday, consWeek, nextCons, cDone, subs, sDoneSum, jDone, wallet, pr]: any[] = await Promise.all([
    User.findById(mid).select('firstName lastName photoUrl mentorInfo').lean(), User.find({ mentor: mid, role: 'MEMBER', deletedAt: null }).sort('-createdAt').select('firstName lastName phone city goal photoUrl createdAt').lean(),
    User.countDocuments({ mentor: mid, role: 'MEMBER', createdAt: { $gte: weekAgo() } }), Question.countDocuments({ mentor: mid, status: 'PENDING' }),
    Question.aggregate([{ $match: { mentor: M, status: 'ANSWERED' } }, { $group: { _id: null, n: { $sum: 1 }, t: { $sum: '$mentorShare' } } }]),
    Consultation.aggregate([{ $match: { mentor: M, status: 'BOOKED', slot: { $gte: d0, $lt: d1 } } }, { $group: { _id: '$minutes', n: { $sum: 1 } } }]), Consultation.countDocuments({ mentor: mid, status: 'BOOKED', slot: { $gte: wk, $lt: wkEnd } }),
    Consultation.findOne({ mentor: mid, status: 'BOOKED', slot: { $gte: new Date(Date.now() - 30 * 60e3) } }).sort('slot').populate('student', 'firstName lastName').lean(),
    Consultation.aggregate([{ $match: { mentor: M, status: 'COMPLETED' } }, { $group: { _id: '$minutes', n: { $sum: 1 }, t: { $sum: '$mentorShare' } } }]),
    Subscription.find({ mentor: mid, endsAt: { $gt: new Date() } }).sort('endsAt').populate('student', 'firstName lastName photoUrl').lean(),
    Subscription.aggregate([{ $match: { mentor: M } }, { $group: { _id: null, n: { $sum: 1 }, t: { $sum: '$mentorShare' } } }]),
    JobSupport.aggregate([{ $match: { mentor: M, status: 'DONE' } }, { $group: { _id: null, n: { $sum: 1 }, t: { $sum: '$mentorShare' } } }]), Wallet.findOne({ user: mid }).lean(), prices()]);
 const tags = new Map<string, number>(); let confused = 0;
  for (const s of students as any[]) { const c = s.goal?.confusions || []; if (c.length) confused++; c.forEach((t: string) => tags.set(t, (tags.get(t) || 0) + 1)); }
  const cons = (m: number) => (cDone as any[]).find((x) => x._id === m); const today = (m: number) => (consToday as any[]).find((x) => x._id === m)?.n || 0;
  res.json({ name: personName(info), title: info?.mentorInfo?.title || 'Career Mentor', photoUrl: info?.photoUrl || '', studentCount: students.length, bookingsThisWeek: consWeek, newEnquiriesThisWeek: newThisWeek,
    students: (students as any[]).slice(0, 3).map(sRow), confusedStudents: confused, confusionTags: [...tags.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0]),
    questions: { pending: qPending, price: pr.question }, consultations: { today15: today(15), today30: today(30), price15: pr.consult15, price30: pr.consult30, next: nextCons ? { id: (nextCons as any)._id, student: personName((nextCons as any).student), minutes: (nextCons as any).minutes, slot: (nextCons as any).slot, link: (nextCons as any).link } : null },
    subscribers: { active: (subs as any[]).length, list: (subs as any[]).slice(0, 5).map((s) => ({ id: s.student?._id, name: personName(s.student), photoUrl: s.student?.photoUrl || '', endsAt: s.endsAt })), nextCheckIn: (subs as any[]).map((s) => s.nextCheckIn).filter(Boolean).sort()[0] || null },
    wallet: { balance: (wallet as any)?.balance || 0, questions: { count: qDone[0]?.n || 0, amount: round2(qDone[0]?.t || 0) }, consult: { c15: cons(15)?.n || 0, c30: cons(30)?.n || 0, amount: round2(((cDone as any[]).reduce((a, x) => a + x.t, 0)) || 0) },
      monthly: { count: sDoneSum[0]?.n || 0, amount: round2(sDoneSum[0]?.t || 0) }, job: { count: jDone[0]?.n || 0, amount: round2(jDone[0]?.t || 0) } } });
}));

// ---- Assigned students and their roadmap
r.get('/students', wrap(async (req, res) => {
  const users: any[] = await User.find({ mentor: me(req), role: 'MEMBER', deletedAt: null }).sort('-createdAt').limit(500).select('firstName lastName phone city goal photoUrl createdAt').lean(); const ids = users.map((u) => u._id);
  const [steps, subs]: any[] = await Promise.all([Step.find({ student: { $in: ids } }).select('student status').lean(), Subscription.find({ student: { $in: ids }, endsAt: { $gt: new Date() } }).select('student endsAt nextCheckIn').lean()]);
  res.json({ items: users.map((u) => { const st = steps.filter((x: any) => String(x.student) === String(u._id)); const sub = subs.find((x: any) => String(x.student) === String(u._id));
    return { ...sRow(u), steps: st.length, done: st.filter((x: any) => x.status === 'COMPLETED').length, progress: st.length ? Math.round((st.filter((x: any) => x.status === 'COMPLETED').length / st.length) * 100) : 0, monthly: !!sub, endsAt: sub?.endsAt || null, nextCheckIn: sub?.nextCheckIn || null }; }) });
}));
r.get('/students/:id', wrap(async (req, res) => { const u = await student(req, req.params.id); const steps: any[] = await Step.find({ student: u._id }).sort('order').lean(); res.json({ ...sRow(u), steps: steps.map((x) => ({ id: x._id, title: x.title, detail: x.detail, status: x.status })) }); }));
r.put('/students/:id/stage', validate(z.object({ stage: z.enum(['ENQUIRED', 'FOLLOW_UP', 'INTERESTED', 'GUIDED']) })), wrap(async (req, res) => { const u = await student(req, req.params.id); await User.updateOne({ _id: u._id }, { 'goal.stage': req.body.stage }); res.json({ message: 'Saved' }); }));
r.put('/students/:id/check-in', validate(z.object({ nextCheckIn: z.coerce.date() })), wrap(async (req, res) => {
  const u = await student(req, req.params.id); const s = await Subscription.findOneAndUpdate({ student: u._id, mentor: me(req), endsAt: { $gt: new Date() } }, { nextCheckIn: req.body.nextCheckIn }, { sort: { endsAt: -1 } });
  if (!s) throw new HttpError(409, 'This student has no active Monthly Full Guidance.'); await notifyUser(u._id, 'Next check-in', `Your next mentor check-in is on ${req.body.nextCheckIn.toLocaleDateString('en-IN')}.`); res.json({ message: 'Saved' });
}));
const stepBody = z.object({ title: z.string().trim().min(2, 'Enter the step').max(120), detail: z.string().trim().max(200).optional(), status: z.enum(STEP_STATUS).default('UPCOMING') });
r.post('/students/:id/steps', validate(stepBody), wrap(async (req, res) => {
  const u = await student(req, req.params.id); const last: any = await Step.findOne({ student: u._id }).sort('-order').select('order').lean();
  const s = await Step.create({ ...req.body, student: u._id, mentor: me(req), order: (last?.order ?? 0) + 1 }); await notifyUser(u._id, 'New next step from your mentor', req.body.title); res.status(201).json({ id: s._id, message: 'Step added.' });
}));
r.put('/steps/:id', validate(stepBody.partial()), wrap(async (req, res) => { const s = await Step.findOneAndUpdate({ _id: oid(req.params.id), mentor: me(req) }, req.body, { new: true }); if (!s) throw new HttpError(404, 'Step not found'); res.json({ message: 'Saved' }); }));
r.delete('/steps/:id', wrap(async (req, res) => { const s = await Step.findOneAndDelete({ _id: oid(req.params.id), mentor: me(req) }); if (!s) throw new HttpError(404, 'Step not found'); res.json({ message: 'Deleted' }); }));

// ---- Questions
r.get('/questions', wrap(async (req, res) => {
  const f: any = { mentor: me(req) }; if (req.query.status) f.status = String(req.query.status);
  const items: any[] = await Question.find(f).sort('-createdAt').limit(200).populate('student', 'firstName lastName').lean();
  res.json({ items: items.map((q) => ({ id: q._id, student: personName(q.student), text: q.text, answer: q.answer, status: q.status, price: q.price, createdAt: q.createdAt, answeredAt: q.answeredAt })) });
}));
r.post('/questions/:id/answer', validate(z.object({ answer: z.string().trim().min(3, 'Write your answer').max(2000) })), wrap(async (req, res) => {
  const s: any = await (await import('../../services/settings')).getSettings(); const q: any = await Question.findOne({ _id: oid(req.params.id), mentor: me(req) }).lean(); if (!q) throw new HttpError(404, 'Question not found');
  const share = round2(((q.price || 0) * (s.mentorShareQuestion ?? 70)) / 100);
  const done: any = await Question.findOneAndUpdate({ _id: q._id, status: 'PENDING' }, { status: 'ANSWERED', answer: req.body.answer, answeredAt: new Date(), mentorShare: share }); // atomic: paid once
  if (!done) throw new HttpError(409, 'This question was already answered or refunded.'); if (share > 0) await payMentor(me(req), share, 'Answered a question', `QANS:${q._id}`);
  await notifyUser(q.student, 'Your question was answered', req.body.answer.slice(0, 120)); res.json({ message: 'Answer sent.' });
}));

// ---- Consultations
r.get('/consultations', wrap(async (req, res) => {
  const f: any = { mentor: me(req) }; if (req.query.status) f.status = String(req.query.status);
  const items: any[] = await Consultation.find(f).sort('slot').limit(200).populate('student', 'firstName lastName phone').lean();
  res.json({ items: items.map((c) => ({ id: c._id, student: personName(c.student), phone: c.student?.phone, minutes: c.minutes, price: c.price, slot: c.slot, topic: c.topic, link: c.link, status: c.status })) });
}));
r.put('/consultations/:id/link', validate(z.object({ link: z.string().trim().max(300) })), wrap(async (req, res) => {
  const c: any = await Consultation.findOneAndUpdate({ _id: oid(req.params.id), mentor: me(req), status: 'BOOKED' }, { link: req.body.link }, { new: true }); if (!c) throw new HttpError(404, 'Booking not found');
  await notifyUser(c.student, 'Meeting link added', 'Your mentor added the meeting link for your consultation.'); res.json({ message: 'Saved' });
}));
r.post('/consultations/:id/complete', wrap(async (req, res) => {
  const s: any = await (await import('../../services/settings')).getSettings(); const c: any = await Consultation.findOne({ _id: oid(req.params.id), mentor: me(req) }).lean(); if (!c) throw new HttpError(404, 'Booking not found');
  if (new Date(c.slot).getTime() > Date.now() + 15 * 60e3) throw new HttpError(400, 'You can complete a consultation when it starts.');
  const share = round2(((c.price || 0) * (s.mentorShareConsult ?? 70)) / 100); const done = await Consultation.findOneAndUpdate({ _id: c._id, status: 'BOOKED' }, { status: 'COMPLETED', mentorShare: share });
  if (!done) throw new HttpError(409, 'This consultation is already closed.'); if (share > 0) await payMentor(me(req), share, `${c.minutes} minute consultation`, `CONS:${c._id}`); res.json({ message: 'Marked completed. Your share is in your wallet.' });
}));
r.post('/consultations/:id/cancel', wrap(async (req, res) => {
  const c: any = await Consultation.findOneAndUpdate({ _id: oid(req.params.id), mentor: me(req), status: 'BOOKED' }, { status: 'CANCELLED', cancelledBy: 'MENTOR' }); if (!c) throw new HttpError(409, 'This booking cannot be cancelled.');
  if (c.price > 0) await credit(c.student, c.price, 'GUIDE_REFUND', 'Consultation cancelled by your mentor', `CONREF:${c._id}`); await notifyUser(c.student, 'Consultation cancelled', 'Your mentor cancelled the booking. The amount is back in your wallet.'); res.json({ message: 'Cancelled and refunded.' });
}));

// ---- Monthly guidance students and job support
r.get('/subscribers', wrap(async (req, res) => {
  const items: any[] = await Subscription.find({ mentor: me(req), endsAt: { $gt: new Date() } }).sort('endsAt').populate('student', 'firstName lastName phone photoUrl').lean();
  res.json({ items: items.map((s) => ({ id: s.student?._id, name: personName(s.student), phone: s.student?.phone, photoUrl: s.student?.photoUrl || '', endsAt: s.endsAt, nextCheckIn: s.nextCheckIn })) });
}));
r.get('/job-support', wrap(async (req, res) => { const items: any[] = await JobSupport.find({ mentor: me(req) }).sort('-createdAt').limit(100).populate('student', 'firstName lastName phone').lean(); res.json({ items: items.map((j) => ({ id: j._id, student: personName(j.student), phone: j.student?.phone, note: j.note, reply: j.reply, status: j.status, price: j.price, createdAt: j.createdAt })) }); }));
r.put('/job-support/:id', validate(z.object({ status: z.enum(['IN_PROGRESS', 'DONE']), reply: z.string().trim().max(1000).optional() })), wrap(async (req, res) => {
  const j: any = await JobSupport.findOneAndUpdate({ _id: oid(req.params.id), mentor: me(req), status: { $in: ['OPEN', 'IN_PROGRESS'] } }, { status: req.body.status, ...(req.body.reply !== undefined ? { reply: req.body.reply } : {}) }, { new: true }); if (!j) throw new HttpError(409, 'This request is already closed.');
  if (j.status === 'DONE' && j.mentorShare > 0) await payMentor(me(req), j.mentorShare, 'Job / Settle Support', `JOB:${j._id}`); await notifyUser(j.student, 'Job support update', j.status === 'DONE' ? 'Your support request is marked done.' : 'Your mentor is working on your request.'); res.json({ message: 'Saved' });
}));

// ---- Profile shown to students, income wallet
r.put('/profile', validate(z.object({ title: z.string().trim().max(60).optional(), experience: z.string().trim().max(40).optional(), whatsapp: z.string().trim().max(15).optional(), bio: z.string().trim().max(400).optional() })), wrap(async (req, res) => {
  const b = req.body; await User.updateOne({ _id: me(req) }, { $set: { 'mentorInfo.title': b.title || '', 'mentorInfo.experience': b.experience || '', 'mentorInfo.whatsapp': b.whatsapp || '', 'mentorInfo.bio': b.bio || '' } }); res.json({ message: 'Profile saved.' });
}));
r.get('/profile', wrap(async (req, res) => { const u: any = await User.findById(me(req)).select('firstName lastName phone email mentorInfo').lean(); res.json({ name: personName(u), phone: u?.phone, email: u?.email, ...(u?.mentorInfo || {}) }); }));
mountPayout(r, async () => true);
export default r;
