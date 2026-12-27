"use client";

import { startTransition, useCallback, useMemo, useState } from 'react';
import { WorkerOrder } from '@/types/worker';
import {
  createOrderSearcher, isMissingData, newHiddenIds, takeBaseline,
  type OrderMatches, type SearchBaseline,
} from '@/lib/orderSearch';

const EMPTY_BASELINE = takeBaseline([]);

/**
 * Búsqueda del tablero de recepción. Todos los pedidos ya están en el navegador (llegan por socket),
 * así que se filtra aquí, sin pedirle nada a la API.
 *
 * Cada tecla es un solo cambio de estado (`query`); lo demás se deriva. `matches` conserva sus
 * referencias mientras no cambien, para que las cards con memo() no se vuelvan a pintar.
 */
export function useOrderSearch(orders: WorkerOrder[]) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [baseline, setBaseline] = useState<SearchBaseline>(EMPTY_BASELINE);
  const [search] = useState(createOrderSearcher);

  const active = open && query.trim() !== '';

  const matches = useMemo<OrderMatches | null>(
    () => (active ? search(orders, query) : null),
    [active, search, orders, query],
  );
  const hiddenNew = useMemo(
    () => (matches ? newHiddenIds(orders, matches, baseline) : []),
    [matches, orders, baseline],
  );
  // Solo importa cuando no hay resultados: puede que el pedido esté, pero sin sus datos todavía
  const loadingData = !!matches && matches.size === 0 && orders.some(isMissingData);

  const openSearch = useCallback(() => setOpen(true), []);

  const closeSearch = useCallback(() => {
    setOpen(false);
    setQuery('');
  }, []);

  const changeQuery = useCallback(
    (text: string) => {
      // El campo no es controlado: escribir nunca espera a que el tablero termine de filtrar
      startTransition(() => {
        if (!active) setBaseline(takeBaseline(orders));
        setQuery(text);
      });
    },
    [active, orders],
  );

  return { open, query, active, matches, hiddenNew, loadingData, openSearch, closeSearch, changeQuery };
}
