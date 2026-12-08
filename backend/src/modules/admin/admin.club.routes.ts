import { Router } from 'express';
import { spinConfig, DEFAULT_PRIZES, todayIST } from '../../services/spin';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { User, Wallet, Withdrawal, SpinLog, WalletTxn, Referral, ClubOffer, OfferBooking, Task, TaskClaim, AdminSettings, Notification, OFFER_CATEGORY_KEYS } from '../../models';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { getSettings } from '../../services/settings';
import { credit, debit, round2 } from '../../services/wallet';
import { rewardBooking } from '../../services/referral';

// Admin side of: Offers & Bookings, Task & Earn, Wallets, Withdrawals, Referral program, Spin & Win.
const r = Router(); r.use(authenticate, requireRole('ADMIN'));
const oid = (id: string) => { if (!isValidObjectId(id)) throw new HttpError(400, 'Invalid id'); return id; };
const esc = (s: string) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const url = z.string().max(500).refine((v) => !v || /^(https?:\/\/|\/)/.test(v), 'The link must start with https:// or /');
const who = (u: any) => (u ? { id: u._id, name: [u.firstName, u.lastName].filter(Boolean).join(' '), phone: u.phone } : null);

// ---- Offers (bookable courses, shopping, tour packages, events)
const offerBase = z.object({ title: z.string().trim().min(2).max(120), brand: z.string().max(80).optional(), category: z.enum(OFFER_CATEGORY_KEYS as [string, ...string[]]).default('OTHER'),
  description: z.string().max(1000).optional(), imageUrl: z.string().max(300).optional(), discountText: z.string().max(60).optional(), code: z.string().trim().max(30).optional(), terms: z.string().max(1000).optional(),
  linkUrl: url.optional(), startsAt: z.coerce.date().optional(), expiresAt: z.coerce.date().optional(), order: z.coerce.number().default(0), featured: z.boolean().default(false), active: z.boolean().default(true),
  price: z.coerce.number().min(0).max(1000000).default(0), originalPrice: z.coerce.number().min(0).max(1000000).default(0), unitLabel: z.string().trim().max(20).optional(),
  minQty: z.coerce.number().int().min(1).max(10000).default(1), maxQty: z.coerce.number().int().min(0).max(100000).default(0), minAmount: z.coerce.number().min(0).max(10000000).default(0), stock: z.coerce.number().int().min(0).default(0) });
const offerSchema = offerBase.refine((o) => !o.maxQty || o.maxQty >= o.minQty, { message: 'Maximum quantity cannot be less than the minimum quantity', path: ['maxQty'] });
r.get('/offers', wrap(async (_req, res) => { res.json({ items: await ClubOffer.find({ deletedAt: null }).sort('order -createdAt').lean() }); }));
r.post('/offers', validate(offerSchema), wrap(async (req, res) => { res.status(201).json(await ClubOffer.create(req.body)); }));
r.put('/offers/:id', validate(offerBase.partial()), wrap(async (req, res) => { const o = await ClubOffer.findOneAndUpdate({ _id: oid(req.params.id), deletedAt: null }, req.body, { new: true }); if (!o) throw new HttpError(404, 'Offer not found'); res.json(o); }));
r.delete('/offers/:id', wrap(async (req, res) => { await ClubOffer.updateOne({ _id: oid(req.params.id) }, { deletedAt: new Date(), active: false }); res.json({ message: 'Removed' }); }));

