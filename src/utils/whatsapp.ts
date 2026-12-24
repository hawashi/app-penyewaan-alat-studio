import type { Booking, PaymentRecord, StoreSettings } from '../types';
import { DEFAULT_STORE_SETTINGS } from '../types';
import {
  bookingStatusLabel,
  formatDateID,
  formatRupiah,
  paymentStatusLabel,
} from './format';

export type WhatsAppRecipient = 'customer' | 'admin';

export type WhatsAppTemplateId =
  | 'booking_created'
  | 'payment_confirmed'
  | 'picked_up'
  | 'return_reminder'
  | 'returned_done'
  | 'admin_new_order';

export interface WhatsAppTemplateMeta {
  id: WhatsAppTemplateId;
  label: string;
  defaultRecipient: WhatsAppRecipient;
}

export const WHATSAPP_TEMPLATES: WhatsAppTemplateMeta[] = [
  { id: 'booking_created', label: 'Konfirmasi Booking', defaultRecipient: 'customer' },
  { id: 'payment_confirmed', label: 'Pembayaran Lunas', defaultRecipient: 'customer' },
  { id: 'picked_up', label: 'Unit Diambil', defaultRecipient: 'customer' },
  { id: 'return_reminder', label: 'Pengingat Kembali', defaultRecipient: 'customer' },
  { id: 'returned_done', label: 'Selesai & Retur', defaultRecipient: 'customer' },
  { id: 'admin_new_order', label: 'Konfirmasi ke Toko', defaultRecipient: 'admin' },
];

export function normalizePhoneToWA(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizePhoneToWA(phone);
  const encodedText = encodeURIComponent(message);
  if (!normalized) {
    return `https://wa.me/?text=${encodedText}`;
  }
  return `https://wa.me/${normalized}?text=${encodedText}`;
}

export function suggestTemplateForBooking(
  booking: Booking,
  isAdmin: boolean
): WhatsAppTemplateId {
  if (!isAdmin) return 'admin_new_order';
  switch (booking.bookingStatus) {
    case 'pending_payment':
      return 'booking_created';
    case 'confirmed':
      return 'payment_confirmed';
    case 'picked_up':
      return 'picked_up';
    case 'returned':
      return 'returned_done';
    case 'cancelled':
      return 'booking_created';
  }
}

export interface BuildWhatsAppMessageParams {
  templateId: WhatsAppTemplateId;
  booking: Booking;
  payment?: PaymentRecord | null;
  storeSettings?: Partial<Omit<StoreSettings, 'updatedAt'>>;
}

