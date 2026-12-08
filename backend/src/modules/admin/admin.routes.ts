import { Router } from 'express';
import path from 'path';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { Notification, Banner, EntertainmentBooking, AdminSettings, Payment, Membership } from '../../models';
import { getSettings } from '../../services/settings';
import { rewardBooking } from '../../services/referral';
import { activateMembership } from '../../services/membership';
import { credit } from '../../services/wallet';
import { onPaymentApproved, onPaymentRejected, onEntertainmentConfirmed } from '../../services/events';
import { resendConfigured } from '../../services/mail';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { sendMail } from '../../services/mail';
import { PRIVATE_DIR } from '../upload/upload.routes';

const r = Router(); r.use(authenticate, requireRole('ADMIN'));
const oid = (id: string) => { if (!isValidObjectId(id)) throw new HttpError(400, 'Invalid id'); return id; };
const notify = async (user: any, title: string, body: string) => { await Notification.create({ user, title, body }); };


// ---- Payment settings (free days, when payment is required, fees, QR / bank details)
const txt = z.string().max(120).optional();
const settingsSchema = z.object({
  paymentRequiredAt: z.enum(['NONE', 'REGISTRATION']), freeTrialDays: z.coerce.number().int().min(0).max(3650),
  membershipFee: z.coerce.number().min(0), membershipValidityDays: z.coerce.number().int().min(1).max(3650),
  requireAadhaar: z.boolean().optional(), statsMembersOverride: z.coerce.number().int().min(0).optional(),
  topupMin: z.coerce.number().min(1).max(100000).default(100), withdrawMin: z.coerce.number().min(1).max(100000).default(100),
  upiId: txt, upiQrUrl: z.string().max(300).optional(), showQr: z.boolean(), showBank: z.boolean(), paymentInstructions: z.string().max(1000).optional(),
  bank: z.object({ accountName: txt, bankName: txt, accountNumber: txt, ifsc: txt, branch: txt }).optional(),
});
r.get('/settings', wrap(async (_req, res) => { res.json(await getSettings()); }));
r.put('/settings', validate(settingsSchema), wrap(async (req, res) => {
  const b = req.body;
  if (b.paymentRequiredAt !== 'NONE') {
    const hasDetails = !!b.upiId || (b.showQr && !!b.upiQrUrl) || (b.showBank && !!b.bank?.accountNumber);
    if (!hasDetails) throw new HttpError(400, 'Add payment details first (UPI ID, QR code or bank account) so members know where to pay.');
    if (b.paymentRequiredAt === 'REGISTRATION' && !(b.membershipFee > 0)) throw new HttpError(400, 'Set a membership fee above 0.');
  }
  res.json(await AdminSettings.findOneAndUpdate({ key: 'global' }, { $set: b }, { upsert: true, new: true }));
}));

