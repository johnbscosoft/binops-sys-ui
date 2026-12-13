import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

// Components
import { BasicComponent } from "./basic/basic.component";

const routes: Routes = [
  {
    path: "basic",
    component: BasicComponent
  },
  {
    path: "cover",
    redirectTo: 'basic',
    pathMatch: 'full'
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class TwoStepRoutingModule { }
