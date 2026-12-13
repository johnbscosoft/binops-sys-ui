import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { Observable, map } from 'rxjs';

import { AccessControlService } from '../services/access-control.service';

@Injectable({ providedIn: 'root' })
export class PermissionGuard {
  constructor(
    private readonly access: AccessControlService,
    private readonly router: Router
  ) {}

  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): Observable<boolean | UrlTree> {
    const required = route.data['permissions'] as string[] | undefined;
    const requireAll = route.data['requireAll'] === true;
    return this.access.ensureLoaded().pipe(
      map(() => {
        if (!required?.length) return true;
        const allowed = requireAll
          ? this.access.canAll(required)
          : this.access.canAny(required);
        return allowed
          ? true
          : this.router.createUrlTree(['/access-denied'], {
              queryParams: { returnUrl: state.url }
            });
      })
    );
  }
}
