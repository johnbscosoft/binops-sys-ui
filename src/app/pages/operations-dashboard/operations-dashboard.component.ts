import { HttpClient } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { forkJoin } from 'rxjs';

import { environment } from '../../../environments/environment';

interface Pickup {
  id: string;
  job_code: string;
  job_date: string;
  customer_name: string;
  customer_code: string;
  route_name: string;
  area_name: string;
  status: string;
}

interface RouteProgress {
  route: string;
  area: string;
  total: number;
  completed: number;
  pending: number;
  missed: number;
  percent: number;
}

interface DashboardMetric {
  label: string;
  value: number | string;
  helper: string;
  icon: string;
  tone: 'success' | 'primary' | 'warning' | 'danger';
}

@Component({ selector: 'app-operations-dashboard', templateUrl: './operations-dashboard.component.html', styleUrls: ['./operations-dashboard.component.scss'], standalone: false })
export class OperationsDashboardComponent implements OnInit {
  date = new Date().toISOString().slice(0, 10);
  jobs: any[] = [];
  pickups: Pickup[] = [];
  trendPickups: Pickup[] = [];
  loading = false;
  lastRefreshed = '';
  statusChart: any = {};
  trendChart: any = {};

  constructor(private readonly http: HttpClient) {}
  ngOnInit(): void { this.load(); }

  get jobsForDate(): any[] { return this.jobs.filter(job => job.job_date === this.date); }
  get completed(): number { return this.pickups.filter(item => ['Collected', 'Partially Collected'].includes(item.status)).length; }
  get missed(): number { return this.pickups.filter(item => ['Missed', 'Not Collected'].includes(item.status)).length; }
  get pending(): number { return this.pickups.filter(item => item.status === 'Pending').length; }
  get completionRate(): number { return this.pickups.length ? Math.round((this.completed / this.pickups.length) * 100) : 0; }
  get missedPickups(): Pickup[] { return this.pickups.filter(item => ['Missed', 'Not Collected'].includes(item.status)); }
  get reportingDate(): string { return new Date(`${this.date}T00:00:00`).toLocaleDateString('en-UG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }

  get metrics(): DashboardMetric[] {
    return [
      { label: 'Scheduled pickups', value: this.pickups.length, helper: `${this.jobsForDate.length} daily job(s)`, icon: 'ri-map-pin-time-line', tone: 'primary' },
      { label: 'Completed', value: this.completed, helper: `${this.completionRate}% completion rate`, icon: 'ri-checkbox-circle-line', tone: 'success' },
      { label: 'Pending', value: this.pending, helper: 'Awaiting collection', icon: 'ri-time-line', tone: 'warning' },
      { label: 'Missed or not collected', value: this.missed, helper: this.missed ? 'Requires attention' : 'No exceptions', icon: 'ri-alarm-warning-line', tone: 'danger' }
    ];
  }

  get routeProgress(): RouteProgress[] {
    const groups = new Map<string, { area: string; items: Pickup[] }>();
    this.pickups.forEach(pickup => {
      const key = pickup.route_name || 'Unassigned route';
      const group = groups.get(key) ?? { area: pickup.area_name || '—', items: [] };
      group.items.push(pickup);
      groups.set(key, group);
    });
    return [...groups.entries()].map(([route, group]) => {
      const completed = group.items.filter(item => ['Collected', 'Partially Collected'].includes(item.status)).length;
      const missed = group.items.filter(item => ['Missed', 'Not Collected'].includes(item.status)).length;
      const pending = group.items.filter(item => item.status === 'Pending').length;
      return { route, area: group.area, total: group.items.length, completed, missed, pending, percent: group.items.length ? Math.round((completed / group.items.length) * 100) : 0 };
    }).sort((first, second) => second.percent - first.percent);
  }

  load(): void {
    this.loading = true;
    const dateFrom = this.shiftDate(this.date, -6);
    forkJoin({
      jobs: this.http.get<any>(`${environment.apiUrl}/daily-jobs`),
      today: this.http.get<any>(`${environment.apiUrl}/daily-jobs/pickups/today`, { params: { job_date: this.date } }),
      trend: this.http.get<any>(`${environment.apiUrl}/daily-jobs/pickups/today`, { params: { date_from: dateFrom, date_to: this.date } })
    }).subscribe({
      next: response => {
        this.jobs = response.jobs.data;
        this.pickups = response.today.data;
        this.trendPickups = response.trend.data;
        this.lastRefreshed = new Date().toLocaleTimeString('en-UG', { hour: '2-digit', minute: '2-digit' });
        this.buildCharts(dateFrom);
        this.loading = false;
      },
      error: () => {
        this.jobs = [];
        this.pickups = [];
        this.trendPickups = [];
        this.buildCharts(dateFrom);
        this.loading = false;
      }
    });
  }

  routeStatus(route: RouteProgress): string {
    if (route.percent === 100) return 'Completed';
    if (route.missed) return 'Attention';
    if (route.completed) return 'In progress';
    return 'Not started';
  }

  routeStatusClass(route: RouteProgress): string {
    return ({ Completed: 'bg-success-subtle text-success', Attention: 'bg-danger-subtle text-danger', 'In progress': 'bg-info-subtle text-info', 'Not started': 'bg-secondary-subtle text-secondary' } as Record<string, string>)[this.routeStatus(route)];
  }

  private buildCharts(dateFrom: string): void {
    const dates = Array.from({ length: 7 }, (_, index) => this.shiftDate(dateFrom, index));
    const totals = dates.map(date => this.trendPickups.filter(item => item.job_date === date).length);
    const completed = dates.map(date => this.trendPickups.filter(item => item.job_date === date && ['Collected', 'Partially Collected'].includes(item.status)).length);
    const labels = dates.map(date => new Date(`${date}T00:00:00`).toLocaleDateString('en-UG', { weekday: 'short', day: 'numeric' }));
    this.trendChart = {
      series: [{ name: 'Completed', data: completed }, { name: 'Scheduled', data: totals }],
      chart: { type: 'area', height: 315, toolbar: { show: false }, zoom: { enabled: false } },
      colors: ['#0ab39c', '#405189'], dataLabels: { enabled: false }, stroke: { curve: 'smooth', width: [3, 2], dashArray: [0, 5] },
      fill: { type: 'gradient', gradient: { opacityFrom: 0.3, opacityTo: 0.03, stops: [0, 95, 100] } },
      xaxis: { categories: labels, axisBorder: { show: false }, axisTicks: { show: false } },
      yaxis: { min: 0, forceNiceScale: true }, grid: { borderColor: '#e9ebec', strokeDashArray: 4 }, legend: { position: 'top', horizontalAlign: 'right' }
    };
    this.statusChart = {
      series: [this.completed, this.pending, this.missed], labels: ['Completed', 'Pending', 'Missed'],
      chart: { type: 'donut', height: 285 }, colors: ['#0ab39c', '#f7b84b', '#f06548'], dataLabels: { enabled: false }, legend: { position: 'bottom' }, stroke: { width: 0 },
      plotOptions: { pie: { donut: { size: '72%', labels: { show: true, total: { show: true, label: 'Scheduled', formatter: () => String(this.pickups.length) } } } } }
    };
  }

  private shiftDate(date: string, days: number): string { const value = new Date(`${date}T00:00:00`); value.setDate(value.getDate() + days); return value.toISOString().slice(0, 10); }
}
