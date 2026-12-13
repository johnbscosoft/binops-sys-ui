import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
  must_change_password?: boolean;
}

export interface TwoFactorChallenge {
  requires_two_factor: true;
  challenge_id: string;
  masked_email: string;
  masked_phone: string | null;
  delivery_channels: Array<'email' | 'sms'>;
  expires_in_seconds: number;
  resend_available_in_seconds: number;
}

export interface PendingTwoFactorChallenge extends TwoFactorChallenge {
  username: string;
  return_url: string;
}

export type LoginResult = TokenPair | TwoFactorChallenge;

export interface ApiResponse<T> {
  status: boolean;
  status_code: number;
  message: string;
  data: T[];
}

@Injectable({ providedIn: 'root' })
export class AuthApiService {
  private readonly authUrl = `${environment.apiUrl}/auth`;

  constructor(private readonly http: HttpClient) {}

  login(username: string, password: string): Observable<ApiResponse<LoginResult>> {
    return this.http.post<ApiResponse<LoginResult>>(`${this.authUrl}/login`, {
      username, password, login_type: 'web'
    });
  }

  verifyTwoFactor(challengeId: string, otp: string): Observable<ApiResponse<TokenPair>> {
    return this.http.post<ApiResponse<TokenPair>>(`${this.authUrl}/2fa/verify`, {
      challenge_id: challengeId,
      otp
    });
  }

  resendTwoFactor(challengeId: string): Observable<ApiResponse<TwoFactorChallenge>> {
    return this.http.post<ApiResponse<TwoFactorChallenge>>(`${this.authUrl}/2fa/resend`, {
      challenge_id: challengeId
    });
  }

  changePassword(accessToken: string, currentPassword: string, newPassword: string): Observable<ApiResponse<never>> {
    return this.http.post<ApiResponse<never>>(
      `${this.authUrl}/change-password`,
      { current_password: currentPassword, new_password: newPassword },
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
  }

  forgotPassword(email: string): Observable<ApiResponse<{ token?: string }>> {
    return this.http.post<ApiResponse<{ token?: string }>>(
      `${this.authUrl}/forgot-password`,
      { email }
    );
  }
}
