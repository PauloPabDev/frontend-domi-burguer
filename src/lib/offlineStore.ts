// Almacén de los trabajadores en IndexedDB (la API del navegador para guardar datos de una PWA).
// Una tabla por cada cosa que llega: órdenes, clientes, usuarios, domiciliarios, ubicaciones,
// productos, y además qué órdenes tiene cada tablero, qué días del historial están completos y, para
// que la app abra sin internet, el perfil del trabajador y sus cocinas.
//
// Nada de aquí lanza errores: sin almacenamiento (modo privado, disco lleno) la app funciona igual,
// solo que sin datos guardados.

import type { UserProfile } from '@/types/user';
import type { Product } from '@/types/product';
import type { WorkerKitchen, WorkerOrder } from '@/types/worker';
import {
  DETAIL_TABLES,
  belongsToBoard,
  boardKey,
  createdAtMs,
  detailIdOf,
  detailsToSave,
  isExpired,
  isOlderThan,
  joinOrder,
  productToSave,
  splitOrder,
  staysInHistory,
  type BoardOwner,
  type BoardRole,
  type DetailTable,
  type DetailTables,
  type Details,
  type SavedProduct,
} from './offlineBoard';

const DB_NAME = 'domi-trabajadores';
const DB_VERSION = 2;
const BOARDS = 'boards';
const WORKERS = 'workers';
const ORDERS = 'orders';
const PRODUCTS = 'products';
const HISTORY_DAYS = 'historyDays';
const ORDER_TABLES = [ORDERS, ...DETAIL_TABLES];
const ALL_TABLES = [BOARDS, WORKERS, PRODUCTS, HISTORY_DAYS, ...ORDER_TABLES];
const BY_SCOPE = 'scope';
// Safari a veces deja la apertura colgada: es mejor seguir sin datos guardados que no abrir
const OPEN_TIMEOUT_MS = 3000;

export interface SavedWorker {
  uid: string;
  profile?: UserProfile;
  kitchens?: WorkerKitchen[];
}

/** Dueño de una fila. Cada rol tiene sus propias filas: a cocina se le guarda menos que a recepción. */
interface Owned {
  key: string;
  uid: string;
  /** scopeOf(): usuario y rol (en productos, solo el usuario) */
  scope: string;
}
interface BoardRow extends Owned {
  orderIds: string[];
  /** Última vez (ms) que se supo que estas órdenes estaban al día */
  syncedAt: number;
}
interface OrderRow extends Owned {
  order: WorkerOrder;
  /** Última vez (ms) que el servidor mandó esta orden */
  seenAt: number;
}
interface DetailRow<T> extends Owned {
  id: string;
  value: T;
}
/** Un día (o una jornada) del historial que se alcanzó a guardar completo */
interface HistoryDayRow extends Owned {
  syncedAt: number;
}

const scopeOf = ({ uid, role }: Pick<BoardOwner, 'uid' | 'role'>) => `${uid}|${role}`;
const rowKey = (scope: string, id: string) => `${scope}|${id}`;
const historyDayKey = (owner: BoardOwner, day: string) =>
  `${boardKey(owner.uid, owner.role, owner.kitchenId)}|${day}`;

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

/** Versión 1: cada tablero traía sus órdenes enteras adentro. Se reparten, sin perder lo guardado. */
function splitFirstVersion(tx: IDBTransaction) {
  type FirstVersion = { key: string; uid: string; orders?: WorkerOrder[]; syncedAt: number };
  const boards = tx.objectStore(BOARDS).getAll() as IDBRequest<FirstVersion[]>;
  boards.onsuccess = () => {
    for (const { key, uid, orders, syncedAt } of boards.result) {
      const role = key.split('|')[1] as BoardRole;
      const scope = scopeOf({ uid, role });
      const row: BoardRow = { key, uid, scope, syncedAt, orderIds: (orders ?? []).map((o) => o.id) };
      tx.objectStore(BOARDS).put(row);
      for (const order of orders ?? []) putOrder(tx, { uid, role }, order, syncedAt);
    }
  };
}

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('IndexedDB no respondió')), OPEN_TIMEOUT_MS);
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = ({ oldVersion }) => {
      const db = request.result;
      if (oldVersion < 1) {
        db.createObjectStore(BOARDS, { keyPath: 'key' });
        db.createObjectStore(WORKERS, { keyPath: 'uid' });
      }
      for (const table of [PRODUCTS, HISTORY_DAYS, ...ORDER_TABLES]) {
        db.createObjectStore(table, { keyPath: 'key' }).createIndex(BY_SCOPE, 'scope');
      }
      if (oldVersion === 1 && request.transaction) splitFirstVersion(request.transaction);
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
  tables: string[],
  mode: IDBTransactionMode,
  work: (tx: IDBTransaction) => Promise<T>,
): Promise<T | null> {
  try {
    const db = await openDb();
    const tx = db.transaction(tables, mode);
    const done = finished(tx);
    const [value] = await Promise.all([work(tx), done]);
    return value;
  } catch (error) {
    console.warn('Órdenes sin internet: almacenamiento no disponible', error);
    return null;
  }
}

