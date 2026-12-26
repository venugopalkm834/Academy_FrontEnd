import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { User, Wallet, Step, Question, Consultation, Subscription, JobSupport } from '../../models';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { debit, credit } from '../../services/wallet';
import { prices, cut, mentorOf, payMentor, personName } from '../../services/guidance';
import { notifyUser } from '../../services/events';

// Student side of career guidance: goal, mentor, next steps, Ask Question, Book Consultation, Monthly Full Guidance, Job / Settle Support.
const r = Router(); r.use(authenticate, requireRole('MEMBER'));
const oid = (id: string) => { if (!isValidObjectId(id)) throw new HttpError(404, 'Not found'); return id; };
const mentorView = (m: any) => (m ? { id: m._id, name: personName(m), phone: m.phone, title: m.mentorInfo?.title || 'Career Mentor', experience: m.mentorInfo?.experience || '', whatsapp: m.mentorInfo?.whatsapp || m.phone, photoUrl: m.photoUrl || '' } : null);
const stepView = (x: any) => ({ id: x._id, title: x.title, detail: x.detail, status: x.status });
const progress = (steps: any[]) => (steps.length ? Math.round((steps.filter((x) => x.status === 'COMPLETED').length / steps.length) * 100) : 0);
const activeSub = (uid: any) => Subscription.findOne({ student: uid, endsAt: { $gt: new Date() } }).sort('-endsAt').lean();
// Pays from the wallet, runs the action, and returns the money if the action fails.
async function charged<T>(uid: any, price: number, type: any, note: string, action: () => Promise<T>): Promise<T> {
  if (price > 0) await debit(uid, price, type, note);
  try { return await action(); } catch (e) { if (price > 0) await credit(uid, price, 'GUIDE_REFUND', `Refund: ${note}`, undefined, { silent: true }); throw e; }
}

// ---- Dashboard summary
r.get('/overview', wrap(async (req, res) => {
  const uid = req.user!.id; const [u, w, steps, sub, p, pendingQ, nextC]: any[] = await Promise.all([
    User.findById(uid).select('firstName lastName goal mentor photoUrl').populate('mentor', 'firstName lastName phone photoUrl mentorInfo').lean(), Wallet.findOne({ user: uid }).lean(), Step.find({ student: uid }).sort('order').lean(), activeSub(uid), prices(),
    Question.countDocuments({ student: uid, status: 'PENDING' }), Consultation.findOne({ student: uid, status: 'BOOKED', slot: { $gte: new Date(Date.now() - 30 * 60e3) } }).sort('slot').lean()]);
  res.json({ name: u?.firstName || '', photoUrl: u?.photoUrl || '', goal: u?.goal?.title ? { title: u.goal.title, detail: u.goal.detail, education: u.goal.education, confusions: u.goal.confusions || [], stage: u.goal.stage } : null, progress: progress(steps),
    mentor: mentorView(u?.mentor), steps: steps.map(stepView), balance: w?.balance || 0, prices: { question: p.question, consult15: p.consult15, consult30: p.consult30, monthly: p.monthly, monthlyDays: p.monthlyDays, job: p.job },
    subscription: sub ? { endsAt: (sub as any).endsAt, nextCheckIn: (sub as any).nextCheckIn } : null, pendingQuestions: pendingQ, nextConsultation: nextC ? { id: nextC._id, slot: nextC.slot, minutes: nextC.minutes, link: nextC.link } : null });
}));

// ---- Goal
r.put('/goal', validate(z.object({ title: z.string().trim().min(2, 'Enter your goal').max(80), detail: z.string().trim().max(160).optional(), education: z.string().trim().max(80).optional(), confusions: z.array(z.string().trim().min(1).max(40)).max(6).optional() })), wrap(async (req, res) => {
  const b = req.body; await User.updateOne({ _id: req.user!.id }, { $set: { 'goal.title': b.title, 'goal.detail': b.detail || '', 'goal.education': b.education || '', 'goal.confusions': b.confusions || [] } }); res.json({ message: 'Goal saved.' });
}));
r.get('/steps', wrap(async (req, res) => { const steps: any[] = await Step.find({ student: req.user!.id }).sort('order').lean(); res.json({ progress: progress(steps), items: steps.map(stepView) }); }));

// ---- Ask Question
r.post('/questions', validate(z.object({ text: z.string().trim().min(5, 'Write your question (at least 5 characters)').max(600) })), wrap(async (req, res) => {
  const uid = req.user!.id; const m = await mentorOf(uid); const p = await prices();
  const q: any = await charged(uid, p.question, 'GUIDE_QUESTION', 'Question to your mentor', () => Question.create({ student: uid, mentor: m._id, text: req.body.text, price: p.question }));
  await notifyUser(m._id, 'New question', req.body.text.slice(0, 120)); res.status(201).json({ id: q._id, message: 'Question sent. Your mentor will answer here.' });
}));
r.get('/questions', wrap(async (req, res) => { const items: any[] = await Question.find({ student: req.user!.id }).sort('-createdAt').limit(100).lean(); res.json({ price: (await prices()).question, items: items.map((q) => ({ id: q._id, text: q.text, answer: q.answer, status: q.status, createdAt: q.createdAt, answeredAt: q.answeredAt })) }); }));

