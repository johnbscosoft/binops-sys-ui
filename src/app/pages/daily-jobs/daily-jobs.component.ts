import { HttpClient } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import Swal from 'sweetalert2';

import { environment } from '../../../environments/environment';

interface DailyJob {
  id: string;
  job_code: string;
  job_date: string;
  schedule_id: string;
  status: string;
  todays_pickups_count: number;
}

interface Schedule {
  id: string;
  schedule_code: string;
  area_name: string;
  route_name: string;
  collection_days: string[];
  start_date: string;
  end_date: string | null;
}

interface Pickup {
  id: string;
  job_code: string;
  pickup_order: number;
  customer_name: string;
  customer_code: string;
  phone_number: string | null;
  location: string | null;
  status: string;
}

@Component({ selector: 'app-daily-jobs', templateUrl: './daily-jobs.component.html', standalone: false })
export class DailyJobsComponent implements OnInit {
  jobs: DailyJob[] = [];
  schedules: Schedule[] = [];
  pickups: Pickup[] = [];
  scheduleId = '';
  date = new Date().toISOString().slice(0, 10);
  selectedJobCode = '';
  loadingJobs = false;
  loadingPickups = false;
  generating = false;

  constructor(private readonly http: HttpClient) {}

  ngOnInit(): void { this.load(); }

  get jobsForDate(): DailyJob[] { return this.jobs.filter(job => job.job_date === this.date); }
  get visiblePickups(): Pickup[] { return this.selectedJobCode ? this.pickups.filter(pickup => pickup.job_code === this.selectedJobCode) : this.pickups; }
  get pendingPickups(): number { return this.pickups.filter(pickup => pickup.status === 'Pending').length; }
  get selectedSchedule(): Schedule | undefined { return this.schedules.find(schedule => schedule.id === this.scheduleId); }
  get canGenerate(): boolean { return Boolean(this.selectedSchedule && this.isScheduledDate(this.date, this.selectedSchedule)); }

  load(): void {
    this.loadJobs();
    this.loadPickups();
    this.http.get<any>(`${environment.apiUrl}/schedules`).subscribe(response => this.schedules = response.data);
  }

  onDateChange(): void {
    this.selectedJobCode = '';
    this.loadPickups();
  }

  onScheduleChange(): void {
    const schedule = this.selectedSchedule;
    if (!schedule || this.isScheduledDate(this.date, schedule)) return;
    const nextDate = this.nextScheduledDate(schedule, this.date);
    if (nextDate) {
      this.date = nextDate;
      this.onDateChange();
    }
  }

  loadJobs(): void {
    this.loadingJobs = true;
    this.http.get<any>(`${environment.apiUrl}/daily-jobs`).subscribe({
      next: response => { this.jobs = response.data; this.loadingJobs = false; },
      error: () => { this.jobs = []; this.loadingJobs = false; }
    });
  }

  loadPickups(): void {
    this.loadingPickups = true;
    this.http.get<any>(`${environment.apiUrl}/daily-jobs/pickups/today`, { params: { job_date: this.date } }).subscribe({
      next: response => { this.pickups = response.data; this.loadingPickups = false; },
      error: () => { this.pickups = []; this.loadingPickups = false; }
    });
  }

  generate(): void {
    const schedule = this.selectedSchedule;
    if (!schedule || !this.date) return;
    if (!this.isScheduledDate(this.date, schedule)) {
      void Swal.fire('Date is outside this schedule', `Choose ${schedule.collection_days.join(', ')} within ${schedule.start_date} to ${schedule.end_date ?? 'the active schedule period'}.`, 'warning');
      return;
    }
    this.generating = true;
    this.http.post<any>(`${environment.apiUrl}/daily-jobs`, { schedule_id: this.scheduleId, job_date: this.date }).subscribe({
      next: () => {
        this.generating = false;
        this.loadJobs();
        this.loadPickups();
        void Swal.fire('Generated', 'Daily job and pickups generated successfully.', 'success');
      },
      error: error => {
        this.generating = false;
        void Swal.fire('Generation failed', this.errorMessage(error), 'error');
      }
    });
  }

  showJobPickups(job: DailyJob): void { this.selectedJobCode = job.job_code; }
  clearJobFilter(): void { this.selectedJobCode = ''; }

  statusClass(status: string): string {
    return ({ Pending: 'bg-warning-subtle text-warning', Collected: 'bg-success-subtle text-success', 'Partially Collected': 'bg-info-subtle text-info', Missed: 'bg-danger-subtle text-danger', 'Not Collected': 'bg-danger-subtle text-danger', Draft: 'bg-secondary-subtle text-secondary', Active: 'bg-success-subtle text-success', Completed: 'bg-primary-subtle text-primary' } as Record<string, string>)[status] ?? 'bg-secondary-subtle text-secondary';
  }

  private isScheduledDate(date: string, schedule: Schedule): boolean {
    if (!date || date < schedule.start_date || (schedule.end_date && date > schedule.end_date)) return false;
    const weekday = new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' });
    return schedule.collection_days.includes(weekday);
  }

  private nextScheduledDate(schedule: Schedule, requestedDate: string): string | null {
    const start = requestedDate < schedule.start_date ? schedule.start_date : requestedDate;
    const candidate = new Date(`${start}T00:00:00`);
    for (let offset = 0; offset < 366; offset += 1) {
      const value = candidate.toISOString().slice(0, 10);
      if (schedule.end_date && value > schedule.end_date) return null;
      if (this.isScheduledDate(value, schedule)) return value;
      candidate.setDate(candidate.getDate() + 1);
    }
    return null;
  }

  private errorMessage(error: any): string {
    const detail = error.error?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) return detail.map(item => item?.msg ?? String(item)).join(' ');
    return error.error?.message ?? 'The job could not be generated for this schedule and date.';
  }
}
