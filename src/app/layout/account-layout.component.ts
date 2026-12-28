import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { AuthService } from '../core/auth.service';

/** Shoppers and delivery partners can open a shop; administrators and existing sellers cannot. */
export const canApply = (auth: AuthService): boolean => auth.isSignedIn && !auth.can('admin.access', 'products.own');

@Component({
  selector: 'app-account-layout',
  template: `
    <div class="wrap page account">
      <nav class="side-nav" aria-label="Account">
        <a *ngFor="let l of links" [routerLink]="l.url" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: !!l.exact }"><app-icon [name]="l.icon" [size]="18"></app-icon>{{ l.label }}</a>
      </nav>
      <div class="account-main"><router-outlet></router-outlet></div>
    </div>`,
})
export class AccountLayoutComponent implements OnInit, OnDestroy {
  links: { url: string; label: string; icon: string; exact?: boolean }[] = [];
  private watch?: Subscription;
  constructor(private auth: AuthService) {}
  ngOnInit(): void { this.watch = this.auth.user$.subscribe(() => this.build()); }
  ngOnDestroy(): void { this.watch?.unsubscribe(); }
  private build(): void {
    const buyer = this.auth.can('orders.place');
    this.links = [
      { url: '/profile', label: 'Overview', icon: 'home', exact: true }, ...(buyer ? [{ url: '/orders', label: 'Orders', icon: 'box' }, { url: '/returns', label: 'Returns', icon: 'undo' }] : []),
      { url: '/wishlist', label: 'Wishlist', icon: 'heart' }, ...(buyer ? [{ url: '/payments', label: 'Payments', icon: 'card' }] : []),
      { url: '/support', label: 'Support', icon: 'chat' }, { url: '/profile/addresses', label: 'Addresses', icon: 'pin' },
      { url: '/profile/notifications', label: 'Notifications', icon: 'bell' }, { url: '/profile/settings', label: 'Details and password', icon: 'lock' },
      ...(canApply(this.auth) ? [{ url: '/sell', label: 'Sell with us', icon: 'store' }] : []),
    ];
  }
}
