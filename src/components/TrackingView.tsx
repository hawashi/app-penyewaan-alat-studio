import type { User } from 'firebase/auth';
import {
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  MapPin,
  MessageCircle,
  PackageCheck,
  Printer,
  RotateCcw,
  Search,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fetchBookingItems, fetchConditionPhotos } from '../services/rentalService';
import type { Booking, BookingItem, ConditionPhoto, PaymentRecord } from '../types';
import {
  bookingStatusLabel,
  formatDateID,
  formatRupiah,
  paymentStatusLabel,
} from '../utils/format';
import { AuthGateCard } from './AuthGateCard';

interface TrackingViewProps {
  storeName: string;
  storeAddress?: string;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  bookings: Booking[];
  payments: PaymentRecord[];
  initialBookingId?: string | null;
  onPrintReceipt: (booking: Booking, payment?: PaymentRecord | null) => void;
  onPayBooking: (booking: Booking, payment: PaymentRecord) => void;
  onOpenConditionPhotos: (booking: Booking) => void;
  onOpenWhatsApp: (booking: Booking, payment?: PaymentRecord | null) => void;
  photoRefreshKey?: number;
  onBrowseCatalog: () => void;
}

interface StageDef {
  id: string;
  label: string;
  description: string;
  icon: typeof ClipboardCheck;
}

const RENTAL_STAGES: StageDef[] = [
  {
    id: 'created',
    label: 'Booking Dibuat',
    description: 'Pesanan masuk dan stok dikunci sementara untuk jadwal Anda.',
    icon: ClipboardCheck,
  },
  {
    id: 'paid',
    label: 'Pembayaran Lunas',
    description: 'Tagihan sewa & deposit telah diverifikasi oleh sistem.',
    icon: CreditCard,
  },
  {
    id: 'prep',
    label: 'Persiapan & Cek Fisik',
    description: 'Tim studio membersihkan sensor, lensa, dan mengisi penuh baterai.',
    icon: Camera,
  },
  {
    id: 'active',
    label: 'Unit Sedang Disewa',
    description: 'Peralatan telah diserahterimakan dan aktif digunakan produksi.',
    icon: PackageCheck,
  },
  {
    id: 'returned',
    label: 'Selesai & Retur',
    description: 'Unit kembali lengkap dalam kondisi baik, deposit diproses kembali.',
    icon: RotateCcw,
  },
];

function getActiveStageIndex(booking: Booking): number {
  if (booking.bookingStatus === 'cancelled') return -1;
  if (booking.bookingStatus === 'returned') return 4;
  if (booking.bookingStatus === 'picked_up') return 3;
  if (booking.bookingStatus === 'confirmed') return 2;
  if (booking.paymentStatus === 'paid') return 2;
  return 0;
}

function formatDateTimeShort(ts?: { toDate?: () => Date }): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Tercatat';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts.toDate());
}

