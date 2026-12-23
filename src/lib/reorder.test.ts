import { test } from "node:test";
import assert from "node:assert/strict";
import { buildReorder, inactiveIdsFromProducts } from "./reorder.ts";

const menu = [
  { id: 1, name: "COMBO", basePrice: 30000, image1: "/combo.webp", allowCustomization: true, customizationType: "burger" as const },
  { id: 2, name: "HAMBURGUESA ARTESANAL", basePrice: 22000, image1: "/burger.webp", allowCustomization: true, customizationType: "burger" as const },
  { id: 39, name: "PAPAS VAQUERA", basePrice: 16000, image1: "/vaquera.webp", allowCustomization: true, customizationType: "papas" as const, soldOut: true },
];

const catalog = [
  { id: 289, name: "Cebolla", price: null, quantity: 1, type: "special" as const, additionId: 32, minusId: 11, minusComplement: false },
  { id: 666, name: "Tocineta", price: 4000, quantity: 1, type: "special" as const, additionId: 6, minusId: 18, minusComplement: false },
  { id: 23, name: "Salsa de Ajo", price: null, quantity: 1, type: "removable" as const, additionId: 3, minusId: 23, minusComplement: false },
  { id: 71, name: "1 oz Salsa de Ajo", price: 2000, quantity: 1, type: "addable" as const, additionId: 3, minusComplement: false },
  { id: 10, name: "Coca-Cola personal", price: 4500, quantity: 1, type: "addable" as const, additionId: 10, minusComplement: false },
];

test("repite productos, adiciones y 'sin', una línea por unidad", () => {
  const order = {
    orderItems: [
      { id: "1", price: 30000, quantity: 2, complements: [{ id: "6", price: 4000, quantity: 1 }, { id: "11", price: 0, quantity: 1 }] },
    ],
  };
  const { lines, notices } = buildReorder(order, { menu, catalog, prices: { "1": 30000, "6": 4000 } });
  assert.equal(lines.length, 2);
  assert.equal(lines[0].productId, 1);
  assert.equal(lines[0].quantity, 1);
  assert.equal(lines[0].price, 34000);
  const [tocineta, sinCebolla] = lines[0].complements;
  assert.equal(tocineta.name, "Tocineta");
  assert.equal(tocineta.minusComplement, false);
  assert.equal(sinCebolla.name, "Cebolla");
  assert.equal(sinCebolla.minusComplement, true);
  assert.equal(sinCebolla.price, 0);
  assert.deepEqual(notices, []);
  assert.notEqual(lines[0].complements, lines[1].complements, "cada línea con su propia lista");
});

test("la salsa pagada se toma como adición, no como el 'sin salsa' del producto", () => {
  const { lines } = buildReorder(
    { orderItems: [{ id: "2", price: 22000, quantity: 1, complements: [{ id: "3", price: 2000, quantity: 2 }] }] },
    { menu, catalog, prices: { "2": 22000, "3": 2000 } }
  );
  assert.equal(lines[0].complements[0].name, "1 oz Salsa de Ajo");
  assert.equal(lines[0].complements[0].quantity, 2);
  assert.equal(lines[0].price, 26000);
});

test("la tarjeta de bienvenida no se copia y no cuenta como cambio de precio", () => {
  const { lines, notices } = buildReorder(
    { orderItems: [{ id: "2", price: 22000, quantity: 1, complements: [{ id: "26", price: 0, quantity: 1 }] }] },
    { menu, catalog, prices: { "2": 22000 } }
  );
  assert.equal(lines[0].complements.length, 0);
  assert.deepEqual(notices, []);
});

test("sin códigos: el premio de un código y el código no se repiten", () => {
  const order = {
    codes: ["AMIGO10"],
    orderItems: [
      { id: "2", price: 0, quantity: 1, codes: ["AMIGO10"] },
      { id: "1", price: 30000, quantity: 1, complements: [{ id: "10", price: 0, quantity: 1, codes: ["AMIGO10"] }] },
    ],
  };
  const { lines, notices } = buildReorder(order, { menu, catalog, prices: { "1": 30000, "2": 22000, "10": 4500 } });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].productId, 1);
  assert.equal(lines[0].complements.length, 0);
  assert.equal(lines[0].price, 30000);
  assert.deepEqual(notices, [
    { kind: "code_removed", code: "AMIGO10" },
    { kind: "gift_removed", name: "HAMBURGUESA ARTESANAL" },
    { kind: "gift_removed", name: "Coca-Cola personal" },
  ]);
});

test("se quita lo que ya no está en el menú, está agotado o la API marca inactivo", () => {
  const order = {
    orderItems: [
      { id: "48", name: "SÁNDUCHE ARTESANAL", price: 18000, quantity: 1 },
      { id: "39", price: 16000, quantity: 1 },
      { id: "2", price: 22000, quantity: 1 },
      { id: "1", price: 30000, quantity: 1, complements: [{ id: "10", name: "Coca-Cola personal", price: 4500, quantity: 1 }, { id: "999", name: "Salsa BBQ", price: 1000, quantity: 1 }] },
    ],
  };
  const { lines, notices } = buildReorder(order, { menu, catalog, prices: { "1": 30000, "2": 22000 }, inactiveIds: ["2", "10"] });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].complements.length, 0);
  assert.deepEqual(notices, [
    { kind: "product_removed", name: "SÁNDUCHE ARTESANAL" },
    { kind: "product_removed", name: "PAPAS VAQUERA" },
    { kind: "product_removed", name: "HAMBURGUESA ARTESANAL" },
    { kind: "complement_removed", name: "Coca-Cola personal" },
    { kind: "complement_removed", name: "Salsa BBQ" },
  ]);
});

test("usa el precio vigente y avisa el cambio una vez por producto", () => {
  const order = {
    orderItems: [
      { id: "1", price: 30000, quantity: 1, complements: [{ id: "6", price: 4000, quantity: 1 }] },
      { id: "1", price: 30000, quantity: 1 },
    ],
  };
  const { lines, notices } = buildReorder(order, { menu, catalog, prices: { "1": 32000, "6": 4500 } });
  assert.equal(lines[0].basePrice, 32000);
  assert.equal(lines[0].price, 36500);
  assert.equal(lines[1].price, 32000);
  assert.deepEqual(notices, [{ kind: "price_changed", name: "COMBO", before: 34000, after: 36500 }]);
});

test("sin respuesta de la API usa los precios del menú", () => {
  const { lines } = buildReorder({ orderItems: [{ id: "2", quantity: 1 }] }, { menu, catalog, prices: null });
  assert.equal(lines[0].price, 22000);
});

test("ids inactivos a partir de la lista de productos", () => {
  assert.deepEqual(inactiveIdsFromProducts([{ id: 1, status: "active" }, { id: 2, status: "inactive" }]), ["2"]);
  assert.deepEqual(inactiveIdsFromProducts(null), []);
});
