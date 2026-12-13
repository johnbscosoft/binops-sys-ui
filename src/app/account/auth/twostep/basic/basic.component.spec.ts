import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { AuthApiService, PendingTwoFactorChallenge } from '../../auth-api.service';
import { TwostepModule } from '../twostep.module';
import { BasicComponent } from './basic.component';

describe('Two-factor verification', () => {
  it('keeps six visible code fields below the label on a narrow layout', async () => {
    const challenge: PendingTwoFactorChallenge = {
      requires_two_factor: true,
      challenge_id: 'test-challenge',
      masked_email: '',
      masked_phone: 'XXXXXX502',
      delivery_channels: ['sms'],
      expires_in_seconds: 300,
      resend_available_in_seconds: 60,
      username: 'test-user',
      return_url: '/'
    };
    const getItem = spyOn(Storage.prototype, 'getItem').and.callThrough();
    getItem.withArgs('two_factor_challenge').and.returnValue(JSON.stringify(challenge));

    await TestBed.configureTestingModule({
      imports: [TwostepModule],
      providers: [provideRouter([]), { provide: AuthApiService, useValue: {} }]
    }).compileComponents();

    const fixture = TestBed.createComponent(BasicComponent);
    fixture.detectChanges();

    const page: HTMLElement = fixture.nativeElement;
    const fieldset = page.querySelector('fieldset')!;
    fieldset.style.width = '224px';
    const fieldsetBounds = fieldset.getBoundingClientRect();
    const labelBounds = fieldset.querySelector('legend')!.getBoundingClientRect();
    const codeInput = fieldset.querySelector('ng-otp-input')!;
    const boxes = Array.from(codeInput.querySelectorAll('input'), input => input.getBoundingClientRect());

    expect(getComputedStyle(codeInput).display).toBe('block');
    expect(boxes.length).toBe(6);
    for (const box of boxes) {
      expect(box.width).toBeGreaterThanOrEqual(24);
      expect(box.top).toBeGreaterThanOrEqual(labelBounds.bottom);
      expect(box.left).toBeGreaterThanOrEqual(fieldsetBounds.left);
      expect(box.right).toBeLessThanOrEqual(fieldsetBounds.right);
    }
  });
});
