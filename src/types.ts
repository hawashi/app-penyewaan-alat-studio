import type { Timestamp } from 'firebase/firestore';

export type EquipmentCategory =
  | 'Kamera'
  | 'Lensa'
  | 'Stabilizer'
  | 'Lighting'
  | 'Audio'
  | 'Aksesoris';

export const EQUIPMENT_CATEGORIES: EquipmentCategory[] = [
  'Kamera',
  'Lensa',
  'Stabilizer',
  'Lighting',
  'Audio',
  'Aksesoris',
];

export type PaymentMethod =
  | 'qris'
  | 'va_bca'
  | 'va_mandiri'
  | 'va_bni'
  | 'ewallet_gopay'
  | 'ewallet_ovo'
  | 'card';

export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';

export type BookingStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'picked_up'
  | 'returned'
  | 'cancelled';

export type ReservationStatus = 'held' | 'confirmed' | 'cancelled' | 'returned';

export type PickupMethod = 'studio' | 'delivery';

export type AppView = 'catalog' | 'schedule' | 'bookings' | 'tracking' | 'admin';

export interface Equipment {
  id: string;
  name: string;
  brand: string;
  category: EquipmentCategory;
  mount: string;
  dailyRate: number;
  weeklyDiscountPct: number;
  depositAmount: number;
  totalStock: number;
  condition: string;
  summary: string;
  specs: string[];
  imageKey: string;
  featured: boolean;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StockReservation {
  id: string;
  bookingId: string;
  equipmentId: string;
  ownerId: string;
  quantity: number;
  startDate: string;
  endDate: string;
  status: ReservationStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Booking {
  id: string;
  bookingCode: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  pickupMethod: PickupMethod;
  deliveryAddress: string;
  idCardRef: string;
  startDate: string;
  endDate: string;
  rentalDays: number;
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  depositTotal: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  paymentRef: string;
  notes: string;
  itemsCount: number;
  itemsSummary: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BookingItem {
  id: string;
  bookingId: string;
  equipmentId: string;
  name: string;
  brand: string;
  quantity: number;
  dailyRate: number;
  depositAmount: number;
  rentalDays: number;
  lineSubtotal: number;
}

export interface PaymentRecord {
  id: string;
  bookingId: string;
  bookingCode: string;
  userId: string;
  method: PaymentMethod;
  providerLabel: string;
  accountCode: string;
  amount: number;
  status: 'pending' | 'settled' | 'failed' | 'refunded';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  settledAt?: Timestamp;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  defaultAddress: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StoreSettings {
  seeded: boolean;
  storeName: string;
  storeAddress: string;
  storeHours: string;
  storeEmail: string;
  storePhone: string;
  logoData: string;
  stampData: string;
  updatedAt?: Timestamp;
}

export const DEFAULT_STORE_SETTINGS: Omit<StoreSettings, 'updatedAt'> = {
  seeded: false,
  storeName: 'LensaKarya',
  storeAddress: 'Jl. Kemang Selatan VIII No. 14, Jakarta Selatan',
  storeHours: '08.00 – 21.00 WIB',
  storeEmail: 'studio@lensakarya.id',
  storePhone: '0812-3456-7890',
  logoData: '',
  stampData: '',
};

export type ConditionPhase = 'before' | 'after';

export type ConditionLabel = 'Baik' | 'Lecet Ringan' | 'Perlu Cek' | 'Rusak';

export const CONDITION_LABELS: ConditionLabel[] = [
  'Baik',
  'Lecet Ringan',
  'Perlu Cek',
  'Rusak',
];

export interface ConditionPhoto {
  id: string;
  bookingId: string;
  equipmentId: string;
  equipmentName: string;
  phase: ConditionPhase;
  conditionLabel: ConditionLabel;
  note: string;
  imageData: string;
  uploadedBy: string;
  uploaderRole: 'admin' | 'customer';
  createdAt?: Timestamp;
}

export interface CartItem {
  equipmentId: string;
  quantity: number;
}

export const FIELD_LIMITS = {
  storeName: 80,
  storeAddress: 240,
  storeHours: 80,
  storeEmail: 120,
  storePhone: 40,
  brandImageMax: 200000,
  equipmentName: 100,
  brand: 50,
  mount: 40,
  condition: 40,
  summary: 500,
  specItem: 80,
  specsMax: 8,
  customerName: 100,
  customerEmail: 120,
  customerPhone: 30,
  deliveryAddress: 300,
  idCardRef: 60,
  notes: 400,
  conditionNote: 300,
  imageDataMax: 350000,
  paymentRef: 64,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  datePattern: /^\d{4}-\d{2}-\d{2}$/,
  bookingCodePattern: /^[A-Z0-9-]+$/,
} as const;
