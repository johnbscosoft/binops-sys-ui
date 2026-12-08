import { HttpClient } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';

import { environment } from '../../../environments/environment';

interface ReportPickup {
  id: string;
  job_code: string;
  job_date: string;
  customer_name: string;
  customer_code: string;
  phone_number: string | null;
  area_name: string;
  route_name: string;
  status: string;
  bags_issued: number;
}

@Component({ selector: 'app-operations-reports', templateUrl: './operations-reports.component.html', standalone: false })
export class OperationsReportsComponent implements OnInit {
  dateFrom = this.firstDayOfMonth();
  dateTo = new Date().toISOString().slice(0, 10);
  status = 'All';
  route = 'All';
  records: ReportPickup[] = [];
  loading = false;
  readonly statuses = ['All', 'Pending', 'Collected', 'Partially Collected', 'Missed', 'Not Collected'];

  constructor(private readonly http: HttpClient) {}
  ngOnInit(): void { this.load(); }

  get routes(): string[] { return ['All', ...new Set(this.records.map(record => record.route_name).filter(Boolean))]; }
  get filteredRecords(): ReportPickup[] { return this.records.filter(record => (this.status === 'All' || record.status === this.status) && (this.route === 'All' || record.route_name === this.route)); }
  get completed(): number { return this.filteredRecords.filter(record => ['Collected', 'Partially Collected'].includes(record.status)).length; }
  get missed(): number { return this.filteredRecords.filter(record => ['Missed', 'Not Collected'].includes(record.status)).length; }

  load(): void {
    if (!this.dateFrom || !this.dateTo || this.dateTo < this.dateFrom) return;
    this.loading = true;
    this.http.get<any>(`${environment.apiUrl}/daily-jobs/pickups/today`, { params: { date_from: this.dateFrom, date_to: this.dateTo } }).subscribe({
      next: response => { this.records = response.data; this.loading = false; },
      error: () => { this.records = []; this.loading = false; }
    });
  }

  exportCsv(): void {
    const headers = ['Date', 'Job Code', 'Customer Code', 'Customer', 'Phone', 'Area', 'Route', 'Status', 'Bags'];
    const rows = this.filteredRecords.map(record => [record.job_date, record.job_code, record.customer_code, record.customer_name, record.phone_number ?? '', record.area_name, record.route_name, record.status, record.bags_issued]);
    const csv = [headers, ...rows].map(row => row.map(value => this.csvValue(value)).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `operations-report-${this.dateFrom}-to-${this.dateTo}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  private firstDayOfMonth(): string { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`; }
  private csvValue(value: unknown): string { const safe = String(value ?? '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""'); return `"${safe}"`; }
}
