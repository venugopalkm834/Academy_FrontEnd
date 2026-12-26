import { Component, ElementRef, HostListener, inject, signal } from '@angular/core';
import { I18nService, LANGS } from './i18n.service';

// Language picker: a globe button that opens the six languages. Choosing one changes the whole site at once.
@Component({
  selector: 'ac-lang-switch',
  template: `
<div class="ls"><button type="button" class="ls-btn" (click)="open.set(!open())" [attr.aria-expanded]="open()" aria-label="Language">🌐 <b>{{ current().native }}</b> <small>▾</small></button>
  @if (open()) { <ul class="ls-menu">@for (l of langs; track l.code) { <li><button type="button" [class.on]="l.code === i18n.lang()" (click)="pick(l.code)"><span>{{ l.native }}</span> <small>{{ l.english }}</small></button></li> }</ul> }</div>`,
  styles: [`.ls { position: relative; display: inline-block; } .ls-btn { display: inline-flex; align-items: center; gap: 6px; background: #fff; border: 1px solid #c3cfe0; border-radius: 22px; padding: 6px 12px; font-weight: 600; font-size: 13px; font-family: inherit; color: #062b55; cursor: pointer; min-height: 38px; }
    .ls-menu { position: absolute; right: 0; top: calc(100% + 6px); z-index: 60; margin: 0; padding: 6px; list-style: none; background: #fff; border-radius: 14px; box-shadow: 0 10px 30px #062b5535; min-width: 170px; }
    .ls-menu button { width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 12px; border: 0; background: transparent; padding: 9px 12px; border-radius: 10px; cursor: pointer; font-weight: 500; font-size: 15px; font-family: inherit; color: #062b55; text-align: left; } .ls-menu button:hover { background: #eef4ff; } .ls-menu button.on { background: #062b55; color: #fff; } .ls-menu small { opacity: .7; font-size: 11px; }`],
})
export class LangSwitchComponent {
  i18n = inject(I18nService); private el = inject(ElementRef); langs = LANGS; open = signal(false);
  current = () => LANGS.find((l) => l.code === this.i18n.lang()) || LANGS[0];
  pick(c: any) { this.i18n.set(c); this.open.set(false); }
  @HostListener('document:click', ['$event']) away(e: Event) { if (!this.el.nativeElement.contains(e.target)) this.open.set(false); }
}
