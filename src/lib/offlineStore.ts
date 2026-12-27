// Almacén de los trabajadores en IndexedDB (la API del navegador para guardar datos de una PWA):
// las últimas órdenes de cada tablero y, para que la app abra sin internet, su perfil y sus cocinas.
//
// Nada de aquí lanza errores: sin almacenamiento (modo privado, disco lleno) la app funciona igual,
// solo que sin órdenes guardadas.

import type { UserProfile } from '@/types/user';
import type { WorkerKitchen, WorkerOrder } from '@/types/worker';
import { boardKey, buildBoard, isExpired, type BoardRole, type SavedBoard } from './offlineBoard';

const DB_NAME = 'domi-trabajadores';
const DB_VERSION = 1;
const BOARDS = 'boards';
const WORKERS = 'workers';
// Safari a veces deja la apertura colgada: es mejor seguir sin datos guardados que no abrir
const OPEN_TIMEOUT_MS = 3000;

export interface SavedWorker {
  uid: string;
  profile?: UserProfile;
  kitchens?: WorkerKitchen[];
}

let dbPromise: Promise<IDBDatabase> | null = null;

const result = <T,>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const finished = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('IndexedDB no respondió')), OPEN_TIMEOUT_MS);
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(BOARDS, { keyPath: 'key' });
      request.result.createObjectStore(WORKERS, { keyPath: 'uid' });
    };
    request.onsuccess = () => {
      clearTimeout(timer);
      const db = request.result;
      // Si el navegador cierra la conexión, la próxima operación abre otra
      db.onclose = () => { dbPromise = null; };
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    request.onerror = () => { clearTimeout(timer); reject(request.error); };
  });
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}

/** Lee y escribe dentro de una sola transacción, para que dos escrituras seguidas no se pisen */
async function run<T>(
  store: typeof BOARDS | typeof WORKERS,
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => Promise<T>,
): Promise<T | null> {
  try {
    const db = await openDb();
    const tx = db.transaction(store, mode);
    const done = finished(tx);
    const [value] = await Promise.all([work(tx.objectStore(store)), done]);
    return value;
  } catch (error) {
    console.warn('Órdenes sin internet: almacenamiento no disponible', error);
    return null;
  }
}

// ─── A quién pertenece lo guardado ───────────────────────────────────────────

// Seña sin datos personales en localStorage: dice de inmediato si este equipo tiene órdenes
// guardadas, de qué sesión y en qué página se ven, sin abrir IndexedDB en el celular de cada cliente.
const MARK_KEY = 'domi:ordenes-guardadas';

export interface SavedMark {
  uid: string;
  /** Tablero donde se ven: /domiciliario, /cocina… */
  path?: string;
  syncedAt?: number;
}

export function readSavedMark(): SavedMark | null {
  try {
    return JSON.parse(localStorage.getItem(MARK_KEY) ?? 'null') as SavedMark | null;
  } catch {
    return null;
  }
}

function writeSavedMark(mark: SavedMark | null) {
  try {
    if (mark) localStorage.setItem(MARK_KEY, JSON.stringify(mark));
    else localStorage.removeItem(MARK_KEY);
  } catch {
    // sin localStorage no hay seña: la app abre, pero no ofrece las órdenes guardadas
  }
}

// Sesión abierta según Firebase. Se revisa antes de escribir: una escritura que venía en camino
// no puede volver a dejar datos después de cerrar sesión.
let sessionUid: string | null = null;

/**
 * Al saberse quién tiene la sesión: lo guardado de cualquier otra persona se borra, y lo vencido
 * también. Sin sesión se borra todo.
 */
