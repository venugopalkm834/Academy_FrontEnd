import { Router } from 'express';
import path from 'path';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { Notification, Banner, AdminSettings, Payment } from '../../models';
import { getSettings } from '../../services/settings';
import { applyTopup } from '../../services/settle';
import { onPaymentApproved, onPaymentRejected } from '../../services/events';
import { resendConfigured } from '../../services/mail';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { sendMail } from '../../services/mail';
import { PRIVATE_DIR } from '../upload/upload.routes';

const r = Router(); r.use(authenticate, requireRole('ADMIN'));
const oid = (id: string) => { if (!isValidObjectId(id)) throw new HttpError(400, 'Invalid id'); return id; };
const notify = async (user: any, title: string, body: string) => { await Notification.create({ user, title, body }); };


// ---- Payment + wallet settings (top-up / withdrawal limits, booking fee, referral %, QR / bank details)
const txt = z.string().max(120).optional();
const settingsSchema = z.object({
  statsMembersOverride: z.coerce.number().int().min(0).optional(), requireAadhaar: z.boolean().optional(),
  topupMin: z.coerce.number().min(1).max(100000).default(100), withdrawMin: z.coerce.number().min(1).max(100000).default(100),
  bookingFeePercent: z.coerce.number().min(0).max(50).default(0), referralPercent: z.coerce.number().min(0).max(100).default(5), guideQuestionPrice: z.coerce.number().min(0).max(100000).default(10), guideConsult15Price: z.coerce.number().min(0).max(100000).default(99), guideConsult30Price: z.coerce.number().min(0).max(100000).default(199), guideMonthlyPrice: z.coerce.number().min(0).max(100000).default(499), guideMonthlyDays: z.coerce.number().int().min(1).max(365).default(30), guideJobPrice: z.coerce.number().min(0).max(100000).default(0),
  mentorShareQuestion: z.coerce.number().min(0).max(100).default(70), mentorShareConsult: z.coerce.number().min(0).max(100).default(70), mentorShareMonthly: z.coerce.number().min(0).max(100).default(70), mentorShareJob: z.coerce.number().min(0).max(100).default(70), referralEnabled: z.boolean().optional(), franchiseRoyaltyPercent: z.coerce.number().min(0).max(100).default(10),
  upiId: txt, upiQrUrl: z.string().max(300).optional(), showQr: z.boolean(), showBank: z.boolean(), paymentInstructions: z.string().max(1000).optional(),
  bank: z.object({ accountName: txt, bankName: txt, accountNumber: txt, ifsc: txt, branch: txt }).optional(),
});
r.get('/settings', wrap(async (_req, res) => { res.json(await getSettings()); }));
r.put('/settings', validate(settingsSchema), wrap(async (req, res) => {
  const b = req.body;
  if (!(!!b.upiId || (b.showQr && !!b.upiQrUrl) || (b.showBank && !!b.bank?.accountNumber))) throw new HttpError(400, 'Add payment details (UPI ID, QR code or bank account) so members know where to send top-up money.');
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
  if (p.purpose === 'WALLET_TOPUP') {
    if (approve) msg = `Your wallet top-up of Rs. ${p.amount} was approved. ${await applyTopup(p)}`;
    else msg = `Your wallet top-up of Rs. ${p.amount} was rejected: ${reason}. Please try again.`;
  }
  await notify(p.user, 'Payment update', msg);
  if (approve) await onPaymentApproved(p);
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
