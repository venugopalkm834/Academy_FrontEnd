import { Router } from 'express';
import path from 'path';
import { z } from 'zod';
import { User } from '../../models';
import { authenticate, requireRole, validate, wrap, HttpError } from '../../middleware';
import { maskAadhaar } from '../../services/aadhaar';
import { PRIVATE_DIR } from '../../config/storage';

const r = Router(); r.use(authenticate, requireRole('MEMBER'));

// ---- Profile (mobile number, email and Aadhaar cannot be changed here)
const PROFILE_FIELDS = 'firstName lastName email phone address state city pin photoKey emailVerified';
r.get('/profile', wrap(async (req, res) => {
  const u: any = await User.findById(req.user!.id).select(PROFILE_FIELDS).lean();
  res.json({ ...u, fullName: [u.firstName, u.lastName].filter(Boolean).join(' '), aadhaarMasked: maskAadhaar(u.aadhaarLast4), aadhaarLast4: undefined, hasPhoto: !!u.photoKey, photoKey: undefined });
}));
r.put('/profile', validate(z.object({
  fullName: z.string().trim().min(2).max(80), address: z.string().trim().max(300).optional(), state: z.string().trim().max(60).optional(), city: z.string().trim().max(60).optional(),
  pin: z.string().regex(/^(\d{6})?$/, 'Enter a valid 6-digit PIN code').optional(), photoKey: z.string().regex(/^[0-9a-f-]{36}\.(jpe?g|png)$/).optional(),
})), wrap(async (req, res) => {
  const { fullName, ...rest } = req.body; const [first, ...last] = fullName.split(/\s+/);
  await User.updateOne({ _id: req.user!.id }, { ...rest, firstName: first, lastName: last.join(' ') });
  res.json({ message: 'Profile updated' });
}));
r.get('/photo', wrap(async (req, res) => {
  const u: any = await User.findById(req.user!.id).select('photoKey'); if (!u?.photoKey) throw new HttpError(404, 'No photo');
  res.sendFile(path.join(PRIVATE_DIR, path.basename(u.photoKey)));
}));

export default r;
