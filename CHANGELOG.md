# Changelog

## 0.19.2
- Landing page, student dashboard and mentor dashboard restyled to match the supplied designs (navy and gold, language bar, hero banners, wallet and income cards).

## 0.19.1
Fix: the wallet screen had a stray closing brace that stopped the Angular build; removed unused imports.

## 0.19.0
Complete pivot to a career guidance platform: Student, Mentor, Admin (and Franchise).
- Students: goal, next steps, mentor, Ask Question, Book Consultation (15/30 min), Monthly Full Guidance, Job Settle Support, wallet, referral.
- Mentors: dashboard, students and steps, questions, consultations with meeting links, monthly students, job support, income wallet and withdrawals.
- Admin: Mentors, Students (assign a mentor), Enquiries, Services, prices and mentor share % in Settings.
- Franchise: pin-code enquiry leads, register students, commission, withdrawals.
- Six languages (English, Kannada, Telugu, Hindi, Tamil, Malayalam) for the site, student and mentor screens. Admin and franchise panels stay English.
- Removed: coupons, TAC PRIME, entertainment, courses and all older features.

# What is in each version, and where to see it

## v0.17.2: Registration accepts franchise codes (FAC-1001): the referral box now allows a dash.

## v0.17.1: Franchise passwords: the form always has a password field (required when adding, optional when editing); partners created before v0.17 get a login with 'Create login'; 'Reset password' works for every partner.

## v0.17.0: Franchise login (sub-admin): admin creates the partner with a mobile + password and sets the commission %; members who register with the partner's code (FAC-xxxx) belong to it; the partner earns that % of their wallet top-ups into its own wallet, sets a direct-referral % (paid from its commission), sees its own dashboard, members and earnings, and withdraws by request. Coupons: one tap sells a coupon and credits the wallet at once (admin can still require approval per coupon).

## v0.16.2: Fix: 'Not enough wallet balance' for wallets created by older versions (missing benefit field is now treated as 0, and the seed adds it). Mobile and layout polish: checkboxes, stat cards, action buttons, small phones.

## v0.16.1: Coupons get categories (Tours, Dineout, Resort, Trekking, Family Tour, Shopping...), a per-coupon 'wallet credit on sell' switch and Save as draft; admin dashboard shows coupon stats; dashed coupon cards and Redeem / Sell tabs for members; TAC PRIME banner restyled

## v0.16.0: New product: Wallet, TAC PRIME (benefit credit), Entertainment bookings, Coupons (redeem / sell back), Refer & Earn 10% of the first top-up, and admin-managed Franchise Partners. Task & Earn, Spin & Win, Shopping/Offer Zone, cart and ID card are removed.

## v0.15.6: Admin sets the daily spin limit per member (Spin & Win > Spins per member per day, 0 = no limit)

## v0.15.5: Spin & Win flow fixed: every spin has its own id (no clashing money keys), old one-spin-per-day indexes are removed, a prize that cannot be paid returns the fee, balance updates at once; admin prize editor has a Type (money / package) and a separate Add package button

## v0.15.4: Spin wheel labels fit inside the circle on phones; the Learn / Grow / Achieve strip is removed; wallet Top Up and History are smaller with Hide / Show; Spin Packages is its own admin page (pending approval / arranged) and members see My packages separately

## v0.15.3: friendly pop-ups instead of browser boxes (spin, booking, cart); Shopping page with product cards, + / − buttons and a cart (Member > Shopping, Cart); admin sets the minimum withdrawal on Admin > Withdrawals

## v0.15.2: Spin & Win packages (Goa trip, Wonderla trip...): admin ticks Package on a prize; winner is shown it, admin is notified, arranges it and marks it delivered (Admin > Spin & Win)

## v0.15.1: Spin & Win has no daily limit; the wallet balance and entry fee decide how many spins

