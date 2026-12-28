import { Component } from '@angular/core';

@Component({
  selector: 'app-not-found',
  template: `<div class="wrap page"><app-empty icon="search" title="We could not find that page" text="It may have moved, or the address may be mistyped.">
    <a class="btn primary" routerLink="/products">Browse products</a></app-empty></div>`,
})
export class NotFoundComponent {}
