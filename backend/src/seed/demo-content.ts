import { AdminSettings } from '../models';
import { normMobile } from '../services/mobile';

export async function seedContactDefaults() {
  const wa = normMobile(process.env.WHATSAPP_NUMBER || process.env.ADMIN_PHONE || '9000000000');
  await AdminSettings.updateOne({ key: 'global', $or: [{ 'site.whatsapp': { $exists: false } }, { 'site.whatsapp': '' }] }, { $set: { 'site.whatsapp': wa, 'site.whatsappMessage': 'Hello, I need help with The Academic Club.' } });
  await AdminSettings.updateOne({ key: 'global', $or: [{ 'site.contactEmail': { $exists: false } }, { 'site.contactEmail': '' }] }, { $set: { 'site.contactEmail': 'info@academicclub.com' } });
}
// Nothing to seed for career guidance: the admin creates mentors, assigns students and sets prices in the panel.
export async function seedDemoContent() { /* intentionally empty */ }
