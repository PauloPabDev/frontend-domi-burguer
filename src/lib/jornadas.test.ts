import { test } from "node:test";
import assert from "node:assert/strict";
import {
  jornadaOf, jornadaStart, jornadaEnd, addDays, pickDay, isMadrugada, inHours,
  minutesIntoJornada, monthGrid, formatJornada, formatRange,
} from "./jornadas.ts";

test("un pedido de las 12:40 a. m. es de la jornada anterior", () => {
  // 12:40 a. m. del 23 dic en Bogotá = 05:40 UTC
  assert.equal(jornadaOf(new Date("2026-12-23T05:40:00Z")), "2026-12-22");
  assert.equal(isMadrugada(new Date("2026-12-23T05:40:00Z")), true);
});

test("a las 4:00 a. m. empieza la jornada nueva", () => {
  assert.equal(jornadaOf(new Date("2026-12-23T08:59:59Z")), "2026-12-22");
  assert.equal(jornadaOf(new Date("2026-12-23T09:00:00Z")), "2026-12-23");
});

test("una tarde normal no es madrugada", () => {
  assert.equal(isMadrugada(new Date("2026-12-22T23:00:00Z")), false); // 6:00 p. m.
  assert.equal(minutesIntoJornada(new Date("2026-12-22T23:00:00Z")), 14 * 60);
});

test("inicio y fin de la jornada en UTC", () => {
  assert.equal(jornadaStart("2026-12-22").toISOString(), "2026-12-22T09:00:00.000Z");
  assert.equal(jornadaEnd("2026-12-22").toISOString(), "2026-12-23T08:59:59.999Z");
});

test("sumar días cruza el mes y el año", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-12-01", -1), "2026-11-30");
});

test("tocar el calendario arma el rango", () => {
  let r = pickDay({ from: "2026-12-23", to: "2026-12-23" }, "2026-12-19");
  assert.deepEqual(r, { from: "2026-12-19", to: null });
  r = pickDay(r, "2026-12-22");
  assert.deepEqual(r, { from: "2026-12-19", to: "2026-12-22" });
  r = pickDay({ from: "2026-12-19", to: null }, "2026-12-17");
  assert.deepEqual(r, { from: "2026-12-17", to: null });
  r = pickDay({ from: "2026-12-19", to: null }, "2026-12-19");
  assert.deepEqual(r, { from: "2026-12-19", to: "2026-12-19" });
});

test("las horas elegidas cuentan dentro de la jornada", () => {
  const unaAm = new Date("2026-12-23T06:00:00Z"); // 1:00 a. m.
  assert.equal(inHours(unaAm, 14 * 60, null), true);
  assert.equal(inHours(unaAm, 14 * 60, 21 * 60), false);
  assert.equal(inHours(new Date("2026-12-22T22:00:00Z"), 14 * 60, null), false); // 5:00 p. m.
});

test("diciembre de 2026 empieza en martes", () => {
  const g = monthGrid(2026, 12);
  assert.equal(g[0], null);
  assert.equal(g[1], "2026-12-01");
  assert.equal(g.length % 7, 0);
  assert.equal(g.filter(Boolean).length, 31);
});

test("nombres cortos de las jornadas", () => {
  assert.match(formatJornada("2026-12-22"), /^mar 22 dic$/);
  assert.match(formatRange({ from: "2026-12-19", to: "2026-12-22" }), /^sáb 19 dic a mar 22 dic$/);
  assert.match(formatRange({ from: "2026-12-19", to: null }), /^sáb 19 dic$/);
});