const getRow = <T,>(tx: IDBTransaction, table: string, key: string) =>
  result(tx.objectStore(table).get(key) as IDBRequest<T | undefined>);
const allRows = <T,>(tx: IDBTransaction, table: string) =>
  result(tx.objectStore(table).getAll() as IDBRequest<T[]>);
const scopeRows = <T,>(tx: IDBTransaction, table: string, scope: string) =>
  result(tx.objectStore(table).index(BY_SCOPE).getAll(scope) as IDBRequest<T[]>);

/** Las órdenes guardadas con esos ids. Una por una: recepción puede tener meses de historial en la tabla. */
async function orderRows(tx: IDBTransaction, scope: string, ids: Iterable<string>): Promise<Map<string, OrderRow>> {
  const rows = await Promise.all([...new Set(ids)].map((id) => getRow<OrderRow>(tx, ORDERS, rowKey(scope, id))));
  return new Map(rows.filter((row): row is OrderRow => !!row).map((row) => [row.order.id, row]));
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

  if (uid) return cleanOfflineData(uid);
  await run(ALL_TABLES, 'readwrite', async (tx) => {
    for (const table of ALL_TABLES) tx.objectStore(table).clear();
  });
}

/** Borra lo de otras personas, lo vencido y los clientes o direcciones que ya no tienen ninguna orden */
export async function cleanOfflineData(uid: string): Promise<void> {
  await run(ALL_TABLES, 'readwrite', async (tx) => {
    for (const table of [PRODUCTS, ...ORDER_TABLES, WORKERS]) {
      for (const row of await allRows<Owned>(tx, table)) {
        if (row.uid !== uid) tx.objectStore(table).delete(table === WORKERS ? row.uid : row.key);
      }
    }
    for (const table of [BOARDS, HISTORY_DAYS]) {
      for (const row of await allRows<BoardRow | HistoryDayRow>(tx, table)) {
        if (row.uid !== uid || isExpired(row.syncedAt)) tx.objectStore(table).delete(row.key);
      }
    }
    // Una orden que sigue en un tablero vigente no vence
    const onBoard = new Set((await allRows<BoardRow>(tx, BOARDS)).flatMap((b) => b.orderIds.map((id) => rowKey(b.scope, id))));
    for (const row of await allRows<OrderRow>(tx, ORDERS)) {
      if (!onBoard.has(row.key) && isExpired(row.seenAt)) tx.objectStore(ORDERS).delete(row.key);
    }
    await deleteUnusedDetails(tx);
  });
}

async function deleteUnusedDetails(tx: IDBTransaction) {
  const orders = await allRows<OrderRow>(tx, ORDERS);
  for (const table of DETAIL_TABLES) {
    const used = new Set(orders.map(({ scope, order }) => rowKey(scope, detailIdOf(order, table) ?? '')));
    for (const key of await result(tx.objectStore(table).getAllKeys())) {
      if (!used.has(String(key))) tx.objectStore(table).delete(key);
    }
  }
}

// Le pide al navegador no borrar estos datos si al celular le falta espacio. Solo con la app instalada:
// ahí Chrome y Safari deciden sin preguntarle nada al trabajador.
let askedToPersist = false;
function askToPersist() {
  if (askedToPersist || !window.matchMedia('(display-mode: standalone)').matches) return;
  askedToPersist = true;
  void navigator.storage?.persist?.().catch(() => {});
}

// ─── Órdenes y sus datos ─────────────────────────────────────────────────────

type ScopeOwner = Pick<BoardOwner, 'uid' | 'role'>;

