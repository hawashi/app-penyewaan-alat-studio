import type { User } from 'firebase/auth';
import { Camera, ChevronDown, ChevronUp, LogOut, MessageCircle, Printer, Route, UserCog } from 'lucide-react';
import { useState } from 'react';
import { fetchBookingItems } from '../services/rentalService';
import type { Booking, BookingItem, PaymentRecord, UserProfile } from '../types';
import {
  bookingStatusLabel,
  formatDateID,
  formatRupiah,
  paymentStatusLabel,
} from '../utils/format';
import { AuthGateCard } from './AuthGateCard';

interface BookingsViewProps {
  storeName: string;
  storeAddress?: string;
  user: User | null;
  userProfile: UserProfile | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onEditProfile: () => void;
  bookings: Booking[];
  payments: PaymentRecord[];
  loading: boolean;
  onPayBooking: (booking: Booking, payment: PaymentRecord) => void;
  onCancelBooking: (booking: Booking) => Promise<void>;
  onPrintReceipt: (booking: Booking, payment?: PaymentRecord | null) => void;
  onTrackBooking: (bookingId: string) => void;
  onOpenConditionPhotos: (booking: Booking) => void;
  onOpenWhatsApp: (booking: Booking, payment?: PaymentRecord | null) => void;
  onBrowseCatalog: () => void;
}

