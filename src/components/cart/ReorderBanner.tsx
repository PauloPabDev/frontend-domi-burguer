"use client";

import { RotateCcw, X } from "lucide-react";
import { useCartStore } from "@/store/cartStore";
import { useReorderStore, ReorderCartNotice } from "@/store/reorderStore";
import { formatCOP } from "@/components/ui/OrderItemsList";
import { formatDateTime } from "@/lib/dates";

const describe = (notice: ReorderCartNotice): string => {
  switch (notice.kind) {
    case "price_changed":
      return notice.after > notice.before
        ? `${notice.name} subió de ${formatCOP(notice.before)} a ${formatCOP(notice.after)}`
        : `${notice.name} bajó de ${formatCOP(notice.before)} a ${formatCOP(notice.after)}`;
    case "product_removed":
      return `Ya no tenemos ${notice.name}, lo quitamos`;
    case "complement_removed":
      return `La adición ${notice.name} ya no está, la quitamos`;
    case "gift_removed":
      return `${notice.name} fue un regalo de un código y no se repite`;
    case "code_removed":
      return `El código ${notice.code} no se repite`;
    case "address_missing":
      return "La dirección de ese pedido ya no está guardada, elige una";
  }
};

/** true cuando el carrito viene de "Volver a pedir" y todavía tiene productos */
export const useReorderBannerVisible = () => {
  const hasSource = useReorderStore((state) => state.source !== null);
  const hasItems = useCartStore((state) => state.items.length > 0);
  return hasSource && hasItems;
};

/** Aviso arriba del carrito cuando viene de "Volver a pedir": de qué pedido es y qué cambió. */
export function ReorderBanner() {
  const source = useReorderStore((state) => state.source);
  const notices = useReorderStore((state) => state.notices);
  const clear = useReorderStore((state) => state.clear);
  const visible = useReorderBannerVisible();

  if (!source || !visible) return null;

  return (
    <div className="w-full max-w-[1040px] mx-auto px-4 mt-8 lg:mt-[130px]">
      <div
        role="status"
        className={`rounded-2xl border p-4 flex gap-3 items-start ${notices.length > 0 ? "bg-accent-yellow-20 border-accent-yellow-60" : "bg-green-50 border-green-300"}`}
      >
        <RotateCcw className="w-5 h-5 mt-0.5 shrink-0 text-neutral-black-80" aria-hidden />
        <div className="flex-1 flex flex-col gap-1">
          <p className="body-font font-bold">
            Repetimos tu pedido del {formatDateTime(source.createdAt)}. Revisa y confirma.
          </p>
          {notices.length > 0 && (
            <ul className="body-font text-sm list-disc pl-5">
              {notices.map((notice, index) => (
                <li key={index}>{describe(notice)}</li>
              ))}
            </ul>
          )}
        </div>
        <button
          type="button"
          onClick={clear}
          aria-label="Cerrar aviso"
          className="shrink-0 rounded-full p-2 -m-2 hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-primary-red"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
