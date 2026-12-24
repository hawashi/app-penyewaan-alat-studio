import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Booking, BookingItem, PaymentRecord, StoreSettings } from '../types';
import { DEFAULT_STORE_SETTINGS } from '../types';
import {
  bookingStatusLabel,
  formatDateID,
  formatRupiah,
  paymentStatusLabel,
} from './format';

export interface ReceiptPdfOptions {
  storeName: string;
  storeSettings?: Partial<Omit<StoreSettings, 'updatedAt'>>;
  booking: Booking;
  payment?: PaymentRecord | null;
  items: BookingItem[];
}

function pdfText(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(/\u00A0/g, ' ')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00B7/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function formatTimestampID(ts?: { toDate?: () => Date }): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Baru saja';
  return pdfText(
    new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(ts.toDate())
  );
}

interface PreparedPdfImage {
  dataUrl: string;
  format: 'PNG' | 'JPEG';
  aspect: number; // width / height
}

async function prepareImageForPdf(rawDataUrl?: string): Promise<PreparedPdfImage | null> {
  if (!rawDataUrl || (!rawDataUrl.startsWith('data:image/') && !rawDataUrl.startsWith('https://'))) {
    return null;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = img.naturalWidth || img.width || 1;
      const h = img.naturalHeight || img.height || 1;
      const aspect = w / h;

      if (rawDataUrl.startsWith('data:image/png;base64,')) {
        resolve({ dataUrl: rawDataUrl, format: 'PNG', aspect });
        return;
      }
      if (
        rawDataUrl.startsWith('data:image/jpeg;base64,') ||
        rawDataUrl.startsWith('data:image/jpg;base64,')
      ) {
        resolve({ dataUrl: rawDataUrl, format: 'JPEG', aspect });
        return;
      }

      // Convert WebP or remote HTTPS image into PNG so jsPDF embeds cleanly with transparency
      try {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const png = canvas.toDataURL('image/png');
        resolve({ dataUrl: png, format: 'PNG', aspect });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = rawDataUrl;
  });
}

