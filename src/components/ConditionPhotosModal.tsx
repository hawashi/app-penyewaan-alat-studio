import type { User } from 'firebase/auth';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  HardDrive,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  dataUrlToBlob,
  DriveAuthError,
  findOrCreateFolder,
  uploadBlobToDrive,
} from '../services/driveService';
import {
  addConditionPhoto,
  deleteConditionPhoto,
  fetchBookingItems,
  fetchConditionPhotos,
} from '../services/rentalService';
import type {
  Booking,
  BookingItem,
  ConditionLabel,
  ConditionPhase,
  ConditionPhoto,
} from '../types';
import { CONDITION_LABELS, FIELD_LIMITS } from '../types';
import { formatDateID, parseFirestoreErrorMessage } from '../utils/format';
import { compressImageToDataUrl } from '../utils/image';

interface ConditionPhotosModalProps {
  storeName?: string;
  booking: Booking | null;
  user: User | null;
  isAdmin: boolean;
  onClose: () => void;
  onChanged?: (bookingId: string, beforeCount: number, afterCount: number) => void;
  driveToken?: string | null;
  connectingDrive?: boolean;
  onConnectDrive?: () => Promise<string | null>;
  onDriveAuthExpired?: () => void;
}

function formatPhotoTime(ts?: { toDate?: () => Date }): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Baru saja';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts.toDate());
}

function conditionTextColor(label: ConditionLabel): string {
  switch (label) {
    case 'Baik':
      return 'text-[#15803D]';
    case 'Lecet Ringan':
      return 'text-[#B45309]';
    case 'Perlu Cek':
      return 'text-[#1D4ED8]';
    case 'Rusak':
      return 'text-[#B91C1C]';
  }
}

