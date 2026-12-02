import { Router } from 'express';
import { Membership, Payment } from '../../models';
import { authenticate, requireRole, wrap } from '../../middleware';
import { getSettings } from '../../services/settings';
import { computeAccess } from '../../services/access';

const r = Router(); r.use(authenticate, requireRole('MEMBER'));
const state = async (uid: string) => {
  const [s, m]: any[] = await Promise.all([getSettings(), Membership.findOne({ user: uid }).lean()]);
  return { s, m, access: computeAccess(s, m) };
};

r.get('/access', wrap(async (req, res) => { res.json((await state(req.user!.id)).access); }));
r.get('/payment-info', wrap(async (_req, res) => {
  const s = await getSettings();
  res.json({ requiredAt: s.paymentRequiredAt, membershipFee: s.membershipFee, validityDays: s.membershipValidityDays, upiId: s.upiId,
    upiQrUrl: s.showQr ? s.upiQrUrl : undefined, bank: s.showBank ? s.bank : undefined, instructions: s.paymentInstructions });
}));
r.get('/payments', wrap(async (req, res) => { res.json({ items: await Payment.find({ user: req.user!.id }).sort('-createdAt').select('-proofKey') }); }));

export default r;
