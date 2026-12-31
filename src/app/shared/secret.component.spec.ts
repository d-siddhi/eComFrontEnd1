import { Component } from '@angular/core';
import { FormControl } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { SharedModule } from './shared.module';

@Component({ template: `<app-secret><input type="password" [formControl]="password" /></app-secret>` })
class HostComponent { password = new FormControl(''); }

describe('password field', () => {
  it('shows and hides the password without changing it', () => {
    TestBed.configureTestingModule({ imports: [SharedModule], declarations: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.password.setValue('Secret123');
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    for (const [type, label] of [['text', 'Hide password'], ['password', 'Show password']]) {
      button.click();
      fixture.detectChanges();
      expect(input.type).toBe(type);
      expect(button.getAttribute('aria-label')).toBe(label);
      expect(input.value).toBe('Secret123');
    }
  });
});
