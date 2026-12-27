"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useUserProfile } from '@/hooks/useUserProfile';
import { WorkerKitchen } from '@/types/worker';
import { WorkerOrderService } from '@/services/workerOrderService';
import { isKitchenActive } from '@/utils/kitchenActive';
import { isAccessDenied, isNetworkError } from '@/utils/httpError';
import { useRetryTick } from '@/hooks/offline/useRetryTick';
import { loadWorker, saveWorker } from '@/lib/offlineStore';
import { networkOrSaved } from '@/lib/networkOrSaved';

const STORAGE_KEY = 'domi_kitchen_id';

export const useKitchenSelector = () => {
  const { user, savedUid } = useAuth();
  const { userProfile, loading: profileLoading } = useUserProfile();
  const [allKitchens, setAllKitchens] = useState<WorkerKitchen[]>([]);
  const [selectedKitchenId, setSelectedKitchenId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(STORAGE_KEY);
  });
  const [kitchensLoading, setKitchensLoading] = useState(true);

  // De dónde salió la lista: sin internet se usa la guardada en el equipo, y si no hay, ninguna
  const [source, setSource] = useState<'none' | 'network' | 'saved'>('none');
  const [offline, setOffline] = useState(false);
  const retryTick = useRetryTick(offline);

  useEffect(() => {
    let cancelled = false;
    const accept = (list: WorkerKitchen[], from: 'network' | 'saved') => {
      if (cancelled) return;
      setAllKitchens(list);
      setSource(from);
      setOffline(from === 'saved');
      setKitchensLoading(false);
      if (from === 'network' && user) void saveWorker(user.uid, { kitchens: list });
    };

    const fetchKitchens = async () => {
      if (!user) {
        const saved = savedUid ? (await loadWorker(savedUid))?.kitchens : null;
        if (saved) accept(saved, 'saved');
        return;
      }
      try {
        await networkOrSaved<WorkerKitchen[]>({
          network: async () => (await WorkerOrderService.getKitchensList(await user.getIdToken())).body ?? [],
          saved: async () => (await loadWorker(user.uid))?.kitchens,
          isDenied: isAccessDenied,
          onValue: accept,
        });
      } catch (error) {
        if (cancelled) return;
        setOffline(isNetworkError(error));
        setKitchensLoading(false);
      }
    };
    fetchKitchens();
    return () => { cancelled = true; };
  }, [user, savedUid, retryTick]);

  const isAdmin = userProfile?.roles?.includes('admin') ?? false;

  // Los trabajadores solo pueden ver/operar las cocinas que tienen asignadas.
  // Los admins ven todas (necesario para /admin/cocinas y la asignación de cocinas a usuarios).
  const kitchens = useMemo(() => {
    if (isAdmin) return allKitchens;
    const assigned = userProfile?.assignedKitchens;
    if (!assigned) return [];
    return allKitchens.filter((k) => assigned.includes(k.id));
  }, [allKitchens, isAdmin, userProfile]);

  const loading = kitchensLoading || profileLoading;

  const selectKitchen = useCallback((id: string | null) => {
    setSelectedKitchenId(id);
    if (id) {
      localStorage.setItem(STORAGE_KEY, id);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  // Si la cocina seleccionada (p.ej. persistida de una sesión previa) ya no
  // está entre las cocinas permitidas o fue desactivada, se limpia la selección.
  // Con una sola cocina activa, se selecciona sola; con varias, el usuario debe elegir.
  useEffect(() => {
    // Sin la lista o el perfil (no hubo internet) no se sabe si la cocina sigue siendo válida: se conserva
    if (loading || source === 'none' || !userProfile) return;
    const active = kitchens.filter(isKitchenActive);
    if (selectedKitchenId && !active.some((k) => k.id === selectedKitchenId)) {
      selectKitchen(active.length === 1 ? active[0].id : null);
    } else if (!selectedKitchenId && active.length === 1) {
      selectKitchen(active[0].id);
    }
  }, [loading, source, userProfile, kitchens, selectedKitchenId, selectKitchen]);

  const selectedKitchen = kitchens.find((k) => k.id === selectedKitchenId) ?? null;

  return { kitchens, selectedKitchenId, selectedKitchen, selectKitchen, loading };
};
