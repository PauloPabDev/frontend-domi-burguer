import { test } from "node:test";
import assert from "node:assert/strict";
import {
    businessDay,
    connectionView,
    getLiveStatus,
    isCurrentOrder,
    noticeFor,
    progressPercent,
    splitOrders,
    updatedAgo,
} from "./liveOrderStatus.ts";

test("cada estado interno tiene nombre y frase para el cliente, sin palabras del personal", () => {
    assert.equal(getLiveStatus("preparing").title, "En cocina");
    assert.equal(getLiveStatus("confirmed").title, "En cocina");
    assert.equal(getLiveStatus("dispatched").title, "En camino");
    // facturado es interno: el cliente lo ve como entregado
    assert.equal(getLiveStatus("invoiced").title, "Entregado");
    assert.equal(getLiveStatus("rejected").title, "Pedido cancelado");
    // un estado nuevo del backend no rompe la tarjeta
    assert.equal(getLiveStatus("algo_nuevo").finished, false);
});

test("la barra avanza medio paso mientras el pedido está en curso y se llena al entregar", () => {
    assert.equal(progressPercent(0), 13);
    assert.equal(progressPercent(1), 38);
    assert.equal(progressPercent(3), 88);
    assert.equal(progressPercent(4), 100);
    assert.equal(progressPercent(-1), 0);
});

test("la noche de operación corta a las 4 a. m. de Bogotá, igual que la API", () => {
    // 22 dic 11:30 p. m. en Bogotá = 23 dic 04:30 UTC
    assert.equal(businessDay(new Date("2026-12-23T04:30:00Z")), "2026-12-22");
    // 23 dic 3:59 a. m. en Bogotá sigue siendo la noche del 22
    assert.equal(businessDay(new Date("2026-12-23T08:59:00Z")), "2026-12-22");
    // 23 dic 4:00 a. m. en Bogotá ya es el 23
    assert.equal(businessDay(new Date("2026-12-23T09:00:00Z")), "2026-12-23");
});

test("arriba va lo que sigue en curso y lo terminado esta noche; lo de otros días va abajo", () => {
    const now = new Date("2026-12-23T01:00:00Z"); // 22 dic 8 p. m. en Bogotá
    const orders = [
        { id: "a", status: "delivered", createdAt: "2026-12-18T01:00:00Z" },
        { id: "b", status: "delivered", createdAt: "2026-12-23T00:10:00Z" },
        { id: "c", status: "preparing", createdAt: "2026-12-23T00:40:00Z" },
        { id: "d", status: "deleted", createdAt: "2026-12-23T00:20:00Z" },
    ];
    const { current, past } = splitOrders(orders, now);
    assert.deepEqual(current.map((o) => o.id), ["c", "b"]);
    assert.deepEqual(past.map((o) => o.id), ["a", "d"]);
    assert.equal(isCurrentOrder({ status: "dispatched", createdAt: "2026-12-01T00:00:00Z" }, now), true);
});

test("el aviso dice el pedido y el estado, y no sale si nada cambió para el cliente", () => {
    const n = noticeFor({ status: "preparing", courierAssigned: false }, { status: "dispatched", courierAssigned: true }, 27);
    assert.deepEqual(n, { title: "Pedido #27 · En camino", body: "El domiciliario ya salió hacia tu dirección.", tone: "red", icon: "moto" });
    // confirmed y preparing son lo mismo para el cliente
    assert.equal(noticeFor({ status: "confirmed", courierAssigned: false }, { status: "preparing", courierAssigned: false }, 27), null);
    // la primera foto del pedido no es un cambio
    assert.equal(noticeFor(undefined, { status: "preparing", courierAssigned: false }, 27), null);
});

test("asignar domiciliario avisa sin decir quién, y no después de que salió", () => {
    const n = noticeFor({ status: "ready_for_pickup", courierAssigned: false }, { status: "ready_for_pickup", courierAssigned: true }, 27);
    assert.equal(n?.title, "Pedido #27 · Domiciliario asignado");
    assert.ok(!/[0-9a-f]{20}/i.test(n?.body ?? ""));
    assert.equal(noticeFor({ status: "dispatched", courierAssigned: false }, { status: "dispatched", courierAssigned: true }, 27), null);
});

test("lo que cambió mientras no había conexión sale como un solo aviso", () => {
    const n = noticeFor({ status: "preparing", courierAssigned: false }, { status: "dispatched", courierAssigned: true }, 27, { whileAway: true });
    assert.equal(n?.title, "Mientras no estabas");
    assert.equal(n?.body, "Pedido #27 pasó a En camino.");
});

test("la señal no parpadea en cortes cortos y pasa a sin conexión a los 30 s", () => {
    assert.equal(connectionView(true, null, 0), "live");
    assert.equal(connectionView(false, 1_000, 2_000), "live");
    assert.equal(connectionView(false, 0, 5_000), "reconnecting");
    assert.equal(connectionView(false, 0, 31_000), "offline");
});

test("hace cuánto se actualizó", () => {
    assert.equal(updatedAgo(0, 30_000), "hace un momento");
    assert.equal(updatedAgo(0, 3 * 60_000), "hace 3 min");
    assert.equal(updatedAgo(0, 2 * 60 * 60_000), "hace 2 h");
});
