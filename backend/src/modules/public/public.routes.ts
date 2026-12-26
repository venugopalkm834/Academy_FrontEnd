import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { Banner, User, Enquiry, FranchisePartner } from '../../models';
import { validate } from '../../middleware';
import { mobileField } from '../../services/mobile';
import { notifyAdmins, notifyUser } from '../../services/events';
import { publicCount } from '../../services/membership';
import { wrap } from '../../middleware';
import { getSettings } from '../../services/settings';

const r = Router();
const liveFilter = (): any => ({ active: true, $and: [
  { $or: [{ startsAt: null }, { startsAt: { $lte: new Date() } }] },
  { $or: [{ expiresAt: null }, { expiresAt: { $gte: new Date() } }] },
] });

// Landing page counters (real counts unless the admin set a display number)
r.get('/stats', wrap(async (_req, res) => {
  const s = await getSettings();
  const [members, mentors] = await Promise.all([User.countDocuments({ role: 'MEMBER', deletedAt: null }), User.countDocuments({ role: 'MENTOR', status: 'ACTIVE', deletedAt: null })]);
  const m = s.statsMembersOverride > 0 ? s.statsMembersOverride : members;
  res.json({ members: m, mentors, membersLabel: publicCount(m) });
}));
r.get('/config', wrap(async (_req, res) => { const s = await getSettings(); res.json({ requireAadhaar: s.requireAadhaar !== false }); }));

// "Enquire Now" form on the landing page. Public, so it is rate limited. The enquiry goes to the franchise partner that serves the pin code.
const enquirySchema = z.object({ name: z.string().trim().min(2, 'Enter your name').max(80), mobile: mobileField, pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a 6-digit pincode').or(z.literal('')).optional(),
  qualification: z.string().trim().max(60).optional(), goal: z.string().trim().max(60).optional(), type: z.enum(['STUDENT', 'MENTOR', 'FRANCHISE']).default('STUDENT') });
r.post('/enquiries', rateLimit({ windowMs: 60 * 60e3, limit: 10, standardHeaders: true }), validate(enquirySchema), wrap(async (req, res) => {
  const b = req.body; const fr: any = b.pincode && b.type === 'STUDENT' ? await FranchisePartner.findOne({ status: 'ACTIVE', pincodes: b.pincode }).select('_id name user').lean() : null;
  const e: any = await Enquiry.create({ name: b.name, mobile: b.mobile, pincode: b.pincode || '', qualification: b.qualification || '', goal: b.goal || '', type: b.type, franchise: fr?._id });
  const what = b.type === 'MENTOR' ? 'wants to become a mentor' : b.type === 'FRANCHISE' ? 'wants a franchise' : 'asked for guidance';
  await notifyAdmins('New enquiry', `${b.name} (${b.mobile}) ${what}${b.goal ? ' · ' + b.goal : ''}${fr ? ' · assigned to ' + fr.name : ''}.`);
  if (fr?.user) await notifyUser(fr.user, 'New enquiry lead', `${b.name} (${b.mobile}) from pincode ${b.pincode}.`);
  res.status(201).json({ id: e._id, message: b.type === 'MENTOR' ? 'Thank you! Our team will contact you about becoming a mentor.' : 'Thank you! Our team will call you and share your free career report.' });
}));

// Banner ads for the slider: ?placement=HOME (default) or MEMBER
r.get('/banners', wrap(async (req, res) => {
  const placement = req.query.placement === 'MEMBER' ? 'MEMBER' : 'HOME';
  const items: any[] = await Banner.find({ ...liveFilter(), placement: { $in: ['ALL', placement] } }).sort('order -createdAt').limit(10).lean();
  res.json({ items: items.map((b) => ({ id: b._id, title: b.title, imageUrl: b.imageUrl, mobileImageUrl: b.mobileImageUrl, linkUrl: b.linkUrl })) });
}));

// Contact details the admin entered (shown on the site, in the member panel and behind the WhatsApp button)
const waNumber = (v: string) => { const d = String(v || '').replace(/\D/g, ''); return d.length === 10 ? '91' + d : d.startsWith('0') ? '91' + d.slice(1) : d; };
r.get('/contact', wrap(async (_req, res) => {
  const s = await getSettings(); const c = s.site || {}; const n = waNumber(c.whatsapp);
  res.json({ email: c.contactEmail || '', whatsapp: c.whatsapp || '', phone: c.contactPhone || '', address: c.address || '', hours: c.workingHours || '',
    whatsappLink: n ? `https://wa.me/${n}?text=${encodeURIComponent(c.whatsappMessage || 'Hello, I need help with The Academic Club.')}` : '' });
}));

export default r;
