import type { User } from 'firebase/auth';
import { LogOut, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { UserProfile } from '../types';
import { FIELD_LIMITS } from '../types';
import { parseFirestoreErrorMessage } from '../utils/format';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  onSaveProfile: (data: {
    displayName: string;
    phone: string;
    defaultAddress: string;
  }) => Promise<void>;
  onSignOut: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function ProfileModal({
  open,
  onClose,
  user,
  userProfile,
  isAdmin,
  onSaveProfile,
  onSignOut,
}: ProfileModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [defaultAddress, setDefaultAddress] = useState('');
  const [photoFailed, setPhotoFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    setDisplayName(userProfile?.displayName || user.displayName || '');
    setPhone(userProfile?.phone || '');
    setDefaultAddress(userProfile?.defaultAddress || '');
    setPhotoFailed(false);
    setErrorMsg('');
    setSavedNotice(false);
  }, [open, user, userProfile]);

  if (!open || !user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSavedNotice(false);

    const trimmedName = displayName.trim();
    const trimmedPhone = phone.trim();
    const trimmedAddress = defaultAddress.trim();

    if (trimmedName.length < 2) {
      setErrorMsg('Nama lengkap wajib diisi minimal 2 karakter.');
      return;
    }
    if (trimmedPhone.length > 0 && trimmedPhone.length < 6) {
      setErrorMsg('Nomor WhatsApp / HP minimal 6 digit.');
      return;
    }

    setSaving(true);
    try {
      await onSaveProfile({
        displayName: trimmedName.slice(0, FIELD_LIMITS.customerName),
        phone: trimmedPhone.slice(0, FIELD_LIMITS.customerPhone),
        defaultAddress: trimmedAddress.slice(0, FIELD_LIMITS.deliveryAddress),
      });
      setSavedNotice(true);
      window.setTimeout(() => {
        onClose();
      }, 650);
    } catch (err) {
      setErrorMsg(parseFirestoreErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const shownName = displayName.trim() || user.displayName || user.email || 'Pengguna';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-[#E2E2DC] shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E6E6E1] flex items-center justify-between gap-4 bg-[#111318] text-white">
          <div className="flex items-center gap-3.5 min-w-0">
            {user.photoURL && !photoFailed ? (
              <img
                src={user.photoURL}
                alt={shownName}
                referrerPolicy="no-referrer"
                onError={() => setPhotoFailed(true)}
                className="w-11 h-11 rounded-full object-cover border border-white/20 shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-[#2563EB] text-white text-sm font-bold flex items-center justify-center shrink-0">
                {getInitials(shownName)}
              </div>
            )}
            <div className="min-w-0">
              <h2
                id="profile-modal-title"
                className="text-base font-bold tracking-[-0.015em] truncate"
              >
                Ubah Profil
              </h2>
              <p className="text-xs text-[#A1A1AA] truncate">
                {isAdmin ? 'Admin Studio' : 'Akun Penyewa'} · {user.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg border border-white/15 flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            aria-label="Tutup profil"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
              {errorMsg}
            </div>
          )}

          {savedNotice && (
            <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D] font-medium">
              Profil berhasil diperbarui dan akan otomatis digunakan saat booking.
            </div>
          )}

          <div>
            <label
              htmlFor="profile-name"
              className="block text-xs font-semibold text-[#3F3F46] mb-1.5"
            >
              Nama Lengkap
            </label>
            <input
              id="profile-name"
              type="text"
              required
              maxLength={FIELD_LIMITS.customerName}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Nama lengkap untuk kwitansi sewa"
              className="w-full h-10 px-3 text-sm text-[#14161A] bg-[#F6F6F3] border border-[#E2E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label
              htmlFor="profile-email"
              className="block text-xs font-semibold text-[#3F3F46] mb-1.5"
            >
              Email Akun Google
            </label>
            <input
              id="profile-email"
              type="email"
              disabled
              value={user.email || ''}
              className="w-full h-10 px-3 text-sm text-[#71717A] bg-[#EFEFEB] border border-[#E2E2DC] rounded-lg cursor-not-allowed"
            />
            <p className="mt-1 text-[11px] text-[#71717A]">
              Email mengikuti akun Google terverifikasi dan tidak dapat diubah di sini.
            </p>
          </div>

          <div>
            <label
              htmlFor="profile-phone"
              className="block text-xs font-semibold text-[#3F3F46] mb-1.5"
            >
              Nomor WhatsApp / HP
            </label>
            <input
              id="profile-phone"
              type="tel"
              maxLength={FIELD_LIMITS.customerPhone}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Contoh: 081234567890"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums text-[#14161A] bg-[#F6F6F3] border border-[#E2E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="profile-address"
                className="block text-xs font-semibold text-[#3F3F46]"
              >
                Alamat Pengantaran Default
              </label>
              <span className="text-[11px] font-mono tabular-nums text-[#71717A]">
                {defaultAddress.length}/{FIELD_LIMITS.deliveryAddress}
              </span>
            </div>
            <textarea
              id="profile-address"
              rows={3}
              maxLength={FIELD_LIMITS.deliveryAddress}
              value={defaultAddress}
              onChange={(e) => setDefaultAddress(e.target.value)}
              placeholder="Alamat studio, kantor, atau rumah di area Jakarta untuk pengiriman kurir..."
              className="w-full p-3 text-sm text-[#14161A] bg-[#F6F6F3] border border-[#E2E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
            />
          </div>

          <div className="pt-3 border-t border-[#EFEFEB] flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar Akun</span>
            </button>

            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-xs font-medium text-[#3F3F46] bg-white border border-[#E2E2DC] rounded-lg hover:bg-[#F6F6F3] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                {saving ? 'Menyimpan...' : 'Simpan Profil'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