// ---- Bookings: members book from the wallet; the admin confirms (referral income is paid then) or cancels (money returns to the wallet)
r.get('/bookings', wrap(async (req, res) => {
  const { status = '', q = '' } = req.query as Record<string, string>; const f: any = ['PENDING', 'CONFIRMED', 'CANCELLED'].includes(status) ? { status } : {};
  const s = q.trim();
  if (s) { const rx = new RegExp(esc(s), 'i'); const us: any[] = await User.find({ role: 'MEMBER', $or: [{ phone: rx }, { firstName: rx }, { lastName: rx }] }).select('_id').limit(100).lean(); f.$or = [{ bookingNo: rx }, { title: rx }, { user: { $in: us.map((u) => u._id) } }]; }
  const [items, pend]: any[] = await Promise.all([OfferBooking.find(f).sort('-createdAt').limit(300).populate('user', 'firstName lastName phone').lean(), OfferBooking.countDocuments({ status: 'PENDING' })]);
  res.json({ items: items.map((b: any) => ({ ...b, user: who(b.user) })), pending: pend });
}));
r.put('/bookings/:id/confirm', wrap(async (req, res) => {
  const b: any = await OfferBooking.findOneAndUpdate({ _id: oid(req.params.id), status: 'PENDING' }, { status: 'CONFIRMED', confirmedAt: new Date() }, { new: true });
  if (!b) throw new HttpError(400, 'Only a booking that is waiting for confirmation can be confirmed.');
  await rewardBooking({ _id: b._id, user: b.user, amount: b.amount }).catch((e) => console.error('Booking referral failed:', e.message)); // referral income is automatic
  await Notification.create({ user: b.user, type: 'INFO', title: 'Booking confirmed', body: `Your booking ${b.bookingNo} (${b.title} × ${b.qty}) is confirmed.` }).catch(() => {});
  res.json({ message: 'Booking confirmed.' });
}));
r.put('/bookings/:id/cancel', validate(z.object({ note: z.string().trim().min(3, 'Enter the reason').max(300) })), wrap(async (req, res) => {
  const b: any = await OfferBooking.findOneAndUpdate({ _id: oid(req.params.id), status: { $in: ['PENDING', 'CONFIRMED'] } }, { status: 'CANCELLED', cancelledAt: new Date(), adminNote: req.body.note }, { new: true });
  if (!b) throw new HttpError(400, 'This booking is already cancelled.');
  await credit(b.user, b.amount, 'BOOKING_REFUND', `Refund for cancelled booking ${b.bookingNo}: ${req.body.note}`, `BKREFUND:${b._id}`); // exactly once
  await ClubOffer.updateOne({ _id: b.offer, sold: { $gte: b.qty } }, { $inc: { sold: -b.qty } });
  res.json({ message: `Cancelled. Rs. ${b.amount} was returned to the member's wallet.` });
}));

// ---- Task & Earn: the admin adds tasks and reviews the members' claims
const taskBase = z.object({ title: z.string().trim().min(2).max(120), description: z.string().max(1000).optional(), imageUrl: z.string().max(300).optional(), terms: z.string().max(1000).optional(),
  rewardText: z.string().trim().max(120).optional(), rewardAmount: z.coerce.number().min(0).max(1000000).default(0), kind: z.enum(['REFERRALS', 'MANUAL']).default('REFERRALS'),
  target: z.coerce.number().int().min(1).max(100000).default(1), countOn: z.enum(['MEMBER', 'REGISTERED']).default('MEMBER'),
  startsAt: z.coerce.date().optional(), expiresAt: z.coerce.date().optional(), order: z.coerce.number().default(0), active: z.boolean().default(true) });
