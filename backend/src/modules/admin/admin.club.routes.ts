import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { User, Wallet, Withdrawal, WalletTxn, Referral, Coupon, MemberCoupon, FranchisePartner, AdminSettings, Notification } from '../../models';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { getSettings } from '../../services/settings';
import { credit, debit, round2 } from '../../services/wallet';
import { nextSeq } from '../../services/counter';
import bcrypt from 'bcryptjs';
import { mobileField } from '../../services/mobile';
import { franchiseNumbers } from '../../services/franchise';

// Admin side of: Coupons (+ sell-back requests), Franchise Partners, Wallets, Withdrawals, Referral program.
const r = Router(); r.use(authenticate, requireRole('ADMIN'));
const oid = (id: string) => { if (!isValidObjectId(id)) throw new HttpError(400, 'Invalid id'); return id; };
const esc = (s: string) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const who = (u: any) => (u ? { id: u._id, name: [u.firstName, u.lastName].filter(Boolean).join(' '), phone: u.phone } : null);

// ---- Coupons the members can redeem (and sometimes sell back)
const couponBase = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,20}$/, 'Code: 3-20 letters / numbers'), title: z.string().trim().min(2).max(120), description: z.string().trim().max(300).optional(), category: z.enum(['TOURS','DINEOUT','RESORT','TREKKING','FAMILY_TOUR','SHOPPING','ENTERTAINMENT','OTHER']).default('OTHER'), sellEnabled: z.boolean().default(true), sellApproval: z.boolean().default(false),
  type: z.enum(['FLAT', 'PERCENT']).default('FLAT'), value: z.coerce.number().min(1).max(1000000), maxDiscount: z.coerce.number().min(0).default(0), minSpend: z.coerce.number().min(0).default(0), primeOnly: z.boolean().default(false),
  claimCost: z.coerce.number().min(0).default(0), sellPrice: z.coerce.number().min(0).default(0), stock: z.coerce.number().int().min(0).default(0), perMemberLimit: z.coerce.number().int().min(1).max(100).default(1),
  validTill: z.coerce.date().optional(), active: z.boolean().default(true), order: z.coerce.number().default(0) });
const couponSchema = couponBase.refine((d) => d.type !== 'PERCENT' || d.value <= 100, { message: 'A percent coupon cannot be more than 100', path: ['value'] });
r.get('/coupons', wrap(async (_req, res) => {
  const items: any[] = await Coupon.find({ deletedAt: null }).sort('order -createdAt').lean(); const pend: number = await MemberCoupon.countDocuments({ status: 'SELL_PENDING' });
  res.json({ items, pendingSells: pend });
}));
r.post('/coupons', validate(couponSchema), wrap(async (req, res) => {
  try { res.status(201).json(await Coupon.create(req.body)); } catch (e: any) { if (e?.code === 11000) throw new HttpError(409, 'A coupon with this code already exists.'); throw e; }
}));
r.put('/coupons/:id', validate(couponBase.partial()), wrap(async (req, res) => {
  try { const c = await Coupon.findOneAndUpdate({ _id: oid(req.params.id), deletedAt: null }, req.body, { new: true }); if (!c) throw new HttpError(404, 'Coupon not found'); res.json(c); }
  catch (e: any) { if (e?.code === 11000) throw new HttpError(409, 'A coupon with this code already exists.'); throw e; }
}));
r.delete('/coupons/:id', wrap(async (req, res) => { await Coupon.updateOne({ _id: oid(req.params.id) }, { deletedAt: new Date(), active: false }); res.json({ message: 'Removed' }); }));
// Members who want to sell a coupon back: approving pays the sell price into their wallet (exactly once) and the coupon is SOLD.
r.get('/coupon-sells', wrap(async (req, res) => {
  const status = ['SELL_PENDING', 'SOLD', 'ACTIVE', 'USED'].includes(String(req.query.status)) ? String(req.query.status) : 'SELL_PENDING';
  const items: any[] = await MemberCoupon.find({ status }).sort('-updatedAt').limit(300).populate('user', 'firstName lastName phone').lean();
  res.json({ items: items.map((x) => ({ ...x, user: who(x.user) })) });
}));
r.put('/coupon-sells/:id/review', validate(z.object({ action: z.enum(['approve', 'reject']), note: z.string().trim().max(300).optional() })), wrap(async (req, res) => {
  const id = oid(req.params.id); const { action, note } = req.body;
  if (action === 'reject') {
    if (!note) throw new HttpError(400, 'Enter the reason for declining.');
    const x: any = await MemberCoupon.findOneAndUpdate({ _id: id, status: 'SELL_PENDING' }, { status: 'ACTIVE', adminNote: note, $unset: { sellRequestedAt: 1 } }); if (!x) throw new HttpError(400, 'This request was already handled.');
    await Notification.create({ user: x.user, type: 'INFO', title: 'Coupon sale declined', body: `${x.code}: ${note}. The coupon is back in your active coupons.` }).catch(() => {});
    return res.json({ message: 'Declined. The coupon is back with the member.' });
  }
  const x: any = await MemberCoupon.findOneAndUpdate({ _id: id, status: 'SELL_PENDING' }, { status: 'SOLD', soldAt: new Date(), adminNote: note }); if (!x) throw new HttpError(400, 'This request was already handled.');
  await credit(x.user, x.sellPrice, 'COUPON_SELL', `Sold coupon ${x.code} to the club.`, `CPSELL:${x._id}`); // exactly once
  res.json({ message: `Approved. Rs. ${x.sellPrice} was added to the member's wallet.` });
}));

