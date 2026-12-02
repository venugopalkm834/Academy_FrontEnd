import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { User, Wallet, WalletTxn, Referral, ClubOffer, CouponPlan, MemberCoupon, AdminSettings, OFFER_CATEGORY_KEYS } from '../../models';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { getSettings } from '../../services/settings';
import { credit, debit, round2 } from '../../services/wallet';

// Admin side of: Club Free Offer Zone, Pay & Get Discount Coupon, Wallets, Referral program.
const r = Router(); r.use(authenticate, requireRole('ADMIN'));
const oid = (id: string) => { if (!isValidObjectId(id)) throw new HttpError(400, 'Invalid id'); return id; };
const esc = (s: string) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const url = z.string().max(500).refine((v) => !v || /^(https?:\/\/|\/)/.test(v), 'The link must start with https:// or /');
const who = (u: any) => (u ? { id: u._id, name: [u.firstName, u.lastName].filter(Boolean).join(' '), phone: u.phone } : null);

// ---- Offer Zone
const offerSchema = z.object({ title: z.string().trim().min(2).max(120), brand: z.string().max(80).optional(), category: z.enum(OFFER_CATEGORY_KEYS as [string, ...string[]]).default('OTHER'),
  description: z.string().max(1000).optional(), imageUrl: z.string().max(300).optional(), discountText: z.string().max(60).optional(), code: z.string().trim().max(30).optional(), terms: z.string().max(1000).optional(),
  linkUrl: url.optional(), startsAt: z.coerce.date().optional(), expiresAt: z.coerce.date().optional(), order: z.coerce.number().default(0), featured: z.boolean().default(false), active: z.boolean().default(true) });
r.get('/offers', wrap(async (_req, res) => { res.json({ items: await ClubOffer.find({ deletedAt: null }).sort('order -createdAt').lean() }); }));
r.post('/offers', validate(offerSchema), wrap(async (req, res) => { res.status(201).json(await ClubOffer.create(req.body)); }));
r.put('/offers/:id', validate(offerSchema.partial()), wrap(async (req, res) => { const o = await ClubOffer.findOneAndUpdate({ _id: oid(req.params.id), deletedAt: null }, req.body, { new: true }); if (!o) throw new HttpError(404, 'Offer not found'); res.json(o); }));
r.delete('/offers/:id', wrap(async (req, res) => { await ClubOffer.updateOne({ _id: oid(req.params.id) }, { deletedAt: new Date(), active: false }); res.json({ message: 'Removed' }); }));

// ---- Coupons the admin sells (Pay & Get Discount Coupon)
const planSchema = z.object({ title: z.string().trim().min(2).max(120), brand: z.string().max(80).optional(), description: z.string().max(1000).optional(), imageUrl: z.string().max(300).optional(), terms: z.string().max(1000).optional(),
  price: z.coerce.number().min(0), value: z.coerce.number().min(0), validityDays: z.coerce.number().int().min(1).max(3650).default(30), stock: z.coerce.number().int().min(0).default(0),
  startsAt: z.coerce.date().optional(), expiresAt: z.coerce.date().optional(), order: z.coerce.number().default(0), active: z.boolean().default(true) });
r.get('/coupon-plans', wrap(async (_req, res) => { res.json({ items: await CouponPlan.find({ deletedAt: null }).sort('order -createdAt').lean() }); }));
r.post('/coupon-plans', validate(planSchema), wrap(async (req, res) => { res.status(201).json(await CouponPlan.create(req.body)); }));
r.put('/coupon-plans/:id', validate(planSchema.partial()), wrap(async (req, res) => { const p = await CouponPlan.findOneAndUpdate({ _id: oid(req.params.id), deletedAt: null }, req.body, { new: true }); if (!p) throw new HttpError(404, 'Coupon not found'); res.json(p); }));
r.delete('/coupon-plans/:id', wrap(async (req, res) => { await CouponPlan.updateOne({ _id: oid(req.params.id) }, { deletedAt: new Date(), active: false }); res.json({ message: 'Removed. Coupons already bought still work.' }); }));

// ---- Coupons members bought: find by code or mobile, mark as used, or cancel and refund
r.get('/coupons', wrap(async (req, res) => {
  const { status = '', q = '' } = req.query as Record<string, string>; const now = new Date(); const f: any = {};
  if (status === 'EXPIRED') { f.status = 'ACTIVE'; f.expiresAt = { $lt: now }; } else if (status === 'ACTIVE') { f.status = 'ACTIVE'; f.expiresAt = { $gte: now }; } else if (status) f.status = status;
  const s = q.trim();
  if (s) { const rx = new RegExp(esc(s), 'i'); const us: any[] = await User.find({ role: 'MEMBER', $or: [{ phone: rx }, { firstName: rx }, { lastName: rx }] }).select('_id').limit(200).lean(); f.$or = [{ code: rx }, { user: { $in: us.map((u) => u._id) } }]; }
  const items: any[] = await MemberCoupon.find(f).sort('-createdAt').limit(200).populate('user', 'firstName lastName phone').lean();
  res.json({ items: items.map((c) => ({ ...c, user: who(c.user), status: c.status === 'ACTIVE' && new Date(c.expiresAt) < now ? 'EXPIRED' : c.status })) });
}));
r.put('/coupons/:id/use', validate(z.object({ note: z.string().max(200).optional() })), wrap(async (req, res) => {
  const c: any = await MemberCoupon.findOneAndUpdate({ _id: oid(req.params.id), status: 'ACTIVE', expiresAt: { $gte: new Date() } }, { status: 'USED', usedAt: new Date(), usedNote: req.body.note }, { new: true });
  if (!c) throw new HttpError(400, 'This coupon is already used, cancelled or expired.'); res.json(c);
}));
r.put('/coupons/:id/cancel', wrap(async (req, res) => {
  const c: any = await MemberCoupon.findOneAndUpdate({ _id: oid(req.params.id), status: 'ACTIVE' }, { status: 'CANCELLED', cancelledAt: new Date() }, { new: true });
  if (!c) throw new HttpError(400, 'Only an unused coupon can be cancelled.');
  if (c.price > 0) await credit(c.user, c.price, 'COUPON_REFUND', `Refund for cancelled coupon: ${c.title}`, `COUPONREFUND:${c._id}`);
  res.json({ message: c.price > 0 ? `Cancelled. Rs. ${c.price} was returned to the member's wallet.` : 'Cancelled.' });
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

// ---- Referral program (direct referral only)
r.get('/referrals', wrap(async (_req, res) => {
  const s = await getSettings();
  const items: any[] = await Referral.find({}).sort('-createdAt').limit(300).populate('referrer', 'firstName lastName phone').populate('referred', 'firstName lastName phone').lean();
  res.json({ settings: { referralEnabled: s.referralEnabled !== false, referralReward: s.referralReward ?? 100, referralRewardOn: s.referralRewardOn || 'MEMBERSHIP' },
    items: items.map((x) => ({ id: x._id, referrer: who(x.referrer), referred: who(x.referred), status: x.status, reward: x.reward || 0, createdAt: x.createdAt, rewardedAt: x.rewardedAt })) });
}));
r.put('/referral-settings', validate(z.object({ referralEnabled: z.boolean(), referralReward: z.coerce.number().min(0).max(100000), referralRewardOn: z.enum(['REGISTRATION', 'MEMBERSHIP']) })), wrap(async (req, res) => {
  await AdminSettings.findOneAndUpdate({ key: 'global' }, { $set: req.body }, { upsert: true }); res.json({ message: 'Saved' });
}));
export default r;
