import { test } from "node:test";
import assert from "node:assert/strict";
import { groupByKitchenDay, sortByKitchenDay, orderDateToMillis } from "./sortByKitchenDay.ts";

const o = (id: string, n: number | undefined, createdAt: string) => ({ id, dailyOrderNumber: n, createdAt });
const ids = (list: { id: string }[]) => list.map((x) => x.id);

test("un día en desorden queda de #1 al último", () => {
  const orders = [
    o("c", 3, "2026-12-22T22:10:00Z"),
    o("a", 1, "2026-12-22T21:40:00Z"),
    o("d", 4, "2026-12-22T22:30:00Z"),
    o("b", 2, "2026-12-22T21:55:00Z"),
  ];
  assert.deepEqual(ids(sortByKitchenDay(orders)), ["a", "b", "c", "d"]);
});

test("manda el número del día aunque la hora de creación salga cruzada", () => {
  const orders = [
    o("cinco", 5, "2026-12-22T22:00:00.500Z"),
    o("cuatro", 4, "2026-12-22T22:00:00.900Z"),
    o("tres", 3, "2026-12-22T21:59:00Z"),
  ];
  assert.deepEqual(ids(sortByKitchenDay(orders)), ["tres", "cuatro", "cinco"]);
});

test("varios días: cada día de cocina empieza de nuevo en #1", () => {
  const orders = [
    o("d2-2", 2, "2026-12-22T21:50:00Z"),
    o("d1-2", 2, "2026-12-21T21:50:00Z"),
    o("d2-1", 1, "2026-12-22T21:40:00Z"),
    o("d1-1", 1, "2026-12-21T21:40:00Z"),
    o("d1-3", 3, "2026-12-22T04:50:00Z"), // pasada la medianoche, sigue el día 1
  ];
  const groups = groupByKitchenDay(orders);
  assert.equal(groups.length, 2);
  assert.deepEqual(ids(groups[0].orders), ["d1-1", "d1-2", "d1-3"]);
  assert.deepEqual(ids(groups[1].orders), ["d2-1", "d2-2"]);
  assert.equal(groups[1].startedAt, "2026-12-22T21:40:00.000Z");
});

test("un pedido sin número va al final de su día", () => {
  const orders = [
    o("sin", undefined, "2026-12-22T21:30:00Z"),
    o("uno", 1, "2026-12-22T21:40:00Z"),
  ];
  assert.deepEqual(ids(sortByKitchenDay(orders)), ["uno", "sin"]);
});

test("lista vacía", () => {
  assert.deepEqual(groupByKitchenDay([]), []);
});

// La API real manda createdAt como Timestamp de Firestore serializado.
const ts = (id: string, n: number, iso: string) => {
  const ms = new Date(iso).getTime();
  return { id, dailyOrderNumber: n, createdAt: { _seconds: Math.floor(ms / 1000), _nanoseconds: (ms % 1000) * 1e6 } };
};

test("con fechas { _seconds } de la API: un solo grupo por día, del #1 al último", () => {
  // En el orden en que llegan de la API (por id, casi al azar): el #1 no va primero.
  const orders = [
    ts("juan", 7, "2026-12-22T23:40:00Z"),
    ts("tres", 3, "2026-12-22T22:10:00Z"),
    ts("uno", 1, "2026-12-22T21:30:00Z"),
    ts("cinco", 5, "2026-12-22T22:50:00Z"),
    ts("dos", 2, "2026-12-22T21:45:00Z"),
  ];
  const groups = groupByKitchenDay(orders);
  assert.equal(groups.length, 1);
  assert.deepEqual(ids(groups[0].orders), ["uno", "dos", "tres", "cinco", "juan"]);
  assert.equal(groups[0].startedAt, "2026-12-22T21:30:00.000Z");
});

test("con fechas { _seconds }: varios días se separan bien", () => {
  const orders = [
    ts("d2-1", 1, "2026-12-22T21:40:00Z"),
    ts("d1-2", 2, "2026-12-21T21:50:00Z"),
    ts("d2-2", 2, "2026-12-22T21:50:00Z"),
    ts("d1-1", 1, "2026-12-21T21:40:00Z"),
  ];
  const groups = groupByKitchenDay(orders);
  assert.deepEqual(groups.map((g) => ids(g.orders)), [["d1-1", "d1-2"], ["d2-1", "d2-2"]]);
});

test("orderDateToMillis lee los formatos de la API y rechaza lo inválido", () => {
  assert.equal(orderDateToMillis({ _seconds: 1, _nanoseconds: 500_000_000 }), 1500);
  assert.equal(orderDateToMillis({ seconds: 2, nanoseconds: 0 }), 2000);
  assert.equal(orderDateToMillis("1970-01-01T00:00:03Z"), 3000);
  assert.equal(orderDateToMillis("no es fecha"), null);
  assert.equal(orderDateToMillis(undefined), null);
});

test("un grupo sin fechas válidas no inventa una fecha", () => {
  const groups = groupByKitchenDay([{ id: "x", dailyOrderNumber: 1, createdAt: "basura" }]);
  assert.equal(groups[0].startedAt, null);
});
