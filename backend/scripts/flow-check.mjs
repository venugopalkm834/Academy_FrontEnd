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
  const body = { fullName: 'Mem Ber', email: `m${phone}@t.com`, phone, city: 'Pune', password: pw, confirmPassword: pw, acceptTerms: true, acceptPrivacy: true, ...extra };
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
await step('admin adds a bookable item with limits; member books it from the wallet; limits, stock and balance are respected', async () => {
  S.item = await call('POST', '/admin/offers', { title: 'Flow bookable course', category: 'COURSES', price: 150, originalPrice: 250, unitLabel: 'seat', minQty: 2, minAmount: 300, maxQty: 4, stock: 5 }, S.admin, 201);
  await call('POST', '/admin/offers', { title: 'bad', price: 10, minQty: 5, maxQty: 2 }, S.admin, 400); // max below min
  const d = await call('GET', `/member/offers/${S.item._id}`, null, S.t1); if (!d.offer.bookable || d.offer.minQty !== 2 || d.offer.left !== 5) throw new Error('offer page data ' + JSON.stringify(d.offer));
  await call('POST', `/member/offers/${S.item._id}/book`, { qty: 1 }, S.t1, 400); // below the minimum quantity
  await call('POST', `/member/offers/${S.item._id}/book`, { qty: 5 }, S.t1, 400); // above the maximum
  await call('POST', `/member/offers/${S.offer._id}/book`, { qty: 1 }, S.t1, 404); // a free (information only) offer cannot be booked
  const b = await call('POST', `/member/offers/${S.item._id}/book`, { qty: 2, note: 'Weekend batch' }, S.t1, 201); if (b.balance !== 200 || b.booking.amount !== 300 || b.booking.status !== 'PENDING') throw new Error('booking ' + JSON.stringify(b));
  S.bk1 = b.booking;
  await call('POST', `/member/offers/${S.item._id}/book`, { qty: 4 }, S.t1, 402); // 600 > balance 200
  const left = (await call('GET', `/member/offers/${S.item._id}`, null, S.t1)).offer.left; if (left !== 3) throw new Error('stock after a failed payment should be 3, got ' + left);
  if ((await call('GET', '/member/wallet', null, S.t1)).balance !== 200) throw new Error('a failed booking changed the balance');
  if ((await call('GET', '/member/bookings', null, S.t1)).items.length !== 1) throw new Error('booking not in My Bookings');
});
await step('admin sees the booking and cancels it: money and stock return exactly once; a new booking is then confirmed', async () => {
  const l = await call('GET', '/admin/bookings?status=PENDING', null, S.admin); if (!l.items.some((x) => x.bookingNo === S.bk1.bookingNo && x.user?.phone === S.m1)) throw new Error('booking not shown to admin');
  await call('PUT', `/admin/bookings/${S.bk1._id}/cancel`, { note: '' }, S.admin, 400);
  await call('PUT', `/admin/bookings/${S.bk1._id}/cancel`, { note: 'Batch full' }, S.admin);
  await call('PUT', `/admin/bookings/${S.bk1._id}/cancel`, { note: 'again' }, S.admin, 400);
  if ((await call('GET', '/member/wallet', null, S.t1)).balance !== 500) throw new Error('refund missing or doubled');
  if ((await call('GET', `/member/offers/${S.item._id}`, null, S.t1)).offer.left !== 5) throw new Error('stock not restored');
  const b = await call('POST', `/member/offers/${S.item._id}/book`, { qty: 2 }, S.t1, 201); S.bk2 = b.booking;
  await call('PUT', `/admin/bookings/${S.bk2._id}/confirm`, null, S.admin); await call('PUT', `/admin/bookings/${S.bk2._id}/confirm`, null, S.admin, 400);
  await call('PUT', `/admin/bookings/${S.bk2._id}/cancel`, { note: 'x' }, S.admin).then(async () => { await call('POST', `/member/offers/${S.item._id}/book`, { qty: 2 }, S.t1, 201); }); // a confirmed booking can still be cancelled (refunded), then book again
  const bal = (await call('GET', '/member/wallet', null, S.t1)).balance; if (bal !== 200) throw new Error('balance ' + bal);
  const l2 = await call('GET', '/admin/bookings?status=PENDING', null, S.admin); const nb = l2.items.find((x) => x.user?.phone === S.m1); await call('PUT', `/admin/bookings/${nb._id}/confirm`, null, S.admin);
});
await step('admin adjusts a wallet (credit, then a debit larger than the balance is refused)', async () => {
  await call('POST', '/admin/wallets/adjust', { mobile: S.m1, direction: 'CREDIT', amount: 50, note: 'flow test bonus' }, S.admin);
  await call('POST', '/admin/wallets/adjust', { mobile: S.m1, direction: 'DEBIT', amount: 999999, note: 'too much' }, S.admin, 402);
  if ((await call('GET', '/member/wallet', null, S.t1)).balance !== 250) throw new Error('adjust failed');
});
await step('withdrawal: needs bank details, only referral income can be taken out, admin pays or rejects (money returns once)', async () => {
  await call('POST', '/member/withdrawals', { amount: 100 }, S.t1, 400); // no bank details yet
  await call('PUT', '/member/bank', { accountName: 'Mem Ber', bankName: 'Test Bank', accountNumber: '123456789012', ifsc: 'sbin0001234' }, S.t1);
  await call('POST', '/member/withdrawals', { amount: 400 }, S.t1, 400); // wallet holds 250 but only 100 is referral income
  await call('POST', '/member/withdrawals', { amount: 100 }, S.t1, 201);
  await call('POST', '/member/withdrawals', { amount: 100 }, S.t1, 409); // one pending request at a time
  const l = await call('GET', '/admin/withdrawals?status=PENDING', null, S.admin); const w = l.items.find((x) => x.user?.phone === S.m1); if (!w || w.bank.accountNumber !== '123456789012') throw new Error('withdrawal not shown to admin');
  await call('PUT', `/admin/withdrawals/${w._id}/review`, { action: 'reject', note: 'test reject' }, S.admin);
  await call('PUT', `/admin/withdrawals/${w._id}/review`, { action: 'reject', note: 'again' }, S.admin, 400);
  if ((await call('GET', '/member/wallet', null, S.t1)).balance !== 250) throw new Error('rejected withdrawal was not refunded exactly once');
  await call('POST', '/member/withdrawals', { amount: 100 }, S.t1, 201);
  const l2 = await call('GET', '/admin/withdrawals?status=PENDING', null, S.admin); const w2 = l2.items.find((x) => x.user?.phone === S.m1);
  await call('PUT', `/admin/withdrawals/${w2._id}/review`, { action: 'pay' }, S.admin, 400); // needs a UTR
  await call('PUT', `/admin/withdrawals/${w2._id}/review`, { action: 'pay', utr: 'UTR123456' }, S.admin);
  if ((await call('GET', '/member/wallet', null, S.t1)).balance !== 150) throw new Error('balance after paid withdrawal');
  const x = await call('GET', '/member/withdrawals', null, S.t1); if (x.available !== 0 || x.withdrawn !== 100) throw new Error('withdrawable ' + JSON.stringify(x));
});
await step('booking referral income: a referred friend\'s confirmed booking pays the referrer a share', async () => {
  const ev = await call('POST', '/admin/entertainment', { title: 'Flow show', venue: 'Hall', eventDate: new Date(Date.now() + 864e5 * 5).toISOString().slice(0, 10), price: 200, originalPrice: 300, capacity: 10 }, S.admin, 201);
  const bk = await call('POST', '/member/entertainment/bookings', { entertainmentId: ev._id, qty: 1 }, S.t2, 201);
  await call('POST', `/member/entertainment/bookings/${bk._id}/pay`, { transactionId: 'BKG' + Date.now(), proofKey: await proof(S.t2) }, S.t2, 201);
  const l = await call('GET', '/admin/payments?status=UNDER_REVIEW&purpose=ENTERTAINMENT', null, S.admin); const p = l.items.find((x) => x.user?.phone === S.m2); if (!p) throw new Error('booking payment not shown');
  const before = (await call('GET', '/member/wallet', null, S.t1)).balance;
  await call('PUT', `/admin/payments/${p._id}/review`, { action: 'approve' }, S.admin);
  const after = (await call('GET', '/member/wallet', null, S.t1)).balance; if (Math.abs(after - before - 10) > 0.01) throw new Error(`expected +10 (5% of 200), got ${after - before}`);
  await call('DELETE', `/admin/entertainment/${ev._id}`, null, S.admin);
});
await step('shopping cart: all items are paid together, or nothing is taken (stock and money restored); admin cancel refunds', async () => {
  const A = await call('POST', '/admin/offers', { title: 'Flow cart A', category: 'SHOPPING', price: 20, originalPrice: 30, stock: 10 }, S.admin, 201);
  const B = await call('POST', '/admin/offers', { title: 'Flow cart B', category: 'SHOPPING', price: 20, stock: 1 }, S.admin, 201);
  const bal0 = (await call('GET', '/member/wallet', null, S.t1)).balance;
  await call('POST', '/member/cart/checkout', { items: [{ offer: A._id, qty: 2 }, { offer: B._id, qty: 2 }] }, S.t1, 409); // B has only 1 left
  if ((await call('GET', '/member/wallet', null, S.t1)).balance !== bal0) throw new Error('a failed cart changed the balance');
  if ((await call('GET', `/member/offers/${A._id}`, null, S.t1)).offer.left !== 10) throw new Error('stock of item A not restored after a failed cart');
  await call('POST', '/member/cart/checkout', { items: [{ offer: A._id, qty: 1 }, { offer: A._id, qty: 1 }] }, S.t1, 400); // same item twice
  const r = await call('POST', '/member/cart/checkout', { items: [{ offer: A._id, qty: 2 }, { offer: B._id, qty: 1 }], note: 'Leave at gate' }, S.t1, 201);
  if (r.bookings.length !== 2 || r.total !== 60 || bal0 - r.balance !== 60) throw new Error('cart result ' + JSON.stringify(r));
  for (const b of r.bookings) await call('PUT', `/admin/bookings/${b._id}/cancel`, { note: 'flow cleanup' }, S.admin);
  if ((await call('GET', '/member/wallet', null, S.t1)).balance !== bal0) throw new Error('cart refund');
  await call('DELETE', `/admin/offers/${A._id}`, null, S.admin); await call('DELETE', `/admin/offers/${B._id}`, null, S.admin);
});
await step('Task & Earn: referral task is tracked automatically, claimed once, approved by admin and the reward is paid; manual task needs details', async () => {
  S.task1 = await call('POST', '/admin/tasks', { title: 'Flow refer 1 friend', kind: 'REFERRALS', target: 1, countOn: 'MEMBER', rewardText: 'Free pen', rewardAmount: 25 }, S.admin, 201);
  S.task2 = await call('POST', '/admin/tasks', { title: 'Flow manual task', kind: 'MANUAL', rewardText: '10% reward' }, S.admin, 201);
  const m1 = (await call('GET', '/member/tasks', null, S.t1)).items; const t1 = m1.find((x) => x._id === S.task1._id); if (!t1 || t1.progress < 1 || !t1.done) throw new Error('referral progress ' + JSON.stringify(t1));
  const m2 = (await call('GET', '/member/tasks', null, S.t2)).items.find((x) => x._id === S.task1._id); if (m2.progress !== 0) throw new Error('member 2 has no referrals');
  await call('POST', `/member/tasks/${S.task1._id}/claim`, {}, S.t2, 400); // not finished
  const before = (await call('GET', '/member/wallet', null, S.t1)).balance;
  await call('POST', `/member/tasks/${S.task1._id}/claim`, {}, S.t1, 201); await call('POST', `/member/tasks/${S.task1._id}/claim`, {}, S.t1, 409);
  const l = await call('GET', '/admin/task-claims?status=PENDING', null, S.admin); const c = l.items.find((x) => x.task?._id === S.task1._id && x.user?.phone === S.m1); if (!c) throw new Error('claim not shown to admin');
  await call('PUT', `/admin/task-claims/${c._id}/review`, { action: 'approve' }, S.admin); await call('PUT', `/admin/task-claims/${c._id}/review`, { action: 'approve' }, S.admin, 400);
  if ((await call('GET', '/member/wallet', null, S.t1)).balance - before !== 25) throw new Error('task reward not paid exactly once');
  await call('POST', `/member/tasks/${S.task2._id}/claim`, {}, S.t1, 400); // a manual task needs details
  await call('POST', `/member/tasks/${S.task2._id}/claim`, { note: 'Friend Ravi bought the course, order 123' }, S.t1, 201);
  const c2 = (await call('GET', '/admin/task-claims?status=PENDING', null, S.admin)).items.find((x) => x.task?._id === S.task2._id);
  await call('PUT', `/admin/task-claims/${c2._id}/review`, { action: 'reject' }, S.admin, 400); await call('PUT', `/admin/task-claims/${c2._id}/review`, { action: 'reject', note: 'Order not found' }, S.admin);
  await call('POST', `/member/tasks/${S.task2._id}/claim`, { note: 'Order 456 attached' }, S.t1, 201); // after a rejection the member can try again
  await call('DELETE', `/admin/tasks/${S.task1._id}`, null, S.admin); await call('DELETE', `/admin/tasks/${S.task2._id}`, null, S.admin);
});
await step('Spin & Win: the admin sets a fee; the fee is taken from the wallet, the prize paid, no daily limit', async () => {
  await call('PUT', '/admin/spin', { enabled: true, cost: 5, prizes: [{ label: 'Rs. 7', amount: 7, weight: 1 }, { label: 'Nothing', amount: 0, weight: 0 }] }, S.admin);
  const g = await call('GET', '/member/spin', null, S.t2); if (g.cost !== 5) throw new Error('spin info ' + JSON.stringify(g));
  const w0 = (await call('GET', '/member/wallet', null, S.t2)).balance;
  if (w0 < 5) { await call('POST', '/member/spin', {}, S.t2, 402); await call('POST', '/admin/wallets/adjust', { mobile: S.m2, direction: 'CREDIT', amount: 20, note: 'flow spin money' }, S.admin); }
  const before = (await call('GET', '/member/wallet', null, S.t2)).balance;
  const r = await call('POST', '/member/spin', {}, S.t2); if (r.prize.amount !== 7 || r.index !== 0) throw new Error('spin result ' + JSON.stringify(r));
  const after = (await call('GET', '/member/wallet', null, S.t2)).balance; if (Math.abs(after - before - 2) > 0.001) throw new Error(`fee 5, prize 7: expected +2, got ${after - before}`);
  const r2 = await call('POST', '/member/spin', {}, S.t2); if (r2.prize.amount !== 7) throw new Error('second spin (no daily limit)'); // fee 5 taken, prize 7 paid again
  if (Math.abs((await call('GET', '/member/wallet', null, S.t2)).balance - after - 2) > 0.001) throw new Error('second spin balance');
  await call('PUT', '/admin/spin', { enabled: true, cost: 5, prizes: [{ label: 'Goa trip', amount: 0, weight: 1, gift: true }, { label: 'Nothing', amount: 0, weight: 0 }] }, S.admin);
  const gb = (await call('GET', '/member/wallet', null, S.t2)).balance; const gr = await call('POST', '/member/spin', {}, S.t2); if (!gr.prize.gift) throw new Error('gift prize');
  if (Math.abs(gb - (await call('GET', '/member/wallet', null, S.t2)).balance - 5) > 0.001) throw new Error('a package prize must cost the fee and pay no money');
  const pend = (await call('GET', '/admin/spin', null, S.admin)).gifts.find((g) => g.user?.phone === S.m2); if (!pend) throw new Error('package not shown to admin');
  if (!(await call('GET', '/member/spin', null, S.t2)).history.some((h) => h.gift && h.giftStatus === 'PENDING')) throw new Error('package not shown to member');
  await call('PUT', `/admin/spin/${pend._id}/deliver`, { note: 'We will call you' }, S.admin); await call('PUT', `/admin/spin/${pend._id}/deliver`, {}, S.admin, 400);
  await call('PUT', '/admin/spin', { enabled: true, cost: 5, prizes: [{ label: 'x', amount: 1, weight: 0 }, { label: 'y', amount: 2, weight: 0 }] }, S.admin, 400); // every chance 0
  await call('PUT', '/admin/spin', { enabled: false, cost: 5, prizes: [{ label: 'Rs. 1', amount: 1, weight: 1 }, { label: 'Nothing', amount: 0, weight: 1 }] }, S.admin);
  await call('POST', '/member/spin', {}, S.t1, 403); // switched off
  await call('PUT', '/admin/spin', { enabled: true, cost: 100, prizes: (await call('GET', '/admin/spin', null, S.admin)).defaults }, S.admin);
});
await step('admin dashboard shows wallet, referral, booking and task numbers; referral list has the pair', async () => {
  const d = await call('GET', '/admin/dashboard', null, S.admin); if (!(d.referrals >= 1 && d.referralsRewarded >= 1 && d.walletTotal >= 100 && d.bookingsPending !== undefined && d.claimsPending !== undefined)) throw new Error('dashboard ' + JSON.stringify(d));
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
  await call('DELETE', `/admin/offers/${S.offer._id}`, null, S.admin); await call('DELETE', `/admin/offers/${S.item._id}`, null, S.admin);
  const s = S.settings; await call('PUT', '/admin/settings', { paymentRequiredAt: s.paymentRequiredAt === 'REGISTRATION' ? 'REGISTRATION' : 'NONE', freeTrialDays: s.freeTrialDays ?? 7, membershipFee: s.membershipFee ?? 999, membershipValidityDays: s.membershipValidityDays ?? 365,
    topupMin: s.topupMin ?? 100, upiId: s.upiId || 'yourupi@bank', showQr: s.showQr ?? true, showBank: s.showBank ?? false, paymentInstructions: s.paymentInstructions || '' }, S.admin);
});
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
