p='services/wallet.ts'; s=open(p).read()
a=s.index("  const before: any = await Wallet.findOneAndUpdate("); b=s.index("  if (!before) throw new HttpError(402", a)
new="""  // Wallets created by older versions have no `benefit` field: treat a missing balance or benefit as 0 (a plain $add would give null and refuse every payment).
  const bal = { $ifNull: ['$balance', 0] }, ben = { $ifNull: ['$benefit', 0] };
  const before: any = await Wallet.findOneAndUpdate(
    { user, $expr: { $gte: [{ $add: [bal, ben] }, amount] } },
    [{ $set: { _useB: { $min: [ben, amount] } } }, { $set: { benefit: { $subtract: [ben, '$_useB'] }, balance: { $subtract: [bal, { $subtract: [amount, '$_useB'] }] } } }, { $unset: '_useB' }],
    { new: false });
"""
s=s[:a]+new+s[b:]
open(p,'w').write(s)
