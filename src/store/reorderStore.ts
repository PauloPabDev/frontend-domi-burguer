import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { ReorderNotice } from "@/lib/reorder";

// Datos de "Volver a pedir" mientras el cliente revisa el carrito: de qué pedido viene, qué cambió
// y qué dirección usar. Vive en sessionStorage: sobrevive a recargar la página, no a cerrar la pestaña.
export type ReorderCartNotice = ReorderNotice | { kind: "address_missing" };

interface ReorderSource {
  orderId: string;
  createdAt: string;
}

interface ReorderStore {
  source: ReorderSource | null;
  notices: ReorderCartNotice[];
  /** Dirección (location) del pedido; el checkout la elige antes que la favorita */
  preferredLocationId: string | null;

  start: (data: { source: ReorderSource; notices: ReorderCartNotice[]; preferredLocationId: string | null }) => void;
  addNotice: (notice: ReorderCartNotice) => void;
  clearPreferredLocation: () => void;
  clear: () => void;
}

export const useReorderStore = create<ReorderStore>()(
  persist(
    (set) => ({
      source: null,
      notices: [],
      preferredLocationId: null,

      start: ({ source, notices, preferredLocationId }) => set({ source, notices, preferredLocationId }),
      addNotice: (notice) => set((state) => ({ notices: [...state.notices, notice] })),
      clearPreferredLocation: () => set({ preferredLocationId: null }),
      clear: () => set({ source: null, notices: [], preferredLocationId: null }),
    }),
    {
      name: "reorder-v1",
      storage: createJSONStorage(() => sessionStorage),
    }
  )
);
