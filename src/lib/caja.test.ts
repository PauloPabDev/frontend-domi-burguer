import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compactCount, countTotal, courierSettlement, drawerEffect, emptyCount, formatMoney, needsAuthorization, parseMoney, transferAccountsOf,
} from "./caja.ts";

test("cuenta el total de billetes y monedas", () => {
  assert.equal(countTotal({ "50000": 2, "20000": 1, "200": 3 }), 120600);
  assert.equal(countTotal(emptyCount()), 0);
  assert.equal(countTotal(null), 0);
});

test("manda a la API solo lo que se contó", () => {
  assert.deepEqual(compactCount({ ...emptyCount(), "10000": 4, "50": 1 }), { "10000": 4, "50": 1 });
});

test("lee y escribe pesos", () => {
  assert.equal(parseMoney("$45.000"), 45000);
  assert.equal(parseMoney("1 200"), 1200);
  assert.equal(parseMoney(""), 0);
  assert.equal(formatMoney(-2000), "−$2.000");
  assert.equal(formatMoney(352000), "$352.000");
});

test("al domiciliario se le paga el mayor entre sus domicilios y el mínimo", () => {
  assert.equal(courierSettlement({ deliveryTotal: 45000, minimum: 35000, base: 0, baseMode: "devuelve" }).owed, 45000);
  assert.equal(courierSettlement({ deliveryTotal: 28000, minimum: 35000, base: 0, baseMode: "devuelve" }).owed, 35000);
});

test("la base se devuelve entera o se descuenta del pago", () => {
  assert.deepEqual(
    courierSettlement({ deliveryTotal: 45000, minimum: 35000, base: 40000, baseMode: "diferencia" }),
    { owed: 45000, fromBase: 40000, toPay: 5000, baseReturned: 0 },
  );
  assert.deepEqual(
    courierSettlement({ deliveryTotal: 45000, minimum: 35000, base: 40000, baseMode: "devuelve" }),
    { owed: 45000, fromBase: 0, toPay: 45000, baseReturned: 40000 },
  );
  // le toca menos que la base: devuelve lo que sobra
  assert.deepEqual(
    courierSettlement({ deliveryTotal: 20000, minimum: 30000, base: 40000, baseMode: "diferencia" }),
    { owed: 30000, fromBase: 30000, toPay: 0, baseReturned: 10000 },
  );
});

test("el cierre pide al administrador desde el límite, de más o de menos", () => {
  assert.equal(needsAuthorization(999, 1000), false);
  assert.equal(needsAuthorization(-1000, 1000), true);
  assert.equal(needsAuthorization(1500, 1000), true);
  assert.equal(needsAuthorization(0, 1000, 1), true);
});

test("dice si un movimiento entra o sale del cajón", () => {
  assert.equal(drawerEffect({ fromAccountId: null, toAccountId: "cajon", amount: 5 }, "cajon"), 5);
  assert.equal(drawerEffect({ fromAccountId: "cajon", toAccountId: "mayor", amount: 5 }, "cajon"), -5);
  assert.equal(drawerEffect({ fromAccountId: "nequi", toAccountId: null, amount: 5 }, "cajon"), 0);
});

test("ofrece las cuentas de transferencia activas de la sede", () => {
  const base = { userId: null, active: true };
  const accounts = [
    { ...base, id: "a", type: "transferencia" as const, name: "Nequi 1", kitchenId: "pedregal" },
    { ...base, id: "b", type: "transferencia" as const, name: "Nequi 2", kitchenId: "itagui" },
    { ...base, id: "c", type: "transferencia" as const, name: "Bancolombia", kitchenId: null },
    { ...base, id: "d", type: "transferencia" as const, name: "Vieja", kitchenId: null, active: false },
    { ...base, id: "e", type: "cajon" as const, name: "Cajón", kitchenId: "pedregal" },
  ];
  assert.deepEqual(transferAccountsOf(accounts, "pedregal").map((a) => a.id), ["a", "c"]);
});
