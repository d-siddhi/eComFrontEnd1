import { Component, OnInit } from '@angular/core';
import { ApiService, errorMessage } from '../../core/api.service';

interface Role { role: string; label: string; description: string; people: number; permissions: string[]; }
interface Rule { key: string; group: string; label: string; }

/** Read-only view of config/rbac.js in the backend: what each role may do. */
@Component({
  template: `
    <h1>Roles and access</h1><p class="muted">What each role can do. Give roles to people under <a routerLink="/admin/users">Users</a>. Someone with several roles can do everything those roles allow.</p>
    <ng-container *ngIf="current as c; else wait">
      <div class="roles"><nav aria-label="Roles"><button type="button" *ngFor="let r of roles" [class.on]="r === c" [attr.aria-pressed]="r === c" (click)="current = r"><span>{{ r.label }}</span><b>{{ r.people }}</b><span class="sr">{{ r.people === 1 ? 'person' : 'people' }}</span></button></nav>
        <section><h2>{{ c.label }}</h2><p>{{ c.description }}.</p>
          <p><a class="btn small" routerLink="/admin/users" [queryParams]="{ role: c.role }">{{ c.people === 1 ? 'See 1 person' : 'See ' + c.people + ' people' }}</a></p>
          <p class="notice" *ngIf="!c.permissions.length">No extra permissions: browsing, the wishlist, the cart and support are open to every account.</p>
          <ng-container *ngFor="let g of groups"><ng-container *ngIf="allowed(g).length"><h3>{{ g }}</h3><ul><li *ngFor="let p of allowed(g)"><app-icon name="check" [size]="18"></app-icon> {{ p.label }}</li></ul></ng-container></ng-container></section></div></ng-container>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template>`,
})
export class RolesComponent implements OnInit {
  roles: Role[] = [];
  groups: string[] = [];
  current?: Role;
  error = '';
  private rules: Rule[] = [];
  constructor(private api: ApiService) {}
  ngOnInit(): void { this.load(); }
  load(): void {
    this.error = '';
    this.api.get<{ roles: Role[]; permissions: Rule[] }>('/admin/roles').subscribe({
      next: (d) => { this.roles = d.roles; this.rules = d.permissions; this.groups = [...new Set(d.permissions.map((p) => p.group))]; this.current = d.roles[0]; },
      error: (e) => (this.error = errorMessage(e)),
    });
  }
  allowed(group: string): Rule[] { return this.rules.filter((p) => p.group === group && this.current!.permissions.includes(p.key)); }
}
