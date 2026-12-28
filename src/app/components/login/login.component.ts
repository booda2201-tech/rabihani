import { Component, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from '../../Services/auth.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent implements OnInit {
  showPassword = false;
  isLoading = false;
  loginError = '';

  constructor(
    private router: Router,
    private auth: AuthService
  ) {}

  ngOnInit() {
    if (this.auth.isLoggedIn()) {
      this.router.navigate(['/']);
    }
  }

  onLogin(formData: { emailOrPhone?: string; password?: string }) {
    const emailOrPhone = (formData.emailOrPhone || '').trim();
    const password = formData.password || '';
    if (!emailOrPhone || !password) {
      this.loginError = 'اكتب البريد أو رقم الموبايل وكلمة المرور';
      return;
    }

    this.isLoading = true;
    this.loginError = '';

    this.auth.login(emailOrPhone, password).subscribe({
      next: () => {
        this.isLoading = false;
        this.router.navigate(['/']);
      },
      error: (err) => {
        this.isLoading = false;
        this.loginError = this.readLoginError(err);
      }
    });
  }

  private readLoginError(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 0) {
        return 'تعذر الاتصال بالسيرفر. تأكد من الإنترنت وحاول مرة أخرى.';
      }
      const payload = err.error;
      if (typeof payload === 'string' && payload.trim()) {
        return payload.trim();
      }
      if (payload?.message) {
        return String(payload.message);
      }
      if (err.status === 401 || err.status === 403) {
        return 'البريد أو رقم الموبايل أو كلمة المرور غير صحيحة';
      }
    }
    if (err instanceof Error && err.message) {
      return err.message;
    }
    return 'بيانات الدخول غير صحيحة، حاول مرة أخرى.';
  }
}
