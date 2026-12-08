import { Router } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { User, Membership, Payment, Wallet, WalletTxn, Withdrawal, SpinLog, Referral, ClubOffer, OfferBooking, Task, TaskClaim, Notification, OFFER_CATEGORIES, OFFER_CATEGORY_KEYS } from '../../models';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { getSettings } from '../../services/settings';
import { computeAccess } from '../../services/access';
import { createOrder, fetchPayment, gatewayEnabled, gatewayKeyId, verifyCheckoutSignature } from '../../services/gateway';
import { settleGatewayPayment } from '../../services/settle';
import { onPaymentSubmitted } from '../../services/events';
import { spinConfig, pickPrize, todayIST } from '../../services/spin';
import { credit, debit, round2 } from '../../services/wallet';
import { ensureReferralCode } from '../../services/referral';
import { liveFilter } from '../../services/live';

// Member side of: Wallet, Refer & Earn (direct referral), Offers & Bookings, Task & Earn, Spin & Win, Withdrawals.
const r = Router(); r.use(authenticate, requireRole('MEMBER'));
const needMembership = async (uid: string) => {
  const [s, m]: any[] = await Promise.all([getSettings(), Membership.findOne({ user: uid }).lean()]);
  if (computeAccess(s, m).needsMembershipPayment) throw new HttpError(402, 'Please complete your membership payment to use this.');
};
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const bookingNo = () => 'BK-' + Array.from(crypto.randomBytes(8), (b: number) => ALPHABET[b % ALPHABET.length]).join('');
const isId = (v: string) => /^[0-9a-f]{24}$/i.test(v);
const tellAdmins = async (title: string, body: string) => { try { const a: any[] = await User.find({ role: 'ADMIN' }).select('_id').lean(); if (a.length) await Notification.insertMany(a.map((x) => ({ user: x._id, type: 'ADMIN', title, body }))); } catch (e: any) { console.error('Notification failed:', e.message); } };

