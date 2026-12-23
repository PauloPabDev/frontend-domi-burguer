"use client";

import { Check } from "lucide-react";
import { Order, OrderStatus } from "@/types/orders";
import { formatTime } from "@/lib/dates";
import { LiveOrderHero } from "@/components/orders/LiveOrderHero";
import { LiveConnectionPill } from "@/components/orders/LiveConnectionPill";
import { useLiveOrder } from "@/components/orders/LiveOrderCard";

interface OrderStatusBannerProps {
    /** Con el pedido, el estado se ve en vivo; solo con el estado, queda fijo (vista de diseño) */
    order?: Order;
    status?: OrderStatus;
}

function LiveBanner({ order }: { order: Order }) {
    const { status, courierAssigned, finished, view } = useLiveOrder(order);
    const number = order.dailyOrderNumber ?? order.orderNumber;
    return (
        <div className="flex flex-col overflow-hidden rounded-[16px] bg-white shadow-sm">
            <LiveOrderHero
                status={status}
                heading={`PEDIDO #${number} · ${formatTime(order.createdAt)}`}
                aside={view ? <LiveConnectionPill view={view} /> : undefined}
                animated={view === "live"}
            />
            {courierAssigned && !finished && (
                <span className="m-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-accent-yellow-20 px-2.5 py-1 text-[11px] font-extrabold text-[#6B4E00]">
                    <Check className="h-3.5 w-3.5" strokeWidth={2.6} aria-hidden="true" />
                    Domiciliario asignado
                </span>
            )}
        </div>
    );
}

export function OrderStatusBanner({ order, status }: OrderStatusBannerProps) {
    if (order) return <LiveBanner order={order} />;
    return (
        <div className="overflow-hidden rounded-[16px]">
            <LiveOrderHero status={status ?? "fresh"} heading="ESTADO DEL PEDIDO" animated={false} />
        </div>
    );
}
