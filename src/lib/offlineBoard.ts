// Reglas de lo que se guarda en el equipo para verlo sin internet: qué se guarda para cada rol, a
// quién le pertenece, cuánto dura y cómo se reparte en tablas (órdenes, clientes, ubicaciones,
// productos…). Sin dependencias ni navegador, para probarlo con `node --test`.
// Quien lo guarda y lo lee es offlineStore.ts.

import type { WorkerOrder } from '@/types/worker';
import type { DeliveryAddress, OrderItem } from '@/types/orders';
import type { Location } from '@/types/locations';
import type { Product } from '@/types/product';

export type BoardRole = 'courier' | 'cook' | 'reception';

export interface BoardOwner {
  uid: string;
  role: BoardRole;
  kitchenId: string | null;
}

/** Una jornada con margen. Después, lo guardado no se muestra y se borra. */
export const BOARD_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export const isBoardRole = (role: string): role is BoardRole =>
  role === 'courier' || role === 'cook' || role === 'reception';

export const boardKey = (uid: string, role: string, kitchenId: string | null = null) =>
  [uid, role, role === 'courier' ? '' : kitchenId ?? ''].join('|');

export const isExpired = (syncedAt: number, now = Date.now()) => now - syncedAt > BOARD_MAX_AGE_MS;

const itemToSave = (item: OrderItem): OrderItem => ({
  id: item.id,
  name: item.name,
  price: item.price,
  quantity: item.quantity,
  colorPrimary: item.colorPrimary,
  codes: item.codes,
  notes: item.notes,
  ...(item.complements && { complements: item.complements.map(itemToSave) }),
});

const personToSave = (person: WorkerOrder['client']) => person && { name: person.name, phone: person.phone };

/**
 * Solo lo que la pantalla de cada rol muestra: nada de correos ni fotos de clientes, y a cocina
 * tampoco se le guarda dirección, pago ni precios (en su tablero no se ven).
 */
export function orderToSave(order: WorkerOrder, role: BoardRole): WorkerOrder {
  const shared = {
    id: order.id,
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    dailyOrderNumber: order.dailyOrderNumber,
    clientId: order.clientId,
    userId: order.userId,
    kitchenId: order.kitchenId,
    client: personToSave(order.client),
    user: order.user && { name: order.user.name, phone: order.user.phone },
    kitchen: order.kitchen && { id: order.kitchen.id, name: order.kitchen.name },
    orderItems: order.orderItems.map(itemToSave),
    paymentMethod: order.paymentMethod,
    comment: order.comment,
    origin: order.origin,
  };

  if (role === 'cook') {
    return { ...shared, totalPrice: 0, deliveryPrice: 0, subtotal: 0, delivery: { price: 0, duration: 0, distance: 0 } };
  }

  return {
    ...shared,
    totalPrice: order.totalPrice,
    deliveryPrice: order.deliveryPrice,
    subtotal: order.subtotal,
    delivery: order.delivery,
    distance: order.distance,
    payment: order.payment,
    locationId: order.locationId,
    location: order.location,
    deliveryAddress: order.deliveryAddress,
    courierId: order.courierId,
    courier: order.courier,
    timeLapseStatus: order.timeLapseStatus,
  };
}

/** Un domiciliario solo guarda y ve lo que tiene asignado, aunque le llegara otra cosa */
export const belongsToBoard = (order: WorkerOrder, role: BoardRole, uid: string) =>
  role !== 'courier' || order.courierId === uid;

/**
 * Una orden que sale del tablero queda en el historial si quien la vio la seguiría viendo ahí: el
 * domiciliario mientras sea suya, recepción mientras sea de su cocina. Cocina no tiene historial.
 */
export function staysInHistory(order: WorkerOrder, { uid, role, kitchenId }: BoardOwner): boolean {
  if (order.status === 'deleted') return false;
  if (role === 'courier') return order.courierId === uid;
  return role === 'reception' && order.kitchenId === kitchenId;
}

// ─── Tablas ──────────────────────────────────────────────────────────────────
// Cada dato va una sola vez en su tabla y la orden lo señala por id, igual que en la API: si llega
// un teléfono o una dirección nueva, cambia en todas las órdenes guardadas de ese cliente.

type SavedClient = NonNullable<WorkerOrder['client']>;
type SavedUser = NonNullable<WorkerOrder['user']>;
type SavedCourier = NonNullable<WorkerOrder['courier']>;
export type SavedLocation = Pick<
  Location,
  'id' | 'name' | 'address' | 'city' | 'country' | 'floor' | 'comment' | 'propertyType' | 'coordinates'
>;
export type SavedProduct = Pick<Product, 'id' | 'name' | 'price' | 'colorPrimary' | 'colorSecondary' | 'type' | 'codes'>;

