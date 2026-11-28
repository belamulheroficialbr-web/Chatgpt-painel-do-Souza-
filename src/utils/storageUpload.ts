import { apiRequest, getMemoryToken } from './apiClient';

export type StorageBucket = 'salon-media' | 'user-uploads';

export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export interface SalonMediaItem {
  path: string;
  name: string;
  folder: string;
  publicUrl: string;
  mimeType: string;
  size: number;
  updatedAt: string;
}

export interface StorageUploadResult {
  ok: boolean;
  url?: string;
  path?: string;
  mediaType?: 'image' | 'video';
  error?: string;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function extractSalonMediaPath(url: string): string | null {
  try {
    const parsed = new URL(url);
    const marker = '/storage/v1/object/public/salon-media/';
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return null;
    return decodeURIComponent(parsed.pathname.slice(idx + marker.length));
  } catch {
    return null;
  }
}

export function validateClientMediaFile(
  file: File,
  options: { allowVideo?: boolean } = {}
): { ok: true; mediaType: 'image' | 'video'; contentType: string } | { ok: false; error: string } {
  const allowVideo = Boolean(options.allowVideo);
  if (!file || file.size === 0) {
    return { ok: false, error: 'O arquivo selecionado está vazio.' };
  }

  let mime = (file.type || '').toLowerCase().trim();
  if (!mime) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) mime = 'image/jpeg';
    else if (lower.endsWith('.png')) mime = 'image/png';
    else if (lower.endsWith('.webp')) mime = 'image/webp';
    else if (lower.endsWith('.gif')) mime = 'image/gif';
    else if (allowVideo && lower.endsWith('.mp4')) mime = 'video/mp4';
    else if (allowVideo && lower.endsWith('.webm')) mime = 'video/webm';
    else if (allowVideo && lower.endsWith('.mov')) mime = 'video/quicktime';
  }

  if (ALLOWED_IMAGE_TYPES.has(mime)) {
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      return {
        ok: false,
        error: `A imagem "${file.name}" (${formatFileSize(file.size)}) excede o limite de 10 MB.`,
      };
    }
    return {
      ok: true,
      mediaType: 'image',
      contentType: mime === 'image/jpg' ? 'image/jpeg' : mime,
    };
  }

  if (allowVideo && ALLOWED_VIDEO_TYPES.has(mime)) {
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      return {
        ok: false,
        error: `O vídeo "${file.name}" (${formatFileSize(file.size)}) excede o limite de 50 MB.`,
      };
    }
    return { ok: true, mediaType: 'video', contentType: mime };
  }

  return {
    ok: false,
    error: allowVideo
      ? 'Formato não suportado. Use imagens (JPG, PNG, WebP, GIF até 10 MB) ou vídeos (MP4, WebM, MOV até 50 MB).'
      : 'Formato não suportado. Selecione uma imagem JPG, PNG, WebP ou GIF (máx. 10 MB).',
  };
}

export function uploadToStorage(options: {
  bucket: StorageBucket;
  file: File;
  folder?: string;
  replacePath?: string;
  allowVideo?: boolean;
  onProgress?: (percent: number) => void;
}): Promise<StorageUploadResult> {
  const { bucket, file, folder, replacePath, allowVideo, onProgress } = options;
  const validation = validateClientMediaFile(file, {
    allowVideo: bucket === 'salon-media' && Boolean(allowVideo),
  });
  if (!validation.ok) {
    return Promise.resolve({ ok: false, error: validation.error });
  }

  const endpoint =
    bucket === 'salon-media'
      ? '/api/storage/salon-media/upload'
      : '/api/storage/user-uploads/upload';

  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', validation.contentType);
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    if (folder) {
      xhr.setRequestHeader('X-Storage-Folder', folder);
    }
    if (replacePath && bucket === 'salon-media') {
      xhr.setRequestHeader('X-Replace-Path', replacePath);
    }
    const token = getMemoryToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      let body: {
        error?: string;
        publicUrl?: string;
        signedUrl?: string;
        path?: string;
        mediaType?: 'image' | 'video';
      } = {};
      try {
        body = JSON.parse(xhr.responseText || '{}');
      } catch {
        // Ignore parse error on non-JSON response
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        const url = bucket === 'salon-media' ? body.publicUrl : body.signedUrl;
        if (!url) {
          resolve({
            ok: false,
            error: 'Upload concluído sem URL retornada pelo servidor.',
          });
          return;
        }
        resolve({
          ok: true,
          url,
          path: body.path,
          mediaType: body.mediaType || validation.mediaType,
        });
        return;
      }

      resolve({
        ok: false,
        error:
          body.error ||
          `Falha ao enviar arquivo (HTTP ${xhr.status || 500}).`,
      });
    };

    xhr.onerror = () => {
      resolve({
        ok: false,
        error: 'Erro de conexão durante o envio do arquivo.',
      });
    };

    xhr.onabort = () => {
      resolve({
        ok: false,
        error: 'Envio cancelado.',
      });
    };

    xhr.send(file);
  });
}

export async function listSalonMedia(): Promise<{
  ok: boolean;
  items: SalonMediaItem[];
  error?: string;
}> {
  const res = await apiRequest<{ items: SalonMediaItem[] }>(
    '/api/storage/salon-media'
  );
  if (!res.ok || !res.data) {
    return {
      ok: false,
      items: [],
      error: res.error || 'Não foi possível listar a mídia da vitrine.',
    };
  }
  return { ok: true, items: res.data.items };
}

export async function deleteSalonMedia(target: {
  path?: string;
  url?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const res = await apiRequest<{ ok: boolean }>('/api/storage/salon-media', {
    method: 'DELETE',
    body: JSON.stringify(target),
  });
  return res.ok
    ? { ok: true }
    : { ok: false, error: res.error || 'Falha ao excluir arquivo da vitrine.' };
}

export async function deleteUserUpload(target: {
  path?: string;
  url?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const res = await apiRequest<{ ok: boolean }>('/api/storage/user-uploads', {
    method: 'DELETE',
    body: JSON.stringify(target),
  });
  return res.ok
    ? { ok: true }
    : { ok: false, error: res.error || 'Falha ao excluir arquivo privado.' };
}