## v0.15.0: Task & Earn, bookings, paid Spin & Win (client change)
| # | Change | Where |
|---|---|---|
| 1 | **Spin & Win costs wallet money.** Admin sets the entry fee (default Rs. 100), and the prizes (no daily limit: a member can spin while the wallet covers the fee). Fee is taken before the spin, prize credited after; a failure refunds the fee | Admin > Spin & Win. Member > Spin & Win |
| 2 | **Task & Earn replaces the dashboard offer banner.** Admin adds tasks (e.g. refer 10 people, win a Goa trip). Referral tasks count automatically, manual tasks are claimed with details and checked by admin; approval pays any wallet reward | Admin > Tasks. Member > Task & Earn |
| 3 | **Pay & Get Discount Coupon removed** (coupons are gone) | |
| 4 | **Booking from the Offer Zone.** Admin adds priced items with minimum quantity, maximum quantity, minimum amount and stock. Member books from the wallet, admin confirms or cancels (refund, stock back). Referral booking % is paid on confirmation | Admin > Offer Zone, Bookings. Member > Offer Zone, My Bookings |
| 5 | Task, booking and spin-prize income: tasks, referrals and spin prizes are withdrawable; top-ups are not | Member > Withdraw |

## v0.14.1 (includes v0.14.0): simpler site, offer payment page, withdrawals (client change)
| # | Change | Where |
|---|---|---|
| 1 | **Banners and counters removed.** The landing page is now the simple welcome hero, four discount tiles, Learn & Earn and the Club Entertainment slider | / ; Admin > Banners is gone |
| 2 | **Registration is for members only, no student / parent, education, college, DOB, Aadhaar.** Just name, mobile, email, optional city and photo, password, optional referral code | /member/register, My Profile, ID card, Admin > Members |
| 3 | **Offer Zone offers open their own page.** A paid offer (price set by admin) is paid from the wallet there and gives a coupon; a free offer shows its code / link | Member > Offer Zone > tap an offer. Admin > Offer Zone has price / worth / validity / stock |
| 4 | **Withdrawal** of referral income: member saves bank details, requests a withdrawal; admin pays and enters the UTR, or rejects (money returns to the wallet) | Member > Withdraw. Admin > Withdrawals. Minimum set in Payment Settings |
| 5 | **Referral income is automatic**: when the admin approves the friend's membership payment, the referrer's wallet is credited (no manual step) | Admin > Referrals |
| 6 | **Booking referral income**: a referred friend's confirmed Club Entertainment booking pays the referrer a % of the amount (default 5%, admin can change, 0 turns it off) | Admin > Referrals |

| 7 | **"Every week" is now "every day"** on the landing page | / |
| 8 | **Spin & Win**: one spin a day per member (day changes at midnight IST), the prize goes to the wallet. The admin sets the prizes and their chances (default average about Rs. 1.7 per spin) and can switch it off | Member > Spin & Win. Admin > Spin & Win |

Only referral and Spin & Win income can be withdrawn; top-ups stay in the wallet.
Upgrade: replace the folder, `npm run setup`, restart. Existing members keep their old data (type, education, DOB, Aadhaar) in the database, but it is no longer shown or asked.

---

## v0.13.0: members and admin only (client change)
| # | Change | Where |
|---|---|---|
| 1 | **All partner / academy features removed**: partner registration and login, institute listings, offerings, bookings, sponsors, ad requests, Find Partner Institutes, institute categories | Only Member and Admin remain. Old partner data stays in the database but is no longer used |
| 2 | **Dashboard** redesigned: wallet balance, Top Up, Offer Zone banner, coupon / refer tiles, category tiles | Member > Dashboard. Phone bottom bar: Dashboard / Offers / Wallet / Refer / Profile |
| 3 | **Wallet** with UPI and Razorpay top-up and history | Member > Wallet. Admin > Wallets (manual credit / debit) |
| 4 | **Refer & Earn, direct referral only** (default Rs. 100, paid once to the referrer) | Member > Refer & Earn; register with `?ref=CODE`. Admin > Referrals sets the amount and when it is paid |
| 5 | **Club Free Offer Zone** | Member > Offer Zone. Admin > Offer Zone |
| 6 | **Pay & Get Discount Coupon** (bought from the wallet) | Member > Pay & Get Coupon. Admin > Coupons |
| 7 | Home page: welcome hero with Become a Member / Login and the four discount tiles | / |

