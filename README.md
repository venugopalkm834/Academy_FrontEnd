# The Academic Club

Needs Node.js 20+ (`node -v`). Login is by **mobile number** + password.

**Database** (backend/.env `DB_MODE=auto`): if a MongoDB is running at `MONGO_URI` (default mongodb://127.0.0.1:27017/academic_club) it is used, so you can see the data in MongoDB Compass. If not, a **saved** embedded MongoDB is used (kept in `storage/db`, open it in Compass at mongodb://127.0.0.1:27018/academic_club). Data is no longer lost on restart. The backend prints which database it connected to.

**Going live on theacademicclub.com, Docker, Git: see DEPLOY.md.**

## Easiest start: one command
    npm install
    npm run setup        (installs backend + frontend packages, first time and after updates)
    npm start            (starts the backend, waits until it answers, then starts the website)
Open http://localhost:4200. Something wrong? Run `npm run doctor`: it checks Node, packages, backend/.env and whether the backend answers, and tells you what to fix.

**One process, one port** (no proxy, closest to the live site): `npm run serve` builds the website and the backend then serves BOTH on http://localhost:5000.

## Run (from this folder)
    npm install
    npm run setup
    npm run dev
Open http://localhost:4200  (API on :5000). First install takes a few minutes.
Or two terminals: `cd backend && npm install && npm run dev` / `cd frontend && npm install && npm start`.

## Logins
| Role    | URL                | Mobile / Password |
|---------|--------------------|-------------------|
| Admin   | /admin/login       | 9000000000 / Admin@12345 (ADMIN_PHONE and ADMIN_PASSWORD in backend/.env) |
| Member  | /login             | register at /member/register (free), or any member you created |

## What the app does (v0.14: members and admin only)
There are only two kinds of user: **Member** and **Admin**. The partner / academy side (partner login, institute listings, offerings, bookings, sponsors, ad requests) has been removed.

**Member panel** (phone bottom bar: Dashboard / Offers / Wallet / Refer / Profile)
- **Dashboard**: wallet balance + Top Up, Task & Earn banner, Spin & Win, Refer & Earn, My Bookings, and category tiles (Courses, Shopping, Tour Package, Events).
- **Wallet**: top up by UPI (transaction ID + screenshot, verified by the admin) or online with Razorpay when keys are set. Full history.
- **Refer & Earn (direct referral only)**: every member has a code and invite link. The referrer alone gets Rs. 100 (admin can change) in the wallet automatically when the friend's membership payment is approved, plus a % of the friend's confirmed Club Entertainment bookings. No levels.
- **Spin & Win**: one spin per day, prize added to the wallet; the admin sets the prizes and chances.
- **Withdraw**: save bank details, request a withdrawal of referral and spin income; the admin pays it and enters the UTR (or rejects, and the money returns).
- **Offer Zone**: offers the admin adds, searchable by category. Tapping an offer opens its page: a priced item is booked from the wallet (quantity within the admin's minimum / maximum / amount limits) and confirmed by the admin; a free one shows its code / link.
- **Task & Earn**: tasks set by the admin (refer people, buy a course...); claim when done, admin approves and the reward is paid.
- **Spin & Win**: pay the admin-set fee from the wallet, win a prize.
- Also kept: My Membership, My ID Card, Club Entertainment, My Profile, Help & Contact.

**Admin panel**: Dashboard, Members, Payments (membership / entertainment / wallet top-up), **Withdrawals**, **Spin & Win**, **Offer Zone**, **Bookings** (confirm / cancel with refund), **Tasks** (create tasks, review claims), **Wallets** (all transactions, manual credit / debit), **Referrals** (list + reward amount and trigger: when the friend registers or activates a membership), Membership Plans, Club Entertainment, Banners, Contact & Email, Email Templates, Payment Settings.

## Checks
`cd backend && npm run build && node logic.test.js` runs the free-days / payment-mode / Aadhaar logic tests.

## Check every flow automatically
With the backend running, in another terminal: `cd backend && npm run check:flow`. It registers two members with a referral code, runs membership and wallet top-up approvals, the referral reward, Offer Zone bookings (limits, stock, confirm, cancel-refund), Task & Earn claims, the Spin & Win fee and wallet adjustments, prints a tick or cross per step, and restores your payment settings.

## Mobile login and validation
- Mobile = 10 digits starting 6-9 (+91 / 0 prefixes and spaces are accepted and cleaned). Registration and login show inline errors and the server validates again. Each mobile number can be registered once.
- Forgot password: enter the mobile number; a reset link is emailed to the address on the account (no SMS gateway is configured).

## Troubleshooting
- **Red bar "Cannot reach the backend"**: the backend is not running or crashed on start. Run `npm run doctor`, then `npm start` and read the FIRST red line of the backend output (the usual causes: packages not installed -> `npm run setup`; `AADHAAR_KEY` not 64 hex characters; port 5000 already used -> `kill-ports.bat`). If you changed `proxy.conf.json` or the port, restart `npm start`.
- **Red bar "backend is out of date"**: an OLD backend is still running on port 5000. On Windows double-click `kill-ports.bat` (or run `netstat -ano | findstr :5000` then `taskkill /PID <pid> /F`), then `npm run dev`. Confirm http://localhost:5000/api/health shows `"version":"0.13.0"`.
- Backend start-up must print `Academic Club API v0.13.0 running` and `Seeded. Admin login: mobile …`. If not, you are running an old backend folder.
- A red bar at the top of the site means the backend is old or not running.
- After every backend restart the in-memory database is reset (re-register, or use the demo logins). Use a real MongoDB to keep data.
- Always replace BOTH folders from the zip, then run `npm install` in each (new packages were added).

## Real MongoDB
In backend/.env set USE_MEMORY_DB=false and MONGO_URI=..., then `npm run seed` once. Set SEED_DEMO=false to skip demo data.

## Structure
backend/src: config, models (one file per collection), middleware, services, modules/{auth,public,member,admin,payments,upload}, seed
frontend/src/app: core (api, auth, guards, interceptors), layouts, features/{home,auth,member,admin}, shared/components — each component has .ts + .html + .scss (or inline template)
