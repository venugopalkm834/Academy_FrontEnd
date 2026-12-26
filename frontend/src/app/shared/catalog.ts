// Shared lists. Every label is a translation key (see core/i18n), so the site follows the chosen language.
export interface GoalCard { key: string; icon: string; bg: string; color: string }
export const GOAL_CARDS: GoalCard[] = [
  { key: 'govt', icon: '🏛️', bg: '#e4ecfb', color: '#fff' }, { key: 'software', icon: '💻', bg: '#e3eeff', color: '#fff' }, { key: 'business', icon: '💼', bg: '#fdf0d3', color: '#fff' },
  { key: 'wfh', icon: '🏠', bg: '#efe7fb', color: '#fff' }, { key: 'teaching', icon: '📖', bg: '#dff3e7', color: '#fff' }, { key: 'confused', icon: '❔', bg: '#eef0f4', color: '#0b2a63' },
];
export const QUALIFICATIONS = ['tenth', 'puc', 'diploma', 'degree', 'pg', 'other'] as const;
export const CONFUSION_KEYS = ['neetEng', 'course', 'after12', 'switch', 'exam'] as const;
// status -> translation key
export const STAGE_KEY: Record<string, string> = { ENQUIRED: 'stage.ENQUIRED', FOLLOW_UP: 'stage.FOLLOW_UP', INTERESTED: 'stage.INTERESTED', GUIDED: 'stage.GUIDED' };
export const STEP_KEY: Record<string, string> = { COMPLETED: 'step.COMPLETED', IN_PROGRESS: 'step.IN_PROGRESS', UPCOMING: 'step.UPCOMING' };
export const Q_KEY: Record<string, string> = { PENDING: 'q.PENDING', ANSWERED: 'q.ANSWERED', REFUNDED: 'q.REFUNDED' };
export const C_KEY: Record<string, string> = { BOOKED: 'c.BOOKED', COMPLETED: 'c.COMPLETED', CANCELLED: 'c.CANCELLED' };
export const J_KEY: Record<string, string> = { OPEN: 'j.OPEN', IN_PROGRESS: 'j.IN_PROGRESS', DONE: 'j.DONE', CANCELLED: 'j.CANCELLED' };
export const LEAD_STATUS: Record<string, string> = { NEW: 'New', CONTACTED: 'Contacted', FOLLOW_UP: 'Follow up', JOINED: 'Joined', CLOSED: 'Closed' };
