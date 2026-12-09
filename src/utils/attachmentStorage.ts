import { NotaAttachment } from '../types/bpopp';

const DB_NAME = 'bpopp_smamio_attachments_v1';
const STORE_NOTAS = 'notas';
const STORE_MEMBER_TTD = 'member_ttd';

function openAttachmentDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NOTAS)) {
        db.createObjectStore(STORE_NOTAS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_MEMBER_TTD)) {
        db.createObjectStore(STORE_MEMBER_TTD, { keyPath: 'memberId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadAllNotas(): Promise<NotaAttachment[]> {
  try {
    const db = await openAttachmentDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NOTAS, 'readonly');
      const req = tx.objectStore(STORE_NOTAS).getAll();
      req.onsuccess = () => resolve((req.result as NotaAttachment[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveNotaAttachment(nota: NotaAttachment): Promise<void> {
  const db = await openAttachmentDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NOTAS, 'readwrite');
    tx.objectStore(STORE_NOTAS).put(nota);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteNotaAttachment(id: string): Promise<void> {
  const db = await openAttachmentDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NOTAS, 'readwrite');
    tx.objectStore(STORE_NOTAS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function compressImageFile(
  file: File,
  maxWidth: number,
  maxHeight: number,
  preserveTransparency = false
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Gagal membaca file gambar'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        if (!preserveTransparency) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(img, 0, 0, w, h);
        const out = preserveTransparency
          ? canvas.toDataURL('image/png')
          : canvas.toDataURL('image/jpeg', 0.82);
        resolve(out);
      };
      img.onerror = () => reject(new Error('Format gambar tidak valid'));
      img.src = src;
    };
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(file);
  });
}
