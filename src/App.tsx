import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminView } from './components/AdminView';
import { BookingsView } from './components/BookingsView';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { CatalogSection } from './components/CatalogSection';
import { ConditionPhotosModal } from './components/ConditionPhotosModal';
import { Header } from './components/Header';
import { ProductDetailModal } from './components/ProductDetailModal';
import { ProfileModal } from './components/ProfileModal';
import { ReceiptModal } from './components/ReceiptModal';
import { ScheduleView } from './components/ScheduleView';
import { TrackingView } from './components/TrackingView';
import { WhatsAppModal } from './components/WhatsAppModal';
import { INITIAL_EQUIPMENT } from './data/catalog';
import {
  auth,
  clearDriveAccessToken,
  connectGoogleDrive,
  db,
  getDriveAccessToken,
  handleFirestoreError,
  isAdminUser,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './lib/firebase';
import {
  adminUpdateBookingStatus,
  cancelBookingBundle,
  createBookingBundle,
  deleteEquipment,
  fetchAllBookings,
  fetchAllPayments,
  fetchEquipmentList,
  fetchStoreSettings,
  fetchUserBookings,
  fetchUserPayments,
  fetchUserProfile,
  saveUserProfile,
  seedInitialCatalog,
  settlePaymentBundle,
  updateStoreSettings,
  type UpdateStoreSettingsInput,
  upsertEquipment,
} from './services/rentalService';
import {
  DEFAULT_STORE_SETTINGS,
  type AppView,
  type Booking,
  type BookingStatus,
  type CartItem,
  type Equipment,
  type PaymentMethod,
  type PaymentRecord,
  type PaymentStatus,
  type PickupMethod,
  type StockReservation,
  type StoreSettings,
  type UserProfile,
} from './types';
import {
  addDaysISO,
  diffDaysInclusive,
  getAvailableStockForRange,
  parseFirestoreErrorMessage,
  todayISO,
} from './utils/format';

const CART_STORAGE_KEY = 'lensakarya_cart_v1';

function loadInitialCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (i) => typeof i?.equipmentId === 'string' && typeof i?.quantity === 'number' && i.quantity > 0
    );
  } catch {
    return [];
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('catalog');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const [dbEquipment, setDbEquipment] = useState<Equipment[]>([]);
  const [equipmentLoading, setEquipmentLoading] = useState(true);
  const [reservations, setReservations] = useState<StockReservation[]>([]);

  const [userBookings, setUserBookings] = useState<Booking[]>([]);
  const [userPayments, setUserPayments] = useState<PaymentRecord[]>([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);

  const [adminBookings, setAdminBookings] = useState<Booking[]>([]);
  const [adminPayments, setAdminPayments] = useState<PaymentRecord[]>([]);

  const [startDate, setStartDate] = useState<string>(() => addDaysISO(todayISO(), 1));
  const [endDate, setEndDate] = useState<string>(() => addDaysISO(todayISO(), 2));

  const [cart, setCart] = useState<CartItem[]>(loadInitialCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedEquipment, setSelectedEquipment] = useState<Equipment | null>(null);
  const [externalInvoice, setExternalInvoice] = useState<{
    booking: Booking;
    payment: PaymentRecord;
  } | null>(null);

  const [receiptTarget, setReceiptTarget] = useState<{
    booking: Booking;
    payment?: PaymentRecord | null;
  } | null>(null);
  const [trackedBookingId, setTrackedBookingId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [conditionPhotoBooking, setConditionPhotoBooking] = useState<Booking | null>(null);
  const [photoRefreshKey, setPhotoRefreshKey] = useState(0);
  const [whatsAppTarget, setWhatsAppTarget] = useState<{
    booking: Booking;
    payment?: PaymentRecord | null;
  } | null>(null);

  const [storeSettings, setStoreSettings] = useState<Omit<StoreSettings, 'updatedAt'>>(
    DEFAULT_STORE_SETTINGS
  );
  const storeName = storeSettings.storeName;
  const storeSeeded = storeSettings.seeded;

  const [seeding, setSeeding] = useState(false);
  const [driveToken, setDriveToken] = useState<string | null>(() => getDriveAccessToken());
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);

  const isAdmin = useMemo(
    () => isAdminUser(user?.email, user?.emailVerified),
    [user?.email, user?.emailVerified]
  );

  const isUsingPreviewCatalog = dbEquipment.length === 0;
  const equipmentList = useMemo(
    () => (dbEquipment.length > 0 ? dbEquipment : INITIAL_EQUIPMENT),
    [dbEquipment]
  );

  const showToast = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3400);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota
    }
  }, [cart]);

  useEffect(() => {
    testConnection();
    fetchStoreSettings()
      .then((settings) => {
        if (!settings) return;
        setStoreSettings({
          seeded: Boolean(settings.seeded),
          storeName: settings.storeName || DEFAULT_STORE_SETTINGS.storeName,
          storeAddress:
            settings.storeAddress !== undefined
              ? settings.storeAddress
              : DEFAULT_STORE_SETTINGS.storeAddress,
          storeHours:
            settings.storeHours !== undefined
              ? settings.storeHours
              : DEFAULT_STORE_SETTINGS.storeHours,
          storeEmail:
            settings.storeEmail !== undefined
              ? settings.storeEmail
              : DEFAULT_STORE_SETTINGS.storeEmail,
          storePhone:
            settings.storePhone !== undefined
              ? settings.storePhone
              : DEFAULT_STORE_SETTINGS.storePhone,
          logoData: settings.logoData || '',
          stampData: settings.stampData || '',
        });
      })
      .catch(() => {
        // fallback to default store settings when offline or unseeded
      });
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    document.title = `${storeName} — Penyewaan Kamera & Studio`;
  }, [storeName]);

  const refreshEquipment = useCallback(async () => {
    setEquipmentLoading(true);
    try {
      const list = await fetchEquipmentList(isAdmin);
      setDbEquipment(list);
    } catch (err) {
      showToast(parseFirestoreErrorMessage(err), 'error');
    } finally {
      setEquipmentLoading(false);
    }
  }, [isAdmin, showToast]);

  useEffect(() => {
    if (!authReady) return;
    refreshEquipment();
  }, [authReady, refreshEquipment]);

  useEffect(() => {
    if (!authReady) return;
    const path = 'stock_reservations';
    const q = query(
      collection(db, path),
      where('status', 'in', ['held', 'confirmed']),
      limit(200)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setReservations(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StockReservation, 'id'>),
          }))
        );
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (err) {
          console.error(err);
        }
      }
    );
    return unsub;
  }, [authReady]);

  const refreshUserData = useCallback(async () => {
    if (!user) {
      setUserBookings([]);
      setUserPayments([]);
      setUserProfile(null);
      return;
    }
    setBookingsLoading(true);
    try {
      const [bookings, payments, profile] = await Promise.all([
        fetchUserBookings(user.uid),
        fetchUserPayments(user.uid),
        fetchUserProfile(user.uid),
      ]);
      setUserBookings(bookings);
      setUserPayments(payments);
      setUserProfile(profile);
    } catch (err) {
      showToast(parseFirestoreErrorMessage(err), 'error');
    } finally {
      setBookingsLoading(false);
    }
  }, [user, showToast]);

  const refreshAdminData = useCallback(async () => {
    if (!user || !isAdmin) {
      setAdminBookings([]);
      setAdminPayments([]);
      return;
    }
    try {
      const [bookings, payments] = await Promise.all([
        fetchAllBookings(),
        fetchAllPayments(),
      ]);
      setAdminBookings(bookings);
      setAdminPayments(payments);
    } catch (err) {
      showToast(parseFirestoreErrorMessage(err), 'error');
    }
  }, [user, isAdmin, showToast]);

  useEffect(() => {
    if (!authReady) return;
    refreshUserData();
    if (isAdmin) {
      refreshAdminData();
    }
  }, [authReady, isAdmin, refreshUserData, refreshAdminData]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    try {
      await signInWithGoogle();
      showToast('Berhasil masuk ke akun Google.');
    } catch (err) {
      showToast(parseFirestoreErrorMessage(err), 'error');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      setDriveToken(null);
      setActiveView('catalog');
      showToast('Anda telah keluar dari akun.');
    } catch (err) {
      showToast(parseFirestoreErrorMessage(err), 'error');
    }
  };

  const handleConnectDrive = useCallback(async (): Promise<string | null> => {
    setConnectingDrive(true);
    try {
      const { accessToken } = await connectGoogleDrive();
      setDriveToken(accessToken);
      showToast('Google Drive berhasil terhubung untuk sesi ini.');
      return accessToken;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal menghubungkan Google Drive.',
        'error'
      );
      return null;
    } finally {
      setConnectingDrive(false);
    }
  }, [showToast]);

  const handleDisconnectDrive = useCallback(() => {
    clearDriveAccessToken();
    setDriveToken(null);
    showToast('Koneksi Google Drive telah diputuskan.');
  }, [showToast]);

  const handleDateChange = (nextStart: string, nextEnd: string) => {
    setStartDate(nextStart);
    setEndDate(nextEnd);
  };

  const handleAddToCart = (item: Equipment, qty = 1) => {
    const avail = getAvailableStockForRange(
      item.id,
      item.totalStock,
      startDate,
      endDate,
      reservations
    );
    if (avail <= 0) {
      showToast(`${item.name} sedang penuh pada tanggal terpilih.`, 'error');
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.equipmentId === item.id);
      if (existing) {
        const nextQty = Math.min(avail, existing.quantity + qty);
        return prev.map((c) => (c.equipmentId === item.id ? { ...c, quantity: nextQty } : c));
      }
      return [...prev, { equipmentId: item.id, quantity: Math.min(avail, qty) }];
    });
    showToast(`${item.name} ditambahkan ke Tas Sewa.`);
  };

  const handleUpdateQty = (equipmentId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((c) => c.equipmentId !== equipmentId));
      return;
    }
    setCart((prev) =>
      prev.map((c) => (c.equipmentId === equipmentId ? { ...c, quantity: nextQty } : c))
    );
  };

  const handleRemoveItem = (equipmentId: string) => {
    setCart((prev) => prev.filter((c) => c.equipmentId !== equipmentId));
  };

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      await seedInitialCatalog(storeName);
      setStoreSettings((prev) => ({ ...prev, seeded: true }));
      await refreshEquipment();
      showToast('9 peralatan awal berhasil diterbitkan ke database.');
    } catch (err) {
      showToast(parseFirestoreErrorMessage(err), 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveStoreSettings = async (next: UpdateStoreSettingsInput) => {
    const seededFlag = storeSeeded || dbEquipment.length > 0;
    const saved = await updateStoreSettings(next, seededFlag);
    setStoreSettings({
      seeded: seededFlag,
      ...saved,
    });
    showToast(`Identitas toko ${saved.storeName} berhasil diperbarui.`);
  };

  const handleCreateBooking = async (payload: {
    customerName: string;
    customerPhone: string;
    pickupMethod: PickupMethod;
    deliveryAddress: string;
    idCardRef: string;
    paymentMethod: PaymentMethod;
    notes: string;
    subtotal: number;
    discountAmount: number;
    deliveryFee: number;
    depositTotal: number;
    totalAmount: number;
    rentalDays: number;
    items: { equipment: Equipment; quantity: number; lineSubtotal: number }[];
  }) => {
    if (!user) throw new Error('Silakan masuk terlebih dahulu.');

    const res = await createBookingBundle({
      userId: user.uid,
      customerName: payload.customerName,
      customerEmail: user.email || '',
      customerPhone: payload.customerPhone,
      pickupMethod: payload.pickupMethod,
      deliveryAddress: payload.deliveryAddress,
      idCardRef: payload.idCardRef,
      startDate,
      endDate,
      rentalDays: payload.rentalDays,
      subtotal: payload.subtotal,
      discountAmount: payload.discountAmount,
      deliveryFee: payload.deliveryFee,
      depositTotal: payload.depositTotal,
      totalAmount: payload.totalAmount,
      paymentMethod: payload.paymentMethod,
      notes: payload.notes,
      items: payload.items,
    });

    saveUserProfile(
      user.uid,
      payload.customerName,
      user.email || '',
      payload.customerPhone,
      payload.deliveryAddress || userProfile?.defaultAddress || ''
    ).catch(() => {});

    await Promise.all([refreshUserData(), isAdmin ? refreshAdminData() : Promise.resolve()]);
    return { booking: res.booking, payment: res.payment };
  };

  const handleSettlePayment = async (booking: Booking, payment: PaymentRecord) => {
    const ref = await settlePaymentBundle(booking, payment);
    await Promise.all([refreshUserData(), isAdmin ? refreshAdminData() : Promise.resolve()]);
    showToast(`Pembayaran ${booking.bookingCode} terkonfirmasi.`);
    return ref;
  };

  const handleCancelBooking = async (booking: Booking) => {
    try {
      await cancelBookingBundle(booking);
      await Promise.all([refreshUserData(), isAdmin ? refreshAdminData() : Promise.resolve()]);
      showToast(`Pesanan ${booking.bookingCode} dibatalkan dan stok dilepas.`);
    } catch (err) {
      showToast(parseFirestoreErrorMessage(err), 'error');
    }
  };

  const handleSaveEquipment = async (
    id: string,
    payload: Omit<Equipment, 'id' | 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => {
    await upsertEquipment(id, payload, isNew);
    await refreshEquipment();
    showToast(isNew ? 'Peralatan baru ditambahkan.' : 'Data peralatan diperbarui.');
  };

  const handleDeleteEquipment = async (id: string) => {
    try {
      await deleteEquipment(id);
      await refreshEquipment();
      showToast('Peralatan dihapus dari katalog.');
    } catch (err) {
      showToast(parseFirestoreErrorMessage(err), 'error');
    }
  };

  const handleAdminUpdateBooking = async (
    booking: Booking,
    nextStatus: BookingStatus,
    nextPaymentStatus?: PaymentStatus
  ) => {
    try {
      await adminUpdateBookingStatus(booking, nextStatus, nextPaymentStatus);
      await Promise.all([refreshAdminData(), refreshUserData()]);
      showToast(`Status pesanan ${booking.bookingCode} diperbarui.`);
    } catch (err) {
      showToast(parseFirestoreErrorMessage(err), 'error');
    }
  };

  const handleQuickBookFromSchedule = (item: Equipment, dateISO: string) => {
    setStartDate(dateISO);
    setEndDate(dateISO);
    setSelectedEquipment(item);
  };

  const handleTrackBooking = (bookingId: string) => {
    setTrackedBookingId(bookingId);
    setActiveView('tracking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePrintReceipt = (booking: Booking, payment?: PaymentRecord | null) => {
    setReceiptTarget({ booking, payment: payment || null });
  };

  const handleConditionPhotosChanged = useCallback(() => {
    setPhotoRefreshKey((k) => k + 1);
  }, []);

  const handleOpenWhatsApp = useCallback((booking: Booking, payment?: PaymentRecord | null) => {
    setWhatsAppTarget({ booking, payment: payment || null });
  }, []);

  const handleSaveProfile = async (data: {
    displayName: string;
    phone: string;
    defaultAddress: string;
  }) => {
    if (!user) throw new Error('Silakan masuk terlebih dahulu.');
    await saveUserProfile(
      user.uid,
      data.displayName,
      user.email || '',
      data.phone,
      data.defaultAddress
    );
    const updated = await fetchUserProfile(user.uid);
    setUserProfile(updated);
    showToast('Profil berhasil disimpan.');
  };

  const cartCount = useMemo(() => cart.reduce((s, c) => s + c.quantity, 0), [cart]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F6F3] text-[#14161A]">
      <Header
        storeName={storeName}
        logoData={storeSettings.logoData}
        activeView={activeView}
        onNavigate={setActiveView}
        cartCount={cartCount}
        onOpenCart={() => {
          setExternalInvoice(null);
          setCartOpen(true);
        }}
      />

      <main className="flex-1">
        {activeView === 'catalog' && (
          <CatalogSection
            storeName={storeName}
            equipment={equipmentList}
            reservations={reservations}
            startDate={startDate}
            endDate={endDate}
            onDateChange={handleDateChange}
            onSelectEquipment={setSelectedEquipment}
            onQuickAdd={(item) => handleAddToCart(item, 1)}
            onOpenSchedule={() => {
              setActiveView('schedule');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenTracking={() => {
              setActiveView('tracking');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            loading={equipmentLoading}
            isUsingPreviewCatalog={isUsingPreviewCatalog}
            isAdmin={isAdmin}
            onSeedCatalog={handleSeedCatalog}
            seeding={seeding}
          />
        )}

        {activeView === 'schedule' && (
          <ScheduleView
            equipment={equipmentList}
            reservations={reservations}
            onQuickBookDate={handleQuickBookFromSchedule}
          />
        )}

        {activeView === 'bookings' && (
          <BookingsView
            storeName={storeName}
            storeAddress={storeSettings.storeAddress}
            user={user}
            userProfile={userProfile}
            authLoading={authLoading}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onEditProfile={() => setProfileOpen(true)}
            bookings={userBookings}
            payments={userPayments}
            loading={bookingsLoading}
            onPayBooking={(booking, payment) => {
              setExternalInvoice({ booking, payment });
              setCartOpen(true);
            }}
            onCancelBooking={handleCancelBooking}
            onPrintReceipt={handlePrintReceipt}
            onTrackBooking={handleTrackBooking}
            onOpenConditionPhotos={setConditionPhotoBooking}
            onOpenWhatsApp={handleOpenWhatsApp}
            onBrowseCatalog={() => setActiveView('catalog')}
          />
        )}

        {activeView === 'tracking' && (
          <TrackingView
            storeName={storeName}
            storeAddress={storeSettings.storeAddress}
            user={user}
            authLoading={authLoading}
            onSignIn={handleSignIn}
            bookings={isAdmin && adminBookings.length > 0 ? adminBookings : userBookings}
            payments={isAdmin && adminPayments.length > 0 ? adminPayments : userPayments}
            initialBookingId={trackedBookingId}
            onPrintReceipt={handlePrintReceipt}
            onPayBooking={(booking, payment) => {
              setExternalInvoice({ booking, payment });
              setCartOpen(true);
            }}
            onOpenConditionPhotos={setConditionPhotoBooking}
            onOpenWhatsApp={handleOpenWhatsApp}
            photoRefreshKey={photoRefreshKey}
            onBrowseCatalog={() => setActiveView('catalog')}
          />
        )}

        {activeView === 'admin' && (
          <AdminView
            user={user}
            isAdmin={isAdmin}
            authLoading={authLoading}
            onSignIn={handleSignIn}
            equipment={equipmentList}
            bookings={adminBookings}
            payments={adminPayments}
            isUsingPreviewCatalog={isUsingPreviewCatalog}
            seeding={seeding}
            onSeedCatalog={handleSeedCatalog}
            onSaveEquipment={handleSaveEquipment}
            onDeleteEquipment={handleDeleteEquipment}
            onUpdateBookingStatus={handleAdminUpdateBooking}
            onPrintReceipt={handlePrintReceipt}
            onOpenConditionPhotos={setConditionPhotoBooking}
            onOpenWhatsApp={handleOpenWhatsApp}
            storeSettings={storeSettings}
            onSaveStoreSettings={handleSaveStoreSettings}
            driveToken={driveToken}
            connectingDrive={connectingDrive}
            onConnectDrive={handleConnectDrive}
            onDisconnectDrive={handleDisconnectDrive}
          />
        )}
      </main>

      <footer className="border-t border-[#E6E6E1] bg-white">
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#52525B]">
          <div>
            <p className="font-semibold text-[#14161A]">{storeName}</p>
            <p className="mt-0.5">
              {storeSettings.storeAddress}
              {storeSettings.storeHours ? ` · ${storeSettings.storeHours}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveView('catalog')}
              className="hover:text-[#14161A] cursor-pointer"
            >
              Katalog
            </button>
            <button
              type="button"
              onClick={() => setActiveView('schedule')}
              className="hover:text-[#14161A] cursor-pointer"
            >
              Jadwal
            </button>
            <button
              type="button"
              onClick={() => setActiveView('tracking')}
              className="hover:text-[#14161A] cursor-pointer"
            >
              Lacak
            </button>
            <button
              type="button"
              onClick={() => setActiveView('bookings')}
              className="hover:text-[#14161A] cursor-pointer"
            >
              Pesanan
            </button>
            {user && (
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                className="hover:text-[#14161A] cursor-pointer"
              >
                Profil Saya
              </button>
            )}
            <span className="text-[#71717A]">
              © {new Date().getFullYear()} {storeName}
            </span>
          </div>
        </div>
      </footer>

      <ProductDetailModal
        equipment={selectedEquipment}
        reservations={reservations}
        startDate={startDate}
        endDate={endDate}
        onDateChange={handleDateChange}
        onClose={() => setSelectedEquipment(null)}
        onAddToCart={handleAddToCart}
      />

      <CartCheckoutDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        equipment={equipmentList}
        reservations={reservations}
        startDate={startDate}
        endDate={endDate}
        onDateChange={handleDateChange}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        user={user}
        userProfile={userProfile}
        onSignIn={handleSignIn}
        authLoading={authLoading}
        isUsingPreviewCatalog={isUsingPreviewCatalog}
        isAdmin={isAdmin}
        onSeedCatalog={handleSeedCatalog}
        onCreateBooking={handleCreateBooking}
        onSettlePayment={handleSettlePayment}
        externalInvoice={externalInvoice}
        onClearExternalInvoice={() => setExternalInvoice(null)}
        onViewBookings={() => setActiveView('bookings')}
        onPrintReceipt={handlePrintReceipt}
        onOpenWhatsApp={handleOpenWhatsApp}
        onTrackBooking={handleTrackBooking}
        onEditProfile={() => setProfileOpen(true)}
        storeName={storeName}
        storeAddress={storeSettings.storeAddress}
      />

      <ReceiptModal
        storeName={storeName}
        storeSettings={storeSettings}
        booking={receiptTarget?.booking || null}
        payment={receiptTarget?.payment || null}
        onClose={() => setReceiptTarget(null)}
        driveToken={driveToken}
        connectingDrive={connectingDrive}
        onConnectDrive={handleConnectDrive}
        onDriveAuthExpired={handleDisconnectDrive}
      />

      <ConditionPhotosModal
        storeName={storeName}
        booking={conditionPhotoBooking}
        user={user}
        isAdmin={isAdmin}
        onClose={() => setConditionPhotoBooking(null)}
        onChanged={handleConditionPhotosChanged}
        driveToken={driveToken}
        connectingDrive={connectingDrive}
        onConnectDrive={handleConnectDrive}
        onDriveAuthExpired={handleDisconnectDrive}
      />

      <WhatsAppModal
        booking={whatsAppTarget?.booking || null}
        payment={whatsAppTarget?.payment || null}
        storeSettings={storeSettings}
        isAdmin={isAdmin}
        onClose={() => setWhatsAppTarget(null)}
      />

      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        user={user}
        userProfile={userProfile}
        isAdmin={isAdmin}
        onSaveProfile={handleSaveProfile}
        onSignOut={handleSignOut}
      />

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-lg text-xs font-medium shadow-md border no-print ${
            toast.tone === 'error'
              ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
              : 'bg-[#111318] text-white border-white/10'
          }`}
        >
          {toast.text}
        </div>
      )}

      <span className="sr-only">{diffDaysInclusive(startDate, endDate)} hari</span>
    </div>
  );
}
