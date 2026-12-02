import { Router } from 'express';
import { Entertainment, EntertainmentBooking, Banner, User, Membership, ClubOffer } from '../../models';
import { membershipView, publicCount } from '../../services/membership';
import { readPrivateImage } from '../../services/files';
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
  const [members, offers] = await Promise.all([User.countDocuments({ role: 'MEMBER', deletedAt: null }), ClubOffer.countDocuments({ ...liveFilter(), deletedAt: null })]);
  const m = s.statsMembersOverride > 0 ? s.statsMembersOverride : members;
  res.json({ members: m, offers, membersLabel: publicCount(m), offersLabel: publicCount(offers) });
}));
r.get('/config', wrap(async (_req, res) => { const s = await getSettings(); res.json({ requireAadhaar: s.requireAadhaar !== false }); }));

// Member card verification (the QR code on the ID card opens this)
r.get('/verify/:code', wrap(async (req, res) => {
  const m: any = await Membership.findOne({ verifyCode: String(req.params.code) }).lean(); if (!m) return res.json({ valid: false });
  const u: any = await User.findById(m.user).select('firstName lastName memberType photoKey status').lean(); const v = membershipView(m);
  res.json({ valid: v.status === 'ACTIVE' && u?.status !== 'SUSPENDED', status: u?.status === 'SUSPENDED' ? 'SUSPENDED' : v.status, memberId: m.membershipId, name: [u?.firstName, u?.lastName].filter(Boolean).join(' '),
    memberType: u?.memberType, planName: m.planName, lifetime: v.lifetime, validUntil: v.validUntil, photo: await readPrivateImage(u?.photoKey) });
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

// Club Entertainment slider (home page, member panel). Past events and expired listings are hidden.
r.get('/entertainment', wrap(async (_req, res) => {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const items: any[] = await Entertainment.find({ ...liveFilter(), deletedAt: null, $or: [{ eventDate: null }, { eventDate: { $gte: today } }] }).sort('order eventDate -createdAt').limit(30).lean();
  const used: any[] = await EntertainmentBooking.aggregate([{ $match: { entertainment: { $in: items.map((i) => i._id) }, status: { $in: ['PENDING_PAYMENT', 'PAYMENT_REVIEW', 'CONFIRMED'] } } }, { $group: { _id: '$entertainment', n: { $sum: '$qty' } } }]);
  const map = new Map(used.map((u) => [String(u._id), u.n]));
  res.json({ items: items.map((i) => ({ id: i._id, title: i.title, subtitle: i.subtitle, description: i.description, imageUrl: i.imageUrl, venue: i.venue, eventDate: i.eventDate, eventTime: i.eventTime,
    price: i.price, originalPrice: i.originalPrice > i.price ? i.originalPrice : 0, maxPerBooking: i.maxPerBooking, seatsLeft: i.capacity > 0 ? Math.max(0, i.capacity - (map.get(String(i._id)) || 0)) : null })) });
}));
export default r;
