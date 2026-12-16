import re
def ed(p,pairs):
    s=open(p).read()
    for a,b in pairs:
        assert a in s,(p,a[:70]); s=s.replace(a,b,1)
    open(p,'w').write(s)
ed('models/wallet.model.ts',[("'COUPON_SELL', 'CASHBACK'], required","'COUPON_SELL', 'CASHBACK', 'FRANCHISE_COMMISSION'], required")])
ed('services/wallet.ts',[("'COUPON_SELL' | 'CASHBACK';","'COUPON_SELL' | 'CASHBACK' | 'FRANCHISE_COMMISSION';")])
ed('services/referral.ts',[
("import { User, Referral } from '../models';","import { User, Referral, FranchisePartner } from '../models';"),
("""  const c = String(code || '').trim().toUpperCase(); if (!c) return;
  const s = await getSettings(); if (s.referralEnabled === false) return;
  const ref: any = await User.findOne({ referralCode: c, role: 'MEMBER', deletedAt: null }).select('_id');
  if (!ref || String(ref._id) === String(newUser._id)) return;
  await User.updateOne({ _id: newUser._id }, { referredBy: ref._id });""",
"""  const c = String(code || '').trim().toUpperCase(); if (!c) return;
  if (c.startsWith('FAC-')) { // a franchise partner's code: the new member joins that franchise
    const f: any = await FranchisePartner.findOne({ code: c, status: 'ACTIVE' }).select('_id'); if (f) await User.updateOne({ _id: newUser._id }, { franchise: f._id }); return;
  }
  const ref: any = await User.findOne({ referralCode: c, role: 'MEMBER', deletedAt: null }).select('_id franchise');
  if (!ref || String(ref._id) === String(newUser._id)) return;
  await User.updateOne({ _id: newUser._id }, { referredBy: ref._id, ...(ref.franchise ? { franchise: ref.franchise } : {}) }); // a friend of a franchise member stays in that franchise
  const s = await getSettings(); if (s.referralEnabled === false && !ref.franchise) return;"""),
])
# rewardFirstTopup: franchise-aware, returns amount paid
s=open('services/referral.ts').read()
a=s.index("// The referrer earns a % (admin sets it")
s=s[:a]+"""// The referrer earns a % of the friend's FIRST approved wallet top-up. Paid once, atomically; nobody further up is paid.
// Normal members: the % the admin sets (default 10), paid by the club. Members of a franchise: the % the franchise partner set (never above its own commission %), paid out of that commission.
// Returns the amount paid (0 if none).
export async function rewardFirstTopup(payment: any, franchise?: any): Promise<number> {
  let pct: number;
  if (franchise) pct = Math.min(Number(franchise.referralPercent) || 0, Number(franchise.royaltyPercent) || 0);
  else { const s = await getSettings(); pct = Number(s.referralPercent ?? 10) || 0; if (s.referralEnabled === false) return 0; }
  const amount = Math.round(Number(payment.amount) * pct) / 100; if (!(pct > 0) || !(amount > 0)) return 0;
  const r: any = await Referral.findOneAndUpdate({ referred: payment.user, status: 'PENDING' }, { status: 'REWARDED', reward: amount, rewardedAt: new Date() }); // atomic: only the first top-up wins
  if (!r) return 0;
  const friend: any = await User.findById(payment.user).select('firstName');
  await credit(r.referrer, amount, 'REFERRAL', `Referral cashback: ${pct}% of ${friend?.firstName || 'your friend'}'s first top-up.`, `REFERRAL:${payment.user}`);
  return amount;
}
"""
open('services/referral.ts','w').write(s)
ed('services/settle.ts',[
("import { Payment } from '../models';","import { Payment, User, FranchisePartner } from '../models';"),
("""  await rewardFirstTopup(p).catch((e) => console.error('Referral cashback failed:', e.message));
  return""","""  const u: any = await User.findById(p.user).select('franchise').lean();
  const fr: any = u?.franchise ? await FranchisePartner.findOne({ _id: u.franchise, status: 'ACTIVE' }).lean() : null;
  const paid = await rewardFirstTopup(p, fr || undefined).catch((e) => { console.error('Referral cashback failed:', e.message); return 0; });
  if (fr?.user) { // the franchise earns its commission on this top-up, minus the referral reward it pays to the member who invited this one
    const commission = Math.round(Number(p.amount) * (Number(fr.royaltyPercent) || 0)) / 100, net = Math.round((commission - paid) * 100) / 100;
    if (net > 0) await credit(fr.user, net, 'FRANCHISE_COMMISSION', `Commission ${fr.royaltyPercent}% on a Rs. ${p.amount} top-up by your member${paid ? ` (after Rs. ${paid} referral reward)` : ''}.`, `FRCOM:${p._id}`, { silent: true }).catch((e) => console.error('Franchise commission failed:', e.message));
  }
  return"""),
])
