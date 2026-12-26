import { User } from '../models';
import { HttpError } from '../middleware';
import { credit, round2 } from './wallet';
import { getSettings } from './settings';

export type Service = 'question' | 'consult' | 'monthly' | 'job';

// Prices and mentor shares come from the admin settings (with the defaults of the original design).
export async function prices() {
  const s: any = await getSettings();
  return { question: s.guideQuestionPrice ?? 10, consult15: s.guideConsult15Price ?? 99, consult30: s.guideConsult30Price ?? 199, monthly: s.guideMonthlyPrice ?? 499, monthlyDays: s.guideMonthlyDays ?? 30, job: s.guideJobPrice ?? 0,
    share: { question: s.mentorShareQuestion ?? 70, consult: s.mentorShareConsult ?? 70, monthly: s.mentorShareMonthly ?? 70, job: s.mentorShareJob ?? 70 } };
}
export const cut = (price: number, pct: number) => round2((price * pct) / 100);

// Every paid service goes to the student's assigned mentor.
export async function mentorOf(studentId: any): Promise<any> {
  const u: any = await User.findById(studentId).select('mentor').lean();
  const m: any = u?.mentor ? await User.findOne({ _id: u.mentor, role: 'MENTOR', status: 'ACTIVE', deletedAt: null }).select('firstName lastName').lean() : null;
  if (!m) throw new HttpError(409, 'Your mentor has not been assigned yet. The admin will connect you to a mentor soon.');
  return m;
}
// Adds the mentor's share to the mentor's wallet. The key makes it safe to call twice.
export const payMentor = (mentor: any, amount: number, note: string, key: string) => credit(mentor, amount, 'MENTOR_EARNING', note, key, { silent: true });
export const personName = (u: any) => [u?.firstName, u?.lastName].filter(Boolean).join(' ');
