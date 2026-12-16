import { Router } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { User, Membership, MembershipPlan, Payment, Wallet, WalletTxn, Withdrawal, Referral, Entertainment, EntertainmentBooking, Coupon, MemberCoupon, Notification } from '../../models';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { getSettings } from '../../services/settings';
import { createOrder, fetchPayment, gatewayEnabled, gatewayKeyId, verifyCheckoutSignature } from '../../services/gateway';
import { settleGatewayPayment } from '../../services/settle';
import { onPaymentSubmitted } from '../../services/events';
import { credit, debit, pay, unpay, round2 } from '../../services/wallet';
import { ensureReferralCode } from '../../services/referral';
import { membershipView, buyPlan, isPrime } from '../../services/membership';

// Member side of: Wallet, TAC PRIME plans, Entertainment bookings, Coupons (redeem / sell), Refer & Earn, Withdrawals.
const r = Router(); r.use(authenticate, requireRole('MEMBER'));
const isId = (v: string) => /^[0-9a-f]{24}$/i.test(v);
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rnd = (n: number) => Array.from(crypto.randomBytes(n), (b: number) => ALPHABET[b % ALPHABET.length]).join('');
const tellAdmins = async (title: string, body: string) => { try { const a: any[] = await User.find({ role: 'ADMIN' }).select('_id').lean(); if (a.length) await Notification.insertMany(a.map((x) => ({ user: x._id, type: 'ADMIN', title, body }))); } catch (e: any) { console.error('Notification failed:', e.message); } };
const liveNow = (): any => ({ active: true, deletedAt: null, $and: [{ $or: [{ startsAt: null }, { startsAt: { $exists: false } }, { startsAt: { $lte: new Date() } }] }, { $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gte: new Date() } }] }] });

// ---- Dashboard summary
r.get('/home', wrap(async (req, res) => {
  const uid = req.user!.id; const s = await getSettings();
  const [w, m, coupons, bookings, u]: any[] = await Promise.all([Wallet.findOne({ user: uid }).lean(), Membership.findOne({ user: uid }).lean(), MemberCoupon.countDocuments({ user: uid, status: 'ACTIVE' }),
    EntertainmentBooking.countDocuments({ member: uid, status: 'CONFIRMED' }), User.findById(uid).select('firstName').lean()]);
  const v = membershipView(m); const prime: any = await MembershipPlan.findOne({ tier: 'PRIME', active: true }).sort('order price').lean();
  res.json({ name: u?.firstName || '', balance: w?.balance || 0, benefit: w?.benefit || 0, tier: v.tier, planName: v.planName, validUntil: v.validUntil, coupons, bookings,
    referral: { enabled: s.referralEnabled !== false, percent: s.referralPercent ?? 10 }, prime: prime ? { name: prime.name, price: prime.price, benefitAmount: prime.benefitAmount } : null });
}));

