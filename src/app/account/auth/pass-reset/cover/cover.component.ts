import { Component } from '@angular/core';

import { BasicComponent } from '../basic/basic.component';

@Component({
  selector: 'app-cover',
  templateUrl: '../basic/basic.component.html',
  standalone: false
})
export class CoverComponent extends BasicComponent {
  override readonly signInLink = '/auth/signin/cover';
}
