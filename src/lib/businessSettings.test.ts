import { test } from "node:test";
import assert from "node:assert/strict";
import {
  INITIAL_SETTINGS, PUBLIC_IDS, exampleDeliveryPrice, formatSetting, isBigChange, mergeDraft, problemWith, toPayload, whatsappUrl, withFallback,
} from "./businessSettings.ts";

const setting = (id: string) => INITIAL_SETTINGS.find((s) => s.id === id)!;
const initialValues = mergeDraft(INITIAL_SETTINGS, {});

test("sin respuesta de la API valen los de siempre", () => {
  const before = {
    "points.perReferral": 65, "points.receptionDailyLimit": 20, "prizes.pointsRequired": 199,
    "couriers.dailyGoal": 80000, "orders.warnMinutes": 20, "orders.lateMinutes": 35, "contact.whatsapp": 573506186772,
  };
  for (const nothing of [undefined, null, {}, "error", []]) assert.deepEqual(withFallback(nothing), before);
});

test("lo que trae la API manda, y lo que no sirve se completa", () => {
  const values = withFallback({ "points.perReferral": 70, "prizes.pointsRequired": "gratis", "orders.warnMinutes": -1, otra: 3 });
  assert.equal(values["points.perReferral"], 70);
  assert.equal(values["prizes.pointsRequired"], 199);
  assert.equal(values["orders.warnMinutes"], 20);
  assert.deepEqual(Object.keys(values), [...PUBLIC_IDS]);
});

test("cada respaldo pasa su propia validación", () => {
  for (const s of INITIAL_SETTINGS) assert.equal(problemWith(s, s.initial, initialValues), null, s.id);
});

test("explica por qué un valor no sirve", () => {
  assert.equal(problemWith(setting("delivery.minPrice"), null), "Escribe un valor");
  assert.equal(problemWith(setting("delivery.minPrice"), 400000), "Tiene que estar entre $0 y $50.000");
  assert.equal(problemWith(setting("prizes.validDays"), 0), "Tiene que estar entre 1 y 365 días");
  assert.match(problemWith(setting("contact.whatsapp"), 576041234567)!, /celular/);
  assert.match(problemWith(setting("orders.lateMinutes"), 30, { ...initialValues, "orders.warnMinutes": 30 })!, /amarillo/);
});

test("avisa cuando parece un cero de más o de menos", () => {
  assert.ok(isBigChange(4000, 40000));
  assert.ok(isBigChange(4000, 400));
  assert.ok(isBigChange(65, 0));
  assert.ok(!isBigChange(4000, 5000));
  assert.ok(!isBigChange(0, 1000));
  assert.ok(!isBigChange(1, 1));
});

test("a la API van solo los cambios, y volver al inicial va como null", () => {
  assert.deepEqual(
    toPayload(INITIAL_SETTINGS, { "delivery.minPrice": 4500, "delivery.surcharge": 0, "points.rewardProductIds": ["38", "44", "45"] }),
    { "delivery.minPrice": 4500, "delivery.surcharge": null, "points.rewardProductIds": null },
  );
});

test("los ejemplos de domicilio dan lo mismo que la API", () => {
  const price = (meters: number, changes = {}) => exampleDeliveryPrice({ ...initialValues, ...changes }, meters);
  assert.deepEqual([102, 103, 2000, 2001, 3000, 5000].map((m) => price(m)), [0, 4000, 4000, 4500, 5500, 8000]);
  assert.equal(price(1500, { "delivery.minPrice": 5000, "delivery.surcharge": 1000 }), 6000);
  assert.equal(price(1500, { "delivery.pricePerKm": 4000, "delivery.roundingStep": 2000 }), 8000);
  assert.equal(price(1500, { "delivery.minPrice": null }), null);
});

test("escribe cada valor con su unidad", () => {
  assert.equal(formatSetting(setting("delivery.baseFare"), 1500), "$1.500");
  assert.equal(formatSetting(setting("prizes.validDays"), 30), "30 días");
  assert.equal(formatSetting(setting("prizes.validDays"), 1), "1 día");
  assert.equal(formatSetting(setting("contact.whatsapp"), 573506186772), "350 618 6772");
  assert.equal(whatsappUrl(573506186772, "¡Hola! tú"), "https://wa.me/573506186772?text=%C2%A1Hola!%20t%C3%BA");
});
