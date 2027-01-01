"use client";

import { useEffect } from "react";
import { refreshBusinessSettings } from "@/store/businessSettingsStore";

// Cocina y recepción dejan la pantalla abierta toda la noche: un cambio les llega sin recargar
const REFRESH_MS = 5 * 60_000;

/** Mantiene al día los valores del negocio (puntos, meta, WhatsApp): al abrir, cada 5 min y al volver a la app o a la red */
export function BusinessSettingsSync() {
    useEffect(() => {
        let last = 0;
        const refresh = () => {
            if (document.visibilityState === "hidden") return;
            last = Date.now();
            // sin respuesta siguen los últimos conocidos; el próximo intento es en unos minutos o al volver la red
            refreshBusinessSettings().catch(() => {});
        };
        const onVisible = () => {
            if (Date.now() - last >= REFRESH_MS) refresh();
        };

        refresh();
        const timer = setInterval(refresh, REFRESH_MS);
        window.addEventListener("online", refresh);
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            clearInterval(timer);
            window.removeEventListener("online", refresh);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, []);

    return null;
}
