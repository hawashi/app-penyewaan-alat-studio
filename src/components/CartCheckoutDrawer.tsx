import type { User } from 'firebase/auth';
import { CheckCircle2, Copy, MessageCircle, Minus, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PAYMENT_METHODS } from '../data/catalog';
import type {
  Booking,
  CartItem,
  Equipment,
  PaymentMethod,
  PaymentRecord,
  PickupMethod,
  StockReservation,
  UserProfile,
} from '../types';
import { FIELD_LIMITS } from '../types';
import {
  DELIVERY_FEE_FLAT,
  diffDaysInclusive,
  formatDateID,
  formatRupiah,
  getAvailableStockForRange,
  parseFirestoreErrorMessage,
  todayISO,
} from '../utils/format';
import { AuthGateCard } from './AuthGateCard';
import { GearVisual } from './GearVisual';
import { QrisGraphic } from './PaymentVisual';

type CheckoutStep = 'bag' | 'details' | 'invoice' | 'receipt';

interface ActiveInvoiceState {
  booking: Booking;
  payment: PaymentRecord;
}

interface CartCheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  equipment: Equipment[];
  reservations: StockReservation[];
  startDate: string;
  endDate: string;
  onDateChange: (start: string, end: string) => void;
  onUpdateQty: (equipmentId: string, nextQty: number) => void;
  onRemoveItem: (equipmentId: string) => void;
  onClearCart: () => void;
  user: User | null;
  userProfile: UserProfile | null;
  onSignIn: () => void;
  authLoading: boolean;
  isUsingPreviewCatalog: boolean;
  isAdmin: boolean;
  onSeedCatalog: () => Promise<void>;
  onCreateBooking: (payload: {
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
  }) => Promise<ActiveInvoiceState>;
  onSettlePayment: (booking: Booking, payment: PaymentRecord) => Promise<string>;
  externalInvoice?: ActiveInvoiceState | null;
  onClearExternalInvoice?: () => void;
  onViewBookings: () => void;
  onPrintReceipt: (booking: Booking, payment?: PaymentRecord | null) => void;
  onOpenWhatsApp: (booking: Booking, payment?: PaymentRecord | null) => void;
  onTrackBooking: (bookingId: string) => void;
  onEditProfile: () => void;
  storeName: string;
  storeAddress?: string;
}

