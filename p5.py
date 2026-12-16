def ed(p,pairs):
    s=open(p).read()
    for a,b in pairs:
        assert a in s,(p,a[:70]); s=s.replace(a,b,1)
    open(p,'w').write(s)
ed('models/constants.ts',[("['ADMIN', 'MEMBER']","['ADMIN', 'MEMBER', 'FRANCHISE']")])
ed('models/user.model.ts',[("  referralCode: {","  franchise: oid('FranchisePartner'), // the franchise partner this member joined through (sets who earns commission on the member's top-ups)\n  referralCode: {")])
ed('models/franchise.model.ts',[
 ("// Franchise partners are managed by the admin only (no partner login). Revenue is entered by the admin; royalty = revenue x royalty %.","// A franchise partner is a sub-admin with its own login (User role FRANCHISE). Members who join with its code are its members; it earns `royaltyPercent` (set by the admin) of their wallet top-ups into its own wallet.\n// From that commission the partner may pay the member who directly referred a new member: `referralPercent` (set by the partner, never above the commission %)."),
 ("import { S, SR, T } from './_helpers';","import { oid, S, SR, T } from './_helpers';"),
 ("royaltyPercent: { type: Number, min: 0, max: 100, default: 10 }, revenue:","user: oid('User'), royaltyPercent: { type: Number, min: 0, max: 100, default: 10 }, referralPercent: { type: Number, min: 0, max: 100, default: 0 }, revenue:")])
ed('models/coupon.model.ts',[("  sellEnabled: { type: Boolean, default: true },","  sellApproval: { type: Boolean, default: false }, // false = the member sells with one tap and the money reaches the wallet at once; true = the admin must approve first\n  sellEnabled: { type: Boolean, default: true },")])
