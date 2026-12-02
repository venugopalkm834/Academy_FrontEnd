import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { User, Membership, Payment, Wallet, WalletTxn, Referral, ClubOffer, CouponPlan, MemberCoupon, OFFER_CATEGORIES, OFFER_CATEGORY_KEYS } from '../../models';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { getSettings } from '../../services/settings';
import { computeAccess } from '../../services/access';
import { createOrder, fetchPayment, gatewayEnabled, gatewayKeyId, verifyCheckoutSignature } from '../../services/gateway';
import { settleGatewayPayment } from '../../services/settle';
import { onPaymentSubmitted } from '../../services/events';
import { credit, debit, round2 } from '../../services/wallet';
import { ensureReferralCode } from '../../services/referral';
import { liveFilter } from '../../services/live';

// Member side of: Wallet, Refer & Earn (direct referral), Club Free Offer Zone, Pay & Get Discount Coupon.
const r = Router(); r.use(authenticate, requireRole('MEMBER'));
const needMembership = async (uid: string) => {
  const [s, m]: any[] = await Promise.all([getSettings(), Membership.findOne({ user: uid }).lean()]);
  if (computeAccess(s, m).needsMembershipPayment) throw new HttpError(402, 'Please complete your membership payment to use this.');
};
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const couponCode = () => 'CPN-' + Array.from(crypto.randomBytes(8), (b: number) => ALPHABET[b % ALPHABET.length]).join('');
const couponView = (c: any, now = new Date()) => ({ ...c, status: c.status === 'ACTIVE' && new Date(c.expiresAt) < now ? 'EXPIRED' : c.status });

// ---- Dashboard summary
r.get('/home', wrap(async (req, res) => {
  const uid = req.user!.id; const now = new Date(); const s = await getSettings();
  const [w, offers, coupons, byCat]: any[] = await Promise.all([Wallet.findOne({ user: uid }).lean(), ClubOffer.countDocuments(liveFilter()), MemberCoupon.countDocuments({ user: uid, status: 'ACTIVE', expiresAt: { $gt: now } }),
    ClubOffer.aggregate([{ $match: liveFilter() }, { $group: { _id: '$category', n: { $sum: 1 } } }])]);
  res.json({ balance: w?.balance || 0, offers, activeCoupons: coupons, referral: { enabled: s.referralEnabled !== false, reward: s.referralReward ?? 100 },
    categories: OFFER_CATEGORIES.map((c) => ({ ...c, count: byCat.find((x: any) => x._id === c.value)?.n || 0 })) });
}));

