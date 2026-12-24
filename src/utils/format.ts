import type { PaymentMethod, StockReservation } from '../types';

export const DELIVERY_FEE_FLAT = 75000;

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function diffDaysInclusive(startISO: string, endISO: string): number {
  const [sy, sm, sd] = startISO.split('-').map(Number);
  const [ey, em, ed] = endISO.split('-').map(Number);
  const start = new Date(sy, sm - 1, sd).getTime();
  const end = new Date(ey, em - 1, ed).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
    return 1;
  }
  return Math.max(1, Math.round((end - start) / 86400000) + 1);
}

export function datesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function formatDateID(dateISO: string, short = false): string {
  if (!dateISO || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO)) return dateISO;
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: short ? 'short' : 'long',
    year: short ? undefined : 'numeric',
  }).format(dt);
}

export function formatDayShortID(dateISO: string): { dayName: string; dayNum: string } {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayName = new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(dt);
  return { dayName, dayNum: String(d) };
}

export function getReservedQuantityForRange(
  equipmentId: string,
  totalStock: number,
  startISO: string,
  endISO: string,
  reservations: StockReservation[]
): number {
  const active = reservations.filter(
    (r) =>
      r.equipmentId === equipmentId &&
      (r.status === 'held' || r.status === 'confirmed') &&
      datesOverlap(r.startDate, r.endDate, startISO, endISO)
  );
  if (active.length === 0) return 0;

  // Compute peak overlapping occupancy on any single day in the selected range
  const days = Math.min(diffDaysInclusive(startISO, endISO), 60);
  let peak = 0;
  for (let i = 0; i < days; i++) {
    const day = addDaysISO(startISO, i);
    const dayQty = active.reduce(
      (sum, r) => (r.startDate <= day && day <= r.endDate ? sum + r.quantity : sum),
      0
    );
    if (dayQty > peak) peak = dayQty;
  }
  return Math.min(peak, totalStock);
}

export function getAvailableStockForRange(
  equipmentId: string,
  totalStock: number,
  startISO: string,
  endISO: string,
  reservations: StockReservation[]
): number {
  const reserved = getReservedQuantityForRange(
    equipmentId,
    totalStock,
    startISO,
    endISO,
    reservations
  );
  return Math.max(0, totalStock - reserved);
}

export function generateBookingCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `LK-${yy}${mm}${dd}-${rand}`;
}

export function generateAccountCode(method: PaymentMethod, bookingCode: string): string {
  const digits = bookingCode.replace(/\D/g, '').padEnd(8, '0').slice(-8);
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  switch (method) {
    case 'va_bca':
      return `39010${digits}${suffix}`.slice(0, 16);
    case 'va_mandiri':
      return `89608${digits}${suffix}`.slice(0, 16);
    case 'va_bni':
      return `82770${digits}${suffix}`.slice(0, 16);
    case 'qris':
      return `QRIS-LK-${digits}-${suffix}`;
    case 'ewallet_gopay':
      return `GPY-LK-${digits}-${suffix}`;
    case 'ewallet_ovo':
      return `OVO-LK-${digits}-${suffix}`;
    case 'card':
      return `CARD-AUTH-${digits}`;
  }
}

export function generatePaymentRef(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rnd = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `PAY-${ts}-${rnd}`;
}

export function bookingStatusLabel(status: string): string {
  switch (status) {
    case 'pending_payment':
      return 'Menunggu Bayar';
    case 'confirmed':
      return 'Terkonfirmasi';
    case 'picked_up':
      return 'Sedang Disewa';
    case 'returned':
      return 'Selesai Kembali';
    case 'cancelled':
      return 'Dibatalkan';
    default:
      return status;
  }
}

export function paymentStatusLabel(status: string): string {
  switch (status) {
    case 'unpaid':
      return 'Belum Lunas';
    case 'paid':
    case 'settled':
      return 'Lunas';
    case 'pending':
      return 'Menunggu';
    case 'failed':
      return 'Gagal';
    case 'refunded':
      return 'Dikembalikan';
    default:
      return status;
  }
}

export function parseFirestoreErrorMessage(err: unknown): string {
  if (!err) return 'Terjadi kendala saat memproses permintaan.';
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error) {
      if (String(parsed.error).includes('permission-denied') || String(parsed.error).includes('Missing or insufficient permissions')) {
        return 'Akses ditolak oleh aturan keamanan. Pastikan akun Google Anda terverifikasi dan memiliki izin.';
      }
      if (String(parsed.error).includes('Quota exceeded')) {
        return 'Kuota harian database tercapai. Silakan coba kembali besok setelah reset.';
      }
      return String(parsed.error);
    }
  } catch {
    // plain message
  }
  return raw;
}