export function ConditionPhotosModal({
  storeName,
  booking,
  user,
  isAdmin,
  onClose,
  onChanged,
  driveToken,
  connectingDrive = false,
  onConnectDrive,
  onDriveAuthExpired,
}: ConditionPhotosModalProps) {
  const [photos, setPhotos] = useState<ConditionPhoto[]>([]);
  const [items, setItems] = useState<BookingItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [driveBackupLink, setDriveBackupLink] = useState('');
  const [backingUp, setBackingUp] = useState(false);
  const [backupProgress, setBackupProgress] = useState<{ done: number; total: number } | null>(
    null
  );

  // Upload form
  const [showUpload, setShowUpload] = useState(false);
  const [phase, setPhase] = useState<ConditionPhase>('before');
  const [selectedUnitId, setSelectedUnitId] = useState('all-units');
  const [conditionLabel, setConditionLabel] = useState<ConditionLabel>('Baik');
  const [note, setNote] = useState('');
  const [previewDataUrl, setPreviewDataUrl] = useState('');
  const [compressedKB, setCompressedKB] = useState(0);
  const [processingFile, setProcessingFile] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Lightbox
  const [zoomPhoto, setZoomPhoto] = useState<ConditionPhoto | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [filterUnitId, setFilterUnitId] = useState<string>('all');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const onChangedRef = useRef(onChanged);
  useEffect(() => {
    onChangedRef.current = onChanged;
  }, [onChanged]);

  const bookingId = booking?.id ?? null;

  const loadData = useCallback(async (targetBookingId: string, notifyParent: boolean) => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [photoList, itemList] = await Promise.all([
        fetchConditionPhotos(targetBookingId),
        fetchBookingItems(targetBookingId),
      ]);
      setPhotos(photoList);
      setItems(itemList);
      setSelectedUnitId((prev) => {
        if (prev !== 'all-units' && itemList.some((i) => i.equipmentId === prev)) {
          return prev;
        }
        return itemList[0]?.equipmentId || 'all-units';
      });
      if (notifyParent && onChangedRef.current) {
        onChangedRef.current(
          targetBookingId,
          photoList.filter((p) => p.phase === 'before').length,
          photoList.filter((p) => p.phase === 'after').length
        );
      }
    } catch (err) {
      setErrorMsg(parseFirestoreErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!bookingId || !booking) return;
    setFilterUnitId('all');
    setShowUpload(false);
    setPreviewDataUrl('');
    setCompressedKB(0);
    setNote('');
    setConditionLabel('Baik');
    setSuccessMsg('');
    setErrorMsg('');
    setDriveBackupLink('');
    setBackupProgress(null);
    setZoomPhoto(null);
    setPhase(
      booking.bookingStatus === 'picked_up' || booking.bookingStatus === 'returned'
        ? 'after'
        : 'before'
    );
    loadData(bookingId, false);
    // Reset only when switching to a different booking ID
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId, loadData]);

  const filteredPhotos = useMemo(
    () =>
      filterUnitId === 'all'
        ? photos
        : photos.filter((p) => p.equipmentId === filterUnitId),
    [photos, filterUnitId]
  );

  const beforePhotos = useMemo(
    () => filteredPhotos.filter((p) => p.phase === 'before'),
    [filteredPhotos]
  );
  const afterPhotos = useMemo(
    () => filteredPhotos.filter((p) => p.phase === 'after'),
    [filteredPhotos]
  );

  if (!booking) return null;

  const canUpload = Boolean(user && user.emailVerified);

  const processSelectedFile = async (file: File) => {
    setErrorMsg('');
    setSuccessMsg('');
    setProcessingFile(true);
    try {
      const res = await compressImageToDataUrl(file);
      setPreviewDataUrl(res.dataUrl);
      setCompressedKB(res.approxKB);
    } catch (err) {
      setPreviewDataUrl('');
      setCompressedKB(0);
      setErrorMsg(parseFirestoreErrorMessage(err));
    } finally {
      setProcessingFile(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (processingFile) return;
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setErrorMsg('Silakan masuk dengan akun Google terlebih dahulu.');
      return;
    }
    if (!user.emailVerified) {
      setErrorMsg('Akun Google Anda belum terverifikasi email sehingga tidak dapat mengunggah foto.');
      return;
    }
    if (!previewDataUrl) {
      setErrorMsg('Pilih atau ambil foto kondisi terlebih dahulu.');
      return;
    }

    const matchedItem = items.find((i) => i.equipmentId === selectedUnitId);
    const equipmentName = matchedItem
      ? `${matchedItem.brand} ${matchedItem.name}`.slice(0, 100)
      : 'Semua Unit Pesanan';
    const rawEquipmentId = matchedItem ? matchedItem.equipmentId : 'all-units';
    const equipmentId = FIELD_LIMITS.idPattern.test(rawEquipmentId)
      ? rawEquipmentId
      : 'all-units';

    setUploading(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await addConditionPhoto({
        bookingId: booking.id,
        equipmentId,
        equipmentName,
        phase,
        conditionLabel,
        note,
        imageData: previewDataUrl,
        uploadedBy: user.uid,
        uploaderRole: isAdmin ? 'admin' : 'customer',
      });
      setPreviewDataUrl('');
      setCompressedKB(0);
      setNote('');
      setConditionLabel('Baik');
      setShowUpload(false);
      setSuccessMsg(
        `Foto kondisi (${phase === 'before' ? 'Sebelum Disewa' : 'Sesudah Disewa'}) berhasil disimpan.`
      );
      await loadData(booking.id, true);
    } catch (err) {
      setErrorMsg(parseFirestoreErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (photo: ConditionPhoto) => {
    setDeletingId(photo.id);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await deleteConditionPhoto(booking.id, photo.id);
      setZoomPhoto((prev) => (prev?.id === photo.id ? null : prev));
      setSuccessMsg('Foto kondisi berhasil dihapus.');
      await loadData(booking.id, true);
    } catch (err) {
      setErrorMsg(parseFirestoreErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  const handleBackupToDrive = async () => {
    if (photos.length === 0) return;
    setErrorMsg('');
    setSuccessMsg('');
    setDriveBackupLink('');

    let token = driveToken ?? null;
    if (!token) {
      if (!onConnectDrive) {
        setErrorMsg('Koneksi Google Drive belum tersedia pada halaman ini.');
        return;
      }
      token = await onConnectDrive();
      if (!token) {
        setErrorMsg('Koneksi Google Drive dibatalkan atau gagal. Silakan coba lagi.');
        return;
      }
    }

    setBackingUp(true);
    setBackupProgress({ done: 0, total: photos.length });
    try {
      const rootFolder = await findOrCreateFolder(
        token,
        `${storeName || 'LensaKarya'} - Arsip Sewa`
      );
      const bookingFolder = await findOrCreateFolder(
        token,
        `Foto Kondisi ${booking.bookingCode}`,
        rootFolder.id
      );

      for (let i = 0; i < photos.length; i++) {
        const photo = photos[i];
        const blob = dataUrlToBlob(photo.imageData);
        const phaseSlug = photo.phase === 'before' ? 'sebelum' : 'sesudah';
        const safeUnit = photo.equipmentName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 32);
        const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
        const filename = `${booking.bookingCode}_${phaseSlug}_${safeUnit || 'unit'}_${i + 1}.${ext}`;
        await uploadBlobToDrive(token, blob, filename, blob.type || 'image/jpeg', bookingFolder.id);
        setBackupProgress({ done: i + 1, total: photos.length });
      }

      setDriveBackupLink(bookingFolder.webViewLink || rootFolder.webViewLink || '');
      setSuccessMsg(
        `${photos.length} foto kondisi berhasil dicadangkan ke Google Drive (${bookingFolder.name}).`
      );
    } catch (err) {
      if (err instanceof DriveAuthError) {
        onDriveAuthExpired?.();
        setErrorMsg(err.message);
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal mencadangkan foto ke Google Drive. Silakan coba lagi.'
        );
      }
    } finally {
      setBackingUp(false);
      setBackupProgress(null);
    }
  };

  const openUploadForPhase = (targetPhase: ConditionPhase) => {
    setPhase(targetPhase);
    setShowUpload(true);
    setErrorMsg('');
    setSuccessMsg('');
    setDriveBackupLink('');
  };

  const renderPhotoColumn = (
    title: string,
    subtitle: string,
    targetPhase: ConditionPhase,
    list: ConditionPhoto[]
  ) => (
    <div className="flex flex-col">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6E6E1]">
        <div>
          <h3 className="text-sm font-bold text-[#14161A]">
            {title}{' '}
            <span className="font-mono text-xs font-medium text-[#71717A] tabular-nums">
              ({list.length})
            </span>
          </h3>
          <p className="text-[11px] text-[#71717A]">{subtitle}</p>
        </div>
        {canUpload && (
          <button
            type="button"
            onClick={() => openUploadForPhase(targetPhase)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#14161A] bg-[#F6F6F3] border border-[#E2E2DC] rounded-lg hover:bg-[#EAEAE5] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            <span>Tambah</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="mt-4 h-44 rounded-xl bg-[#F1F1EE] animate-pulse" />
      ) : list.length === 0 ? (
        <div className="mt-4 py-10 px-4 rounded-xl border border-dashed border-[#D4D4CE] bg-[#FAFAFA] text-center">
          <Camera className="w-6 h-6 mx-auto text-[#A1A1AA]" strokeWidth={1.6} />
          <p className="mt-2 text-xs font-medium text-[#52525B]">
            Belum ada foto {targetPhase === 'before' ? 'sebelum disewa' : 'sesudah disewa'}
          </p>
          {canUpload && (
            <button
              type="button"
              onClick={() => openUploadForPhase(targetPhase)}
              className="mt-3 px-3 py-1.5 text-[11px] font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              Unggah foto sekarang
            </button>
          )}
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {list.map((photo) => {
            const canDelete = isAdmin || (user && photo.uploadedBy === user.uid);
            return (
              <article
                key={photo.id}
                className="bg-white border border-[#E2E2DC] rounded-xl overflow-hidden flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setZoomPhoto(photo)}
                  className="aspect-[4/3] w-full bg-[#F1F1EE] overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                >
                  <img
                    src={photo.imageData}
                    alt={`${photo.equipmentName} — ${targetPhase === 'before' ? 'Sebelum' : 'Sesudah'} disewa`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-200"
                  />
                </button>
                <div className="p-3 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={`font-semibold ${conditionTextColor(photo.conditionLabel)}`}>
                      {photo.conditionLabel}
                    </span>
                    <span className="text-[#71717A]">
                      {photo.uploaderRole === 'admin' ? 'Studio' : 'Penyewa'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-[#14161A] truncate">
                    {photo.equipmentName}
                  </p>
                  {photo.note && (
                    <p className="mt-1 text-[11px] text-[#52525B] leading-relaxed line-clamp-2">
                      {photo.note}
                    </p>
                  )}
                  <div className="mt-auto pt-2 flex items-center justify-between gap-2 text-[10px] text-[#71717A]">
                    <span className="font-mono">{formatPhotoTime(photo.createdAt)}</span>
                    {canDelete && (
                      <button
                        type="button"
                        disabled={deletingId === photo.id}
                        onClick={() => handleDelete(photo)}
                        className="text-[#71717A] hover:text-[#B91C1C] cursor-pointer disabled:opacity-40"
                        aria-label="Hapus foto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-start justify-center p-4 md:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Dokumentasi Foto Kondisi Barang"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-white rounded-2xl border border-[#E2E2DC] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-[#111318] text-white flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base md:text-lg font-bold tracking-[-0.02em]">
              Foto Kondisi Barang · Sebelum & Sesudah Disewa
            </h2>
            <p className="text-xs text-[#A1A1AA] font-mono tabular-nums mt-0.5">
              {booking.bookingCode} · {booking.customerName} · {formatDateID(booking.startDate, true)} –{' '}
              {formatDateID(booking.endDate, true)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg border border-white/15 flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Tutup dokumentasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-6 py-3 bg-[#F6F6F3] border-b border-[#E6E6E1] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setFilterUnitId('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                filterUnitId === 'all'
                  ? 'bg-[#14161A] text-white'
                  : 'text-[#52525B] hover:bg-[#E8E8E3]'
              }`}
            >
              Semua Unit ({photos.length})
            </button>
            {items.map((item) => (
              <button
                key={item.equipmentId}
                type="button"
                onClick={() => setFilterUnitId(item.equipmentId)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                  filterUnitId === item.equipmentId
                    ? 'bg-[#14161A] text-white'
                    : 'text-[#52525B] hover:bg-[#E8E8E3]'
                }`}
              >
                {item.name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {photos.length > 0 && onConnectDrive && (
              <button
                type="button"
                disabled={backingUp || connectingDrive}
                onClick={handleBackupToDrive}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#15803D] rounded-lg hover:bg-[#166534] disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                {backingUp || connectingDrive ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <HardDrive className="w-3.5 h-3.5" />
                )}
                <span>
                  {backingUp && backupProgress
                    ? `Menyimpan ${backupProgress.done}/${backupProgress.total}...`
                    : 'Backup ke Drive'}
                </span>
              </button>
            )}
            {canUpload && (
              <button
                type="button"
                onClick={() => {
                  setSuccessMsg('');
                  setErrorMsg('');
                  setDriveBackupLink('');
                  setShowUpload((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{showUpload ? 'Tutup Form Unggah' : 'Unggah Foto Kondisi'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {!canUpload && (
            <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
              {!user
                ? 'Masuk dengan akun Google Anda untuk mengunggah foto kondisi barang.'
                : 'Email akun Google Anda belum terverifikasi sehingga fitur unggah foto dinonaktifkan sementara.'}
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D] flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </span>
              {driveBackupLink && (
                <a
                  href={driveBackupLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline hover:opacity-80 whitespace-nowrap"
                >
                  <span>Buka Folder di Drive</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
              {errorMsg}
            </div>
          )}

          {/* Inline Upload Form */}
          {showUpload && canUpload && (
            <form
              onSubmit={handleUploadSubmit}
              className="bg-[#F6F6F3] border border-[#E2E2DC] rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-5"
            >
              <div
                className="md:col-span-5 space-y-2.5"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                {previewDataUrl ? (
                  <div className="space-y-2">
                    <div className="relative rounded-xl overflow-hidden border border-[#E2E2DC] bg-white aspect-[4/3]">
                      <img
                        src={previewDataUrl}
                        alt="Pratinjau foto kondisi"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewDataUrl('');
                          setCompressedKB(0);
                        }}
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                        aria-label="Hapus foto pilihan"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                      <p className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/70 text-white font-mono text-[10px]">
                        JPEG · {compressedKB} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={processingFile || uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full h-8 text-[11px] font-medium text-[#14161A] bg-white border border-[#E2E2DC] rounded-lg hover:bg-[#EAEAE5] cursor-pointer disabled:opacity-50"
                    >
                      {processingFile ? 'Memproses gambar...' : 'Ganti Foto'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={processingFile}
                    onClick={() => fileInputRef.current?.click()}
                    className={`w-full aspect-[4/3] rounded-xl border border-dashed flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors ${
                      isDragging
                        ? 'border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-[#A1A1AA] bg-white hover:bg-[#FAFAFA] text-[#52525B]'
                    }`}
                  >
                    <Camera className="w-7 h-7 text-[#71717A]" strokeWidth={1.6} />
                    <span className="text-xs font-medium px-3 text-center">
                      {processingFile
                        ? 'Memproses & mengompresi gambar...'
                        : 'Klik atau seret foto kondisi ke sini'}
                    </span>
                    <span className="text-[11px] text-[#71717A]">
                      JPG, PNG, WebP · Maks. 25 MB (otomatis dikompresi)
                    </span>
                  </button>
                )}
              </div>

              <div className="md:col-span-7 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#3F3F46] mb-1">
                      Tahap Pemeriksaan
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPhase('before')}
                        className={`h-9 rounded-lg border font-medium cursor-pointer ${
                          phase === 'before'
                            ? 'bg-[#14161A] text-white border-[#14161A]'
                            : 'bg-white text-[#52525B] border-[#E2E2DC]'
                        }`}
                      >
                        Sebelum
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhase('after')}
                        className={`h-9 rounded-lg border font-medium cursor-pointer ${
                          phase === 'after'
                            ? 'bg-[#14161A] text-white border-[#14161A]'
                            : 'bg-white text-[#52525B] border-[#E2E2DC]'
                        }`}
                      >
                        Sesudah
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#3F3F46] mb-1">
                      Penilaian Kondisi
                    </label>
                    <select
                      value={conditionLabel}
                      onChange={(e) => setConditionLabel(e.target.value as ConditionLabel)}
                      className="w-full h-9 px-2.5 bg-white border border-[#E2E2DC] rounded-lg"
                    >
                      {CONDITION_LABELS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[#3F3F46] mb-1">Unit Peralatan</label>
                  <select
                    value={selectedUnitId}
                    onChange={(e) => setSelectedUnitId(e.target.value)}
                    className="w-full h-9 px-2.5 bg-white border border-[#E2E2DC] rounded-lg"
                  >
                    {items.map((item) => (
                      <option key={item.equipmentId} value={item.equipmentId}>
                        {item.brand} {item.name} (×{item.quantity})
                      </option>
                    ))}
                    <option value="all-units">Semua Unit Pesanan</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#3F3F46] mb-1">
                    Catatan Pemeriksaan
                  </label>
                  <textarea
                    rows={2}
                    maxLength={FIELD_LIMITS.conditionNote}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Contoh: Bodi mulus, kaca depan bersih bebas jamur, tutup lensa & 2 baterai lengkap."
                    className="w-full p-2.5 bg-white border border-[#E2E2DC] rounded-lg"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => setShowUpload(false)}
                    className="px-4 py-2 text-xs font-medium text-[#52525B] bg-white border border-[#E2E2DC] rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={uploading || processingFile || !previewDataUrl}
                    className="px-5 py-2 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
                  >
                    {uploading ? 'Menyimpan...' : 'Simpan Foto Kondisi'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Side-by-Side Before & After Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {renderPhotoColumn(
              'Sebelum Disewa',
              'Dokumentasi saat unit siap diambil / dikirim',
              'before',
              beforePhotos
            )}
            {renderPhotoColumn(
              'Sesudah Disewa',
              'Dokumentasi saat unit kembali & dicek fisik',
              'after',
              afterPhotos
            )}
          </div>
        </div>
      </div>

      {/* Lightbox Zoom */}
      {zoomPhoto && (
        <div
          className="fixed inset-0 z-[70] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setZoomPhoto(null)}
        >
          <div
            className="max-w-3xl w-full bg-[#111318] rounded-2xl overflow-hidden border border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-black flex items-center justify-center max-h-[70vh]">
              <img
                src={zoomPhoto.imageData}
                alt={zoomPhoto.equipmentName}
                className="max-h-[70vh] w-auto object-contain"
              />
              <button
                type="button"
                onClick={() => setZoomPhoto(null)}
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                aria-label="Tutup pratinjau"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#93C5FD]">
                  {zoomPhoto.phase === 'before' ? 'Sebelum Disewa' : 'Sesudah Disewa'} ·{' '}
                  {zoomPhoto.conditionLabel} ·{' '}
                  {zoomPhoto.uploaderRole === 'admin' ? 'Studio' : 'Penyewa'}
                </p>
                <p className="text-sm font-semibold mt-1">{zoomPhoto.equipmentName}</p>
                {zoomPhoto.note && (
                  <p className="text-xs text-[#D4D4D8] mt-1">{zoomPhoto.note}</p>
                )}
              </div>
              <span className="font-mono text-[11px] text-[#A1A1AA] shrink-0">
                {formatPhotoTime(zoomPhoto.createdAt)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
