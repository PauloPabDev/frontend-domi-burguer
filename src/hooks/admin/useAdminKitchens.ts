"use client";

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Kitchen } from '@/types/kitchens';
import { KitchenService } from '@/services/kitchenService';

export const useAdminKitchens = () => {
  const { user } = useAuth();
  const [kitchens, setKitchens] = useState<Kitchen[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const { body } = await KitchenService.getAllAdmin(await user.getIdToken());
        setKitchens(body ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Error al cargar las cocinas');
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  /** Lanza si la API falla, para que la card muestre el error; solo actualiza la lista si salió bien */
  const setActive = useCallback(async (id: string, active: boolean) => {
    if (!user) return;
    const status = active ? 'active' : 'inactive';
    await KitchenService.updateStatus(await user.getIdToken(), id, status);
    setKitchens((prev) => prev.map((k) => (k.id === id ? { ...k, status } : k)));
  }, [user]);

  return { kitchens, loading, error, setActive };
};
