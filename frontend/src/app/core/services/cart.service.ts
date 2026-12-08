import { Injectable, computed, signal } from '@angular/core';

export interface CartLine { id: string; title: string; imageUrl?: string; unitLabel?: string; price: number; originalPrice: number; minQty: number; maxQty: number; minAmount: number; left: number | null; qty: number }
const KEY = 'ac-cart-v1';

// The shopping cart lives in the phone's browser until the member pays. The server checks every limit again at checkout.
@Injectable({ providedIn: 'root' })
export class CartService {
  lines = signal<CartLine[]>(this.read());
  count = computed(() => this.lines().reduce((a, l) => a + l.qty, 0));
  total = computed(() => Math.round(this.lines().reduce((a, l) => a + l.price * l.qty, 0) * 100) / 100);
  saved = computed(() => Math.round(this.lines().reduce((a, l) => a + Math.max(0, l.originalPrice - l.price) * l.qty, 0) * 100) / 100);
  private read(): CartLine[] { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  private save(a: CartLine[]) { this.lines.set(a); try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* storage unavailable */ } }
  qty(id: string) { return this.lines().find((l) => l.id === id)?.qty || 0; }
  /** Plus button: the first tap adds the offer's minimum quantity. */
  add(o: any) {
    const cap = (l: { maxQty: number; left: number | null }) => Math.min(l.maxQty > 0 ? l.maxQty : Infinity, l.left ?? Infinity);
    const cur = this.lines().find((l) => l.id === o._id);
    const line: CartLine = { id: o._id, title: o.title, imageUrl: o.imageUrl, unitLabel: o.unitLabel, price: o.price, originalPrice: o.originalPrice || 0, minQty: o.minQty || 1, maxQty: o.maxQty || 0, minAmount: o.minAmount || 0, left: o.left ?? null, qty: 0 };
    if (!cur) { if (cap(line) >= line.minQty) this.save([...this.lines(), { ...line, qty: line.minQty }]); return; }
    if (cur.qty + 1 <= cap(cur)) this.save(this.lines().map((l) => (l.id === o._id ? { ...l, qty: l.qty + 1 } : l)));
  }
  /** Minus button: below the minimum quantity the item leaves the cart. */
  dec(id: string) { const c = this.lines().find((l) => l.id === id); if (!c) return; this.save(c.qty - 1 < c.minQty ? this.lines().filter((l) => l.id !== id) : this.lines().map((l) => (l.id === id ? { ...l, qty: l.qty - 1 } : l))); }
  remove(id: string) { this.save(this.lines().filter((l) => l.id !== id)); }
  clear() { this.save([]); }
  /** Why this line cannot be paid yet (empty when fine). */
  problem(l: CartLine): string {
    if (l.qty < l.minQty) return `Minimum ${l.minQty}`;
    if (l.maxQty > 0 && l.qty > l.maxQty) return `Maximum ${l.maxQty}`;
    if (l.left !== null && l.qty > l.left) return `Only ${l.left} left`;
    if (l.price * l.qty < l.minAmount) return `Minimum amount ₹${l.minAmount}`;
    return '';
  }
}