// ---- Payments to verify manually
r.get('/payments/:id/proof', wrap(async (req, res) => {
  const p = await Payment.findById(oid(req.params.id)); if (!p?.proofKey) throw new HttpError(404, 'No screenshot uploaded');
  res.sendFile(path.join(PRIVATE_DIR, path.basename(p.proofKey)));
}));
r.put('/payments/:id/review', validate(z.object({ action: z.enum(['approve', 'reject']), reason: z.string().max(300).optional() })), wrap(async (req, res) => {
  const p = await Payment.findById(oid(req.params.id)); if (!p) throw new HttpError(404, 'Payment not found');
  if (p.status !== 'UNDER_REVIEW') throw new HttpError(400, 'This payment was already reviewed.');
  const approve = req.body.action === 'approve'; const reason = req.body.reason || 'Payment could not be verified';
  p.status = approve ? 'APPROVED' : 'REJECTED'; p.rejectionReason = approve ? undefined : reason; p.reviewedBy = req.user!.id as any; p.reviewedAt = new Date(); await p.save();
  let msg = '';
  if (p.purpose === 'MEMBERSHIP') {
    if (approve) msg = await activateMembership(p);
    else { await Membership.updateOne({ user: p.user, status: { $ne: 'ACTIVE' } }, { status: 'NONE' }); msg = `Your membership payment was rejected: ${reason}. Please pay again.`; }
  } else if (p.purpose === 'WALLET_TOPUP') {
    if (approve) { await credit(p.user, p.amount, 'TOPUP', 'Wallet top-up approved.', `TOPUP:${p._id}`); msg = `Your wallet top-up of Rs. ${p.amount} was approved and added to your wallet.`; }
    else msg = `Your wallet top-up of Rs. ${p.amount} was rejected: ${reason}. Please try again.`;
  } else if (p.purpose === 'ENTERTAINMENT') {
    const eb: any = await EntertainmentBooking.findById(p.entertainmentBooking);
    if (eb) { eb.status = approve ? 'CONFIRMED' : 'PENDING_PAYMENT'; eb.paymentNote = approve ? undefined : reason; await eb.save();
      msg = approve ? `Your booking ${eb.bookingNo} for ${eb.snapshot?.title} is confirmed.` : `Payment for booking ${eb.bookingNo} was rejected: ${reason}. Please pay again.`; }
  }
  await notify(p.user, 'Payment update', msg);
  if (approve) { await onPaymentApproved(p);
    if (p.purpose === 'ENTERTAINMENT') { const eb = await EntertainmentBooking.findById(p.entertainmentBooking); if (eb) { await onEntertainmentConfirmed(eb); await rewardBooking(p).catch((e) => console.error('Booking referral failed:', e.message)); } } }
  else await onPaymentRejected(p, reason);
  res.json(p);
}));

// ---- Banners (image ads on the home page / member panel)
const url = z.string().max(500).refine((v) => !v || /^(https?:\/\/|\/)/.test(v), 'The link must start with https:// or /');
const bannerSchema = z.object({ title: z.string().max(120).optional(), imageUrl: z.string().min(1).max(300), mobileImageUrl: z.string().max(300).optional(), linkUrl: url.optional(),
  placement: z.enum(['ALL', 'HOME', 'MEMBER']).default('ALL'), startsAt: z.coerce.date().optional(), expiresAt: z.coerce.date().optional(), order: z.coerce.number().default(0), active: z.boolean().default(true) });
r.get('/banners', wrap(async (_req, res) => { res.json({ items: await Banner.find().sort('order -createdAt').lean() }); }));
r.post('/banners', validate(bannerSchema), wrap(async (req, res) => { res.status(201).json(await Banner.create(req.body)); }));
r.put('/banners/:id', validate(bannerSchema.partial()), wrap(async (req, res) => { const b = await Banner.findByIdAndUpdate(oid(req.params.id), req.body, { new: true }); if (!b) throw new HttpError(404, 'Banner not found'); res.json(b); }));
r.delete('/banners/:id', wrap(async (req, res) => { await Banner.findByIdAndDelete(oid(req.params.id)); res.json({ message: 'Deleted' }); }));

// ---- Contact details + email sender (shown on the site and in the member panel)
const optMail = z.string().email().or(z.literal('')).optional();
const siteSchema = z.object({ contactEmail: optMail, whatsapp: z.string().regex(/^[+\d\s-]{0,16}$/, 'WhatsApp number: digits only, with country code if outside India').optional(), contactPhone: z.string().max(20).optional(),
  address: z.string().max(400).optional(), workingHours: z.string().max(120).optional(), whatsappMessage: z.string().max(200).optional(), emailFrom: z.string().max(160).optional(), notifyEmail: optMail });
r.get('/site', wrap(async (_req, res) => { const s = await getSettings(); res.json({ ...(s.site || {}), emailFrom: s.emailFrom || '', notifyEmail: s.notifyEmail || '', resendConfigured: resendConfigured() }); }));
r.put('/site', validate(siteSchema), wrap(async (req, res) => {
  const { emailFrom, notifyEmail, ...site } = req.body; const set: any = {};
  for (const [k, v] of Object.entries(site)) set[`site.${k}`] = v;
  if (emailFrom !== undefined) set.emailFrom = emailFrom; if (notifyEmail !== undefined) set.notifyEmail = notifyEmail;
  await AdminSettings.findOneAndUpdate({ key: 'global' }, { $set: set }, { upsert: true }); res.json({ message: 'Saved' });
}));
export default r;
