import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { ApiService } from './api.service';

export interface AuthSession {
  token: string;
  userId: string | null;
  fullName: string | null;
  email: string | null;
  role: string | null;
  expiresAt: string | null;
}

interface AuthResponse {
  token?: string | null;
  Token?: string | null;
  userId?: string | null;
  fullName?: string | null;
  userName?: string | null;
  email?: string | null;
  phoneNumber?: string | null;
  role?: string | null;
  expiresAt?: string | null;
}

const SESSION_KEY = 'rabihani.auth';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  constructor(
    private http: HttpClient,
    private api: ApiService
  ) {
    localStorage.removeItem('isLoggedIn');
  }

  get token(): string | null {
    return this.session?.token ?? null;
  }

  get session(): AuthSession | null {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuthSession;
      if (!parsed?.token || this.isExpired(parsed.expiresAt)) {
        this.clearSession();
        return null;
      }
      return parsed;
    } catch {
      this.clearSession();
      return null;
    }
  }

  isLoggedIn(): boolean {
    return !!this.token;
  }

  login(emailOrPhone: string, password: string): Observable<AuthSession> {
    return this.http.post(`${this.api.baseUrl}/Auth/adminLogin`, {
      emailOrPhone,
      password
    }, { responseType: 'text' }).pipe(
      map((raw) => {
        const body = this.parseAuthResponse(raw);
        const token = body.token || body.Token || '';
        if (!token) {
          throw new Error('الخادم لم يُرجع توكن الدخول');
        }

        const session: AuthSession = {
          token,
          userId: body.userId ?? null,
          fullName: body.fullName || body.userName || null,
          email: body.email || body.phoneNumber || emailOrPhone,
          role: body.role ?? null,
          expiresAt: body.expiresAt ?? null
        };
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
        localStorage.removeItem('isLoggedIn');
        return session;
      })
    );
  }

  logout(): void {
    this.clearSession();
  }

  private parseAuthResponse(raw: string): AuthResponse {
    const text = (raw || '').trim();
    if (!text) {
      throw new Error('الخادم لم يُرجع توكن الدخول');
    }
    try {
      return JSON.parse(text) as AuthResponse;
    } catch {
      throw new Error(text.slice(0, 200));
    }
  }

  private isExpired(expiresAt: string | null): boolean {
    return !!expiresAt && Date.parse(expiresAt) <= Date.now();
  }

  private clearSession(): void {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem('isLoggedIn');
  }
}
