import { test } from "node:test";
import assert from "node:assert/strict";
import { courierLabel, paymentStatusLabel, readableName, summarizeItems } from "./orderRowData.ts";

test("junta las líneas del mismo producto y suma las unidades", () => {
  const items = [
    { id: "2", name: "COMBO", quantity: 1, price: 1 },
    { id: "4", name: "PAPAS VAQUERA", quantity: 1, price: 1 },
    { id: "2", name: "COMBO", quantity: 2, price: 1 },
  ];
  assert.deepEqual(summarizeItems(items), { text: "3 Combo · 1 Papas vaquera", extras: null });
});

test("avisa si hay adiciones con precio o solo cambios", () => {
  const item = (price: number) => [{ id: "2", name: "COMBO", quantity: 1, complements: [{ id: "9", name: "X", price }] }];
  assert.equal(summarizeItems(item(3000)).extras, "con adiciones");
  assert.equal(summarizeItems(item(0)).extras, "con cambios");
  assert.equal(summarizeItems([{ id: "2", name: "COMBO", complements: [] }]).extras, null);
});

test("sin productos, sin nombre o sin cantidad no se rompe", () => {
  assert.equal(summarizeItems([]).text, "Sin productos");
  assert.equal(summarizeItems(undefined).text, "Sin productos");
  assert.equal(summarizeItems([{ id: "77" }]).text, "1 Producto");
});

test("solo cambia los nombres que vienen todos en mayúscula", () => {
  assert.equal(readableName("SÁNDUCHE ARTESANAL"), "Sánduche artesanal");
  assert.equal(readableName("Combo Domi"), "Combo Domi");
});

test("distingue sin domiciliario de un domiciliario cuyo nombre no cargó", () => {
  assert.equal(courierLabel({ courierId: "u1", courier: { name: "Andrés" } }), "Andrés");
  assert.equal(courierLabel({ courierId: "u1" }), "Domiciliario sin nombre");
  assert.equal(courierLabel({}), "Sin domiciliario");
});

test("solo approved es pagado", () => {
  assert.equal(paymentStatusLabel("approved"), "Pagado");
  assert.equal(paymentStatusLabel("pending"), "Pendiente");
  assert.equal(paymentStatusLabel("failed"), "Pago fallido");
  assert.equal(paymentStatusLabel(undefined), "Pendiente");
});
