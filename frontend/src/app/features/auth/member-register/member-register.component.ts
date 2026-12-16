import { Component, OnInit, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';
import { shrinkImage } from '../../../core/utils/image';
import { strong } from '../../../core/validators/password.validator';
import { errText } from '../../../core/utils/error.util';

const same = (c: AbstractControl): ValidationErrors | null => (c.get('password')?.value === c.get('confirmPassword')?.value ? null : { mismatch: true });

@Component({ selector: 'ac-member-register', imports: [ReactiveFormsModule, RouterLink], templateUrl: './member-register.component.html', styleUrl: './member-register.component.scss' })
export class MemberRegisterComponent implements OnInit {
  private fb = inject(FormBuilder);
  private api = inject(ApiService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  err = signal(''); busy = signal(false); photoBusy = signal(false); photoPreview = signal(''); photoKey = '';
  form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2)]], phone: ['', [Validators.required, Validators.pattern(/^[6-9]\d{9}$/)]],
    email: ['', [Validators.required, Validators.email]], city: [''], referralCode: ['', Validators.pattern(/^[A-Za-z0-9-]{0,20}$/)],
    password: ['', [Validators.required, strong]], confirmPassword: ['', Validators.required], acceptTerms: [false, Validators.requiredTrue], acceptPrivacy: [false, Validators.requiredTrue],
  }, { validators: same });

  ngOnInit() {
    const ref = this.route.snapshot.queryParamMap.get('ref'); if (ref) this.form.patchValue({ referralCode: ref.trim().toUpperCase().slice(0, 20) }); // invite link
  }
  bad(n: string) { const c = this.form.get(n); return !!c && c.invalid && (c.touched || c.dirty); }
  async onPhoto(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0]; if (!f) return;
    this.photoBusy.set(true); this.err.set('');
    try { const blob = await shrinkImage(f); this.photoPreview.set(URL.createObjectURL(blob)); this.photoKey = (await this.api.selfie(blob)).key; }
    catch (e) { this.photoKey = ''; this.photoPreview.set(''); this.err.set(errText(e)); } finally { this.photoBusy.set(false); }
  }
  async submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid) { this.err.set('Please fix the highlighted fields.'); return; }
    const v: any = { ...this.form.getRawValue() }; if (this.photoKey) v.photoKey = this.photoKey; if (!v.city) delete v.city;
    v.referralCode = String(v.referralCode || '').trim().toUpperCase(); if (!v.referralCode) delete v.referralCode;
    this.busy.set(true); this.err.set('');
    try { await this.api.post('/auth/member/register', v); this.router.navigate(['/login'], { queryParams: { registered: 1 } }); }
    catch (e) { this.err.set(errText(e)); } finally { this.busy.set(false); }
  }
}
