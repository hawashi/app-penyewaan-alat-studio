import { Menu, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import type { AppView } from '../types';

interface HeaderProps {
  storeName: string;
  logoData?: string;
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  cartCount: number;
  onOpenCart: () => void;
}

const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'catalog', label: 'Katalog' },
  { id: 'schedule', label: 'Jadwal' },
  { id: 'bookings', label: 'Pesanan' },
  { id: 'tracking', label: 'Lacak' },
  { id: 'admin', label: 'Admin' },
];

export function Header({
  storeName,
  logoData,
  activeView,
  onNavigate,
  cartCount,
  onOpenCart,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (view: AppView) => {
    onNavigate(view);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isDarkHero = activeView === 'catalog';

  return (
    <header
      className={`sticky top-0 z-40 transition-colors border-b ${
        isDarkHero
          ? 'bg-[#0E1014]/95 backdrop-blur-md border-white/10 text-white'
          : 'bg-[#F6F6F3]/95 backdrop-blur-md border-[#E6E6E1] text-[#14161A]'
      }`}
    >
      <div className="max-w-[1200px] mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Logo & wordmark */}
        <button
          type="button"
          onClick={() => handleNav('catalog')}
          className={`inline-flex items-center gap-2.5 text-xl font-bold tracking-[-0.03em] whitespace-nowrap shrink-0 max-w-[220px] sm:max-w-[300px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded ${
            isDarkHero ? 'text-white' : 'text-[#14161A]'
          }`}
        >
          {logoData && (
            <img
              src={logoData}
              alt={`Logo ${storeName}`}
              className={`h-8 w-auto max-w-[44px] object-contain shrink-0 rounded-sm ${
                isDarkHero ? 'bg-white/95 p-0.5' : ''
              }`}
            />
          )}
          <span className="truncate">{storeName}</span>
        </button>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Navigasi utama">
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-1 text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded ${
                  isDarkHero
                    ? active
                      ? 'text-white font-semibold'
                      : 'text-[#A1A1AA] font-medium hover:text-white'
                    : active
                      ? 'text-[#14161A] font-semibold'
                      : 'text-[#52525B] font-medium hover:text-[#14161A]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 right-0 -bottom-[1px] h-[2px] ${
                      isDarkHero ? 'bg-[#3B82F6]' : 'bg-[#14161A]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
              isDarkHero
                ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                : 'bg-[#14161A] text-white hover:bg-[#27272A]'
            }`}
          >
            <ShoppingBag className="w-4 h-4" strokeWidth={1.75} />
            <span>Tas Sewa</span>
            {cartCount > 0 && (
              <span className="font-mono text-xs tabular-nums text-white/85">({cartCount})</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className={`md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border ${
              isDarkHero
                ? 'border-white/15 bg-white/5 text-white'
                : 'border-[#E6E6E1] bg-white text-[#14161A]'
            }`}
            aria-label={mobileOpen ? 'Tutup menu' : 'Buka menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          className={`md:hidden border-t px-5 py-3 flex flex-col gap-1 ${
            isDarkHero
              ? 'bg-[#111318] border-white/10'
              : 'bg-white border-[#E6E6E1]'
          }`}
          aria-label="Navigasi seluler"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm whitespace-nowrap transition-colors ${
                  isDarkHero
                    ? active
                      ? 'bg-white/10 text-white font-semibold'
                      : 'text-[#A1A1AA] hover:bg-white/5'
                    : active
                      ? 'bg-[#F1F1EE] text-[#14161A] font-semibold'
                      : 'text-[#52525B] hover:bg-[#F7F7F5]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
