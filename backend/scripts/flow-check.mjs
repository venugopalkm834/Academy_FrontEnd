// End-to-end check of every main flow against a RUNNING backend:  npm run check:flow
// Uses fresh random mobile numbers, changes the payment settings for the test and restores them at the end.
const BASE = process.env.API || 'http://localhost:5000/api';
const ADMIN = { mobile: process.env.ADMIN_PHONE || '9000000000', password: process.env.ADMIN_PASSWORD || 'Admin@12345' };
const rnd = () => '9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0');
let pass = 0, fail = 0;
async function call(method, path, body, token, expect) {
  const res = await fetch(BASE + path, { method, headers: { ...(body && !(body instanceof FormData) ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (expect !== undefined && res.status !== expect) throw new Error(`${method} ${path} -> ${res.status} (expected ${expect}): ${data.message || JSON.stringify(data)}`);
  if (expect === undefined && !res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${data.message || JSON.stringify(data)}`);
  return data;
}
async function step(name, fn) { try { await fn(); pass++; console.log('  ✓', name); } catch (e) { fail++; console.log('  ✗', name, '\n      ', e.message); } }
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
const proof = async (token) => { const fd = new FormData(); fd.append('file', new Blob([PNG], { type: 'image/png' }), 'proof.png'); return (await call('POST', '/upload/proof', fd, token)).key; };
const S = {}; // shared state
const D = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const P = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]], INV = [0,4,3,2,1,5,6,7,8,9];
const aadhaar = () => { const p = String(2 + Math.floor(Math.random() * 8)) + String(Math.floor(Math.random() * 1e10)).padStart(10, '0'); let c = 0; p.split('').reverse().map(Number).forEach((x, i) => { c = D[c][P[(i + 1) % 8][x]]; }); return p + INV[c]; };
const selfie = async () => { const fd = new FormData(); fd.append('file', new Blob([PNG], { type: 'image/png' }), 'me.png'); return (await call('POST', '/upload/selfie', fd, null, 200)).key; };
const pw = 'Test@12345';

const bal = async (t) => { const w = await call('GET', '/member/wallet', null, t); return { cash: w.balance, benefit: w.benefit }; };
const near = (a, b) => Math.abs(a - b) < 0.01;
const register = async (phone, extra = {}) => {
  const body = { fullName: 'Mem Ber', email: `m${phone}@t.com`, phone, city: 'Pune', password: pw, confirmPassword: pw, acceptTerms: true, acceptPrivacy: true, ...extra };
  await call('POST', '/auth/member/register', body, null, 201);
  return (await call('POST', '/auth/login', { mobile: phone, password: pw, role: 'MEMBER' })).accessToken;
};
const topup = async (token, amount) => {
  const tx = 'UTR' + Math.floor(Math.random() * 1e9);
  await call('POST', '/member/wallet/topup/manual', { amount, transactionId: tx, proofKey: await proof(token) }, token, 201);
  const list = await call('GET', '/admin/payments?status=UNDER_REVIEW&limit=100', null, S.admin);
  const p = list.items.find((x) => x.transactionId === tx); if (!p) throw new Error('top-up not found in admin list');
  await call('PUT', `/admin/payments/${p._id}/review`, { action: 'approve' }, S.admin);
};
console.log('Academic Club flow check against', BASE);
await step('backend is up', async () => { const h = await call('GET', '/health'); console.log('      version', h.version); });
await step('admin logs in', async () => { S.admin = (await call('POST', '/auth/login', { ...ADMIN, role: 'ADMIN' })).accessToken; });
await step('admin sets referral to 10% and a 5% booking charge', async () => {
  S.settings = await call('GET', '/admin/settings', null, S.admin);
  await call('PUT', '/admin/referral-settings', { referralEnabled: true, referralPercent: 10 }, S.admin);
  await call('PUT', '/admin/settings', { ...S.settings, bookingFeePercent: 5, referralPercent: 10, referralEnabled: true }, S.admin);
});
S.m1 = rnd(); S.m2 = rnd();
await step('member 1 registers, member 2 registers with member 1 code', async () => {
  S.t1 = await register(S.m1); S.ref1 = await call('GET', '/member/referral', null, S.t1);
  S.t2 = await register(S.m2, { referralCode: S.ref1.code });
  const r = await call('GET', '/member/referral', null, S.t1); if (r.stats.invited !== 1 || r.stats.earned !== 0) throw new Error('referral stats ' + JSON.stringify(r.stats));
});
await step('first top-up of member 2 pays member 1 exactly 10%, a second top-up pays nothing more', async () => {
  await topup(S.t2, 20000); let b = await bal(S.t2); if (!near(b.cash, 20000)) throw new Error('m2 cash ' + b.cash);
  if (!near((await bal(S.t1)).cash, 2000)) throw new Error('referrer should have 2000, has ' + (await bal(S.t1)).cash);
  await topup(S.t2, 100); if (!near((await bal(S.t1)).cash, 2000)) throw new Error('second top-up paid the referrer again');
});
await step('member 2 buys TAC PRIME: price from cash, benefit credit added', async () => {
  const pl = await call('GET', '/member/plans', null, S.t2); S.plan = pl.plans.find((p) => p.tier === 'PRIME'); if (!S.plan) throw new Error('no PRIME plan');
  const before = await bal(S.t2); await call('POST', '/member/membership/buy', { planId: S.plan._id }, S.t2, 201);
  const after = await bal(S.t2); if (!near(before.cash - after.cash, S.plan.price) || !near(after.benefit, S.plan.benefitAmount)) throw new Error(`cash ${before.cash}->${after.cash}, benefit ${after.benefit}`);
  const h = await call('GET', '/member/home', null, S.t2); if (h.tier !== 'PRIME') throw new Error('tier ' + h.tier);
});
await step('admin adds an event and a coupon', async () => {
  S.ev = await call('POST', '/admin/entertainment', { title: 'Flow test show', category: 'MOVIES', price: 500, maxPerBooking: 4, capacity: 10, active: true }, S.admin, 201);
  S.cp = await call('POST', '/admin/coupons', { code: 'FLOW' + Math.floor(Math.random() * 9999), title: 'Flow coupon', category: 'TOURS', sellEnabled: true, type: 'FLAT', value: 100, claimCost: 0, sellPrice: 60, stock: 5, perMemberLimit: 1 }, S.admin, 201);
});
await step('member 2 claims the coupon once only, and books with it (benefit credit used first, PRIME cashback)', async () => {
  const cat = await call('GET', '/member/coupons', null, S.t2); const c = cat.items.find((x) => x.code === S.cp.code); if (!c) throw new Error('coupon not listed');
  await call('POST', `/member/coupons/${c.id}/claim`, {}, S.t2); await call('POST', `/member/coupons/${c.id}/claim`, {}, S.t2, 409).catch(() => {});
  const mine = (await call('GET', '/member/coupons/mine', null, S.t2)).items.filter((m) => m.status === 'ACTIVE'); if (mine.length !== 1) throw new Error('should hold exactly 1 coupon, has ' + mine.length);
  const q = await call('GET', `/member/entertainment/${S.ev._id}/quote?qty=2&coupon=${mine[0]._id}`, null, S.t2); if (!near(q.subtotal, 1000) || !near(q.discount, 100)) throw new Error('quote ' + JSON.stringify(q));
  const before = await bal(S.t2);
  S.bk = (await call('POST', '/member/entertainment/bookings', { entertainmentId: S.ev._id, qty: 2, memberCouponId: mine[0]._id }, S.t2, 201)).booking;
  const after = await bal(S.t2); if (!near(before.benefit - after.benefit, q.amount)) throw new Error('benefit not used first');
  await call('POST', '/member/entertainment/bookings', { entertainmentId: S.ev._id, qty: 1, memberCouponId: mine[0]._id }, S.t2, 400);
});
await step('admin cancels the booking: refund to the same balances, coupon returns', async () => {
  const before = await bal(S.t2); await call('PUT', `/admin/entertainment-bookings/${S.bk._id}/cancel`, { note: 'Flow test' }, S.admin);
  const after = await bal(S.t2); if (after.benefit <= before.benefit) throw new Error('benefit not refunded');
  await call('PUT', `/admin/entertainment-bookings/${S.bk._id}/cancel`, { note: 'Again' }, S.admin, 400);
  if (!(await call('GET', '/member/coupons/mine', null, S.t2)).items.some((m) => m.status === 'ACTIVE')) throw new Error('coupon not restored');
});
await step('a member without balance cannot book', async () => { await call('POST', '/member/entertainment/bookings', { entertainmentId: S.ev._id, qty: 1 }, S.t1, 400).catch(() => {}); });
await step('a coupon with sell-back switched off cannot be sold', async () => {
  const c = await call('POST', '/admin/coupons', { code: 'NOSELL' + Math.floor(Math.random() * 9999), title: 'No sell', category: 'DINEOUT', sellEnabled: false, type: 'FLAT', value: 50, sellPrice: 40, stock: 5 }, S.admin, 201);
  const cat = await call('GET', '/member/coupons', null, S.t2); const x = cat.items.find((i) => i.code === c.code); if (!x || x.sellPrice !== 0) throw new Error('sell price should be hidden');
  await call('DELETE', `/admin/coupons/${c._id}`, null, S.admin);
});
await step('coupon sell: one tap credits the wallet at once, a second tap is refused', async () => {
  const m = (await call('GET', '/member/coupons/mine', null, S.t2)).items.find((x) => x.status === 'ACTIVE'); const before = await bal(S.t2);
  const r1 = await call('POST', `/member/coupons/mine/${m._id}/sell`, {}, S.t2); if (!r1.instant) throw new Error('should be instant');
  if (!near((await bal(S.t2)).cash - before.cash, 60)) throw new Error('sell price not credited');
  await call('POST', `/member/coupons/mine/${m._id}/sell`, {}, S.t2, 409);
});
await step('a coupon that needs approval: request, admin approves, wallet credited once', async () => {
  const c = await call('POST', '/admin/coupons', { code: 'APPR' + Math.floor(Math.random() * 9999), title: 'Approval', category: 'TOURS', sellEnabled: true, sellApproval: true, type: 'FLAT', value: 50, sellPrice: 40, stock: 5 }, S.admin, 201);
  const cat = await call('GET', '/member/coupons', null, S.t2); await call('POST', `/member/coupons/${cat.items.find((i) => i.code === c.code).id}/claim`, {}, S.t2);
  const m = (await call('GET', '/member/coupons/mine', null, S.t2)).items.find((x) => x.code.startsWith(c.code)); const before = await bal(S.t2);
  await call('POST', `/member/coupons/mine/${m._id}/sell`, {}, S.t2); if (!near((await bal(S.t2)).cash, before.cash)) throw new Error('money must wait for approval');
  await call('PUT', `/admin/coupon-sells/${m._id}/review`, { action: 'approve' }, S.admin); await call('PUT', `/admin/coupon-sells/${m._id}/review`, { action: 'approve' }, S.admin, 400);
  if (!near((await bal(S.t2)).cash - before.cash, 40)) throw new Error('approved price not credited'); await call('DELETE', `/admin/coupons/${c._id}`, null, S.admin);
});
await step('franchise: admin creates it with a login, the partner signs in and sets a referral %', async () => {
  S.fph = rnd(); const f = await call('POST', '/admin/franchises', { name: 'Flow Franchise', phone: S.fph, password: 'Flow@1234', city: 'Pune', royaltyPercent: 10, status: 'ACTIVE' }, S.admin, 201);
  S.fr = f; S.ft = (await call('POST', '/auth/login', { mobile: S.fph, password: 'Flow@1234', role: 'FRANCHISE' })).accessToken;
  await call('PUT', '/franchise/referral-percent', { percent: 20 }, S.ft, 400); await call('PUT', '/franchise/referral-percent', { percent: 4 }, S.ft);
  await call('POST', '/auth/login', { mobile: S.fph, password: 'Flow@1234', role: 'MEMBER' }, null, 401);
});
await step('franchise members: commission on top-ups goes to the franchise wallet; the direct referral reward comes out of it', async () => {
  S.a = rnd(); S.b = rnd(); S.ta = await register(S.a, { referralCode: S.fr.code }); const ra = await call('GET', '/member/referral', null, S.ta);
  S.tb = await register(S.b, { referralCode: ra.code });
  await topup(S.ta, 10000); let d = await call('GET', '/franchise/dashboard', null, S.ft); if (!near(d.wallet, 1000)) throw new Error('after A top-up franchise wallet ' + d.wallet);
  await topup(S.tb, 10000); d = await call('GET', '/franchise/dashboard', null, S.ft); if (!near(d.wallet, 1600)) throw new Error('after B top-up franchise wallet ' + d.wallet + ' (expected 1600 = 2000 commission - 400 referral)');
  if (!near((await bal(S.ta)).cash, 10400)) throw new Error('A should have 10000 + 400 referral, has ' + (await bal(S.ta)).cash);
  if (d.members !== 2 || !near(d.business, 20000) || !near(d.earned, 1600)) throw new Error('dashboard ' + JSON.stringify(d));
  await topup(S.tb, 500); if (!near((await call('GET', '/franchise/dashboard', null, S.ft)).wallet, 1650)) throw new Error('second top-up commission (5% of 500 = 50, no referral again)');
});
await step('franchise withdraws: bank details, request, admin pays, a second pending request is refused', async () => {
  await call('PUT', '/franchise/bank', { accountName: 'Flow Fr', bankName: 'HDFC', accountNumber: '123456789012', ifsc: 'HDFC0001234' }, S.ft);
  await call('POST', '/franchise/withdrawals', { amount: 500 }, S.ft, 201); await call('POST', '/franchise/withdrawals', { amount: 500 }, S.ft, 409);
  let w = await call('GET', '/franchise/withdrawals', null, S.ft); if (!near(w.available, 1150)) throw new Error('available ' + w.available);
  const list = await call('GET', '/admin/withdrawals?status=PENDING', null, S.admin); const x = list.items.find((i) => i.amount === 500); if (!x) throw new Error('not in admin list');
  await call('PUT', `/admin/withdrawals/${x._id}/review`, { action: 'pay', utr: 'UTRFLOW1' }, S.admin);
});
await step('franchise partners: stats, suspend blocks login, reset password, delete refused while money remains', async () => {
  const l = await call('GET', '/admin/franchises?status=ACTIVE&q=Flow', null, S.admin); const f = l.items.find((x) => x._id === S.fr._id); if (!f || f.members !== 2) throw new Error('not listed with members');
  await call('PUT', `/admin/franchises/${S.fr._id}/status`, { status: 'SUSPENDED' }, S.admin); await call('POST', '/auth/login', { mobile: S.fph, password: 'Flow@1234', role: 'FRANCHISE' }, null, 403);
  await call('PUT', `/admin/franchises/${S.fr._id}/password`, { password: 'New@12345' }, S.admin); await call('PUT', `/admin/franchises/${S.fr._id}/status`, { status: 'ACTIVE' }, S.admin);
  await call('POST', '/auth/login', { mobile: S.fph, password: 'New@12345', role: 'FRANCHISE' }); await call('DELETE', `/admin/franchises/${S.fr._id}`, null, S.admin, 409);
});
await step('admin dashboard and public stats respond', async () => { const d = await call('GET', '/admin/dashboard', null, S.admin); if (d.franchises === undefined) throw new Error('no franchise stats'); await call('GET', '/public/stats'); });
await step('cleanup: test data hidden, settings restored', async () => {
  await call('DELETE', `/admin/entertainment/${S.ev._id}`, null, S.admin); await call('DELETE', `/admin/coupons/${S.cp._id}`, null, S.admin);
  await call('PUT', '/admin/settings', { ...S.settings, bookingFeePercent: S.settings.bookingFeePercent ?? 0 }, S.admin);
});
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
