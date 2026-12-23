"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, RefreshCw } from "lucide-react";
import { formatCOP } from "@/components/ui/OrderItemsList";
import { useClientSocket } from "@/contexts/ClientSocketContext";
import { formatTime } from "@/lib/dates";
import { getLiveStatus, updatedAgo } from "@/lib/liveOrderStatus";
import { Order } from "@/types/orders";
import { PAYMENT_LABELS } from "@/types/worker";
import { OrderWhatsAppHelp } from "@/app/orders/[id]/OrderWhatsAppHelp";
import { LiveConnectionPill, useConnectionView } from "./LiveConnectionPill";
import { LiveOrderHero } from "./LiveOrderHero";

// La API manda si el pedido tiene domiciliario; al cliente solo se le dice sí o no, nunca quién
type OrderWithCourier = Order & { assignedCourierUserId?: string | null };

const paymentLine = (method: string) => (method === "cash" ? "Efectivo al recibir" : PAYMENT_LABELS[method] ?? method);

/** Se refresca cada 30 s para que "Actualizado hace…" no se quede quieto */
function useMinuteClock() {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(timer);
    }, []);
    return now;
}

/** Hook compartido por la tarjeta de Mis pedidos y el detalle: el pedido con lo último que llegó en vivo */
export function useLiveOrder(order: OrderWithCourier) {
    const { liveOrders, watchOrders, refreshOrder } = useClientSocket();

    useEffect(() => {
        watchOrders([order]);
    }, [order, watchOrders]);

    const live = liveOrders[order.id];
    const status = live?.status ?? order.status;
    const courierAssigned = live?.courierAssigned ?? !!order.assignedCourierUserId;
    const view = useConnectionView(live?.connected ?? false, live ? live.disconnectedSince : null);
    const finished = getLiveStatus(status).finished;

    return {
        status,
        courierAssigned,
        finished,
        // un pedido terminado ya no se escucha: no tiene sentido mostrar la señal
        view: finished || !live ? null : view,
        updatedAt: live?.updatedAt ?? null,
        refresh: () => refreshOrder(order.id),
    };
}

/** El pedido de hoy, grande y en vivo, arriba de Mis pedidos */
export function LiveOrderCard({ order }: { order: OrderWithCourier }) {
    const { status, courierAssigned, finished, view, updatedAt, refresh } = useLiveOrder(order);
    const now = useMinuteClock();
    const [refreshing, setRefreshing] = useState(false);
    const number = order.dailyOrderNumber ?? order.orderNumber;
    const units = order.orderItems.reduce((sum, item) => sum + (item.quantity || 1), 0);

    const onRefresh = async () => {
        setRefreshing(true);
        await refresh();
        setRefreshing(false);
    };

    return (
        <article className="w-full overflow-hidden rounded-[20px] bg-white shadow-sm" aria-label={`Pedido número ${number}`}>
            <LiveOrderHero
                status={status}
                heading={`PEDIDO DE HOY · #${number}`}
                aside={view ? <LiveConnectionPill view={view} /> : <span>{formatTime(order.createdAt)}</span>}
                animated={view === "live"}
            />

            <div className="flex flex-col gap-3 px-4 pb-4 pt-3">
                <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#6B6B6B]">Pedido a las {formatTime(order.createdAt)}</span>
                    {courierAssigned && !finished && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-yellow-20 px-2.5 py-1 text-[11px] font-extrabold text-[#6B4E00]">
                            <Check className="h-3.5 w-3.5" strokeWidth={2.6} aria-hidden="true" />
                            Domiciliario asignado
                        </span>
                    )}
                </div>

                {view && view !== "live" && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-neutral-black-20 bg-neutral-black-3 px-3 py-2">
                        <span className="text-[11px] leading-[15px] text-[#5E5E5E]">
                            {view === "reconnecting"
                                ? "Estamos reconectando. Te mostramos lo último que sabemos."
                                : "Sin conexión. Esto es lo último que sabemos de tu pedido."}
                        </span>
                        <button
                            type="button"
                            onClick={onRefresh}
                            disabled={refreshing}
                            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-neutral-black-90 px-3 text-[11px] font-extrabold text-white disabled:opacity-60"
                        >
                            <RefreshCw className={refreshing ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} aria-hidden="true" />
                            Actualizar
                        </button>
                    </div>
                )}

                {updatedAt && !finished && (
                    <span className="text-[11px] text-[#6B6B6B]">Actualizado {updatedAgo(updatedAt, now)}</span>
                )}

                <div className="h-px bg-neutral-black-10" />

                <ul className="flex flex-col gap-1.5 text-[13px] text-neutral-black-90">
                    {order.orderItems.map((item, index) => (
                        <li key={`${item.id}-${index}`} className="flex flex-col">
                            <span>
                                <b>{item.quantity || 1}×</b> {item.name ?? "Producto"}
                            </span>
                            {item.complements?.map((c, i) => (
                                <span key={`${c.id}-${i}`} className="pl-5 text-[11px] text-[#6B6B6B]">
                                    + {c.quantity > 1 ? `${c.quantity}× ` : ""}{c.name ?? "Adición"}
                                </span>
                            ))}
                        </li>
                    ))}
                </ul>

                <div className="flex items-end justify-between gap-3">
                    <div className="flex flex-col text-xs text-[#5E5E5E]">
                        <span>{units} {units === 1 ? "producto" : "productos"} · {paymentLine(order.paymentMethod)}</span>
                        {order.deliveryAddress?.name && <span>Entrega en {order.deliveryAddress.name}</span>}
                    </div>
                    <div className="flex flex-col items-end leading-tight">
                        <span className="text-xs text-[#6B6B6B]">Total</span>
                        <span className="text-[18px] font-extrabold text-neutral-black-90">{formatCOP(order.totalPrice ?? 0)}</span>
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-black-10 pt-3">
                    <OrderWhatsAppHelp orderNumber={String(number)} />
                    <Link
                        href={`/orders/${order.id}`}
                        className="inline-flex min-h-11 items-center gap-1 text-[13px] font-extrabold text-primary-red-100"
                    >
                        Ver detalle
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                </div>
            </div>
        </article>
    );
}