r.get('/tasks', wrap(async (_req, res) => {
  const items: any[] = await Task.find({ deletedAt: null }).sort('order -createdAt').lean();
  const c: any[] = await TaskClaim.aggregate([{ $group: { _id: { t: '$task', s: '$status' }, n: { $sum: 1 } } }]);
  res.json({ items: items.map((t) => ({ ...t, pending: c.find((x) => String(x._id.t) === String(t._id) && x._id.s === 'PENDING')?.n || 0, approved: c.find((x) => String(x._id.t) === String(t._id) && x._id.s === 'APPROVED')?.n || 0 })) });
}));
r.post('/tasks', validate(taskBase), wrap(async (req, res) => { res.status(201).json(await Task.create(req.body)); }));
r.put('/tasks/:id', validate(taskBase.partial()), wrap(async (req, res) => { const t = await Task.findOneAndUpdate({ _id: oid(req.params.id), deletedAt: null }, req.body, { new: true }); if (!t) throw new HttpError(404, 'Task not found'); res.json(t); }));
r.delete('/tasks/:id', wrap(async (req, res) => { await Task.updateOne({ _id: oid(req.params.id) }, { deletedAt: new Date(), active: false }); res.json({ message: 'Removed' }); }));
r.get('/task-claims', wrap(async (req, res) => {
  const { status = 'PENDING' } = req.query as Record<string, string>; const f: any = ['PENDING', 'APPROVED', 'REJECTED'].includes(status) ? { status } : {};
  const items: any[] = await TaskClaim.find(f).sort('-createdAt').limit(300).populate('user', 'firstName lastName phone').populate('task', 'title rewardText rewardAmount kind target').lean();
  res.json({ items: items.map((c) => ({ ...c, user: who(c.user) })) });
}));
r.put('/task-claims/:id/review', validate(z.object({ action: z.enum(['approve', 'reject']), note: z.string().trim().max(300).optional() })), wrap(async (req, res) => {
  const { action, note } = req.body; if (action === 'reject' && !note) throw new HttpError(400, 'Enter the reason for rejecting.');
  const claim: any = await TaskClaim.findOneAndUpdate({ _id: oid(req.params.id), status: 'PENDING' }, action === 'approve' ? { status: 'APPROVED', adminNote: note, reviewedAt: new Date() } : { status: 'REJECTED', adminNote: note, reviewedAt: new Date(), $unset: { claimKey: 1 } }, { new: true });
  if (!claim) throw new HttpError(400, 'This claim was already reviewed.');
  const t: any = await Task.findById(claim.task).lean();
  if (action === 'approve') {
    if (t?.rewardAmount > 0) await credit(claim.user, t.rewardAmount, 'TASK', `Task reward: ${t.title}`, `TASKCLAIM:${claim._id}`);
    await Notification.create({ user: claim.user, type: 'INFO', title: 'Task approved 🎉', body: `Your task "${t?.title}" is approved. Reward: ${[t?.rewardText, t?.rewardAmount > 0 ? 'Rs. ' + t.rewardAmount + ' added to your wallet' : ''].filter(Boolean).join(' + ') || 'well done'}.${note ? ' ' + note : ''}` }).catch(() => {});
  } else await Notification.create({ user: claim.user, type: 'INFO', title: 'Task not approved', body: `Your claim for "${t?.title}" was not approved: ${note}. You can try again.` }).catch(() => {});
  res.json({ message: action === 'approve' ? 'Approved.' : 'Rejected.' });
}));

// ---- Wallets
r.get('/wallets/txns', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim(); const f: any = {};
  if (q) { const us: any[] = await User.find({ role: 'MEMBER', $or: [{ phone: new RegExp(esc(q), 'i') }, { firstName: new RegExp(esc(q), 'i') }] }).select('_id').limit(200).lean(); f.user = { $in: us.map((u) => u._id) }; }
  const items: any[] = await WalletTxn.find(f).sort('-createdAt').limit(200).select('-key').populate('user', 'firstName lastName phone').lean();
  const tot: any[] = await Wallet.aggregate([{ $group: { _id: null, total: { $sum: '$balance' } } }]);
  res.json({ items: items.map((t) => ({ ...t, user: who(t.user) })), total: tot[0]?.total || 0 });
}));
r.post('/wallets/adjust', validate(z.object({ mobile: z.string().trim().min(10).max(15), direction: z.enum(['CREDIT', 'DEBIT']), amount: z.coerce.number().min(1).max(1000000), note: z.string().trim().min(3, 'Add a short reason').max(200) })), wrap(async (req, res) => {
  const u: any = await User.findOne({ phone: req.body.mobile.replace(/\D/g, '').slice(-10), role: 'MEMBER', deletedAt: null }).select('_id firstName lastName phone');
  if (!u) throw new HttpError(404, 'No member found with this mobile number.');
  const amount = round2(req.body.amount);
  if (req.body.direction === 'CREDIT') await credit(u._id, amount, 'ADMIN', req.body.note); else await debit(u._id, amount, 'ADMIN', req.body.note);
  const w: any = await Wallet.findOne({ user: u._id }).lean();
  res.json({ message: `Done. ${who(u)!.name}'s wallet balance is now Rs. ${w?.balance || 0}.` });
}));

