import { test } from "node:test";
import assert from "node:assert/strict";
import { formatSyncTime } from "./syncTime.ts";

const at = Date.UTC(2026, 11, 27, 1, 41); // 8:41 p. m. del 26 en Bogotá
const after = (minutes: number) => formatSyncTime(at, at + minutes * 60_000, "America/Bogota");

test("la fecha va con el día y la hora de Colombia", () => {
  assert.match(after(0).exact, /26/);
  assert.match(after(0).exact, /8:41/);
});

test("tiempo transcurrido", () => {
  assert.equal(after(0).ago, "hace menos de un minuto");
  assert.equal(after(12).ago, "hace 12 min");
  assert.equal(after(60).ago, "hace 1 h");
  assert.equal(after(135).ago, "hace 2 h 15 min");
});

test("con el reloj del equipo atrasado no da tiempos negativos", () => {
  assert.equal(after(-5).ago, "hace menos de un minuto");
});
