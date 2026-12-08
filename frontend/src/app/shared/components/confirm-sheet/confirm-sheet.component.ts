import { Component, input, output } from '@angular/core';

// A friendly in-page pop-up (instead of the browser's plain confirm box).
@Component({
  selector: 'ac-confirm-sheet',
  template: `
<div class="back" (click)="cancel.emit()"></div>
<div class="sheet" role="dialog" aria-modal="true">
  <div class="emoji">{{ emoji() }}</div>
  <h3>{{ title() }}</h3>
  <p>{{ message() }}</p>
  @if (detail()) { <div class="detail">{{ detail() }}</div> }
  <div class="btns"><button type="button" class="no" (click)="cancel.emit()">Cancel</button><button type="button" class="yes" (click)="ok.emit()">{{ okText() }}</button></div>
</div>`,
  styles: [`:host{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px}
  .back{position:absolute;inset:0;background:#06142fb3;animation:f .15s}
  .sheet{position:relative;width:100%;max-width:340px;background:#fff;border-radius:24px;padding:24px 20px 18px;text-align:center;box-shadow:0 20px 60px #0006;animation:p .22s cubic-bezier(.2,1.2,.4,1)}
  .emoji{width:64px;height:64px;margin:-48px auto 8px;border-radius:50%;background:linear-gradient(135deg,#ffc400,#ff9f1a);display:flex;align-items:center;justify-content:center;font-size:32px;box-shadow:0 6px 16px #ff9f1a66;border:4px solid #fff}
  h3{margin:6px 0 4px;color:var(--navy)} p{margin:0;color:#4b5b75} .detail{margin:12px 0 0;background:#f1f6ff;border-radius:12px;padding:8px;font-weight:700;color:var(--navy)}
  .btns{display:flex;gap:10px;margin-top:18px} button{flex:1;border:0;border-radius:14px;padding:12px;font-weight:700;font-size:15px;cursor:pointer}
  .no{background:#eef2f8;color:#334}.yes{background:var(--navy);color:#fff}
  @keyframes f{from{opacity:0}} @keyframes p{from{transform:scale(.85) translateY(12px);opacity:0}}`],
})
export class ConfirmSheetComponent {
  title = input('Are you sure?'); message = input(''); detail = input(''); okText = input('Continue'); emoji = input('🎡');
  ok = output<void>(); cancel = output<void>();
}