// ---- Withdrawals (members take referral income out; the admin pays by bank / UPI and marks it paid)
r.put('/withdraw-min', validate(z.object({ min: z.coerce.number().min(1).max(1000000) })), wrap(async (req, res) => { await AdminSettings.findOneAndUpdate({ key: 'global' }, { $set: { withdrawMin: req.body.min } }, { upsert: true }); res.json({ message: 'Saved', min: req.body.min }); }));
r.get('/withdrawals', wrap(async (req, res) => {
  const { status = '', q = '' } = req.query as Record<string, string>;
  const f: any = ['PENDING', 'PAID', 'REJECTED'].includes(status) ? { status } : {};
  let items: any[] = await Withdrawal.find(f).sort('-createdAt').limit(300).populate('user', 'firstName lastName phone email').lean();
  const w = q.trim().toLowerCase(); if (w) items = items.filter((x) => [x.user?.firstName, x.user?.lastName, x.user?.phone, x.bank?.accountNumber, x.utr].join(' ').toLowerCase().includes(w));
  const pend: any[] = await Withdrawal.aggregate([{ $match: { status: 'PENDING' } }, { $group: { _id: null, n: { $sum: 1 }, total: { $sum: '$amount' } } }]);
  res.json({ items: items.map((x) => ({ ...x, user: who(x.user) })), pending: { count: pend[0]?.n || 0, total: pend[0]?.total || 0 }, min: (await getSettings()).withdrawMin || 100 });
}));
r.put('/withdrawals/:id/review', validate(z.object({ action: z.enum(['pay', 'reject']), utr: z.string().trim().max(40).optional(), note: z.string().trim().max(300).optional() })), wrap(async (req, res) => {
  const id = oid(req.params.id); const { action, utr, note } = req.body;
  if (action === 'pay' && !utr) throw new HttpError(400, 'Enter the UTR / reference number of the payment you made.');
  if (action === 'reject' && !note) throw new HttpError(400, 'Enter the reason for rejecting.');
  const w: any = await Withdrawal.findOneAndUpdate({ _id: id, status: 'PENDING' }, { status: action === 'pay' ? 'PAID' : 'REJECTED', utr, adminNote: note, reviewedAt: new Date(), reviewedBy: req.user!.id }, { new: true });
  if (!w) throw new HttpError(400, 'This withdrawal was already reviewed.');
  if (action === 'reject') await credit(w.user, w.amount, 'WITHDRAWAL_REFUND', `Withdrawal rejected: ${note}`, `WDREFUND:${w._id}`); // money returns to the wallet exactly once
  else await Notification.create({ user: w.user, type: 'INFO', title: 'Withdrawal paid', body: `Rs. ${w.amount} was sent to your bank / UPI. Reference: ${utr}.` }).catch(() => {});
  res.json({ message: action === 'pay' ? 'Marked as paid.' : 'Rejected and refunded to the wallet.' });
}));

