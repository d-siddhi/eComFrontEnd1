import { Component } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth.service';
import { ROLES } from '../../core/constants';
import { FeedbackService } from '../../core/feedback.service';
import { Area, GROUPS } from './pages';

/** The frame of every work area: admin, seller and deliveries. The menu lists only what this person may open. */
@Component({
  selector: 'app-area-layout',
  template: `
    <div class="admin"><aside class="admin-side" [class.open]="menu"><a class="wordmark" [routerLink]="area.url" [attr.aria-label]="storeName + ' ' + area.name"><app-logo></app-logo> <small>{{ area.name }}</small></a>
        <nav [attr.aria-label]="area.name"><ng-container *ngFor="let g of groups"><h2 *ngIf="g.name">{{ g.name }}</h2><a *ngFor="let p of g.pages" [routerLink]="area.url + (p.path && '/' + p.path)" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: !p.path }"><app-icon [name]="p.icon" [size]="18"></app-icon>{{ p.label }}</a></ng-container></nav></aside>
      <div class="admin-main"><header><button type="button" class="icon-btn only-small" (click)="menu = !menu" [attr.aria-expanded]="menu" aria-label="Menu"><app-icon [name]="menu ? 'close' : 'menu'"></app-icon></button>
          <span class="muted grow">{{ auth.user?.firstName }} {{ auth.user?.lastName }}</span><span class="muted wide-only">{{ roles }}</span><a class="btn small" routerLink="/">View store</a><button type="button" class="link" (click)="signOut()">Sign out</button></header>
        <main><router-outlet></router-outlet></main></div></div>`,
})
export class AreaLayoutComponent {
  readonly area: Area = this.route.snapshot.data['area'];
  readonly roles = (this.auth.user?.roles ?? []).map((r) => ROLES[r]).join(', ');
  readonly storeName = environment.storeName;
  menu = false;
  readonly groups = GROUPS.map((name) => ({ name, pages: this.area.pages.filter((p) => p.group === name && this.auth.can(...p.can)) })).filter((g) => g.pages.length);
  constructor(public auth: AuthService, private route: ActivatedRoute, private router: Router, private feedback: FeedbackService) {
    router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => (this.menu = false));
  }
  signOut(): void { this.auth.logout().subscribe({ next: () => this.router.navigateByUrl('/'), error: (e) => this.feedback.error(e) }); }
}