function putDetails(tx: IDBTransaction, { uid, role }: ScopeOwner, details: Details) {
  const scope = scopeOf({ uid, role });
  for (const table of DETAIL_TABLES) {
    for (const [id, value] of Object.entries(details[table] ?? {})) {
      const row: DetailRow<DetailTables[DetailTable]> = { key: rowKey(scope, id), uid, scope, id, value };
      tx.objectStore(table).put(row);
    }
  }
}

function putOrder(tx: IDBTransaction, { uid, role }: ScopeOwner, order: WorkerOrder, seenAt: number) {
  const scope = scopeOf({ uid, role });
  const { order: saved, details } = splitOrder(order, role);
  const row: OrderRow = { key: rowKey(scope, order.id), uid, scope, order: saved, seenAt };
  tx.objectStore(ORDERS).put(row);
  putDetails(tx, { uid, role }, details);
}

async function joinRows(tx: IDBTransaction, { uid, role }: ScopeOwner, rows: OrderRow[]): Promise<WorkerOrder[]> {
  const scope = scopeOf({ uid, role });
  const details: Details = {};
  for (const table of DETAIL_TABLES) {
    const saved = await scopeRows<DetailRow<never>>(tx, table, scope);
    details[table] = Object.fromEntries(saved.map(({ id, value }) => [id, value]));
  }
  const products = new Map(
    (await scopeRows<DetailRow<SavedProduct>>(tx, PRODUCTS, uid)).map(({ id, value }) => [id, value]),
  );
  return rows.map(({ order }) => joinOrder(order, details, products));
}

/** Lo que llegó de la API (cliente, ubicación…) va a su tabla apenas llega */
export async function saveDetails(owner: ScopeOwner, details: Details): Promise<void> {
  if (sessionUid !== owner.uid) return;
  await run(DETAIL_TABLES, 'readwrite', async (tx) => {
    putDetails(tx, owner, detailsToSave(details, owner.role));
  });
}

/** Qué datos de estas órdenes no están guardados todavía */
export async function missingDetails(owner: ScopeOwner, orders: WorkerOrder[]): Promise<Record<DetailTable, string[]> | null> {
  const scope = scopeOf(owner);
  // Se mira lo que se guardaría: a cocina no le corresponden ni la dirección ni el domiciliario
  const saved = orders.map((order) => splitOrder(order, owner.role));
  return run(DETAIL_TABLES, 'readonly', async (tx) => {
    const missing = {} as Record<DetailTable, string[]>;
    for (const table of DETAIL_TABLES) {
      const known = new Set((await result(tx.objectStore(table).index(BY_SCOPE).getAllKeys(scope))).map(String));
      const ids = new Set(
        saved
          .map(({ order, details }) => {
            const id = detailIdOf(order, table);
            return id && !details[table]?.[id] ? id : undefined;
          })
          .filter((id): id is string => !!id),
      );
      missing[table] = [...ids].filter((id) => !known.has(rowKey(scope, id)));
    }
    return missing;
  });
}

export async function saveProducts(uid: string, products: Iterable<Product>): Promise<void> {
  if (sessionUid !== uid) return;
  await run([PRODUCTS], 'readwrite', async (tx) => {
    const table = tx.objectStore(PRODUCTS);
    table.clear();
    for (const product of products) {
      const row: DetailRow<SavedProduct> = {
        key: rowKey(uid, product.id), uid, scope: uid, id: product.id, value: productToSave(product),
      };
      table.put(row);
    }
    if (readSavedMark()?.uid !== uid) writeSavedMark({ uid });
  });
}

// ─── Tablero ─────────────────────────────────────────────────────────────────

/** Órdenes que salieron del tablero desde la última vez que se guardó */
export interface LeftOrders {
  /** Facturadas, reasignadas…: llegan con su último estado */
  removed: WorkerOrder[];
  deletedIds: string[];
}

