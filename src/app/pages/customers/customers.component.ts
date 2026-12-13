/// <reference types="google.maps" />

import { Component, ElementRef, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { NgbModal, NgbModalRef, NgbOffcanvas } from '@ng-bootstrap/ng-bootstrap';
import QRCode from 'qrcode';
import Swal from 'sweetalert2';
import { environment } from '../../../environments/environment';
import { AccessControlService } from '../../core/services/access-control.service';
import {
  PICKUP_FREQUENCY_OPTIONS,
  SUBSCRIPTION_DURATION_OPTIONS,
  SubscriptionPlan,
  SubscriptionPlanPayload,
  SubscriptionPlanService
} from '../subscriptions/subscription-plan.service';
import {
  ClientCategory,
  ClientCategoryService
} from '../client-categories/client-category.service';
import { AuthenticationSettingsService } from '../authentication-settings/authentication-settings.service';
import {
  ApiCustomer,
  ApiCustomerRoom,
  CustomerPayload,
  CustomerService
} from './customer.service';
import {
  PropertyPayload,
  PropertyRecord,
  PropertyService,
  PropertyUnit
} from '../properties/property.service';
import {
  CollectionArea,
  CollectionAreaPayload,
  CollectionRoute,
  CollectionRoutePayload,
  CollectionService
} from '../collection-setup/collection.service';

type ServiceArrangement = 'LANDLORD' | 'DIRECT_TENANT';
type RoomPricingMode = 'SHARED' | 'PER_ROOM';
type CustomerSortColumn = keyof Client | 'category';

interface CustomerRoomForm {
  id: string | null;
  occupant_customer_id: number | null;
  room_number: string;
  occupancy_status: 'Occupied' | 'Vacant';
  occupant_name: string;
  phone_number: string;
  email: string;
  subscription_plan_id: string;
  price: number | null;
  number_of_bags: number;
  uses_default_pricing: boolean;
  account_status: 'Active' | 'Inactive';
}

interface Client {
  id: number;
  customer_id: string;
  name: string;
  phone_no: string;
  email: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  place_id: string;
  number_of_bags: number;
  notes: string;
  customer_type: 'STANDARD' | 'PROPERTY' | 'OCCUPANT';
  agreed_price: number | null;
  property_id: string;
  property_name: string;
  property_billing_mode: 'OWNER' | 'TENANT' | null;
  property_unit_id: string;
  occupancy_start_date: string;
  client_category_id: string;
  subscription_plan_id: string;
  service_arrangement: ServiceArrangement | null;
  room_pricing_mode: RoomPricingMode | null;
  caretaker_name: string;
  caretaker_phone: string;
  property_customer_id: number | null;
  room_id: string;
  room_number: string;
  rooms: CustomerRoomForm[];
  status: 'Active' | 'Inactive';
  date_added: string;
  collection_route_id: string;
}

type ClientForm = Pick<Client, 
'name' | 
'phone_no' | 
'email' | 
'location' | 
'latitude' |
'longitude' |
'place_id' |
'number_of_bags' |
'notes' |
'property_id' |
'property_unit_id' |
'occupancy_start_date' |
'client_category_id' |
'subscription_plan_id' |
'service_arrangement' |
'room_pricing_mode' |
'caretaker_name' |
'caretaker_phone' |
'collection_route_id' |
'status'>;

type CustomerForm = ClientForm & { collection_area_id: string };

@Component({
  selector: 'app-customers',
  templateUrl: './customers.component.html',
  styleUrls: ['./customers.component.scss'],
  standalone: false
})
export class CustomersComponent implements OnInit {
  @ViewChild('locationAutocompleteContainer')
  private locationAutocompleteContainer?: ElementRef<HTMLDivElement>;

  breadCrumbItems: Array<{}> = [
    { label: 'Client Management' },
    { label: 'Client', active: true }
  ];

  customers: Client[] = [];
  searchTerm = '';
  page = 1;
  pageSize = 10;
  sortColumn: CustomerSortColumn = 'customer_id';
  sortDirection: 'asc' | 'desc' = 'asc';
  isLoading = true;
  isSaving = false;
  editingCustomer: Client | null = null;
  selectedCustomer: Client | null = null;
  selectedQrCustomer: Client | null = null;
  routeCustomer: Client | null = null;
  selectedRouteId = '';
  collectionAreas: CollectionArea[] = [];
  collectionRoutes: CollectionRoute[] = [];
  collectionSetupLoading = false;
  quickAreaForm: CollectionAreaPayload = this.emptyQuickAreaForm();
  quickRouteForm: CollectionRoutePayload = this.emptyQuickRouteForm();
  isSavingQuickArea = false;
  isSavingQuickRoute = false;
  isQuickCollectionPanelOpen = false;
  readonly quickAreaOptionValue = '__add_new_collection_area__';
  readonly quickRouteOptionValue = '__add_new_collection_route__';
  customerQrCodeDataUrl = '';
  isGeneratingCustomerQr = false;
  customerForm: CustomerForm = this.emptyForm();
  customerRooms: CustomerRoomForm[] = [];
  selectedAttachment: File | null = null;
  attachmentError = '';
  isAttachmentDragActive = false;
  locationError = '';
  subscriptionPlans: SubscriptionPlan[] = [];
  subscriptionPlansLoading = false;
  customPlanForm: SubscriptionPlanPayload = this.emptyCustomPlanForm();
  isSavingCustomPlan = false;
  isCustomPlanPanelOpen = false;
  readonly customPlanOptionValue = '__add_custom_subscription__';
  quickPropertyForm: PropertyPayload = this.emptyQuickPropertyForm('APARTMENT');
  isSavingQuickProperty = false;
  isQuickPropertyPanelOpen = false;
  readonly quickPropertyOptionValue = '__add_new_property__';
  readonly customDurationOptions = [...SUBSCRIPTION_DURATION_OPTIONS];
  readonly customPickupFrequencyOptions = [...PICKUP_FREQUENCY_OPTIONS];
  clientCategories: ClientCategory[] = [];
  clientCategoriesLoading = false;
  properties: PropertyRecord[] = [];
  availablePropertyUnits: PropertyUnit[] = [];
  propertiesLoading = false;
  propertyUnitsLoading = false;
  readonly googleMapsApiKeyConfigured = Boolean(environment.googleMapsApiKey.trim());
  locationProvider: 'MANUAL' | 'GOOGLE' = 'MANUAL';
  useGoogleLocations = false;
  isGettingCurrentLocation = false;

  constructor(  
    private readonly modalService: NgbModal,
    private readonly offcanvasService: NgbOffcanvas,
    private readonly subscriptionPlanService: SubscriptionPlanService,
    private readonly clientCategoryService: ClientCategoryService,
    private readonly authenticationSettingsService: AuthenticationSettingsService,
    private readonly propertyService: PropertyService,
    private readonly customerService: CustomerService,
    private readonly collectionService: CollectionService,
    public readonly access: AccessControlService
  ) {}

  ngOnInit(): void {
    console.info('Google Maps API key:', environment.googleMapsApiKey);
    this.loadCustomers();
    this.loadSubscriptionPlans();
    this.loadClientCategories();
    this.loadProperties();
    this.loadGoogleLocationPreference();
    this.loadCollectionSetup();
  }

  private loadGoogleLocationPreference(): void {
    this.authenticationSettingsService.getLocationPreference().subscribe({
      next: (response) => {
        this.locationProvider = response.data[0]?.location_provider ?? 'MANUAL';
        this.applyGoogleLocationMode();
      },
      error: () => {
        this.locationProvider = 'MANUAL';
        this.applyGoogleLocationMode();
      }
    });
  }

  private applyGoogleLocationMode(): void {
    this.useGoogleLocations = this.locationProvider === 'GOOGLE' && this.googleMapsApiKeyConfigured;
  }

  loadClientCategories(): void {
    this.clientCategoriesLoading = true;
    this.clientCategoryService.list().subscribe({
      next: (response) => {
        this.clientCategories = response.data;
        this.clientCategoriesLoading = false;
      },
      error: () => {
        this.clientCategoriesLoading = false;
        void this.showRetryAlert(
          'Unable to load client categories',
          'Client categories could not be loaded. Please try again.',
          () => this.loadClientCategories()
        );
      }
    });
  }

  clientCategoryName(categoryId: string): string {
    return this.clientCategories.find((category) => category.id === categoryId)?.name
      ?? 'Not available';
  }

  availableClientCategories(): ClientCategory[] {
    return this.clientCategories.filter((category) =>
      category.is_active || category.id === this.customerForm.client_category_id
    );
  }

  get isPropertyCustomer(): boolean {
    return this.selectedPropertyCategoryType !== null;
  }

  private get selectedPropertyCategoryType(): 'APARTMENT' | 'RENTAL' | null {
    const categoryName = this.clientCategoryName(this.customerForm.client_category_id)
      .trim()
      .toLowerCase();
    if (categoryName === 'apartment' || categoryName === 'apartments') return 'APARTMENT';
    if (categoryName === 'rental' || categoryName === 'rentals') return 'RENTAL';
    return null;
  }

  get dealsDirectlyWithTenants(): boolean {
    return this.selectedProperty?.billing_mode === 'TENANT';
  }

  get isCustomerFormPanelOpen(): boolean {
    return this.isCustomPlanPanelOpen || this.isQuickPropertyPanelOpen || this.isQuickCollectionPanelOpen;
  }

  get availableCollectionAreas(): CollectionArea[] {
    return this.collectionAreas.filter((area) =>
      area.status === 'Active' || area.id === this.customerForm.collection_area_id
    );
  }

  get availableCollectionRoutes(): CollectionRoute[] {
    return this.collectionRoutes.filter((route) =>
      route.area_id === this.customerForm.collection_area_id &&
      (route.status === 'Active' || route.id === this.customerForm.collection_route_id)
    );
  }

  loadCollectionSetup(): void {
    this.collectionSetupLoading = true;
    this.collectionService.listAreas().subscribe({
      next: (areaResponse) => {
        this.collectionAreas = areaResponse.data;
        this.collectionService.listRoutes().subscribe({
          next: (routeResponse) => {
            this.collectionRoutes = routeResponse.data;
            this.syncCustomerAreaFromRoute();
            this.collectionSetupLoading = false;
          },
          error: () => this.collectionSetupLoadFailed()
        });
      },
      error: () => this.collectionSetupLoadFailed()
    });
  }

  onCollectionAreaSelection(areaId: string, content: TemplateRef<unknown>): void {
    if (areaId !== this.quickAreaOptionValue) {
      this.customerForm.collection_area_id = areaId || '';
      if (!this.availableCollectionRoutes.some((route) => route.id === this.customerForm.collection_route_id)) {
        this.customerForm.collection_route_id = '';
      }
      return;
    }
    this.customerForm.collection_area_id = '';
    this.customerForm.collection_route_id = '';
    this.quickAreaForm = this.emptyQuickAreaForm();
    this.openQuickCollectionPanel(content);
  }

  onCollectionRouteSelection(routeId: string, content: TemplateRef<unknown>): void {
    if (routeId !== this.quickRouteOptionValue) {
      this.customerForm.collection_route_id = routeId || '';
      return;
    }
    const area = this.selectedCollectionArea();
    if (!area) return;
    this.customerForm.collection_route_id = '';
    this.quickRouteForm = {
      area_id: area.id,
      area_code: area.area_code,
      name: '',
      vehicle_id: null,
      status: 'Active'
    };
    this.openQuickCollectionPanel(content);
  }

  saveQuickArea(offcanvas: { close: (result?: unknown) => void }): void {
    const name = this.quickAreaForm.name.trim();
    if (name.length < 2) return;
    this.isSavingQuickArea = true;
    this.collectionService.createArea({ ...this.quickAreaForm, name }).subscribe({
      next: (response) => {
        this.isSavingQuickArea = false;
        const area = response.data[0];
        if (!area) return;
        this.collectionAreas = [...this.collectionAreas, area]
          .sort((left, right) => left.name.localeCompare(right.name));
        this.customerForm.collection_area_id = area.id;
        this.customerForm.collection_route_id = '';
        offcanvas.close('Created');
        void Swal.fire('Area created', 'The new area was created and selected.', 'success');
      },
      error: (error) => {
        this.isSavingQuickArea = false;
        void Swal.fire('Area could not be created', this.apiErrorMessage(error, 'Check the area details and try again.'), 'error');
      }
    });
  }

  saveQuickRoute(offcanvas: { close: (result?: unknown) => void }): void {
    const area = this.selectedCollectionArea();
    const name = this.quickRouteForm.name.trim();
    if (!area || name.length < 2) return;
    this.isSavingQuickRoute = true;
    const payload: CollectionRoutePayload = {
      area_id: area.id,
      area_code: area.area_code,
      name,
      vehicle_id: null,
      status: 'Active'
    };
    this.collectionService.createRoute(payload).subscribe({
      next: (response) => {
        this.isSavingQuickRoute = false;
        const route = response.data[0];
        if (!route) return;
        this.collectionRoutes = [...this.collectionRoutes, route]
          .sort((left, right) => left.name.localeCompare(right.name));
        this.customerForm.collection_route_id = route.id;
        offcanvas.close('Created');
        void Swal.fire('Route created', 'The new route was created and selected for this customer.', 'success');
      },
      error: (error) => {
        this.isSavingQuickRoute = false;
        void Swal.fire('Route could not be created', this.apiErrorMessage(error, 'Check the route details and try again.'), 'error');
      }
    });
  }

  selectedCollectionArea(): CollectionArea | null {
    return this.collectionAreas.find((area) => area.id === this.customerForm.collection_area_id) ?? null;
  }

  private syncCustomerAreaFromRoute(): void {
    if (!this.customerForm.collection_route_id) return;
    const route = this.collectionRoutes.find((item) => item.id === this.customerForm.collection_route_id);
    this.customerForm.collection_area_id = route?.area_id ?? '';
  }

  private openQuickCollectionPanel(content: TemplateRef<unknown>): void {
    const ref = this.offcanvasService.open(content, {
      position: 'end',
      backdrop: false,
      panelClass: 'custom-subscription-offcanvas'
    });
    this.isQuickCollectionPanelOpen = true;
    ref.closed.subscribe(() => this.isQuickCollectionPanelOpen = false);
    ref.dismissed.subscribe(() => this.isQuickCollectionPanelOpen = false);
  }

  private collectionSetupLoadFailed(): void {
    this.collectionSetupLoading = false;
    void Swal.fire('Collection setup unavailable', 'Areas and routes could not be loaded.', 'warning');
  }

  private apiErrorMessage(error: any, fallback: string): string {
    return error?.error?.detail ?? error?.error?.message ?? fallback;
  }

  get defaultPlanRequired(): boolean {
    return !this.isPropertyCustomer || this.selectedProperty?.billing_mode === 'TENANT';
  }

  get selectedProperty(): PropertyRecord | null {
    return this.properties.find((property) => property.id === this.customerForm.property_id) ?? null;
  }

  get matchingProperties(): PropertyRecord[] {
    const expectedType = this.selectedPropertyCategoryType;
    if (!expectedType) return [];
    return this.properties.filter((property) =>
      property.status === 'Active' && property.property_type === expectedType
    );
  }

  get occupiedRoomCount(): number {
    return this.customerRooms.filter((room) => room.occupancy_status === 'Occupied').length;
  }

  get vacantRoomCount(): number {
    return this.customerRooms.filter((room) => room.occupancy_status === 'Vacant').length;
  }

  get expectedRoomRevenue(): number {
    return this.customerRooms.reduce((total, room) => {
      if (room.occupancy_status !== 'Occupied') {
        return total;
      }
      if (room.price !== null && Number.isFinite(Number(room.price))) {
        return total + Number(room.price);
      }
      const planId = room.subscription_plan_id || this.customerForm.subscription_plan_id;
      const plan = this.subscriptionPlans.find((item) => item.id === planId);
      return total + Number(plan?.amount ?? 0);
    }, 0);
  }

  onClientCategoryChange(categoryId: string): void {
    this.customerForm.client_category_id = categoryId;
    if (!this.isPropertyCustomer) {
      this.customerForm.property_id = '';
      this.customerForm.property_unit_id = '';
      this.customerForm.occupancy_start_date = '';
      this.availablePropertyUnits = [];
      this.customerForm.service_arrangement = null;
      this.customerForm.room_pricing_mode = null;
      this.customerForm.caretaker_name = '';
      this.customerForm.caretaker_phone = '';
      this.customerRooms = [];
      return;
    }
    this.customerForm.property_id = '';
    this.customerForm.property_unit_id = '';
    this.customerForm.occupancy_start_date ||= new Date().toISOString().slice(0, 10);
    this.availablePropertyUnits = [];
    this.customerForm.service_arrangement = null;
    this.customerForm.room_pricing_mode = null;
  }

  loadProperties(selectPropertyId = ''): void {
    this.propertiesLoading = true;
    this.propertyService.list(true).subscribe({
      next: (response) => {
        this.properties = response.data;
        this.propertiesLoading = false;
        if (selectPropertyId && this.properties.some((property) => property.id === selectPropertyId)) {
          this.onPropertyChange(selectPropertyId);
        }
      },
      error: () => {
        this.propertiesLoading = false;
        void Swal.fire({
          title: 'Unable to load properties',
          text: 'Properties could not be loaded. Configure properties before assigning apartment or rental customers.',
          icon: 'error',
          confirmButtonColor: '#405189'
        });
      }
    });
  }

  onPropertyChange(propertyId: string): void {
    this.customerForm.property_id = propertyId;
    this.customerForm.property_unit_id = '';
    this.availablePropertyUnits = [];
    if (!propertyId) return;
    const property = this.properties.find((item) => item.id === propertyId);
    if (property?.location) {
      this.customerForm.location = property.location;
      this.customerForm.latitude = null;
      this.customerForm.longitude = null;
      this.customerForm.place_id = '';
      this.locationError = '';
    }
    this.loadAvailableUnits(propertyId);
  }

  onPropertySelection(propertyId: string, content: TemplateRef<unknown>): void {
    if (propertyId !== this.quickPropertyOptionValue) {
      this.onPropertyChange(propertyId);
      return;
    }

    const propertyType = this.selectedPropertyCategoryType;
    if (!propertyType) return;
    this.customerForm.property_id = '';
    this.customerForm.property_unit_id = '';
    this.availablePropertyUnits = [];
    this.quickPropertyForm = this.emptyQuickPropertyForm(propertyType);
    const offcanvasRef = this.offcanvasService.open(content, {
      position: 'end',
      backdrop: false,
      panelClass: 'custom-subscription-offcanvas'
    });
    this.isQuickPropertyPanelOpen = true;
    offcanvasRef.closed.subscribe(() => this.isQuickPropertyPanelOpen = false);
    offcanvasRef.dismissed.subscribe(() => this.isQuickPropertyPanelOpen = false);
  }

  setQuickPropertyBillingMode(mode: 'OWNER' | 'TENANT'): void {
    this.quickPropertyForm.billing_mode = mode;
    if (mode === 'TENANT') {
      this.quickPropertyForm.owner_customer_id = null;
      this.quickPropertyForm.owner_name = null;
      this.quickPropertyForm.owner_phone_number = null;
      this.quickPropertyForm.owner_email = null;
      this.quickPropertyForm.subscription_plan_id = null;
    }
  }

  addQuickPropertyRoom(): void {
    this.quickPropertyForm.units = [
      ...this.quickPropertyForm.units,
      {
        id: null,
        room_number: `Room ${this.quickPropertyForm.units.length + 1}`,
        is_active: true,
        occupancy_status: 'Vacant'
      }
    ];
  }

  removeQuickPropertyRoom(index: number): void {
    this.quickPropertyForm.units = this.quickPropertyForm.units.filter((_, roomIndex) => roomIndex !== index);
  }

  saveQuickProperty(offcanvas: { close: (result?: unknown) => void }): void {
    const name = this.quickPropertyForm.name.trim();
    const location = this.quickPropertyForm.location.trim();
    const units = this.quickPropertyForm.units.map((unit) => ({
      ...unit,
      room_number: unit.room_number.trim()
    }));
    const roomNumbers = units.map((unit) => unit.room_number.toLowerCase());
    const ownerPhone = this.quickPropertyForm.owner_phone_number?.trim() ?? '';
    const ownerEmail = this.quickPropertyForm.owner_email?.trim() ?? '';

    if (!name || !location || !units.length || units.some((unit) => !unit.room_number)) {
      void Swal.fire({
        title: 'Check required fields',
        text: 'Enter the property name, location, and at least one room number.',
        icon: 'warning',
        confirmButtonColor: '#405189'
      });
      return;
    }
    if (new Set(roomNumbers).size !== roomNumbers.length) {
      void Swal.fire({
        title: 'Duplicate room numbers',
        text: 'Each room number must be unique within the property.',
        icon: 'warning',
        confirmButtonColor: '#405189'
      });
      return;
    }
    if (this.quickPropertyForm.billing_mode === 'OWNER' && (
      !this.quickPropertyForm.owner_name?.trim() ||
      !/^07\d{8}$/.test(ownerPhone) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail) ||
      !this.quickPropertyForm.subscription_plan_id
    )) {
      void Swal.fire({
        title: 'Owner billing details required',
        text: 'Enter the owner name, valid phone number, email, and a subscription plan.',
        icon: 'warning',
        confirmButtonColor: '#405189'
      });
      return;
    }

    const payload: PropertyPayload = {
      ...this.quickPropertyForm,
      name,
      location,
      owner_name: this.quickPropertyForm.owner_name?.trim() || null,
      owner_phone_number: ownerPhone || null,
      owner_email: ownerEmail || null,
      units
    };
    this.isSavingQuickProperty = true;
    this.propertyService.create(payload).subscribe({
      next: (response) => {
        this.isSavingQuickProperty = false;
        const property = response.data[0];
        if (!property) {
          offcanvas.close('Created');
          this.loadProperties();
          void Swal.fire({
            title: 'Property created',
            text: 'Refresh the apartment list and select the new property.',
            icon: 'success',
            confirmButtonColor: '#0ab39c'
          });
          return;
        }
        offcanvas.close('Created');
        this.loadProperties(property.id);
        void Swal.fire({
          title: 'Property created',
          text: `${property.name} was created, selected, and its rooms are ready to choose.`,
          icon: 'success',
          confirmButtonColor: '#0ab39c'
        });
      },
      error: (error: Error) => {
        this.isSavingQuickProperty = false;
        void Swal.fire({
          title: 'Property creation failed',
          text: error.message || 'The property could not be created. Please try again.',
          icon: 'error',
          confirmButtonColor: '#f06548'
        });
      }
    });
  }

  private loadAvailableUnits(propertyId: string, selectedUnitId = ''): void {
    this.propertyUnitsLoading = true;
    this.propertyService.listUnits(
      propertyId,
      true,
      this.editingCustomer?.id
    ).subscribe({
      next: (response) => {
        this.availablePropertyUnits = response.data;
        this.propertyUnitsLoading = false;
        if (selectedUnitId && response.data.some((unit) => unit.id === selectedUnitId)) {
          this.customerForm.property_unit_id = selectedUnitId;
        }
      },
      error: () => {
        this.propertyUnitsLoading = false;
        void Swal.fire({
          title: 'Unable to load rooms',
          text: 'Available rooms could not be loaded for this property.',
          icon: 'error',
          confirmButtonColor: '#405189'
        });
      }
    });
  }

  selectServiceArrangement(arrangement: ServiceArrangement): void {
    this.customerForm.service_arrangement = arrangement;
    if (arrangement === 'LANDLORD') {
      this.customerForm.room_pricing_mode = 'SHARED';
      this.customerRooms = this.customerRooms.map((room) => ({
        ...room,
        subscription_plan_id: '',
        price: null,
        uses_default_pricing: true
      }));
    } else {
      this.customerForm.room_pricing_mode ??= 'SHARED';
    }
  }

  selectRoomPricingMode(mode: RoomPricingMode): void {
    this.customerForm.room_pricing_mode = mode;
    if (mode === 'SHARED') {
      this.customerRooms = this.customerRooms.map((room) => ({
        ...room,
        subscription_plan_id: '',
        price: null,
        uses_default_pricing: true
      }));
    }
  }

  addRoom(): void {
    this.customerRooms = [...this.customerRooms, this.emptyRoom(this.nextRoomNumber())];
  }

  async generateRooms(): Promise<void> {
    const result = await Swal.fire({
      title: 'Generate rooms',
      text: 'Enter the total number of numbered rooms to add.',
      input: 'number',
      inputValue: Math.max(this.customerRooms.length, 1),
      inputAttributes: { min: '1', max: '500', step: '1' },
      showCancelButton: true,
      confirmButtonText: 'Generate',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#0ab39c',
      cancelButtonColor: '#74788d',
      inputValidator: (value) => {
        const count = Number(value);
        return Number.isInteger(count) && count >= 1 && count <= 500
          ? null
          : 'Enter a whole number between 1 and 500.';
      }
    });
    if (!result.isConfirmed) {
      return;
    }

    const count = Number(result.value);
    const existingNames = new Set(
      this.customerRooms.map((room) => room.room_number.trim().toLowerCase())
    );
    const generated = Array.from({ length: count }, (_, index) => `Room ${index + 1}`)
      .filter((roomNumber) => !existingNames.has(roomNumber.toLowerCase()))
      .map((roomNumber) => this.emptyRoom(roomNumber));
    this.customerRooms = [...this.customerRooms, ...generated];

    void Swal.fire({
      title: 'Rooms generated',
      text: generated.length
        ? `${generated.length} room${generated.length === 1 ? '' : 's'} added.`
        : 'All of those rooms already exist.',
      icon: generated.length ? 'success' : 'info',
      confirmButtonColor: '#0ab39c'
    });
  }

  async removeRoom(index: number): Promise<void> {
    const room = this.customerRooms[index];
    const result = await Swal.fire({
      title: 'Remove room?',
      text: `${room.room_number || `Room ${index + 1}`} will be removed when the customer is saved.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Remove room',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#f06548',
      cancelButtonColor: '#74788d',
      reverseButtons: true
    });
    if (result.isConfirmed) {
      this.customerRooms = this.customerRooms.filter((_, roomIndex) => roomIndex !== index);
    }
  }

  onRoomOccupancyChange(room: CustomerRoomForm): void {
    if (room.occupancy_status === 'Vacant') {
      room.occupant_name = '';
      room.phone_number = '';
      room.email = '';
      room.account_status = 'Inactive';
      room.number_of_bags = 0;
      if (this.customerForm.room_pricing_mode === 'PER_ROOM') {
        room.subscription_plan_id = '';
        room.price = null;
      }
    } else {
      room.account_status = 'Active';
    }
  }

  serviceArrangementLabel(customer: Client): string {
    if (customer.service_arrangement === 'LANDLORD') {
      return 'Landlord / Property Manager';
    }
    if (customer.service_arrangement === 'DIRECT_TENANT') {
      return 'Direct Tenant';
    }
    return 'Not applicable';
  }

  roomPlanLabel(room: CustomerRoomForm): string {
    const planId = room.subscription_plan_id || this.customerForm.subscription_plan_id;
    const plan = this.subscriptionPlans.find((item) => item.id === planId);
    return plan ? this.subscriptionPlanLabel(plan) : 'Not assigned';
  }

  selectedRoomPlanLabel(room: CustomerRoomForm, customer: Client): string {
    const planId = room.subscription_plan_id || customer.subscription_plan_id;
    const plan = this.subscriptionPlans.find((item) => item.id === planId);
    return plan ? this.subscriptionPlanLabel(plan) : 'Not assigned';
  }

  customerRoomCount(customer: Client, occupancy: 'Occupied' | 'Vacant'): number {
    return customer.rooms.filter((room) => room.occupancy_status === occupancy).length;
  }

  loadSubscriptionPlans(): void {
    this.subscriptionPlansLoading = true;
    this.subscriptionPlanService.list(true).subscribe({
      next: (response) => {
        this.subscriptionPlans = response.data
          .map((plan) => ({ ...plan, amount: Number(plan.amount) }))
          .sort((first, second) => this.compareSubscriptionPlans(first, second));
        this.subscriptionPlansLoading = false;
      },
      error: () => {
        this.subscriptionPlansLoading = false;
        void this.showRetryAlert(
          'Unable to load subscription plans',
          'Subscription plans could not be loaded. Please try again.',
          () => this.loadSubscriptionPlans()
        );
      }
    });
  }

  subscriptionPlanLabel(plan: SubscriptionPlan): string {
    return `${plan.duration} — ${plan.pickup_frequency} — UGX ${Number(plan.amount).toLocaleString()}`;
  }

  onSubscriptionPlanSelection(
    planId: string,
    content: TemplateRef<unknown>
  ): void {
    if (planId !== this.customPlanOptionValue) {
      this.customerForm.subscription_plan_id = planId;
      return;
    }

    this.customPlanForm = this.emptyCustomPlanForm();
    const offcanvasRef = this.offcanvasService.open(content, {
      position: 'end',
      backdrop: false,
      panelClass: 'custom-subscription-offcanvas'
    });
    this.isCustomPlanPanelOpen = true;
    offcanvasRef.closed.subscribe(() => this.isCustomPlanPanelOpen = false);
    offcanvasRef.dismissed.subscribe(() => this.isCustomPlanPanelOpen = false);
  }

  saveCustomSubscription(offcanvas: { close: (result?: unknown) => void }): void {
    const duration = this.customPlanForm.duration.trim();
    const pickupFrequency = this.customPlanForm.pickup_frequency.trim();
    const amount = Number(this.customPlanForm.amount);
    if (duration.length < 2 || pickupFrequency.length < 2 || !Number.isFinite(amount) || amount < 0) {
      return;
    }

    const payload: SubscriptionPlanPayload = {
      duration,
      pickup_frequency: pickupFrequency,
      amount,
      notes: this.customPlanForm.notes?.trim() || null,
      is_custom: true,
      is_active: true
    };
    this.isSavingCustomPlan = true;
    this.subscriptionPlanService.create(payload).subscribe({
      next: (response) => {
        this.isSavingCustomPlan = false;
        const createdPlan = response.data[0];
        if (!createdPlan) {
          offcanvas.close('Created');
          this.loadSubscriptionPlans();
          void Swal.fire({
            title: 'Plan created, but not selected',
            text: 'Reload the subscription plans and select the new plan.',
            icon: 'warning',
            confirmButtonColor: '#405189'
          });
          return;
        }

        const normalizedPlan = { ...createdPlan, amount: Number(createdPlan.amount) };
        this.subscriptionPlans = [...this.subscriptionPlans, normalizedPlan]
          .sort((first, second) => this.compareSubscriptionPlans(first, second));
        this.customerForm.subscription_plan_id = normalizedPlan.id;
        offcanvas.close('Created');
        void Swal.fire({
          title: 'Custom subscription created',
          text: 'The new plan was created and selected for this client.',
          icon: 'success',
          confirmButtonColor: '#0ab39c'
        });
      },
      error: (error: Error) => {
        this.isSavingCustomPlan = false;
        void Swal.fire({
          title: 'Creation failed',
          text: error.message || 'The custom subscription could not be created. Please try again.',
          icon: 'error',
          confirmButtonColor: '#f06548'
        });
      }
    });
  }

  get filteredCustomers(): Client[] {
    const term = this.searchTerm.trim().toLowerCase();

    const filtered = !term ? this.customers : this.customers.filter((customer) =>
      [
        customer.customer_id,
        customer.name,
        customer.phone_no,
        customer.email,
        customer.location,
        customer.property_name,
        customer.room_number,
        this.customerAreaName(customer),
        this.customerRouteName(customer),
        this.clientCategoryName(customer.client_category_id),
        customer.status
      ]
        .some((value) => value.toLowerCase().includes(term))
    );
    return [...filtered].sort((left, right) => this.compareCustomerValues(this.sortValue(left), this.sortValue(right)));
  }

  customerAreaName(customer: Client): string {
    const route = this.collectionRoutes.find((item) => item.id === customer.collection_route_id);
    return route?.area_name || route?.area_code || 'Not assigned';
  }

  customerRouteName(customer: Client): string {
    const route = this.collectionRoutes.find((item) => item.id === customer.collection_route_id);
    return route ? `${route.route_code} — ${route.name}` : 'Not assigned';
  }

  get paginatedCustomers(): Client[] {
    const start = (this.page - 1) * this.pageSize;
    return this.filteredCustomers.slice(start, start + this.pageSize);
  }

  get firstVisibleCustomer(): number {
    return this.filteredCustomers.length ? (this.page - 1) * this.pageSize + 1 : 0;
  }

  get lastVisibleCustomer(): number {
    return Math.min(this.page * this.pageSize, this.filteredCustomers.length);
  }

  searchCustomers(): void {
    this.page = 1;
  }

  sortBy(column: CustomerSortColumn): void {
    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = column;
      this.sortDirection = 'asc';
    }
    this.page = 1;
  }

  sortIcon(column: CustomerSortColumn): string {
    return this.sortColumn !== column ? 'ri-expand-up-down-line' : this.sortDirection === 'asc' ? 'ri-arrow-up-line' : 'ri-arrow-down-line';
  }

  private sortValue(customer: Client): unknown {
    return this.sortColumn === 'category' ? this.clientCategoryName(customer.client_category_id) : customer[this.sortColumn];
  }

  private compareCustomerValues(left: unknown, right: unknown): number {
    const comparison = String(left ?? '').localeCompare(String(right ?? ''), undefined, { numeric: true, sensitivity: 'base' });
    return this.sortDirection === 'asc' ? comparison : -comparison;
  }

  loadCustomers(): void {
    this.isLoading = true;

    this.customerService.list().subscribe({
        next: (response) => {
          this.customers = response.data.map((customer) => this.mapApiCustomer(customer));
          this.page = 1;
          this.isLoading = false;
        },
        error: () => {
          this.isLoading = false;
          void this.showRetryAlert(
            'Unable to load customers',
            'Customers could not be loaded. Please try again.',
            () => this.loadCustomers()
          );
        }
      });
  }

  openAddCustomer(content: TemplateRef<unknown>): void {
    this.editingCustomer = null;
    this.customerForm = this.emptyForm();
    this.customerRooms = [];
    this.selectedAttachment = null;
    this.attachmentError = '';
    this.isAttachmentDragActive = false;
    this.locationError = '';
    this.applyGoogleLocationMode();
    this.openCustomerModal(content);
  }

  openCustomerDetails(content: TemplateRef<unknown>, customer: Client): void {
    this.selectedCustomer = customer;
    this.modalService.open(content, { centered: true, size: 'xl', scrollable: true });
  }

  openCustomerQrCode(content: TemplateRef<unknown>, customer: Client): void {
    this.selectedQrCustomer = customer;
    this.customerQrCodeDataUrl = '';
    this.isGeneratingCustomerQr = true;
    this.modalService.open(content, { centered: true, size: 'sm' });
    void this.generateCustomerQrCode(customer.customer_id);
  }

  downloadCustomerQrCode(): void {
    if (!this.selectedQrCustomer || !this.customerQrCodeDataUrl) return;
    const link = document.createElement('a');
    link.href = this.customerQrCodeDataUrl;
    link.download = `${this.selectedQrCustomer.customer_id}-qr-code.png`;
    link.click();
  }

  printCustomerQrCode(): void {
    if (!this.selectedQrCustomer || !this.customerQrCodeDataUrl) return;
    const printWindow = window.open('', '_blank', 'width=520,height=620');
    if (!printWindow) {
      void Swal.fire({
        title: 'Unable to print QR code',
        text: 'Allow pop-ups for this site, then try again.',
        icon: 'warning',
        confirmButtonColor: '#405189'
      });
      return;
    }
    const customerName = this.escapeHtml(this.selectedQrCustomer.name);
    const customerCode = this.escapeHtml(this.selectedQrCustomer.customer_id);
    printWindow.document.write(`<!doctype html><html><head><title>${customerCode} QR Code</title><style>body{font-family:Arial,sans-serif;text-align:center;padding:40px;color:#212529}img{width:320px;height:320px}h2{margin-bottom:4px}p{font-size:20px;font-weight:700;margin-top:8px}@media print{body{padding:0}}</style></head><body><h2>${customerName}</h2><p>${customerCode}</p><img src="${this.customerQrCodeDataUrl}" alt="QR code for ${customerCode}"></body></html>`);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => printWindow.print(), 250);
  }

  async printAllCustomerQrCodes(): Promise<void> {
    if (!this.customers.length) {
      void Swal.fire({
        title: 'No customer QR codes',
        text: 'There are no customers available to print.',
        icon: 'info',
        confirmButtonColor: '#405189'
      });
      return;
    }

    const printWindow = window.open('', '_blank', 'width=1000,height=800');
    if (!printWindow) {
      void Swal.fire({
        title: 'Unable to print QR codes',
        text: 'Allow pop-ups for this site, then try again.',
        icon: 'warning',
        confirmButtonColor: '#405189'
      });
      return;
    }

    printWindow.document.write('<!doctype html><html><head><title>Customer QR Codes</title></head><body style="font-family:Arial,sans-serif;text-align:center;padding:40px"><h2>Generating customer QR codes...</h2></body></html>');
    printWindow.document.close();

    try {
      const qrCodes = await Promise.all(this.customers.map(async (customer) => ({
        customer,
        dataUrl: await QRCode.toDataURL(customer.customer_id, {
          errorCorrectionLevel: 'H',
          margin: 1,
          width: 320,
          color: { dark: '#000000', light: '#ffffff' }
        })
      })));
      const pages = Array.from(
        { length: Math.ceil(qrCodes.length / 6) },
        (_, pageIndex) => qrCodes.slice(pageIndex * 6, pageIndex * 6 + 6)
      );
      const pageMarkup = pages.map((page, pageIndex) => `
        <section class="qr-page${pageIndex === pages.length - 1 ? ' last-page' : ''}">
          ${page.map(({ customer, dataUrl }) => `
            <article class="qr-label">
              <img src="${dataUrl}" alt="QR code for ${this.escapeHtml(customer.customer_id)}">
              <div class="customer-code">${this.escapeHtml(customer.customer_id)}</div>
            </article>
          `).join('')}
        </section>
      `).join('');

      printWindow.document.open();
      printWindow.document.write(`<!doctype html>
        <html>
          <head>
            <title>Customer QR Codes</title>
            <style>
              @page { size: A4 portrait; margin: 10mm; }
              * { box-sizing: border-box; }
              html, body { margin: 0; padding: 0; color: #111827; font-family: Arial, sans-serif; }
              .qr-page { width: 190mm; height: 255mm; display: grid; grid-template-columns: repeat(2, 1fr); grid-template-rows: repeat(3, 80mm); align-content: start; gap: 4mm; overflow: hidden; break-inside: avoid; page-break-inside: avoid; break-after: page; page-break-after: always; }
              .qr-page.last-page { break-after: auto; page-break-after: auto; }
              .qr-label { display: flex; min-width: 0; height: 80mm; align-items: center; justify-content: center; flex-direction: column; overflow: hidden; padding: 4mm; border: 1px dashed #9ca3af; border-radius: 3mm; break-inside: avoid; page-break-inside: avoid; text-align: center; }
              .qr-label img { width: 46mm; height: 46mm; max-width: 100%; object-fit: contain; }
              .customer-code { margin-top: 3mm; color: #166534; font-size: 14pt; font-weight: 700; letter-spacing: .5px; }
              @media screen { body { width: 210mm; margin: 0 auto; padding: 10mm; background: #e5e7eb; } .qr-page { margin-bottom: 10mm; background: #fff; box-shadow: 0 2px 12px rgba(0,0,0,.12); } }
              @media print { .qr-page { margin: 0; } }
            </style>
          </head>
          <body>${pageMarkup}</body>
        </html>`);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => printWindow.print(), 500);
    } catch {
      printWindow.close();
      void Swal.fire({
        title: 'QR-code PDF preparation failed',
        text: 'The customer QR codes could not be prepared. Please try again.',
        icon: 'error',
        confirmButtonColor: '#f06548'
      });
    }
  }

  private async generateCustomerQrCode(customerCode: string): Promise<void> {
    try {
      this.customerQrCodeDataUrl = await QRCode.toDataURL(customerCode, {
        errorCorrectionLevel: 'H',
        margin: 2,
        width: 360,
        color: { dark: '#000000', light: '#ffffff' }
      });
    } catch {
      void Swal.fire({
        title: 'QR code generation failed',
        text: 'The customer QR code could not be generated. Please try again.',
        icon: 'error',
        confirmButtonColor: '#f06548'
      });
    } finally {
      this.isGeneratingCustomerQr = false;
    }
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>'"]/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    })[character]!);
  }

  selectedCustomerPlanLabel(customer: Client): string {
    const plan = this.subscriptionPlans.find((item) => item.id === customer.subscription_plan_id);
    return plan ? this.subscriptionPlanLabel(plan) : 'Not available';
  }

  openEditCustomer(content: TemplateRef<unknown>, customer: Client): void {
    this.editingCustomer = customer;
    this.selectedAttachment = null;
    this.attachmentError = '';
    this.isAttachmentDragActive = false;
    this.customerForm = {
      name: customer.name,
      phone_no: customer.phone_no,
      email: customer.email,
      location: customer.location,
      latitude: customer.latitude,
      longitude: customer.longitude,
      place_id: customer.place_id,
      number_of_bags: customer.number_of_bags,
      notes: customer.notes,
      property_id: customer.property_id,
      property_unit_id: customer.property_unit_id,
      occupancy_start_date: customer.occupancy_start_date,
      client_category_id: customer.client_category_id,
      subscription_plan_id: customer.subscription_plan_id,
      service_arrangement: customer.service_arrangement,
      room_pricing_mode: customer.room_pricing_mode,
      caretaker_name: customer.caretaker_name,
      caretaker_phone: customer.caretaker_phone,
      collection_route_id: customer.collection_route_id,
      collection_area_id: '',
      status: customer.status
    };
    this.syncCustomerAreaFromRoute();
    this.customerRooms = customer.rooms.map((room) => ({ ...room }));
    this.availablePropertyUnits = [];
    if (customer.property_id) {
      this.loadAvailableUnits(customer.property_id, customer.property_unit_id);
    }
    this.locationError = '';
    this.applyGoogleLocationMode();
    this.openCustomerModal(content);
  }

  private openCustomerModal(content: TemplateRef<unknown>): void {
    const modalRef: NgbModalRef = this.modalService.open(content, {
      centered: true,
      size: 'xl',
      scrollable: true,
      backdrop: 'static'
    });
    modalRef.shown.subscribe(() => {
      if (this.useGoogleLocations) {
        void this.initializeLocationAutocomplete();
      }
    });
  }

  private async initializeLocationAutocomplete(): Promise<void> {
    const container = this.locationAutocompleteContainer?.nativeElement;
    if (!container || container.childElementCount) {
      return;
    }

    try {
      await this.loadGoogleMapsScript();
      // The installed Google typings lag behind the new web-component API.
      const placesLibrary = await google.maps.importLibrary('places') as any;
      const autocomplete = new placesLibrary.PlaceAutocompleteElement({
        includedRegionCodes: ['ug']
      });

      autocomplete.style.width = '100%';
      autocomplete.addEventListener('gmp-select', async (event: Event) => {
        const prediction = (event as any).placePrediction;
        const place = prediction.toPlace();
        await place.fetchFields({ fields: ['id', 'formattedAddress', 'location'] });

        this.customerForm.location = place.formattedAddress ?? prediction.text.toString();
        this.customerForm.latitude = place.location?.lat() ?? null;
        this.customerForm.longitude = place.location?.lng() ?? null;
        this.customerForm.place_id = place.id ?? '';
        this.locationError = '';
      });

      container.appendChild(autocomplete);
    } catch {
      this.locationError = 'Google locations could not be loaded. Check the Maps API key and enabled APIs.';
      this.useGoogleLocations = false;
      void Swal.fire({
        title: 'Google locations unavailable',
        text: 'Google locations could not be loaded. You can enter the location manually.',
        icon: 'warning',
        confirmButtonColor: '#405189'
      });
    }
  }

  onManualLocationChanged(): void {
    this.customerForm.latitude = null;
    this.customerForm.longitude = null;
    this.customerForm.place_id = '';
  }

  async useCurrentLocation(): Promise<void> {
    if (!navigator.geolocation) {
      this.locationError = 'This browser does not support current-location access.';
      return;
    }
    this.isGettingCurrentLocation = true;
    this.locationError = '';
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 60000
        })
      );
      await this.loadGoogleMapsScript();
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      const result = await new google.maps.Geocoder().geocode({ location: { lat: latitude, lng: longitude } });
      const place = result.results[0];
      if (!place?.formatted_address) {
        throw new Error('No address found for your current position.');
      }
      this.customerForm.location = place.formatted_address;
      this.customerForm.latitude = latitude;
      this.customerForm.longitude = longitude;
      this.customerForm.place_id = place.place_id ?? '';
    } catch {
      this.locationError = 'Location permission was denied or an address could not be found for your current position.';
    } finally {
      this.isGettingCurrentLocation = false;
    }
  }


  private loadGoogleMapsScript(): Promise<void> {
    console.info('Environment key:', environment.googleMapsApiKey);
    console.info('Google Maps already loaded:', typeof google !== 'undefined' && Boolean(google.maps));

    if (typeof google !== 'undefined' && Boolean(google.maps)) {
      return Promise.resolve();
    }

    const existingScript = document.querySelector<HTMLScriptElement>('script[data-google-maps-loader]');
    if (existingScript) {
      return new Promise((resolve, reject) => {
        existingScript.addEventListener('load', () => resolve(), { once: true });
        existingScript.addEventListener('error', () => reject(new Error('Google Maps failed to load.')), { once: true });
      });
    }

    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.dataset['googleMapsLoader'] = 'true';
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(environment.googleMapsApiKey)}&loading=async&libraries=places&v=weekly`;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Google Maps failed to load.'));
      document.head.appendChild(script);

    });
  }

  onAttachmentSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) {
      return;
    }

    this.validateAttachment(file, () => input.value = '');
  }

  onAttachmentDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isAttachmentDragActive = true;
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
  }

  onAttachmentDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isAttachmentDragActive = false;
  }

  onAttachmentDropped(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isAttachmentDragActive = false;

    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.validateAttachment(file);
    }
  }

  removeAttachment(input: HTMLInputElement): void {
    this.selectedAttachment = null;
    this.attachmentError = '';
    this.isAttachmentDragActive = false;
    input.value = '';
  }

  private validateAttachment(file: File, clearInput: () => void = () => undefined): void {
    this.attachmentError = '';

    if (file.type !== 'application/pdf' || !file.name.toLowerCase().endsWith('.pdf')) {
      this.selectedAttachment = null;
      this.attachmentError = 'Only PDF files are allowed.';
      clearInput();
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      this.selectedAttachment = null;
      this.attachmentError = 'The PDF must not exceed 5 MB.';
      clearInput();
      return;
    }

    this.selectedAttachment = file;
  }

  saveCustomer(): void {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const numberOfBags = Number(this.customerForm.number_of_bags ?? 0);

    if (!this.isPropertyCustomer && !this.customerForm.location.trim()) {
      void Swal.fire({
        title: 'Location required',
        text: this.useGoogleLocations
          ? 'Type the location and select one of the Google location suggestions.'
          : 'Enter the customer location.',
        icon: 'warning',
        confirmButtonColor: '#405189'
      });
      return;
    }

    if (this.useGoogleLocations && !this.isPropertyCustomer && (
      this.customerForm.latitude === null ||
      this.customerForm.longitude === null ||
      !this.customerForm.place_id
    )) {
      void Swal.fire({
        title: 'Confirm the location',
        text: 'Select the location from the Google suggestions before adding the customer.',
        icon: 'warning',
        confirmButtonColor: '#405189'
      });
      return;
    }

    const isInvalid =
      this.customerForm.name.trim().length < 2 ||
      (this.customerForm.phone_no.trim() && !/^07\d{8}$/.test(this.customerForm.phone_no.trim())) ||
      (this.customerForm.email.trim() && !emailPattern.test(this.customerForm.email.trim())) ||
      !this.customerForm.client_category_id.trim() ||
      (this.defaultPlanRequired && !this.customerForm.subscription_plan_id.trim()) ||
      !Number.isInteger(numberOfBags) ||
      numberOfBags < 0 ||
      !this.customerForm.status;

    if (isInvalid || this.attachmentError) {
      void Swal.fire({
        title: 'Check required fields',
        text: 'Complete the required customer fields and correct any highlighted values.',
        icon: 'warning',
        confirmButtonColor: '#405189'
      });
      return;
    }

    const selectedPlan = this.customerForm.subscription_plan_id
      ? this.subscriptionPlans.find((plan) => plan.id === this.customerForm.subscription_plan_id)
      : null;
    if (this.defaultPlanRequired && !selectedPlan) {
      void Swal.fire({
        title: 'Invalid subscription plan',
        text: 'Select a valid subscription plan before saving the customer.',
        icon: 'warning',
        confirmButtonColor: '#405189'
      });
      return;
    }

    const selectedCategory = this.clientCategories.find(
      (category) => category.id === this.customerForm.client_category_id
    );
    if (!selectedCategory) {
      void Swal.fire({
        title: 'Invalid client category',
        text: 'Select a valid client category before saving the customer.',
        icon: 'warning',
        confirmButtonColor: '#405189'
      });
      return;
    }

    if (this.isPropertyCustomer) {
      if (!this.customerForm.property_id || !this.customerForm.property_unit_id) {
        void Swal.fire({
          title: 'Property and room required',
          text: 'Select the configured property and an available room number.',
          icon: 'warning',
          confirmButtonColor: '#405189'
        });
        return;
      }
      if (!this.selectedProperty) {
        void Swal.fire({
          title: 'Invalid property',
          text: 'Select an active property matching this client category.',
          icon: 'warning',
          confirmButtonColor: '#405189'
        });
        return;
      }
    }

    const payload: CustomerPayload = {
      name: this.customerForm.name.trim(),
      phone_no: this.customerForm.phone_no.trim(),
      email: this.customerForm.email.trim(),
      location: this.customerForm.location.trim(),
      latitude: this.customerForm.latitude,
      longitude: this.customerForm.longitude,
      place_id: this.customerForm.place_id || null,
      number_of_bags: numberOfBags,
      notes: this.customerForm.notes.trim() || null,
      agreed_price: null,
      property_id: this.isPropertyCustomer ? this.customerForm.property_id : null,
      property_unit_id: this.isPropertyCustomer ? this.customerForm.property_unit_id : null,
      occupancy_start_date: this.isPropertyCustomer
        ? this.customerForm.occupancy_start_date || null
        : null,
      client_category_id: selectedCategory.id,
      subscription_plan_id: selectedPlan?.id ?? null,
      service_arrangement: null,
      room_pricing_mode: null,
      caretaker_name: null,
      caretaker_phone: null,
      rooms: [],
      collection_route_id: this.customerForm.collection_route_id || null,
      status: this.customerForm.status
    };
    this.isSaving = true;
    const wasEditing = Boolean(this.editingCustomer);
    const request = this.editingCustomer
      ? this.customerService.update(this.editingCustomer.id, payload)
      : this.customerService.create(payload);
    request.subscribe({
      next: () => {
        this.isSaving = false;
        this.modalService.dismissAll();
        this.loadCustomers();
        void Swal.fire({
          title: wasEditing ? 'Customer updated' : 'Customer created',
          text: wasEditing
            ? 'The customer details were updated successfully.'
            : 'The customer was created successfully.',
          icon: 'success',
          confirmButtonColor: '#0ab39c'
        });
      },
      error: (error: Error) => {
        this.isSaving = false;
        void Swal.fire({
          title: wasEditing ? 'Update failed' : 'Creation failed',
          text: error.message || 'The customer could not be saved. Please try again.',
          icon: 'error',
          confirmButtonColor: '#f06548'
        });
      }
    });
  }

  private validateRooms(): string | null {
    const roomNumbers = new Set<string>();
    for (let index = 0; index < this.customerRooms.length; index += 1) {
      const room = this.customerRooms[index];
      const label = room.room_number.trim() || `Room ${index + 1}`;
      const normalizedRoomNumber = room.room_number.trim().toLowerCase();
      if (!normalizedRoomNumber) {
        return `Enter a room number for room row ${index + 1}.`;
      }
      if (roomNumbers.has(normalizedRoomNumber)) {
        return `${label} is duplicated. Every room number must be unique.`;
      }
      roomNumbers.add(normalizedRoomNumber);

      const bags = Number(room.number_of_bags ?? 0);
      if (!Number.isInteger(bags) || bags < 0) {
        return `${label} must have a whole number of bags equal to zero or greater.`;
      }

      if (room.occupancy_status === 'Occupied' && room.occupant_name.trim().length < 2) {
        return `Enter the occupant name for ${label}.`;
      }

      if (this.dealsDirectlyWithTenants && room.occupancy_status === 'Occupied') {
        if (!/^07\d{8}$/.test(room.phone_number.trim())) {
          return `Enter a valid 10-digit tenant phone number starting with 07 for ${label}.`;
        }
        if (this.customerForm.room_pricing_mode === 'PER_ROOM') {
          const roomPlan = this.subscriptionPlans.find(
            (plan) => plan.id === room.subscription_plan_id
          );
          if (!roomPlan) {
            return `Select a subscription plan for ${label}.`;
          }
        }
      }
    }
    return null;
  }

  private roomPayload(room: CustomerRoomForm): ApiCustomerRoom {
    const perRoomPricing = this.dealsDirectlyWithTenants
      && this.customerForm.room_pricing_mode === 'PER_ROOM';
    return {
      id: room.id,
      occupant_customer_id: room.occupant_customer_id,
      room_number: room.room_number.trim(),
      occupancy_status: room.occupancy_status,
      occupant_name: room.occupant_name.trim() || null,
      phone_number: room.phone_number.trim() || null,
      email: room.email.trim() || null,
      subscription_plan_id: perRoomPricing && room.occupancy_status === 'Occupied'
        ? room.subscription_plan_id || null
        : null,
      price: perRoomPricing && room.occupancy_status === 'Occupied' && room.price !== null
        ? Number(room.price)
        : null,
      number_of_bags: Number(room.number_of_bags ?? 0),
      uses_default_pricing: !perRoomPricing,
      account_status: room.occupancy_status === 'Occupied' ? room.account_status : 'Inactive'
    };
  }

  async deleteCustomer(customer: Client): Promise<void> {
    const confirmation = await Swal.fire({
      title: 'Delete customer?',
      text: `${customer.name} will be permanently deleted. This action cannot be undone.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, delete it',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#f06548',
      cancelButtonColor: '#74788d',
      reverseButtons: true,
      focusCancel: true
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    this.customerService.delete(customer.id).subscribe({
      next: () => {
        this.loadCustomers();
        void Swal.fire({
          title: 'Customer deleted',
          text: `${customer.name} was deleted successfully.`,
          icon: 'success',
          confirmButtonColor: '#0ab39c'
        });
      },
      error: () => {
        void Swal.fire({
          title: 'Delete failed',
          text: 'The customer could not be deleted. Please try again.',
          icon: 'error',
          confirmButtonColor: '#f06548'
        });
      }
    });
  }

  async deactivateCustomer(customer: Client): Promise<void> {
    const confirmation = await Swal.fire({
      title: 'Deactivate customer?',
      text: `${customer.name} will no longer be active.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Deactivate',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#f7b84b',
      cancelButtonColor: '#74788d',
      reverseButtons: true
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    this.customerService.update(customer.id, this.customerPayload(customer, 'Inactive')).subscribe({
      next: () => {
        this.loadCustomers();
        void Swal.fire({
          title: 'Customer deactivated',
          text: `${customer.name} was deactivated successfully.`,
          icon: 'success',
          confirmButtonColor: '#0ab39c'
        });
      },
      error: () => {
        void Swal.fire({
          title: 'Deactivation failed',
          text: 'The customer could not be deactivated. Please try again.',
          icon: 'error',
          confirmButtonColor: '#f06548'
        });
      }
    });
  }

  private customerPayload(customer: Client, status: 'Active' | 'Inactive'): CustomerPayload {
    return {
      name: customer.name,
      phone_no: customer.phone_no,
      email: customer.email,
      location: customer.location,
      latitude: customer.latitude,
      longitude: customer.longitude,
      place_id: customer.place_id || null,
      number_of_bags: customer.number_of_bags,
      notes: customer.notes.trim() || null,
      agreed_price: customer.agreed_price,
      property_id: customer.property_id || null,
      property_unit_id: customer.property_unit_id || null,
      occupancy_start_date: customer.occupancy_start_date || null,
      client_category_id: customer.client_category_id,
      subscription_plan_id: customer.subscription_plan_id || null,
      service_arrangement: customer.service_arrangement,
      room_pricing_mode: customer.room_pricing_mode,
      caretaker_name: customer.caretaker_name || null,
      caretaker_phone: customer.caretaker_phone || null,
      rooms: customer.rooms.map((room) => ({
        id: room.id,
        occupant_customer_id: room.occupant_customer_id,
        room_number: room.room_number,
        occupancy_status: room.occupancy_status,
        occupant_name: room.occupant_name || null,
        phone_number: room.phone_number || null,
        email: room.email || null,
        subscription_plan_id: room.subscription_plan_id || null,
        price: room.price,
        number_of_bags: room.number_of_bags,
        uses_default_pricing: room.uses_default_pricing,
        account_status: room.account_status
      })),
      collection_route_id: customer.collection_route_id || null,
      status
    };
  }

  private async showRetryAlert(title: string, text: string, retry: () => void): Promise<void> {
    const result = await Swal.fire({
      title,
      text,
      icon: 'error',
      showCancelButton: true,
      confirmButtonText: 'Retry',
      cancelButtonText: 'Close',
      confirmButtonColor: '#405189',
      cancelButtonColor: '#74788d'
    });
    if (result.isConfirmed) {
      retry();
    }
  }

  private compareSubscriptionPlans(first: SubscriptionPlan, second: SubscriptionPlan): number {
    const durationOrder = [
      ...SUBSCRIPTION_DURATION_OPTIONS,
      '1 Month',
      '3 Months',
      '6 Months',
      '12 Months'
    ];
    const frequencyOrder: string[] = [...PICKUP_FREQUENCY_OPTIONS];
    const firstDuration = durationOrder.indexOf(first.duration);
    const secondDuration = durationOrder.indexOf(second.duration);
    const durationComparison = (firstDuration < 0 ? durationOrder.length : firstDuration)
      - (secondDuration < 0 ? durationOrder.length : secondDuration);
    if (durationComparison !== 0) {
      return durationComparison;
    }
    const firstFrequency = frequencyOrder.indexOf(first.pickup_frequency);
    const secondFrequency = frequencyOrder.indexOf(second.pickup_frequency);
    return (firstFrequency < 0 ? frequencyOrder.length : firstFrequency)
      - (secondFrequency < 0 ? frequencyOrder.length : secondFrequency);
  }

  openAddRoute(content: TemplateRef<unknown>, customer: Client): void { this.routeCustomer = customer; this.selectedRouteId = ''; this.modalService.open(content, { centered: true }); }
  saveCustomerRoute(modal: { close: () => void }): void { if (!this.routeCustomer || !this.selectedRouteId) return; this.customerService.assignRoute(this.routeCustomer.id, this.selectedRouteId).subscribe({ next: () => { modal.close(); void Swal.fire('Route assigned', 'Customer route assigned successfully.', 'success'); }, error: error => void Swal.fire('Save failed', error?.error?.message ?? 'The route could not be assigned.', 'error') }); }

  private mapApiCustomer(customer: ApiCustomer): Client {
    return {
      id: customer.id,
      customer_id: `CUST-${String(customer.id).padStart(4, '0')}`,
      name: customer.name,
      phone_no: customer.phone_no ?? '',
      email: customer.email ?? '',
      location: customer.location,
      latitude: customer.latitude,
      longitude: customer.longitude,
      place_id: customer.place_id ?? '',
      number_of_bags: Number(customer.number_of_bags ?? 0),
      notes: customer.notes ?? '',
      customer_type: customer.customer_type ?? 'STANDARD',
      agreed_price: customer.agreed_price === null ? null : Number(customer.agreed_price),
      property_id: customer.property_id ?? '',
      property_name: customer.property_name ?? '',
      property_billing_mode: customer.property_billing_mode ?? null,
      property_unit_id: customer.property_unit_id ?? '',
      occupancy_start_date: customer.occupancy_start_date ?? '',
      client_category_id: customer.client_category_id ?? '',
      subscription_plan_id: customer.subscription_plan_id ?? '',
      service_arrangement: customer.service_arrangement ?? null,
      room_pricing_mode: customer.room_pricing_mode ?? null,
      caretaker_name: customer.caretaker_name ?? '',
      caretaker_phone: customer.caretaker_phone ?? '',
      property_customer_id: customer.property_customer_id ?? null,
      room_id: customer.room_id ?? '',
      room_number: customer.room_number ?? '',
      rooms: (customer.rooms ?? []).map((room) => ({
        id: room.id,
        occupant_customer_id: room.occupant_customer_id ?? null,
        room_number: room.room_number,
        occupancy_status: room.occupancy_status,
        occupant_name: room.occupant_name ?? '',
        phone_number: room.phone_number ?? '',
        email: room.email ?? '',
        subscription_plan_id: room.subscription_plan_id ?? '',
        price: room.price === null ? null : Number(room.price),
        number_of_bags: Number(room.number_of_bags ?? 0),
        uses_default_pricing: room.uses_default_pricing,
        account_status: room.account_status
      })),
      collection_route_id: customer.collection_route_id ?? '',
      status: customer.status,
      date_added: customer.date_entered
    };
  }

  private emptyForm(): CustomerForm {
    return {
      name: '',
      phone_no: '',
      email: '',
      location: '',
      latitude: null,
      longitude: null,
      place_id: '',
      number_of_bags: 0,
      notes: '',
      property_id: '',
      property_unit_id: '',
      occupancy_start_date: '',
      client_category_id: '',
      subscription_plan_id: '',
      service_arrangement: null,
      room_pricing_mode: null,
      caretaker_name: '',
      caretaker_phone: '',
      collection_area_id: '',
      collection_route_id: '',
      status: 'Active'
    };
  }

  private emptyQuickAreaForm(): CollectionAreaPayload {
    return {
      area_code: null,
      name: '',
      description: null,
      location: null,
      latitude: null,
      longitude: null,
      place_id: null,
      service_model: 'DIRECT',
      contracting_organisation_id: null,
      status: 'Active'
    };
  }

  private emptyQuickRouteForm(): CollectionRoutePayload {
    return { area_id: '', area_code: '', name: '', vehicle_id: null, status: 'Active' };
  }

  private emptyQuickPropertyForm(propertyType: 'APARTMENT' | 'RENTAL'): PropertyPayload {
    return {
      name: '',
      property_type: propertyType,
      billing_mode: 'TENANT',
      owner_customer_id: null,
      owner_name: null,
      owner_phone_number: null,
      owner_email: null,
      subscription_plan_id: null,
      location: '',
      status: 'Active',
      units: [{ id: null, room_number: 'Room 1', is_active: true, occupancy_status: 'Vacant' }]
    };
  }

  private emptyRoom(roomNumber = ''): CustomerRoomForm {
    return {
      id: null,
      occupant_customer_id: null,
      room_number: roomNumber,
      occupancy_status: 'Vacant',
      occupant_name: '',
      phone_number: '',
      email: '',
      subscription_plan_id: '',
      price: null,
      number_of_bags: 0,
      uses_default_pricing: true,
      account_status: 'Inactive'
    };
  }

  private nextRoomNumber(): string {
    let number = this.customerRooms.length + 1;
    const existing = new Set(
      this.customerRooms.map((room) => room.room_number.trim().toLowerCase())
    );
    while (existing.has(`room ${number}`)) {
      number += 1;
    }
    return `Room ${number}`;
  }

  private emptyCustomPlanForm(): SubscriptionPlanPayload {
    return {
      duration: SUBSCRIPTION_DURATION_OPTIONS[0],
      pickup_frequency: PICKUP_FREQUENCY_OPTIONS[0],
      amount: 0,
      notes: null,
      is_custom: true,
      is_active: true
    };
  }
}
