import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { PublicSettingId, PublicSettings, withFallback } from "@/lib/businessSettings";
import { SettingsService } from "@/services/settingsService";

interface BusinessSettingsStore {
  values: PublicSettings;
}

/**
 * Valores del negocio que usan las pantallas. Orden: lo que diga la API, si no contesta lo último que dijo en
 * este equipo (queda en localStorage) y, si nunca ha contestado, los iniciales de `lib/businessSettings`.
 */
export const useBusinessSettingsStore = create<BusinessSettingsStore>()(
  persist(
    () => ({ values: withFallback(null) }),
    {
      name: "business-settings-v1",
      storage: createJSONStorage(() => localStorage),
      // lo guardado puede ser de otra versión del sitio, con más o menos valores
      merge: (saved) => ({ values: withFallback((saved as BusinessSettingsStore | undefined)?.values) }),
    },
  ),
);

export const useBusinessSetting = (id: PublicSettingId): number => useBusinessSettingsStore((state) => state.values[id]);

/** Trae los de la API. Lanza si no contesta: lo que había se queda como estaba */
export async function refreshBusinessSettings() {
  const values = await SettingsService.getPublic();
  if (!values) throw new Error("La API no mandó la configuración");
  useBusinessSettingsStore.setState({ values: withFallback(values) });
}