export function BookingsView({
  storeName,
  storeAddress,
  user,
  userProfile,
  authLoading,
  onSignIn,
  onSignOut,
  onEditProfile,
  bookings,
  payments,
  loading,
  onPayBooking,
  onCancelBooking,
  onPrintReceipt,
  onTrackBooking,
  onOpenConditionPhotos,
  onOpenWhatsApp,
  onBrowseCatalog,
}: BookingsViewProps) {
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'done'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [itemsCache, setItemsCache] = useState<Record<string, BookingItem[]>>({});
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  if (!user) {
    return (
      <section className="max-w-[1200px] mx-auto px-5 md:px-8 py-12">
        <AuthGateCard
          title="Riwayat Pesanan & Pembayaran"
          description="Masuk dengan akun Google Anda untuk melihat status booking, melanjutkan pembayaran tertunda, dan mengunduh bukti transaksi."
          onSignIn={onSignIn}
          loading={authLoading}
        />
      </section>
    );
  }

  const filtered = bookings.filter((b) => {
    if (filterStatus === 'active') {
      return ['pending_payment', 'confirmed', 'picked_up'].includes(b.bookingStatus);
    }
    if (filterStatus === 'done') {
      return ['returned', 'cancelled'].includes(b.bookingStatus);
    }
    return true;
  });

  const handleToggleExpand = async (bookingId: string) => {
    if (expandedId === bookingId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(bookingId);
    if (!itemsCache[bookingId]) {
      try {
        const list = await fetchBookingItems(bookingId);
        setItemsCache((prev) => ({ ...prev, [bookingId]: list }));
      } catch {
        // leave summary visible
      }
    }
  };

  const handleCancel = async (booking: Booking) => {
    setCancellingId(booking.id);
    try {
      await onCancelBooking(booking);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <section className="max-w-[1200px] mx-auto px-5 md:px-8 py-8 md:py-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E6E1]">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-[-0.025em] text-[#18181B]">
            Pesanan Saya
          </h1>
          <p className="mt-1 text-sm text-[#5C5C63]">
            Masuk sebagai{' '}
            <span className="font-medium text-[#14161A]">
              {userProfile?.displayName || user.displayName || user.email}
            </span>{' '}
            · {user.email}
            {userProfile?.phone ? ` · ${userProfile.phone}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={onEditProfile}
            className="inline-flex items-center gap-2 h-9 px-3.5 text-xs font-medium text-white bg-[#14161A] rounded-lg hover:bg-[#27272A] cursor-pointer whitespace-nowrap"
          >
            <UserCog className="w-3.5 h-3.5" />
            <span>Ubah Profil</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 h-9 px-3.5 text-xs font-medium text-[#3F3F46] bg-white border border-[#E6E6E1] rounded-lg hover:bg-[#F1F1EE] cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="mt-5 flex items-center gap-1.5">
        {(
          [
            { id: 'all', label: `Semua (${bookings.length})` },
            { id: 'active', label: 'Aktif & Menunggu Bayar' },
            { id: 'done', label: 'Selesai / Batal' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterStatus(tab.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              filterStatus === tab.id
                ? 'bg-[#18181B] text-white'
                : 'text-[#5C5C63] hover:bg-[#EAEAE6]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="mt-6 space-y-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="h-28 bg-white border border-[#E6E6E1] rounded-xl animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-8 bg-white border border-[#E6E6E1] rounded-xl p-12 text-center">
          <p className="text-base font-semibold text-[#18181B]">Belum ada pesanan di daftar ini</p>
          <p className="mt-1.5 text-sm text-[#5C5C63]">
            Pilih peralatan dari katalog untuk melakukan booking online pertama Anda.
          </p>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="mt-5 px-4 py-2.5 text-sm font-medium text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] cursor-pointer"
          >
            Buka Katalog
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {filtered.map((b) => {
            const payment = payments.find((p) => p.bookingId === b.id);
            const isExpanded = expandedId === b.id;
            const items = itemsCache[b.id] || [];
            const canPay = b.bookingStatus === 'pending_payment' && b.paymentStatus === 'unpaid' && payment;
            const canCancel = b.bookingStatus === 'pending_payment' || b.bookingStatus === 'confirmed';

            return (
              <div
                key={b.id}
                className="bg-white border border-[#E6E6E1] rounded-xl overflow-hidden"
              >
                <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5C63]">
                      <span className="font-mono font-semibold text-[#18181B]">{b.bookingCode}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          b.bookingStatus === 'cancelled'
                            ? 'text-[#B91C1C] font-medium'
                            : b.bookingStatus === 'pending_payment'
                              ? 'text-[#B45309] font-medium'
                              : 'text-[#15803D] font-medium'
                        }
                      >
                        {bookingStatusLabel(b.bookingStatus)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Bayar: {paymentStatusLabel(b.paymentStatus)}</span>
                    </div>

                    <p className="text-sm font-medium text-[#18181B]">
                      {b.itemsSummary.join(', ')}
                    </p>
                    <p className="text-xs text-[#71717A] font-mono tabular-nums">
                      {formatDateID(b.startDate, true)} – {formatDateID(b.endDate, false)} ({b.rentalDays}{' '}
                      hari) · {b.pickupMethod === 'delivery' ? 'Kurir Jakarta' : 'Ambil di Studio'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 md:justify-end">
                    <div className="text-left md:text-right mr-2">
                      <p className="font-mono text-base font-bold tabular-nums text-[#18181B]">
                        {formatRupiah(b.totalAmount)}
                      </p>
                      <p className="text-[11px] text-[#71717A]">
                        Termasuk deposit {formatRupiah(b.depositTotal)}
                      </p>
                    </div>

                    {canPay && (
                      <button
                        type="button"
                        onClick={() => onPayBooking(b, payment)}
                        className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
                      >
                        Bayar Sekarang
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onTrackBooking(b.id)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#14161A] bg-white border border-[#E2E2DC] rounded-lg hover:bg-[#F1F1EE] cursor-pointer whitespace-nowrap"
                    >
                      <Route className="w-3.5 h-3.5" />
                      <span>Lacak</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenConditionPhotos(b)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg hover:bg-[#DBEAFE] cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Foto Kondisi</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenWhatsApp(b, payment || null)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg hover:bg-[#DCFCE7] cursor-pointer whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onPrintReceipt(b, payment || null)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#14161A] bg-white border border-[#E2E2DC] rounded-lg hover:bg-[#F1F1EE] cursor-pointer whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Cetak Bukti</span>
                    </button>

                    {canCancel && (
                      <button
                        type="button"
                        disabled={cancellingId === b.id}
                        onClick={() => handleCancel(b)}
                        className="px-3 py-2 text-xs font-medium text-[#B91C1C] bg-white border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {cancellingId === b.id ? 'Membatalkan...' : 'Batalkan'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleExpand(b.id)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#3F3F46] bg-[#F7F7F5] rounded-lg hover:bg-[#EAEAE6] cursor-pointer whitespace-nowrap"
                    >
                      <span>Rincian</span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-5 py-4 bg-[#FAFAFA] border-t border-[#EFEFEB] text-xs space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-3 border-b border-[#EFEFEB]">
                      <div>
                        <p className="text-[#71717A]">Penyewa</p>
                        <p className="font-medium text-[#18181B] mt-0.5">
                          {b.customerName} ({b.customerPhone})
                        </p>
                      </div>
                      <div>
                        <p className="text-[#71717A]">Metode Pembayaran</p>
                        <p className="font-medium text-[#18181B] mt-0.5">
                          {payment?.providerLabel || b.paymentMethod}
                          {b.paymentRef ? ` · ${b.paymentRef}` : ''}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#71717A]">Pengambilan / Alamat</p>
                        <p className="font-medium text-[#18181B] mt-0.5">
                          {b.pickupMethod === 'delivery'
                            ? b.deliveryAddress
                            : storeAddress
                              ? `${storeName} — ${storeAddress}`
                              : `Studio ${storeName}`}
                        </p>
                      </div>
                    </div>

                    {items.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {items.map((item) => (
                          <div key={item.id} className="flex justify-between tabular-nums">
                            <span className="text-[#3F3F46]">
                              {item.brand} {item.name} ×{item.quantity} ({item.rentalDays} hari)
                            </span>
                            <span className="font-mono text-[#18181B]">
                              {formatRupiah(item.lineSubtotal)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {b.discountAmount > 0 && (
                      <div className="flex justify-between text-[#1D4ED8] tabular-nums">
                        <span>Diskon Durasi</span>
                        <span className="font-mono">-{formatRupiah(b.discountAmount)}</span>
                      </div>
                    )}
                    {b.deliveryFee > 0 && (
                      <div className="flex justify-between text-[#5C5C63] tabular-nums">
                        <span>Ongkir Kurir</span>
                        <span className="font-mono">{formatRupiah(b.deliveryFee)}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