export function TrackingView({
  storeName,
  storeAddress,
  user,
  authLoading,
  onSignIn,
  bookings,
  payments,
  initialBookingId,
  onPrintReceipt,
  onPayBooking,
  onOpenConditionPhotos,
  onOpenWhatsApp,
  photoRefreshKey = 0,
  onBrowseCatalog,
}: TrackingViewProps) {
  const [queryText, setQueryText] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(initialBookingId || null);
  const [items, setItems] = useState<BookingItem[]>([]);
  const [conditionPhotos, setConditionPhotos] = useState<ConditionPhoto[]>([]);

  useEffect(() => {
    if (initialBookingId) {
      setSelectedId(initialBookingId);
    } else if (!selectedId && bookings.length > 0) {
      setSelectedId(bookings[0].id);
    }
  }, [initialBookingId, bookings, selectedId]);

  const activeBooking = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (q) {
      const match = bookings.find(
        (b) =>
          b.bookingCode.toLowerCase().includes(q) ||
          b.paymentRef.toLowerCase().includes(q) ||
          b.customerName.toLowerCase().includes(q)
      );
      if (match) return match;
      return null;
    }
    return bookings.find((b) => b.id === selectedId) || bookings[0] || null;
  }, [bookings, queryText, selectedId]);

  useEffect(() => {
    if (!activeBooking) {
      setItems([]);
      setConditionPhotos([]);
      return;
    }
    let alive = true;
    fetchBookingItems(activeBooking.id)
      .then((res) => {
        if (alive) setItems(res);
      })
      .catch(() => {
        if (alive) setItems([]);
      });
    fetchConditionPhotos(activeBooking.id)
      .then((res) => {
        if (alive) setConditionPhotos(res);
      })
      .catch(() => {
        if (alive) setConditionPhotos([]);
      });
    return () => {
      alive = false;
    };
  }, [activeBooking, photoRefreshKey]);

  if (!user) {
    return (
      <section className="max-w-[1200px] mx-auto px-5 md:px-8 py-12">
        <AuthGateCard
          title="Lacak Proses Peminjaman"
          description="Masuk dengan akun Google Anda untuk memantau tahapan peminjaman mulai dari verifikasi pembayaran, persiapan unit, serah terima, hingga pengembalian."
          onSignIn={onSignIn}
          loading={authLoading}
        />
      </section>
    );
  }

  const activePayment = activeBooking
    ? payments.find((p) => p.bookingId === activeBooking.id) || null
    : null;
  const stageIndex = activeBooking ? getActiveStageIndex(activeBooking) : 0;
  const progressPct =
    stageIndex < 0 ? 0 : Math.min(100, Math.round(((stageIndex + 1) / RENTAL_STAGES.length) * 100));
  const beforePhotos = conditionPhotos.filter((p) => p.phase === 'before');
  const afterPhotos = conditionPhotos.filter((p) => p.phase === 'after');

  return (
    <section className="max-w-[1200px] mx-auto px-5 md:px-8 py-8 md:py-12 space-y-8">
      {/* Header + Search */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-[#E6E6E1]">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-[-0.025em] text-[#14161A]">
            Tracking Proses Peminjaman
          </h1>
          <p className="mt-1.5 text-sm text-[#52525B]">
            Pantau setiap tahapan peminjaman dan cetak bukti bayar resmi langsung dari sini.
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Cari kode booking (mis. LK-2612...)"
            className="w-full h-10 pl-9 pr-3 text-sm font-mono bg-white border border-[#E6E6E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
          />
        </div>
      </div>

      {bookings.length === 0 ? (
        <div className="bg-white border border-[#E6E6E1] rounded-2xl p-12 text-center">
          <p className="text-base font-semibold text-[#14161A]">Belum ada peminjaman untuk dilacak</p>
          <p className="mt-1.5 text-sm text-[#52525B]">
            Setelah Anda melakukan booking, status perjalanan unit akan tampil real-time di halaman ini.
          </p>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="mt-5 px-5 py-2.5 text-sm font-medium text-white bg-[#14161A] rounded-lg hover:bg-[#27272A] cursor-pointer"
          >
            Pilih Peralatan
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Selector List */}
          <div className="lg:col-span-4 space-y-2.5">
            <p className="text-xs font-semibold text-[#52525B] px-1">
              Daftar Pesanan ({bookings.length})
            </p>
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {bookings.map((b) => {
                const selected = activeBooking?.id === b.id;
                const cancelled = b.bookingStatus === 'cancelled';
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setQueryText('');
                      setSelectedId(b.id);
                    }}
                    className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#111318] text-white border-[#111318]'
                        : 'bg-white text-[#14161A] border-[#E6E6E1] hover:border-[#C8C8C0]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold">{b.bookingCode}</span>
                      <span
                        className={
                          selected
                            ? 'text-[#93C5FD]'
                            : cancelled
                              ? 'text-[#B91C1C]'
                              : b.bookingStatus === 'pending_payment'
                                ? 'text-[#B45309]'
                                : 'text-[#15803D]'
                        }
                      >
                        {bookingStatusLabel(b.bookingStatus)}
                      </span>
                    </div>
                    <p
                      className={`mt-1.5 text-sm font-medium truncate ${
                        selected ? 'text-white' : 'text-[#14161A]'
                      }`}
                    >
                      {b.itemsSummary.join(', ')}
                    </p>
                    <p
                      className={`mt-1 text-[11px] font-mono tabular-nums ${
                        selected ? 'text-[#A1A1AA]' : 'text-[#71717A]'
                      }`}
                    >
                      {formatDateID(b.startDate, true)} – {formatDateID(b.endDate, true)} ·{' '}
                      {formatRupiah(b.totalAmount)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Live Timeline Panel */}
          <div className="lg:col-span-8">
            {!activeBooking ? (
              <div className="bg-white border border-[#E6E6E1] rounded-2xl p-10 text-center text-sm text-[#52525B]">
                Kode booking <span className="font-mono text-[#14161A]">{queryText}</span> tidak
                ditemukan pada akun Anda.
              </div>
            ) : (
              <div className="bg-white border border-[#E6E6E1] rounded-2xl overflow-hidden">
                {/* Dark Status Header */}
                <div className="dark-band-surface text-white p-6 md:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                  <div>
                    <p className="text-xs font-mono text-[#93C5FD]">{activeBooking.bookingCode}</p>
                    <h2 className="mt-1.5 text-2xl font-bold tracking-[-0.02em]">
                      {bookingStatusLabel(activeBooking.bookingStatus)}
                    </h2>
                    <p className="mt-1 text-xs text-[#A1A1AA]">
                      Pembayaran: {paymentStatusLabel(activeBooking.paymentStatus)}
                      {activeBooking.paymentRef ? ` · ${activeBooking.paymentRef}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {activeBooking.bookingStatus === 'pending_payment' &&
                      activeBooking.paymentStatus === 'unpaid' &&
                      activePayment && (
                        <button
                          type="button"
                          onClick={() => onPayBooking(activeBooking, activePayment)}
                          className="px-4 py-2.5 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Bayar Sekarang
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => onOpenWhatsApp(activeBooking, activePayment)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-[#15803D] rounded-lg hover:bg-[#166534] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Notifikasi WA</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onPrintReceipt(activeBooking, activePayment)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-[#14161A] bg-white rounded-lg hover:bg-[#F1F1EE] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Cetak Bukti Bayar</span>
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                {activeBooking.bookingStatus !== 'cancelled' && (
                  <div className="px-6 md:px-7 pt-5 pb-2 border-b border-[#EFEFEB]">
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="font-medium text-[#14161A]">
                        Progres Peminjaman (Tahap {stageIndex + 1} dari {RENTAL_STAGES.length})
                      </span>
                      <span className="font-mono font-semibold text-[#2563EB] tabular-nums">
                        {progressPct}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#EFEFEB] overflow-hidden">
                      <div
                        className="h-full bg-[#2563EB] transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Vertical Milestone Timeline */}
                <div className="p-6 md:p-7">
                  {activeBooking.bookingStatus === 'cancelled' ? (
                    <div className="p-5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-start gap-3">
                      <XCircle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-semibold text-[#B91C1C]">Pesanan Dibatalkan</p>
                        <p className="mt-1 text-xs text-[#7F1D1D] leading-relaxed">
                          Reservasi stok telah dilepas kembali ke katalog. Jika sudah terlanjur
                          melakukan pembayaran, hubungi studio dengan menyertakan kode booking.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <ol className="space-y-0">
                      {RENTAL_STAGES.map((stage, idx) => {
                        const completed = idx < stageIndex || activeBooking.bookingStatus === 'returned';
                        const current = idx === stageIndex && activeBooking.bookingStatus !== 'returned';
                        const Icon = stage.icon;
                        const isLast = idx === RENTAL_STAGES.length - 1;

                        let metaText = '';
                        if (idx === 0) metaText = formatDateTimeShort(activeBooking.createdAt);
                        if (idx === 1 && activeBooking.paymentStatus === 'paid') {
                          metaText = activePayment?.providerLabel || 'Terverifikasi';
                        }
                        if (idx === 3) {
                          metaText = `${formatDateID(activeBooking.startDate, true)} – ${formatDateID(activeBooking.endDate, true)}`;
                        }

                        return (
                          <li key={stage.id} className="flex gap-4">
                            <div className="flex flex-col items-center">
                              <div
                                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                                  completed
                                    ? 'bg-[#15803D] border-[#15803D] text-white'
                                    : current
                                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                                      : 'bg-[#F6F6F3] border-[#E6E6E1] text-[#A1A1AA]'
                                }`}
                              >
                                {completed ? (
                                  <Check className="w-4 h-4" strokeWidth={2.5} />
                                ) : (
                                  <Icon className="w-4 h-4" strokeWidth={1.85} />
                                )}
                              </div>
                              {!isLast && (
                                <div
                                  className={`w-[2px] flex-1 min-h-[28px] my-1 ${
                                    completed ? 'bg-[#15803D]' : 'bg-[#E6E6E1]'
                                  }`}
                                />
                              )}
                            </div>

                            <div className="pb-6 flex-1 min-w-0">
                              <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <p
                                  className={`text-sm font-semibold ${
                                    completed || current ? 'text-[#14161A]' : 'text-[#71717A]'
                                  }`}
                                >
                                  {stage.label}
                                </p>
                                {metaText && (
                                  <span className="text-[11px] font-mono text-[#71717A]">
                                    {metaText}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs text-[#52525B] leading-relaxed">
                                {stage.description}
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {/* Equipment & Pickup Summary */}
                  <div className="mt-4 pt-5 border-t border-[#E6E6E1] grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                    <div>
                      <p className="font-semibold text-[#14161A] mb-2">Unit yang Disewa</p>
                      <div className="space-y-1.5">
                        {items.length > 0 ? (
                          items.map((item) => (
                            <div key={item.id} className="flex justify-between gap-2">
                              <span className="text-[#3F3F46]">
                                {item.brand} {item.name} ×{item.quantity}
                              </span>
                              <span className="font-mono tabular-nums text-[#14161A]">
                                {formatRupiah(item.lineSubtotal)}
                              </span>
                            </div>
                          ))
                        ) : (
                          <p className="text-[#3F3F46]">{activeBooking.itemsSummary.join(', ')}</p>
                        )}
                      </div>
                      <div className="mt-3 pt-2 border-t border-[#EFEFEB] flex justify-between font-semibold text-[#14161A]">
                        <span>Total Transaksi</span>
                        <span className="font-mono tabular-nums">
                          {formatRupiah(activeBooking.totalAmount)}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="font-semibold text-[#14161A] mb-2">Pengambilan & Jadwal</p>
                      <p className="flex items-start gap-2 text-[#3F3F46]">
                        <MapPin className="w-3.5 h-3.5 mt-0.5 text-[#71717A] shrink-0" />
                        <span>
                          {activeBooking.pickupMethod === 'delivery'
                            ? activeBooking.deliveryAddress
                            : `${storeName} — ${storeAddress || 'Jl. Kemang Selatan VIII No. 14, Jakarta Selatan'}`}
                        </span>
                      </p>
                      <p className="flex items-center gap-2 text-[#3F3F46]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                        <span className="font-mono tabular-nums">
                          {formatDateID(activeBooking.startDate, true)} –{' '}
                          {formatDateID(activeBooking.endDate, false)} ({activeBooking.rentalDays} hr)
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Condition Photo Documentation Preview */}
                  <div className="mt-5 pt-5 border-t border-[#E6E6E1]">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                      <div>
                        <p className="text-sm font-semibold text-[#14161A]">
                          Dokumentasi Foto Kondisi Barang
                        </p>
                        <p className="text-xs text-[#52525B] mt-0.5">
                          Bukti visual fisik unit sebelum disewa dan sesudah dikembalikan.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenConditionPhotos(activeBooking)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Buka / Unggah Foto</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {(
                        [
                          { key: 'before', title: 'Sebelum Disewa', list: beforePhotos },
                          { key: 'after', title: 'Sesudah Disewa', list: afterPhotos },
                        ] as const
                      ).map((group) => (
                        <button
                          key={group.key}
                          type="button"
                          onClick={() => onOpenConditionPhotos(activeBooking)}
                          className="text-left p-3.5 rounded-xl bg-[#F6F6F3] border border-[#E6E6E1] hover:border-[#2563EB]/40 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs mb-2.5">
                            <span className="font-semibold text-[#14161A]">{group.title}</span>
                            <span className="font-mono tabular-nums text-[#52525B]">
                              {group.list.length} foto
                            </span>
                          </div>
                          {group.list.length === 0 ? (
                            <p className="text-[11px] text-[#71717A] py-3">
                              Belum ada foto {group.title.toLowerCase()}. Klik untuk menambahkan.
                            </p>
                          ) : (
                            <div className="grid grid-cols-3 gap-2">
                              {group.list.slice(0, 3).map((photo) => (
                                <div
                                  key={photo.id}
                                  className="aspect-square rounded-lg overflow-hidden bg-white border border-[#E6E6E1]"
                                >
                                  <img
                                    src={photo.imageData}
                                    alt={`${photo.equipmentName} (${group.title})`}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              ))}
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