// ---- Book Consultation (15 or 30 minutes). The slot must be free for the mentor.
const slotSchema = z.object({ minutes: z.union([z.literal(15), z.literal(30)]), slot: z.coerce.date(), topic: z.string().trim().max(200).optional() });
r.post('/consultations', validate(slotSchema), wrap(async (req, res) => {
  const uid = req.user!.id; const { minutes, slot, topic } = req.body; const now = Date.now();
  if (slot.getTime() < now + 30 * 60e3) throw new HttpError(400, 'Please choose a time at least 30 minutes from now.'); if (slot.getTime() > now + 60 * 864e5) throw new HttpError(400, 'You can book up to 60 days ahead.');
  const m = await mentorOf(uid); const p = await prices(); const price = minutes === 15 ? p.consult15 : p.consult30;
  const c: any = await charged(uid, price, 'GUIDE_CONSULT', `${minutes} minute consultation`, async () => {
    try { return await Consultation.create({ student: uid, mentor: m._id, minutes, price, slot, topic: topic || '' }); }
    catch (e: any) { if (e?.code === 11000) throw new HttpError(409, 'The mentor is already booked at that time. Please pick another time.'); throw e; }
  });
  await notifyUser(m._id, 'New consultation booked', `${minutes} minutes on ${slot.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}.`); res.status(201).json({ id: c._id, message: 'Consultation booked. Your mentor will add the meeting link here.' });
}));
r.get('/consultations', wrap(async (req, res) => {
  const items: any[] = await Consultation.find({ student: req.user!.id }).sort('-slot').limit(100).populate('mentor', 'firstName lastName').lean(); const p = await prices();
  res.json({ prices: { consult15: p.consult15, consult30: p.consult30 }, items: items.map((c) => ({ id: c._id, minutes: c.minutes, price: c.price, slot: c.slot, topic: c.topic, link: c.link, status: c.status, mentor: personName(c.mentor) })) });
}));
r.post('/consultations/:id/cancel', wrap(async (req, res) => {
  const c: any = await Consultation.findOneAndUpdate({ _id: oid(req.params.id), student: req.user!.id, status: 'BOOKED' }, { status: 'CANCELLED', cancelledBy: 'STUDENT' }); // atomic: refunded once
  if (!c) throw new HttpError(409, 'This booking cannot be cancelled.'); if (c.price > 0) await credit(c.student, c.price, 'GUIDE_REFUND', 'Consultation cancelled', `CONREF:${c._id}`);
  res.json({ message: 'Cancelled. The amount is back in your wallet.' });
}));

// ---- Monthly Full Guidance: buying again while active extends it
r.post('/subscription', wrap(async (req, res) => {
  const uid = req.user!.id; const m = await mentorOf(uid); const p = await prices(); const cur: any = await activeSub(uid); const base = cur ? new Date(cur.endsAt) : new Date();
  const s: any = await charged(uid, p.monthly, 'GUIDE_MONTHLY', 'Monthly Full Guidance', () => Subscription.create({ student: uid, mentor: m._id, price: p.monthly, startsAt: new Date(), endsAt: new Date(base.getTime() + p.monthlyDays * 864e5), mentorShare: cut(p.monthly, p.share.monthly), nextCheckIn: cur?.nextCheckIn }));
  if (s.mentorShare > 0) await payMentor(m._id, s.mentorShare, 'Monthly Full Guidance subscriber', `SUB:${s._id}`);
  await notifyUser(m._id, 'New monthly guidance student', 'A student subscribed to Monthly Full Guidance.'); res.status(201).json({ message: `Monthly Full Guidance is active until ${s.endsAt.toDateString()}.`, endsAt: s.endsAt });
}));

// ---- Job / Settle Support
r.post('/job-support', validate(z.object({ note: z.string().trim().min(5, 'Tell us what help you need').max(600) })), wrap(async (req, res) => {
  const uid = req.user!.id; const m = await mentorOf(uid); const p = await prices();
  if (await JobSupport.exists({ student: uid, status: { $in: ['OPEN', 'IN_PROGRESS'] } })) throw new HttpError(409, 'You already have a support request in progress.');
  const j: any = await charged(uid, p.job, 'GUIDE_JOB', 'Job / Settle Support', () => JobSupport.create({ student: uid, mentor: m._id, note: req.body.note, price: p.job, mentorShare: cut(p.job, p.share.job) }));
  await notifyUser(m._id, 'Job support request', req.body.note.slice(0, 120)); res.status(201).json({ id: j._id, message: 'Request sent. Your mentor will support you until you settle.' });
}));
r.get('/job-support', wrap(async (req, res) => { const items: any[] = await JobSupport.find({ student: req.user!.id }).sort('-createdAt').limit(50).lean(); res.json({ price: (await prices()).job, items: items.map((j) => ({ id: j._id, note: j.note, reply: j.reply, status: j.status, createdAt: j.createdAt })) }); }));
export default r;
