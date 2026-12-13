import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, forkJoin, of } from 'rxjs';
import Swal from 'sweetalert2';

import { environment } from '../../../environments/environment';
import { AccessControlService } from '../../core/services/access-control.service';
import { ApiUser, UserService } from '../users/user.service';
import {
  AccessAssignment,
  AssignmentScope,
  PermissionRecord,
  RbacService,
  RolePayload,
  RoleRecord
} from './rbac.service';

interface SetupRecord {
  id: string;
  name: string;
  area_id?: string;
  area_code?: string;
  route_code?: string;
}

@Component({
  selector: 'app-roles-permissions',
  templateUrl: './roles-permissions.component.html',
  styleUrls: ['./roles-permissions.component.scss'],
  standalone: false
})
export class RolesPermissionsComponent implements OnInit {
  breadCrumbItems = [
    { label: 'Administration' },
    { label: 'Roles & Permissions', active: true }
  ];
  activeTab: 'roles' | 'assignments' = 'roles';
  permissions: PermissionRecord[] = [];
  roles: RoleRecord[] = [];
  users: ApiUser[] = [];
  areas: SetupRecord[] = [];
  routes: SetupRecord[] = [];
  selectedRoleId = '';
  selectedUserId = '';
  assignments: AccessAssignment[] = [];
  supportedAssignmentScopes: AssignmentScope[] = ['COMPANY', 'AREA', 'ROUTE'];
  effectivePermissions: string[] = [];
  isLoading = true;
  isSaving = false;
  roleForm: RolePayload = this.emptyRole();
  assignmentForm = {
    role_id: '',
    scope_type: 'COMPANY' as AssignmentScope,
    scope_id: ''
  };

  constructor(
    private readonly rbac: RbacService,
    private readonly usersService: UserService,
    private readonly http: HttpClient,
    public readonly access: AccessControlService
  ) {}

  ngOnInit(): void {
    this.load();
  }

  get groupedPermissions(): Array<{ module: string; items: PermissionRecord[] }> {
    const groups = new Map<string, PermissionRecord[]>();
    for (const permission of this.permissions) {
      groups.set(permission.module, [...(groups.get(permission.module) ?? []), permission]);
    }
    return Array.from(groups, ([module, items]) => ({ module, items }));
  }

  get scopedRoutes(): SetupRecord[] {
    if (this.assignmentForm.scope_type !== 'ROUTE') return this.routes;
    return this.routes;
  }

  get selectedUser(): ApiUser | undefined {
    return this.users.find((user) => user.id === this.selectedUserId);
  }

  load(): void {
    this.isLoading = true;
    forkJoin({
      permissions: this.rbac.permissions(),
      roles: this.rbac.roles(),
      users: this.access.can('user.view')
        ? this.usersService.getAllUsers()
        : of({ data: [] as ApiUser[] }),
      areas: this.http.get<any>(`${environment.apiUrl}/collection/areas`).pipe(
        catchError(() => of({ data: [] }))
      ),
      routes: this.http.get<any>(`${environment.apiUrl}/collection/routes`).pipe(
        catchError(() => of({ data: [] }))
      )
    }).subscribe({
      next: (result) => {
        this.permissions = result.permissions.data;
        this.supportedAssignmentScopes = result.permissions.supported_assignment_scopes ?? ['COMPANY', 'AREA', 'ROUTE'];
        if (!this.supportedAssignmentScopes.includes(this.assignmentForm.scope_type)) {
          this.assignmentForm.scope_type = 'COMPANY';
          this.assignmentForm.scope_id = '';
        }
        this.roles = result.roles.data;
        this.users = result.users.data;
        this.areas = result.areas.data;
        this.routes = result.routes.data;
        this.isLoading = false;
        if (!this.selectedRoleId && this.roles.length) this.editRole(this.roles[0]);
      },
      error: (error) => {
        this.isLoading = false;
        void Swal.fire('Unable to load access control', error?.error?.detail ?? error.message, 'error');
      }
    });
  }

  newRole(): void {
    this.selectedRoleId = '';
    this.roleForm = this.emptyRole();
  }

