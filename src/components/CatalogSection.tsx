import { ArrowRight, Calendar, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { HERO_IMAGE } from '../data/catalog';
import type { Equipment, EquipmentCategory, StockReservation } from '../types';
import { EQUIPMENT_CATEGORIES } from '../types';
import {
  diffDaysInclusive,
  formatDateID,
  formatRupiah,
  getAvailableStockForRange,
  todayISO,
} from '../utils/format';
import { GearVisual } from './GearVisual';

interface CatalogSectionProps {
  storeName: string;
  equipment: Equipment[];
  reservations: StockReservation[];
  startDate: string;
  endDate: string;
  onDateChange: (start: string, end: string) => void;
  onSelectEquipment: (item: Equipment) => void;
  onQuickAdd: (item: Equipment) => void;
  onOpenSchedule: () => void;
  onOpenTracking: () => void;
  loading: boolean;
  isUsingPreviewCatalog: boolean;
  isAdmin: boolean;
  onSeedCatalog: () => void;
  seeding: boolean;
}

export function CatalogSection({
  storeName,
  equipment,
  reservations,
  startDate,
  endDate,
  onDateChange,
  onSelectEquipment,
  onQuickAdd,
  onOpenSchedule,
  onOpenTracking,
  loading,
  isUsingPreviewCatalog,
  isAdmin,
  onSeedCatalog,
  seeding,
}: CatalogSectionProps) {
  const [category, setCategory] = useState<'Semua' | EquipmentCategory>('Semua');
  const [searchTerm, setSearchTerm] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const rentalDays = diffDaysInclusive(startDate, endDate);
  const minDate = todayISO();

  const filteredEquipment = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return equipment
      .filter((item) => item.isActive)
      .filter((item) => category === 'Semua' || item.category === category)
      .filter(
        (item) =>
          !q ||
          item.name.toLowerCase().includes(q) ||
          item.brand.toLowerCase().includes(q) ||
          item.mount.toLowerCase().includes(q)
      )
      .map((item) => ({
        item,
        available: getAvailableStockForRange(
          item.id,
          item.totalStock,
          startDate,
          endDate,
          reservations
        ),
      }))
      .filter((entry) => !onlyAvailable || entry.available > 0);
  }, [equipment, category, searchTerm, onlyAvailable, startDate, endDate, reservations]);

  const totalUnits = useMemo(
    () => equipment.filter((e) => e.isActive).reduce((sum, e) => sum + e.totalStock, 0),
    [equipment]
  );

  const totalAvailableNow = useMemo(
    () =>
      equipment
        .filter((e) => e.isActive)
        .reduce(
          (sum, e) =>
            sum + getAvailableStockForRange(e.id, e.totalStock, startDate, endDate, reservations),
          0
        ),
    [equipment, startDate, endDate, reservations]
  );

  const handleStartChange = (nextStart: string) => {
    if (!nextStart) return;
    const nextEnd = nextStart > endDate ? nextStart : endDate;
    onDateChange(nextStart, nextEnd);
  };

  const handleEndChange = (nextEnd: string) => {
    if (!nextEnd) return;
    onDateChange(startDate, nextEnd < startDate ? startDate : nextEnd);
  };

  return (
    <div>
      {/* Section 1: High-Contrast Obsidian Cinema Hero */}
      <section className="hero-grid-surface text-white pb-16 md:pb-20">
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 pt-10 md:pt-14">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center">
              <p className="text-xs font-medium tracking-[0.04em] text-[#93C5FD]">
                Jakarta Selatan · Studio & Rental Sinema
              </p>
              <h1 className="mt-4 text-[clamp(2.35rem,4.1vw,3.65rem)] leading-[1.06] font-bold tracking-[-0.03em] text-white [text-wrap:balance]">
                Peralatan sinema siap produksi, tanpa ribet jadwal.
              </h1>
              <p className="mt-5 text-[15px] md:text-base leading-relaxed text-[#A1A1AA] max-w-[44ch]">
                Pantau stok kamera & lensa sesuai tanggal syuting secara real-time, selesaikan
                booking online lewat QRIS atau Virtual Account, dan lacak status peminjaman hingga
                pengembalian.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href="#katalog-alat"
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Jelajahi Katalog</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={onOpenSchedule}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-white/8 border border-white/15 rounded-lg hover:bg-white/14 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Kalender Stok</span>
                </button>
              </div>

              <div className="mt-9 pt-6 border-t border-white/10 grid grid-cols-3 gap-4">
                <div>
                  <p className="font-mono text-xl font-bold tabular-nums text-white">
                    {equipment.filter((e) => e.isActive).length}
                  </p>
                  <p className="mt-0.5 text-xs text-[#A1A1AA]">Model Alat</p>
                </div>
                <div>
                  <p className="font-mono text-xl font-bold tabular-nums text-white">
                    {totalUnits}
                  </p>
                  <p className="mt-0.5 text-xs text-[#A1A1AA]">Total Unit</p>
                </div>
                <div>
                  <p className="font-mono text-xl font-bold tabular-nums text-white">s.d. 15%</p>
                  <p className="mt-0.5 text-xs text-[#A1A1AA]">Diskon ≥5 Hari</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 relative min-h-[280px] sm:min-h-[380px] lg:min-h-[440px] rounded-2xl overflow-hidden border border-white/12 bg-[#1A1D24]">
              <img
                src={HERO_IMAGE}
                alt={`Rig kamera sinema lengkap di studio ${storeName}`}
                referrerPolicy="no-referrer"
                className="w-full h-full lg:h-full object-cover object-center"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/70 via-black/25 to-transparent"
              />
              <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4 text-white">
                <div>
                  <p className="text-xs text-white/75">Paket Sorotan Produksi</p>
                  <p className="text-sm font-semibold mt-0.5">
                    Sony FX3 · FE 24-70mm GM II · DJI RS 4 Pro
                  </p>
                </div>
                <span className="font-mono text-xs text-white/90 tabular-nums shrink-0">
                  Siap Ambil Hari Ini
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Overlapping Elevated 4-Column Availability Finder Strip */}
      <section className="max-w-[1200px] mx-auto px-5 md:px-8 -mt-9 relative z-10">
        <div className="bg-white border border-[#E2E2DC] rounded-2xl shadow-[0_14px_40px_rgba(14,16,20,0.08)] p-4 md:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label htmlFor="start-date" className="block text-xs font-semibold text-[#3F3F46] mb-1.5">
              Tanggal Ambil
            </label>
            <input
              id="start-date"
              type="date"
              min={minDate}
              value={startDate}
              onChange={(e) => handleStartChange(e.target.value)}
              className="w-full h-10 px-3 text-sm font-mono tabular-nums text-[#14161A] bg-[#F6F6F3] border border-[#E2E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
            />
          </div>
          <div>
            <label htmlFor="end-date" className="block text-xs font-semibold text-[#3F3F46] mb-1.5">
              Tanggal Kembali
            </label>
            <input
              id="end-date"
              type="date"
              min={startDate}
              value={endDate}
              onChange={(e) => handleEndChange(e.target.value)}
              className="w-full h-10 px-3 text-sm font-mono tabular-nums text-[#14161A] bg-[#F6F6F3] border border-[#E2E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
            />
          </div>
          <div className="sm:border-l sm:border-[#EFEFEB] sm:pl-5 py-1">
            <p className="text-xs font-medium text-[#71717A]">Durasi Terpilih</p>
            <p className="mt-1 text-base font-bold font-mono tabular-nums text-[#14161A]">
              {rentalDays} Hari{' '}
              {rentalDays >= 5 && (
                <span className="font-sans text-xs font-semibold text-[#2563EB]">
                  · Hemat 15%
                </span>
              )}
            </p>
          </div>
          <div className="sm:border-l sm:border-[#EFEFEB] sm:pl-5 py-1">
            <p className="text-xs font-medium text-[#71717A]">Stok Tersedia</p>
            <p className="mt-1 text-base font-bold font-mono tabular-nums text-[#15803D]">
              {totalAvailableNow}/{totalUnits} Unit Siap
            </p>
          </div>
        </div>
      </section>

      {/* Optional one-time admin publish banner when Firestore equipment is empty */}
      {isUsingPreviewCatalog && isAdmin && (
        <section className="max-w-[1200px] mx-auto px-5 md:px-8 mt-8">
          <div className="bg-white border border-[#D4D4CE] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[#14161A]">
                Katalog database belum diinisialisasi
              </h2>
              <p className="mt-0.5 text-xs text-[#52525B]">
                Terbitkan 9 peralatan awal ke Firestore agar booking online, kwitansi, dan tracking
                tersimpan permanen.
              </p>
            </div>
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedCatalog}
              className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {seeding ? 'Menerbitkan...' : 'Terbitkan Katalog ke Database'}
            </button>
          </div>
        </section>
      )}

      {/* Section 2: Equipment Catalog */}
      <section
        id="katalog-alat"
        className="max-w-[1200px] mx-auto px-5 md:px-8 pt-12 md:pt-16 pb-16 scroll-mt-20"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-[#E2E2DC]">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold tracking-[-0.025em] text-[#14161A]">
              Katalog Peralatan
            </h2>
            <p className="mt-1.5 text-sm text-[#52525B]">
              Menampilkan stok untuk {formatDateID(startDate, true)} –{' '}
              {formatDateID(endDate, true)} ({rentalDays} hari sewa)
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari kamera, lensa, mount..."
                className="w-full sm:w-64 h-10 pl-9 pr-3 text-sm bg-white border border-[#E2E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
              />
            </div>

            <button
              type="button"
              onClick={() => setOnlyAvailable((prev) => !prev)}
              className={`h-10 px-4 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                onlyAvailable
                  ? 'bg-[#14161A] text-white border-[#14161A]'
                  : 'bg-white text-[#3F3F46] border-[#E2E2DC] hover:bg-[#EFEFEB]'
              }`}
            >
              {onlyAvailable ? 'Hanya Tersedia: Aktif' : 'Hanya Unit Tersedia'}
            </button>
          </div>
        </div>

        {/* Category segmented tabs */}
        <div
          className="mt-5 flex items-center gap-1.5 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Filter kategori"
        >
          {(['Semua', ...EQUIPMENT_CATEGORIES] as const).map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#14161A] text-white'
                    : 'bg-transparent text-[#52525B] hover:bg-[#E8E8E3] hover:text-[#14161A]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-7">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white border border-[#E2E2DC] rounded-2xl overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#EAEAE6]" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-24 bg-[#EAEAE6] rounded" />
                  <div className="h-5 w-48 bg-[#EAEAE6] rounded" />
                  <div className="h-4 w-32 bg-[#EAEAE6] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredEquipment.length === 0 ? (
          <div className="mt-10 bg-white border border-[#E2E2DC] rounded-2xl p-12 text-center">
            <p className="text-base font-semibold text-[#14161A]">Tidak ada peralatan yang cocok</p>
            <p className="mt-1.5 text-sm text-[#52525B]">
              Ubah kata kunci, kategori, atau nonaktifkan filter ketersediaan.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory('Semua');
                setSearchTerm('');
                setOnlyAvailable(false);
              }}
              className="mt-5 px-4 py-2 text-sm font-medium text-[#14161A] border border-[#E2E2DC] rounded-lg hover:bg-[#F1F1EE] cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-7">
            {filteredEquipment.map(({ item, available }) => {
              const outOfStock = available <= 0;
              return (
                <article
                  key={item.id}
                  className="group bg-white border border-[#E2E2DC] rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-1 hover:border-[#C5C5BD] hover:shadow-[0_14px_32px_rgba(14,16,20,0.06)]"
                >
                  <button
                    type="button"
                    onClick={() => onSelectEquipment(item)}
                    className="w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB]"
                  >
                    <GearVisual
                      imageKey={item.imageKey}
                      alt={`${item.brand} ${item.name}`}
                      className="aspect-[4/3] w-full"
                    />
                  </button>

                  <div className="p-5 flex-1 flex flex-col">
                    <div className="flex items-center gap-1.5 text-xs text-[#52525B]">
                      <span>{item.brand}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          outOfStock ? 'text-[#B91C1C] font-semibold' : 'text-[#15803D] font-semibold'
                        }
                      >
                        {outOfStock ? 'Penuh' : `Sisa ${available}/${item.totalStock}`}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectEquipment(item)}
                      className="mt-1.5 text-left cursor-pointer"
                    >
                      <h3 className="text-[17px] font-bold tracking-[-0.015em] text-[#14161A] group-hover:text-[#2563EB] transition-colors">
                        {item.name}
                      </h3>
                    </button>

                    <p className="mt-1 text-xs text-[#71717A] line-clamp-2 leading-relaxed">
                      {item.mount} · {item.condition}
                    </p>

                    <div className="mt-auto pt-4 flex items-center justify-between gap-3 border-t border-[#F1F1EE]">
                      <div>
                        <p className="font-mono text-[15px] font-bold tabular-nums text-[#14161A]">
                          {formatRupiah(item.dailyRate)}
                        </p>
                        <p className="text-[11px] text-[#71717A]">per hari</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onSelectEquipment(item)}
                          className="px-3 py-2 text-xs font-medium text-[#3F3F46] bg-[#F6F6F3] rounded-lg hover:bg-[#E8E8E3] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => onQuickAdd(item)}
                          className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium text-white bg-[#14161A] rounded-lg hover:bg-[#2563EB] disabled:bg-[#D4D4CE] disabled:text-[#71717A] disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{outOfStock ? 'Habis' : 'Sewa'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: High-Impact Dark Studio Process Band */}
      <section className="dark-band-surface text-white py-16 md:py-20">
        <div className="max-w-[1200px] mx-auto px-5 md:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-10 border-b border-white/10">
            <div>
              <p className="text-xs font-medium tracking-[0.04em] text-[#93C5FD]">
                Alur Sewa Transparan
              </p>
              <h2 className="mt-2 text-2xl md:text-3xl font-bold tracking-[-0.025em]">
                Dari cek stok hingga unit kembali, semua terlacak.
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenTracking}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#14161A] bg-white rounded-lg hover:bg-[#F1F1EE] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start md:self-auto"
            >
              <span>Lacak Pesanan Saya</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="pt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              {
                num: '01',
                title: 'Pilih Tanggal & Cek Stok',
                desc: 'Jadwal reservasi terintegrasi mencegah bentrok unit pada hari produksi Anda.',
              },
              {
                num: '02',
                title: 'Bayar QRIS / VA Instan',
                desc: 'Dukung QRIS, BCA, Mandiri, BNI, GoPay, OVO, dan kartu dalam satu alur checkout.',
              },
              {
                num: '03',
                title: 'Cetak Kwitansi Resmi',
                desc: 'Unduh atau cetak bukti pembayaran lengkap dengan kode QR verifikasi serah terima.',
              },
              {
                num: '04',
                title: 'Tracking Proses Peminjaman',
                desc: 'Pantau status persiapan alat, masa sewa aktif, hingga pengembalian deposit.',
              },
            ].map((step) => (
              <div key={step.num}>
                <p className="font-mono text-xs font-semibold text-[#60A5FA]">{step.num}</p>
                <h3 className="mt-3 text-base font-semibold text-white">{step.title}</h3>
                <p className="mt-2 text-sm text-[#A1A1AA] leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
