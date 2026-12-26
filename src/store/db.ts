/** Minimal key-value layer over IndexedDB. */
// The project was first called Atlarea. This name stays, or everyone's saved maps would seem to be gone.
const NAME = 'atlarea', STORE = 'kv';
let ready: IDBDatabase | undefined;
let opening: Promise<IDBDatabase> | undefined;
const open = () =>
  (opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => { ready = req.result; resolve(ready); };
    req.onerror = () => { opening = undefined; reject(req.error); };
  }));

async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  // Without a pause once the database is open: a page that is closing does not get another turn.
  const db = ready ?? await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = work(tx.objectStore(STORE));
    if (mode === 'readwrite') tx.commit?.();
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export async function loadAll(): Promise<Map<string, unknown>> {
  const [keys, values] = await Promise.all([run('readonly', (s) => s.getAllKeys()), run('readonly', (s) => s.getAll() as IDBRequest<unknown[]>)]);
  return new Map((keys ?? []).map((k, i) => [String(k), values?.[i]]));
}
export const load = (key: string) => run('readonly', (s) => s.get(key) as IDBRequest<unknown>);
export const saveMany = (entries: [string, unknown][], remove: string[] = []) =>
  run('readwrite', (s) => { entries.forEach(([k, v]) => s.put(v, k)); remove.forEach((k) => s.delete(k)); });
/** Everything learned on this device. Whose device it is (`cloud`, `parked:`) stays, or a signed-in account would refill it instead of being emptied too. */
export const clearAll = async () => saveMany([], ((await run('readonly', (s) => s.getAllKeys())) ?? []).map(String).filter((k) => k !== 'cloud' && !k.startsWith('parked:')));
