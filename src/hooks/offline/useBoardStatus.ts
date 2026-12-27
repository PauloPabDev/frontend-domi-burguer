import { useEffect, useState } from 'react';
import { getBoardStatus, type BoardSignals, type BoardStatus } from '@/lib/boardStatus';
import { hasInternet } from '@/utils/hasInternet';
import { useOnLine } from './useOnLine';

/** Cuánto dura un corte antes de avisar */
const GRACE_MS = 3000;
const FIRST_PROBE_MS = 500;
const PROBE_EVERY_MS = 10_000;

export function useBoardStatus({ live, hasOrders, socketConnected }: Pick<BoardSignals, 'live' | 'hasOrders' | 'socketConnected'>): BoardStatus {
  const onLine = useOnLine();
  const [graceOver, setGraceOver] = useState(false);
  const [internet, setInternet] = useState<BoardSignals['internet']>('unknown');

  useEffect(() => {
    if (live && onLine) {
      setGraceOver(false);
      return;
    }
    // Sin red se avisa de una vez; y si vuelve la red, se sigue avisando hasta tener las órdenes al día
    if (!onLine) {
      setGraceOver(true);
      return;
    }
    const timer = setTimeout(() => setGraceOver(true), GRACE_MS);
    return () => clearTimeout(timer);
  }, [live, onLine]);

  // Mientras el tiempo real esté caído, se comprueba si es el internet o es el servidor
  const probing = !live && !socketConnected && onLine;
  useEffect(() => {
    if (!probing) {
      setInternet('unknown');
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const probe = async () => {
      const ok = await hasInternet();
      if (cancelled) return;
      setInternet(ok ? 'ok' : 'down');
      timer = setTimeout(probe, PROBE_EVERY_MS);
    };
    timer = setTimeout(probe, FIRST_PROBE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [probing]);

  return getBoardStatus({ live, hasOrders, socketConnected, onLine, internet, graceOver });
}