// ---- Wallet
r.get('/wallet', wrap(async (req, res) => {
  const uid = req.user!.id; const s = await getSettings();
  const [w, txns, pending]: any[] = await Promise.all([Wallet.findOne({ user: uid }).lean(), WalletTxn.find({ user: uid }).sort('-createdAt').limit(50).select('-key').lean(),
    Payment.find({ user: uid, purpose: 'WALLET_TOPUP', status: 'UNDER_REVIEW' }).sort('-createdAt').select('amount createdAt transactionId').lean()]);
  res.json({ balance: w?.balance || 0, benefit: w?.benefit || 0, topupMin: s.topupMin || 100, withdrawMin: s.withdrawMin || 100, txns, pending, gateway: { enabled: gatewayEnabled(), keyId: gatewayEnabled() ? gatewayKeyId() : undefined } });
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
// ---- Refer & Earn (direct referral only: you earn a % of the friend's first top-up; nothing from your friend's own referrals)
r.get('/referral', wrap(async (req, res) => {
  const uid = req.user!.id; const s = await getSettings(); const code = await ensureReferralCode(uid);
  const rows: any[] = await Referral.find({ referrer: uid }).sort('-createdAt').limit(200).populate('referred', 'firstName lastName phone').lean();
  const rewarded = rows.filter((x) => x.status === 'REWARDED');
  res.json({ enabled: s.referralEnabled !== false, code, percent: s.referralPercent ?? 10,
    stats: { invited: rows.length, rewarded: rewarded.length, pending: rows.length - rewarded.length, earned: round2(rewarded.reduce((a, x) => a + (x.reward || 0), 0)) },
    items: rows.map((x) => ({ name: [x.referred?.firstName, (x.referred?.lastName || '').charAt(0) && (x.referred?.lastName || '').charAt(0) + '.'].filter(Boolean).join(' ') || 'Member', phone: x.referred?.phone ? 'XXXXXX' + String(x.referred.phone).slice(-4) : '', joinedAt: x.createdAt, status: x.status, reward: x.reward || 0 })) });
}));

// ---- Membership plans (Basic is free; TAC PRIME is bought from the wallet and gives benefit credit)
r.get('/plans', wrap(async (req, res) => {
  const uid = req.user!.id; const [m, plans, w]: any[] = await Promise.all([Membership.findOne({ user: uid }).lean(), MembershipPlan.find({ active: true }).sort('order price').lean(), Wallet.findOne({ user: uid }).lean()]);
  res.json({ view: membershipView(m), plans, balance: w?.balance || 0, benefit: w?.benefit || 0 });
}));
r.post('/membership/buy', validate(z.object({ planId: z.string() })), wrap(async (req, res) => {
  if (!isId(req.body.planId)) throw new HttpError(404, 'Plan not found');
  const plan: any = await MembershipPlan.findOne({ _id: req.body.planId, active: true }); if (!plan) throw new HttpError(404, 'This plan is not available.');
  const message = await buyPlan(req.user!.id, plan); res.status(201).json({ message });
}));

// ---- Entertainment: browse and book (paid from the wallet at once)
async function seatsLeft(ev: any): Promise<number | null> {
  if (!(ev.capacity > 0)) return null;
  const a: any[] = await EntertainmentBooking.aggregate([{ $match: { entertainment: ev._id, status: 'CONFIRMED' } }, { $group: { _id: null, n: { $sum: '$qty' } } }]);
  return Math.max(0, ev.capacity - (a[0]?.n || 0));
}
const evFilter = (): any => { const today = new Date(); today.setHours(0, 0, 0, 0); const f = liveNow(); f.$and.push({ $or: [{ eventDate: null }, { eventDate: { $exists: false } }, { eventDate: { $gte: today } }] }); return f; };
r.get('/entertainment', wrap(async (req, res) => {
  const f = evFilter(); const cat = String(req.query.category || ''); if (['MOVIES', 'CONCERTS', 'THEATRE', 'SPORTS', 'OTHER'].includes(cat)) f.category = cat;
  const q = String(req.query.q || '').trim(); if (q) f.title = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const items: any[] = await Entertainment.find(f).sort('order eventDate -createdAt').limit(60).lean(); const s = await getSettings();
  const out = []; for (const i of items) out.push({ id: i._id, title: i.title, subtitle: i.subtitle, description: i.description, imageUrl: i.imageUrl, venue: i.venue, eventDate: i.eventDate, eventTime: i.eventTime, category: i.category,
    price: i.price, originalPrice: i.originalPrice > i.price ? i.originalPrice : 0, maxPerBooking: i.maxPerBooking, seatsLeft: await seatsLeft(i) });
  res.json({ items: out, feePercent: s.bookingFeePercent || 0 });
}));
// What this member would pay (also used by the booking page to show the total before paying)
async function quote(uid: string, ev: any, qty: number, memberCouponId?: string) {
  const s = await getSettings(); const m: any = await Membership.findOne({ user: uid }).lean(); const view = membershipView(m);
  const plan: any = view.tier === 'PRIME' && m?.plan ? await MembershipPlan.findById(m.plan).lean() : null;
  const subtotal = round2(ev.price * qty); let discount = 0; let mc: any = null;
  if (memberCouponId) {
    if (!isId(memberCouponId)) throw new HttpError(400, 'Invalid coupon');
    mc = await MemberCoupon.findOne({ _id: memberCouponId, user: uid, status: 'ACTIVE' }).lean(); if (!mc) throw new HttpError(400, 'This coupon cannot be used (already used or listed for sale).');
    if (mc.validTill && new Date(mc.validTill) < new Date()) throw new HttpError(400, 'This coupon has expired.');
    if (subtotal < (mc.minSpend || 0)) throw new HttpError(400, `This coupon needs a minimum spend of Rs. ${mc.minSpend}.`);
    const cp: any = await Coupon.findById(mc.coupon).lean(); if (cp?.primeOnly && view.tier !== 'PRIME') throw new HttpError(400, 'This coupon is for TAC PRIME members only.');
    discount = mc.type === 'PERCENT' ? round2((subtotal * (mc.value || 0)) / 100) : round2(mc.value || 0);
    if (mc.type === 'PERCENT' && mc.maxDiscount > 0) discount = Math.min(discount, mc.maxDiscount);
    discount = Math.min(discount, subtotal);
  }
  const taxable = round2(subtotal - discount); const feePct = plan?.waiveBookingFee ? 0 : s.bookingFeePercent || 0; const fee = round2((taxable * feePct) / 100);
  const amount = round2(taxable + fee); const cashback = plan?.bookingCashbackPercent > 0 ? round2((amount * plan.bookingCashbackPercent) / 100) : 0;
  return { subtotal, discount, fee, amount, cashback, feePercent: feePct, mc };
}
const loadEvent = async (id: string) => {
  if (!isId(id)) throw new HttpError(404, 'This event is no longer available.');
  const ev: any = await Entertainment.findOne({ _id: id, ...evFilter() }); if (!ev) throw new HttpError(404, 'This event is no longer available.'); return ev;
};
r.get('/entertainment/:id/quote', wrap(async (req, res) => {
  const ev = await loadEvent(req.params.id); const qty = Math.max(1, Math.min(ev.maxPerBooking, +String(req.query.qty) || 1));
  const q = await quote(req.user!.id, ev, qty, String(req.query.coupon || '') || undefined); const w: any = await Wallet.findOne({ user: req.user!.id }).lean();
  res.json({ qty, subtotal: q.subtotal, discount: q.discount, fee: q.fee, amount: q.amount, cashback: q.cashback, feePercent: q.feePercent, balance: w?.balance || 0, benefit: w?.benefit || 0, seatsLeft: await seatsLeft(ev) });
}));
r.post('/entertainment/bookings', validate(z.object({ entertainmentId: z.string(), qty: z.coerce.number().int().min(1).max(50).default(1), memberCouponId: z.string().optional() })), wrap(async (req, res) => {
  const uid = req.user!.id; const ev = await loadEvent(req.body.entertainmentId); const qty = req.body.qty;
  if (qty > ev.maxPerBooking) throw new HttpError(400, `You can book up to ${ev.maxPerBooking} tickets at a time.`);
  const left = await seatsLeft(ev); if (left !== null && qty > left) throw new HttpError(409, left > 0 ? `Only ${left} seat(s) left.` : 'Sorry, this event is sold out.');
  const q = await quote(uid, ev, qty, req.body.memberCouponId);
  if (q.mc) { const got = await MemberCoupon.findOneAndUpdate({ _id: q.mc._id, user: uid, status: 'ACTIVE' }, { status: 'USED' }); if (!got) throw new HttpError(409, 'This coupon was just used.'); }
  const freeCoupon = async () => { if (q.mc) await MemberCoupon.updateOne({ _id: q.mc._id, status: 'USED' }, { status: 'ACTIVE', $unset: { usedOn: 1 } }); };
  let split = { fromBenefit: 0, fromCash: 0, balance: 0 };
  try { if (q.amount > 0) split = await pay(uid, q.amount, 'BOOKING', `Booking: ${ev.title} x ${qty}`); } catch (e) { await freeCoupon(); throw e; }
  let b: any = null;
  try {
    for (let i = 0; i < 5 && !b; i++) {
      try { b = await EntertainmentBooking.create({ bookingNo: 'CE' + Date.now().toString(36).toUpperCase() + rnd(2), member: uid, entertainment: ev._id, qty, subtotal: q.subtotal, discount: q.discount, fee: q.fee, amount: q.amount,
        fromBenefit: split.fromBenefit, fromCash: split.fromCash, cashback: q.cashback, memberCoupon: q.mc?._id, couponCode: q.mc?.code, snapshot: { title: ev.title, eventDate: ev.eventDate, eventTime: ev.eventTime, venue: ev.venue, price: ev.price, category: ev.category } }); }
      catch (e: any) { if (e?.code !== 11000) throw e; }
    }
    if (!b) throw new HttpError(500, 'Could not save your booking.');
    if (ev.capacity > 0) { const a: any[] = await EntertainmentBooking.aggregate([{ $match: { entertainment: ev._id, status: 'CONFIRMED' } }, { $group: { _id: null, n: { $sum: '$qty' } } }]); if ((a[0]?.n || 0) > ev.capacity) { await EntertainmentBooking.deleteOne({ _id: b._id }); b = null; throw new HttpError(409, 'Sorry, the last seats were just taken. You were not charged.'); } } // two people booking at the same moment
  } catch (e) {
    if (q.amount > 0) await unpay(uid, split, 'BOOKING_REFUND', `Booking could not be completed: ${ev.title}`, `BKUNDO:${uid}:${ev._id}:${Date.now()}`);
    await freeCoupon(); throw e;
  }
  if (q.mc) await MemberCoupon.updateOne({ _id: q.mc._id }, { usedOn: b._id });
  if (q.cashback > 0) await credit(uid, q.cashback, 'CASHBACK', `${ev.title}: TAC PRIME booking cashback`, `CASHBACK:${b._id}`);
  await tellAdmins('New entertainment booking', `${b.bookingNo}: ${qty} x "${ev.title}", Rs. ${q.amount}.`);
  res.status(201).json({ booking: b.toObject(), balance: split.balance });
}));
r.get('/entertainment/bookings', wrap(async (req, res) => { res.json({ items: await EntertainmentBooking.find({ member: req.user!.id }).sort('-createdAt').limit(100).lean() }); }));

// ---- Coupons: redeem (claim) from the catalog, use on a booking, or sell back to the club
r.get('/coupons', wrap(async (req, res) => {
  const uid = req.user!.id; const prime = await isPrime(uid);
  const f: any = { active: true, deletedAt: null, $and: [{ $or: [{ validTill: null }, { validTill: { $exists: false } }, { validTill: { $gte: new Date() } }] }] };
  const [items, mine]: any[] = await Promise.all([Coupon.find(f).sort('order -createdAt').limit(100).lean(), MemberCoupon.aggregate([{ $match: { user: new mongoose.Types.ObjectId(uid) } }, { $group: { _id: '$coupon', n: { $sum: 1 } } }])]);
  const got = new Map(mine.map((x: any) => [String(x._id), x.n]));
  res.json({ prime, items: items.map((c: any) => ({ id: c._id, code: c.code, title: c.title, description: c.description, type: c.type, value: c.value, maxDiscount: c.maxDiscount, minSpend: c.minSpend, primeOnly: c.primeOnly, claimCost: c.claimCost,
    sellPrice: c.sellEnabled === false ? 0 : c.sellPrice, category: c.category, validTill: c.validTill, soldOut: c.stock > 0 && c.claimed >= c.stock, claimedByMe: got.get(String(c._id)) || 0, limit: c.perMemberLimit, locked: c.primeOnly && !prime })) });
}));
r.post('/coupons/:id/claim', wrap(async (req, res) => {
  const uid = req.user!.id; if (!isId(req.params.id)) throw new HttpError(404, 'Coupon not found');
  const c: any = await Coupon.findOne({ _id: req.params.id, active: true, deletedAt: null }).lean(); if (!c) throw new HttpError(404, 'This coupon is not available.');
  if (c.validTill && new Date(c.validTill) < new Date()) throw new HttpError(400, 'This coupon has expired.');
  if (c.primeOnly && !(await isPrime(uid))) throw new HttpError(403, 'This coupon is for TAC PRIME members only.');
  if ((await MemberCoupon.countDocuments({ user: uid, coupon: c._id })) >= (c.perMemberLimit || 1)) throw new HttpError(409, 'You have already redeemed this coupon.');
  const held: any = await Coupon.findOneAndUpdate({ _id: c._id, ...(c.stock > 0 ? { $expr: { $lt: ['$claimed', '$stock'] } } : {}) }, { $inc: { claimed: 1 } });
  if (!held) throw new HttpError(409, 'Sorry, this coupon is fully redeemed.');
  const undoHold = () => Coupon.updateOne({ _id: c._id }, { $inc: { claimed: -1 } });
  let split = { fromBenefit: 0, fromCash: 0, balance: 0 };
  try { if (c.claimCost > 0) split = await pay(uid, c.claimCost, 'COUPON_BUY', `Coupon ${c.code}`); } catch (e) { await undoHold(); throw e; }
  try { const mc = await MemberCoupon.create({ user: uid, coupon: c._id, code: `${c.code}-${rnd(4)}`, title: c.title, type: c.type, value: c.value, maxDiscount: c.maxDiscount, minSpend: c.minSpend, category: c.category, sellApproval: c.sellApproval === true, sellPrice: c.sellEnabled === false ? 0 : c.sellPrice, validTill: c.validTill, paidCost: c.claimCost }); res.status(201).json({ message: `${c.code} is now in My Coupons.`, coupon: mc }); }
  catch (e) { if (c.claimCost > 0) await unpay(uid, split, 'BOOKING_REFUND', `Coupon ${c.code} could not be issued`, `CPUNDO:${uid}:${c._id}:${Date.now()}`); await undoHold(); throw e; }
}));
r.get('/coupons/mine', wrap(async (req, res) => { res.json({ items: await MemberCoupon.find({ user: req.user!.id }).sort('-createdAt').limit(200).lean() }); }));
r.post('/coupons/mine/:id/sell', wrap(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, 'Coupon not found');
  const mc: any = await MemberCoupon.findOne({ _id: req.params.id, user: req.user!.id }).lean(); if (!mc) throw new HttpError(404, 'Coupon not found');
  const src: any = await Coupon.findById(mc.coupon).select('sellEnabled sellApproval').lean();
  if (!(mc.sellPrice > 0) || src?.sellEnabled === false) throw new HttpError(400, 'This coupon cannot be sold.');
  if (mc.validTill && new Date(mc.validTill) < new Date()) throw new HttpError(400, 'This coupon has expired.');
  if (src?.sellApproval !== true) { // one tap: the coupon is sold and the money reaches the wallet at once
    const sold = await MemberCoupon.findOneAndUpdate({ _id: mc._id, status: 'ACTIVE' }, { status: 'SOLD', soldAt: new Date() }); if (!sold) throw new HttpError(409, 'Only an unused coupon can be sold.');
    try { await credit(req.user!.id, mc.sellPrice, 'COUPON_SELL', `Sold coupon ${mc.code}.`, `CPSELL:${mc._id}`); }
    catch (e) { await MemberCoupon.updateOne({ _id: mc._id }, { status: 'ACTIVE', $unset: { soldAt: 1 } }); throw e; }
    return res.json({ message: `Sold! Rs. ${mc.sellPrice} was added to your wallet.`, instant: true });
  }
  const x = await MemberCoupon.findOneAndUpdate({ _id: mc._id, status: 'ACTIVE' }, { status: 'SELL_PENDING', sellRequestedAt: new Date() }); if (!x) throw new HttpError(409, 'Only an unused coupon can be sold.');
  await tellAdmins('Coupon sell request', `A member wants to sell ${mc.code} for Rs. ${mc.sellPrice}. Please review it under Coupons.`); res.json({ message: `Sell request sent. Rs. ${mc.sellPrice} will be added to your wallet when the admin approves.` });
}));
r.post('/coupons/mine/:id/unlist', wrap(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, 'Coupon not found');
  const x = await MemberCoupon.findOneAndUpdate({ _id: req.params.id, user: req.user!.id, status: 'SELL_PENDING' }, { status: 'ACTIVE', $unset: { sellRequestedAt: 1 } }); if (!x) throw new HttpError(409, 'This coupon is not listed for sale.');
  res.json({ message: 'Removed from sale. The coupon is back in your active coupons.' });
}));

