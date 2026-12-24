import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  HardDrive,
  Loader2,
  Printer,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  DriveAuthError,
  findOrCreateFolder,
  uploadBlobToDrive,
} from '../services/driveService';
import { fetchBookingItems } from '../services/rentalService';
import type { Booking, BookingItem, PaymentRecord, StoreSettings } from '../types';
import { DEFAULT_STORE_SETTINGS } from '../types';
import {
  bookingStatusLabel,
  formatDateID,
  formatRupiah,
  paymentStatusLabel,
} from '../utils/format';
import {
  createReceiptPdfBlob,
  createReceiptPdfBlobUrl,
  downloadReceiptPdf,
  getReceiptPdfFilename,
} from '../utils/receiptPdf';
import { QrisGraphic } from './PaymentVisual';

interface ReceiptModalProps {
  storeName: string;
  storeSettings?: Omit<StoreSettings, 'updatedAt'>;
  booking: Booking | null;
  payment?: PaymentRecord | null;
  onClose: () => void;
  driveToken?: string | null;
  connectingDrive?: boolean;
  onConnectDrive?: () => Promise<string | null>;
  onDriveAuthExpired?: () => void;
}

function formatTimestampID(ts?: { toDate?: () => Date }): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Baru saja';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts.toDate());
}

export function ReceiptModal({
  storeName,
  storeSettings,
  booking,
  payment,
  onClose,
  driveToken,
  connectingDrive = false,
  onConnectDrive,
  onDriveAuthExpired,
}: ReceiptModalProps) {
  const [items, setItems] = useState<BookingItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [viewMode, setViewMode] = useState<'receipt' | 'pdf'>('receipt');
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [savingToDrive, setSavingToDrive] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    text: string;
    tone: 'ok' | 'err';
    driveLink?: string;
  } | null>(null);

  const bookingId = booking?.id ?? null;

  useEffect(() => {
    if (!bookingId) {
      setItems([]);
      setViewMode('receipt');
      setStatusMsg(null);
      return;
    }
    let active = true;
    setLoadingItems(true);
    setViewMode('receipt');
    setStatusMsg(null);
    fetchBookingItems(bookingId)
      .then((res) => {
        if (active) setItems(res);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoadingItems(false);
      });
    return () => {
      active = false;
    };
  }, [bookingId]);

  // Generate & clean up live PDF blob URL when entering PDF preview mode
  useEffect(() => {
    if (!booking || viewMode !== 'pdf' || loadingItems) {
      return;
    }
    let revoked = false;
    let url: string | null = null;
    setGeneratingPdf(true);

    createReceiptPdfBlobUrl({
      storeName,
      storeSettings,
      booking,
      payment,
      items,
    })
      .then((generatedUrl) => {
        if (revoked) {
          URL.revokeObjectURL(generatedUrl);
          return;
        }
        url = generatedUrl;
        setPdfBlobUrl(generatedUrl);
      })
      .catch(() => {
        if (!revoked) {
          setPdfBlobUrl(null);
          setStatusMsg({
            text: 'Gagal membuat pratinjau PDF. Silakan gunakan tombol Unduh PDF atau Cetak.',
            tone: 'err',
          });
        }
      })
      .finally(() => {
        if (!revoked) setGeneratingPdf(false);
      });

    return () => {
      revoked = true;
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [booking, payment, storeName, storeSettings, items, viewMode, loadingItems]);

  if (!booking) return null;

  const resolvedName = storeSettings?.storeName || storeName || DEFAULT_STORE_SETTINGS.storeName;
  const resolvedAddress = storeSettings?.storeAddress ?? DEFAULT_STORE_SETTINGS.storeAddress;
  const resolvedHours = storeSettings?.storeHours ?? DEFAULT_STORE_SETTINGS.storeHours;
  const resolvedEmail = storeSettings?.storeEmail ?? DEFAULT_STORE_SETTINGS.storeEmail;
  const resolvedPhone = storeSettings?.storePhone ?? DEFAULT_STORE_SETTINGS.storePhone;
  const resolvedLogo = storeSettings?.logoData || '';
  const resolvedStamp = storeSettings?.stampData || '';

  const isPaid = booking.paymentStatus === 'paid' || payment?.status === 'settled';
  const receiptNumber = booking.paymentRef || payment?.accountCode || booking.bookingCode;
  const qrCodeValue = `${booking.bookingCode}|${booking.paymentRef || 'PENDING'}|${booking.totalAmount}`;
  const pdfFilename = getReceiptPdfFilename(booking);

  const handleDownloadPdf = async () => {
    setStatusMsg(null);
    setGeneratingPdf(true);
    try {
      const savedName = await downloadReceiptPdf({
        storeName: resolvedName,
        storeSettings,
        booking,
        payment,
        items,
      });
      setStatusMsg({
        text: `PDF berhasil diunduh: ${savedName}`,
        tone: 'ok',
      });
    } catch {
      setStatusMsg({
        text: 'Gagal mengunduh file PDF. Silakan coba kembali.',
        tone: 'err',
      });
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleSaveToDrive = async () => {
    setStatusMsg(null);
    let token = driveToken ?? null;
    if (!token) {
      if (!onConnectDrive) {
        setStatusMsg({
          text: 'Koneksi Google Drive belum tersedia pada halaman ini.',
          tone: 'err',
        });
        return;
      }
      token = await onConnectDrive();
      if (!token) {
        setStatusMsg({
          text: 'Koneksi Google Drive dibatalkan atau gagal. Silakan coba lagi.',
          tone: 'err',
        });
        return;
      }
    }

    setSavingToDrive(true);
    try {
      const { blob, filename } = await createReceiptPdfBlob({
        storeName: resolvedName,
        storeSettings,
        booking,
        payment,
        items,
      });
      const folder = await findOrCreateFolder(token, `${resolvedName} - Arsip Sewa`);
      const uploaded = await uploadBlobToDrive(token, blob, filename, 'application/pdf', folder.id);
      setStatusMsg({
        text: `Kwitansi PDF tersimpan di Google Drive (${folder.name}).`,
        tone: 'ok',
        driveLink: uploaded.webViewLink || folder.webViewLink,
      });
    } catch (err) {
      if (err instanceof DriveAuthError) {
        onDriveAuthExpired?.();
        setStatusMsg({
          text: err.message,
          tone: 'err',
        });
      } else {
        setStatusMsg({
          text:
            err instanceof Error
              ? err.message
              : 'Gagal menyimpan PDF ke Google Drive. Silakan coba kembali.',
          tone: 'err',
        });
      }
    } finally {
      setSavingToDrive(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-[2px] flex items-start justify-center p-4 md:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Bukti Pembayaran"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white rounded-2xl border border-[#E6E6E1] shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Bar (hidden when printing) */}
        <div className="no-print px-5 md:px-6 py-4 bg-[#111318] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">Bukti Pembayaran & Kwitansi Resmi</p>
            <p className="text-xs text-[#A1A1AA] font-mono tabular-nums">
              {booking.bookingCode} · {pdfFilename}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={loadingItems || generatingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {generatingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Unduh PDF</span>
            </button>
            <button
              type="button"
              disabled={loadingItems}
              onClick={() => {
                setStatusMsg(null);
                setViewMode((prev) => (prev === 'pdf' ? 'receipt' : 'pdf'));
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-white/10 border border-white/15 rounded-lg hover:bg-white/20 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              {viewMode === 'pdf' ? (
                <>
                  <FileText className="w-3.5 h-3.5" />
                  <span>Lihat Kwitansi</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Pratinjau PDF</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                if (viewMode === 'pdf') {
                  setViewMode('receipt');
                  window.setTimeout(() => window.print(), 120);
                } else {
                  window.print();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white/90 border border-white/15 rounded-lg hover:bg-white/10 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak</span>
            </button>
            {onConnectDrive && (
              <button
                type="button"
                disabled={loadingItems || savingToDrive || connectingDrive}
                onClick={handleSaveToDrive}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#15803D] rounded-lg hover:bg-[#166534] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {savingToDrive || connectingDrive ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <HardDrive className="w-3.5 h-3.5" />
                )}
                <span>{savingToDrive ? 'Menyimpan...' : 'Simpan ke Drive'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-lg border border-white/15 flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Tutup kwitansi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Status feedback bar */}
        {statusMsg && (
          <div
            className={`no-print px-6 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3 border-b shrink-0 ${
              statusMsg.tone === 'ok'
                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 font-medium">
                {statusMsg.tone === 'ok' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                {statusMsg.text}
              </span>
              {statusMsg.driveLink && (
                <a
                  href={statusMsg.driveLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline hover:opacity-80 whitespace-nowrap"
                >
                  <span>Buka di Google Drive</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() => setStatusMsg(null)}
              className="text-current opacity-70 hover:opacity-100 cursor-pointer"
              aria-label="Tutup pemberitahuan"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Body: Live PDF Preview OR Printable HTML Receipt */}
        <div className="flex-1 overflow-y-auto bg-[#F6F6F3]">
          {viewMode === 'pdf' ? (
            <div className="no-print p-4 md:p-5 h-full flex flex-col gap-3 min-h-[65vh]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B]">
                <span>
                  Pratinjau dokumen PDF A4 asli siap diunduh ({pdfFilename}).
                </span>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  Jika pratinjau tidak tampil di browser, klik untuk Unduh PDF
                </button>
              </div>
              {loadingItems || generatingPdf || !pdfBlobUrl ? (
                <div className="flex-1 min-h-[55vh] bg-white rounded-xl border border-[#E6E6E1] flex flex-col items-center justify-center gap-2 text-xs text-[#52525B]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
                  <span>Menyiapkan pratinjau PDF A4...</span>
                </div>
              ) : (
                <div className="flex-1 min-h-[62vh] bg-white rounded-xl border border-[#E6E6E1] overflow-hidden shadow-sm">
                  <iframe
                    src={`${pdfBlobUrl}#toolbar=1&navpanes=0&view=FitH`}
                    title={`Pratinjau PDF ${pdfFilename}`}
                    className="w-full h-full min-h-[62vh] border-0"
                  />
                </div>
              )}
            </div>
          ) : (
            <div
              id="printable-receipt"
              className="p-6 md:p-10 bg-white text-[#14161A] max-w-3xl mx-auto my-0 md:my-5 md:rounded-xl md:border md:border-[#E6E6E1]"
            >
              {/* Letterhead */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b-2 border-[#14161A]">
                <div className="flex items-start gap-4 min-w-0">
                  {resolvedLogo && (
                    <img
                      src={resolvedLogo}
                      alt={`Logo ${resolvedName}`}
                      className="h-14 w-auto max-w-[84px] object-contain shrink-0 mt-0.5"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-2xl font-bold tracking-[-0.03em] text-[#14161A]">
                      {resolvedName}
                    </p>
                    <p className="mt-1 text-xs text-[#52525B]">
                      Studio & Penyewaan Peralatan Kamera
                    </p>
                    <p className="mt-2 text-xs text-[#52525B] leading-relaxed">
                      {resolvedAddress}
                      <br />
                      Operasional: {resolvedHours}
                      {resolvedEmail ? ` · ${resolvedEmail}` : ''}
                      {resolvedPhone ? ` · ${resolvedPhone}` : ''}
                    </p>
                  </div>
                </div>

                <div className="sm:text-right">
                  <p className="text-xs font-medium text-[#52525B]">Kwitansi Penyewaan</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#14161A]">
                    {booking.bookingCode}
                  </p>
                  <div
                    className={`mt-2.5 inline-block px-3 py-1 border text-xs font-semibold tracking-wide ${
                      isPaid
                        ? 'border-[#15803D] text-[#15803D] bg-[#F0FDF4]'
                        : 'border-[#B45309] text-[#B45309] bg-[#FFFBEB]'
                    }`}
                  >
                    {isPaid ? 'LUNAS · TERVERIFIKASI' : 'MENUNGGU PEMBAYARAN'}
                  </div>
                </div>
              </div>

              {/* Metadata Grid */}
              <div className="py-6 grid grid-cols-1 sm:grid-cols-2 gap-6 border-b border-[#E6E6E1] text-xs">
                <div className="space-y-1.5">
                  <p className="font-semibold text-[#14161A] mb-2">Informasi Penyewa</p>
                  <p className="text-[#3F3F46]">
                    <span className="text-[#71717A] inline-block w-24">Nama</span>
                    <span className="font-medium text-[#14161A]">{booking.customerName}</span>
                  </p>
                  <p className="text-[#3F3F46]">
                    <span className="text-[#71717A] inline-block w-24">Email</span>
                    <span>{booking.customerEmail}</span>
                  </p>
                  <p className="text-[#3F3F46]">
                    <span className="text-[#71717A] inline-block w-24">WhatsApp</span>
                    <span className="font-mono tabular-nums">{booking.customerPhone}</span>
                  </p>
                  <p className="text-[#3F3F46]">
                    <span className="text-[#71717A] inline-block w-24">Ref. Identitas</span>
                    <span className="font-mono">{booking.idCardRef}</span>
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="font-semibold text-[#14161A] mb-2">Detail Transaksi & Jadwal</p>
                  <p className="text-[#3F3F46]">
                    <span className="text-[#71717A] inline-block w-28">Ref. Pembayaran</span>
                    <span className="font-mono font-medium text-[#14161A]">{receiptNumber}</span>
                  </p>
                  <p className="text-[#3F3F46]">
                    <span className="text-[#71717A] inline-block w-28">Metode Bayar</span>
                    <span>{payment?.providerLabel || booking.paymentMethod}</span>
                  </p>
                  <p className="text-[#3F3F46]">
                    <span className="text-[#71717A] inline-block w-28">Waktu Bayar</span>
                    <span>
                      {isPaid
                        ? formatTimestampID(payment?.settledAt || booking.updatedAt)
                        : 'Belum diselesaikan'}
                    </span>
                  </p>
                  <p className="text-[#3F3F46]">
                    <span className="text-[#71717A] inline-block w-28">Periode Sewa</span>
                    <span className="font-mono tabular-nums">
                      {formatDateID(booking.startDate, true)} –{' '}
                      {formatDateID(booking.endDate, false)} ({booking.rentalDays} hr)
                    </span>
                  </p>
                </div>
              </div>

              {/* Itemized Table */}
              <div className="py-6 border-b border-[#E6E6E1]">
                <p className="text-xs font-semibold text-[#14161A] mb-3">
                  Rincian Peralatan Disewa
                </p>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#D4D4CE] text-left text-[#52525B]">
                      <th className="py-2 font-medium">Peralatan</th>
                      <th className="py-2 font-medium text-right w-16">Qty</th>
                      <th className="py-2 font-medium text-right w-20">Durasi</th>
                      <th className="py-2 font-medium text-right w-28">Tarif/Hari</th>
                      <th className="py-2 font-medium text-right w-28">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEB]">
                    {loadingItems ? (
                      <tr>
                        <td colSpan={5} className="py-4 text-center text-[#71717A]">
                          Memuat rincian item...
                        </td>
                      </tr>
                    ) : items.length > 0 ? (
                      items.map((item) => (
                        <tr key={item.id}>
                          <td className="py-2.5 text-[#14161A] font-medium">
                            {item.brand} {item.name}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums">
                            {item.quantity}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums">
                            {item.rentalDays} hr
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-[#52525B]">
                            {formatRupiah(item.dailyRate)}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums font-medium text-[#14161A]">
                            {formatRupiah(item.lineSubtotal)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-2.5 text-[#14161A] font-medium">
                          {booking.itemsSummary.join(', ')}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-medium text-[#14161A]">
                          {formatRupiah(booking.subtotal)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Totals + Verification QR */}
              <div className="pt-6 grid grid-cols-1 sm:grid-cols-12 gap-6 items-start">
                <div className="sm:col-span-5 flex items-start gap-4">
                  <div className="scale-[0.72] origin-top-left -mr-14 -mb-14">
                    <QrisGraphic code={qrCodeValue.slice(0, 28)} storeName={resolvedName} />
                  </div>
                  <div className="text-[11px] text-[#52525B] leading-relaxed pt-1">
                    <p className="font-semibold text-[#14161A]">Kode Verifikasi Pengambilan</p>
                    <p className="mt-1">
                      Tunjukkan bukti ini dan KTP asli saat serah terima unit di studio atau kepada
                      kurir.
                    </p>
                    <p className="mt-2 font-mono text-[#14161A]">
                      Status: {bookingStatusLabel(booking.bookingStatus)} ·{' '}
                      {paymentStatusLabel(booking.paymentStatus)}
                    </p>
                  </div>
                </div>

                <div className="sm:col-span-7 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#52525B]">Subtotal Sewa</span>
                    <span className="font-mono tabular-nums text-[#14161A]">
                      {formatRupiah(booking.subtotal)}
                    </span>
                  </div>
                  {booking.discountAmount > 0 && (
                    <div className="flex justify-between text-[#1D4ED8]">
                      <span>Diskon Durasi Mingguan</span>
                      <span className="font-mono tabular-nums">
                        -{formatRupiah(booking.discountAmount)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#52525B]">
                      Pengambilan ({booking.pickupMethod === 'delivery' ? 'Kurir Jakarta' : 'Studio'})
                    </span>
                    <span className="font-mono tabular-nums text-[#14161A]">
                      {booking.deliveryFee > 0 ? formatRupiah(booking.deliveryFee) : 'Gratis'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#52525B]">Deposit Jaminan (dapat dikembalikan)</span>
                    <span className="font-mono tabular-nums text-[#14161A]">
                      {formatRupiah(booking.depositTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-3 mt-1 border-t-2 border-[#14161A] text-sm font-bold text-[#14161A]">
                    <span>Total {isPaid ? 'Dibayar' : 'Tagihan'}</span>
                    <span className="font-mono tabular-nums">
                      {formatRupiah(booking.totalAmount)}
                    </span>
                  </div>
                </div>
              </div>

              {resolvedStamp && (
                <div className="mt-6 pt-5 border-t border-[#EFEFEB] flex items-end justify-end">
                  <div className="text-center w-40">
                    <p className="text-[11px] text-[#71717A]">Pengesahan Resmi,</p>
                    <div className="h-20 flex items-center justify-center my-1">
                      <img
                        src={resolvedStamp}
                        alt={`Stempel ${resolvedName}`}
                        className="max-h-20 max-w-full object-contain -rotate-2 opacity-90"
                      />
                    </div>
                    <p className="text-xs font-semibold text-[#14161A]">{resolvedName}</p>
                  </div>
                </div>
              )}

              <div className="mt-8 pt-4 border-t border-[#EFEFEB] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#71717A]">
                <span>Dokumen ini diterbitkan otomatis oleh sistem {resolvedName}.</span>
                <span>
                  {booking.pickupMethod === 'delivery' && booking.deliveryAddress
                    ? `Tujuan: ${booking.deliveryAddress}`
                    : `Lokasi Ambil: ${resolvedAddress}`}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