// ---- Wallet
r.get('/wallet', wrap(async (req, res) => {
  const uid = req.user!.id; const s = await getSettings();
  const [w, txns, pending]: any[] = await Promise.all([Wallet.findOne({ user: uid }).lean(), WalletTxn.find({ user: uid }).sort('-createdAt').limit(50).select('-key').lean(),
    Payment.find({ user: uid, purpose: 'WALLET_TOPUP', status: 'UNDER_REVIEW' }).sort('-createdAt').select('amount createdAt transactionId').lean()]);
  res.json({ balance: w?.balance || 0, topupMin: s.topupMin || 100, txns, pending, gateway: { enabled: gatewayEnabled(), keyId: gatewayEnabled() ? gatewayKeyId() : undefined } });
}));
const parseAmount = (v: unknown, min: number): number => {
  const n = round2(Number(v));
  if (!Number.isFinite(n) || n < min) throw new HttpError(400, `The minimum top-up is Rs. ${min}`);
  if (n > 100000) throw new HttpError(400, 'The maximum top-up is Rs. 1,00,000');
  return n;
};
const topupMin = async () => (await getSettings()).topupMin || 100;
// Manual UPI / bank top-up: the admin verifies the screenshot, then the money is added.
r.post('/wallet/topup/manual', validate(z.object({ amount: z.coerce.number(), transactionId: z.string().trim().min(6, 'Enter the transaction / UTR ID').max(40), proofKey: z.string().regex(/^[0-9a-f-]{36}\.[a-z0-9]{2,5}$/, 'Please upload your payment screenshot') })), wrap(async (req, res) => {
  const amount = parseAmount(req.body.amount, await topupMin());
  if ((await Payment.countDocuments({ user: req.user!.id, purpose: 'WALLET_TOPUP', status: 'UNDER_REVIEW' })) >= 3) throw new HttpError(409, 'You already have 3 top-ups waiting for verification. Please wait for the admin to verify them.');
  const p = await Payment.create({ user: req.user!.id, purpose: 'WALLET_TOPUP', amount, method: 'MANUAL', status: 'UNDER_REVIEW', transactionId: req.body.transactionId, proofKey: req.body.proofKey });
  await onPaymentSubmitted(p); res.status(201).json(p);
}));
// Online top-up (Razorpay): step 1 creates the order, step 2 verifies it. Money is added only after the gateway confirms.
r.post('/wallet/topup/checkout', validate(z.object({ amount: z.coerce.number() })), wrap(async (req, res) => {
  const amount = parseAmount(req.body.amount, await topupMin());
  if (!gatewayEnabled()) throw new HttpError(400, 'Online payment is not set up yet. Please use the manual UPI / bank option.');
  const payment: any = new Payment({ user: req.user!.id, purpose: 'WALLET_TOPUP', amount, method: 'GATEWAY', status: 'CREATED', transactionId: 'PENDING-' + crypto.randomUUID() });
  const order = await createOrder(amount, String(payment._id), { purpose: 'WALLET_TOPUP', user: String(req.user!.id) });
  payment.gatewayOrderId = order.id; payment.transactionId = order.id; await payment.save();
  const u: any = await User.findById(req.user!.id).select('firstName lastName email phone');
  res.json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId: gatewayKeyId(), planName: 'Wallet top-up', prefill: { name: [u.firstName, u.lastName].join(' ').trim(), email: u.email, contact: u.phone } });
}));
r.post('/wallet/topup/verify', validate(z.object({ razorpay_order_id: z.string(), razorpay_payment_id: z.string(), razorpay_signature: z.string() })), wrap(async (req, res) => {
  const { razorpay_order_id: orderId, razorpay_payment_id: payId, razorpay_signature: sig } = req.body;
  const p: any = await Payment.findOne({ gatewayOrderId: orderId, user: req.user!.id, purpose: 'WALLET_TOPUP' }); if (!p) throw new HttpError(404, 'Order not found');
  if (p.status === 'APPROVED') return res.json({ message: 'Top-up already confirmed.' });
  if (!verifyCheckoutSignature(orderId, payId, sig)) { await Payment.updateOne({ _id: p._id, status: 'CREATED' }, { status: 'FAILED' }); throw new HttpError(400, 'Payment verification failed.'); }
  const gp = await fetchPayment(payId);
  if (gp.order_id !== orderId || gp.status !== 'captured') throw new HttpError(402, 'Your payment is not confirmed yet. If money was deducted, it will be added to your wallet automatically within a few minutes.');
  const r2 = await settleGatewayPayment(orderId, payId, gp.amount); res.json({ message: r2.message || 'Top-up confirmed.' });
}));

// ---- Refer & Earn (direct referral only: you earn when a friend you invited joins; nothing from your friend's own referrals)
r.get('/referral', wrap(async (req, res) => {
  const uid = req.user!.id; const s = await getSettings(); const code = await ensureReferralCode(uid);
  const rows: any[] = await Referral.find({ referrer: uid }).sort('-createdAt').limit(200).populate('referred', 'firstName lastName phone').lean();
  const rewarded = rows.filter((x) => x.status === 'REWARDED');
  res.json({ enabled: s.referralEnabled !== false, code, reward: s.referralReward ?? 100, rewardOn: s.referralRewardOn || 'MEMBERSHIP',
    stats: { invited: rows.length, rewarded: rewarded.length, pending: rows.length - rewarded.length, earned: round2(rewarded.reduce((a, x) => a + (x.reward || 0), 0)) },
    items: rows.map((x) => ({ name: [x.referred?.firstName, (x.referred?.lastName || '').charAt(0) && (x.referred?.lastName || '').charAt(0) + '.'].filter(Boolean).join(' ') || 'Member', phone: x.referred?.phone ? 'XXXXXX' + String(x.referred.phone).slice(-4) : '', joinedAt: x.createdAt, status: x.status, reward: x.reward || 0 })) });
}));