// ---- Dashboard summary
r.get('/home', wrap(async (req, res) => {
  const uid = req.user!.id; const s = await getSettings(); const sc = await spinConfig();
  const [w, tasks, byCat, bookings]: any[] = await Promise.all([Wallet.findOne({ user: uid }).lean(), Task.countDocuments(liveFilter()),
    ClubOffer.aggregate([{ $match: liveFilter() }, { $group: { _id: '$category', n: { $sum: 1 } } }]), OfferBooking.countDocuments({ user: uid, status: { $ne: 'CANCELLED' } })]);
  res.json({ balance: w?.balance || 0, tasks, bookings, referral: { enabled: s.referralEnabled !== false, reward: s.referralReward ?? 100 }, spin: { enabled: sc.enabled, cost: sc.cost },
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

// ---- Offers and bookings (courses, shopping, tour packages, events)
const offerView = (o: any) => ({ ...o, sold: undefined, soldOut: o.stock > 0 && o.sold >= o.stock, left: o.stock > 0 ? Math.max(0, o.stock - o.sold) : null, bookable: o.price > 0 });
r.get('/offers', wrap(async (req, res) => {
  const { category = '', q = '' } = req.query as Record<string, string>;
  const f: any = liveFilter(); if (OFFER_CATEGORY_KEYS.includes(category)) f.category = category;
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let items: any[] = await ClubOffer.find(f).sort('-featured order -createdAt').limit(300).lean();
  if (words.length) items = items.filter((o) => { const hay = [o.title, o.brand, o.description, o.discountText].join(' ').toLowerCase(); return words.every((w) => hay.includes(w)); });
  res.json({ items: items.map(offerView), categories: OFFER_CATEGORIES });
}));
r.get('/offers/:id', wrap(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, 'Offer not found');
  const o: any = await ClubOffer.findOne({ _id: req.params.id, ...liveFilter() }).lean(); if (!o) throw new HttpError(404, 'This offer is no longer available.');
  const w: any = await Wallet.findOne({ user: req.user!.id }).lean();
  res.json({ offer: offerView(o), balance: w?.balance || 0 });
}));
// Book one item: 1. check the admin's limits, 2. reserve the units (atomic), 3. take the money from the wallet (atomic, only if the balance is enough), 4. save the booking. A failure undoes the earlier steps.
// The returned rollback() puts everything back (used when a later item of the same cart fails).
async function bookOne(uid: string, offerId: string, qty: number, note?: string) {
  if (!isId(offerId)) throw new HttpError(404, 'Offer not found');
  const o: any = await ClubOffer.findOne({ _id: offerId, ...liveFilter(), price: { $gt: 0 } }).lean(); if (!o) throw new HttpError(404, 'This item cannot be booked right now.');
  const minQty = o.minQty || 1;
  if (qty < minQty) throw new HttpError(400, `${o.title}: the minimum is ${minQty} ${o.unitLabel || 'unit'}(s).`);
  if (o.maxQty > 0 && qty > o.maxQty) throw new HttpError(400, `${o.title}: you can book at most ${o.maxQty} at a time.`);
  const amount = round2(o.price * qty); if (amount < (o.minAmount || 0)) throw new HttpError(400, `${o.title}: the minimum amount is Rs. ${o.minAmount}. Please increase the quantity.`);
  const held: any = await ClubOffer.findOneAndUpdate({ _id: o._id, ...(o.stock > 0 ? { $expr: { $lte: [{ $add: ['$sold', qty] }, '$stock'] } } : {}) }, { $inc: { sold: qty } });
  if (!held) throw new HttpError(409, `${o.title}: not enough left. Please reduce the quantity.`);
  const undo = async () => { await ClubOffer.updateOne({ _id: o._id }, { $inc: { sold: -qty } }); };
  let balance = 0; try { balance = await debit(uid, amount, 'BOOKING', `Booking: ${o.title} × ${qty}`); } catch (e) { await undo(); throw e; }
  let b: any = null;
  for (let i = 0; i < 5 && !b; i++) {
    try { b = await OfferBooking.create({ bookingNo: bookingNo(), user: uid, offer: o._id, title: o.title, brand: o.brand, category: o.category, unitPrice: o.price, qty, amount, note }); }
    catch (e: any) { if (e?.code !== 11000) { await credit(uid, amount, 'BOOKING_REFUND', `Refund: ${o.title}`); await undo(); throw e; } }
  }
  if (!b) { await credit(uid, amount, 'BOOKING_REFUND', `Refund: ${o.title}`); await undo(); throw new HttpError(500, 'Could not save your booking. Your money was returned to the wallet.'); }
  const rollback = async () => { await OfferBooking.deleteOne({ _id: b._id }); await credit(uid, amount, 'BOOKING_REFUND', `Refund: ${o.title}`); await undo(); };
  return { b, o, amount, balance, rollback };
}
r.post('/offers/:id/book', validate(z.object({ qty: z.coerce.number().int().min(1).max(10000), note: z.string().trim().max(300).optional() })), wrap(async (req, res) => {
  const uid = req.user!.id; await needMembership(uid);
  const x = await bookOne(uid, req.params.id, req.body.qty, req.body.note);
  await tellAdmins('New booking', `${x.o.title} × ${req.body.qty} (Rs. ${x.amount}), ${x.b.bookingNo}. Please confirm it.`);
  res.status(201).json({ booking: x.b.toObject(), balance: x.balance });
}));
// Cart checkout: every item is booked and paid from the wallet, or none is (a failure returns the earlier items' money and stock).
r.post('/cart/checkout', validate(z.object({ items: z.array(z.object({ offer: z.string(), qty: z.coerce.number().int().min(1).max(10000) })).min(1).max(30), note: z.string().trim().max(300).optional() })), wrap(async (req, res) => {
  const uid = req.user!.id; await needMembership(uid);
  const ids = req.body.items.map((i: any) => i.offer); if (new Set(ids).size !== ids.length) throw new HttpError(400, 'The same item is in the cart twice.');
  const done: Awaited<ReturnType<typeof bookOne>>[] = [];
  try { for (const i of req.body.items) done.push(await bookOne(uid, i.offer, i.qty, req.body.note)); }
  catch (e) { for (const d of done.reverse()) { try { await d.rollback(); } catch (er: any) { console.error('Cart rollback failed:', er.message); } } throw e; }
  await tellAdmins('New booking', `Cart order of ${done.length} item(s), Rs. ${round2(done.reduce((a, d) => a + d.amount, 0))}: ${done.map((d) => d.b.bookingNo).join(', ')}. Please confirm them under Bookings.`);
  res.status(201).json({ bookings: done.map((d) => d.b.toObject()), total: round2(done.reduce((a, d) => a + d.amount, 0)), balance: done[done.length - 1].balance });
}));
r.get('/bookings', wrap(async (req, res) => { res.json({ items: await OfferBooking.find({ user: req.user!.id }).sort('-createdAt').limit(100).lean() }); }));

// ---- Task & Earn
async function referralProgress(uid: string, t: any): Promise<number> {
  const f: any = { referrer: uid }; if (t.startsAt) f.createdAt = { $gte: t.startsAt };
  const rows: any[] = await Referral.find(f).select('referred').lean();
  if (t.countOn === 'REGISTERED') return rows.length;
  return rows.length ? Membership.countDocuments({ user: { $in: rows.map((x) => x.referred) }, status: 'ACTIVE' }) : 0;
}
r.get('/tasks', wrap(async (req, res) => {
  const uid = req.user!.id;
  const [tasks, claims]: any[] = await Promise.all([Task.find(liveFilter()).sort('order -createdAt').limit(100).lean(), TaskClaim.find({ user: uid }).sort('createdAt').lean()]);
  const items = [];
  for (const t of tasks) {
    const mine = [...claims].reverse().find((c: any) => String(c.task) === String(t._id));
    const progress = t.kind === 'REFERRALS' ? await referralProgress(uid, t) : 0;
    items.push({ ...t, progress, done: t.kind === 'REFERRALS' && progress >= t.target, claim: mine ? { status: mine.status, adminNote: mine.adminNote, note: mine.note } : null });
  }
  res.json({ items });
}));
r.post('/tasks/:id/claim', validate(z.object({ note: z.string().trim().max(500).optional() })), wrap(async (req, res) => {
  const uid = req.user!.id; if (!isId(req.params.id)) throw new HttpError(404, 'Task not found'); await needMembership(uid);
  const t: any = await Task.findOne({ _id: req.params.id, ...liveFilter() }).lean(); if (!t) throw new HttpError(404, 'This task is no longer available.');
  const progress = t.kind === 'REFERRALS' ? await referralProgress(uid, t) : 0;
  if (t.kind === 'REFERRALS' && progress < t.target) throw new HttpError(400, `Not finished yet: ${progress} of ${t.target} done.`);
  if (t.kind === 'MANUAL' && !(req.body.note && req.body.note.length >= 3)) throw new HttpError(400, 'Please describe what you did (for example the friend\'s name or order number) so the admin can check it.');
  try { await TaskClaim.create({ user: uid, task: t._id, note: req.body.note, progress, claimKey: `${uid}:${t._id}` }); }
  catch (e: any) { if (e?.code === 11000) throw new HttpError(409, 'You have already claimed this task.'); throw e; }
  await tellAdmins('Task claimed', `A member claimed the task "${t.title}". Please review it under Tasks.`);
  res.status(201).json({ message: 'Claim sent. The admin will check it and your reward will follow.' });
}));

// ---- Withdraw referral income (needs bank / UPI details)
const bankSchema = z.object({ accountName: z.string().trim().min(2).max(80), bankName: z.string().trim().min(2).max(80), accountNumber: z.string().trim().regex(/^\d{6,20}$/, 'Enter a valid account number'),
  ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid IFSC code (e.g. SBIN0001234)'), upiId: z.string().trim().max(60).optional() });
// What can be withdrawn: referral, Spin & Win and task income earned, minus what was already asked for, and never more than the balance (top-ups cannot be withdrawn).
async function withdrawable(uid: string) {
  const [w, inc, out]: any[] = await Promise.all([Wallet.findOne({ user: uid }).lean(), WalletTxn.aggregate([{ $match: { user: new mongoose.Types.ObjectId(uid), type: { $in: ['REFERRAL', 'SPIN', 'TASK'] }, direction: 'CREDIT' } }, { $group: { _id: null, t: { $sum: '$amount' } } }]),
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
  const wd = await withdrawable(uid); if (amount > wd.available) throw new HttpError(400, `You can withdraw up to Rs. ${wd.available} (your referral, spin and task income).`);
  if (await Withdrawal.exists({ user: uid, status: 'PENDING' })) throw new HttpError(409, 'You already have a withdrawal waiting for the admin. Please wait until it is paid.');
  await debit(uid, amount, 'WITHDRAWAL', 'Withdrawal requested (held until paid).');
  try { await Withdrawal.create({ user: uid, amount, bank: u.bank }); }
  catch (e) { await credit(uid, amount, 'WITHDRAWAL_REFUND', 'Withdrawal could not be created.'); throw e; }
  res.status(201).json({ message: 'Withdrawal requested. The admin will pay it to your bank account.' });
}));

// ---- Spin & Win: each spin costs an entry fee (admin sets it), the prize goes straight to the wallet
let spinIndexReady = false;
async function ensureSpinIndex() { if (spinIndexReady) return; try { await SpinLog.collection.dropIndex('user_1_day_1'); } catch { /* already gone */ } try { await SpinLog.createIndexes(); } catch { /* ignore */ } spinIndexReady = true; }
r.get('/spin', wrap(async (req, res) => {
  const uid = req.user!.id; const c = await spinConfig(); const day = todayIST();
  const [used, hist, w, sum]: any[] = await Promise.all([SpinLog.countDocuments({ user: uid, day }), SpinLog.find({ user: uid }).sort('-createdAt').limit(10).lean(), Wallet.findOne({ user: uid }).lean(),
    SpinLog.aggregate([{ $match: { user: new mongoose.Types.ObjectId(uid) } }, { $group: { _id: null, t: { $sum: '$amount' }, n: { $sum: 1 } } }])]);
  res.json({ enabled: c.enabled, cost: c.cost, balance: w?.balance || 0, prizes: c.prizes.map((p) => ({ label: p.label, amount: p.amount, gift: !!p.gift })),
    totalWon: round2(sum[0]?.t || 0), spins: sum[0]?.n || 0, history: hist.map((h: any) => ({ day: h.day, amount: h.amount, label: h.label, gift: !!h.gift, giftStatus: h.giftStatus, adminNote: h.adminNote })) });
}));
r.post('/spin', wrap(async (req, res) => {
  const uid = req.user!.id; const c = await spinConfig(); if (!c.enabled) throw new HttpError(403, 'Spin & Win is not running right now.');
  await needMembership(uid); await ensureSpinIndex();
  const day = todayIST(); const used = await SpinLog.countDocuments({ user: uid, day });
  const i = pickPrize(c.prizes); const prize = c.prizes[i]; if (!prize) throw new HttpError(503, 'Spin & Win is not set up yet.');
  const n = used + 1;
  if (c.cost > 0) { try { await debit(uid, c.cost, 'SPIN', `Spin & Win entry fee`); } catch (e: any) { if (e?.status === 402) throw new HttpError(402, `A spin costs Rs. ${c.cost}. Please top up your wallet.`); throw e; } }
  const refund = async () => { if (c.cost > 0) await credit(uid, c.cost, 'SPIN_REFUND', 'Spin & Win entry fee returned', `SPINREFUND:${uid}:${day}:${n}`); };
  try { await SpinLog.create({ user: uid, day, n, amount: prize.gift ? 0 : prize.amount, label: prize.label, ...(prize.gift ? { gift: true, giftStatus: 'PENDING' } : {}) }); }
  catch (e: any) { await refund(); if (e?.code === 11000) throw new HttpError(409, 'Your spin did not go through. Your fee was returned. Please try again.'); throw e; }
  try { if (!prize.gift && prize.amount > 0) await credit(uid, prize.amount, 'SPIN', `Spin & Win: ${prize.label}`, `SPIN:${uid}:${day}:${n}`); }
  catch (e) { await SpinLog.deleteOne({ user: uid, day, n }); await refund(); throw e; } // the prize could not be paid, so the fee goes back and the member can try again
  if (prize.gift) await tellAdmins('Spin & Win package won', `A member won "${prize.label}" on Spin & Win. Please arrange it under Spin & Win.`);
  const w: any = await Wallet.findOne({ user: uid }).lean();
  res.json({ index: i, prize, cost: c.cost, balance: w?.balance || 0 });
}));
export default r;
