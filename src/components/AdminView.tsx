import type { User } from 'firebase/auth';
import { Camera, MessageCircle, Plus, Store, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { IMAGE_KEY_OPTIONS } from '../data/catalog';
import type { UpdateStoreSettingsInput } from '../services/rentalService';
import type {
  Booking,
  BookingStatus,
  Equipment,
  EquipmentCategory,
  PaymentRecord,
  PaymentStatus,
  StoreSettings,
} from '../types';
import { EQUIPMENT_CATEGORIES, FIELD_LIMITS } from '../types';
import {
  bookingStatusLabel,
  formatDateID,
  formatRupiah,
  parseFirestoreErrorMessage,
  paymentStatusLabel,
} from '../utils/format';
import { AuthGateCard } from './AuthGateCard';
import { DrivePanel } from './DrivePanel';
import { StoreSettingsPanel } from './StoreSettingsPanel';

interface AdminViewProps {
  user: User | null;
  isAdmin: boolean;
  authLoading: boolean;
  onSignIn: () => void;
  equipment: Equipment[];
  bookings: Booking[];
  payments: PaymentRecord[];
  isUsingPreviewCatalog: boolean;
  seeding: boolean;
  onSeedCatalog: () => Promise<void>;
  onSaveEquipment: (
    id: string,
    payload: Omit<Equipment, 'id' | 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeleteEquipment: (id: string) => Promise<void>;
  onUpdateBookingStatus: (
    booking: Booking,
    nextStatus: BookingStatus,
    nextPaymentStatus?: PaymentStatus
  ) => Promise<void>;
  onPrintReceipt: (booking: Booking, payment?: PaymentRecord | null) => void;
  onOpenConditionPhotos: (booking: Booking) => void;
  onOpenWhatsApp: (booking: Booking, payment?: PaymentRecord | null) => void;
  storeSettings: Omit<StoreSettings, 'updatedAt'>;
  onSaveStoreSettings: (next: UpdateStoreSettingsInput) => Promise<void>;
  driveToken: string | null;
  connectingDrive: boolean;
  onConnectDrive: () => Promise<string | null>;
  onDisconnectDrive: () => void;
}

interface EquipmentFormState {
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
  specsText: string;
  imageKey: string;
  featured: boolean;
  isActive: boolean;
}

const EMPTY_FORM: EquipmentFormState = {
  id: '',
  name: '',
  brand: '',
  category: 'Kamera',
  mount: 'Sony E-Mount',
  dailyRate: 300000,
  weeklyDiscountPct: 15,
  depositAmount: 750000,
  totalStock: 2,
  condition: 'Sangat Baik',
  summary: '',
  specsText: '',
  imageKey: 'sony_a7iv',
  featured: false,
  isActive: true,
};

export function AdminView({
  user,
  isAdmin,
  authLoading,
  onSignIn,
  equipment,
  bookings,
  payments,
  isUsingPreviewCatalog,
  seeding,
  onSeedCatalog,
  onSaveEquipment,
  onDeleteEquipment,
  onUpdateBookingStatus,
  onPrintReceipt,
  onOpenConditionPhotos,
  onOpenWhatsApp,
  storeSettings,
  onSaveStoreSettings,
  driveToken,
  connectingDrive,
  onConnectDrive,
  onDisconnectDrive,
}: AdminViewProps) {
  const [tab, setTab] = useState<'inventory' | 'bookings' | 'payments' | 'settings' | 'drive'>(
    'inventory'
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [isNewItem, setIsNewItem] = useState(true);
  const [form, setForm] = useState<EquipmentFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const kpis = useMemo(() => {
    const settledRevenue = payments
      .filter((p) => p.status === 'settled')
      .reduce((s, p) => s + p.amount, 0);
    const activeOrders = bookings.filter((b) =>
      ['pending_payment', 'confirmed', 'picked_up'].includes(b.bookingStatus)
    ).length;
    const totalUnits = equipment.reduce((s, e) => s + e.totalStock, 0);
    const paidBookings = bookings.filter((b) => b.paymentStatus === 'paid').length;
    return { settledRevenue, activeOrders, totalUnits, paidBookings };
  }, [payments, bookings, equipment]);

  if (!user) {
    return (
      <section className="max-w-[1200px] mx-auto px-5 md:px-8 py-12">
        <AuthGateCard
          title="Panel Pengelola Studio"
          description="Masuk menggunakan akun admin studio untuk mengelola stok peralatan, memverifikasi pesanan sewa, dan memantau transaksi pembayaran."
          onSignIn={onSignIn}
          loading={authLoading}
        />
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section className="max-w-[1200px] mx-auto px-5 md:px-8 py-12">
        <div className="max-w-lg mx-auto bg-white border border-[#E6E6E1] rounded-xl p-8 text-center">
          <h2 className="text-xl font-bold text-[#18181B]">Akses Khusus Admin</h2>
          <p className="mt-2 text-sm text-[#5C5C63] leading-relaxed">
            Akun <span className="font-mono text-[#18181B]">{user.email}</span> tidak memiliki izin
            pengelola studio. Silakan gunakan menu Pesanan untuk melihat riwayat booking Anda.
          </p>
        </div>
      </section>
    );
  }

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setIsNewItem(true);
    setErrorMsg('');
    setModalOpen(true);
  };

  const openEditModal = (item: Equipment) => {
    setForm({
      id: item.id,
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
      specsText: item.specs.join('\n'),
      imageKey: item.imageKey,
      featured: item.featured,
      isActive: item.isActive,
    });
    setIsNewItem(false);
    setErrorMsg('');
    setModalOpen(true);
  };

  const handleSubmitEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanBrand = form.brand.trim();
    const cleanName = form.name.trim();
    const cleanMount = form.mount.trim();
    const cleanCondition = form.condition.trim();
    const cleanSummary = form.summary.trim();

    if (!cleanBrand) {
      setErrorMsg('Merek peralatan wajib diisi.');
      return;
    }
    if (!cleanName) {
      setErrorMsg('Nama model peralatan wajib diisi.');
      return;
    }
    if (!cleanMount) {
      setErrorMsg('Mount / sistem koneksi wajib diisi.');
      return;
    }
    if (!cleanCondition) {
      setErrorMsg('Kondisi peralatan wajib diisi.');
      return;
    }
    if (!cleanSummary) {
      setErrorMsg('Ringkasan peralatan wajib diisi.');
      return;
    }
    if (!Number.isFinite(form.dailyRate) || form.dailyRate < 0 || form.dailyRate > 100000000) {
      setErrorMsg('Tarif harian harus antara Rp0 dan Rp100.000.000.');
      return;
    }
    if (
      !Number.isFinite(form.depositAmount) ||
      form.depositAmount < 0 ||
      form.depositAmount > 200000000
    ) {
      setErrorMsg('Deposit harus antara Rp0 dan Rp200.000.000.');
      return;
    }

    let slugId = isNewItem
      ? form.id.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-') ||
        `${cleanBrand}-${cleanName}`
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 60)
      : form.id;

    if (!slugId && isNewItem) {
      slugId = `alat-${Date.now().toString(36)}`;
    }

    if (!FIELD_LIMITS.idPattern.test(slugId)) {
      setErrorMsg('ID alat hanya boleh huruf, angka, dan tanda hubung.');
      return;
    }

    if (isNewItem && equipment.some((item) => item.id === slugId)) {
      slugId = `${slugId.slice(0, 50)}-${Date.now().toString(36).slice(-4)}`;
    }

    setSaving(true);
    try {
      await onSaveEquipment(
        slugId,
        {
          name: cleanName,
          brand: cleanBrand,
          category: form.category,
          mount: cleanMount,
          dailyRate: form.dailyRate,
          weeklyDiscountPct: form.weeklyDiscountPct,
          depositAmount: form.depositAmount,
          totalStock: form.totalStock,
          condition: cleanCondition,
          summary: cleanSummary,
          specs: form.specsText.split('\n').filter((line) => line.trim().length > 0),
          imageKey: form.imageKey,
          featured: form.featured,
          isActive: form.isActive,
        },
        isNewItem
      );
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(parseFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="max-w-[1200px] mx-auto px-5 md:px-8 py-8 md:py-12 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E6E6E1]">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-[-0.025em] text-[#18181B]">
            Panel Pengelola Studio
          </h1>
          <p className="mt-1 text-sm text-[#5C5C63]">
            Kelola katalog, jumlah stok, status pengembalian unit, dan catatan pembayaran.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isUsingPreviewCatalog && (
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedCatalog}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {seeding ? 'Menyimpan...' : 'Terbitkan 9 Alat Awal'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('settings')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181B] bg-white border border-[#E6E6E1] rounded-lg hover:bg-[#F1F1EE] cursor-pointer whitespace-nowrap"
          >
            <Store className="w-3.5 h-3.5" />
            <span>Identitas Toko</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Alat</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6E6E1] rounded-xl p-5">
          <p className="text-xs text-[#5C5C63]">Pendapatan Lunas</p>
          <p className="mt-2 font-mono text-xl font-bold tabular-nums text-[#18181B]">
            {formatRupiah(kpis.settledRevenue)}
          </p>
        </div>
        <div className="bg-white border border-[#E6E6E1] rounded-xl p-5">
          <p className="text-xs text-[#5C5C63]">Pesanan Aktif</p>
          <p className="mt-2 font-mono text-xl font-bold tabular-nums text-[#18181B]">
            {kpis.activeOrders}
          </p>
        </div>
        <div className="bg-white border border-[#E6E6E1] rounded-xl p-5">
          <p className="text-xs text-[#5C5C63]">Total Unit Alat</p>
          <p className="mt-2 font-mono text-xl font-bold tabular-nums text-[#18181B]">
            {kpis.totalUnits}
          </p>
        </div>
        <div className="bg-white border border-[#E6E6E1] rounded-xl p-5">
          <p className="text-xs text-[#5C5C63]">Booking Terbayar</p>
          <p className="mt-2 font-mono text-xl font-bold tabular-nums text-[#18181B]">
            {kpis.paidBookings}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#E6E6E1] pb-3">
        {(
          [
            { id: 'inventory', label: `Inventaris (${equipment.length})` },
            { id: 'bookings', label: `Pesanan Masuk (${bookings.length})` },
            { id: 'payments', label: `Pembayaran (${payments.length})` },
            { id: 'settings', label: 'Identitas Toko' },
            { id: 'drive', label: 'Google Drive' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              tab === t.id
                ? 'bg-[#18181B] text-white'
                : 'text-[#5C5C63] hover:bg-[#EAEAE6]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Inventory */}
      {tab === 'inventory' && (
        <div className="bg-white border border-[#E6E6E1] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[760px]">
              <thead>
                <tr className="bg-[#F7F7F5] border-b border-[#E6E6E1] text-left text-xs text-[#5C5C63]">
                  <th className="py-3 px-4 font-semibold">Peralatan</th>
                  <th className="py-3 px-4 font-semibold">Kategori</th>
                  <th className="py-3 px-4 font-semibold text-right">Tarif / Hari</th>
                  <th className="py-3 px-4 font-semibold text-right">Stok</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEB]">
                {equipment.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#18181B]">{item.name}</p>
                      <p className="text-xs text-[#71717A]">
                        {item.brand} · {item.mount}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#5C5C63]">{item.category}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#18181B]">
                      {formatRupiah(item.dailyRate)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#18181B]">
                      {item.totalStock}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium">
                      <span className={item.isActive ? 'text-[#15803D]' : 'text-[#71717A]'}>
                        {item.isActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        disabled={isUsingPreviewCatalog}
                        onClick={() => openEditModal(item)}
                        className="px-3 py-1.5 text-xs font-medium text-[#18181B] bg-[#F7F7F5] rounded-md hover:bg-[#EAEAE6] disabled:opacity-40 cursor-pointer"
                      >
                        Ubah
                      </button>
                      {!isUsingPreviewCatalog && (
                        <button
                          type="button"
                          onClick={() => onDeleteEquipment(item.id)}
                          className="px-3 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md cursor-pointer"
                        >
                          Hapus
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Bookings */}
      {tab === 'bookings' && (
        <div className="bg-white border border-[#E6E6E1] rounded-xl overflow-hidden">
          {bookings.length === 0 ? (
            <p className="p-10 text-center text-sm text-[#5C5C63]">Belum ada pesanan masuk.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse min-w-[820px]">
                <thead>
                  <tr className="bg-[#F7F7F5] border-b border-[#E6E6E1] text-left text-xs text-[#5C5C63]">
                    <th className="py-3 px-4 font-semibold">Kode & Penyewa</th>
                    <th className="py-3 px-4 font-semibold">Jadwal</th>
                    <th className="py-3 px-4 font-semibold text-right">Total</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Kelola</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFEB]">
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="py-3 px-4">
                        <p className="font-mono text-xs font-semibold text-[#18181B]">
                          {b.bookingCode}
                        </p>
                        <p className="text-xs text-[#5C5C63]">
                          {b.customerName} · {b.customerPhone}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#3F3F46]">
                        {formatDateID(b.startDate, true)} – {formatDateID(b.endDate, true)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#18181B]">
                        {formatRupiah(b.totalAmount)}
                        <span className="block text-[10px] font-sans text-[#71717A]">
                          {paymentStatusLabel(b.paymentStatus)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#18181B]">
                        {bookingStatusLabel(b.bookingStatus)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenWhatsApp(
                              b,
                              payments.find((p) => p.bookingId === b.id) || null
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-md hover:bg-[#DCFCE7] cursor-pointer whitespace-nowrap"
                          aria-label={`Kirim notifikasi WhatsApp untuk ${b.bookingCode}`}
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>WA</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenConditionPhotos(b)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#1D4ED8] bg-[#EFF6FF] border border-[#BFDBFE] rounded-md hover:bg-[#DBEAFE] cursor-pointer whitespace-nowrap"
                        >
                          <Camera className="w-3 h-3" />
                          <span>Foto</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onPrintReceipt(
                              b,
                              payments.find((p) => p.bookingId === b.id) || null
                            )
                          }
                          className="px-2.5 py-1.5 text-[11px] font-medium text-[#18181B] bg-[#F7F7F5] border border-[#E6E6E1] rounded-md hover:bg-[#EAEAE6] cursor-pointer"
                        >
                          Cetak
                        </button>
                        {b.bookingStatus === 'pending_payment' && (
                          <button
                            type="button"
                            onClick={() => onUpdateBookingStatus(b, 'confirmed', 'paid')}
                            className="px-2.5 py-1.5 text-[11px] font-medium text-white bg-[#1D4ED8] rounded-md cursor-pointer"
                          >
                            Verifikasi Lunas
                          </button>
                        )}
                        {b.bookingStatus === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => onUpdateBookingStatus(b, 'picked_up')}
                            className="px-2.5 py-1.5 text-[11px] font-medium text-white bg-[#18181B] rounded-md cursor-pointer"
                          >
                            Unit Diambil
                          </button>
                        )}
                        {(b.bookingStatus === 'picked_up' || b.bookingStatus === 'confirmed') && (
                          <button
                            type="button"
                            onClick={() => onUpdateBookingStatus(b, 'returned')}
                            className="px-2.5 py-1.5 text-[11px] font-medium text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-md cursor-pointer"
                          >
                            Selesai Kembali
                          </button>
                        )}
                        {['pending_payment', 'confirmed'].includes(b.bookingStatus) && (
                          <button
                            type="button"
                            onClick={() => onUpdateBookingStatus(b, 'cancelled')}
                            className="px-2.5 py-1.5 text-[11px] font-medium text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md cursor-pointer"
                          >
                            Batalkan
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Payments */}
      {tab === 'payments' && (
        <div className="bg-white border border-[#E6E6E1] rounded-xl overflow-hidden">
          {payments.length === 0 ? (
            <p className="p-10 text-center text-sm text-[#5C5C63]">Belum ada transaksi tercatat.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse min-w-[700px]">
                <thead>
                  <tr className="bg-[#F7F7F5] border-b border-[#E6E6E1] text-left text-xs text-[#5C5C63]">
                    <th className="py-3 px-4 font-semibold">Kode Booking</th>
                    <th className="py-3 px-4 font-semibold">Kanal</th>
                    <th className="py-3 px-4 font-semibold">Kode Pembayaran</th>
                    <th className="py-3 px-4 font-semibold text-right">Nominal</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEFEB]">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#18181B]">
                        {p.bookingCode}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#3F3F46]">{p.providerLabel}</td>
                      <td className="py-3 px-4 font-mono text-xs text-[#5C5C63]">{p.accountCode}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#18181B]">
                        {formatRupiah(p.amount)}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium">
                        <span
                          className={
                            p.status === 'settled' ? 'text-[#15803D]' : 'text-[#B45309]'
                          }
                        >
                          {paymentStatusLabel(p.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Store Identity, Address, Logo & Stamp Settings */}
      {tab === 'settings' && (
        <StoreSettingsPanel
          storeSettings={storeSettings}
          onSaveStoreSettings={onSaveStoreSettings}
        />
      )}

      {/* Tab 5: Google Drive Archive */}
      {tab === 'drive' && (
        <DrivePanel
          storeName={storeSettings.storeName}
          driveToken={driveToken}
          connectingDrive={connectingDrive}
          onConnectDrive={onConnectDrive}
          onDisconnectDrive={onDisconnectDrive}
        />
      )}

      {/* Equipment Add/Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-white rounded-2xl border border-[#E6E6E1] max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E6E6E1] flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#18181B]">
                {isNewItem ? 'Tambah Peralatan Baru' : `Ubah ${form.name}`}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg border border-[#E6E6E1] flex items-center justify-center text-[#5C5C63] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              id="equipment-form"
              onSubmit={handleSubmitEquipment}
              className="p-6 overflow-y-auto space-y-3.5 text-sm"
            >
              {errorMsg && (
                <p className="p-3 text-xs rounded-lg bg-[#FEF2F2] text-[#B91C1C]">{errorMsg}</p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C5C63] mb-1">Merek</label>
                  <input
                    required
                    value={form.brand}
                    maxLength={FIELD_LIMITS.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    className="w-full h-9 px-3 bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C5C63] mb-1">Nama Model</label>
                  <input
                    required
                    value={form.name}
                    maxLength={FIELD_LIMITS.equipmentName}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full h-9 px-3 bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C5C63] mb-1">Kategori</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as EquipmentCategory })
                    }
                    className="w-full h-9 px-2 bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
                  >
                    {EQUIPMENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C5C63] mb-1">Mount</label>
                  <input
                    required
                    value={form.mount}
                    maxLength={FIELD_LIMITS.mount}
                    onChange={(e) => setForm({ ...form, mount: e.target.value })}
                    className="w-full h-9 px-3 bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C5C63] mb-1">Aset Visual</label>
                  <select
                    value={form.imageKey}
                    onChange={(e) => setForm({ ...form, imageKey: e.target.value })}
                    className="w-full h-9 px-2 bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
                  >
                    {IMAGE_KEY_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C5C63] mb-1">
                    Tarif / Hari (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100000000}
                    value={form.dailyRate}
                    onChange={(e) => setForm({ ...form, dailyRate: Number(e.target.value) })}
                    className="w-full h-9 px-3 font-mono bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C5C63] mb-1">
                    Deposit (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={200000000}
                    value={form.depositAmount}
                    onChange={(e) => setForm({ ...form, depositAmount: Number(e.target.value) })}
                    className="w-full h-9 px-3 font-mono bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C5C63] mb-1">Total Stok</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100}
                    value={form.totalStock}
                    onChange={(e) => setForm({ ...form, totalStock: Number(e.target.value) })}
                    className="w-full h-9 px-3 font-mono bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5C5C63] mb-1">Kondisi</label>
                  <input
                    required
                    value={form.condition}
                    maxLength={FIELD_LIMITS.condition}
                    onChange={(e) => setForm({ ...form, condition: e.target.value })}
                    className="w-full h-9 px-3 bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5C5C63] mb-1">
                    Diskon ≥5 Hari (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={form.weeklyDiscountPct}
                    onChange={(e) =>
                      setForm({ ...form, weeklyDiscountPct: Number(e.target.value) })
                    }
                    className="w-full h-9 px-3 font-mono bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C5C63] mb-1">Ringkasan</label>
                <textarea
                  required
                  rows={2}
                  maxLength={FIELD_LIMITS.summary}
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  className="w-full p-2.5 bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5C5C63] mb-1">
                  Spesifikasi (1 poin per baris, maks. 8)
                </label>
                <textarea
                  rows={3}
                  value={form.specsText}
                  onChange={(e) => setForm({ ...form, specsText: e.target.value })}
                  className="w-full p-2.5 bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#3F3F46] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                />
                <span>Aktif ditampilkan di katalog penyewa</span>
              </label>
            </form>

            <div className="px-6 py-4 border-t border-[#E6E6E1] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[#5C5C63] hover:bg-[#F7F7F5] rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                form="equipment-form"
                disabled={saving}
                className="px-5 py-2 text-xs font-medium text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan Peralatan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
