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

console.log('Academic Club flow check against', BASE);
await step('backend is up and has the expected version', async () => { const h = await call('GET', '/health'); S.version = h.version; console.log('      version', h.version, '| db', h.db?.name, h.db?.host + ':' + h.db?.port, '| folder', h.folder); });
await step('admin logs in with mobile number', async () => { S.admin = (await call('POST', '/auth/login', { ...ADMIN, role: 'ADMIN' })).accessToken; });
await step('login rejects a wrong password and an invalid mobile', async () => { await call('POST', '/auth/login', { ...ADMIN, password: 'nope', role: 'ADMIN' }, null, 401); await call('POST', '/auth/login', { mobile: '12345', password: 'x', role: 'ADMIN' }, null, 400); });

await step('admin saves payment settings (UPI, no payment required)', async () => {
  S.settings = await call('GET', '/admin/settings', null, S.admin);
  await call('PUT', '/admin/settings', { paymentRequiredAt: 'NONE', freeTrialDays: 7, membershipFee: 999, membershipValidityDays: 365, topupMin: 100, upiId: 'test@upi', showQr: false, showBank: false, paymentInstructions: 'test' }, S.admin);
  await call('PUT', '/admin/referral-settings', { referralEnabled: true, referralReward: 100, referralRewardOn: 'MEMBERSHIP' }, S.admin);
});
S.m1 = rnd(); S.m2 = rnd();
const register = async (phone, extra = {}) => {
  const body = { fullName: 'Mem Ber', memberType: 'STUDENT', email: `m${phone}@t.com`, phone, gender: 'MALE', dob: '2012-01-01', address: '2 Road, Pune', state: 'Maharashtra', district: 'Pune', city: 'Pune', pin: '411001',
    educationLevel: 'STD_8', aadhaar: aadhaar(), aadhaarConsent: true, photoKey: await selfie(), password: pw, confirmPassword: pw, acceptTerms: true, acceptPrivacy: true, ...extra };
  await call('POST', '/auth/member/register', body, null, 201);
  return (await call('POST', '/auth/login', { mobile: phone, password: pw, role: 'MEMBER' })).accessToken;
};
await step('partner registration and partner login no longer exist', async () => {
  await call('POST', '/auth/partner/register', { institutionName: 'X' }, null, 404);
  await call('POST', '/auth/login', { mobile: rnd(), password: pw, role: 'PARTNER' }, null, 400);
});
await step('member 1 registers and gets a referral code', async () => {
  S.t1 = await register(S.m1); S.ref1 = await call('GET', '/member/referral', null, S.t1);
  if (!/^TAC[A-Z0-9]{6}$/.test(S.ref1.code)) throw new Error('bad referral code ' + S.ref1.code);
});
await step('member 2 registers with member 1 code (direct referral) and shows as pending', async () => {
  S.t2 = await register(S.m2, { referralCode: S.ref1.code });
  const r = await call('GET', '/member/referral', null, S.t1); if (r.stats.invited !== 1 || r.stats.pending !== 1 || r.stats.earned !== 0) throw new Error('referral stats ' + JSON.stringify(r.stats));
});
await step('wallet starts empty; top-up below the minimum is refused', async () => {
  const w = await call('GET', '/member/wallet', null, S.t1); if (w.balance !== 0) throw new Error('balance ' + w.balance);
  await call('POST', '/member/wallet/topup/manual', { amount: 10, transactionId: 'LOW' + Date.now(), proofKey: await proof(S.t1) }, S.t1, 400);
});
await step('member 2 pays membership; admin approves; member 1 gets the Rs. 100 referral bonus exactly once', async () => {
  const pl = await call('GET', '/member/plans', null, S.t2); S.plan = pl.plans[0];
  await call('POST', '/member/membership/pay-manual', { planId: S.plan._id, transactionId: 'MEM' + Date.now(), proofKey: await proof(S.t2) }, S.t2, 201);
  const l = await call('GET', '/admin/payments?status=UNDER_REVIEW&purpose=MEMBERSHIP', null, S.admin); const p = l.items.find((x) => x.user?.phone === S.m2); if (!p) throw new Error('payment not shown to admin');
  await call('PUT', `/admin/payments/${p._id}/review`, { action: 'approve' }, S.admin);
  await call('PUT', `/admin/payments/${p._id}/review`, { action: 'approve' }, S.admin, 400); // cannot approve twice
  const w = await call('GET', '/member/wallet', null, S.t1); if (w.balance !== 100) throw new Error('referrer balance ' + w.balance);
  const r = await call('GET', '/member/referral', null, S.t1); if (r.stats.rewarded !== 1 || r.stats.earned !== 100) throw new Error('referral stats ' + JSON.stringify(r.stats));
});
await step('member 1 tops up Rs. 400 by UPI; admin approves; balance is 500', async () => {
  await call('POST', '/member/wallet/topup/manual', { amount: 400, transactionId: 'TOP' + Date.now(), proofKey: await proof(S.t1) }, S.t1, 201);
  const l = await call('GET', '/admin/payments?status=UNDER_REVIEW&purpose=WALLET_TOPUP', null, S.admin); const p = l.items.find((x) => x.user?.phone === S.m1); if (!p) throw new Error('top-up not shown to admin');
  await call('PUT', `/admin/payments/${p._id}/review`, { action: 'approve' }, S.admin);
  const w = await call('GET', '/member/wallet', null, S.t1); if (w.balance !== 500) throw new Error('balance ' + w.balance); if (!w.txns.some((t) => t.type === 'TOPUP')) throw new Error('no top-up in history');
});
await step('admin adds an offer; member sees it in the Offer Zone by category', async () => {
  S.offer = await call('POST', '/admin/offers', { title: 'Flow test offer', category: 'SHOPPING', discountText: '20% OFF', code: 'flow20' }, S.admin, 201);
  const o = await call('GET', '/member/offers?category=SHOPPING', null, S.t1); if (!o.items.some((x) => x.title === 'Flow test offer' && x.code === 'FLOW20')) throw new Error('offer not visible');
  const none = await call('GET', '/member/offers?category=TOUR&q=flow%20test', null, S.t1); if (none.items.length) throw new Error('category filter broken');
});
await step('Pay & Get Coupon: member buys a coupon from the wallet; stock and balance are respected', async () => {
  const plan = await call('POST', '/admin/coupon-plans', { title: 'Flow coupon', price: 200, value: 800, validityDays: 30, stock: 1 }, S.admin, 201); S.plan2 = plan;
  const b = await call('POST', '/member/coupons/buy', { planId: plan._id }, S.t1, 201); if (b.balance !== 300 || !/^CPN-/.test(b.coupon.code)) throw new Error('buy result ' + JSON.stringify(b));
  await call('POST', '/member/coupons/buy', { planId: plan._id }, S.t1, 404); // sold out (stock 1)
  const poor = await call('POST', '/admin/coupon-plans', { title: 'Too dear', price: 100000, value: 1, stock: 0 }, S.admin, 201);
  await call('POST', '/member/coupons/buy', { planId: poor._id }, S.t1, 402); // not enough balance
  const w = await call('GET', '/member/wallet', null, S.t1); if (w.balance !== 300) throw new Error('balance changed by a failed purchase: ' + w.balance);
  if ((await call('GET', '/member/coupons/mine', null, S.t1)).items.length !== 1) throw new Error('coupon not in My Coupons');
  S.coupon = b.coupon; await call('DELETE', `/admin/coupon-plans/${poor._id}`, null, S.admin);
});
await step('admin finds the coupon by code and marks it used; a used coupon cannot be used or cancelled again', async () => {
  const l = await call('GET', `/admin/coupons?q=${S.coupon.code}`, null, S.admin); if (l.items.length !== 1) throw new Error('coupon not found by code');
  await call('PUT', `/admin/coupons/${S.coupon._id}/use`, { note: 'used at counter' }, S.admin);
  await call('PUT', `/admin/coupons/${S.coupon._id}/use`, {}, S.admin, 400); await call('PUT', `/admin/coupons/${S.coupon._id}/cancel`, null, S.admin, 400);
});
await step('admin cancels an unused coupon and the money returns to the wallet', async () => {
  const plan = await call('POST', '/admin/coupon-plans', { title: 'Flow refund coupon', price: 50, value: 100 }, S.admin, 201);
  const b = await call('POST', '/member/coupons/buy', { planId: plan._id }, S.t1, 201); if (b.balance !== 250) throw new Error('balance ' + b.balance);
  await call('PUT', `/admin/coupons/${b.coupon._id}/cancel`, null, S.admin);
  const w = await call('GET', '/member/wallet', null, S.t1); if (w.balance !== 300) throw new Error('refund missing: ' + w.balance);
  await call('DELETE', `/admin/coupon-plans/${plan._id}`, null, S.admin);
});
await step('admin adjusts a wallet (credit, then a debit larger than the balance is refused)', async () => {
  await call('POST', '/admin/wallets/adjust', { mobile: S.m1, direction: 'CREDIT', amount: 50, note: 'flow test bonus' }, S.admin);
  await call('POST', '/admin/wallets/adjust', { mobile: S.m1, direction: 'DEBIT', amount: 999999, note: 'too much' }, S.admin, 402);
  if ((await call('GET', '/member/wallet', null, S.t1)).balance !== 350) throw new Error('adjust failed');
});
await step('admin dashboard shows wallet, referral and coupon numbers; referral list has the pair', async () => {
  const d = await call('GET', '/admin/dashboard', null, S.admin); if (!(d.referrals >= 1 && d.referralsRewarded >= 1 && d.walletTotal >= 350)) throw new Error('dashboard ' + JSON.stringify(d));
  const r = await call('GET', '/admin/referrals', null, S.admin); if (!r.items.some((x) => x.referrer?.phone === S.m1 && x.referred?.phone === S.m2 && x.status === 'REWARDED')) throw new Error('referral not listed');
});
await step('admin adds a banner and contact details (unchanged features still work)', async () => {
  const b = await call('POST', '/admin/banners', { title: 'Flow test banner', imageUrl: '/uploads/test.jpg', linkUrl: '/member/register', placement: 'HOME' }, S.admin, 201);
  if (!(await call('GET', '/public/banners?placement=HOME')).items.some((x) => x.title === 'Flow test banner')) throw new Error('banner not public');
  await call('POST', '/admin/banners', { imageUrl: '/uploads/x.jpg', linkUrl: 'javascript:alert(1)' }, S.admin, 400); await call('DELETE', `/admin/banners/${b._id}`, null, S.admin);
  await call('PUT', '/admin/site', { contactEmail: 'info@academicclub.com', whatsapp: '9876543210' }, S.admin);
  const c = await call('GET', '/public/contact'); if (!c.whatsappLink.startsWith('https://wa.me/919876543210')) throw new Error('bad WhatsApp link');
});
await step('cleanup: test offer removed, settings restored', async () => {
  await call('DELETE', `/admin/offers/${S.offer._id}`, null, S.admin); await call('DELETE', `/admin/coupon-plans/${S.plan2._id}`, null, S.admin);
  const s = S.settings; await call('PUT', '/admin/settings', { paymentRequiredAt: s.paymentRequiredAt === 'REGISTRATION' ? 'REGISTRATION' : 'NONE', freeTrialDays: s.freeTrialDays ?? 7, membershipFee: s.membershipFee ?? 999, membershipValidityDays: s.membershipValidityDays ?? 365,
    topupMin: s.topupMin ?? 100, upiId: s.upiId || 'yourupi@bank', showQr: s.showQr ?? true, showBank: s.showBank ?? false, paymentInstructions: s.paymentInstructions || '' }, S.admin);
});
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
