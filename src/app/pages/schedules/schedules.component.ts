import { HttpClient } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import Swal from 'sweetalert2';

import { environment } from '../../../environments/environment';
import { CollectionArea, CollectionRoute, CollectionService } from '../collection-setup/collection.service';
import { Staff, StaffService } from '../staff/staff.service';
import { Vehicle, VehicleService } from '../vehicles/vehicle.service';

interface ScheduleItem {
  id: string;
  schedule_code: string;
  area_id: string;
  area_name: string;
  route_id: string;
  route_name: string;
  collection_days: string[];
  start_date: string;
  end_date: string | null;
  vehicle_id: string | null;
  driver_id: string | null;
  status: string;
  daily_jobs_count: number;
}

interface ScheduleForm {
  area_id: string;
  route_id: string;
  collection_days: string[];
  start_date: string;
  end_date: string;
  vehicle_id: string | null;
  driver_id: string | null;
  status: string;
  save_as_template: boolean;
}

@Component({ selector: 'app-schedules', templateUrl: './schedules.component.html', standalone: false })
export class SchedulesComponent implements OnInit {
  items: ScheduleItem[] = [];
  templates: ScheduleItem[] = [];
  areas: CollectionArea[] = [];
  routes: CollectionRoute[] = [];
  vehicles: Vehicle[] = [];
  drivers: Staff[] = [];
  form: ScheduleForm = this.emptyForm();
  readonly customTemplateValue = 'custom';
  selectedTemplateId = this.customTemplateValue;
  saving = false;
  readonly days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  constructor(
    private readonly http: HttpClient,
    collectionService: CollectionService,
    vehicleService: VehicleService,
    staffService: StaffService
  ) {
    collectionService.listAreas().subscribe(response => this.areas = response.data);
    collectionService.listRoutes().subscribe(response => this.routes = response.data);
    vehicleService.list().subscribe(response => this.vehicles = response.data);
    staffService.listDrivers().subscribe(response => this.drivers = response.data);
  }

  ngOnInit(): void { this.load(); }

  load(): void {
    this.http.get<any>(`${environment.apiUrl}/schedules`).subscribe(response => this.items = response.data);
    this.http.get<any>(`${environment.apiUrl}/schedules/templates`).subscribe(response => this.templates = response.data);
  }

  get filteredRoutes(): CollectionRoute[] { return this.routes.filter(route => route.area_id === this.form.area_id); }

  get reusableTemplates(): ScheduleItem[] {
    const unique = new Map<string, ScheduleItem>();
    [...this.templates, ...this.items].forEach(item => unique.set(item.id, item));
    return [...unique.values()];
  }

  onAreaChange(): void {
    if (!this.filteredRoutes.some(route => route.id === this.form.route_id)) this.form.route_id = '';
    this.selectCustomSchedule();
  }

  onRouteChange(): void { this.selectCustomSchedule(); }

  applyTemplate(templateId: string): void {
    if (templateId === this.customTemplateValue) {
      this.selectCustomSchedule();
      return;
    }
    const template = this.reusableTemplates.find(item => item.id === templateId);
    if (!template) return;
    this.form = {
      area_id: template.area_id,
      route_id: template.route_id,
      collection_days: [...template.collection_days],
      start_date: template.start_date,
      end_date: template.end_date ?? '',
      vehicle_id: template.vehicle_id,
      driver_id: template.driver_id,
      status: 'Active',
      save_as_template: false
    };
  }

  save(): void {
    const missing = [
      !this.form.area_id ? 'Area' : '',
      !this.form.route_id ? 'Route' : '',
      !this.form.collection_days.length ? 'Collection days' : '',
      !this.form.start_date ? 'Start date' : '',
      !this.form.end_date ? 'End date' : ''
    ].filter(Boolean);
    if (missing.length) {
      void Swal.fire('Complete required fields', `Missing: ${missing.join(', ')}.`, 'warning');
      return;
    }
    if (this.form.end_date < this.form.start_date) {
      void Swal.fire('Invalid date range', 'End date must be on or after the start date.', 'warning');
      return;
    }
    this.saving = true;
    this.http.post<any>(`${environment.apiUrl}/schedules`, this.form).subscribe({
      next: response => {
        this.saving = false;
        this.form = this.emptyForm();
        this.selectedTemplateId = this.customTemplateValue;
        this.load();
        void Swal.fire('Saved', response.message ?? 'Schedule created successfully.', 'success');
      },
      error: error => {
        this.saving = false;
        void Swal.fire('Save failed', error.error?.detail ?? error.error?.message ?? 'Please check the schedule.', 'error');
      }
    });
  }

  async remove(item: ScheduleItem): Promise<void> {
    if (!(await Swal.fire({ title: 'Delete schedule?', icon: 'warning', showCancelButton: true })).isConfirmed) return;
    this.http.delete(`${environment.apiUrl}/schedules/${item.id}`).subscribe(() => this.load());
  }

  private emptyForm(): ScheduleForm {
    return { area_id: '', route_id: '', collection_days: [], start_date: '', end_date: '', vehicle_id: null, driver_id: null, status: 'Active', save_as_template: false };
  }

  private selectCustomSchedule(): void {
    this.selectedTemplateId = this.customTemplateValue;
    this.form.collection_days = [];
    this.form.vehicle_id = null;
    this.form.driver_id = null;
    this.form.save_as_template = false;
  }
}