// ---- Franchise Partners: sub-admins with their own login. The admin creates them, sets the commission % they earn on their members' top-ups; the money goes to the partner's own wallet.
const fpBase = z.object({ name: z.string().trim().min(2).max(120), ownerName: z.string().trim().max(80).optional(), phone: mobileField, email: z.string().trim().email().or(z.literal('')).optional(),
  city: z.string().trim().max(60).optional(), state: z.string().trim().max(60).optional(), address: z.string().trim().max(300).optional(), royaltyPercent: z.coerce.number().min(0).max(100).optional(), referralPercent: z.coerce.number().min(0).max(100).optional(), notes: z.string().trim().max(500).optional() });
const fpView = (f: any, n: any = {}) => ({ ...f, hasLogin: !!f.user, members: n.members || 0, business: n.business || 0, businessThisMonth: n.businessThisMonth || 0, earned: n.earned || 0, wallet: n.wallet || 0, withdrawn: n.withdrawn || 0, pendingWithdrawal: n.pendingWithdrawal || 0, royalty: n.earned || 0, revenue: n.business || 0 });
// Gives a partner that has no login yet (older records) a User account, or changes the password of the existing one.
async function setLogin(f: any, password: string) {
  if (f.user) { await User.updateOne({ _id: f.user }, { passwordHash: await bcrypt.hash(password, 12) }); return; }
  if (!f.phone) throw new HttpError(400, 'Enter the partner\'s login mobile number first.');
  if (await User.exists({ phone: f.phone })) throw new HttpError(409, 'This mobile number already has an account.');
  const email = f.email || `${String(f.code).toLowerCase()}@franchise.local`; if (await User.exists({ email })) throw new HttpError(409, 'This email already has an account.');
  const [first, ...rest] = String(f.ownerName || f.name).split(/\s+/);
  const u: any = await User.create({ role: 'FRANCHISE', email, phone: f.phone, firstName: first, lastName: rest.join(' '), city: f.city, state: f.state, address: f.address, passwordHash: await bcrypt.hash(password, 12), status: f.status === 'ACTIVE' ? 'ACTIVE' : 'SUSPENDED', emailVerified: true });
  await FranchisePartner.updateOne({ _id: f._id }, { user: u._id });
}
const userStatus = (s: string) => (s === 'ACTIVE' ? 'ACTIVE' : 'SUSPENDED');
r.get('/franchises', wrap(async (req, res) => {
  const f: any = {}; if (['PENDING', 'ACTIVE', 'SUSPENDED'].includes(String(req.query.status))) f.status = String(req.query.status);
  const q = String(req.query.q || '').trim(); if (q) { const rx = new RegExp(esc(q), 'i'); f.$or = [{ name: rx }, { city: rx }, { code: rx }, { ownerName: rx }, { phone: rx }]; }
  const [items, all]: any[] = await Promise.all([FranchisePartner.find(f).sort('-createdAt').limit(300).lean(), FranchisePartner.find({}).lean()]);
  const nums: any = await franchiseNumbers(all); const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
  const sum = (k: string) => round2(Object.values(nums).reduce((a: number, x: any) => a + (x[k] || 0), 0));
  res.json({ items: items.map((x: any) => fpView(x, nums[String(x._id)])), stats: { total: all.length, active: all.filter((x: any) => x.status === 'ACTIVE').length, pending: all.filter((x: any) => x.status === 'PENDING').length, newThisMonth: all.filter((x: any) => new Date(x.createdAt) >= month).length,
    revenue: sum('business'), royalty: sum('earned'), members: sum('members'), walletTotal: sum('wallet'), pendingWithdrawal: sum('pendingWithdrawal') } });
}));
r.post('/franchises', validate(fpBase.extend({ status: z.enum(['PENDING', 'ACTIVE']).default('ACTIVE'), password: z.string().min(6, 'Password must be at least 6 characters').max(60) })), wrap(async (req, res) => {
  const { password, ...d } = req.body; const s = await getSettings();
  if (await User.exists({ phone: d.phone })) throw new HttpError(409, 'This mobile number already has an account.');
  const code = `FAC-${1000 + (await nextSeq('franchise'))}`; const email = d.email || `${code.toLowerCase()}@franchise.local`;
  if (await User.exists({ email })) throw new HttpError(409, 'This email already has an account.');
  const [first, ...rest] = String(d.ownerName || d.name).split(/\s+/);
  const u: any = await User.create({ role: 'FRANCHISE', email, phone: d.phone, firstName: first, lastName: rest.join(' '), city: d.city, state: d.state, address: d.address, passwordHash: await bcrypt.hash(password, 12), status: userStatus(d.status), emailVerified: true });
  const f = await FranchisePartner.create({ ...d, email: d.email || undefined, code, user: u._id, royaltyPercent: d.royaltyPercent ?? s.franchiseRoyaltyPercent ?? 10, approvedAt: d.status === 'ACTIVE' ? new Date() : undefined });
  res.status(201).json({ ...fpView(f.toObject()), message: `Franchise created. Login: mobile ${d.phone} with the password you set. Member join code: ${code}.` });
}));
r.put('/franchises/:id', validate(fpBase.partial().extend({ password: z.string().min(6, 'Password must be at least 6 characters').max(60).optional().or(z.literal('')) })), wrap(async (req, res) => {
  const f: any = await FranchisePartner.findById(oid(req.params.id)); if (!f) throw new HttpError(404, 'Franchise partner not found');
  const { password, ...d } = req.body; if (d.phone && d.phone !== f.phone && (await User.exists({ phone: d.phone, _id: { $ne: f.user } }))) throw new HttpError(409, 'This mobile number already has an account.');
  if (d.royaltyPercent !== undefined) { if ((d.referralPercent ?? f.referralPercent) > d.royaltyPercent) d.referralPercent = d.royaltyPercent; } // the referral reward is paid out of the commission, so it can never be higher
  Object.assign(f, d); await f.save();
  if (f.user) { const [first, ...rest] = String(f.ownerName || f.name).split(/\s+/); await User.updateOne({ _id: f.user }, { ...(d.phone ? { phone: d.phone } : {}), ...(d.email ? { email: d.email } : {}), firstName: first, lastName: rest.join(' '), city: f.city, state: f.state, address: f.address }).catch(() => { throw new HttpError(409, 'That email or mobile is already used by another account.'); }); }
  if (password) await setLogin(f.toObject(), password);
  const fresh: any = await FranchisePartner.findById(f._id).lean(); const nums: any = await franchiseNumbers([fresh]); res.json(fpView(fresh, nums[String(f._id)]));
}));
r.put('/franchises/:id/status', validate(z.object({ status: z.enum(['PENDING', 'ACTIVE', 'SUSPENDED']) })), wrap(async (req, res) => {
  const f: any = await FranchisePartner.findByIdAndUpdate(oid(req.params.id), { status: req.body.status, ...(req.body.status === 'ACTIVE' ? { approvedAt: new Date() } : {}) }, { new: true }).lean(); if (!f) throw new HttpError(404, 'Franchise partner not found');
  if (f.user) await User.updateOne({ _id: f.user }, { status: userStatus(req.body.status) });
  res.json(fpView(f));
}));
r.put('/franchises/:id/password', validate(z.object({ password: z.string().min(6, 'Password must be at least 6 characters').max(60) })), wrap(async (req, res) => {
  const f: any = await FranchisePartner.findById(oid(req.params.id)).lean(); if (!f) throw new HttpError(404, 'Franchise partner not found');
  await setLogin(f, req.body.password); res.json({ message: f.user ? 'New password saved. Share it with the partner.' : `Login created. The partner signs in at /franchise/login with mobile ${f.phone} and this password.` });
}));
r.delete('/franchises/:id', wrap(async (req, res) => {
  const f: any = await FranchisePartner.findById(oid(req.params.id)).lean(); if (!f) throw new HttpError(404, 'Franchise partner not found');
  const n: any = (await franchiseNumbers([f]))[String(f._id)];
  if (n.wallet > 0 || n.pendingWithdrawal > 0) throw new HttpError(409, 'This partner still has money in the wallet or a pending withdrawal. Pay it out first, or suspend the partner instead.');
  await FranchisePartner.deleteOne({ _id: f._id }); if (f.user) await User.updateOne({ _id: f.user }, { deletedAt: new Date(), status: 'SUSPENDED' }); await User.updateMany({ franchise: f._id }, { $unset: { franchise: 1 } });
  res.json({ message: 'Deleted' });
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

// ---- Referral program (direct referral only: the friend who invited a member earns a % of that member's first top-up)
r.get('/referrals', wrap(async (_req, res) => {
  const s = await getSettings();
  const items: any[] = await Referral.find({}).sort('-createdAt').limit(300).populate('referrer', 'firstName lastName phone').populate('referred', 'firstName lastName phone').lean();
  res.json({ settings: { referralEnabled: s.referralEnabled !== false, referralPercent: s.referralPercent ?? 10 },
    items: items.map((x) => ({ id: x._id, referrer: who(x.referrer), referred: who(x.referred), status: x.status, reward: x.reward || 0, createdAt: x.createdAt, rewardedAt: x.rewardedAt })) });
}));
r.put('/referral-settings', validate(z.object({ referralEnabled: z.boolean(), referralPercent: z.coerce.number().min(0).max(100) })), wrap(async (req, res) => {
  await AdminSettings.findOneAndUpdate({ key: 'global' }, { $set: req.body }, { upsert: true }); res.json({ message: 'Saved' });
}));
export default r;
