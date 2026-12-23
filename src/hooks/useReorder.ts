"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { buildReorder } from "@/lib/reorder";
import { fetchLiveCatalog } from "@/lib/livePrices";
import { generateCartItemId } from "@/lib/utils";
import { PRODUCTS } from "@/data/products";
import { favoritosData, otrosData, gaseosasData, salsasData, salsasPapasData } from "@/utils/complementSections";
import { useCartStore } from "@/store/cartStore";
import { useAppliedCodeStore } from "@/store/appliedCodeStore";
import { useCheckoutFormStore } from "@/store/checkoutFormStore";
import { useReorderStore } from "@/store/reorderStore";
import { notify } from "@/utils/notify";
import { track } from "@/utils/analytics";
import { Order } from "@/types/orders";

const COMPLEMENT_CATALOG = [...favoritosData, ...otrosData, ...gaseosasData, ...salsasData, ...salsasPapasData];
const PAYMENT_METHODS = new Set(["cash", "bancolombia", "nequi"]);
const MAX_COMMENT = 200;

/**
 * "Volver a pedir": arma el carrito con un pedido anterior (mismos productos, adiciones, dirección,
 * pago y comentario; sin códigos; precios vigentes) y lleva al carrito para confirmar o modificar.
 */
export function useReorder() {
  const router = useRouter();
  const [preparingId, setPreparingId] = useState<string | null>(null);

  const reorder = useCallback(
    async (order: Order & { codes?: string[] | null }) => {
      setPreparingId(order.id);
      try {
        const live = await fetchLiveCatalog();
        const { lines, notices } = buildReorder(order, {
          menu: PRODUCTS,
          catalog: COMPLEMENT_CATALOG,
          prices: live?.prices,
          inactiveIds: live?.inactiveIds,
        });

        if (lines.length === 0) {
          track("reorder_failed", { order_id: order.id, reason: "no_products" });
          notify.error("No pudimos repetir este pedido", "Sus productos ya no están en el menú.");
          return false;
        }

        const cart = useCartStore.getState();
        cart.clearCart();
        lines.forEach((line) => cart.addItem({ ...line, id: generateCartItemId(line.productId) }));

        // Sin códigos: ni el aplicado en el carrito ni un referido pendiente
        useAppliedCodeStore.getState().clearAll();
        try {
          localStorage.removeItem("pendingReferralCode");
        } catch {
          // sin almacenamiento disponible: no hay código pendiente que quitar
        }

        useCheckoutFormStore.getState().setFormData({
          paymentMethod: PAYMENT_METHODS.has(order.paymentMethod) ? order.paymentMethod : "cash",
          comment: (order.comment ?? "").slice(0, MAX_COMMENT),
        });

        useReorderStore.getState().start({
          source: { orderId: order.id, createdAt: order.createdAt },
          notices,
          preferredLocationId: order.locationId ?? null,
        });

        track("reorder_started", {
          order_id: order.id,
          lines: lines.length,
          notices: notices.length,
          live_prices: !!live?.prices,
        });
        router.push("/cart");
        return true;
      } catch (error) {
        console.error("Error al repetir el pedido:", error);
        notify.error("No pudimos repetir este pedido", "Intenta de nuevo en un momento.");
        return false;
      } finally {
        setPreparingId(null);
      }
    },
    [router]
  );

  return { reorder, preparingId };
}
