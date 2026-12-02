import { Router } from 'express';
import { authenticate, requireRole, wrap } from '../../middleware';
import { getSettings } from '../../services/settings';

// Payment details shown to a member who has to pay. Fees + QR / UPI / bank details come from the admin's settings.
const r = Router(); r.use(authenticate, requireRole('MEMBER'));
r.get('/info', wrap(async (_req, res) => {
  const s = await getSettings();
  res.json({ requiredAt: s.paymentRequiredAt, membershipFee: s.membershipFee, validityDays: s.membershipValidityDays, topupMin: s.topupMin || 100,
    upiId: s.upiId, upiQrUrl: s.showQr ? s.upiQrUrl : undefined, bank: s.showBank ? s.bank : undefined, instructions: s.paymentInstructions });
}));
export default r;