export async function saveBoard(
  owner: BoardOwner,
  orders: WorkerOrder[],
  syncedAt: number,
  path: string,
  { removed, deletedIds }: LeftOrders = { removed: [], deletedIds: [] },
): Promise<void> {
  if (sessionUid !== owner.uid) return;
  await run([BOARDS, ...ORDER_TABLES], 'readwrite', async (tx) => {
    const scope = scopeOf(owner);
    const key = boardKey(owner.uid, owner.role, owner.kitchenId);
    const previous = await getRow<BoardRow>(tx, BOARDS, key);
    const gone = new Set([...(previous?.orderIds ?? []), ...removed.map((o) => o.id), ...deletedIds]);
    const saved = await orderRows(tx, scope, [...gone, ...orders.map((o) => o.id)]);
    if (sessionUid !== owner.uid) return;

    const put = (order: WorkerOrder) => {
      const known = saved.get(order.id);
      if (!known || !isOlderThan(order, known.order)) putOrder(tx, owner, order, syncedAt);
    };
    const own = orders.filter((order) => belongsToBoard(order, owner.role, owner.uid));
    own.forEach(put);

    // Lo que ya no está en el tablero: o pasó al historial, o dejó de ser de este trabajador
    const onBoard = new Set(own.map((order) => order.id));
    const finished = new Map(removed.filter((order) => staysInHistory(order, owner)).map((o) => [o.id, o]));
    let deleted = false;
    for (const id of gone) {
      if (onBoard.has(id)) continue;
      const order = finished.get(id);
      if (order && !deletedIds.includes(id)) put(order);
      else if (saved.has(id)) {
        tx.objectStore(ORDERS).delete(rowKey(scope, id));
        deleted = true;
      }
    }
    if (deleted) await deleteUnusedDetails(tx);

    const board: BoardRow = { key, uid: owner.uid, scope, orderIds: [...onBoard], syncedAt };
    tx.objectStore(BOARDS).put(board);
    writeSavedMark({ uid: owner.uid, path, syncedAt });
  });
  askToPersist();
}

/**
 * Las órdenes no cambiaron, pero se sabe que siguen al día: solo se mueve la hora. Con `day`, también
 * la de ese día del historial, que el tiempo real mantiene completo.
 */
export async function touchBoard(owner: BoardOwner, syncedAt: number, day: string | null = null): Promise<void> {
  if (sessionUid !== owner.uid) return;
  await run([BOARDS, HISTORY_DAYS], 'readwrite', async (tx) => {
    const board = await getRow<BoardRow>(tx, BOARDS, boardKey(owner.uid, owner.role, owner.kitchenId));
    if (!board || sessionUid !== owner.uid) return;
    tx.objectStore(BOARDS).put({ ...board, syncedAt });
    if (day) {
      const history = await getRow<HistoryDayRow>(tx, HISTORY_DAYS, historyDayKey(owner, day));
      if (history && sessionUid === owner.uid) tx.objectStore(HISTORY_DAYS).put({ ...history, syncedAt });
    }
    const mark = readSavedMark();
    if (mark) writeSavedMark({ ...mark, syncedAt });
  });
}

export async function loadBoard(owner: BoardOwner): Promise<{ orders: WorkerOrder[]; syncedAt: number } | null> {
  if (readSavedMark()?.uid !== owner.uid) return null;
  return run([BOARDS, PRODUCTS, ...ORDER_TABLES], 'readonly', async (tx) => {
    const board = await getRow<BoardRow>(tx, BOARDS, boardKey(owner.uid, owner.role, owner.kitchenId));
    if (!board || isExpired(board.syncedAt)) return null;
    const rows = await orderRows(tx, scopeOf(owner), board.orderIds);
    return { orders: await joinRows(tx, owner, [...rows.values()]), syncedAt: board.syncedAt };
  });
}

// ─── Historial ───────────────────────────────────────────────────────────────

/** Tramo del historial: del primer al último instante (ms), y los días o jornadas que cubre */
export interface HistorySpan {
  from: number;
  to: number;
  days: string[];
}

const inSpan = (order: WorkerOrder, { from, to }: HistorySpan) => {
  const at = createdAtMs(order);
  return at >= from && at <= to;
};

const inHistoryOf = (owner: BoardOwner) => (order: WorkerOrder) =>
  owner.role === 'courier' ? order.courierId === owner.uid : order.kitchenId === owner.kitchenId;

/**
 * Guarda la respuesta del historial. Es la lista completa de ese tramo: lo guardado que no venga en
 * ella ya no es de este trabajador, salvo que haya llegado por el tiempo real después de pedirla.
 */
