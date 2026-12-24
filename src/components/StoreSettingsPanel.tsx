import { CheckCircle2, Image as ImageIcon, Stamp, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { UpdateStoreSettingsInput } from '../services/rentalService';
import type { StoreSettings } from '../types';
import { FIELD_LIMITS } from '../types';
import { parseFirestoreErrorMessage } from '../utils/format';
import { compressBrandAssetToDataUrl } from '../utils/image';

interface StoreSettingsPanelProps {
  storeSettings: Omit<StoreSettings, 'updatedAt'>;
  onSaveStoreSettings: (next: UpdateStoreSettingsInput) => Promise<void>;
}

const CHECKER_BG_STYLE = {
  backgroundImage:
    'linear-gradient(45deg, #EAEAE5 25%, transparent 25%), linear-gradient(-45deg, #EAEAE5 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #EAEAE5 75%), linear-gradient(-45deg, transparent 75%, #EAEAE5 75%)',
  backgroundSize: '14px 14px',
  backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0',
} as const;

export function StoreSettingsPanel({
  storeSettings,
  onSaveStoreSettings,
}: StoreSettingsPanelProps) {
  const [nameDraft, setNameDraft] = useState(storeSettings.storeName);
  const [addressDraft, setAddressDraft] = useState(storeSettings.storeAddress);
  const [hoursDraft, setHoursDraft] = useState(storeSettings.storeHours);
  const [emailDraft, setEmailDraft] = useState(storeSettings.storeEmail);
  const [phoneDraft, setPhoneDraft] = useState(storeSettings.storePhone);
  const [logoDraft, setLogoDraft] = useState(storeSettings.logoData);
  const [stampDraft, setStampDraft] = useState(storeSettings.stampData);

  const [logoInfoKB, setLogoInfoKB] = useState<number | null>(null);
  const [stampInfoKB, setStampInfoKB] = useState<number | null>(null);
  const [processingKind, setProcessingKind] = useState<'logo' | 'stamp' | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const stampInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setNameDraft(storeSettings.storeName);
    setAddressDraft(storeSettings.storeAddress);
    setHoursDraft(storeSettings.storeHours);
    setEmailDraft(storeSettings.storeEmail);
    setPhoneDraft(storeSettings.storePhone);
    setLogoDraft(storeSettings.logoData);
    setStampDraft(storeSettings.stampData);
  }, [
    storeSettings.storeName,
    storeSettings.storeAddress,
    storeSettings.storeHours,
    storeSettings.storeEmail,
    storeSettings.storePhone,
    storeSettings.logoData,
    storeSettings.stampData,
  ]);

  const isDirty =
    nameDraft.trim() !== storeSettings.storeName ||
    addressDraft.trim() !== storeSettings.storeAddress ||
    hoursDraft.trim() !== storeSettings.storeHours ||
    emailDraft.trim() !== storeSettings.storeEmail ||
    phoneDraft.trim() !== storeSettings.storePhone ||
    logoDraft !== storeSettings.logoData ||
    stampDraft !== storeSettings.stampData;

  const handleReset = () => {
    setNameDraft(storeSettings.storeName);
    setAddressDraft(storeSettings.storeAddress);
    setHoursDraft(storeSettings.storeHours);
    setEmailDraft(storeSettings.storeEmail);
    setPhoneDraft(storeSettings.storePhone);
    setLogoDraft(storeSettings.logoData);
    setStampDraft(storeSettings.stampData);
    setLogoInfoKB(null);
    setStampInfoKB(null);
    setMsg(null);
  };

  const handleAssetFile = async (file: File, kind: 'logo' | 'stamp') => {
    setMsg(null);
    setProcessingKind(kind);
    try {
      const res = await compressBrandAssetToDataUrl(file, kind);
      if (kind === 'logo') {
        setLogoDraft(res.dataUrl);
        setLogoInfoKB(res.approxKB);
      } else {
        setStampDraft(res.dataUrl);
        setStampInfoKB(res.approxKB);
      }
      setMsg({
        text: `${kind === 'logo' ? 'Logo' : 'Stempel'} siap disimpan (${res.approxKB} KB). Klik "Simpan Identitas Toko" untuk menerapkan.`,
        tone: 'ok',
      });
    } catch (err) {
      setMsg({ text: parseFirestoreErrorMessage(err), tone: 'err' });
    } finally {
      setProcessingKind(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const trimmedName = nameDraft.trim();
    if (trimmedName.length < 2) {
      setMsg({ text: 'Nama toko minimal 2 karakter.', tone: 'err' });
      return;
    }
    setSaving(true);
    try {
      await onSaveStoreSettings({
        storeName: trimmedName.slice(0, FIELD_LIMITS.storeName),
        storeAddress: addressDraft.trim().slice(0, FIELD_LIMITS.storeAddress),
        storeHours: hoursDraft.trim().slice(0, FIELD_LIMITS.storeHours),
        storeEmail: emailDraft.trim().slice(0, FIELD_LIMITS.storeEmail),
        storePhone: phoneDraft.trim().slice(0, FIELD_LIMITS.storePhone),
        logoData: logoDraft,
        stampData: stampDraft,
      });
      setLogoInfoKB(null);
      setStampInfoKB(null);
      setMsg({
        text: 'Identitas toko, alamat, logo, dan stempel berhasil disimpan dan langsung diterapkan ke seluruh halaman serta PDF kwitansi.',
        tone: 'ok',
      });
    } catch (err) {
      setMsg({ text: parseFirestoreErrorMessage(err), tone: 'err' });
    } finally {
      setSaving(false);
    }
  };

  const renderAssetUploader = (
    kind: 'logo' | 'stamp',
    title: string,
    hint: string,
    value: string,
    infoKB: number | null,
    inputRef: React.RefObject<HTMLInputElement | null>,
    onClear: () => void
  ) => {
    const busy = processingKind === kind;
    const Icon = kind === 'logo' ? ImageIcon : Stamp;

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#3F3F46]">{title}</p>
          {infoKB !== null && (
            <span className="text-[10px] font-mono tabular-nums text-[#15803D]">
              Siap · {infoKB} KB
            </span>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/webp,image/jpeg,image/*"
          className="sr-only"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) await handleAssetFile(file, kind);
          }}
        />

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={async (e) => {
            e.preventDefault();
            if (busy) return;
            const file = e.dataTransfer.files?.[0];
            if (file) await handleAssetFile(file, kind);
          }}
          className="rounded-xl border border-[#E2E2DC] bg-white overflow-hidden"
        >
          <div
            style={CHECKER_BG_STYLE}
            className="h-28 w-full flex items-center justify-center p-3 relative"
          >
            {value ? (
              <img
                src={value}
                alt={title}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <div className="text-center text-[#71717A] space-y-1">
                <Icon className="w-6 h-6 mx-auto text-[#A1A1AA]" strokeWidth={1.6} />
                <p className="text-[11px] font-medium">Belum diunggah</p>
              </div>
            )}
          </div>

          <div className="p-2.5 border-t border-[#EFEFEB] bg-[#FAFAFA] flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={busy || saving}
              onClick={() => inputRef.current?.click()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-2.5 text-[11px] font-medium text-[#14161A] bg-white border border-[#E2E2DC] rounded-lg hover:bg-[#F1F1EE] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3 h-3" />
              <span>{busy ? 'Memproses...' : value ? 'Ganti' : 'Unggah'}</span>
            </button>
            {value && (
              <button
                type="button"
                disabled={saving}
                onClick={onClear}
                className="inline-flex items-center justify-center w-8 h-8 text-[#B91C1C] bg-white border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2] disabled:opacity-50 cursor-pointer shrink-0"
                aria-label={`Hapus ${title}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        <p className="text-[10px] text-[#71717A] leading-snug">{hint}</p>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 bg-white border border-[#E6E6E1] rounded-xl p-6 space-y-5"
      >
        <div>
          <h2 className="text-lg font-bold tracking-[-0.015em] text-[#14161A]">
            Identitas, Alamat, Logo & Stempel Toko
          </h2>
          <p className="mt-1 text-xs text-[#52525B] leading-relaxed">
            Seluruh perubahan langsung diterapkan pada bilah navigasi, halaman pesanan, pelacakan,
            footer, dan dokumen bukti bayar PDF A4 resmi.
          </p>
        </div>

        {msg && (
          <div
            className={`p-3 rounded-lg text-xs border flex items-start gap-2 ${
              msg.tone === 'ok'
                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D] font-medium'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
            }`}
          >
            {msg.tone === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
            <span>{msg.text}</span>
          </div>
        )}

        {/* Name */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="store-name-input" className="text-xs font-semibold text-[#3F3F46]">
              Nama Toko
            </label>
            <span className="text-[11px] font-mono tabular-nums text-[#71717A]">
              {nameDraft.length}/{FIELD_LIMITS.storeName}
            </span>
          </div>
          <input
            id="store-name-input"
            type="text"
            required
            minLength={2}
            maxLength={FIELD_LIMITS.storeName}
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder="Contoh: Nusantara Kamera Studio"
            className="w-full h-10 px-3.5 text-sm font-medium text-[#14161A] bg-[#F6F6F3] border border-[#E2E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
          />
        </div>

        {/* Address */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="store-address-input" className="text-xs font-semibold text-[#3F3F46]">
              Alamat Toko / Studio
            </label>
            <span className="text-[11px] font-mono tabular-nums text-[#71717A]">
              {addressDraft.length}/{FIELD_LIMITS.storeAddress}
            </span>
          </div>
          <textarea
            id="store-address-input"
            rows={2}
            maxLength={FIELD_LIMITS.storeAddress}
            value={addressDraft}
            onChange={(e) => setAddressDraft(e.target.value)}
            placeholder="Jl. Kemang Selatan VIII No. 14, Jakarta Selatan"
            className="w-full p-3 text-sm text-[#14161A] bg-[#F6F6F3] border border-[#E2E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
          />
        </div>

        {/* Operational Hours + Phone + Email */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="store-hours-input"
              className="block text-xs font-semibold text-[#3F3F46] mb-1.5"
            >
              Jam Operasional
            </label>
            <input
              id="store-hours-input"
              type="text"
              maxLength={FIELD_LIMITS.storeHours}
              value={hoursDraft}
              onChange={(e) => setHoursDraft(e.target.value)}
              placeholder="08.00 – 21.00 WIB"
              className="w-full h-10 px-3 text-xs text-[#14161A] bg-[#F6F6F3] border border-[#E2E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label
              htmlFor="store-phone-input"
              className="block text-xs font-semibold text-[#3F3F46] mb-1.5"
            >
              Telepon / WhatsApp Toko
            </label>
            <input
              id="store-phone-input"
              type="text"
              maxLength={FIELD_LIMITS.storePhone}
              value={phoneDraft}
              onChange={(e) => setPhoneDraft(e.target.value)}
              placeholder="0812-3456-7890"
              className="w-full h-10 px-3 text-xs font-mono text-[#14161A] bg-[#F6F6F3] border border-[#E2E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="store-email-input"
            className="block text-xs font-semibold text-[#3F3F46] mb-1.5"
          >
            Email Resmi Toko
          </label>
          <input
            id="store-email-input"
            type="email"
            maxLength={FIELD_LIMITS.storeEmail}
            value={emailDraft}
            onChange={(e) => setEmailDraft(e.target.value)}
            placeholder="studio@lensakarya.id"
            className="w-full h-10 px-3 text-xs text-[#14161A] bg-[#F6F6F3] border border-[#E2E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
          />
        </div>

        {/* Logo & Stamp Uploads */}
        <div className="pt-2 border-t border-[#EFEFEB] grid grid-cols-1 sm:grid-cols-2 gap-4">
          {renderAssetUploader(
            'logo',
            'Logo Toko',
            'Disarankan PNG/WebP transparan rasio kotak atau mendatar (maks. 10 MB, dikompresi otomatis).',
            logoDraft,
            logoInfoKB,
            logoInputRef,
            () => {
              setLogoDraft('');
              setLogoInfoKB(null);
            }
          )}
          {renderAssetUploader(
            'stamp',
            'Stempel Resmi Toko',
            'Disarankan stempel PNG transparan agar rapi menempel pada area verifikasi kwitansi & PDF A4.',
            stampDraft,
            stampInfoKB,
            stampInputRef,
            () => {
              setStampDraft('');
              setStampInfoKB(null);
            }
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFEFEB]">
          <button
            type="button"
            disabled={saving}
            onClick={handleReset}
            className="px-4 py-2.5 text-xs font-medium text-[#3F3F46] bg-white border border-[#E2E2DC] rounded-lg hover:bg-[#F6F6F3] cursor-pointer disabled:opacity-50"
          >
            Reset
          </button>
          <button
            type="submit"
            disabled={saving || processingKind !== null || !isDirty}
            className="px-5 py-2.5 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            {saving ? 'Menyimpan...' : 'Simpan Identitas Toko'}
          </button>
        </div>
      </form>

      {/* Live Preview Panel */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-[#0E1014] text-white rounded-xl p-5 border border-white/10">
          <p className="text-[11px] text-[#A1A1AA] mb-3">Pratinjau Bilah Navigasi</p>
          <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {logoDraft && (
                <img
                  src={logoDraft}
                  alt="Logo toko"
                  className="h-7 w-auto max-w-[44px] object-contain shrink-0 rounded-sm bg-white/95 p-0.5"
                />
              )}
              <span className="text-lg font-bold tracking-[-0.03em] truncate">
                {nameDraft.trim() || storeSettings.storeName}
              </span>
            </div>
            <span className="px-3 py-1.5 text-[11px] font-medium bg-[#2563EB] rounded-md whitespace-nowrap shrink-0">
              Tas Sewa
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl p-5 border border-[#E6E6E1] space-y-4">
          <p className="text-[11px] text-[#71717A]">Pratinjau Kop & Stempel Kwitansi PDF</p>

          <div className="border-t-2 border-[#14161A] pt-3 flex items-start gap-3">
            {logoDraft && (
              <img
                src={logoDraft}
                alt="Pratinjau logo kwitansi"
                className="h-11 w-auto max-w-[72px] object-contain shrink-0"
              />
            )}
            <div className="min-w-0">
              <p className="text-lg font-bold tracking-[-0.03em] text-[#14161A] truncate">
                {nameDraft.trim() || storeSettings.storeName}
              </p>
              <p className="text-[11px] text-[#52525B]">
                Studio & Penyewaan Peralatan Kamera
              </p>
              <p className="text-[10px] text-[#71717A] mt-1 leading-relaxed">
                {addressDraft.trim() || 'Alamat toko belum diisi'}
                <br />
                {hoursDraft.trim() || '08.00 – 21.00 WIB'}
                {emailDraft.trim() ? ` · ${emailDraft.trim()}` : ''}
                {phoneDraft.trim() ? ` · ${phoneDraft.trim()}` : ''}
              </p>
            </div>
          </div>

          <div className="border-t border-[#EFEFEB] pt-3 flex items-center justify-between gap-4">
            <div className="text-[10px] text-[#71717A] leading-relaxed">
              <p className="font-semibold text-[#14161A]">Pengesahan & Stempel</p>
              <p className="mt-0.5">Tampil otomatis di pojok verifikasi kwitansi cetak & PDF.</p>
            </div>
            <div className="w-20 h-20 rounded-lg border border-dashed border-[#D4D4CE] bg-[#FAFAFA] flex items-center justify-center p-1.5 shrink-0">
              {stampDraft ? (
                <img
                  src={stampDraft}
                  alt="Pratinjau stempel"
                  className="max-h-full max-w-full object-contain -rotate-3 opacity-90"
                />
              ) : (
                <span className="text-[9px] text-[#A1A1AA] text-center leading-tight">
                  Belum ada stempel
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
