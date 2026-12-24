export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  thumbnailLink?: string;
  parents?: string[];
}

export class DriveAuthError extends Error {
  constructor(message = 'Sesi akses Google Drive berakhir. Silakan hubungkan kembali.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';

function sanitizeQueryString(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function handleDriveResponse(res: Response): Promise<Response> {
  if (res.status === 401) {
    throw new DriveAuthError();
  }
  if (!res.ok) {
    let message = `Permintaan Google Drive gagal (${res.status}).`;
    try {
      const json = await res.json();
      if (json?.error?.message) {
        message = String(json.error.message);
      }
    } catch {
      // keep fallback message
    }
    throw new Error(message);
  }
  return res;
}

export async function findOrCreateFolder(
  token: string,
  folderName: string,
  parentId?: string
): Promise<DriveFileItem> {
  const safeName = sanitizeQueryString(folderName.trim() || 'Arsip Sewa Kamera');
  const queryParts = [
    `mimeType = 'application/vnd.google-apps.folder'`,
    `name = '${safeName}'`,
    `trashed = false`,
  ];
  if (parentId) {
    queryParts.push(`'${sanitizeQueryString(parentId)}' in parents`);
  }

  const listUrl = `${DRIVE_API}/files?q=${encodeURIComponent(
    queryParts.join(' and ')
  )}&fields=files(id,name,mimeType,modifiedTime,webViewLink)&pageSize=5`;

  const searchRes = await handleDriveResponse(
    await fetch(listUrl, {
      headers: { Authorization: `Bearer ${token}` },
    })
  );
  const searchJson = (await searchRes.json()) as { files?: DriveFileItem[] };
  if (searchJson.files && searchJson.files.length > 0) {
    return searchJson.files[0];
  }

  const metadata: Record<string, unknown> = {
    name: folderName.trim() || 'Arsip Sewa Kamera',
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const createRes = await handleDriveResponse(
    await fetch(`${DRIVE_API}/files?fields=id,name,mimeType,modifiedTime,webViewLink`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(metadata),
    })
  );

  return (await createRes.json()) as DriveFileItem;
}

export async function listDriveFiles(
  token: string,
  options?: {
    queryText?: string;
    folderId?: string;
    pageSize?: number;
  }
): Promise<DriveFileItem[]> {
  const queryParts = ['trashed = false'];
  if (options?.folderId) {
    queryParts.push(`'${sanitizeQueryString(options.folderId)}' in parents`);
  }
  if (options?.queryText && options.queryText.trim()) {
    queryParts.push(`name contains '${sanitizeQueryString(options.queryText.trim())}'`);
  }

  const pageSize = Math.min(100, Math.max(10, options?.pageSize ?? 40));
  const url = `${DRIVE_API}/files?q=${encodeURIComponent(
    queryParts.join(' and ')
  )}&orderBy=modifiedTime%20desc&pageSize=${pageSize}&fields=files(id,name,mimeType,size,modifiedTime,webViewLink,thumbnailLink,parents)`;

  const res = await handleDriveResponse(
    await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    })
  );
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files || [];
}

export async function uploadBlobToDrive(
  token: string,
  blob: Blob,
  filename: string,
  mimeType: string,
  folderId?: string
): Promise<DriveFileItem> {
  const metadata: Record<string, unknown> = {
    name: filename,
    mimeType,
  };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', new Blob([blob], { type: mimeType }), filename);

  const res = await handleDriveResponse(
    await fetch(
      `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink,parents`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: form,
      }
    )
  );
  return (await res.json()) as DriveFileItem;
}

export async function downloadDriveFile(token: string, fileId: string): Promise<Blob> {
  const res = await handleDriveResponse(
    await fetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
    })
  );
  return res.blob();
}

export async function deleteDriveFile(token: string, fileId: string): Promise<void> {
  await handleDriveResponse(
    await fetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
  );
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header?.match(/data:([^;]+);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64 || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function formatDriveFileSize(sizeStr?: string): string {
  const bytes = Number(sizeStr);
  if (!bytes || Number.isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDriveMimeLabel(mimeType: string): string {
  if (mimeType === 'application/vnd.google-apps.folder') return 'Folder';
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.startsWith('image/')) return 'Gambar';
  if (mimeType.includes('spreadsheet') || mimeType.includes('sheet')) return 'Spreadsheet';
  if (mimeType.includes('document') || mimeType.includes('word')) return 'Dokumen';
  return 'File';
}
