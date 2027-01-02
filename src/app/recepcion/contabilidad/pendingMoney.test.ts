import { test } from "node:test";
import assert from "node:assert/strict";
import { calculatePendingMoney } from "./pendingMoney.ts";

const order = (status: string, payment: string | null, totalPrice: number | null = 10000) => ({
  status,
  totalPrice,
  payment: payment ? { status: payment } : undefined,
});

test("un pedido sin aprobar y sin facturar cuenta una sola vez", () => {
  const pending = calculatePendingMoney([order("delivered", "pending", 30000)]);
  assert.equal(pending.total, 30000);
  assert.equal(pending.count, 1);
  assert.deepEqual(pending.unapproved, { count: 1, total: 30000 });
  assert.deepEqual(pending.uninvoiced, { count: 0, total: 0 });
});

test("separa lo que falta por aprobar de lo pagado sin facturar, y las dos partes dan el total", () => {
  const pending = calculatePendingMoney([
    order("fresh", "pending", 20000),
    order("dispatched", "approved", 25000),
    order("pending_payment", "pending", 15000),
    order("delivered", "approved", 40000),
  ]);
  assert.deepEqual(pending.unapproved, { count: 2, total: 35000 });
  assert.deepEqual(pending.uninvoiced, { count: 2, total: 65000 });
  assert.equal(pending.total, 100000);
  assert.equal(pending.count, 4);
});

test("lo aprobado y facturado, y lo anulado, no suma", () => {
  const pending = calculatePendingMoney([
    order("invoiced", "approved"),
    order("cancelled", "pending"),
    order("deleted", "pending"),
    order("refunded", "approved"),
  ]);
  assert.equal(pending.total, 0);
  assert.equal(pending.count, 0);
});

test("un pago fallido o sin dato sigue pendiente", () => {
  const pending = calculatePendingMoney([order("delivered", "failed", 12000), order("delivered", null, 8000)]);
  assert.deepEqual(pending.unapproved, { count: 2, total: 20000 });
});

test("lo facturado sin aprobar suma y queda señalado, porque también está en Ventas totales", () => {
  const pending = calculatePendingMoney([order("invoiced", "pending", 18000), order("delivered", "pending", 7000)]);
  assert.equal(pending.total, 25000);
  assert.deepEqual(pending.invoicedUnapproved, { count: 1, total: 18000 });
});

test("sin total no se rompe", () => {
  assert.equal(calculatePendingMoney([order("delivered", "pending", null)]).total, 0);
});
