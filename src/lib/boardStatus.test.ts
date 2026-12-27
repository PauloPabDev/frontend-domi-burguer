import { test } from "node:test";
import assert from "node:assert/strict";
import { getBoardStatus, type BoardSignals } from "./boardStatus.ts";

const base: BoardSignals = { live: false, hasOrders: true, socketConnected: false, onLine: true, internet: "unknown", graceOver: true };
const status = (over: Partial<BoardSignals>) => getBoardStatus({ ...base, ...over });

test("en vivo solo si el servidor ya mandó las órdenes", () => {
  assert.equal(status({ live: true, socketConnected: true }), "live");
  assert.equal(status({ live: false, socketConnected: true }), "syncing");
});

test("sin red se avisa de una vez, aunque el socket no se haya enterado", () => {
  assert.equal(status({ onLine: false, live: true, graceOver: false }), "offline");
});

test("distingue sin internet de tiempo real caído", () => {
  assert.equal(status({ internet: "down" }), "offline");
  assert.equal(status({ internet: "ok" }), "no-realtime");
  assert.equal(status({ internet: "unknown" }), "no-realtime");
});

test("un corte corto no cambia la página", () => {
  assert.equal(status({ graceOver: false }), "live");
  assert.equal(status({ graceOver: false, hasOrders: false }), "loading");
});
