import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import { INITIAL_EQUIPMENT, PAYMENT_METHODS } from '../data/catalog';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  Booking,
  BookingItem,
  BookingStatus,
  ConditionLabel,
  ConditionPhase,
  ConditionPhoto,
  Equipment,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  PickupMethod,
  StockReservation,
  StoreSettings,
  UserProfile,
} from '../types';
import {
  generateAccountCode,
  generateBookingCode,
  generatePaymentRef,
} from '../utils/format';

function sortByCreatedDesc<T extends { createdAt?: { toMillis?: () => number } }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const am = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
    const bm = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
    return bm - am;
  });
}

export async function fetchEquipmentList(includeInactive = false): Promise<Equipment[]> {
  const path = 'equipment';
  try {
    const q = includeInactive
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('isActive', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Equipment, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchActiveReservations(): Promise<StockReservation[]> {
  const path = 'stock_reservations';
  try {
    const q = query(
      collection(db, path),
      where('status', 'in', ['held', 'confirmed']),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StockReservation, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStoreSettings(): Promise<StoreSettings | null> {
  const path = 'settings/store';
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    if (!snap.exists()) return null;
    return snap.data() as StoreSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface UpdateStoreSettingsInput {
  storeName: string;
  storeAddress: string;
  storeHours: string;
  storeEmail: string;
  storePhone: string;
  logoData: string;
  stampData: string;
}

export async function updateStoreSettings(
  input: UpdateStoreSettingsInput,
  seeded: boolean
): Promise<UpdateStoreSettingsInput> {
  const path = 'settings/store';
  const cleanName = input.storeName.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('Nama toko minimal 2 karakter.');
  }
  const cleanPayload: UpdateStoreSettingsInput = {
    storeName: cleanName,
    storeAddress: input.storeAddress.trim().slice(0, 240),
    storeHours: input.storeHours.trim().slice(0, 80),
    storeEmail: input.storeEmail.trim().slice(0, 120),
    storePhone: input.storePhone.trim().slice(0, 40),
    logoData: input.logoData || '',
    stampData: input.stampData || '',
  };
  try {
    await setDoc(doc(db, 'settings', 'store'), {
      seeded: Boolean(seeded),
      ...cleanPayload,
      updatedAt: serverTimestamp(),
    });
    return cleanPayload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedInitialCatalog(currentStoreName = 'LensaKarya'): Promise<void> {
  const path = 'equipment';
  try {
    const cleanName = currentStoreName.trim().slice(0, 80) || 'LensaKarya';
    const batch = writeBatch(db);
    for (const item of INITIAL_EQUIPMENT) {
      const ref = doc(db, 'equipment', item.id);
      batch.set(ref, {
        name: item.name,
        brand: item.brand,
        category: item.category,
        mount: item.mount,
        dailyRate: item.dailyRate,
        weeklyDiscountPct: item.weeklyDiscountPct,
        depositAmount: item.depositAmount,
        totalStock: item.totalStock,
        condition: item.condition,
        summary: item.summary,
        specs: item.specs,
        imageKey: item.imageKey,
        featured: item.featured,
        isActive: item.isActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(
      doc(db, 'settings', 'store'),
      {
        seeded: true,
        storeName: cleanName,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertEquipment(
  id: string,
  payload: Omit<Equipment, 'id' | 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const path = `equipment/${id}`;
  const cleanName = payload.name.trim().slice(0, 100);
  const cleanBrand = payload.brand.trim().slice(0, 50);
  const cleanMount = payload.mount.trim().slice(0, 40);
  const cleanCondition = payload.condition.trim().slice(0, 40);
  const cleanSummary = payload.summary.trim().slice(0, 500);
  const cleanImageKey = payload.imageKey.trim().slice(0, 80);
  const cleanDailyRate = Math.round(Number(payload.dailyRate));
  const cleanDeposit = Math.round(Number(payload.depositAmount));

  if (!cleanBrand) throw new Error('Merek peralatan wajib diisi.');
  if (!cleanName) throw new Error('Nama model peralatan wajib diisi.');
  if (!cleanMount) throw new Error('Mount / sistem koneksi wajib diisi.');
  if (!cleanCondition) throw new Error('Kondisi peralatan wajib diisi.');
  if (!cleanSummary) throw new Error('Ringkasan peralatan wajib diisi.');
  if (!cleanImageKey) throw new Error('Aset visual peralatan wajib dipilih.');
  if (!Number.isFinite(cleanDailyRate) || cleanDailyRate < 0 || cleanDailyRate > 100000000) {
    throw new Error('Tarif harian harus antara Rp0 dan Rp100.000.000.');
  }
  if (!Number.isFinite(cleanDeposit) || cleanDeposit < 0 || cleanDeposit > 200000000) {
    throw new Error('Deposit harus antara Rp0 dan Rp200.000.000.');
  }

  try {
    const ref = doc(db, 'equipment', id);
    const cleanSpecs = payload.specs
      .map((s) => s.trim().slice(0, 80))
      .filter(Boolean)
      .slice(0, 8);

    const baseData = {
      name: cleanName,
      brand: cleanBrand,
      category: payload.category,
      mount: cleanMount,
      dailyRate: cleanDailyRate,
      weeklyDiscountPct: Math.min(50, Math.max(0, Math.round(Number(payload.weeklyDiscountPct) || 0))),
      depositAmount: cleanDeposit,
      totalStock: Math.min(100, Math.max(0, Math.round(Number(payload.totalStock) || 0))),
      condition: cleanCondition,
      summary: cleanSummary,
      specs: cleanSpecs,
      imageKey: cleanImageKey,
      featured: Boolean(payload.featured),
      isActive: Boolean(payload.isActive),
      updatedAt: serverTimestamp(),
    };

    if (isNew) {
      await setDoc(ref, {
        ...baseData,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, baseData);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteEquipment(id: string): Promise<void> {
  const path = `equipment/${id}`;
  try {
    await deleteDoc(doc(db, 'equipment', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CreateBookingInput {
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
  notes: string;
  items: {
    equipment: Equipment;
    quantity: number;
    lineSubtotal: number;
  }[];
}

export interface CreateBookingResult {
  booking: Booking;
  payment: PaymentRecord;
  reservations: StockReservation[];
}

export async function createBookingBundle(
  input: CreateBookingInput
): Promise<CreateBookingResult> {
  const bookingId = doc(collection(db, 'bookings')).id;
  const paymentId = doc(collection(db, 'payments')).id;
  const bookingCode = generateBookingCode();
  const providerMeta = PAYMENT_METHODS.find((p) => p.id === input.paymentMethod);
  const providerLabel = (providerMeta?.label || input.paymentMethod).slice(0, 60);
  const accountCode = generateAccountCode(input.paymentMethod, bookingCode);

  const itemsSummary = input.items
    .slice(0, 10)
    .map((entry) => `${entry.equipment.brand} ${entry.equipment.name} ×${entry.quantity}`.slice(0, 120));

  const bookingPayload = {
    bookingCode,
    userId: input.userId,
    customerName: input.customerName.trim().slice(0, 100),
    customerEmail: input.customerEmail.trim().slice(0, 120),
    customerPhone: input.customerPhone.trim().slice(0, 30),
    pickupMethod: input.pickupMethod,
    deliveryAddress: input.pickupMethod === 'delivery' ? input.deliveryAddress.trim().slice(0, 300) : '',
    idCardRef: input.idCardRef.trim().slice(0, 60),
    startDate: input.startDate,
    endDate: input.endDate,
    rentalDays: Math.min(60, Math.max(1, input.rentalDays)),
    subtotal: Math.round(input.subtotal),
    discountAmount: Math.round(input.discountAmount),
    deliveryFee: Math.round(input.deliveryFee),
    depositTotal: Math.round(input.depositTotal),
    totalAmount: Math.round(input.totalAmount),
    paymentMethod: input.paymentMethod,
    paymentStatus: 'unpaid' as PaymentStatus,
    bookingStatus: 'pending_payment' as BookingStatus,
    paymentRef: '',
    notes: input.notes.trim().slice(0, 400),
    itemsCount: Math.min(20, Math.max(1, input.items.length)),
    itemsSummary,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const paymentPayload = {
    bookingId,
    bookingCode,
    userId: input.userId,
    method: input.paymentMethod,
    providerLabel,
    accountCode,
    amount: Math.round(input.totalAmount),
    status: 'pending' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'bookings', bookingId), bookingPayload);

    const createdReservations: StockReservation[] = [];

    for (const entry of input.items) {
      const itemDocRef = doc(db, 'bookings', bookingId, 'items', entry.equipment.id);
      batch.set(itemDocRef, {
        bookingId,
        equipmentId: entry.equipment.id,
        name: entry.equipment.name.slice(0, 100),
        brand: entry.equipment.brand.slice(0, 50),
        quantity: entry.quantity,
        dailyRate: Math.round(entry.equipment.dailyRate),
        depositAmount: Math.round(entry.equipment.depositAmount),
        rentalDays: input.rentalDays,
        lineSubtotal: Math.round(entry.lineSubtotal),
      });

      const resId = `res-${bookingId}-${entry.equipment.id}`.slice(0, 128);
      const resData = {
        bookingId,
        equipmentId: entry.equipment.id,
        ownerId: input.userId,
        quantity: entry.quantity,
        startDate: input.startDate,
        endDate: input.endDate,
        status: 'held' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(doc(db, 'stock_reservations', resId), resData);
      createdReservations.push({
        id: resId,
        bookingId,
        equipmentId: entry.equipment.id,
        ownerId: input.userId,
        quantity: entry.quantity,
        startDate: input.startDate,
        endDate: input.endDate,
        status: 'held',
      });
    }

    batch.set(doc(db, 'payments', paymentId), paymentPayload);
    await batch.commit();

    return {
      booking: {
        id: bookingId,
        ...bookingPayload,
        createdAt: undefined,
        updatedAt: undefined,
      },
      payment: {
        id: paymentId,
        ...paymentPayload,
        createdAt: undefined,
        updatedAt: undefined,
      },
      reservations: createdReservations,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bookings/${bookingId}`);
  }
}

async function getReservationsForBooking(
  bookingId: string,
  ownerId: string | null,
  asAdmin: boolean
): Promise<StockReservation[]> {
  const path = 'stock_reservations';
  try {
    const q = asAdmin
      ? query(collection(db, path), where('bookingId', '==', bookingId), limit(30))
      : query(
          collection(db, path),
          where('bookingId', '==', bookingId),
          where('ownerId', '==', ownerId || ''),
          limit(30)
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<StockReservation, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function settlePaymentBundle(
  booking: Booking,
  payment: PaymentRecord
): Promise<string> {
  const paymentRef = generatePaymentRef();
  const path = `payments/${payment.id}`;
  try {
    const reservations = await getReservationsForBooking(booking.id, booking.userId, false);
    const batch = writeBatch(db);

    batch.update(doc(db, 'payments', payment.id), {
      status: 'settled',
      settledAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'bookings', booking.id), {
      paymentStatus: 'paid',
      bookingStatus: 'confirmed',
      paymentRef,
      updatedAt: serverTimestamp(),
    });

    for (const r of reservations) {
      if (r.status === 'held') {
        batch.update(doc(db, 'stock_reservations', r.id), {
          status: 'confirmed',
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    return paymentRef;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function cancelBookingBundle(booking: Booking): Promise<void> {
  const path = `bookings/${booking.id}`;
  try {
    const reservations = await getReservationsForBooking(booking.id, booking.userId, false);
    const batch = writeBatch(db);
    batch.update(doc(db, 'bookings', booking.id), {
      bookingStatus: 'cancelled',
      updatedAt: serverTimestamp(),
    });
    for (const r of reservations) {
      if (r.status === 'held' || r.status === 'confirmed') {
        batch.update(doc(db, 'stock_reservations', r.id), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminUpdateBookingStatus(
  booking: Booking,
  nextStatus: BookingStatus,
  nextPaymentStatus?: PaymentStatus
): Promise<void> {
  const path = `bookings/${booking.id}`;
  try {
    const reservations = await getReservationsForBooking(booking.id, null, true);
    const batch = writeBatch(db);
    const updatePayload: Record<string, unknown> = {
      bookingStatus: nextStatus,
      updatedAt: serverTimestamp(),
    };
    if (nextPaymentStatus) {
      updatePayload.paymentStatus = nextPaymentStatus;
      if (nextPaymentStatus === 'paid' && !booking.paymentRef) {
        updatePayload.paymentRef = generatePaymentRef();
      }
    }
    batch.update(doc(db, 'bookings', booking.id), updatePayload);

    const targetResStatus =
      nextStatus === 'cancelled'
        ? 'cancelled'
        : nextStatus === 'returned'
          ? 'returned'
          : nextStatus === 'confirmed' || nextStatus === 'picked_up'
            ? 'confirmed'
            : null;

    if (targetResStatus) {
      for (const r of reservations) {
        if (r.status !== targetResStatus) {
          batch.update(doc(db, 'stock_reservations', r.id), {
            status: targetResStatus,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserBookings(uid: string): Promise<Booking[]> {
  const path = 'bookings';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Booking, 'id'>),
    }));
    return sortByCreatedDesc(list);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllBookings(): Promise<Booking[]> {
  const path = 'bookings';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Booking, 'id'>),
    }));
    return sortByCreatedDesc(list);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserPayments(uid: string): Promise<PaymentRecord[]> {
  const path = 'payments';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PaymentRecord, 'id'>),
    }));
    return sortByCreatedDesc(list);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllPayments(): Promise<PaymentRecord[]> {
  const path = 'payments';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PaymentRecord, 'id'>),
    }));
    return sortByCreatedDesc(list);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchBookingItems(bookingId: string): Promise<BookingItem[]> {
  const path = `bookings/${bookingId}/items`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(30)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<BookingItem, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfile(
  uid: string,
  displayName: string,
  email: string,
  phone: string,
  defaultAddress: string
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        displayName: displayName.trim().slice(0, 100),
        phone: phone.trim().slice(0, 30),
        defaultAddress: defaultAddress.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        displayName: displayName.trim().slice(0, 100),
        email: email.trim().slice(0, 120),
        phone: phone.trim().slice(0, 30),
        defaultAddress: defaultAddress.trim().slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchConditionPhotos(bookingId: string): Promise<ConditionPhoto[]> {
  const path = `bookings/${bookingId}/condition_photos`;
  try {
    const q = query(collection(db, path), limit(40));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ConditionPhoto, 'id'>),
    }));
    return sortByCreatedDesc(list);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addConditionPhoto(input: {
  bookingId: string;
  equipmentId: string;
  equipmentName: string;
  phase: ConditionPhase;
  conditionLabel: ConditionLabel;
  note: string;
  imageData: string;
  uploadedBy: string;
  uploaderRole: 'admin' | 'customer';
}): Promise<ConditionPhoto> {
  const path = `bookings/${input.bookingId}/condition_photos`;
  const ref = doc(collection(db, path));
  const payload = {
    bookingId: input.bookingId,
    equipmentId: input.equipmentId,
    equipmentName: input.equipmentName.trim().slice(0, 100),
    phase: input.phase,
    conditionLabel: input.conditionLabel,
    note: input.note.trim().slice(0, 300),
    imageData: input.imageData,
    uploadedBy: input.uploadedBy,
    uploaderRole: input.uploaderRole,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(ref, payload);
    return {
      id: ref.id,
      ...payload,
      createdAt: undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${ref.id}`);
  }
}

export async function deleteConditionPhoto(bookingId: string, photoId: string): Promise<void> {
  const path = `bookings/${bookingId}/condition_photos/${photoId}`;
  try {
    await deleteDoc(doc(db, 'bookings', bookingId, 'condition_photos', photoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

