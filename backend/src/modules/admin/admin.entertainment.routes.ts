import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { Entertainment, EntertainmentBooking, MemberCoupon } from '../../models';
import { unpay, debit } from '../../services/wallet';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';

// Admin manages the Club Entertainment list (any number of items) and sees the bookings. Payments are approved in Admin > Payments (or from the bookings tab).
const r = Router(); r.use(authenticate, requireRole('ADMIN'));
const oid = (id: string) => { if (!isValidObjectId(id)) throw new HttpError(400, 'Invalid id'); return id; };
const schema0 = z.object({ title: z.string().trim().min(2).max(120), category: z.enum(['MOVIES', 'CONCERTS', 'THEATRE', 'SPORTS', 'OTHER']).default('OTHER'), subtitle: z.string().max(160).optional(), description: z.string().max(2000).optional(), imageUrl: z.string().max(300).optional(), venue: z.string().max(160).optional(),
  eventDate: z.coerce.date().optional(), eventTime: z.string().max(40).optional(), price: z.coerce.number().min(0).default(0), originalPrice: z.coerce.number().min(0).default(0), capacity: z.coerce.number().int().min(0).default(0), maxPerBooking: z.coerce.number().int().min(1).max(50).default(10),
  startsAt: z.coerce.date().optional(), expiresAt: z.coerce.date().optional(), order: z.coerce.number().default(0), active: z.boolean().default(true) });

const offerOk = (d: any) => !d.originalPrice || d.price === undefined || d.originalPrice > d.price;
const schema = schema0.refine(offerOk, { message: 'The original price must be higher than the offer price', path: ['originalPrice'] });

r.get('/entertainment', wrap(async (_req, res) => {
  const items: any[] = await Entertainment.find({ deletedAt: null }).sort('order -createdAt').lean();
  const agg: any[] = await EntertainmentBooking.aggregate([{ $match: { status: 'CONFIRMED' } }, { $group: { _id: '$entertainment', n: { $sum: '$qty' }, amount: { $sum: '$amount' } } }]);
  res.json({ items: items.map((i) => { const a = agg.find((x) => String(x._id) === String(i._id)); return { ...i, confirmedQty: a?.n || 0, collected: a?.amount || 0 }; }) });
}));
r.post('/entertainment', validate(schema), wrap(async (req, res) => { res.status(201).json(await Entertainment.create(req.body)); }));
r.put('/entertainment/:id', validate(schema0.partial().refine(offerOk, { message: 'The original price must be higher than the offer price', path: ['originalPrice'] })), wrap(async (req, res) => { const e = await Entertainment.findOneAndUpdate({ _id: oid(req.params.id), deletedAt: null }, req.body, { new: true }); if (!e) throw new HttpError(404, 'Not found'); res.json(e); }));
r.delete('/entertainment/:id', wrap(async (req, res) => { await Entertainment.updateOne({ _id: oid(req.params.id) }, { deletedAt: new Date(), active: false }); res.json({ message: 'Removed' }); }));

r.get('/entertainment-bookings', wrap(async (req, res) => {
  const status = String(req.query.status || ''); const q = String(req.query.q || '').trim().toLowerCase();
  let items: any[] = await EntertainmentBooking.find(['CONFIRMED', 'CANCELLED'].includes(status) ? { status } : {}).sort('-createdAt').limit(300).populate('member', 'firstName lastName phone email').lean();
  if (q) items = items.filter((b) => [b.bookingNo, b.snapshot?.title, b.member?.firstName, b.member?.lastName, b.member?.phone].join(' ').toLowerCase().includes(q));
  res.json({ items });
}));
// Cancelling refunds exactly what the member paid (benefit credit back to benefit, cash back to cash), returns the coupon and takes back the cashback when the money is still in the wallet.
r.put('/entertainment-bookings/:id/cancel', validate(z.object({ note: z.string().trim().min(3, 'Enter the reason').max(300) })), wrap(async (req, res) => {
  const b: any = await EntertainmentBooking.findOneAndUpdate({ _id: oid(req.params.id), status: 'CONFIRMED' }, { status: 'CANCELLED', cancelledAt: new Date(), adminNote: req.body.note }); // atomic: only one cancel wins
  if (!b) throw new HttpError(400, 'This booking is not active.');
  await unpay(b.member, { fromBenefit: b.fromBenefit || 0, fromCash: b.fromCash || 0 }, 'BOOKING_REFUND', `Booking ${b.bookingNo} cancelled: ${req.body.note}`, `BKREFUND:${b._id}`);
  if (b.cashback > 0) { try { await debit(b.member, b.cashback, 'ADMIN', `Cashback reversed for cancelled booking ${b.bookingNo}`); } catch { /* the member already spent it: nothing to take back */ } }
  if (b.memberCoupon) await MemberCoupon.updateOne({ _id: b.memberCoupon, status: 'USED' }, { status: 'ACTIVE', $unset: { usedOn: 1 } });
  res.json({ message: 'Cancelled and refunded to the member\'s wallet.' });
}));
export default r;
