"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { CajaService } from '@/services/cajaService';
import { CajaAccount, CajaConfig, CajaCurrentShift } from '@/types/caja';

// Los cobros llegan solos unos segundos después de cada pedido: se repasa el turno cada medio minuto
const REFRESH_MS = 30_000;

/** El turno de caja en curso de una sede, con su configuración y sus cuentas */
export const useCajaShift = (kitchenId: string | null) => {
  const { user } = useAuth();
  const [shift, setShift] = useState<CajaCurrentShift | null>(null);
  const [config, setConfig] = useState<CajaConfig | null>(null);
  const [accounts, setAccounts] = useState<CajaAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lastRequest = useRef(0);

  const token = useCallback(async () => {
    if (!user) throw new Error('Tu sesión no es válida, recarga la página');
    return user.getIdToken();
  }, [user]);

  const refresh = useCallback(async () => {
    if (!user || !kitchenId) return;
    const requestId = ++lastRequest.current;
    try {
      const idToken = await user.getIdToken();
      const [current, kitchenConfig, kitchenAccounts] = await Promise.all([
        CajaService.getCurrentShift(idToken, kitchenId),
        CajaService.getConfig(idToken, kitchenId),
        CajaService.getAccounts(idToken, kitchenId),
      ]);
      if (requestId !== lastRequest.current) return;
      setShift(current);
      setConfig(kitchenConfig);
      setAccounts(kitchenAccounts);
      setError(null);
    } catch (e) {
      if (requestId !== lastRequest.current) return;
      setError(e instanceof Error ? e.message : 'No se pudo cargar la caja');
    } finally {
      if (requestId === lastRequest.current) setLoading(false);
    }
  }, [user, kitchenId]);

  useEffect(() => {
    setLoading(true);
    setShift(null);
    void refresh();
    const interval = setInterval(() => void refresh(), REFRESH_MS);
    // el administrador resolvió un cierre: el socket avisa y se recarga en el acto
    const onResolved = () => void refresh();
    window.addEventListener('caja:resolved', onResolved);
    window.addEventListener('focus', onResolved);
    return () => {
      clearInterval(interval);
      window.removeEventListener('caja:resolved', onResolved);
      window.removeEventListener('focus', onResolved);
    };
  }, [refresh]);

  return { shift, config, accounts, loading, error, refresh, token };
};
