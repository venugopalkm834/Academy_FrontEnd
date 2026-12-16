import crypto from 'crypto';
import { getSettings } from './settings';

export interface Prize { label: string; amount: number; weight: number; gift?: boolean } // gift = a package such as a trip: no wallet money, the admin arranges it
// Used until the admin saves his own list. Average payout is about Rs. 1.7 per spin.
export const DEFAULT_PRIZES: Prize[] = [
  { label: 'Better luck next time', amount: 0, weight: 40 }, { label: '₹1', amount: 1, weight: 30 }, { label: '₹2', amount: 2, weight: 15 },
  { label: '₹5', amount: 5, weight: 10 }, { label: '₹10', amount: 10, weight: 4 }, { label: '₹20', amount: 20, weight: 1 },
];
export const todayIST = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10); // the day changes at midnight India time
export async function spinConfig() {
  const s: any = await getSettings(); const p = (s.spinPrizes && s.spinPrizes.length ? s.spinPrizes : DEFAULT_PRIZES) as Prize[];
  return { enabled: s.spinEnabled !== false, cost: Math.max(0, Number(s.spinCost ?? 100) || 0), perDay: Math.max(0, Math.floor(Number(s.spinPerDay ?? 0) || 0)), prizes: p.map((x) => ({ label: x.label, amount: Number(x.amount) || 0, weight: Math.max(0, Number(x.weight) || 0), gift: !!x.gift })) };
}
// The server picks the prize (never the browser), using a secure random number weighted by `weight`.
export function pickPrize(prizes: Prize[]) {
  const total = prizes.reduce((a, p) => a + p.weight, 0); if (!(total > 0)) return 0;
  let r = crypto.randomInt(0, Math.round(total * 100)) / 100;
  for (let i = 0; i < prizes.length; i++) { r -= prizes[i].weight; if (r < 0) return i; }
  return prizes.length - 1;
}
