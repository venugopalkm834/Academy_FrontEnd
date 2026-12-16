import { Router } from 'express';
import { Entertainment, EntertainmentBooking, Banner, User, MembershipPlan } from '../../models';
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
  const [members, offers] = await Promise.all([User.countDocuments({ role: 'MEMBER', deletedAt: null }), Entertainment.countDocuments({ ...liveFilter(), deletedAt: null })]);
  const m = s.statsMembersOverride > 0 ? s.statsMembersOverride : members;
  res.json({ members: m, offers, membersLabel: publicCount(m), offersLabel: publicCount(offers) });
}));
r.get('/config', wrap(async (_req, res) => { const s = await getSettings(); res.json({ requireAadhaar: s.requireAadhaar !== false }); }));

// Plans shown on the landing page (Basic and TAC PRIME)
r.get('/plans', wrap(async (_req, res) => { res.json({ items: await MembershipPlan.find({ active: true }).sort('order price').select('name tier price benefitAmount validityDays perks popular description').lean() }); }));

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
  const used: any[] = await EntertainmentBooking.aggregate([{ $match: { entertainment: { $in: items.map((i) => i._id) }, status: 'CONFIRMED' } }, { $group: { _id: '$entertainment', n: { $sum: '$qty' } } }]);
  const map = new Map(used.map((u) => [String(u._id), u.n]));
  res.json({ items: items.map((i) => ({ id: i._id, title: i.title, subtitle: i.subtitle, description: i.description, imageUrl: i.imageUrl, category: i.category, venue: i.venue, eventDate: i.eventDate, eventTime: i.eventTime,
    price: i.price, originalPrice: i.originalPrice > i.price ? i.originalPrice : 0, maxPerBooking: i.maxPerBooking, seatsLeft: i.capacity > 0 ? Math.max(0, i.capacity - (map.get(String(i._id)) || 0)) : null })) });
}));
export default r;