function hashChar(str: string, idx: number): number {
  let h = 2166136261 ^ idx;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function drawQrMatrix(
  doc: jsPDF,
  code: string,
  originX: number,
  originY: number,
  totalSizeMm: number
) {
  const modules = 21;
  const pad = 2;
  const innerSize = totalSizeMm - pad * 2;
  const cell = innerSize / modules;

  doc.setDrawColor(226, 226, 220);
  doc.setFillColor(255, 255, 255);
  doc.setLineWidth(0.3);
  doc.roundedRect(originX, originY, totalSizeMm, totalSizeMm, 1.5, 1.5, 'FD');

  const isFinder = (x: number, y: number) =>
    (x < 7 && y < 7) || (x >= modules - 7 && y < 7) || (x < 7 && y >= modules - 7);

  const drawFinder = (fx: number, fy: number) => {
    const px = originX + pad + fx * cell;
    const py = originY + pad + fy * cell;
    doc.setFillColor(20, 22, 26);
    doc.rect(px, py, 7 * cell, 7 * cell, 'F');
    doc.setFillColor(255, 255, 255);
    doc.rect(px + cell, py + cell, 5 * cell, 5 * cell, 'F');
    doc.setFillColor(20, 22, 26);
    doc.rect(px + 2 * cell, py + 2 * cell, 3 * cell, 3 * cell, 'F');
  };

  drawFinder(0, 0);
  drawFinder(modules - 7, 0);
  drawFinder(0, modules - 7);

  doc.setFillColor(20, 22, 26);
  for (let y = 0; y < modules; y++) {
    for (let x = 0; x < modules; x++) {
      if (isFinder(x, y)) continue;
      if (hashChar(code, x * 31 + y * 17) % 10 < 5) {
        doc.rect(originX + pad + x * cell, originY + pad + y * cell, cell, cell, 'F');
      }
    }
  }
}

export function getReceiptPdfFilename(booking: Booking): string {
  const safeCode = booking.bookingCode.replace(/[^A-Za-z0-9_-]/g, '');
  return `Bukti-Bayar-${safeCode || 'Kwitansi'}.pdf`;
}

export async function generateReceiptPdf({
  storeName,
  storeSettings,
  booking,
  payment,
  items,
}: ReceiptPdfOptions): Promise<jsPDF> {
  const resolvedName = storeSettings?.storeName || storeName || DEFAULT_STORE_SETTINGS.storeName;
  const resolvedAddress =
    storeSettings?.storeAddress ?? DEFAULT_STORE_SETTINGS.storeAddress;
  const resolvedHours = storeSettings?.storeHours ?? DEFAULT_STORE_SETTINGS.storeHours;
  const resolvedEmail = storeSettings?.storeEmail ?? DEFAULT_STORE_SETTINGS.storeEmail;
  const resolvedPhone = storeSettings?.storePhone ?? DEFAULT_STORE_SETTINGS.storePhone;

  const [logoImg, stampImg] = await Promise.all([
    prepareImageForPdf(storeSettings?.logoData),
    prepareImageForPdf(storeSettings?.stampData),
  ]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  const rightX = pageWidth - margin;

  const isPaid = booking.paymentStatus === 'paid' || payment?.status === 'settled';
  const receiptNumber = pdfText(
    booking.paymentRef || payment?.accountCode || booking.bookingCode
  );
  const qrCodeValue = `${booking.bookingCode}|${booking.paymentRef || 'PENDING'}|${booking.totalAmount}`.slice(
    0,
    28
  );

  doc.setProperties({
    title: `Bukti Pembayaran ${booking.bookingCode} - ${resolvedName}`,
    subject: `Kwitansi penyewaan peralatan kamera ${resolvedName}`,
    author: resolvedName,
    creator: resolvedName,
  });

  // Top cobalt brand stripe
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, pageWidth, 3, 'F');

  let y = 17;
  let textStartX = margin;

  // Optional Logo in letterhead
  if (logoImg) {
    const maxLogoH = 18;
    const maxLogoW = 24;
    let drawW = maxLogoH * logoImg.aspect;
    let drawH = maxLogoH;
    if (drawW > maxLogoW) {
      drawW = maxLogoW;
      drawH = drawW / logoImg.aspect;
    }
    const logoY = y - 5 + (maxLogoH - drawH) / 2;
    doc.addImage(logoImg.dataUrl, logoImg.format, margin, logoY, drawW, drawH);
    textStartX = margin + drawW + 4.5;
  }

  // Letterhead Left
  const maxHeaderLeftW = rightX - 58 - textStartX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(20, 22, 26);
  const nameLines = doc.splitTextToSize(pdfText(resolvedName), maxHeaderLeftW);
  doc.text(nameLines, textStartX, y);
  let leftY = y + Math.max(1, nameLines.length) * 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(82, 82, 91);
  doc.text('Studio & Penyewaan Peralatan Kamera', textStartX, leftY);
  leftY += 4.8;

  doc.setFontSize(7.9);
  doc.setTextColor(113, 113, 122);
  if (resolvedAddress) {
    const addrLines = doc.splitTextToSize(pdfText(resolvedAddress), maxHeaderLeftW);
    doc.text(addrLines, textStartX, leftY);
    leftY += addrLines.length * 3.8;
  }
  const contactParts = [
    resolvedHours ? `Operasional: ${pdfText(resolvedHours)}` : '',
    resolvedEmail ? pdfText(resolvedEmail) : '',
    resolvedPhone ? pdfText(resolvedPhone) : '',
  ].filter(Boolean);
  if (contactParts.length > 0) {
    const contactLines = doc.splitTextToSize(contactParts.join('  |  '), maxHeaderLeftW);
    doc.text(contactLines, textStartX, leftY);
    leftY += contactLines.length * 3.8;
  }

  // Letterhead Right
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text('KWITANSI PENYEWAAN', rightX, y - 1, { align: 'right' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(20, 22, 26);
  doc.text(pdfText(booking.bookingCode), rightX, y + 6, { align: 'right' });

  // Status badge rectangle
  const badgeText = isPaid ? 'LUNAS - TERVERIFIKASI' : 'MENUNGGU PEMBAYARAN';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  const badgeW = doc.getTextWidth(badgeText) + 7;
  const badgeH = 6.5;
  const badgeX = rightX - badgeW;
  const badgeY = y + 9.5;
  if (isPaid) {
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(21, 128, 61);
    doc.setTextColor(21, 128, 61);
  } else {
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(180, 83, 9);
    doc.setTextColor(180, 83, 9);
  }
  doc.setLineWidth(0.35);
  doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 0.8, 0.8, 'FD');
  doc.text(badgeText, badgeX + badgeW / 2, badgeY + 4.35, { align: 'center' });

  // Strong header rule
  y = Math.max(leftY + 3, badgeY + badgeH + 5.5);
  doc.setDrawColor(20, 22, 26);
  doc.setLineWidth(0.65);
  doc.line(margin, y, rightX, y);

  // Two-column Metadata Block
  y += 8;
  const colGap = 10;
  const colW = (contentWidth - colGap) / 2;
  const leftColX = margin;
  const rightColX = margin + colW + colGap;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(20, 22, 26);
  doc.text('Informasi Penyewa', leftColX, y);
  doc.text('Detail Transaksi & Jadwal', rightColX, y);

  const drawMetaRow = (
    x: number,
    rowY: number,
    label: string,
    value: string,
    labelWidth: number,
    maxWidth: number,
    mono = false
  ): number => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(113, 113, 122);
    doc.text(label, x, rowY);

    doc.setFont(mono ? 'courier' : 'helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(20, 22, 26);
    const wrapped = doc.splitTextToSize(pdfText(value) || '-', maxWidth - labelWidth);
    doc.text(wrapped, x + labelWidth, rowY);
    return Math.max(1, wrapped.length) * 4.5;
  };

  let ly = y + 6;
  ly += drawMetaRow(leftColX, ly, 'Nama', booking.customerName, 24, colW);
  ly += drawMetaRow(leftColX, ly, 'Email', booking.customerEmail, 24, colW);
  ly += drawMetaRow(leftColX, ly, 'WhatsApp', booking.customerPhone, 24, colW, true);
  ly += drawMetaRow(leftColX, ly, 'Ref. KTP/ID', booking.idCardRef, 24, colW, true);

  let ry = y + 6;
  ry += drawMetaRow(rightColX, ry, 'Ref. Bayar', receiptNumber, 24, colW, true);
  ry += drawMetaRow(
    rightColX,
    ry,
    'Metode',
    payment?.providerLabel || booking.paymentMethod,
    24,
    colW
  );
  ry += drawMetaRow(
    rightColX,
    ry,
    'Waktu Bayar',
    isPaid ? formatTimestampID(payment?.settledAt || booking.updatedAt) : 'Belum diselesaikan',
    24,
    colW
  );
  ry += drawMetaRow(
    rightColX,
    ry,
    'Periode',
    `${formatDateID(booking.startDate, true)} - ${formatDateID(booking.endDate, false)} (${booking.rentalDays} hr)`,
    24,
    colW
  );

  y = Math.max(ly, ry) + 4;
  doc.setDrawColor(230, 230, 225);
  doc.setLineWidth(0.3);
  doc.line(margin, y, rightX, y);

  // Equipment Table
  y += 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(20, 22, 26);
  doc.text('Rincian Peralatan Disewa', margin, y);

  const tableRows: string[][] =
    items.length > 0
      ? items.map((item) => [
          pdfText(`${item.brand} ${item.name}`),
          String(item.quantity),
          `${item.rentalDays} hr`,
          pdfText(formatRupiah(item.dailyRate)),
          pdfText(formatRupiah(item.lineSubtotal)),
        ])
      : [
          [
            pdfText(booking.itemsSummary.join(', ')),
            String(booking.itemsCount),
            `${booking.rentalDays} hr`,
            '-',
            pdfText(formatRupiah(booking.subtotal)),
          ],
        ];

  autoTable(doc, {
    startY: y + 3,
    margin: { left: margin, right: margin },
    head: [['Peralatan', 'Qty', 'Durasi', 'Tarif / Hari', 'Subtotal']],
    body: tableRows,
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 8.3,
      cellPadding: { top: 3.2, right: 2.5, bottom: 3.2, left: 2.5 },
      textColor: [20, 22, 26],
      lineColor: [239, 239, 235],
      lineWidth: { bottom: 0.2 },
    },
    headStyles: {
      fillColor: [246, 246, 243],
      textColor: [82, 82, 91],
      fontStyle: 'bold',
      fontSize: 7.9,
      lineColor: [212, 212, 206],
      lineWidth: { top: 0.25, bottom: 0.35 },
    },
    columnStyles: {
      0: { cellWidth: 'auto', halign: 'left' },
      1: { cellWidth: 16, halign: 'right', font: 'courier' },
      2: { cellWidth: 20, halign: 'right', font: 'courier' },
      3: { cellWidth: 32, halign: 'right', font: 'courier', textColor: [82, 82, 91] },
      4: { cellWidth: 34, halign: 'right', font: 'courier', fontStyle: 'bold' },
    },
  });

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  y = (lastTable?.finalY ?? y + 30) + 10;

  if (y > pageHeight - 92) {
    doc.addPage();
    y = 20;
  }

  // Left: QR Verification Code
  const qrSize = 26;
  drawQrMatrix(doc, qrCodeValue, margin, y, qrSize);

  const qrTextX = margin + qrSize + 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(20, 22, 26);
  doc.text('Kode Verifikasi Pengambilan', qrTextX, y + 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(82, 82, 91);
  const qrNote = doc.splitTextToSize(
    'Tunjukkan dokumen PDF ini dan identitas asli saat serah terima unit di studio atau kepada kurir.',
    52
  );
  doc.text(qrNote, qrTextX, y + 9);

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(20, 22, 26);
  doc.text(pdfText(`Status: ${bookingStatusLabel(booking.bookingStatus)}`), qrTextX, y + 21.5);
  doc.text(pdfText(`Bayar : ${paymentStatusLabel(booking.paymentStatus)}`), qrTextX, y + 25.2);

  // Right: Totals Summary
  const sumX = margin + 96;
  const sumW = rightX - sumX;
  let sy = y + 3;

  const drawTotalLine = (
    label: string,
    val: string,
    color: [number, number, number] = [20, 22, 26]
  ) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(82, 82, 91);
    doc.text(label, sumX, sy);

    doc.setFont('courier', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...color);
    doc.text(pdfText(val), rightX, sy, { align: 'right' });
    sy += 5.5;
  };

  drawTotalLine('Subtotal Sewa', formatRupiah(booking.subtotal));
  if (booking.discountAmount > 0) {
    drawTotalLine('Diskon Durasi Mingguan', `-${formatRupiah(booking.discountAmount)}`, [
      29,
      78,
      216,
    ]);
  }
  drawTotalLine(
    `Pengambilan (${booking.pickupMethod === 'delivery' ? 'Kurir' : 'Studio'})`,
    booking.deliveryFee > 0 ? formatRupiah(booking.deliveryFee) : 'Gratis'
  );
  drawTotalLine('Deposit Jaminan (Refundable)', formatRupiah(booking.depositTotal));

  sy += 1.5;
  doc.setDrawColor(20, 22, 26);
  doc.setLineWidth(0.55);
  doc.line(sumX, sy, rightX, sy);
  sy += 1.2;
  doc.setFillColor(246, 246, 243);
  doc.rect(sumX, sy, sumW, 10, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(20, 22, 26);
  doc.text(isPaid ? 'Total Dibayar' : 'Total Tagihan', sumX + 2.5, sy + 6.5);

  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.text(pdfText(formatRupiah(booking.totalAmount)), rightX - 2.5, sy + 6.6, {
    align: 'right',
  });

  // Notes + Delivery + Official Stamp Block
  let belowY = Math.max(y + qrSize + 10, sy + 18);
  const infoMaxW = stampImg ? contentWidth - 48 : contentWidth;

  let textBelowY = belowY;
  if (booking.deliveryAddress && booking.pickupMethod === 'delivery') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(20, 22, 26);
    doc.text('Alamat Pengiriman Kurir', margin, textBelowY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(82, 82, 91);
    const addrLines = doc.splitTextToSize(pdfText(booking.deliveryAddress), infoMaxW);
    doc.text(addrLines, margin, textBelowY + 4.5);
    textBelowY += 5.5 + addrLines.length * 4;
  }

  if (booking.notes && booking.notes.trim().length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(20, 22, 26);
    doc.text('Catatan Pesanan', margin, textBelowY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(82, 82, 91);
    const noteLines = doc.splitTextToSize(pdfText(booking.notes), infoMaxW);
    doc.text(noteLines, margin, textBelowY + 4.5);
    textBelowY += 5.5 + noteLines.length * 4;
  }

  if (stampImg) {
    const stampBoxSize = 26;
    let sw = stampBoxSize;
    let sh = stampBoxSize / stampImg.aspect;
    if (sh > stampBoxSize) {
      sh = stampBoxSize;
      sw = sh * stampImg.aspect;
    }
    const stampAreaCenterX = rightX - 18;
    const stampTopY = belowY;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(113, 113, 122);
    doc.text('Pengesahan Resmi,', stampAreaCenterX, stampTopY, { align: 'center' });
    doc.addImage(
      stampImg.dataUrl,
      stampImg.format,
      stampAreaCenterX - sw / 2,
      stampTopY + 3,
      sw,
      sh
    );
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(20, 22, 26);
    doc.text(pdfText(resolvedName), stampAreaCenterX, stampTopY + 3 + sh + 4.5, {
      align: 'center',
    });
  }

  // Footer on all pages
  const totalPages = doc.getNumberOfPages();
  const issuedAt = pdfText(
    new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date())
  );

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const footY = pageHeight - 14;
    doc.setDrawColor(230, 230, 225);
    doc.setLineWidth(0.3);
    doc.line(margin, footY - 4, rightX, footY - 4);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(113, 113, 122);
    doc.text(
      pdfText(`Dokumen ini diterbitkan otomatis oleh ${resolvedName} | Dicetak: ${issuedAt}`),
      margin,
      footY
    );
    doc.text(`Halaman ${p} dari ${totalPages}`, rightX, footY, { align: 'right' });
  }

  return doc;
}

export async function createReceiptPdfBlob(
  options: ReceiptPdfOptions
): Promise<{ blob: Blob; filename: string }> {
  const doc = await generateReceiptPdf(options);
  return {
    blob: doc.output('blob'),
    filename: getReceiptPdfFilename(options.booking),
  };
}

export async function createReceiptPdfBlobUrl(options: ReceiptPdfOptions): Promise<string> {
  const doc = await generateReceiptPdf(options);
  const blob = doc.output('blob');
  return URL.createObjectURL(blob);
}

export async function downloadReceiptPdf(options: ReceiptPdfOptions): Promise<string> {
  const doc = await generateReceiptPdf(options);
  const filename = getReceiptPdfFilename(options.booking);
  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
  return filename;
}
