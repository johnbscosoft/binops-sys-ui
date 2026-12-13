import { HttpClient } from '@angular/common/http';
import { Component, OnInit, TemplateRef } from '@angular/core';
import { NgbModal, NgbModalRef } from '@ng-bootstrap/ng-bootstrap';
import { Router } from '@angular/router';
import { AccessControlService } from '../../core/services/access-control.service';
import { firstValueFrom } from 'rxjs';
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
  job_date: string;
  pickup_order: number;
  customer_name: string;
  customer_code: string;
  phone_number: string | null;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  status: string;
  notes: string | null;
  bags_issued: number;
  configured_bags: number;
  subscription_plan: string | null;
  amount_due: string | number | null;
  area_code: string;
  area_name: string;
  route_code: string;
  route_name: string;
}

interface PickupReceipt {
  receipt_number: string;
  invoice_number: string;
  invoice_id: string;
  invoice_status: string;
  due_date: string;
  customer_name: string;
  customer_code: string;
  customer_location: string;
  job_date: string;
  bags_collected: number;
  amount_due: string | number;
  currency: string;
  paid: boolean;
  payment_method: 'CASH' | 'MOBILE_MONEY' | null;
  mobile_money_provider: 'MTN' | 'AIRTEL' | null;
  transaction_reference: string | null;
  amount_received: string | number | null;
  change_given: string | number | null;
}

type WorkflowStep = 'details' | 'collect' | 'missed' | 'receipt' | 'missed-confirmation';
type PaymentTiming = '' | 'NOW' | 'LATER';
type PaymentMethod = '' | 'CASH' | 'MOBILE_MONEY';

@Component({
  selector: 'app-daily-jobs',
  templateUrl: './daily-jobs.component.html',
  styleUrls: ['./daily-jobs.component.scss'],
  standalone: false
})
export class DailyJobsComponent implements OnInit {
  readonly denominations = [50000, 20000, 10000, 5000, 2000, 1000, 500];
  readonly missedReasons = [
    'Customer unavailable',
    'Premises locked / inaccessible',
    'Customer requested reschedule'
  ];

  jobs: DailyJob[] = [];
  schedules: Schedule[] = [];
  pickups: Pickup[] = [];
  scheduleId = '';
  date = new Date().toISOString().slice(0, 10);
  selectedJobCode = '';
  loadingJobs = false;
  loadingPickups = false;
  generating = false;

  selectedPickup: Pickup | null = null;
  workflowStep: WorkflowStep = 'details';
  processingPickup = false;
  bagsCollected = 0;
  paymentTiming: PaymentTiming = '';
  paymentMethod: PaymentMethod = '';
  mobileMoneyProvider: '' | 'MTN' | 'AIRTEL' = '';
  transactionReference = '';
  cashCounts: Record<number, number> = {};
  missedReason = this.missedReasons[0];
  receipt: PickupReceipt | null = null;
  locationMessage = '';
  private workflowModal: NgbModalRef | null = null;

  constructor(
    private readonly http: HttpClient,
    private readonly modalService: NgbModal,
    private readonly router: Router,
    public readonly access: AccessControlService
  ) {}

  ngOnInit(): void { this.load(); }

  get jobsForDate(): DailyJob[] { return this.jobs.filter(job => job.job_date === this.date); }
  get visiblePickups(): Pickup[] { return this.selectedJobCode ? this.pickups.filter(pickup => pickup.job_code === this.selectedJobCode) : this.pickups; }
  get pendingPickups(): number { return this.pickups.filter(pickup => pickup.status === 'Pending').length; }
  get selectedSchedule(): Schedule | undefined { return this.schedules.find(schedule => schedule.id === this.scheduleId); }
  get canGenerate(): boolean { return Boolean(this.selectedSchedule && this.isScheduledDate(this.date, this.selectedSchedule)); }
  get amountDue(): number { return Number(this.selectedPickup?.amount_due ?? 0); }
  get cashTotal(): number {
    return this.denominations.reduce((sum, denomination) => sum + denomination * Number(this.cashCounts[denomination] || 0), 0);
  }
  get changeDue(): number { return Math.max(0, this.cashTotal - this.amountDue); }
  get pickupFinalized(): boolean {
    return ['Collected', 'Partially Collected', 'Missed', 'Not Collected'].includes(this.selectedPickup?.status ?? '');
  }
  get canSubmitCollection(): boolean {
    if (this.processingPickup || !this.selectedPickup?.subscription_plan || this.bagsCollected < 0 || !this.paymentTiming) return false;
    if (this.paymentTiming === 'LATER') return true;
    if (this.paymentMethod === 'CASH') return this.cashTotal >= this.amountDue;
    if (this.paymentMethod === 'MOBILE_MONEY') return Boolean(this.mobileMoneyProvider && this.transactionReference.trim());
    return false;
  }