// ---- Withdraw earnings (referral cashback, coupon sales, booking cashback) to a bank / UPI account
const bankSchema = z.object({ accountName: z.string().trim().min(2).max(80), bankName: z.string().trim().min(2).max(80), accountNumber: z.string().trim().regex(/^\d{6,20}$/, 'Enter a valid account number'),
  ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code (e.g. SBIN0001234)'), upiId: z.string().trim().max(60).optional() });
// What can be withdrawn: referral, coupon-sale and cashback income earned, minus what was already asked for, and never more than the balance (top-ups cannot be withdrawn).
async function withdrawable(uid: string) {
  const [w, inc, out]: any[] = await Promise.all([Wallet.findOne({ user: uid }).lean(), WalletTxn.aggregate([{ $match: { user: new mongoose.Types.ObjectId(uid), type: { $in: ['REFERRAL', 'COUPON_SELL', 'CASHBACK'] }, direction: 'CREDIT' } }, { $group: { _id: null, t: { $sum: '$amount' } } }]),
    Withdrawal.aggregate([{ $match: { user: new mongoose.Types.ObjectId(uid), status: { $in: ['PENDING', 'PAID'] } } }, { $group: { _id: null, t: { $sum: '$amount' } } }])]);
  const earned = round2(inc[0]?.t || 0), taken = round2(out[0]?.t || 0);
  return { earned, withdrawn: taken, available: Math.max(0, round2(Math.min(w?.balance || 0, earned - taken))) };
}
r.get('/withdrawals', wrap(async (req, res) => {
  const uid = req.user!.id; const s = await getSettings();
  const [u, items, wd]: any[] = await Promise.all([User.findById(uid).select('bank').lean(), Withdrawal.find({ user: uid }).sort('-createdAt').limit(100).select('-bank').lean(), withdrawable(uid)]);
  res.json({ bank: u?.bank || null, min: s.withdrawMin || 100, ...wd, items });
}));
r.put('/bank', validate(bankSchema), wrap(async (req, res) => { await User.updateOne({ _id: req.user!.id }, { bank: req.body }); res.json({ message: 'Bank details saved.' }); }));
r.post('/withdrawals', validate(z.object({ amount: z.coerce.number() })), wrap(async (req, res) => {
  const uid = req.user!.id; const s = await getSettings(); const min = s.withdrawMin || 100; const amount = round2(req.body.amount);
  if (!Number.isFinite(amount) || amount < min) throw new HttpError(400, `The minimum withdrawal is Rs. ${min}`);
  const u: any = await User.findById(uid).select('bank').lean(); if (!u?.bank?.accountNumber || !u.bank.ifsc) throw new HttpError(400, 'Please save your bank details first.');
  const wd = await withdrawable(uid); if (amount > wd.available) throw new HttpError(400, `You can withdraw up to Rs. ${wd.available} (your referral, coupon-sale and cashback income).`);
  if (await Withdrawal.exists({ user: uid, status: 'PENDING' })) throw new HttpError(409, 'You already have a withdrawal waiting for the admin. Please wait until it is paid.');
  await debit(uid, amount, 'WITHDRAWAL', 'Withdrawal requested (held until paid).');
  try { await Withdrawal.create({ user: uid, amount, bank: u.bank }); }
  catch (e) { await credit(uid, amount, 'WITHDRAWAL_REFUND', 'Withdrawal could not be created.'); throw e; }
  res.status(201).json({ message: 'Withdrawal requested. The admin will pay it to your bank account.' });
}));

export default r;
