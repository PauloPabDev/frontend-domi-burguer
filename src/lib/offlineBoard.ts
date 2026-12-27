// Reglas de las órdenes guardadas en el equipo para verlas sin internet: qué se guarda para cada
// rol, a quién le pertenece y cuánto dura. Sin dependencias ni navegador, para probarlo con `node --test`.
// Quien las guarda y las lee es offlineStore.ts.

import type { WorkerOrder } from '@/types/worker';
import type { OrderItem } from '@/types/orders';

export type BoardRole = 'courier' | 'cook' | 'reception';

export interface SavedBoard {
  /** boardKey(): dueño, rol y cocina */
  key: string;
  uid: string;
  orders: WorkerOrder[];
  /** Última vez (ms) que se supo que estas órdenes estaban al día */
  syncedAt: number;
}

/** Una jornada con margen. Después, las órdenes guardadas no se muestran y se borran. */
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
 * El socket trae la orden con ids; el nombre, el teléfono y la dirección llegan después, de la API.
 * Si el internet se cae en ese intermedio, se conservan los que ya estaban guardados.
 */
export function keepKnownDetails(next: WorkerOrder, saved?: WorkerOrder): WorkerOrder {
  if (!saved) return next;
  const sameClient = next.clientId === saved.clientId;
  const sameUser = next.userId === saved.userId;
  const samePlace = next.locationId === saved.locationId;
  const sameCourier = next.courierId === saved.courierId;
  return {
    ...next,
    client: next.client ?? (sameClient ? saved.client : undefined),
    user: next.user ?? (sameUser ? saved.user : undefined),
    location: next.location ?? (samePlace ? saved.location : undefined),
    deliveryAddress: next.deliveryAddress ?? (samePlace ? saved.deliveryAddress : undefined),
    courier: next.courier ?? (sameCourier ? saved.courier : undefined),
  };
}

export function buildBoard(
  { uid, role, kitchenId, orders, syncedAt }: {
    uid: string; role: BoardRole; kitchenId: string | null; orders: WorkerOrder[]; syncedAt: number;
  },
  previous?: SavedBoard | null,
): SavedBoard {
  const known = new Map(previous?.orders.map((o) => [o.id, o]));
  return {
    key: boardKey(uid, role, kitchenId),
    uid,
    syncedAt,
    orders: orders
      .filter((order) => belongsToBoard(order, role, uid))
      .map((order) => keepKnownDetails(orderToSave(order, role), known.get(order.id))),
  };
}
