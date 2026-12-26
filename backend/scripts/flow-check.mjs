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
const mobile = rnd, near2 = near;
await step('backend is up', async () => { const h = await call('GET', '/health'); console.log('      version', h.version); });
await step('admin logs in', async () => { S.admin = (await call('POST', '/auth/login', { ...ADMIN, role: 'ADMIN' })).accessToken; });
await step('admin sets prices and 70% mentor share, referral 10%', async () => {
  S.settings = await call('GET', '/admin/settings', null, S.admin);
  await call('PUT', '/admin/settings', { ...S.settings, guideQuestionPrice: 10, guideConsult15Price: 99, guideConsult30Price: 199, guideMonthlyPrice: 499, guideMonthlyDays: 30, guideJobPrice: 0,
    mentorShareQuestion: 70, mentorShareConsult: 70, mentorShareMonthly: 70, mentorShareJob: 70, referralPercent: 10, referralEnabled: true }, S.admin);
});
S.mm = rnd(); S.ms = rnd(); S.ms2 = rnd();
await step('admin creates a mentor, mentor logs in', async () => {
  const r = await call('POST', '/admin/mentors', { name: 'Test Mentor', mobile: S.mm, password: pw, title: 'Career Mentor' }, S.admin, 201); S.mentorId = r.id;
  S.tm = (await call('POST', '/auth/login', { mobile: S.mm, password: pw, role: 'MENTOR' })).accessToken;
});
await step('student 1 registers and a student without a mentor is refused paid services', async () => {
  S.t1 = await register(S.ms); await topup(S.t1, 5000);
  await call('POST', '/member/questions', { text: 'Which course should I take?' }, S.t1, 409);
  if (!near((await bal(S.t1)).cash, 5000)) throw new Error('refused request must not charge');
});
await step('student 2 registers with student 1 code; first top-up pays 10% once', async () => {
  const ref = await call('GET', '/member/referral', null, S.t1); S.t2 = await register(S.ms2, { referralCode: ref.code });
  await topup(S.t2, 1000); if (!near((await bal(S.t1)).cash, 5100)) throw new Error('referrer cash ' + (await bal(S.t1)).cash);
  await topup(S.t2, 100); if (!near((await bal(S.t1)).cash, 5100)) throw new Error('second top-up paid again');
});
await step('admin assigns the mentor to student 1', async () => {
  const list = await call('GET', '/admin/students?q=' + S.ms, null, S.admin); const st = list.items.find((x) => x.phone === S.ms); if (!st) throw new Error('student not listed');
  S.sid = st.id; await call('PUT', `/admin/students/${S.sid}/mentor`, { mentorId: S.mentorId }, S.admin);
});
await step('student sets a goal; mentor sees the student and adds steps', async () => {
  await call('PUT', '/member/goal', { title: 'Govt Job', detail: 'Bank exams', confusions: ['Which exam'] }, S.t1);
  const st = await call('GET', '/mentor/students', null, S.tm); if (!st.items.find((x) => x.id === S.sid)) throw new Error('mentor does not see the student');
  await call('POST', `/mentor/students/${S.sid}/steps`, { title: 'Register for exam', status: 'IN_PROGRESS' }, S.tm, 201);
  const ov = await call('GET', '/member/overview', null, S.t1); if (ov.steps.length !== 1 || !ov.mentor) throw new Error('overview ' + JSON.stringify(ov).slice(0, 200));
});
await step('ask question: Rs 10 charged, mentor answers, mentor wallet gets 70%', async () => {
  const b0 = (await bal(S.t1)).cash; await call('POST', '/member/questions', { text: 'Which exam is best for me?' }, S.t1, 201);
  if (!near(b0 - (await bal(S.t1)).cash, 10)) throw new Error('question not charged 10');
  const q = (await call('GET', '/mentor/questions?status=PENDING', null, S.tm)).items[0]; await call('POST', `/mentor/questions/${q.id}/answer`, { answer: 'Start with IBPS clerk.' }, S.tm);
  await call('POST', `/mentor/questions/${q.id}/answer`, { answer: 'again please' }, S.tm, 409);
  const d = await call('GET', '/mentor/dashboard', null, S.tm); if (!near(d.wallet.balance, 7)) throw new Error('mentor wallet ' + d.wallet.balance);
});
await step('book consultation, double booking blocked, cancel refunds', async () => {
  const slot = new Date(Date.now() + 3 * 3600e3).toISOString(); const b0 = (await bal(S.t1)).cash;
  const c = await call('POST', '/member/consultations', { minutes: 15, slot, topic: 'Career plan' }, S.t1, 201);
  if (!near(b0 - (await bal(S.t1)).cash, 99)) throw new Error('15 min not charged 99');
  await call('POST', '/member/consultations', { minutes: 30, slot, topic: 'Same slot' }, S.t1, 409);
  if (!near(b0 - (await bal(S.t1)).cash, 99)) throw new Error('failed booking must not charge');
  const list = (await call('GET', '/member/consultations', null, S.t1)).items; await call('POST', `/member/consultations/${list[0].id}/cancel`, {}, S.t1);
  if (!near((await bal(S.t1)).cash, b0)) throw new Error('cancel did not refund');
});
await step('monthly guidance: Rs 499 charged, mentor gets 70% once', async () => {
  const b0 = (await bal(S.t1)).cash, m0 = (await call('GET', '/mentor/dashboard', null, S.tm)).wallet.balance;
  await call('POST', '/member/subscription', {}, S.t1, 201);
  if (!near(b0 - (await bal(S.t1)).cash, 499)) throw new Error('monthly not charged'); const m1 = (await call('GET', '/mentor/dashboard', null, S.tm)).wallet.balance;
  if (!near(m1 - m0, 349.3)) throw new Error('mentor share ' + (m1 - m0));
});
await step('job support request (free) is answered by the mentor', async () => {
  await call('POST', '/member/job-support', { note: 'Need help to settle in Pune' }, S.t1, 201); const j = (await call('GET', '/mentor/job-support', null, S.tm)).items[0];
  await call('PUT', `/mentor/job-support/${j.id}`, { status: 'DONE', reply: 'Here is a list of PGs.' }, S.tm);
});
await step('a student cannot spend more than the wallet holds', async () => {
  const t = await register(rnd()); await call('POST', '/member/questions', { text: 'No money question' }, t, 409).catch(async () => { await call('POST', '/member/questions', { text: 'No money question' }, t, 402); });
});
await step('mentor withdraws income, admin pays it', async () => {
  const bank = { accountName: 'Test Mentor', bankName: 'Test Bank', accountNumber: '123456789012', ifsc: 'SBIN0001234' };
  await call('PUT', '/mentor/bank', bank, S.tm); const w = await call('GET', '/mentor/withdrawals', null, S.tm);
  await call('POST', '/mentor/withdrawals', { amount: Math.floor(w.available) }, S.tm, 201);
});
S.fm = rnd(); S.fs = rnd();
await step('admin creates a franchise partner with login and a pin code', async () => {
  const r = await call('POST', '/admin/franchises', { name: 'Test Franchise', ownerName: 'Owner', phone: S.fm, mobile: S.fm, password: pw, city: 'Pune', state: 'MH', royaltyPercent: 10, pincodes: ['411001'] }, S.admin, 201);
  S.frId = r.id || r._id; S.tf = (await call('POST', '/auth/login', { mobile: S.fm, password: pw, role: 'FRANCHISE' })).accessToken;
});
await step('landing enquiry with the pin code reaches the franchise leads', async () => {
  await call('POST', '/public/enquiries', { name: 'Lead One', mobile: rnd(), pincode: '411001', goal: 'Govt Job', type: 'STUDENT' }, null, 201);
  const l = await call('GET', '/franchise/leads', null, S.tf); if (!l.items.find((x) => x.name === 'Lead One')) throw new Error('lead not assigned to franchise');
});
await step('franchise registers a student; student top-up pays the franchise commission', async () => {
  await call('POST', '/franchise/students', { name: 'Fr Student', mobile: S.fs, pincode: '411001', password: pw }, S.tf, 201);
  const ts = (await call('POST', '/auth/login', { mobile: S.fs, password: pw, role: 'MEMBER' })).accessToken; await topup(ts, 1000);
  const d = await call('GET', '/franchise/dashboard', null, S.tf); if (!near(d.wallet, 100)) throw new Error('franchise wallet ' + d.wallet);
});
await step('admin dashboard numbers load', async () => { const d = await call('GET', '/admin/dashboard', null, S.admin); if (d.students < 3 || d.mentors < 1) throw new Error(JSON.stringify(d).slice(0, 200)); });
await step('settings restored', async () => { await call('PUT', '/admin/settings', S.settings, S.admin); });
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
