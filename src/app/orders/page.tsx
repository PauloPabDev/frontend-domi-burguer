"use client";

import { Button } from "@/components/ui/button";
import { useOrders } from "@/hooks/useOrders";
import { useAuth } from "@/contexts/AuthContext";
import { Package } from "lucide-react";
import { OrderHistoryCard } from "@/components/orders/OrderHistoryCard";
import { LiveOrderCard } from "@/components/orders/LiveOrderCard";
import { splitOrders } from "@/lib/liveOrderStatus";
import { OrdersSkeleton } from "./OrdersSkeleton";
import { useRouter } from "next/navigation";

export default function OrdersPage() {
    const { orders, loading, error } = useOrders();
    const { user } = useAuth();
    const router = useRouter();

    if (!user) {
        return (
            <div className="min-h-screen flex items-center justify-center mt-8 lg:mt-[130px] px-4">
                <div className="w-full max-w-md text-center flex flex-col items-center gap-4">
                    <h1>Inicia sesión</h1>
                    <p className="body-font text-neutral-black-50">
                        Debes iniciar sesión para ver tus pedidos
                    </p>
                    <Button variant="primary" onClick={() => router.push('/login')} fullWidth>
                        Iniciar sesión
                    </Button>
                </div>
            </div>
        );
    }

    if (loading) {
        return <OrdersSkeleton />;
    }

    if (error) {
        return (
            <div className="min-h-screen flex items-center justify-center mt-8 lg:mt-[130px] px-4">
                <div className="w-full max-w-md text-center flex flex-col items-center gap-4">
                    <h1 className="text-primary-red">Error</h1>
                    <p className="body-font text-neutral-black-50">{error}</p>
                    <Button variant="primary" onClick={() => window.location.reload()} fullWidth>
                        Reintentar
                    </Button>
                </div>
            </div>
        );
    }

    if (orders.length === 0) {
        return (
            <div className="min-h-screen mt-8 lg:mt-[130px] px-4">
                <div className="max-w-md mx-auto py-16 text-center flex flex-col items-center gap-4">
                    <Package className="w-16 h-16 text-neutral-black-30" />
                    <h1>Aún no tienes pedidos</h1>
                    <p className="body-font text-neutral-black-50">
                        Cuando hagas tu primer pedido, aparecerá aquí con todo el detalle.
                    </p>
                    <Button variant="primary" onClick={() => router.push('/')} className="w-full max-w-xs">
                        Hacer un pedido
                    </Button>
                </div>
            </div>
        );
    }

    const { current, past } = splitOrders(orders);

    return (
        <div className="min-h-screen mt-8 lg:mt-[130px] mb-[100px] px-4">
            <div className="max-w-[560px] mx-auto flex flex-col gap-3 py-8">
                <h1 className="mb-2">MIS PEDIDOS</h1>

                {/* El pedido de hoy va arriba, grande y en vivo; los anteriores, pequeños debajo */}
                {current.map((order) => (
                    <LiveOrderCard key={order.id} order={order} />
                ))}

                {current.length > 0 && past.length > 0 && (
                    <p className="mt-4 text-xs font-extrabold tracking-wide text-[#6B6B6B]">PEDIDOS ANTERIORES</p>
                )}

                {past.map((order) => (
                    <OrderHistoryCard key={order.id} order={order} />
                ))}
            </div>
        </div>
    );
}
