import { test } from "node:test";
import assert from "node:assert/strict";
import { canSearch, getDoorError, getPlaceError } from "./addressSteps.ts";

test("busca desde la tercera letra, sin contar espacios", () => {
  assert.equal(canSearch("ca"), false);
  assert.equal(canSearch(" c  "), false);
  assert.equal(canSearch("cra"), true);
});

test("escribir la dirección no basta: hay que elegirla de la lista", () => {
  assert.match(getPlaceError("Carrera 70 # 100", null)!, /Elige tu dirección de la lista/);
  assert.match(getPlaceError("", null)!, /Escribe tu dirección/);
  assert.equal(getPlaceError("Carrera 70 # 100", { lat: 6.3, lng: -75.5 }), null);
});

test("pide el dato de la puerta, que la API exige en todos los tipos de lugar", () => {
  assert.match(getDoorError("  ")!, /domiciliario/);
  assert.equal(getDoorError("casa"), null);
});
