/**
 * 基于 IndexedDB 的资源按 CRC32C 本地缓存（同设备同 CRC 秒开，无需重复串口全量回读）
 */
const DB_NAME = 'peekbit-studio-resource-cache';
const STORE_NAME = 'blobs';
const DB_VERSION = 1;

function openCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getCachedSfnt(crc32c: number): Promise<Uint8Array | null> {
  if (typeof indexedDB === 'undefined' || crc32c === 0) return null;
  try {
    const db = await openCacheDb();
    return await new Promise<Uint8Array | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(`sfnt:${crc32c.toString(16)}`);
      req.onsuccess = () => {
        const val = req.result;
        resolve(val instanceof Uint8Array ? val : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function putCachedSfnt(crc32c: number, bytes: Uint8Array): Promise<void> {
  if (typeof indexedDB === 'undefined' || crc32c === 0) return;
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(new Uint8Array(bytes), `sfnt:${crc32c.toString(16)}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // 缓存失败不阻塞主流程
  }
}

export async function getCachedSgpk(crc32c: number): Promise<Uint8Array | null> {
  if (typeof indexedDB === 'undefined' || crc32c === 0) return null;
  try {
    const db = await openCacheDb();
    return await new Promise<Uint8Array | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(`sgpk:${crc32c.toString(16)}`);
      req.onsuccess = () => {
        const val = req.result;
        resolve(val instanceof Uint8Array ? val : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function putCachedSgpk(crc32c: number, bytes: Uint8Array): Promise<void> {
  if (typeof indexedDB === 'undefined' || crc32c === 0) return;
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(new Uint8Array(bytes), `sgpk:${crc32c.toString(16)}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // 缓存失败不阻塞主流程
  }
}
