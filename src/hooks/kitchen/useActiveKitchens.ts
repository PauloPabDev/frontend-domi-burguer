"use client";

import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRetryTick } from '@/hooks/offline/useRetryTick';
import { WorkerOrderService } from '@/services/workerOrderService';
import { WorkerKitchen } from '@/types/worker';
import { isNetworkError } from '@/utils/httpError';
import { isKitchenActive } from '@/utils/kitchenActive';

/**
 * Todas las cocinas activas, estén o no asignadas al usuario. Solo para mostrarlas: la cocina con la
 * que se trabaja sale de useKitchenSelector, que sí filtra por asignadas.
 */
export function useActiveKitchens(): WorkerKitchen[] {
  const { user } = useAuth();
  const [kitchens, setKitchens] = useState<WorkerKitchen[]>([]);
  const [offline, setOffline] = useState(false);
  const retryTick = useRetryTick(offline);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const load = async () => {
      try {
        const { body } = await WorkerOrderService.getKitchensList(await user.getIdToken());
        if (cancelled) return;
        setKitchens((body ?? []).filter(isKitchenActive));
        setOffline(false);
      } catch (error) {
        // Sin las cocinas el mapa de pedidos sigue sirviendo; si fue la red, se vuelve a intentar
        if (!cancelled) setOffline(isNetworkError(error));
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [user, retryTick]);

  return kitchens;
}
