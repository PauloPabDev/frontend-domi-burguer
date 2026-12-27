import { useEffect, useState } from 'react';

const RETRY_MS = 15_000;

/**
 * Número que cambia cuando conviene volver a pedir un dato que falló: al volver la red y, si no es
 * `onlyOnline`, también cada 15 s. Va en las dependencias del efecto que pide el dato.
 */
export function useRetryTick(failed: boolean, { onlyOnline = false }: { onlyOnline?: boolean } = {}): number {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!failed) return;
    const retry = () => setTick((n) => n + 1);
    window.addEventListener('online', retry);
    const timer = onlyOnline ? undefined : setInterval(retry, RETRY_MS);
    return () => {
      window.removeEventListener('online', retry);
      clearInterval(timer);
    };
  }, [failed, onlyOnline]);

  return tick;
}