/** Tabla de cada dato que acompaña a una orden */
export interface DetailTables {
  clients: SavedClient;
  users: SavedUser;
  couriers: SavedCourier;
  locations: SavedLocation;
}
export type DetailTable = keyof DetailTables;
export const DETAIL_TABLES: DetailTable[] = ['clients', 'users', 'couriers', 'locations'];

/** Datos por tabla y por id */
export type Details = { [T in DetailTable]?: Record<string, DetailTables[T]> };

/** Con qué campo señala la orden a cada tabla */
const ORDER_ID_OF = { clients: 'clientId', users: 'userId', couriers: 'courierId', locations: 'locationId' } as const;

export const detailIdOf = (order: WorkerOrder, table: DetailTable): string | undefined => order[ORDER_ID_OF[table]];

const locationToSave = (l: SavedLocation): SavedLocation => ({
  id: l.id,
  name: l.name,
  address: l.address,
  city: l.city,
  country: l.country,
  floor: l.floor,
  comment: l.comment,
  propertyType: l.propertyType,
  coordinates: l.coordinates,
});

/** Los mismos límites de orderToSave para un dato que llega solo, de la API */
export function detailsToSave(details: Details, role: BoardRole): Details {
  const map = <T, R>(rows: Record<string, T> | undefined, fn: (row: T) => R) =>
    Object.fromEntries(Object.entries(rows ?? {}).map(([id, row]) => [id, fn(row)]));
  const person = <T extends { name: string; phone?: string }>(p: T) => ({ name: p.name, phone: p.phone }) as T;
  return {
    clients: map(details.clients, person),
    users: map(details.users, person),
    ...(role !== 'cook' && { couriers: { ...details.couriers }, locations: map(details.locations, locationToSave) }),
  };
}

export const productToSave = (p: Product): SavedProduct => ({
  id: p.id,
  name: p.name,
  price: p.price,
  colorPrimary: p.colorPrimary,
  colorSecondary: p.colorSecondary,
  type: p.type,
  codes: p.codes,
});

/** Reparte una orden en tablas. Lo que venga sin id se queda dentro de la orden. */
export function splitOrder(order: WorkerOrder, role: BoardRole): { order: WorkerOrder; details: Details } {
  const { client, user, courier, location, ...saved } = orderToSave(order, role);
  const row: WorkerOrder = { ...saved };
  const details: Details = {};
  if (client) {
    if (row.clientId) details.clients = { [row.clientId]: client };
    else row.client = client;
  }
  if (user) {
    if (row.userId) details.users = { [row.userId]: user };
    else row.user = user;
  }
  if (courier) {
    if (row.courierId) details.couriers = { [row.courierId]: courier };
    else row.courier = courier;
  }
  if (location) {
    if (row.locationId) details.locations = { [row.locationId]: locationToSave(location) };
    else row.location = location;
  }
  return { order: row, details };
}

/** La dirección en el formato de la orden, a partir de la ubicación guardada aparte */
export const addressOfLocation = (l: SavedLocation): DeliveryAddress => ({
  name: l.name,
  address: l.address,
  city: l.city,
  country: l.country,
  floor: l.floor || undefined,
  coordinates: l.coordinates,
  deliveryPrice: 0,
  comment: l.comment || undefined,
});

/** Vuelve a armar la orden completa con lo que haya en cada tabla */
export function joinOrder(row: WorkerOrder, details: Details, products: Map<string, SavedProduct>): WorkerOrder {
  const withProduct = (item: OrderItem): OrderItem => {
    const product = products.get(item.id);
    return {
      ...item,
      name: item.name ?? product?.name,
      colorPrimary: item.colorPrimary ?? product?.colorPrimary,
      codes: item.codes ?? product?.codes,
      ...(item.complements && { complements: item.complements.map(withProduct) }),
    };
  };
  const client = row.client ?? details.clients?.[row.clientId ?? ''];
  const user = row.user ?? details.users?.[row.userId ?? ''];
  const courier = row.courier ?? details.couriers?.[row.courierId ?? ''];
  const location = row.location ?? (details.locations?.[row.locationId ?? ''] as Location | undefined);
  const deliveryAddress = row.deliveryAddress ?? (location && addressOfLocation(location));
  return {
    ...row,
    orderItems: row.orderItems.map(withProduct),
    assignedCourierUserId: row.courierId ?? null,
    ...(client && { client }),
    ...(user && { user }),
    ...(courier && { courier }),
    ...(location && { location }),
    ...(deliveryAddress && { deliveryAddress }),
  };
}

const millis = (date: string | undefined) => Date.parse(date ?? '') || 0;

export const createdAtMs = (order: WorkerOrder) => millis(order.createdAt);

/** Una respuesta que venía en camino no puede tapar lo que el tiempo real ya cambió */
export const isOlderThan = (order: WorkerOrder, saved: WorkerOrder) => millis(order.updatedAt) < millis(saved.updatedAt);
