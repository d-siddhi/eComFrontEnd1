import { Component, NgModule, OnInit } from '@angular/core';
import { RouterModule } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';
import { Category } from '../../core/models';
import { SharedModule } from '../../shared/shared.module';
import { ListingComponent } from './listing.component';
import { ProductComponent } from './product.component';

@Component({
  template: `
    <div class="wrap page"><div class="card"><h1>Categories</h1>
      <div class="category-grid" *ngIf="categories; else wait">
        <article *ngFor="let c of categories"><a class="category-tile" routerLink="/products" [queryParams]="{ category: c.slug }"><app-photo [url]="c.imageUrl" [seed]="c.name"></app-photo><strong>{{ c.name }}</strong></a>
          <ul *ngIf="c.children?.length"><li *ngFor="let s of c.children"><a class="chip" routerLink="/products" [queryParams]="{ category: s.slug }">{{ s.name }}</a></li></ul></article>
        <app-empty *ngIf="!categories.length" title="No categories yet"></app-empty></div>
      <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template></div></div>`,
})
export class CategoriesComponent implements OnInit {
  categories?: Category[];
  error = '';
  constructor(private api: ApiService) {}
  ngOnInit(): void { this.load(); }
  load(): void { this.error = ''; this.api.get<Category[]>('/categories').subscribe({ next: (c) => (this.categories = c), error: (e) => (this.error = errorMessage(e)) }); }
}

@NgModule({
  declarations: [ListingComponent, ProductComponent, CategoriesComponent],
  imports: [SharedModule, RouterModule.forChild([
    { path: 'products', component: ListingComponent, title: 'Products' },
    { path: 'products/:slug', component: ProductComponent },
    { path: 'search', component: ListingComponent, title: 'Search' },
    { path: 'categories', component: CategoriesComponent, title: 'Categories' },
  ])],
})
export class CatalogueModule {}
