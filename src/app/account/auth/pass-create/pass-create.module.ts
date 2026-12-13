import { NgModule } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';

import { AuthCardComponent } from '../shared/auth-card.component';
import { BasicComponent } from './basic/basic.component';
import { CoverComponent } from './cover/cover.component';
import { PassCreateRoutingModule } from './pass-create-routing.module';

@NgModule({
  declarations: [BasicComponent, CoverComponent],
  imports: [ReactiveFormsModule, AuthCardComponent, PassCreateRoutingModule]
})
export class PassCreateModule {}