// ---- Club Free Offer Zone
r.get('/offers', wrap(async (req, res) => {
  const { category = '', q = '' } = req.query as Record<string, string>;
  const f: any = liveFilter(); if (OFFER_CATEGORY_KEYS.includes(category)) f.category = category;
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let items: any[] = await ClubOffer.find(f).sort('-featured order -createdAt').limit(300).lean();
  if (words.length) items = items.filter((o) => { const hay = [o.title, o.brand, o.description, o.discountText].join(' ').toLowerCase(); return words.every((w) => hay.includes(w)); });
  res.json({ items, categories: OFFER_CATEGORIES });
}));

// ---- Pay & Get Discount Coupon (paid from the wallet)
r.get('/coupons/plans', wrap(async (_req, res) => {
  const items: any[] = await CouponPlan.find(liveFilter()).sort('order -createdAt').limit(200).lean();
  res.json({ items: items.map((p) => ({ ...p, soldOut: p.stock > 0 && p.sold >= p.stock, left: p.stock > 0 ? Math.max(0, p.stock - p.sold) : null })) });
}));
r.post('/coupons/buy', validate(z.object({ planId: z.string().length(24) })), wrap(async (req, res) => {
  const uid = req.user!.id; await needMembership(uid);
  // 1. reserve one coupon from the stock (atomic), 2. take the money (atomic, only if the balance is enough), 3. issue the coupon. Any failure undoes the earlier steps.
  const plan: any = await CouponPlan.findOneAndUpdate({ _id: req.body.planId, ...liveFilter(), $or: [{ stock: 0 }, { $expr: { $lt: ['$sold', '$stock'] } }] }, { $inc: { sold: 1 } }, { new: true });
  if (!plan) throw new HttpError(404, 'This coupon is no longer available.');
  let balance = 0;
  try { balance = plan.price > 0 ? await debit(uid, plan.price, 'COUPON', `Bought coupon: ${plan.title}`) : (await Wallet.findOne({ user: uid }).lean() as any)?.balance || 0; }
  catch (e) { await CouponPlan.updateOne({ _id: plan._id }, { $inc: { sold: -1 } }); throw e; }
  let coupon: any = null;
  for (let i = 0; i < 5 && !coupon; i++) {
    try { coupon = await MemberCoupon.create({ user: uid, plan: plan._id, code: couponCode(), title: plan.title, brand: plan.brand, terms: plan.terms, price: plan.price, value: plan.value, expiresAt: new Date(Date.now() + (plan.validityDays || 30) * 864e5) }); }
    catch (e: any) { if (e?.code !== 11000) { if (plan.price > 0) await credit(uid, plan.price, 'COUPON_REFUND', `Refund: ${plan.title}`); await CouponPlan.updateOne({ _id: plan._id }, { $inc: { sold: -1 } }); throw e; } }
  }
  if (!coupon) { if (plan.price > 0) await credit(uid, plan.price, 'COUPON_REFUND', `Refund: ${plan.title}`); await CouponPlan.updateOne({ _id: plan._id }, { $inc: { sold: -1 } }); throw new HttpError(500, 'Could not create your coupon. Your money was returned to the wallet.'); }
  res.status(201).json({ coupon: couponView(coupon.toObject()), balance });
}));
r.get('/coupons/mine', wrap(async (req, res) => { res.json({ items: (await MemberCoupon.find({ user: req.user!.id }).sort('-createdAt').limit(200).lean()).map((c: any) => couponView(c)) }); }));
export default r;
