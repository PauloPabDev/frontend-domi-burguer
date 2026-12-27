import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createOrderSearcher, isMissingData, matchOrder, newHiddenIds, takeBaseline, type SearchableOrder,
} from "./orderSearch.ts";

const orders: (SearchableOrder & { kitchenId?: string })[] = [
  { id: "a", client: { name: "José Andrés Pérez", phone: "+573000004417" }, location: { address: "Carrera 72 # 98-15", floor: "Apto 201" } },
  { id: "b", user: { name: "Valentina Gómez", phone: "+573010002286" }, deliveryAddress: { address: "Calle 104B #74-32" } },
  { id: "c", client: { name: "Hernán Zapata", phone: "3120009061" }, location: { address: "Cra. 45 B No. 80 - 12", floor: "Piso 2" } },
  { id: "d", client: { name: "Cesar Villa", phone: "+573000000720" }, location: { address: "Diagonal 85 # 72-40", floor: "Int 301" } },
];
const ids = (query: string, list = orders) => list.filter((o) => matchOrder(o, query)).map((o) => o.id).join("");

const cases: Record<string, [string, string][]> = {
  "por nombre, sin tildes ni mayúsculas y en cualquier orden": [
    ["perez", "a"], ["PÉREZ jose", "a"], ["  gómez ", "b"], ["ce", "d"], ["xyz", ""],
  ],
  "con letras que suenan igual": [
    ["peres", "a"], ["gomes", "b"], ["balentina", "b"], ["ernan", "c"], ["sapata", "c"], ["viya", "d"],
  ],
  "por teléfono: completo, con +57, con espacios o los últimos números": [
    ["4417", "a"], ["3000004417", "a"], ["+57 300 000 4417", "a"], ["573000004417", "a"], ["57 300 000 44", "a"],
    ["300-000-44", "a"], ["(301) 000", "b"], ["+57 301", "b"], ["+57 999", ""],
  ],
  "escribiendo el indicativo todavía no esconde nada": [["+", "abcd"], ["+5", "abcd"], ["+57", "abcd"]],
  "por dirección, escrita de distintas formas": [
    ["cra 72", "a"], ["Kra72", "a"], ["k 72 no 98", "a"], ["carrera 72 #98-15", "a"], ["carr", "ac"],
    ["cl 104", "b"], ["calle 104 b", "b"], ["calle 104b 74", "b"], ["cra 45b", "c"], ["carrera 45 # 80", "c"],
    ["45b 80", "c"], ["dg 85", "d"], ["72", "ad"], ["piso 2", "c"], ["int 301", "d"],
  ],
  "no mezcla la vía con otro número de la dirección": [["cra 80", ""], ["calle 72", ""], ["cra 85", ""]],
  "nombre y dirección a la vez": [["perez 98", "a"], ["perez 4417", "a"], ["perez 104", ""]],
  "vacío o solo signos: no filtra": [["", "abcd"], ["   ", "abcd"], ["#", "abcd"]],
};
for (const [name, list] of Object.entries(cases)) {
  test(name, () => {
    for (const [query, expected] of list) assert.equal(ids(query), expected, `«${query}»`);
  });
}

test("resalta el texto original, con tildes y abreviaturas", () => {
  const cut = (text: string, ranges: readonly (readonly [number, number])[]) => ranges.map(([a, b]) => text.slice(a, b));
  assert.deepEqual(cut("José Andrés Pérez", matchOrder(orders[0], "per")!.name), ["Pér"]);
  assert.deepEqual(cut("Valentina Gómez", matchOrder(orders[1], "gomes")!.name), ["Gómez"]);
  assert.deepEqual(cut("Carrera 72 # 98-15", matchOrder(orders[0], "kra 72 98")!.address), ["Carrera 72", "98"]);
  assert.deepEqual(cut("Cra. 45 B No. 80 - 12", matchOrder(orders[2], "cra 45b")!.address), ["Cra. 45 B"]);
  assert.deepEqual(cut("3000004417", matchOrder(orders[0], "4417")!.phone), ["4417"]);
  // Un emoji en el nombre no corre las posiciones
  const emoji = { id: "e", client: { name: "🍔 Ana Ruiz" } };
  assert.deepEqual(cut("🍔 Ana Ruiz", matchOrder(emoji, "ruiz")!.name), ["Ruiz"]);
});

test("un pedido sin cliente ni dirección no rompe la búsqueda", () => {
  assert.equal(matchOrder({ id: "x" }, "perez"), null);
  assert.equal(matchOrder({ id: "x" }, "4417"), null);
  assert.equal(isMissingData({ id: "x", clientId: "1" }), true);
  assert.equal(isMissingData({ id: "x", clientId: "1", userId: "2", client: { name: "Ana" } }), false);
  assert.equal(isMissingData({ id: "x", locationId: "1" }), true);
});

test("conserva las referencias que no cambian, para no volver a pintar cards", () => {
  const search = createOrderSearcher();
  const first = search(orders, "72");
  assert.equal(first.size, 2);
  assert.equal(search(orders, "72 "), first, "misma búsqueda: el mismo Map");
  assert.equal(search([...orders], "72"), first, "otra lista con los mismos pedidos: el mismo Map");

  // Llega un cambio de un solo pedido (nuevo objeto, mismos datos): su resultado sigue igual
  assert.equal(search(orders.map((o) => (o.id === "a" ? { ...o } : o)), "72"), first);

  const narrower = search(orders, "72 4");
  assert.deepEqual([...narrower.keys()], ["d"]);
  // Cambia el nombre de un pedido: solo se renueva el resultado de ese
  const ana = { id: "z", client: { name: "Ana Pérez" } };
  const before = search([orders[0], ana], "perez");
  const after = search([orders[0], { ...ana, client: { name: "Ana María Pérez" } }], "perez");
  assert.equal(after.get("a"), before.get("a"));
  assert.notEqual(after.get("z"), before.get("z"));
  assert.equal(search(orders, "nadie").size, 0);
});

test("cuenta los pedidos nuevos que el filtro esconde", () => {
  const search = createOrderSearcher();
  const board = orders.map((o) => ({ ...o, kitchenId: "k1" }));
  const baseline = takeBaseline(board);
  const hidden = { id: "n1", client: { name: "Tatiana" }, kitchenId: "k1" };
  const matching = { id: "n2", client: { name: "Yolanda Pérez" }, kitchenId: "k1" };
  const noKitchen = { id: "n3", client: { name: "Jairo" } };
  const otherKitchen = { id: "n4", client: { name: "Natalia" }, kitchenId: "k2" };
  const all = [...board, hidden, matching, noKitchen, otherKitchen];
  assert.deepEqual(newHiddenIds(board, search(board, "perez"), baseline), []);
  assert.deepEqual(newHiddenIds(all, search(all, "perez"), baseline), ["n1", "n3"]);
  // Tablero vacío al empezar: todo lo que entre es nuevo
  assert.deepEqual(newHiddenIds([hidden], search([hidden], "perez"), takeBaseline([])), ["n1"]);
});
