import { test } from "node:test";
import assert from "node:assert/strict";
import type { WorkerOrder } from "@/types/worker";
import { BOARD_MAX_AGE_MS, boardKey, buildBoard, isExpired, orderToSave } from "./offlineBoard.ts";

const order = (over: Partial<WorkerOrder> = {}) => ({
  id: "o1", status: "dispatched", createdAt: "2026-12-27T01:00:00.000Z", updatedAt: "2026-12-27T01:05:00.000Z",
  dailyOrderNumber: 12, totalPrice: 47000, deliveryPrice: 7000, subtotal: 40000, paymentMethod: "cash",
  delivery: { price: 7000, duration: 10, distance: 2100 }, courierId: "a", clientId: "c1", locationId: "l1",
  client: { name: "Ana Prueba", phone: "3000000001", email: "ana@ejemplo.test", photoURL: "https://fotos.test/ana.png" },
  location: { id: "l1", address: "Calle Inventada 12" },
  orderItems: [{ id: "1", name: "Combo", price: 20000, quantity: 2, description: "no hace falta", complements: [{ id: "4", name: "Tocineta", price: 3000, quantity: 1 }] }],
  ...over,
}) as unknown as WorkerOrder;

const board = (uid: string, orders: WorkerOrder[], previous?: Parameters<typeof buildBoard>[1]) =>
  buildBoard({ uid, role: "courier", kitchenId: null, orders, syncedAt: 1 }, previous);

test("al domiciliario se le guardan costo del domicilio, teléfono y dirección", () => {
  const saved = orderToSave(order(), "courier");
  assert.equal(saved.deliveryPrice, 7000);
  assert.equal(saved.client?.phone, "3000000001");
  assert.equal(saved.location?.address, "Calle Inventada 12");
  assert.equal(saved.orderItems[0].complements?.[0].name, "Tocineta");
});

test("no se guardan correo ni foto del cliente", () => {
  for (const role of ["courier", "reception", "cook"] as const) {
    assert.doesNotMatch(JSON.stringify(orderToSave(order(), role)), /ejemplo\.test|fotos\.test|no hace falta/);
  }
});

test("a cocina no se le guarda dirección ni plata", () => {
  const saved = orderToSave(order(), "cook");
  assert.equal(saved.location, undefined);
  assert.equal(saved.deliveryAddress, undefined);
  assert.equal(saved.totalPrice, 0);
  assert.equal(saved.payment, undefined);
});

test("el domiciliario solo guarda lo que tiene asignado", () => {
  const saved = board("a", [order(), order({ id: "o2", courierId: "b" }), order({ id: "o3", courierId: undefined })]);
  assert.deepEqual(saved.orders.map((o) => o.id), ["o1"]);
});

test("cada usuario, rol y cocina tiene su lugar", () => {
  const keys = [boardKey("a", "courier"), boardKey("b", "courier"), boardKey("a", "cook", "k1"), boardKey("a", "cook", "k2"), boardKey("a", "reception", "k1")];
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(boardKey("a", "courier", "k1"), boardKey("a", "courier"));
});

test("si se cortó antes de llegar los datos del cliente, conserva los guardados", () => {
  const first = board("a", [order()]);
  const second = board("a", [order({ status: "delivered", client: undefined, location: undefined })], first);
  assert.equal(second.orders[0].status, "delivered");
  assert.equal(second.orders[0].client?.phone, "3000000001");
  assert.equal(second.orders[0].location?.address, "Calle Inventada 12");
});

test("no mezcla datos si la orden cambió de cliente o de dirección", () => {
  const first = board("a", [order()]);
  const second = board("a", [order({ clientId: "c2", locationId: "l2", client: undefined, location: undefined })], first);
  assert.equal(second.orders[0].client, undefined);
  assert.equal(second.orders[0].location, undefined);
});

test("una orden que ya no está no se conserva", () => {
  assert.deepEqual(board("a", [], board("a", [order()])).orders, []);
});

test("vence a las 24 horas", () => {
  assert.equal(isExpired(0, BOARD_MAX_AGE_MS), false);
  assert.equal(isExpired(0, BOARD_MAX_AGE_MS + 1), true);
});
