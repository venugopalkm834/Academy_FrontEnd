import { Injectable, signal } from '@angular/core';
import { EN } from './en'; import { KN } from './kn'; import { TE } from './te'; import { HI } from './hi'; import { TA } from './ta'; import { ML } from './ml';

export type Lang = 'en' | 'kn' | 'te' | 'hi' | 'ta' | 'ml';
export const LANGS: { code: Lang; native: string; english: string }[] = [
  { code: 'en', native: 'English', english: 'English' }, { code: 'kn', native: 'ಕನ್ನಡ', english: 'Kannada' }, { code: 'te', native: 'తెలుగు', english: 'Telugu' },
  { code: 'hi', native: 'हिन्दी', english: 'Hindi' }, { code: 'ta', native: 'தமிழ்', english: 'Tamil' }, { code: 'ml', native: 'മലയാളം', english: 'Malayalam' },
];
const DICTS: Record<Lang, Record<string, string>> = { en: EN, kn: KN, te: TE, hi: HI, ta: TA, ml: ML };
const KEY = 'ac_lang';

// The chosen language is kept in this browser. A key that a language does not have yet falls back to English, so a screen never shows a blank.
@Injectable({ providedIn: 'root' })
export class I18nService {
  lang = signal<Lang>(this.initial());
  private initial(): Lang {
    try { const v = localStorage.getItem(KEY) as Lang | null; if (v && v in DICTS) { this.apply(v); return v; } } catch { /* storage can be blocked */ }
    return 'en';
  }
  set(l: Lang) { this.lang.set(l); this.apply(l); try { localStorage.setItem(KEY, l); } catch { /* ignore */ } }
  private apply(l: Lang) { try { document.documentElement.lang = l; } catch { /* ignore */ } }
  // t('hello {name}', { name: 'Ravi' }) replaces {name}
  t(key: string, params?: Record<string, string | number>): string {
    let s = DICTS[this.lang()][key] ?? EN[key] ?? key;
    if (params) for (const k of Object.keys(params)) s = s.split(`{${k}}`).join(String(params[k]));
    return s;
  }
  // English text regardless of the chosen language (the admin and franchise panels stay in English).
  tEn(key: string, params?: Record<string, string | number>): string { let s = EN[key] ?? key; if (params) for (const k of Object.keys(params)) s = s.split(`{${k}}`).join(String(params[k])); return s; }
  // Date and number formats follow the language too.
  locale() { return ({ en: 'en-IN', kn: 'kn-IN', te: 'te-IN', hi: 'hi-IN', ta: 'ta-IN', ml: 'ml-IN' } as const)[this.lang()]; }
}