// ---- Referral program (direct referral only)
r.get('/referrals', wrap(async (_req, res) => {
  const s = await getSettings();
  const items: any[] = await Referral.find({}).sort('-createdAt').limit(300).populate('referrer', 'firstName lastName phone').populate('referred', 'firstName lastName phone').lean();
  res.json({ settings: { referralEnabled: s.referralEnabled !== false, referralReward: s.referralReward ?? 100, referralRewardOn: s.referralRewardOn || 'MEMBERSHIP', referralBookingPercent: s.referralBookingPercent ?? 5 },
    items: items.map((x) => ({ id: x._id, referrer: who(x.referrer), referred: who(x.referred), status: x.status, reward: x.reward || 0, createdAt: x.createdAt, rewardedAt: x.rewardedAt })) });
}));
r.put('/referral-settings', validate(z.object({ referralEnabled: z.boolean(), referralReward: z.coerce.number().min(0).max(100000), referralRewardOn: z.enum(['REGISTRATION', 'MEMBERSHIP']), referralBookingPercent: z.coerce.number().min(0).max(100).default(5) })), wrap(async (req, res) => {
  await AdminSettings.findOneAndUpdate({ key: 'global' }, { $set: req.body }, { upsert: true }); res.json({ message: 'Saved' });
}));

// ---- Spin & Win settings: the admin decides the entry fee, spins per day, the prizes and how likely each one is
r.get('/spin', wrap(async (_req, res) => {
  const c = await spinConfig();
  const gifts: any[] = await SpinLog.find({ gift: true, giftStatus: 'PENDING' }).sort('createdAt').limit(200).populate('user', 'firstName lastName phone').lean();
  const [items, t]: any[] = await Promise.all([SpinLog.find().sort('-createdAt').limit(100).populate('user', 'firstName lastName phone').lean(), SpinLog.aggregate([{ $match: { day: todayIST() } }, { $group: { _id: null, n: { $sum: 1 }, paid: { $sum: '$amount' } } }])]);
  res.json({ enabled: c.enabled, cost: c.cost, prizes: c.prizes, defaults: DEFAULT_PRIZES, gifts: gifts.map((x) => ({ _id: x._id, label: x.label, createdAt: x.createdAt, user: who(x.user) })), today: { spins: t[0]?.n || 0, paid: t[0]?.paid || 0 }, items: items.map((x: any) => ({ _id: x._id, day: x.day, amount: x.amount, label: x.label, gift: !!x.gift, giftStatus: x.giftStatus, adminNote: x.adminNote, createdAt: x.createdAt, user: who(x.user) })) });
}));
r.put('/spin', validate(z.object({ enabled: z.boolean(), cost: z.coerce.number().min(0).max(100000).default(100), prizes: z.array(z.object({ label: z.string().trim().min(1).max(40), amount: z.coerce.number().min(0).max(100000), weight: z.coerce.number().min(0).max(100000), gift: z.boolean().optional() })).min(2).max(12) })), wrap(async (req, res) => {
  if (!req.body.prizes.some((p: any) => p.weight > 0)) throw new HttpError(400, 'At least one prize needs a chance above 0.');
  await AdminSettings.findOneAndUpdate({ key: 'global' }, { $set: { spinEnabled: req.body.enabled, spinCost: req.body.cost, spinPrizes: req.body.prizes } }, { upsert: true }); res.json({ message: 'Saved' });
}));
r.put('/spin/:id/deliver', validate(z.object({ note: z.string().trim().max(300).optional() })), wrap(async (req, res) => {
  const l: any = await SpinLog.findOneAndUpdate({ _id: oid(req.params.id), gift: true, giftStatus: 'PENDING' }, { giftStatus: 'DELIVERED', deliveredAt: new Date(), adminNote: req.body.note }, { new: true });
  if (!l) throw new HttpError(400, 'This package is not waiting for delivery.');
  await Notification.create({ user: l.user, type: 'INFO', title: 'Your Spin & Win package 🎁', body: `Your prize "${l.label}" has been arranged.${req.body.note ? ' ' + req.body.note : ''}` }).catch(() => {});
  res.json({ message: 'Marked as delivered' });
}));
export default r;
