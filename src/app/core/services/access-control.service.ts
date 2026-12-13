import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, catchError, map, of, shareReplay, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { TokenStorageService } from './token-storage.service';

export interface AccessScope {
  assignment_id: string;
  role_id: string;
  role_name: string;
  type: 'COMPANY' | 'AREA' | 'ROUTE';
  id: string | null;
}

export interface AccessProfile {
  id: string;
  company_id: string;
  email: string;
  first_name?: string | null;
  last_name?: string | null;
  is_superuser: boolean;
  roles: Array<string | { name: string }>;
  permissions: string[];
  scopes: AccessScope[];
}

interface ApiResponse<T> {
  data: T[];
}

@Injectable({ providedIn: 'root' })
export class AccessControlService {
  private readonly profileSubject = new BehaviorSubject<AccessProfile | null>(null);
  private loadingRequest?: Observable<AccessProfile | null>;
  private loadingToken: string | null = null;
  private profileToken: string | null = null;

  readonly profile$ = this.profileSubject.asObservable();

  constructor(
    private readonly http: HttpClient,
    private readonly tokenStorage: TokenStorageService
  ) {
    const stored = this.tokenStorage.getUser();
    if (stored?.permissions) {
      this.profileSubject.next(stored as AccessProfile);
      this.profileToken = this.tokenStorage.getAccessToken();
    }
  }

  get profile(): AccessProfile | null {
    return this.profileSubject.value;
  }

  can(permission: string): boolean {
    return Boolean(this.profile?.is_superuser || this.profile?.permissions?.includes(permission));
  }

  canAny(permissions: string[]): boolean {
    return permissions.some((permission) => this.can(permission));
  }

  canAll(permissions: string[]): boolean {
    return permissions.every((permission) => this.can(permission));
  }

  refresh(): Observable<AccessProfile | null> {
    const accessToken = this.tokenStorage.getAccessToken();
    if (!accessToken) {
      this.clear();
      return of(null);
    }
    this.loadingToken = accessToken;
    this.loadingRequest = this.http
      .get<ApiResponse<AccessProfile>>(`${environment.apiUrl}/users/me`)
      .pipe(
        map((response) => response.data[0] ?? null),
        tap((profile) => {
          this.profileSubject.next(profile);
          this.profileToken = accessToken;
          if (profile) this.tokenStorage.saveUser(profile);
        }),
        catchError(() => {
          this.profileSubject.next(null);
          return of(null);
        }),
        shareReplay(1)
      );
    return this.loadingRequest;
  }

  ensureLoaded(): Observable<AccessProfile | null> {
    const accessToken = this.tokenStorage.getAccessToken();
    if (!accessToken) {
      this.clear();
      return of(null);
    }
    if (this.profileSubject.value && this.profileToken === accessToken) {
      return of(this.profileSubject.value);
    }
    return this.loadingRequest && this.loadingToken === accessToken
      ? this.loadingRequest
      : this.refresh();
  }

  clear(): void {
    this.loadingRequest = undefined;
    this.loadingToken = null;
    this.profileToken = null;
    this.profileSubject.next(null);
  }
}
