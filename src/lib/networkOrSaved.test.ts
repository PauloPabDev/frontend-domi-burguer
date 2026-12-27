import { test } from "node:test";
import assert from "node:assert/strict";
import { networkOrSaved } from "./networkOrSaved.ts";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const collect = () => {
  const seen: string[] = [];
  return { seen, onValue: (value: string, source: string) => { seen.push(`${source}:${value}`); } };
};

test("con red solo usa la red", async () => {
  const { seen, onValue } = collect();
  await networkOrSaved({ network: async () => "nuevo", saved: async () => "viejo", onValue, waitMs: 5 });
  await wait(15);
  assert.deepEqual(seen, ["network:nuevo"]);
});

test("si la red falla, entrega lo guardado", async () => {
  const { seen, onValue } = collect();
  await networkOrSaved({ network: async () => { throw new TypeError("sin red"); }, saved: async () => "viejo", onValue });
  assert.deepEqual(seen, ["saved:viejo"]);
});

test("si la red se demora, entrega lo guardado y luego lo nuevo", async () => {
  const { seen, onValue } = collect();
  await networkOrSaved({ network: async () => { await wait(30); return "nuevo"; }, saved: async () => "viejo", onValue, waitMs: 5 });
  assert.deepEqual(seen, ["saved:viejo", "network:nuevo"]);
});

test("si se demora y después falla, lo guardado se entrega una sola vez", async () => {
  const { seen, onValue } = collect();
  await networkOrSaved({ network: async () => { await wait(20); throw new TypeError("sin red"); }, saved: async () => "viejo", onValue, waitMs: 5 });
  assert.deepEqual(seen, ["saved:viejo"]);
});

test("sin permiso no se muestra lo guardado", async () => {
  const { seen, onValue } = collect();
  await assert.rejects(networkOrSaved({
    network: async () => { throw new Error("403"); }, saved: async () => "viejo", isDenied: () => true, onValue,
  }));
  assert.deepEqual(seen, []);
});

test("sin red y sin nada guardado, falla", async () => {
  const { seen, onValue } = collect();
  await assert.rejects(networkOrSaved({ network: async () => { throw new TypeError("sin red"); }, saved: async () => null, onValue }));
  assert.deepEqual(seen, []);
});
