import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Equipment, StockReservation } from '../types';
import {
  addDaysISO,
  formatDateID,
  formatDayShortID,
  getAvailableStockForRange,
  todayISO,
} from '../utils/format';

interface ScheduleViewProps {
  equipment: Equipment[];
  reservations: StockReservation[];
  onQuickBookDate: (item: Equipment, dateISO: string) => void;
}

export function ScheduleView({ equipment, reservations, onQuickBookDate }: ScheduleViewProps) {
  const [windowStart, setWindowStart] = useState(todayISO());
  const days = useMemo(
    () => Array.from({ length: 14 }, (_, idx) => addDaysISO(windowStart, idx)),
    [windowStart]
  );

  const activeItems = useMemo(() => equipment.filter((e) => e.isActive), [equipment]);

  return (
    <section className="max-w-[1200px] mx-auto px-5 md:px-8 py-8 md:py-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E6E6E1]">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-[-0.025em] text-[#18181B]">
            Kalender Ketersediaan Stok
          </h1>
          <p className="mt-1.5 text-sm text-[#5C5C63]">
            Pantau sisa unit per tanggal secara real-time. Klik sel tanggal yang tersedia untuk
            langsung memulai booking.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setWindowStart((prev) => addDaysISO(prev, -7))}
            className="inline-flex items-center gap-1 h-9 px-3 text-xs font-medium bg-white border border-[#E6E6E1] rounded-lg hover:bg-[#F1F1EE] cursor-pointer whitespace-nowrap"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>7 Hari Sebelumnya</span>
          </button>
          <button
            type="button"
            onClick={() => setWindowStart(todayISO())}
            className="h-9 px-3 text-xs font-medium bg-white border border-[#E6E6E1] rounded-lg hover:bg-[#F1F1EE] cursor-pointer whitespace-nowrap"
          >
            Hari Ini
          </button>
          <button
            type="button"
            onClick={() => setWindowStart((prev) => addDaysISO(prev, 7))}
            className="inline-flex items-center gap-1 h-9 px-3 text-xs font-medium bg-white border border-[#E6E6E1] rounded-lg hover:bg-[#F1F1EE] cursor-pointer whitespace-nowrap"
          >
            <span>7 Hari Berikutnya</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5C5C63]">
        <p className="font-medium text-[#18181B]">
          Periode: {formatDateID(days[0], true)} – {formatDateID(days[days.length - 1], false)}
        </p>
        <div className="flex items-center gap-4">
          <span>Format sel: Sisa / Total Unit</span>
          <span className="text-[#15803D] font-medium">Tersedia penuh</span>
          <span className="text-[#B45309] font-medium">Menipis</span>
          <span className="text-[#B91C1C] font-medium">Penuh</span>
        </div>
      </div>

      <div className="mt-5 bg-white border border-[#E6E6E1] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[920px]">
            <thead>
              <tr className="bg-[#F7F7F5] border-b border-[#E6E6E1]">
                <th className="sticky left-0 z-10 bg-[#F7F7F5] text-left text-xs font-semibold text-[#3F3F46] px-4 py-3 border-r border-[#E6E6E1] w-60">
                  Peralatan
                </th>
                {days.map((d) => {
                  const { dayName, dayNum } = formatDayShortID(d);
                  const isToday = d === todayISO();
                  return (
                    <th
                      key={d}
                      className={`px-2 py-2.5 text-center border-r border-[#EFEFEB] last:border-r-0 w-14 ${
                        isToday ? 'bg-[#1D4ED8]/8' : ''
                      }`}
                    >
                      <span className="block text-[10px] font-medium text-[#71717A] capitalize">
                        {dayName}
                      </span>
                      <span
                        className={`block mt-0.5 font-mono text-xs tabular-nums ${
                          isToday ? 'font-bold text-[#1D4ED8]' : 'font-semibold text-[#18181B]'
                        }`}
                      >
                        {dayNum}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {activeItems.map((item) => (
                <tr key={item.id} className="border-b border-[#EFEFEB] last:border-b-0">
                  <td className="sticky left-0 z-10 bg-white px-4 py-3 border-r border-[#E6E6E1]">
                    <p className="text-sm font-semibold text-[#18181B] truncate">{item.name}</p>
                    <p className="text-xs text-[#71717A]">
                      {item.brand} · {item.category} · Total {item.totalStock}
                    </p>
                  </td>
                  {days.map((d) => {
                    const avail = getAvailableStockForRange(
                      item.id,
                      item.totalStock,
                      d,
                      d,
                      reservations
                    );
                    const full = avail === 0;
                    const low = !full && avail < item.totalStock;
                    return (
                      <td
                        key={d}
                        className="p-1.5 text-center border-r border-[#F3F3F0] last:border-r-0"
                      >
                        <button
                          type="button"
                          disabled={full}
                          title={`${item.name} · ${formatDateID(d, false)}: ${avail}/${item.totalStock} tersedia`}
                          onClick={() => onQuickBookDate(item, d)}
                          className={`w-full py-2 rounded-md font-mono text-[11px] font-medium tabular-nums transition-colors ${
                            full
                              ? 'bg-[#FEF2F2] text-[#B91C1C] cursor-not-allowed'
                              : low
                                ? 'bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7] cursor-pointer'
                                : 'bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7] cursor-pointer'
                          }`}
                        >
                          {full ? '0' : `${avail}/${item.totalStock}`}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {activeItems.length === 0 && (
        <div className="mt-6 bg-white border border-[#E6E6E1] rounded-xl p-10 text-center text-sm text-[#5C5C63]">
          Belum ada unit peralatan aktif untuk ditampilkan pada jadwal.
        </div>
      )}
    </section>
  );
}
