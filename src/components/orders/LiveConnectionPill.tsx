"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { connectionView, LiveConnectionView } from "@/lib/liveOrderStatus";

/** Vuelve a calcular la señal cada segundo mientras no hay conexión, para pasar a "Reconectando" o "Sin conexión" */
export function useConnectionView(connected: boolean, disconnectedSince: number | null): LiveConnectionView {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (connected) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [connected]);
    return connectionView(connected, disconnectedSince, now);
}

const VIEW: Record<LiveConnectionView, { label: string; pill: string; dot: string }> = {
    live: { label: "En vivo", pill: "bg-[#DDF5EF] text-[#0F6B5C]", dot: "bg-[#14A37F]" },
    reconnecting: { label: "Reconectando…", pill: "bg-accent-yellow-20 text-[#6B4E00]", dot: "bg-[#E0A800]" },
    offline: { label: "Sin conexión", pill: "bg-neutral-black-10 text-[#4A4A4A]", dot: "bg-neutral-black-50" },
};

/** Señal de que la página está conectada y el pedido se ve en vivo */
export function LiveConnectionPill({ view, className }: { view: LiveConnectionView; className?: string }) {
    const v = VIEW[view];
    return (
        <span
            role="status"
            className={cn("inline-flex shrink-0 items-center gap-2 rounded-full px-2.5 py-1 text-xs font-bold", v.pill, className)}
        >
            <span className="relative flex h-2 w-2" aria-hidden="true">
                {view === "live" && (
                    <span className={cn("absolute inline-flex h-full w-full rounded-full opacity-60 animate-ping motion-reduce:animate-none", v.dot)} />
                )}
                <span className={cn("relative inline-flex h-2 w-2 rounded-full", v.dot)} />
            </span>
            {v.label}
        </span>
    );
}