export async function saveHistory(owner: BoardOwner, span: HistorySpan, orders: WorkerOrder[], askedAt: number): Promise<void> {
  if (sessionUid !== owner.uid || owner.role === 'cook') return;
  await run([BOARDS, HISTORY_DAYS, ...ORDER_TABLES], 'readwrite', async (tx) => {
    const scope = scopeOf(owner);
    const mine = inHistoryOf(owner);
    const saved = new Map((await scopeRows<OrderRow>(tx, ORDERS, scope)).map((row) => [row.order.id, row]));
    const board = await getRow<BoardRow>(tx, BOARDS, boardKey(owner.uid, owner.role, owner.kitchenId));
    if (sessionUid !== owner.uid) return;

    const own = orders.filter(mine);
    for (const order of own) {
      const known = saved.get(order.id);
      if (!known || !isOlderThan(order, known.order)) putOrder(tx, owner, order, askedAt);
      // Lo que ya se sabía es más nuevo, pero la respuesta confirma que sigue siendo suya
      else tx.objectStore(ORDERS).put({ ...known, seenAt: Math.max(known.seenAt, askedAt) });
    }

    const listed = new Set([...own.map((o) => o.id), ...(board?.orderIds ?? [])]);
    let deleted = false;
    for (const { key, order, seenAt } of saved.values()) {
      if (listed.has(order.id) || seenAt > askedAt || !mine(order) || !inSpan(order, span)) continue;
      tx.objectStore(ORDERS).delete(key);
      deleted = true;
    }
    if (deleted) await deleteUnusedDetails(tx);

    for (const day of span.days) {
      const row: HistoryDayRow = { key: historyDayKey(owner, day), uid: owner.uid, scope, syncedAt: askedAt };
      tx.objectStore(HISTORY_DAYS).put(row);
    }
  });
}

export interface SavedHistory {
  orders: WorkerOrder[];
  /** Hasta cuándo se sabe que está completo; null si solo hay lo que alcanzó a llegar en tiempo real */
  syncedAt: number | null;
}

/** null si de ese tramo no hay nada guardado, que no es lo mismo que «no hubo pedidos» */
export async function loadHistory(owner: BoardOwner, span: HistorySpan): Promise<SavedHistory | null> {
  if (readSavedMark()?.uid !== owner.uid) return null;
  return run([BOARDS, HISTORY_DAYS, PRODUCTS, ...ORDER_TABLES], 'readonly', async (tx) => {
    const mine = inHistoryOf(owner);
    const board = await getRow<BoardRow>(tx, BOARDS, boardKey(owner.uid, owner.role, owner.kitchenId));
    const onBoard = new Set(board && !isExpired(board.syncedAt) ? board.orderIds : []);
    const rows = (await scopeRows<OrderRow>(tx, ORDERS, scopeOf(owner))).filter(
      ({ order, seenAt }) => mine(order) && inSpan(order, span) && (onBoard.has(order.id) || !isExpired(seenAt)),
    );
    const synced: number[] = [];
    for (const day of span.days) {
      const row = await getRow<HistoryDayRow>(tx, HISTORY_DAYS, historyDayKey(owner, day));
      if (row && !isExpired(row.syncedAt)) synced.push(row.syncedAt);
    }
    const complete = synced.length === span.days.length;
    if (!complete && rows.length === 0) return null;
    return { orders: await joinRows(tx, owner, rows), syncedAt: complete ? Math.min(...synced) : null };
  });
}

// ─── Perfil y cocinas ────────────────────────────────────────────────────────

const WORKER_ROLES = ['courier', 'cook', 'reception', 'admin'];

export async function saveWorker(uid: string, data: Omit<SavedWorker, 'uid'>): Promise<void> {
  if (sessionUid !== uid) return;
  // Un cliente no trabaja sin internet: de su perfil no se guarda nada
  if (data.profile && !data.profile.roles?.some((role) => WORKER_ROLES.includes(role))) return;
  await run([WORKERS], 'readwrite', async (tx) => {
    const previous = await getRow<SavedWorker>(tx, WORKERS, uid);
    if (sessionUid !== uid) return;
    tx.objectStore(WORKERS).put({ ...previous, ...data, uid });
    const mark = readSavedMark();
    if (mark?.uid !== uid) writeSavedMark({ uid });
  });
}

export async function loadWorker(uid: string): Promise<SavedWorker | null> {
  if (readSavedMark()?.uid !== uid) return null;
  return (await run([WORKERS], 'readonly', (tx) => getRow<SavedWorker>(tx, WORKERS, uid))) ?? null;
}
