import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';

import { AuthCardComponent } from '../shared/auth-card.component';
import { BasicComponent } from './basic/basic.component';
import { CoverComponent } from './cover/cover.component';
import { PassResetRoutingModule } from './pass-reset-routing.module';

@NgModule({
  declarations: [BasicComponent, CoverComponent],
  imports: [ReactiveFormsModule, AuthCardComponent, PassResetRoutingModule]
})
export class PassResetModule {}
