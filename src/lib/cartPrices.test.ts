import { test } from "node:test";
import assert from "node:assert/strict";
import { repriceCart, pricesFromProducts } from "./cartPrices.ts";

const combo = (price = 28900) => ({
  id: "c1",
  productId: 1,
  name: "COMBO",
  basePrice: price,
  price: price + 6000,
  quantity: 2,
  complements: [
    { id: 7, quantity: 1, price: 6000, minusComplement: false },
    { id: 13, quantity: 1, price: 0, minusComplement: true },
  ],
});

test("un precio que subió en la API se refleja en el carrito y se informa", () => {
  const { items, changes } = repriceCart([combo()], { "1": 32900, "7": 6500, "13": 0 });
  assert.equal(items[0].basePrice, 32900);
  assert.equal(items[0].price, 32900 + 6500);
  assert.equal(items[0].complements[0].price, 6500);
  assert.equal(items[0].complements[1].price, 0);
  assert.deepEqual(changes, [{ name: "COMBO", before: 34900, after: 39400 }]);
});

test("sin cambios devuelve las mismas líneas y ningún aviso", () => {
  const cart = [combo()];
  const { items, changes } = repriceCart(cart, { "1": 28900, "7": 6000 });
  assert.equal(items[0], cart[0]);
  assert.deepEqual(changes, []);
});

test("un producto que la API no trae conserva su precio", () => {
  const { items, changes } = repriceCart([combo()], { "99": 1000 });
  assert.equal(items[0].price, 34900);
  assert.deepEqual(changes, []);
});

test("los premios gratis no se recalculan", () => {
  const reward = { ...combo(), basePrice: 0, price: 0, complements: [], rewardCode: "PREMIO" };
  const { items, changes } = repriceCart([reward], { "1": 32900 });
  assert.equal(items[0].price, 0);
  assert.deepEqual(changes, []);
});

test("la lista de precios sale de la respuesta de productos de la API", () => {
  assert.deepEqual(pricesFromProducts([{ id: "1", price: 28900 }, { id: "7", price: 6000 }, { id: "x" }]), { "1": 28900, "7": 6000 });
  assert.equal(pricesFromProducts(null), null);
  assert.equal(pricesFromProducts([]), null);
});
