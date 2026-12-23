import { test } from "node:test";
import assert from "node:assert/strict";
import { groupByKitchenDay, sortByKitchenDay } from "./sortByKitchenDay.ts";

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
  assert.equal(groups[1].startedAt, "2026-12-22T21:40:00Z");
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
