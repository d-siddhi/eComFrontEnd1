import { Component } from '@angular/core';
import { CartService } from './core/cart.service';
import { FeedbackService } from './core/feedback.service';

@Component({ selector: 'app-root', templateUrl: './app.component.html' })
export class AppComponent {
  constructor(public feedback: FeedbackService, cart: CartService) { cart.watchSession(); }
}
