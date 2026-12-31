import { Component, OnInit } from '@angular/core';
import { UntypedFormGroup } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService, applyErrors, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { toOptions } from '../../core/constants';
import { FeedbackService } from '../../core/feedback.service';
import { Variant } from '../../core/models';
import { FormPanel } from '../../shared/dialogs';
import { buildForm, Field, readForm } from '../../shared/fields';
import { ResourcesService } from './resources.service';

@Component({
  template: `
    <ng-container *ngIf="form; else wait"><div class="section-head"><div><h1>{{ product ? product.name : 'Add product' }}</h1><p class="muted" *ngIf="product">{{ product.sku }}. {{ product.availableQuantity }} available.<ng-container *ngIf="product.soldBy && base === '/admin'"> Sold by {{ product.soldBy }}.</ng-container> <a class="btn small" [routerLink]="['/products', product.slug]" *ngIf="product.status === 'active'">View in store</a></p></div><app-status *ngIf="product" [value]="product.status"></app-status></div>
      <form class="editor" (ngSubmit)="save()" novalidate><app-fields [fields]="fields" [form]="form"></app-fields><p class="form-error" *ngIf="problem" role="alert">{{ problem }}</p>
        <div class="actions sticky"><button class="btn primary" [disabled]="busy">{{ busy ? 'Saving' : product ? 'Save changes' : 'Create product' }}</button><button type="button" class="btn" *ngIf="product && product.status !== 'inactive'" (click)="deactivate()">Withdraw from sale</button></div></form>
      <section *ngIf="product"><div class="section-head"><div><h2>Options</h2><p class="muted">Sizes, colours or capacities. Each has its own SKU and stock.</p></div><button type="button" class="btn" (click)="editVariant()"><app-icon name="plus" [size]="16"></app-icon> Add option</button></div>
        <div class="table-wrap" *ngIf="product.variants?.length"><table><thead><tr><th>SKU</th><th>Option</th><th>Status</th><th class="num">Available</th><th class="num">Price</th><th><span class="sr">Actions</span></th></tr></thead><tbody><tr *ngFor="let v of product.variants"><td>{{ v.sku }}</td><td>{{ v.attributes | options }}</td><td><app-status [value]="v.status"></app-status></td><td class="num">{{ v.availableQuantity }}</td><td class="num">{{ v.price | money }}</td><td class="row-actions"><button type="button" class="link" (click)="editVariant(v)">Edit</button></td></tr></tbody></table></div>
        <p class="muted">Add stock under <a [routerLink]="base + '/inventory'">Inventory</a>.</p></section></ng-container>
    <ng-template #wait><app-loader [error]="error" (retry)="load()"></app-loader></ng-template>
    <app-form-panel *ngIf="panel" [panel]="panel" (closed)="panel = undefined" (saved)="panel = undefined; load()"></app-form-panel>`,
})
export class ProductEditorComponent implements OnInit {
  product?: any;
  form?: UntypedFormGroup;
  panel?: FormPanel;
  busy = false;
  problem = '';
  error = '';
  private original?: any;
  /** The area this editor was opened in. Sellers use it too, without the choices that belong to the store. */
  readonly base: string = this.route.snapshot.data['base'] ?? '/admin';
  readonly fields: Field[] = [
    { key: 'name', label: 'Name', required: true }, { key: 'sku', label: 'SKU', required: true, half: true }, { key: 'status', label: 'Status', type: 'select', required: true, half: true, default: 'draft', options: toOptions(['draft', 'active', 'inactive']), hint: 'Only active products are shown in the store' },
    { key: 'category', label: 'Category', type: 'select', required: true, half: true, options: this.resources.categories() }, { key: 'brand', label: 'Brand', type: 'select', nullable: true, half: true, options: this.resources.brands() },
    { key: 'shortDescription', label: 'Short description' }, { key: 'description', label: 'Description', type: 'textarea' }, { key: 'images', label: 'Images', type: 'images', max: 20, hint: 'The first image is the main one' },
    { key: 'price', label: 'Price', type: 'number', required: true, min: 0, half: true, section: 'Price and tax' }, { key: 'compareAtPrice', label: 'Previous price', type: 'number', min: 0, nullable: true, half: true, hint: 'Shown crossed out' }, { key: 'costPrice', label: 'Cost price', type: 'number', min: 0, nullable: true, half: true, hint: 'Never shown to customers' }, { key: 'taxRate', label: 'Tax rate (%)', type: 'number', min: 0, max: 100, half: true }, { key: 'hsnCode', label: 'HSN code', half: true },
    { key: 'attributes', label: 'Details', type: 'attributes', hint: 'One per line, such as Storage: 128 GB', section: 'Details and search' }, { key: 'keywords', label: 'Search words', type: 'tags', hint: 'Separate with commas' }, { key: 'isFeatured', label: 'Feature on the home page', type: 'checkbox' },
    { key: 'weightGrams', label: 'Weight (grams)', type: 'number', min: 0, half: true, section: 'Delivery and returns' }, { key: 'warranty', label: 'Warranty', half: true }, { key: 'isReturnable', label: 'Can be returned', type: 'checkbox', default: true }, { key: 'returnWindowDays', label: 'Days to return', type: 'number', min: 0, max: 365, nullable: true, half: true, hint: 'Empty to use the store setting' },
  ].filter((f) => f.key !== 'isFeatured' || this.auth.can('products.manage')) as Field[];
  constructor(private api: ApiService, private route: ActivatedRoute, private router: Router, private feedback: FeedbackService, private resources: ResourcesService, private auth: AuthService) {}

