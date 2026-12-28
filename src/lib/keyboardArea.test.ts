import assert from "node:assert/strict";
import { test } from "node:test";
import { getAreaAboveKeyboard } from "./keyboardArea.ts";

const base = { layoutHeight: 844, height: 844, offsetTop: 0, scale: 1 };

test("sin teclado no hay área que ajustar", () => {
  assert.equal(getAreaAboveKeyboard(base), null);
});

test("la barra de direcciones y los 24 px de iOS 26 no cuentan como teclado", () => {
  assert.equal(getAreaAboveKeyboard({ ...base, height: 844 - 24 }), null);
  assert.equal(getAreaAboveKeyboard({ ...base, height: 844 - 100 }), null);
});

test("con teclado devuelve lo que se ve, también si el navegador subió la página", () => {
  assert.deepEqual(getAreaAboveKeyboard({ ...base, height: 508 }), { top: 0, height: 508 });
  assert.deepEqual(getAreaAboveKeyboard({ ...base, height: 508.4, offsetTop: 210.6 }), { top: 211, height: 508 });
});

test("el zoom solo no es un teclado, y con teclado se respeta", () => {
  assert.equal(getAreaAboveKeyboard({ ...base, height: 422, scale: 2 }), null);
  assert.deepEqual(getAreaAboveKeyboard({ ...base, height: 254, scale: 2 }), { top: 0, height: 254 });
});

test("si el navegador ya encogió la página, no hay nada que corregir", () => {
  assert.equal(getAreaAboveKeyboard({ ...base, layoutHeight: 508, height: 508 }), null);
});
