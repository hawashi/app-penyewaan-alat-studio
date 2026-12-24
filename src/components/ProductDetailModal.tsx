import { Minus, Plus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Equipment, StockReservation } from '../types';
import {
  diffDaysInclusive,
  formatDateID,
  formatRupiah,
  getAvailableStockForRange,
  todayISO,
} from '../utils/format';
import { GearVisual } from './GearVisual';

interface ProductDetailModalProps {
  equipment: Equipment | null;
  reservations: StockReservation[];
  startDate: string;
  endDate: string;
  onDateChange: (start: string, end: string) => void;
  onClose: () => void;
  onAddToCart: (item: Equipment, qty: number) => void;
}

export function ProductDetailModal({
  equipment,
  reservations,
  startDate,
  endDate,
  onDateChange,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const [qty, setQty] = useState(1);

  useEffect(() => {
    setQty(1);
  }, [equipment?.id]);

  if (!equipment) return null;

  const available = getAvailableStockForRange(
    equipment.id,
    equipment.totalStock,
    startDate,
    endDate,
    reservations
  );
  const days = diffDaysInclusive(startDate, endDate);
  const rawSubtotal = equipment.dailyRate * qty * days;
  const discount =
    days >= 5 ? Math.round((rawSubtotal * equipment.weeklyDiscountPct) / 100) : 0;
  const netSubtotal = rawSubtotal - discount;
  const outOfStock = available <= 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 md:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white rounded-2xl border border-[#E6E6E1] overflow-hidden grid grid-cols-1 md:grid-cols-12 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left: Product Image */}
        <div className="md:col-span-6 bg-[#F1F1EE] flex items-center justify-center relative">
          <GearVisual
            imageKey={equipment.imageKey}
            alt={`${equipment.brand} ${equipment.name}`}
            className="w-full aspect-[4/3] md:aspect-auto md:h-full"
          />
          <button
            type="button"
            onClick={onClose}
            className="md:hidden absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 border border-[#E6E6E1] flex items-center justify-center text-[#18181B]"
            aria-label="Tutup detail"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="md:col-span-6 p-6 md:p-7 flex flex-col max-h-[85vh] overflow-y-auto">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs text-[#5C5C63]">
                {equipment.brand} · {equipment.category} · {equipment.mount}
              </p>
              <h2
                id="pdp-title"
                className="mt-1 text-2xl font-bold tracking-[-0.025em] text-[#18181B]"
              >
                {equipment.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="hidden md:inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#E6E6E1] text-[#5C5C63] hover:text-[#18181B] hover:bg-[#F7F7F5] cursor-pointer shrink-0"
              aria-label="Tutup detail"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-4 flex items-baseline justify-between pb-4 border-b border-[#EFEFEB]">
            <div>
              <span className="font-mono text-2xl font-semibold tabular-nums text-[#18181B]">
                {formatRupiah(equipment.dailyRate)}
              </span>
              <span className="ml-1.5 text-xs text-[#71717A]">/ hari</span>
            </div>
            <span
              className={`text-xs font-medium ${
                outOfStock ? 'text-[#B91C1C]' : 'text-[#15803D]'
              }`}
            >
              {outOfStock
                ? 'Stok penuh di tanggal ini'
                : `${available} dari ${equipment.totalStock} unit tersedia`}
            </span>
          </div>

          <p className="mt-4 text-sm text-[#5C5C63] leading-relaxed">{equipment.summary}</p>

          <ul className="mt-4 space-y-1.5 text-xs text-[#3F3F46]">
            {equipment.specs.map((spec, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-[#A1A1AA] select-none">—</span>
                <span>{spec}</span>
              </li>
            ))}
          </ul>

          {/* Inline date picker */}
          <div className="mt-5 pt-4 border-t border-[#EFEFEB] grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#5C5C63] mb-1">
                Mulai Sewa
              </label>
              <input
                type="date"
                min={todayISO()}
                value={startDate}
                onChange={(e) => {
                  const next = e.target.value;
                  if (next) onDateChange(next, next > endDate ? next : endDate);
                }}
                className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#5C5C63] mb-1">
                Selesai Sewa
              </label>
              <input
                type="date"
                min={startDate}
                value={endDate}
                onChange={(e) => {
                  const next = e.target.value;
                  if (next) onDateChange(startDate, next < startDate ? startDate : next);
                }}
                className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-[#F7F7F5] border border-[#E6E6E1] rounded-lg"
              />
            </div>
          </div>

          {/* Quantity & Estimate */}
          <div className="mt-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 border border-[#E6E6E1] rounded-lg p-1 bg-[#F7F7F5]">
              <button
                type="button"
                disabled={qty <= 1}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="w-8 h-8 flex items-center justify-center rounded-md bg-white border border-[#E6E6E1] text-[#18181B] disabled:opacity-40 cursor-pointer"
                aria-label="Kurangi jumlah"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-8 text-center font-mono text-sm font-semibold tabular-nums">
                {qty}
              </span>
              <button
                type="button"
                disabled={qty >= available}
                onClick={() => setQty((q) => Math.min(available, q + 1))}
                className="w-8 h-8 flex items-center justify-center rounded-md bg-white border border-[#E6E6E1] text-[#18181B] disabled:opacity-40 cursor-pointer"
                aria-label="Tambah jumlah"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="text-right">
              <p className="text-[11px] text-[#71717A]">
                {formatDateID(startDate, true)} – {formatDateID(endDate, true)} ({days} hr)
              </p>
              <p className="font-mono text-base font-semibold tabular-nums text-[#18181B]">
                {formatRupiah(netSubtotal)}
              </p>
            </div>
          </div>

          {discount > 0 && (
            <p className="mt-2 text-xs text-[#1D4ED8] text-right font-medium">
              Hemat {formatRupiah(discount)} (diskon mingguan {equipment.weeklyDiscountPct}%)
            </p>
          )}
          <p className="mt-1.5 text-[11px] text-[#71717A] text-right tabular-nums">
            Deposit jaminan: {formatRupiah(equipment.depositAmount * qty)} (dikembalikan saat unit
            kembali)
          </p>

          <button
            type="button"
            disabled={outOfStock}
            onClick={() => {
              onAddToCart(equipment, qty);
              onClose();
            }}
            className="mt-5 w-full py-3 px-4 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] disabled:bg-[#D4D4CE] disabled:text-[#71717A] disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {outOfStock ? 'Tidak Tersedia di Tanggal Ini' : 'Tambah ke Tas Sewa'}
          </button>
        </div>
      </div>
    </div>
  );
}