  ngOnInit(): void { this.route.paramMap.subscribe(() => this.load()); }
  load(): void {
    const id = this.route.snapshot.paramMap.get('id');
    this.error = '';
    if (!id) { this.form = buildForm(this.fields, undefined); return; }
    this.api.get<any>(`/products/${id}`).subscribe({
      next: (p) => {
        this.product = p;
        this.original = { ...p, images: [...p.images].sort((a: any, b: any) => Number(!!b.isPrimary) - Number(!!a.isPrimary)).map((i: any) => i.url) };
        // Keep anything typed but not saved when only the options were reloaded.
        if (!this.form?.dirty) this.form = buildForm(this.fields, this.original);
      },
      error: (e) => (this.error = errorMessage(e)),
    });
  }
  save(): void {
    const form = this.form!;
    form.markAllAsTouched();
    Object.values(form.controls).forEach((c) => c.updateValueAndValidity());
    if (form.invalid) { this.problem = 'Please check the highlighted fields.'; return; }
    const body = readForm(this.fields, form, this.original);
    if (body['images']) body['images'] = body['images'].map((url: string, i: number) => ({ url, alt: form.value.name, isPrimary: i === 0 }));
    if (this.product && !Object.keys(body).length) { this.feedback.ok('There is nothing to save'); return; }
    this.busy = true;
    this.problem = '';
    (this.product ? this.api.patch<any>(`/products/${this.product._id}`, body) : this.api.post<any>('/products', body)).subscribe({
      next: (p) => {
        this.busy = false;
        form.markAsPristine();
        this.feedback.ok(this.product ? 'Product saved' : 'Product created. Now add options or stock.');
        if (this.product) this.load(); else this.router.navigate([this.base, 'products', p._id], { replaceUrl: true });
      },
      error: (e) => { this.busy = false; this.problem = applyErrors(form, e); },
    });
  }
  deactivate(): void {
    this.feedback.ask({ title: 'Withdraw this product?', text: 'Customers will no longer see it. Past orders are not affected, and you can make it active again.', confirm: 'Withdraw', danger: true })
      .subscribe(() => this.api.delete(`/products/${this.product._id}`).subscribe({ next: () => { this.form!.markAsPristine(); this.feedback.ok('Product withdrawn'); this.load(); }, error: (e) => this.feedback.error(e) }));
  }
  editVariant(v?: Variant): void {
    const path = `/products/${this.product._id}/variants`;
    this.panel = { title: v ? 'Edit option' : 'Add option', submit: 'Save', value: v, run: (b) => (v ? this.api.patch(`${path}/${v._id}`, b) : this.api.post(path, b)),
      fields: [{ key: 'sku', label: 'SKU', required: true }, { key: 'attributes', label: 'Option', type: 'attributes', required: true, hint: 'One per line, such as Size: M' }, { key: 'price', label: 'Price', type: 'number', min: 0, nullable: true, half: true, hint: `Empty to use ${this.product.price}` }, { key: 'compareAtPrice', label: 'Previous price', type: 'number', min: 0, nullable: true, half: true }, { key: 'imageUrl', label: 'Image', type: 'image' }, { key: 'barcode', label: 'Barcode', half: true }, { key: 'weightGrams', label: 'Weight (grams)', type: 'number', min: 0, nullable: true, half: true }, { key: 'status', label: 'Status', type: 'select', required: true, default: 'active', options: toOptions(['active', 'inactive']) }] };
  }
}
