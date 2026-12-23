import { getApiUrl } from "@/utils/apiUrl";
import { PriceList, pricesFromProducts } from "@/lib/cartPrices";
import { inactiveIdsFromProducts } from "@/lib/reorder";

/** Precios vigentes en la API (ruta pública). null si la API no responde a tiempo. */
export async function fetchLivePrices(timeoutMs = 5000): Promise<PriceList | null> {
  try {
    const base = getApiUrl();
    if (!base) return null;
    const response = await fetch(new URL("api/v2/products?page=1&limit=500", base), {
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const { body } = await response.json();
    return pricesFromProducts(body);
  } catch {
    return null;
  }
}

export interface LiveCatalog {
  prices: PriceList | null;
  inactiveIds: string[];
}

/** Precios vigentes y productos inactivos (para "Volver a pedir"). null si la API no responde a tiempo. */
export async function fetchLiveCatalog(timeoutMs = 5000): Promise<LiveCatalog | null> {
  try {
    const base = getApiUrl();
    if (!base) return null;
    const response = await fetch(new URL("api/v2/products?page=1&limit=500", base), {
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const { body } = await response.json();
    return { prices: pricesFromProducts(body), inactiveIds: inactiveIdsFromProducts(body) };
  } catch {
    return null;
  }
}
