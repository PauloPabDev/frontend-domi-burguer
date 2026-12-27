import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRetryTick } from '@/hooks/offline/useRetryTick';
import { networkOrSaved } from '@/lib/networkOrSaved';
import type { BoardRole } from '@/lib/offlineBoard';
import { loadHistory, saveHistory, type HistorySpan } from '@/lib/offlineStore';
import { fetchHistory } from '@/services/historyService';
import type { WorkerOrder } from '@/types/worker';
import { isAccessDenied, isNetworkError } from '@/utils/httpError';

interface HistoryView {
  orders: WorkerOrder[];
  /** El tramo que se está viendo */
  span: HistorySpan;
  /** 'saved': salió de este equipo, porque no hubo internet o el servidor no contestó */
  source: 'server' | 'saved';
  /** Con lo guardado: hasta cuándo se sabe que está completo; null si puede faltar algún pedido */
  syncedAt: number | null;
}

const NO_ORDERS: WorkerOrder[] = [];

/**
 * Historial de pedidos de un trabajador. Se pide a la API y se guarda; sin internet se muestra lo
 * guardado y, al volver, se cambia solo por el de ahora.
 * `spans[0]` es lo que se pide. Los demás tramos se buscan en el equipo si de ese no hay nada.
 */
export function useHistory(role: BoardRole, kitchenId: string | null, spans: HistorySpan[] | null) {
  const { user, savedUid } = useAuth();
  const uid = user?.uid ?? savedUid;
  const [view, setView] = useState<HistoryView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Se quedó sin internet: se vuelve a pedir solo
  const [stale, setStale] = useState(false);
  const retryTick = useRetryTick(stale);
  // Solo cuenta la última consulta: si se cambian las fechas rápido, una respuesta vieja no pisa a la nueva
  const lastRequest = useRef(0);

  const spansRef = useRef(spans);
  spansRef.current = spans;
  const query = spans?.length ? [role, kitchenId, spans[0].from, spans[0].to].join('|') : null;
  const shownQuery = useRef<string | null>(null);

  const load = useCallback(async ({ force = false } = {}) => {
    const wanted = spansRef.current;
    if (!uid || !query || !wanted) return;
    const requestId = ++lastRequest.current;
    const current = () => requestId === lastRequest.current;
    const owner = { uid, role, kitchenId };
    // Ya se ve algo de esta misma consulta: se refresca por detrás, sin tapar la lista
    const quiet = !force && shownQuery.current === query;
    if (!quiet) setLoading(true);

    try {
      await networkOrSaved<HistoryView>({
        network: async () => {
          if (!user) throw new TypeError('Sin sesión confirmada todavía');
          const token = await user.getIdToken();
          const askedAt = Date.now();
          const orders = await fetchHistory(owner, wanted[0], token);
          void saveHistory(owner, wanted[0], orders, askedAt);
          return { orders, span: wanted[0], source: 'server', syncedAt: askedAt };
        },
        saved: async () => {
          if (quiet) return null;
          for (const span of wanted) {
            const saved = await loadHistory(owner, span);
            if (saved) return { ...saved, span, source: 'saved' };
          }
          return null;
        },
        isDenied: isAccessDenied,
        onValue: (value) => {
          if (!current()) return;
          shownQuery.current = query;
          setView(value);
          setError(null);
          setStale(value.source === 'saved');
          setLoading(false);
        },
      });
    } catch (err) {
      if (!current() || quiet) return;
      const offline = isNetworkError(err);
      setStale(offline);
      setView(null);
      shownQuery.current = null;
      setError(
        offline
          ? 'Este historial no está guardado en este equipo. Aparecerá apenas vuelva la conexión.'
          : err instanceof Error ? err.message : 'Error al cargar el historial',
      );
      setLoading(false);
    }
  }, [uid, user, role, kitchenId, query]);

  useEffect(() => {
    void load();
  }, [load, retryTick]);

  const refetch = useCallback(() => load({ force: true }), [load]);

  return {
    orders: view?.orders ?? NO_ORDERS,
    span: view?.span ?? null,
    /** null mientras no haya nada que mostrar */
    source: view?.source ?? null,
    syncedAt: view?.syncedAt ?? null,
    loading: loading && !!query,
    error,
    refetch,
  };
}
