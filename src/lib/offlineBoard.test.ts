import { test } from "node:test";
import assert from "node:assert/strict";
import type { WorkerOrder } from "@/types/worker";
import {
  BOARD_MAX_AGE_MS, belongsToBoard, boardKey, detailsToSave, isExpired, isOlderThan, joinOrder, orderToSave,
  splitOrder, staysInHistory, type BoardOwner, type SavedProduct,
} from "./offlineBoard.ts";

const order = (over: Partial<WorkerOrder> = {}) => ({
  id: "o1", status: "dispatched", createdAt: "2026-12-27T01:00:00.000Z", updatedAt: "2026-12-27T01:05:00.000Z",
  dailyOrderNumber: 12, totalPrice: 47000, deliveryPrice: 7000, subtotal: 40000, paymentMethod: "cash",
  delivery: { price: 7000, duration: 10, distance: 2100 }, courierId: "a", clientId: "c1", locationId: "l1", kitchenId: "k1",
  client: { name: "Ana Prueba", phone: "3000000001", email: "ana@ejemplo.test", photoURL: "https://fotos.test/ana.png" },
  location: { id: "l1", name: "Casa", address: "Calle Inventada 12", floor: "Apto 301", comment: "Portería azul", coordinates: { lat: 6.2, lng: -75.5 }, userCreateId: "interno" },
  orderItems: [{ id: "1", price: 20000, quantity: 2, description: "no hace falta", complements: [{ id: "4", name: "Tocineta", price: 3000, quantity: 1 }] }],
  ...over,
}) as unknown as WorkerOrder;

const products = new Map<string, SavedProduct>([
  ["1", { id: "1", name: "Combo", price: 99, colorPrimary: "#e11d48", colorSecondary: "", codes: ["promo"] }],
]);
const courier: BoardOwner = { uid: "a", role: "courier", kitchenId: null };
const reception: BoardOwner = { uid: "r", role: "reception", kitchenId: "k1" };

test("cada dato va a su tabla y la orden solo lo señala", () => {
  const { order: row, details } = splitOrder(order(), "courier");
  assert.equal(row.client, undefined);
  assert.equal(row.location, undefined);
  assert.equal(row.clientId, "c1");
  assert.equal(row.deliveryPrice, 7000);
  assert.equal(details.clients?.c1.phone, "3000000001");
  assert.deepEqual(details.locations?.l1.coordinates, { lat: 6.2, lng: -75.5 });
});

test("al juntarla vuelve completa: cliente, dirección, ubicación y productos", () => {
  const { order: row, details } = splitOrder(order(), "courier");
  const full = joinOrder(row, details, products);
  assert.equal(full.client?.name, "Ana Prueba");
  assert.equal(full.location?.address, "Calle Inventada 12");
  assert.deepEqual(full.deliveryAddress?.coordinates, { lat: 6.2, lng: -75.5 });
  assert.equal(full.deliveryAddress?.comment, "Portería azul");
  assert.equal(full.assignedCourierUserId, "a");
  assert.equal(full.orderItems[0].name, "Combo");
  assert.equal(full.orderItems[0].colorPrimary, "#e11d48");
  assert.equal(full.orderItems[0].price, 20000, "el precio es el de la venta, no el del menú de hoy");
  assert.equal(full.orderItems[0].complements?.[0].name, "Tocineta");
});

test("un dato nuevo del cliente cambia en todas sus órdenes", () => {
  const rows = [order(), order({ id: "o2" })].map((o) => splitOrder(o, "courier").order);
  const details = { clients: { c1: { name: "Ana Prueba", phone: "3110000000" } } };
  assert.deepEqual(rows.map((row) => joinOrder(row, details, products).client?.phone), ["3110000000", "3110000000"]);
});

test("lo que llega sin id se queda dentro de la orden", () => {
  const { order: row, details } = splitOrder(order({ clientId: undefined, locationId: undefined }), "courier");
  assert.equal(details.clients, undefined);
  assert.equal(joinOrder(row, {}, products).client?.phone, "3000000001");
  assert.equal(joinOrder(row, {}, products).location?.address, "Calle Inventada 12");
});

test("sin sus datos la orden se muestra igual, sin inventar nada", () => {
  const full = joinOrder(splitOrder(order(), "courier").order, {}, new Map());
  assert.equal(full.client, undefined);
  assert.equal(full.deliveryAddress, undefined);
  assert.equal(full.dailyOrderNumber, 12);
});

test("no se guardan correo, foto ni datos internos del cliente", () => {
  const extra = { clients: { c1: order().client! }, locations: { l1: order().location! } };
  for (const role of ["courier", "reception", "cook"] as const) {
    const saved = JSON.stringify([orderToSave(order(), role).client, splitOrder(order(), role), detailsToSave(extra, role)]);
    assert.doesNotMatch(saved, /ejemplo\.test|fotos\.test|no hace falta|interno/);
    assert.match(saved, /3000000001/);
  }
});

test("a cocina no se le guarda dirección, domiciliario ni plata", () => {
  const { order: row, details } = splitOrder(order({ courier: { id: "a", name: "Domi" } }), "cook");
  assert.equal(row.locationId, undefined);
  assert.equal(row.totalPrice, 0);
  assert.equal(row.payment, undefined);
  assert.equal(details.locations, undefined);
  assert.equal(details.couriers, undefined);
  const late = detailsToSave({ clients: {}, locations: { l1: order().location! }, couriers: { a: { id: "a", name: "Domi" } } }, "cook");
  assert.equal(late.locations, undefined);
  assert.equal(late.couriers, undefined);
});

test("el domiciliario solo guarda lo que tiene asignado", () => {
  assert.equal(belongsToBoard(order(), "courier", "a"), true);
  assert.equal(belongsToBoard(order({ courierId: "b" }), "courier", "a"), false);
  assert.equal(belongsToBoard(order({ courierId: undefined }), "courier", "a"), false);
});

test("al salir del tablero queda en el historial solo si la seguiría viendo ahí", () => {
  assert.equal(staysInHistory(order({ status: "invoiced" }), courier), true);
  assert.equal(staysInHistory(order({ status: "invoiced", courierId: "b" }), courier), false);
  assert.equal(staysInHistory(order({ status: "deleted" }), courier), false);
  assert.equal(staysInHistory(order({ status: "invoiced" }), reception), true);
  assert.equal(staysInHistory(order({ kitchenId: "k2" }), reception), false);
  assert.equal(staysInHistory(order({ status: "ready_for_pickup" }), { uid: "c", role: "cook", kitchenId: "k1" }), false);
});

test("una respuesta vieja no tapa lo que ya cambió", () => {
  const saved = order({ status: "delivered", updatedAt: "2026-12-27T01:10:00.000Z" });
  assert.equal(isOlderThan(order(), saved), true);
  assert.equal(isOlderThan(saved, saved), false);
  assert.equal(isOlderThan(saved, order()), false);
});

test("cada usuario, rol y cocina tiene su lugar", () => {
  const keys = [boardKey("a", "courier"), boardKey("b", "courier"), boardKey("a", "cook", "k1"), boardKey("a", "cook", "k2"), boardKey("a", "reception", "k1")];
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(boardKey("a", "courier", "k1"), boardKey("a", "courier"));
});

test("vence a las 24 horas", () => {
  assert.equal(isExpired(0, BOARD_MAX_AGE_MS), false);
  assert.equal(isExpired(0, BOARD_MAX_AGE_MS + 1), true);
});
