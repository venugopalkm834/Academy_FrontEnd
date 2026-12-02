// "Visible now": active, started and not expired. Used for offers and coupons.
export const liveFilter = (): any => ({ active: true, deletedAt: null, $and: [
  { $or: [{ startsAt: null }, { startsAt: { $exists: false } }, { startsAt: { $lte: new Date() } }] },
  { $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gte: new Date() } }] },
] });