export async function claimOfflineData(uid: string | null): Promise<void> {
  sessionUid = uid;
  const mark = readSavedMark();
  if (!mark) return;
  if (mark.uid !== uid) writeSavedMark(null);

  await run(BOARDS, 'readwrite', async (store) => {
    if (!uid) return void store.clear();
    const boards = await result(store.getAll() as IDBRequest<SavedBoard[]>);
    for (const board of boards) {
      if (board.uid !== uid || isExpired(board.syncedAt)) store.delete(board.key);
    }
  });
  await run(WORKERS, 'readwrite', async (store) => {
    if (!uid) return void store.clear();
    for (const key of await result(store.getAllKeys())) {
      if (key !== uid) store.delete(key);
    }
  });
}

// ─── Órdenes ─────────────────────────────────────────────────────────────────

export interface BoardOwner {
  uid: string;
  role: BoardRole;
  kitchenId: string | null;
}

// Le pide al navegador no borrar estos datos si al celular le falta espacio. Solo con la app instalada:
// ahí Chrome y Safari deciden sin preguntarle nada al trabajador.
let askedToPersist = false;
function askToPersist() {
  if (askedToPersist || !window.matchMedia('(display-mode: standalone)').matches) return;
  askedToPersist = true;
  void navigator.storage?.persist?.().catch(() => {});
}

export async function saveBoard(owner: BoardOwner, orders: WorkerOrder[], syncedAt: number, path: string): Promise<void> {
  if (sessionUid !== owner.uid) return;
  await run(BOARDS, 'readwrite', async (store) => {
    const key = boardKey(owner.uid, owner.role, owner.kitchenId);
    const previous = await result(store.get(key) as IDBRequest<SavedBoard | undefined>);
    if (sessionUid !== owner.uid) return;
    store.put(buildBoard({ ...owner, orders, syncedAt }, previous));
    writeSavedMark({ uid: owner.uid, path, syncedAt });
  });
  askToPersist();
}

/** Las órdenes no cambiaron, pero se sabe que siguen al día: solo se mueve la hora */
export async function touchBoard(owner: BoardOwner, syncedAt: number): Promise<void> {
  if (sessionUid !== owner.uid) return;
  await run(BOARDS, 'readwrite', async (store) => {
    const board = await result(
      store.get(boardKey(owner.uid, owner.role, owner.kitchenId)) as IDBRequest<SavedBoard | undefined>,
    );
    if (!board || sessionUid !== owner.uid) return;
    store.put({ ...board, syncedAt });
    const mark = readSavedMark();
    if (mark) writeSavedMark({ ...mark, syncedAt });
  });
}

export async function loadBoard(owner: BoardOwner): Promise<SavedBoard | null> {
  if (readSavedMark()?.uid !== owner.uid) return null;
  const board = await run(BOARDS, 'readonly', (store) =>
    result(store.get(boardKey(owner.uid, owner.role, owner.kitchenId)) as IDBRequest<SavedBoard | undefined>),
  );
  return board && board.uid === owner.uid && !isExpired(board.syncedAt) ? board : null;
}

// ─── Perfil y cocinas ────────────────────────────────────────────────────────

const WORKER_ROLES = ['courier', 'cook', 'reception', 'admin'];

export async function saveWorker(uid: string, data: Omit<SavedWorker, 'uid'>): Promise<void> {
  if (sessionUid !== uid) return;
  // Un cliente no trabaja sin internet: de su perfil no se guarda nada
  if (data.profile && !data.profile.roles?.some((role) => WORKER_ROLES.includes(role))) return;
  await run(WORKERS, 'readwrite', async (store) => {
    const previous = await result(store.get(uid) as IDBRequest<SavedWorker | undefined>);
    if (sessionUid !== uid) return;
    store.put({ ...previous, ...data, uid });
    const mark = readSavedMark();
    if (mark?.uid !== uid) writeSavedMark({ uid });
  });
}

export async function loadWorker(uid: string): Promise<SavedWorker | null> {
  if (readSavedMark()?.uid !== uid) return null;
  return (await run(WORKERS, 'readonly', (store) =>
    result(store.get(uid) as IDBRequest<SavedWorker | undefined>),
  )) ?? null;
}
