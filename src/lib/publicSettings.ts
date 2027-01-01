import { withFallback, type PublicSettings } from "@/lib/businessSettings";

const REVALIDATE_SECONDS = 5 * 60;

/**
 * Valores del negocio para páginas que se arman en el servidor (/referidos): así Google también ve el número
 * vigente. Si la API no contesta salen los iniciales, y la página se vuelve a armar en unos minutos.
 */
export async function getPublicSettings(): Promise<PublicSettings> {
  try {
    const response = await fetch(new URL("api/v2/settings/public", process.env.NEXT_PUBLIC_API_URL), {
      next: { revalidate: REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`la API respondió ${response.status}`);
    return withFallback((await response.json()).body);
  } catch (error) {
    console.warn("[configuración] Se usan los valores iniciales:", error instanceof Error ? error.message : error);
    return withFallback(null);
  }
}