  editRole(role: RoleRecord): void {
    this.selectedRoleId = role.id;
    this.roleForm = {
      name: role.name,
      description: role.description,
      status: role.status,
      permission_ids: [...role.permission_ids]
    };
  }

  isSelected(permissionId: string): boolean {
    return this.roleForm.permission_ids.includes(permissionId);
  }

  togglePermission(permissionId: string, selected: boolean): void {
    this.roleForm.permission_ids = selected
      ? Array.from(new Set([...this.roleForm.permission_ids, permissionId]))
      : this.roleForm.permission_ids.filter((id) => id !== permissionId);
  }

  selectModule(items: PermissionRecord[], selected: boolean): void {
    const ids = new Set(items.map((item) => item.id));
    this.roleForm.permission_ids = selected
      ? Array.from(new Set([...this.roleForm.permission_ids, ...ids]))
      : this.roleForm.permission_ids.filter((id) => !ids.has(id));
  }

  saveRole(): void {
    if (!this.roleForm.name.trim()) return;
    const request = this.selectedRoleId
      ? this.rbac.updateRole(this.selectedRoleId, this.roleForm)
      : this.rbac.createRole(this.roleForm);
    this.isSaving = true;
    request.subscribe({
      next: (response) => {
        this.isSaving = false;
        const saved = response.data[0];
        this.load();
        if (saved) this.selectedRoleId = saved.id;
        void Swal.fire('Role saved', 'Permissions were updated successfully.', 'success');
      },
      error: (error) => {
        this.isSaving = false;
        void Swal.fire('Save failed', error?.error?.detail ?? error.message, 'error');
      }
    });
  }

  loadAssignments(): void {
    this.assignments = [];
    this.effectivePermissions = [];
    if (!this.selectedUserId) return;
    const userId = this.selectedUserId;
    this.rbac.userAssignments(userId).subscribe({
      next: ({ data }) => {
        if (userId !== this.selectedUserId) return;
        this.assignments = data[0]?.scopes ?? [];
        this.effectivePermissions = data[0]?.permissions ?? [];
      },
      error: (error) => void Swal.fire('Unable to load assignments', error?.error?.detail ?? error.message, 'error')
    });
  }

  assignRole(): void {
    if (!this.selectedUserId || !this.assignmentForm.role_id) return;
    const scopeId = this.assignmentForm.scope_type === 'COMPANY'
      ? null
      : this.assignmentForm.scope_id || null;
    if (this.assignmentForm.scope_type !== 'COMPANY' && !scopeId) return;
    this.rbac.assignRole(this.selectedUserId, {
      role_id: this.assignmentForm.role_id,
      scope_type: this.assignmentForm.scope_type,
      scope_id: scopeId
    }).subscribe({
      next: (response) => {
        this.loadAssignments();
        void Swal.fire('Role assigned', 'The user’s effective access was updated.', 'success');
      },
      error: (error) => void Swal.fire('Assignment failed', error?.error?.detail ?? error.message, 'error')
    });
  }

  async removeAssignment(assignment: AccessAssignment): Promise<void> {
    if (!this.selectedUserId) return;
    const result = await Swal.fire({
      title: 'Remove role assignment?',
      text: `${assignment.role_name} (${assignment.type}) will be removed.`,
      icon: 'warning',
      showCancelButton: true
    });
    if (!result.isConfirmed) return;
    this.rbac.removeAssignment(this.selectedUserId, assignment.assignment_id).subscribe({
      next: () => this.loadAssignments(),
      error: (error) => void Swal.fire('Removal failed', error?.error?.detail ?? error.message, 'error')
    });
  }

  scopeName(assignment: AccessAssignment): string {
    if (assignment.type === 'COMPANY') return 'Entire company';
    const records = assignment.type === 'AREA' ? this.areas : this.routes;
    return records.find((item) => item.id === assignment.id)?.name ?? assignment.id ?? '—';
  }

  private emptyRole(): RolePayload {
    return { name: '', description: null, status: 'Active', permission_ids: [] };
  }
}