  load(): void {
    this.loadJobs();
    this.loadPickups();
    this.http.get<any>(`${environment.apiUrl}/schedules`).subscribe({
      next: response => this.schedules = response.data,
      error: () => this.schedules = []
    });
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
        void Swal.fire('Generation failed', this.errorMessage(error, 'The job could not be generated for this schedule and date.'), 'error');
      }
    });
  }

  showJobPickups(job: DailyJob): void { this.selectedJobCode = job.job_code; }
  clearJobFilter(): void { this.selectedJobCode = ''; }

  openPickup(content: TemplateRef<unknown>, pickup: Pickup): void {
    this.selectedPickup = pickup;
    this.workflowStep = 'details';
    this.receipt = null;
    this.locationMessage = '';
    this.workflowModal = this.modalService.open(content, { centered: true, size: 'lg', scrollable: true, backdrop: 'static' });
    this.workflowModal.result.finally(() => {
      this.workflowModal = null;
      this.selectedPickup = null;
    }).catch(() => undefined);
  }

  beginCollection(): void {
    if (!this.selectedPickup) return;
    this.bagsCollected = Number(this.selectedPickup.bags_issued || this.selectedPickup.configured_bags || 0);
    this.paymentTiming = '';
    this.paymentMethod = '';
    this.mobileMoneyProvider = '';
    this.transactionReference = '';
    this.cashCounts = Object.fromEntries(this.denominations.map(value => [value, 0]));
    this.locationMessage = '';
    this.workflowStep = 'collect';
  }

  beginMissed(): void {
    this.missedReason = this.missedReasons[0];
    this.locationMessage = '';
    this.workflowStep = 'missed';
  }

  backToDetails(): void {
    this.locationMessage = '';
    this.workflowStep = 'details';
  }

  openDirections(): void {
    if (!this.selectedPickup) return;
    const destination = this.selectedPickup.latitude != null && this.selectedPickup.longitude != null
      ? `${this.selectedPickup.latitude},${this.selectedPickup.longitude}`
      : this.selectedPickup.location;
    if (!destination) {
      void Swal.fire('Location unavailable', 'This customer does not have a saved collection location.', 'warning');
      return;
    }
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=driving`, '_blank', 'noopener,noreferrer');
  }

  async submitCollected(): Promise<void> {
    if (!this.selectedPickup || !this.canSubmitCollection) return;
    this.processingPickup = true;
    this.locationMessage = 'Capturing the collector location…';
    try {
      const position = await this.captureLocation();
      this.locationMessage = `Location captured: ${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}`;
      const payment = this.paymentTiming === 'NOW' ? this.paymentPayload() : null;
      const response = await firstValueFrom(this.http.put<any>(
        `${environment.apiUrl}/daily-jobs/todays-pickups/${this.selectedPickup.id}`,
        {
          bags_issued: Number(this.bagsCollected),
          status: 'Collected',
          notes: null,
          collector_latitude: position.latitude,
          collector_longitude: position.longitude,
          ...(payment ? { payment } : {})
        }
      ));
      this.receipt = this.responseRecord<PickupReceipt>(response.data);
      this.selectedPickup.status = 'Collected';
      this.selectedPickup.bags_issued = Number(this.bagsCollected);
      this.loadPickups();
      this.loadJobs();
      this.workflowStep = 'receipt';
    } catch (error) {
      this.locationMessage = '';
      void Swal.fire('Collection could not be completed', this.errorMessage(error, 'Check the pickup, location permission and payment details, then try again.'), 'error');
    } finally {
      this.processingPickup = false;
    }
  }

  async submitMissed(): Promise<void> {
    if (!this.selectedPickup || this.processingPickup || !this.missedReason) return;
    this.processingPickup = true;
    this.locationMessage = 'Capturing the collector location…';
    try {
      const position = await this.captureLocation();
      this.locationMessage = `Location captured: ${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}`;
      await firstValueFrom(this.http.put<any>(
        `${environment.apiUrl}/daily-jobs/todays-pickups/${this.selectedPickup.id}`,
        {
          bags_issued: 0,
          status: 'Missed',
          notes: this.missedReason,
          collector_latitude: position.latitude,
          collector_longitude: position.longitude
        }
      ));
      this.selectedPickup.status = 'Missed';
      this.selectedPickup.notes = this.missedReason;
      this.loadPickups();
      this.loadJobs();
      this.workflowStep = 'missed-confirmation';
    } catch (error) {
      this.locationMessage = '';
      void Swal.fire('Pickup could not be marked missed', this.errorMessage(error, 'Check location permission and try again.'), 'error');
    } finally {
      this.processingPickup = false;
    }
  }

  async loadReceipt(): Promise<void> {
    if (!this.selectedPickup || this.processingPickup) return;
    this.processingPickup = true;
    try {
      const response = await firstValueFrom(this.http.get<any>(`${environment.apiUrl}/daily-jobs/todays-pickups/${this.selectedPickup.id}/receipt`));
      this.receipt = this.responseRecord<PickupReceipt>(response.data);
      this.workflowStep = 'receipt';
    } catch (error) {
      void Swal.fire('Invoice unavailable', this.errorMessage(error, 'No invoice or receipt is available for this pickup.'), 'error');
    } finally {
      this.processingPickup = false;
    }
  }

  viewInvoice(): void {
    if (!this.receipt?.invoice_id) return;
    this.workflowModal?.close();
    void this.router.navigate(['/finance/invoices', this.receipt.invoice_id]);
  }

  closeWorkflow(): void { this.workflowModal?.close(); }

  statusClass(status: string): string {
    return ({ Pending: 'bg-warning-subtle text-warning', Collected: 'bg-success-subtle text-success', 'Partially Collected': 'bg-info-subtle text-info', Missed: 'bg-danger-subtle text-danger', 'Not Collected': 'bg-danger-subtle text-danger', Draft: 'bg-secondary-subtle text-secondary', Active: 'bg-success-subtle text-success', Completed: 'bg-primary-subtle text-primary' } as Record<string, string>)[status] ?? 'bg-secondary-subtle text-secondary';
  }

  private paymentPayload(): Record<string, unknown> | null {
    if (this.paymentMethod === 'CASH') {
      return {
        method: 'CASH',
        denominations: Object.fromEntries(
          this.denominations
            .filter(value => Number(this.cashCounts[value] || 0) > 0)
            .map(value => [String(value), Number(this.cashCounts[value])])
        )
      };
    }
    if (this.paymentMethod === 'MOBILE_MONEY') {
      return {
        method: 'MOBILE_MONEY',
        provider: this.mobileMoneyProvider,
        transaction_reference: this.transactionReference.trim()
      };
    }
    return null;
  }

  private captureLocation(): Promise<{ latitude: number; longitude: number }> {
    if (!navigator.geolocation) return Promise.reject(new Error('This browser does not support location capture.'));
    return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
      position => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      error => reject(new Error(error.code === error.PERMISSION_DENIED
        ? 'Location permission is required to submit a pickup.'
        : 'The collector location could not be captured. Turn on location services and try again.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    ));
  }

  private responseRecord<T>(data: T | T[] | null | undefined): T | null {
    return Array.isArray(data) ? (data[0] ?? null) : (data ?? null);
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

  private errorMessage(error: any, fallback: string): string {
    if (error instanceof Error) return error.message;
    const detail = error?.error?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) return detail.map(item => item?.msg ?? String(item)).join(' ');
    return error?.error?.message ?? fallback;
  }
}
