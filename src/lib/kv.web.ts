/** IndexedDB key–value store (web/PWA): holds the food catalogue and API caches – survives offline, no 5 MB limit. */
const DB = 'mizrahi-pinto';
const STORE = 'kv';
let dbp: Promise<IDBDatabase> | null = null;
function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('no indexedDB'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  return dbp;
}
function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return db()
    .then((d) => new Promise<T | undefined>((resolve) => {
      const req = fn(d.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    }))
    .catch(() => undefined);
}
export const kvGet = <T,>(key: string) => tx<T>('readonly', (s) => s.get(key) as IDBRequest<T>);
export const kvSet = async (key: string, value: unknown) => { await tx('readwrite', (s) => s.put(value, key)); };
export const kvDel = async (key: string) => { await tx('readwrite', (s) => s.delete(key)); };
