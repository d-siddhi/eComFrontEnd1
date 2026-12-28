import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { AuthService } from './auth.service';

// Guards only steer navigation. The API checks permissions again on every request.

@Injectable({ providedIn: 'root' })
export class AuthGuard implements CanActivate {
  constructor(private auth: AuthService, private router: Router) {}
  canActivate(_: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean | UrlTree {
    return this.auth.isSignedIn || this.router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });
  }
}

/** Opens a page to people who hold one of data.can. Everyone else goes to data.otherwise. */
@Injectable({ providedIn: 'root' })
export class PermissionGuard implements CanActivate {
  constructor(private auth: AuthService, private router: Router) {}
  canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean | UrlTree {
    if (!this.auth.isSignedIn) return this.router.createUrlTree(['/auth/login'], { queryParams: { returnUrl: state.url } });
    return this.auth.can(...route.data['can']) || this.router.parseUrl(route.data['otherwise'] ?? '/');
  }
}

/** Sends staff whose API lists contain everyone's records to the matching admin page. */
@Injectable({ providedIn: 'root' })
export class OwnRecordsGuard implements CanActivate {
  constructor(private auth: AuthService, private router: Router) {}
  canActivate(route: ActivatedRouteSnapshot): boolean | UrlTree {
    return !this.auth.can(route.data['readsAll']) || this.router.parseUrl(route.data['adminUrl']);
  }
}

@Injectable({ providedIn: 'root' })
export class VisitorGuard implements CanActivate {
  constructor(private auth: AuthService, private router: Router) {}
  canActivate(): boolean | UrlTree { return !this.auth.isSignedIn || this.router.createUrlTree(['/']); }
}
