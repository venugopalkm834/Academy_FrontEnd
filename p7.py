p='modules/admin/admin.club.routes.ts'; s=open(p).read()
a=s.index("// ---- Franchise Partners (managed by the admin; no partner login)"); b=s.index("r.delete('/franchises/:id'"); b=s.index("\n",b)+1
new=r"""// ---- Franchise Partners: sub-admins with their own login. The admin creates them, sets the commission % they earn on their members' top-ups; the money goes to the partner's own wallet.
const fpBase = z.object({ name: z.string().trim().min(2).max(120), ownerName: z.string().trim().max(80).optional(), phone: mobileField, email: z.string().trim().email().or(z.literal('')).optional(),
  city: z.string().trim().max(60).optional(), state: z.string().trim().max(60).optional(), address: z.string().trim().max(300).optional(), royaltyPercent: z.coerce.number().min(0).max(100).optional(), referralPercent: z.coerce.number().min(0).max(100).optional(), notes: z.string().trim().max(500).optional() });
const fpView = (f: any, n: any = {}) => ({ ...f, members: n.members || 0, business: n.business || 0, businessThisMonth: n.businessThisMonth || 0, earned: n.earned || 0, wallet: n.wallet || 0, withdrawn: n.withdrawn || 0, pendingWithdrawal: n.pendingWithdrawal || 0, royalty: n.earned || 0, revenue: n.business || 0 });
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
r.put('/franchises/:id', validate(fpBase.partial()), wrap(async (req, res) => {
  const f: any = await FranchisePartner.findById(oid(req.params.id)); if (!f) throw new HttpError(404, 'Franchise partner not found');
  const d = req.body; if (d.phone && d.phone !== f.phone && (await User.exists({ phone: d.phone, _id: { $ne: f.user } }))) throw new HttpError(409, 'This mobile number already has an account.');
  if (d.royaltyPercent !== undefined) { if ((d.referralPercent ?? f.referralPercent) > d.royaltyPercent) d.referralPercent = d.royaltyPercent; } // the referral reward is paid out of the commission, so it can never be higher
  Object.assign(f, d); await f.save();
  if (f.user) { const [first, ...rest] = String(f.ownerName || f.name).split(/\s+/); await User.updateOne({ _id: f.user }, { ...(d.phone ? { phone: d.phone } : {}), ...(d.email ? { email: d.email } : {}), firstName: first, lastName: rest.join(' '), city: f.city, state: f.state, address: f.address }).catch(() => { throw new HttpError(409, 'That email or mobile is already used by another account.'); }); }
  const nums: any = await franchiseNumbers([f.toObject()]); res.json(fpView(f.toObject(), nums[String(f._id)]));
}));
r.put('/franchises/:id/status', validate(z.object({ status: z.enum(['PENDING', 'ACTIVE', 'SUSPENDED']) })), wrap(async (req, res) => {
  const f: any = await FranchisePartner.findByIdAndUpdate(oid(req.params.id), { status: req.body.status, ...(req.body.status === 'ACTIVE' ? { approvedAt: new Date() } : {}) }, { new: true }).lean(); if (!f) throw new HttpError(404, 'Franchise partner not found');
  if (f.user) await User.updateOne({ _id: f.user }, { status: userStatus(req.body.status) });
  res.json(fpView(f));
}));
r.put('/franchises/:id/password', validate(z.object({ password: z.string().min(6, 'Password must be at least 6 characters').max(60) })), wrap(async (req, res) => {
  const f: any = await FranchisePartner.findById(oid(req.params.id)).lean(); if (!f?.user) throw new HttpError(404, 'This partner has no login yet. Edit the partner and save, or create it again.');
  await User.updateOne({ _id: f.user }, { passwordHash: await bcrypt.hash(req.body.password, 12) }); res.json({ message: 'New password saved. Share it with the partner.' });
}));
r.delete('/franchises/:id', wrap(async (req, res) => {
  const f: any = await FranchisePartner.findById(oid(req.params.id)).lean(); if (!f) throw new HttpError(404, 'Franchise partner not found');
  const n: any = (await franchiseNumbers([f]))[String(f._id)];
  if (n.wallet > 0 || n.pendingWithdrawal > 0) throw new HttpError(409, 'This partner still has money in the wallet or a pending withdrawal. Pay it out first, or suspend the partner instead.');
  await FranchisePartner.deleteOne({ _id: f._id }); if (f.user) await User.updateOne({ _id: f.user }, { deletedAt: new Date(), status: 'SUSPENDED' }); await User.updateMany({ franchise: f._id }, { $unset: { franchise: 1 } });
  res.json({ message: 'Deleted' });
}));
"""
s=s[:a]+new+s[b:]
s=s.replace("import { nextSeq } from '../../services/counter';","import { nextSeq } from '../../services/counter';\nimport bcrypt from 'bcryptjs';\nimport { mobileField } from '../../services/mobile';\nimport { franchiseNumbers } from '../../services/franchise';",1)
open(p,'w').write(s)
