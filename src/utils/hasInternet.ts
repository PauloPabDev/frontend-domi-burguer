const PROBE_TIMEOUT_MS = 2500;

/**
 * Comprueba si hay internet de verdad pidiéndole las cabeceras de un archivo chico a nuestro sitio.
 * Con HEAD el service worker no responde desde su caché. Sirve cuando navigator.onLine dice que sí
 * pero la señal no pasa datos, y para saber si lo caído es el internet o el servidor de pedidos.
 */
export async function hasInternet(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    await fetch('/robots.txt', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
    return true;
  } catch {
    return false;
  }
}