export function buildWhatsAppMessage({
  templateId,
  booking,
  payment,
  storeSettings,
}: BuildWhatsAppMessageParams): string {
  const storeName = storeSettings?.storeName || DEFAULT_STORE_SETTINGS.storeName;
  const storeAddress = storeSettings?.storeAddress || DEFAULT_STORE_SETTINGS.storeAddress;
  const storeHours = storeSettings?.storeHours || DEFAULT_STORE_SETTINGS.storeHours;

  const period = `${formatDateID(booking.startDate, true)} – ${formatDateID(booking.endDate, false)} (${booking.rentalDays} hari)`;
  const itemsText = booking.itemsSummary.map((line) => `• ${line}`).join('\n');
  const pickupText =
    booking.pickupMethod === 'delivery'
      ? `Kurir (${booking.deliveryAddress || 'Alamat terdaftar'})`
      : `Ambil di Studio — ${storeAddress}`;
  const methodText = payment?.providerLabel || booking.paymentMethod;
  const refText = booking.paymentRef || payment?.accountCode || '-';

  switch (templateId) {
    case 'booking_created':
      return [
        `Halo *${booking.customerName}*,`,
        `Terima kasih telah melakukan booking peralatan di *${storeName}*.`,
        '',
        `*Kode Booking:* ${booking.bookingCode}`,
        `*Status:* ${bookingStatusLabel(booking.bookingStatus)} (${paymentStatusLabel(booking.paymentStatus)})`,
        `*Periode Sewa:* ${period}`,
        '',
        `*Daftar Unit:*`,
        itemsText,
        '',
        `*Total Tagihan:* ${formatRupiah(booking.totalAmount)}`,
        `_(Termasuk deposit jaminan ${formatRupiah(booking.depositTotal)})_`,
        `*Metode Bayar:* ${methodText}`,
        payment?.accountCode ? `*Kode Pembayaran/VA:* ${payment.accountCode}` : '',
        `*Pengambilan:* ${pickupText}`,
        '',
        `Mohon selesaikan pembayaran agar unit segera kami siapkan dan kunci sesuai jadwal. Terima kasih!`,
      ]
        .filter((line) => line !== undefined && line !== null)
        .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
        .join('\n')
        .trim();

    case 'payment_confirmed':
      return [
        `Halo *${booking.customerName}*,`,
        `Pembayaran untuk pesanan sewa Anda di *${storeName}* telah *LUNAS & TERVERIFIKASI*.`,
        '',
        `*Kode Booking:* ${booking.bookingCode}`,
        `*Ref. Pembayaran:* ${refText}`,
        `*Total Dibayar:* ${formatRupiah(booking.totalAmount)}`,
        `*Periode Sewa:* ${period}`,
        '',
        `*Unit yang Disiapkan:*`,
        itemsText,
        '',
        `*Pengambilan:* ${pickupText}`,
        `*Jam Operasional:* ${storeHours}`,
        '',
        `Tim kami sedang membersihkan dan mengecek fisik unit. Mohon bawa KTP asli saat serah terima peralatan. Terima kasih!`,
      ].join('\n');

    case 'picked_up':
      return [
        `Halo *${booking.customerName}*,`,
        `Peralatan sewa Anda dari *${storeName}* telah *diserahterimakan* dalam kondisi baik.`,
        '',
        `*Kode Booking:* ${booking.bookingCode}`,
        `*Unit Disewa:*`,
        itemsText,
        '',
        `*Jadwal Pengembalian:* ${formatDateID(booking.endDate, false)}`,
        `*Lokasi Kembali:* ${storeAddress} (${storeHours})`,
        '',
        `Selamat berkarya! Jika ada kendala teknis atau rencana perpanjangan sewa, silakan balas pesan ini.`,
      ].join('\n');

    case 'return_reminder':
      return [
        `Halo *${booking.customerName}*,`,
        `Pengingat ramah dari *${storeName}* mengenai jadwal pengembalian peralatan sewa Anda:`,
        '',
        `*Kode Booking:* ${booking.bookingCode}`,
        `*Batas Pengembalian:* ${formatDateID(booking.endDate, false)}`,
        `*Unit:*`,
        itemsText,
        '',
        `*Alamat Studio:* ${storeAddress}`,
        `*Jam Operasional:* ${storeHours}`,
        '',
        `Mohon pastikan seluruh kelengkapan (baterai, charger, tutup lensa, tas) ikut dikembalikan. Deposit *${formatRupiah(booking.depositTotal)}* akan diproses kembali setelah pengecekan fisik. Terima kasih!`,
      ].join('\n');

    case 'returned_done':
      return [
        `Halo *${booking.customerName}*,`,
        `Seluruh unit pada pesanan *${booking.bookingCode}* telah kami terima kembali di *${storeName}* dan selesai diperiksa.`,
        '',
        `*Periode Sewa:* ${period}`,
        `*Status Pesanan:* Selesai Kembali`,
        `*Deposit Jaminan:* ${formatRupiah(booking.depositTotal)} (sedang diproses pengembalian)`,
        '',
        `Foto dokumentasi kondisi sebelum & sesudah sewa dapat dilihat di menu Pesanan/Lacak aplikasi. Terima kasih sudah mempercayakan kebutuhan produksi Anda kepada *${storeName}*!`,
      ].join('\n');

    case 'admin_new_order':
      return [
        `Halo Admin *${storeName}*,`,
        `Saya ingin mengonfirmasi pesanan penyewaan kamera saya:`,
        '',
        `*Kode Booking:* ${booking.bookingCode}`,
        `*Nama Penyewa:* ${booking.customerName}`,
        `*No. WhatsApp:* ${booking.customerPhone}`,
        `*Status:* ${bookingStatusLabel(booking.bookingStatus)} · ${paymentStatusLabel(booking.paymentStatus)}`,
        `*Ref. Pembayaran:* ${refText}`,
        `*Periode Sewa:* ${period}`,
        '',
        `*Daftar Alat:*`,
        itemsText,
        '',
        `*Total Transaksi:* ${formatRupiah(booking.totalAmount)}`,
        `*Pengambilan:* ${pickupText}`,
        booking.notes ? `*Catatan:* ${booking.notes}` : '',
        '',
        `Mohon konfirmasi kesiapan unit ya. Terima kasih!`,
      ]
        .filter((line) => line !== undefined && line !== null)
        .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
        .join('\n')
        .trim();
  }
}
