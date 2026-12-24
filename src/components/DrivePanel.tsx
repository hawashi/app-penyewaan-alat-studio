import {
  AlertTriangle,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteDriveFile,
  downloadDriveFile,
  DriveAuthError,
  findOrCreateFolder,
  formatDriveFileSize,
  formatDriveMimeLabel,
  listDriveFiles,
  uploadBlobToDrive,
  type DriveFileItem,
} from '../services/driveService';
import { GoogleSignInButton } from './GoogleSignInButton';

interface DrivePanelProps {
  storeName: string;
  driveToken: string | null;
  connectingDrive: boolean;
  onConnectDrive: () => Promise<string | null>;
  onDisconnectDrive: () => void;
}

function formatDateTimeID(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt);
}

export function DrivePanel({
  storeName,
  driveToken,
  connectingDrive,
  onConnectDrive,
  onDisconnectDrive,
}: DrivePanelProps) {
  const [scopeMode, setScopeMode] = useState<'store' | 'all'>('store');
  const [searchQuery, setSearchQuery] = useState('');
  const [folder, setFolder] = useState<DriveFileItem | null>(null);
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [needsReauth, setNeedsReauth] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Mandatory explicit confirmation dialog state before any destructive Drive delete
  const [confirmDeleteFile, setConfirmDeleteFile] = useState<DriveFileItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderName = `${storeName} - Arsip Sewa`;

  const loadFiles = useCallback(
    async (activeToken: string, mode: 'store' | 'all', query: string) => {
      setLoading(true);
      setErrorMsg('');
      setNeedsReauth(false);
      try {
        let targetFolderId: string | undefined;
        if (mode === 'store') {
          const storeFolder = await findOrCreateFolder(activeToken, folderName);
          setFolder(storeFolder);
          targetFolderId = storeFolder.id;
        }
        const result = await listDriveFiles(activeToken, {
          folderId: targetFolderId,
          queryText: query,
          pageSize: 40,
        });
        setFiles(result);
      } catch (err) {
        if (err instanceof DriveAuthError) {
          setNeedsReauth(true);
          onDisconnectDrive();
          setErrorMsg(err.message);
        } else {
          setErrorMsg(
            err instanceof Error ? err.message : 'Gagal memuat file dari Google Drive.'
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [folderName, onDisconnectDrive]
  );

  useEffect(() => {
    if (!driveToken) {
      setFiles([]);
      setFolder(null);
      return;
    }
    loadFiles(driveToken, scopeMode, searchQuery);
    // Intentionally omit searchQuery so search triggers on submit / clear button
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driveToken, scopeMode]);

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    e.target.value = '';
    if (!selected || !driveToken) return;

    setUploading(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const targetFolder = folder || (await findOrCreateFolder(driveToken, folderName));
      setFolder(targetFolder);
      const uploaded = await uploadBlobToDrive(
        driveToken,
        selected,
        selected.name,
        selected.type || 'application/octet-stream',
        targetFolder.id
      );
      setStatusMsg(`File "${uploaded.name}" berhasil diunggah ke folder ${folderName}.`);
      await loadFiles(driveToken, scopeMode, searchQuery);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setNeedsReauth(true);
        onDisconnectDrive();
      }
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunggah file ke Google Drive.');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (file: DriveFileItem) => {
    if (!driveToken) return;
    setDownloadingId(file.id);
    setErrorMsg('');
    try {
      const blob = await downloadDriveFile(driveToken, file.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = file.name;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setNeedsReauth(true);
        onDisconnectDrive();
      }
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunduh file dari Drive.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteFile || !driveToken) return;
    setDeleting(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      await deleteDriveFile(driveToken, confirmDeleteFile.id);
      const deletedName = confirmDeleteFile.name;
      setConfirmDeleteFile(null);
      setStatusMsg(`File "${deletedName}" telah dihapus dari Google Drive.`);
      await loadFiles(driveToken, scopeMode, searchQuery);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setNeedsReauth(true);
        onDisconnectDrive();
        setConfirmDeleteFile(null);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus file di Google Drive.');
    } finally {
      setDeleting(false);
    }
  };

  // Signed-out / Disconnected real gate (zero mock data)
  if (!driveToken) {
    return (
      <div className="bg-white border border-[#E6E6E1] rounded-xl p-8 md:p-12 text-center max-w-2xl mx-auto">
        <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] text-[#2563EB] mx-auto flex items-center justify-center">
          <HardDrive className="w-6 h-6" strokeWidth={1.75} />
        </div>
        <h2 className="mt-4 text-xl font-bold tracking-[-0.02em] text-[#14161A]">
          Hubungkan Google Drive
        </h2>
        <p className="mt-2 text-sm text-[#52525B] leading-relaxed max-w-md mx-auto">
          Sambungkan akun Google Drive Anda untuk mencadangkan kwitansi PDF resmi, menyimpan arsip
          foto kondisi kamera sebelum &amp; sesudah sewa, serta mencari dan mengelola file studio
          langsung dari sini.
        </p>

        {errorMsg && (
          <div className="mt-5 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
            {errorMsg}
          </div>
        )}

        <div className="mt-6 flex justify-center">
          <GoogleSignInButton
            label={needsReauth ? 'Hubungkan Ulang Google Drive' : 'Sign in with Google'}
            loading={connectingDrive}
            onClick={async () => {
              setErrorMsg('');
              await onConnectDrive();
            }}
          />
        </div>

        <p className="mt-4 text-[11px] text-[#71717A]">
          Akses Google Drive disimpan sementara di memori sesi browser dan tidak dibagikan ke
          penyimpanan lokal.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-[#E6E6E1] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setScopeMode('store')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
              scopeMode === 'store'
                ? 'bg-[#14161A] text-white'
                : 'bg-[#F6F6F3] text-[#52525B] hover:bg-[#EAEAE5]'
            }`}
          >
            Folder Arsip Toko
          </button>
          <button
            type="button"
            onClick={() => setScopeMode('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
              scopeMode === 'all'
                ? 'bg-[#14161A] text-white'
                : 'bg-[#F6F6F3] text-[#52525B] hover:bg-[#EAEAE5]'
            }`}
          >
            Semua File Drive
          </button>
          {folder?.webViewLink && scopeMode === 'store' && (
            <a
              href={folder.webViewLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Buka Folder</span>
            </a>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadFiles(driveToken, scopeMode, searchQuery);
            }}
            className="relative flex-1 sm:flex-none sm:w-64"
          >
            <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama file..."
              className="w-full h-9 pl-8 pr-3 text-xs bg-[#F6F6F3] border border-[#E2E2DC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
            />
          </form>

          <button
            type="button"
            disabled={loading}
            onClick={() => loadFiles(driveToken, scopeMode, searchQuery)}
            className="inline-flex items-center justify-center w-9 h-9 bg-white border border-[#E2E2DC] rounded-lg text-[#3F3F46] hover:bg-[#F6F6F3] disabled:opacity-50 cursor-pointer"
            aria-label="Muat ulang daftar file"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <input
            ref={fileInputRef}
            type="file"
            onChange={handleUploadFile}
            className="sr-only"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 text-xs font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>{uploading ? 'Mengunggah...' : 'Unggah File'}</span>
          </button>

          <button
            type="button"
            onClick={onDisconnectDrive}
            className="h-9 px-3 text-xs font-medium text-[#52525B] bg-white border border-[#E2E2DC] rounded-lg hover:bg-[#F6F6F3] cursor-pointer whitespace-nowrap"
          >
            Putuskan
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#15803D] font-medium">
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
          {errorMsg}
        </div>
      )}

      {/* Live File List */}
      <div className="bg-white border border-[#E6E6E1] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-11 rounded-lg bg-[#F1F1EE] animate-pulse" />
            ))}
          </div>
        ) : files.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <FolderOpen className="w-8 h-8 mx-auto text-[#A1A1AA]" strokeWidth={1.6} />
            <p className="mt-3 text-sm font-semibold text-[#14161A]">
              {scopeMode === 'store'
                ? `Folder "${folderName}" masih kosong`
                : 'Tidak ada file Google Drive yang cocok'}
            </p>
            <p className="mt-1 text-xs text-[#52525B]">
              Unggah file di sini, atau simpan kwitansi PDF &amp; foto kondisi barang langsung dari
              menu Pesanan.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-[#F7F7F5] border-b border-[#E6E6E1] text-left text-xs text-[#52525B]">
                  <th className="py-3 px-4 font-semibold">Nama File</th>
                  <th className="py-3 px-4 font-semibold w-28">Tipe</th>
                  <th className="py-3 px-4 font-semibold text-right w-24">Ukuran</th>
                  <th className="py-3 px-4 font-semibold w-40">Diubah</th>
                  <th className="py-3 px-4 font-semibold text-right w-40">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEB]">
                {files.map((file) => {
                  const isFolder = file.mimeType === 'application/vnd.google-apps.folder';
                  const isImage = file.mimeType.startsWith('image/');
                  const Icon = isFolder ? FolderOpen : isImage ? ImageIcon : FileText;
                  return (
                    <tr key={file.id} className="hover:bg-[#FAFAFA]">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              isFolder
                                ? 'text-[#2563EB]'
                                : isImage
                                  ? 'text-[#15803D]'
                                  : 'text-[#52525B]'
                            }`}
                          />
                          <span className="text-xs font-medium text-[#14161A] truncate max-w-[320px]">
                            {file.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#52525B]">
                        {formatDriveMimeLabel(file.mimeType)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#52525B]">
                        {isFolder ? '—' : formatDriveFileSize(file.size)}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-[#71717A] whitespace-nowrap">
                        {formatDateTimeID(file.modifiedTime)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                        {file.webViewLink && (
                          <a
                            href={file.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#3F3F46] hover:bg-[#EAEAE5]"
                            aria-label={`Buka ${file.name} di Drive`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {!isFolder && !file.mimeType.startsWith('application/vnd.google-apps.') && (
                          <button
                            type="button"
                            disabled={downloadingId === file.id}
                            onClick={() => handleDownload(file)}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#3F3F46] hover:bg-[#EAEAE5] disabled:opacity-40 cursor-pointer"
                            aria-label={`Unduh ${file.name}`}
                          >
                            {downloadingId === file.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteFile(file)}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#71717A] hover:text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                          aria-label={`Hapus ${file.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Explicit Confirmation Modal for Destructive Drive Delete */}
      {confirmDeleteFile && (
        <div
          className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi hapus file Google Drive"
          onClick={() => !deleting && setConfirmDeleteFile(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-[#E6E6E1] shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#14161A]">Hapus File dari Drive?</h3>
                  <p className="text-xs text-[#52525B]">Tindakan ini tidak dapat dibatalkan.</p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteFile(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#71717A] hover:bg-[#F6F6F3] cursor-pointer"
                aria-label="Batal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#3F3F46] leading-relaxed bg-[#F6F6F3] border border-[#E6E6E1] rounded-lg p-3 break-all">
              Anda yakin ingin menghapus permanen{' '}
              <span className="font-semibold text-[#14161A]">{confirmDeleteFile.name}</span> dari
              Google Drive Anda?
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteFile(null)}
                className="px-4 py-2 text-xs font-medium text-[#3F3F46] bg-white border border-[#E2E2DC] rounded-lg hover:bg-[#F6F6F3] cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#B91C1C] rounded-lg hover:bg-[#991B1B] cursor-pointer disabled:opacity-60"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{deleting ? 'Menghapus...' : 'Hapus Permanen'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