Not built (not in the request): Spin & Win, the Request Discount form, "Every week lucky winner".
Upgrade: replace the folder, `npm run setup`, restart. The footer must show v0.13.0.

---
(older versions below)


Check your copy first: the footer of the website shows **v0.12.0** (older) and the backend start-up line says `Academic Club API v0.12.0 running`. `npm run doctor` also checks this. If you see an older number, you are running an old copy: replace the whole folder with this one, run `npm run setup`, then `npm start`.

On a fresh start the database is filled with demo content so every feature is visible straight away (only when `SEED_DEMO` is not `false`): a WhatsApp number, 3 Club Entertainment events, 2 banner ads, 6 demo academies.
Admin login: mobile `9000000000` / `Admin@12345` (from backend/.env).

| # | Request | Where to find it |
|---|---|---|
| 1 | WhatsApp contact icon | Green round icon bottom-right on every page. Tapping it opens WhatsApp chat with the admin's number. (Hidden only if no WhatsApp number is set.) |
| 2 | Admin sets email, WhatsApp, address | Admin > **Contact & Email Settings**. Shown on the Contact page, footer, and **Help & Contact** in the member and academy panels |
| 3 | Academy ad requests with payment screenshot | Academy login > **Plans, Ads & Payments** > "Advertise on the main page". Admin approves in **Ad Requests** |
| 4 | Forms centred | All forms in member, academy and admin panels |
| 5 | Mobile and responsive | Phone: bottom menu bar in every panel, big touch targets. Try the browser at phone width |
| 6 | Admin notified on registration and every booking | Bell icon (top bar) in the admin panel + email to the admin alert address |
| 7 | "Academy Login" | Header and footer of the website, and the login page title |
| 8 | Emails via Resend, wording editable | Set `RESEND_API_KEY` in .env. Admin > **Email Templates** (edit, test, switch on/off) |
| 9 | ID card on WhatsApp | Member > **My ID Card** > "Share on WhatsApp" (and "Share PDF" on phones) |
| 10 | Club Entertainment replaces "Featured Partner Institute" | Bottom of the home page (slides). Admin > **Club Entertainment** (add any number, edit, bookings, approve). Member > **Club Entertainment** to book and pay |
| 11 | New logo, no background | Header, footer, sidebar, ID card (screen and PDF), emails and the browser tab icon. Files: `frontend/public/logo.png`, `backend/assets/logo.png` |

To change the logo later, replace those two files (keep a transparent PNG) and the two icon files `favicon.png` and `apple-touch-icon.png` in `frontend/public`.

## Fixes after v0.12.0 (images and phone layout)
- Uploads, the embedded database and the built website are now found relative to the project, not the folder the backend was started from (a different start folder used to hide every uploaded image).
- Demo banner/event pictures are re-created on start if the storage folder was replaced.
- Pictures that fail to load no longer show a broken-image icon.
- Admin/partner/member forms get the two-column grid (one column on phones); the dashboard top bar and content area are styled; footer, header, home page, banner arrows, sponsor cover, bookings and filters tuned for phones.

## v0.12.2 additions
- **Institute Categories** (Admin menu): add / rename / reorder / hide / delete the categories used in Find Partner Institutes and academy registration (e.g. "Placements" is included; add your own).
- **District** is now asked when an academy registers, and the admin can fix any academy's category / district / city / state / PIN with Partners > Edit details (old academies had no district, so the district list was empty).
- **Club Entertainment offers**: Original price + Offer price. The website shows the old price struck through, the offer price and "% OFF".
- **Delete partner**: Partners > Delete (removes the academy, its offerings and ads, and frees its mobile and email).
