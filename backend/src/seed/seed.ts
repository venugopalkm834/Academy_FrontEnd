import bcrypt from 'bcryptjs'; import mongoose from 'mongoose';
import { connectDB } from '../config/db'; import '../config/env';
import { User, AdminSettings, MembershipPlan, Wallet } from '../models';
import { seedContactDefaults, seedDemoContent } from './demo-content';
import { normMobile } from '../services/mobile';
export async function runSeed() {
  const email = process.env.ADMIN_EMAIL, pass = process.env.ADMIN_PASSWORD; if (!email || !pass) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD');
  const phone = normMobile(process.env.ADMIN_PHONE || '9000000000');
  await User.updateOne({ email }, { $setOnInsert: { role: 'ADMIN', email, phone, firstName: 'Admin', status: 'ACTIVE', emailVerified: true, passwordHash: await bcrypt.hash(pass, 12) } }, { upsert: true });
  await User.updateOne({ email, phone: { $exists: false } }, { $set: { phone } }); // admins created by older versions get a mobile number
  await AdminSettings.updateOne({ key: 'global' }, { $setOnInsert: { key: 'global', referralEnabled: true, referralPercent: 10, topupMin: 100, withdrawMin: 100, upiId: 'yourupi@bank', paymentInstructions: 'Pay the exact amount, then enter the transaction ID and upload the screenshot. We verify within 24 hours. (Demo text: change in Admin > Settings)', emailFrom: 'The Academic Club <info@academicclub.com>', notifyEmail: process.env.ADMIN_EMAIL, site: { tagline: 'Learn. Travel. Connect. Grow.', contactEmail: 'info@academicclub.com' } } }, { upsert: true });
  await Wallet.updateMany({ benefit: { $exists: false } }, { $set: { benefit: 0 } }); // wallets of older versions get the new benefit balance
  await MembershipPlan.collection.deleteMany({ kind: { $exists: true } }); // plans of older versions (yearly / lifetime) are replaced by Basic + TAC PRIME
  if (!(await MembershipPlan.exists({}))) await MembershipPlan.insertMany([ // starter plans: the admin edits prices / adds plans in Membership Plans
    { name: 'Basic', tier: 'BASIC', price: 0, validityDays: 0, description: 'Free for every member', perks: ['Access to entertainment bookings', 'Basic coupons', 'Standard bookings'], order: 1 },
    { name: 'TAC PRIME', tier: 'PRIME', price: 10000, benefitAmount: 20000, validityDays: 365, bookingCashbackPercent: 10, waiveBookingFee: true, popular: true, description: 'Pay Rs. 10,000, get Rs. 20,000 in benefits',
      perks: ['10% cashback on all bookings', 'Exclusive coupons & offers', 'Early access to events', 'No convenience fees', 'Priority support'], order: 2 }]);
  await seedContactDefaults(); // WhatsApp number + contact email (admin can change them)
  if (process.env.SEED_DEMO !== 'false') await seedDemoContent();
  console.log(`Seeded. Admin login: mobile ${phone} / password from .env (ADMIN_PASSWORD)`);
}
if (require.main === module) connectDB().then(runSeed).then(() => mongoose.disconnect()).catch((e) => { console.error(e); process.exit(1); });
