import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { CustomersComponent } from './customers/customers.component';
import { CompanySettingsComponent } from './company-settings/company-settings.component';
import { SubscriptionsComponent } from './subscriptions/subscriptions.component';
import { UsersComponent } from './users/users.component';
import { ContractsComponent } from './contracts/contracts.component';
import { AuthenticationSettingsComponent } from './authentication-settings/authentication-settings.component';
import { ClientCategoriesComponent } from './client-categories/client-categories.component';
import { PropertiesComponent } from './properties/properties.component';
import { CustomerReportsComponent } from './customer-reports/customer-reports.component';
import { CollectionSetupComponent } from './collection-setup/collection-setup.component';
import { BlankPageComponent } from './blank-page/blank-page.component';
import { StaffComponent } from './staff/staff.component';
import { VehiclesComponent } from './vehicles/vehicles.component';
import { StaffDesignationsComponent } from './staff-designations/staff-designations.component';
import { SchedulesComponent } from './schedules/schedules.component';
import { DailyJobsComponent } from './daily-jobs/daily-jobs.component';
import { OperationsDashboardComponent } from './operations-dashboard/operations-dashboard.component';
import { OperationsReportsComponent } from './operations-reports/operations-reports.component';
import { InvoiceListComponent } from './invoices/invoice-list.component';
import { InvoiceCreateComponent } from './invoices/invoice-create.component';
import { InvoiceDetailsComponent } from './invoices/invoice-details.component';
import { InvoiceSettingsComponent } from './invoices/invoice-settings.component';
import { RolesPermissionsComponent } from './roles-permissions/roles-permissions.component';
import { AccessDeniedComponent } from './access-denied/access-denied.component';
import { PermissionGuard } from '../core/guards/permission.guard';

const routes: Routes = [
    {
        path: "",
        pathMatch: "full",
        redirectTo: "dashboard/operations"
    },
    {
      path: 'customers/list',
      component: CustomersComponent,
      canActivate: [PermissionGuard],
      data: { permissions: ['customer.view'] }
    },
    {
      path: 'customers/properties',
      component: PropertiesComponent,
      canActivate: [PermissionGuard],
      data: { permissions: ['property.view'] }
    },
    {
      path: 'customers/contracts',
      component: ContractsComponent
    },
    {
      path: 'customers/reports/:type',
      component: CustomerReportsComponent
    },
    {
      path: 'customers/reports',
      redirectTo: 'customers/reports/summary',
      pathMatch: 'full'
    },
    {
      path: 'subscriptions/plans',
      component: SubscriptionsComponent,
      canActivate: [PermissionGuard],
      data: { permissions: ['subscription.view'] }
    },
    {
      path: 'collections/setup',
      component: CollectionSetupComponent,
      canActivate: [PermissionGuard],
      data: { permissions: ['collection.view'] }
    },
    // Waste Collection placeholders retained in source but not exposed until implemented.
    // { path: 'collections/dashboard', component: BlankPageComponent },
    { path: 'dashboard/operations', component: OperationsDashboardComponent, canActivate: [PermissionGuard], data: { permissions: ['dashboard.operations'] } },
    { path: 'collections/dashboard', redirectTo: 'dashboard/operations', pathMatch: 'full' },
    { path: 'collections/daily-operations', component: DailyJobsComponent, canActivate: [PermissionGuard], data: { permissions: ['daily_job.view', 'pickup.view'] } },
    { path: 'collections/daily-jobs', redirectTo: 'collections/daily-operations', pathMatch: 'full' },
    { path: 'collections/todays-pickups', redirectTo: 'collections/daily-operations', pathMatch: 'full' },
    { path: 'collections/reports', component: OperationsReportsComponent, canActivate: [PermissionGuard], data: { permissions: ['report.operations'] } },
    { path: 'collections/schedules', component: SchedulesComponent, canActivate: [PermissionGuard], data: { permissions: ['schedule.view'] } },
    { path: 'collections/fleet-crew', component: VehiclesComponent },
    // { path: 'collections/missed-collections', component: BlankPageComponent },
    // { path: 'collections/reports', component: BlankPageComponent },
    { path: 'vehicles/list', component: VehiclesComponent, canActivate: [PermissionGuard], data: { permissions: ['vehicle.view'] } },
    { path: 'staff/management', component: StaffComponent, canActivate: [PermissionGuard], data: { permissions: ['staff.view'] } },
    { path: 'staff/drivers', component: StaffComponent, canActivate: [PermissionGuard], data: { permissions: ['staff.view'] } },
    { path: 'administration/designations', component: StaffDesignationsComponent },
    { path: 'finance/invoices', component: InvoiceListComponent, canActivate: [PermissionGuard], data: { permissions: ['invoice.view'] } },
    { path: 'finance/invoices/create', component: InvoiceCreateComponent, canActivate: [PermissionGuard], data: { permissions: ['invoice.create'] } },
    { path: 'finance/invoice-settings', component: InvoiceSettingsComponent, canActivate: [PermissionGuard], data: { permissions: ['invoice.edit', 'settings.manage'] } },
    { path: 'finance/invoices/:id', component: InvoiceDetailsComponent, canActivate: [PermissionGuard], data: { permissions: ['invoice.view'] } },
    {
      path: 'administration/company-settings',
      component: CompanySettingsComponent
    },
    {
      path: 'administration/authentication-settings',
      component: AuthenticationSettingsComponent,
      canActivate: [PermissionGuard],
      data: { permissions: ['settings.view'] }
    },
    {
      path: 'administration/client-categories',
      component: ClientCategoriesComponent
    },
    {
      path: 'administration/users',
      component: UsersComponent,
      canActivate: [PermissionGuard],
      data: { permissions: ['user.view'] }
    },
    {
      path: 'administration/roles-permissions',
      component: RolesPermissionsComponent,
      canActivate: [PermissionGuard],
      data: { permissions: ['role.view'] }
    },
    { path: 'notifications', component: BlankPageComponent, canActivate: [PermissionGuard], data: { permissions: ['notification.view'] } },
    { path: 'notifications/:type', redirectTo: 'notifications', pathMatch: 'full' },
    { path: 'access-denied', component: AccessDeniedComponent },
    {
      path: '', loadChildren: () => import('./dashboards/dashboards.module').then(m => m.DashboardsModule)
    },
    {
      path: 'apps', loadChildren: () => import('./apps/apps.module').then(m => m.AppsModule)
    },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class PagesRoutingModule { }