export function CartCheckoutDrawer({
  open,
  onClose,
  cart,
  equipment,
  reservations,
  startDate,
  endDate,
  onDateChange,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  user,
  userProfile,
  onSignIn,
  authLoading,
  isUsingPreviewCatalog,
  isAdmin,
  onSeedCatalog,
  onCreateBooking,
  onSettlePayment,
  externalInvoice,
  onClearExternalInvoice,
  onViewBookings,
  onPrintReceipt,
  onOpenWhatsApp,
  onTrackBooking,
  onEditProfile,
  storeName,
  storeAddress,
}: CartCheckoutDrawerProps) {
  const [step, setStep] = useState<CheckoutStep>('bag');
  const [pickupMethod, setPickupMethod] = useState<PickupMethod>('studio');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('qris');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [idCardRef, setIdCardRef] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [settling, setSettling] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [invoice, setInvoice] = useState<ActiveInvoiceState | null>(null);
  const [receiptRef, setReceiptRef] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(900);

  useEffect(() => {
    if (externalInvoice && open) {
      setInvoice(externalInvoice);
      setStep('invoice');
      setSecondsLeft(900);
      setErrorMsg('');
    }
  }, [externalInvoice, open]);

  useEffect(() => {
    if (userProfile) {
      setCustomerName(userProfile.displayName || user?.displayName || '');
      setCustomerPhone(userProfile.phone || '');
      setDeliveryAddress(userProfile.defaultAddress || '');
    } else if (user) {
      setCustomerName((prev) => prev || user.displayName || '');
    }
  }, [user, userProfile]);

  useEffect(() => {
    if (step !== 'invoice' || !open) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step, open]);

  const rentalDays = diffDaysInclusive(startDate, endDate);

  const detailedItems = useMemo(() => {
    return cart
      .map((ci) => {
        const eq = equipment.find((e) => e.id === ci.equipmentId);
        if (!eq) return null;
        const available = getAvailableStockForRange(
          eq.id,
          eq.totalStock,
          startDate,
          endDate,
          reservations
        );
        const lineSubtotal = eq.dailyRate * ci.quantity * rentalDays;
        const lineDiscount =
          rentalDays >= 5 ? Math.round((lineSubtotal * eq.weeklyDiscountPct) / 100) : 0;
        const lineDeposit = eq.depositAmount * ci.quantity;
        return {
          equipment: eq,
          quantity: ci.quantity,
          available,
          lineSubtotal,
          lineDiscount,
          lineDeposit,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [cart, equipment, startDate, endDate, reservations, rentalDays]);

  const totals = useMemo(() => {
    const subtotal = detailedItems.reduce((s, i) => s + i.lineSubtotal, 0);
    const discountAmount = detailedItems.reduce((s, i) => s + i.lineDiscount, 0);
    const depositTotal = detailedItems.reduce((s, i) => s + i.lineDeposit, 0);
    const deliveryFee = pickupMethod === 'delivery' && detailedItems.length > 0 ? DELIVERY_FEE_FLAT : 0;
    const totalAmount = subtotal - discountAmount + deliveryFee + depositTotal;
    return { subtotal, discountAmount, deliveryFee, depositTotal, totalAmount };
  }, [detailedItems, pickupMethod]);

  const hasStockConflict = detailedItems.some((item) => item.quantity > item.available);

  if (!open) return null;

  const handleClose = () => {
    if (externalInvoice && onClearExternalInvoice) {
      onClearExternalInvoice();
    }
    setErrorMsg('');
    if (step === 'receipt' || step === 'invoice') {
      setStep('bag');
      setInvoice(null);
    }
    onClose();
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (hasStockConflict) {
      setErrorMsg('Sebagian unit melebihi sisa stok di tanggal terpilih. Sesuaikan jumlah unit.');
      return;
    }
    if (customerName.trim().length < 2) {
      setErrorMsg('Nama lengkap wajib diisi minimal 2 karakter.');
      return;
    }
    if (customerPhone.trim().length < 6) {
      setErrorMsg('Nomor WhatsApp/HP wajib diisi dengan benar.');
      return;
    }
    if (idCardRef.trim().length < 2) {
      setErrorMsg('Masukkan 4 digit terakhir KTP atau keterangan identitas penjamin.');
      return;
    }
    if (pickupMethod === 'delivery' && deliveryAddress.trim().length < 10) {
      setErrorMsg('Mohon lengkapi alamat pengantaran di area Jakarta.');
      return;
    }

    setSubmitting(true);
    try {
      if (isUsingPreviewCatalog && isAdmin) {
        await onSeedCatalog();
      }
      const created = await onCreateBooking({
        customerName: customerName.trim().slice(0, FIELD_LIMITS.customerName),
        customerPhone: customerPhone.trim().slice(0, FIELD_LIMITS.customerPhone),
        pickupMethod,
        deliveryAddress: deliveryAddress.trim().slice(0, FIELD_LIMITS.deliveryAddress),
        idCardRef: idCardRef.trim().slice(0, FIELD_LIMITS.idCardRef),
        paymentMethod,
        notes: notes.trim().slice(0, FIELD_LIMITS.notes),
        subtotal: totals.subtotal,
        discountAmount: totals.discountAmount,
        deliveryFee: totals.deliveryFee,
        depositTotal: totals.depositTotal,
        totalAmount: totals.totalAmount,
        rentalDays,
        items: detailedItems.map((i) => ({
          equipment: i.equipment,
          quantity: i.quantity,
          lineSubtotal: i.lineSubtotal,
        })),
      });
      setInvoice(created);
      setSecondsLeft(900);
      onClearCart();
      setStep('invoice');
    } catch (err) {
      setErrorMsg(parseFirestoreErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPayment = async () => {
    if (!invoice) return;
    setErrorMsg('');
    setSettling(true);
    try {
      const ref = await onSettlePayment(invoice.booking, invoice.payment);
      setReceiptRef(ref);
      setStep('receipt');
    } catch (err) {
      setErrorMsg(parseFirestoreErrorMessage(err));
    } finally {
      setSettling(false);
    }
  };

  const handleCopyCode = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // clipboard fallback
    }
  };

  const formatTimer = (sec: number) => {
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  };

  const selectedMethodMeta = invoice
    ? PAYMENT_METHODS.find((m) => m.id === invoice.payment.method)
    : PAYMENT_METHODS.find((m) => m.id === paymentMethod);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-label="Tas Sewa dan Pembayaran"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-xl bg-white h-full flex flex-col border-l border-[#E6E6E1]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-[#E6E6E1] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-[#18181B]">
              {step === 'bag' && 'Tas Sewa'}
              {step === 'details' && 'Data Penyewa & Pembayaran'}
              {step === 'invoice' && 'Selesaikan Pembayaran'}
              {step === 'receipt' && 'Pembayaran Berhasil'}
            </h2>
            <p className="text-xs text-[#71717A] mt-0.5">
              {step === 'bag' && `${formatDateID(startDate, true)} – ${formatDateID(endDate, true)} · ${rentalDays} hari`}
              {step === 'details' && 'Langkah 2 dari 3 · Konfirmasi booking online'}
              {step === 'invoice' && invoice ? `Kode Booking: ${invoice.booking.bookingCode}` : null}
              {step === 'receipt' && invoice ? `Pesanan ${invoice.booking.bookingCode} terkonfirmasi` : null}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-9 h-9 rounded-lg border border-[#E6E6E1] flex items-center justify-center text-[#5C5C63] hover:text-[#18181B] hover:bg-[#F7F7F5] cursor-pointer"
            aria-label="Tutup panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
              {errorMsg}
            </div>
          )}

          {/* STEP 1: BAG */}
          {step === 'bag' && (
            <>
              {detailedItems.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="text-base font-semibold text-[#18181B]">Tas sewa masih kosong</p>
                  <p className="mt-1.5 text-sm text-[#5C5C63]">
                    Pilih kamera, lensa, atau lighting dari katalog untuk memulai booking.
                  </p>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="mt-5 px-4 py-2.5 text-sm font-medium text-white bg-[#18181B] rounded-lg hover:bg-[#27272A] cursor-pointer"
                  >
                    Lihat Katalog
                  </button>
                </div>
              ) : (
                <>
                  {/* Date range selector */}
                  <div className="grid grid-cols-2 gap-3 pb-4 border-b border-[#EFEFEB]">
                    <div>
                      <label className="block text-[11px] font-medium text-[#5C5C63] mb-1">
                        Tanggal Ambil
                      </label>
                      <input
                        type="date"
                        min={todayISO()}
                        value={startDate}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v) onDateChange(v, v > endDate ? v : endDate);
                        }}
                        className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#5C5C63] mb-1">
                        Tanggal Kembali
                      </label>
                      <input
                        type="date"
                        min={startDate}
                        value={endDate}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v) onDateChange(startDate, v < startDate ? startDate : v);
                        }}
                        className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Items */}
                  <div className="divide-y divide-[#EFEFEB]">
                    {detailedItems.map(({ equipment: eq, quantity, available, lineSubtotal, lineDiscount }) => {
                      const conflict = quantity > available;
                      return (
                        <div key={eq.id} className="py-4 flex gap-3.5 items-start">
                          <GearVisual
                            imageKey={eq.imageKey}
                            alt={eq.name}
                            className="w-20 h-16 rounded-lg shrink-0 border border-[#E6E6E1]"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs text-[#71717A]">{eq.brand}</p>
                                <p className="text-sm font-semibold text-[#18181B] truncate">
                                  {eq.name}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => onRemoveItem(eq.id)}
                                className="p-1 text-[#71717A] hover:text-[#B91C1C] cursor-pointer"
                                aria-label={`Hapus ${eq.name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            {conflict && (
                              <p className="mt-1 text-[11px] font-medium text-[#B91C1C]">
                                Sisa stok tanggal ini hanya {available} unit
                              </p>
                            )}

                            <div className="mt-2.5 flex items-center justify-between gap-2">
                              <div className="inline-flex items-center gap-1.5 border border-[#E6E6E1] rounded-md p-0.5 bg-[#F7F7F5]">
                                <button
                                  type="button"
                                  onClick={() => onUpdateQty(eq.id, Math.max(1, quantity - 1))}
                                  className="w-6 h-6 flex items-center justify-center rounded bg-white text-[#18181B] cursor-pointer"
                                  aria-label="Kurangi"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="w-6 text-center font-mono text-xs tabular-nums font-semibold">
                                  {quantity}
                                </span>
                                <button
                                  type="button"
                                  disabled={quantity >= available}
                                  onClick={() => onUpdateQty(eq.id, Math.min(available, quantity + 1))}
                                  className="w-6 h-6 flex items-center justify-center rounded bg-white text-[#18181B] disabled:opacity-40 cursor-pointer"
                                  aria-label="Tambah"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>

                              <div className="text-right">
                                <p className="font-mono text-xs font-semibold tabular-nums text-[#18181B]">
                                  {formatRupiah(lineSubtotal - lineDiscount)}
                                </p>
                                {lineDiscount > 0 && (
                                  <p className="text-[10px] text-[#1D4ED8] tabular-nums">
                                    Hemat {formatRupiah(lineDiscount)}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Pickup method */}
                  <div className="pt-3 border-t border-[#EFEFEB]">
                    <p className="text-xs font-semibold text-[#18181B] mb-2">Metode Pengambilan</p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setPickupMethod('studio')}
                        className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                          pickupMethod === 'studio'
                            ? 'border-[#18181B] bg-[#F7F7F5]'
                            : 'border-[#E6E6E1] bg-white hover:bg-[#FAFAFA]'
                        }`}
                      >
                        <p className="text-xs font-semibold text-[#18181B]">Ambil di Studio</p>
                        <p className="text-[11px] text-[#5C5C63] mt-0.5 truncate">
                          Gratis · {storeAddress ? storeAddress.split(',')[0] : storeName}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPickupMethod('delivery')}
                        className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                          pickupMethod === 'delivery'
                            ? 'border-[#18181B] bg-[#F7F7F5]'
                            : 'border-[#E6E6E1] bg-white hover:bg-[#FAFAFA]'
                        }`}
                      >
                        <p className="text-xs font-semibold text-[#18181B]">Kurir Jakarta</p>
                        <p className="text-[11px] text-[#5C5C63] mt-0.5 font-mono tabular-nums">
                          +{formatRupiah(DELIVERY_FEE_FLAT)}
                        </p>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* STEP 2: CUSTOMER DETAILS & PAYMENT METHOD */}
          {step === 'details' && (
            <>
              {!user ? (
                <AuthGateCard
                  title="Masuk untuk menyelesaikan booking"
                  description="Masuk menggunakan akun Google agar kode booking, invoice pembayaran, dan jaminan reservasi stok tersimpan aman pada akun Anda."
                  onSignIn={onSignIn}
                  loading={authLoading}
                />
              ) : isUsingPreviewCatalog && !isAdmin ? (
                <div className="p-5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-sm text-[#92400E]">
                  Katalog studio sedang disiapkan oleh admin. Silakan coba kembali setelah admin
                  menerbitkan katalog ke database.
                </div>
              ) : (
                <form id="checkout-form" onSubmit={handleCreateOrder} className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-[#3F3F46]">
                        Nama Lengkap Penyewa
                      </label>
                      <button
                        type="button"
                        onClick={onEditProfile}
                        className="text-[11px] font-medium text-[#2563EB] hover:underline cursor-pointer"
                      >
                        Ubah Profil
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.customerName}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Contoh: Bima Pratama"
                      className="w-full h-10 px-3 text-sm bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#3F3F46] mb-1">
                        Nomor WhatsApp / HP
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={FIELD_LIMITS.customerPhone}
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="0812xxxxxxxx"
                        className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3F3F46] mb-1">
                        Referensi KTP (4 Digit Akhir)
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={FIELD_LIMITS.idCardRef}
                        value={idCardRef}
                        onChange={(e) => setIdCardRef(e.target.value)}
                        placeholder="Mis. KTP-8842"
                        className="w-full h-10 px-3 text-sm font-mono bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>

                  {pickupMethod === 'delivery' && (
                    <div>
                      <label className="block text-xs font-medium text-[#3F3F46] mb-1">
                        Alamat Pengantaran (Area Jakarta)
                      </label>
                      <textarea
                        required
                        rows={2}
                        maxLength={FIELD_LIMITS.deliveryAddress}
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="Nama jalan, nomor gedung, patokan lokasi syuting..."
                        className="w-full p-3 text-sm bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#3F3F46] mb-1">
                      Catatan Produksi (Opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.notes}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Mis. Jam pengambilan pukul 09.00 WIB"
                      className="w-full h-10 px-3 text-sm bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                    />
                  </div>

                  <div className="pt-3 border-t border-[#EFEFEB]">
                    <p className="text-xs font-semibold text-[#18181B] mb-2.5">
                      Pilih Metode Pembayaran
                    </p>
                    <div className="space-y-2">
                      {PAYMENT_METHODS.map((pm) => {
                        const selected = paymentMethod === pm.id;
                        return (
                          <button
                            key={pm.id}
                            type="button"
                            onClick={() => setPaymentMethod(pm.id)}
                            className={`w-full px-3.5 py-2.5 rounded-lg border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                              selected
                                ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                                : 'border-[#E6E6E1] bg-white hover:bg-[#F7F7F5]'
                            }`}
                          >
                            <div>
                              <p className="text-sm font-semibold text-[#18181B]">{pm.label}</p>
                              <p className="text-[11px] text-[#5C5C63]">{pm.note}</p>
                            </div>
                            <span className="text-[11px] font-medium text-[#5C5C63] shrink-0">
                              {pm.group}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </form>
              )}
            </>
          )}

          {/* STEP 3: INVOICE & INTEGRATED PAYMENT GATEWAY */}
          {step === 'invoice' && invoice && (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E6E6E1] flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-[#5C5C63]">Total Tagihan</p>
                  <p className="font-mono text-2xl font-bold tabular-nums text-[#18181B]">
                    {formatRupiah(invoice.payment.amount)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#5C5C63]">Batas Pembayaran</p>
                  <p className="font-mono text-base font-semibold tabular-nums text-[#B45309]">
                    {formatTimer(secondsLeft)}
                  </p>
                </div>
              </div>

              <div className="text-center py-2">
                <p className="text-sm font-semibold text-[#18181B]">
                  {invoice.payment.providerLabel}
                </p>
                <p className="mt-1 text-xs text-[#5C5C63] max-w-sm mx-auto leading-relaxed">
                  {selectedMethodMeta?.instructions}
                </p>

                {invoice.payment.method === 'qris' ? (
                  <div className="mt-4 flex justify-center">
                    <QrisGraphic code={invoice.payment.accountCode} storeName={storeName} />
                  </div>
                ) : (
                  <div className="mt-4 p-4 rounded-xl bg-white border border-[#E6E6E1] flex items-center justify-between gap-3">
                    <div className="text-left">
                      <p className="text-[11px] text-[#71717A]">
                        Nomor Virtual Account / Referensi
                      </p>
                      <p className="font-mono text-lg font-bold tracking-wider tabular-nums text-[#18181B]">
                        {invoice.payment.accountCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(invoice.payment.accountCode)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg hover:bg-[#EAEAE6] cursor-pointer whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{copiedCode ? 'Disalin' : 'Salin'}</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-[#F7F7F5] border border-[#E6E6E1] text-xs text-[#5C5C63] leading-relaxed">
                Mode simulasi payment gateway aktif: klik tombol di bawah untuk memverifikasi
                pelunasan dan mengunci reservasi stok secara otomatis di database.
              </div>

              <div className="space-y-1.5 text-xs text-[#5C5C63] pt-2 border-t border-[#EFEFEB]">
                <div className="flex justify-between">
                  <span>Periode Sewa</span>
                  <span className="font-mono text-[#18181B]">
                    {formatDateID(invoice.booking.startDate, true)} –{' '}
                    {formatDateID(invoice.booking.endDate, true)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Nama Penyewa</span>
                  <span className="text-[#18181B] font-medium">
                    {invoice.booking.customerName}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: RECEIPT */}
          {step === 'receipt' && invoice && (
            <div className="py-6 text-center space-y-5">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#F0FDF4] text-[#15803D] flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" strokeWidth={1.75} />
              </div>
              <div>
                <h3 className="text-xl font-bold text-[#18181B]">Booking Terkonfirmasi</h3>
                <p className="mt-1.5 text-sm text-[#5C5C63]">
                  Pembayaran diterima dan stok peralatan Anda telah dikunci sesuai jadwal.
                </p>
              </div>

              <div className="text-left bg-[#F7F7F5] border border-[#E6E6E1] rounded-xl p-5 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#5C5C63]">Kode Booking</span>
                  <span className="font-mono font-semibold text-[#18181B]">
                    {invoice.booking.bookingCode}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C5C63]">Referensi Bayar</span>
                  <span className="font-mono text-[#18181B]">{receiptRef}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C5C63]">Metode</span>
                  <span className="text-[#18181B]">{invoice.payment.providerLabel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C5C63]">Tanggal Sewa</span>
                  <span className="font-mono text-[#18181B]">
                    {formatDateID(invoice.booking.startDate, true)} –{' '}
                    {formatDateID(invoice.booking.endDate, true)}
                  </span>
                </div>
                <div className="flex justify-between pt-2.5 border-t border-[#E6E6E1]">
                  <span className="font-semibold text-[#18181B]">Total Dibayar</span>
                  <span className="font-mono font-bold tabular-nums text-[#18181B]">
                    {formatRupiah(invoice.payment.amount)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onPrintReceipt(
                      {
                        ...invoice.booking,
                        paymentStatus: 'paid',
                        bookingStatus: 'confirmed',
                        paymentRef: receiptRef,
                      },
                      { ...invoice.payment, status: 'settled' }
                    );
                  }}
                  className="flex-1 py-2.5 px-4 text-sm font-medium text-[#18181B] bg-white border border-[#E6E6E1] rounded-lg hover:bg-[#F7F7F5] cursor-pointer"
                >
                  Cetak Bukti Bayar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const bId = invoice.booking.id;
                    handleClose();
                    onTrackBooking(bId);
                  }}
                  className="flex-1 py-2.5 px-4 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] cursor-pointer"
                >
                  Lacak Peminjaman
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  onOpenWhatsApp(
                    {
                      ...invoice.booking,
                      paymentStatus: 'paid',
                      bookingStatus: 'confirmed',
                      paymentRef: receiptRef,
                    },
                    { ...invoice.payment, status: 'settled' }
                  );
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg hover:bg-[#DCFCE7] cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Kirim Bukti Booking ke WhatsApp Toko</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onViewBookings();
                }}
                className="w-full py-2 text-xs font-medium text-[#5C5C63] hover:text-[#18181B] cursor-pointer"
              >
                Lihat Semua Pesanan Saya
              </button>
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        {step === 'bag' && detailedItems.length > 0 && (
          <div className="px-6 py-4 bg-[#FAFAFA] border-t border-[#E6E6E1] space-y-2 shrink-0">
            <div className="flex justify-between text-xs text-[#5C5C63]">
              <span>Subtotal Sewa ({rentalDays} hari)</span>
              <span className="font-mono tabular-nums text-[#18181B]">
                {formatRupiah(totals.subtotal)}
              </span>
            </div>
            {totals.discountAmount > 0 && (
              <div className="flex justify-between text-xs text-[#1D4ED8]">
                <span>Diskon Durasi (≥5 hari)</span>
                <span className="font-mono tabular-nums">-{formatRupiah(totals.discountAmount)}</span>
              </div>
            )}
            {totals.deliveryFee > 0 && (
              <div className="flex justify-between text-xs text-[#5C5C63]">
                <span>Kurir Pengantaran Jakarta</span>
                <span className="font-mono tabular-nums text-[#18181B]">
                  {formatRupiah(totals.deliveryFee)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-xs text-[#5C5C63]">
              <span>Deposit Jaminan (kembali saat retur)</span>
              <span className="font-mono tabular-nums text-[#18181B]">
                {formatRupiah(totals.depositTotal)}
              </span>
            </div>
            <div className="flex justify-between text-sm font-bold text-[#18181B] pt-2 border-t border-[#E6E6E1]">
              <span>Total Tagihan</span>
              <span className="font-mono tabular-nums">{formatRupiah(totals.totalAmount)}</span>
            </div>
            <button
              type="button"
              disabled={hasStockConflict}
              onClick={() => setStep('details')}
              className="mt-2 w-full py-3 px-4 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:bg-[#D4D4CE] disabled:text-[#71717A] transition-colors cursor-pointer"
            >
              {hasStockConflict ? 'Sesuaikan Jumlah Stok Dahulu' : 'Lanjut ke Data & Pembayaran'}
            </button>
          </div>
        )}

        {step === 'details' && user && (!isUsingPreviewCatalog || isAdmin) && (
          <div className="px-6 py-4 bg-[#FAFAFA] border-t border-[#E6E6E1] flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setStep('bag')}
              className="px-4 py-3 text-sm font-medium text-[#3F3F46] bg-white border border-[#E6E6E1] rounded-lg hover:bg-[#F1F1EE] cursor-pointer"
            >
              Kembali
            </button>
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="flex-1 py-3 px-4 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting
                ? 'Membuat Invoice...'
                : `Buat Booking · ${formatRupiah(totals.totalAmount)}`}
            </button>
          </div>
        )}

        {step === 'invoice' && invoice && (
          <div className="px-6 py-4 bg-[#FAFAFA] border-t border-[#E6E6E1] space-y-2 shrink-0">
            <button
              type="button"
              disabled={settling}
              onClick={handleConfirmPayment}
              className="w-full py-3 px-4 text-sm font-medium text-white bg-[#15803D] rounded-lg hover:bg-[#166534] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {settling ? 'Memverifikasi Pembayaran...' : 'Konfirmasi Pembayaran (Simulasi)'}
            </button>
            <button
              type="button"
              onClick={() => onOpenWhatsApp(invoice.booking, invoice.payment)}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs font-medium text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg hover:bg-[#DCFCE7] transition-colors cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Konfirmasi Tagihan via WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="w-full py-2 text-xs font-medium text-[#5C5C63] hover:text-[#18181B] cursor-pointer"
            >
              Bayar Nanti (Stok Ditahan Sementara)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
