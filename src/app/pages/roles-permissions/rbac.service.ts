import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

export interface PermissionRecord {
  id: string;
  code: string;
  module: string;
  name: string;
  description: string | null;
}

export interface RoleRecord {
  id: string;
  company_id: string;
  name: string;
  description: string | null;
  is_system: boolean;
  status: 'Active' | 'Inactive';
  permission_ids: string[];
  permissions: PermissionRecord[];
  permission_count: number;
  user_count: number;
}

export interface RolePayload {
  name: string;
  description: string | null;
  status: 'Active' | 'Inactive';
  permission_ids: string[];
}

export type AssignmentScope = 'COMPANY' | 'AREA' | 'ROUTE';

export interface AccessAssignment {
  assignment_id: string;
  role_id: string;
  role_name: string;
  type: AssignmentScope;
  id: string | null;
}

export interface EffectiveAccess {
  roles: string[];
  permissions: string[];
  scopes: AccessAssignment[];
}

interface ApiResponse<T> {
  data: T[];
  supported_assignment_scopes?: AssignmentScope[];
}

@Injectable({ providedIn: 'root' })
export class RbacService {
  private readonly endpoint = `${environment.apiUrl}/rbac`;

  constructor(private readonly http: HttpClient) {}

  permissions(): Observable<ApiResponse<PermissionRecord>> {
    return this.http.get<ApiResponse<PermissionRecord>>(`${this.endpoint}/permissions`);
  }

  roles(): Observable<ApiResponse<RoleRecord>> {
    return this.http.get<ApiResponse<RoleRecord>>(`${this.endpoint}/roles`);
  }

  createRole(payload: RolePayload): Observable<ApiResponse<RoleRecord>> {
    return this.http.post<ApiResponse<RoleRecord>>(`${this.endpoint}/roles`, payload);
  }

  updateRole(roleId: string, payload: RolePayload): Observable<ApiResponse<RoleRecord>> {
    return this.http.put<ApiResponse<RoleRecord>>(`${this.endpoint}/roles/${roleId}`, payload);
  }

  userAssignments(userId: string): Observable<ApiResponse<EffectiveAccess>> {
    return this.http.get<ApiResponse<EffectiveAccess>>(`${this.endpoint}/users/${userId}/assignments`);
  }

  assignRole(
    userId: string,
    payload: { role_id: string; scope_type: string; scope_id: string | null }
  ): Observable<ApiResponse<EffectiveAccess>> {
    return this.http.post<ApiResponse<EffectiveAccess>>(
      `${this.endpoint}/users/${userId}/assignments`,
      payload
    );
  }

  removeAssignment(userId: string, assignmentId: string): Observable<ApiResponse<EffectiveAccess>> {
    return this.http.delete<ApiResponse<EffectiveAccess>>(
      `${this.endpoint}/users/${userId}/assignments/${assignmentId}`
    );
  }
}
