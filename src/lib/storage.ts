/** Mini almacén clave-valor sobre IndexedDB (stickers guardados y accesorios propios). */
const DB_NAME = 'fabrica-stickers';
const STORES = ['stickers', 'accessories'] as const;
type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const req = fn(d.transaction(store, mode).objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

export const storage = {
  async all<T>(store: StoreName): Promise<T[]> {
    try {
      return await tx<T[]>(store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>);
    } catch {
      return [];
    }
  },
  put<T extends { id: string }>(store: StoreName, value: T) {
    return tx(store, 'readwrite', (s) => s.put(value)).catch(() => undefined);
  },
  remove(store: StoreName, id: string) {
    return tx(store, 'readwrite', (s) => s.delete(id)).catch(() => undefined);
  },
};
