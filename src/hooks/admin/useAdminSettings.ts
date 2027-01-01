"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { SettingsService } from '@/services/settingsService';
import { refreshBusinessSettings } from '@/store/businessSettingsStore';
import { BusinessSetting, SettingValue } from '@/types/businessSettings';
import { INITIAL_SETTINGS } from '@/lib/businessSettings';
import { networkOrSaved } from '@/lib/networkOrSaved';
import { HttpError, isAccessDenied } from '@/utils/httpError';
import { useRetryTick } from '@/hooks/offline/useRetryTick';

const SAVED_KEY = 'business-settings-admin-v1';

const readSaved = (): BusinessSetting[] | null => {
  try {
    const list = JSON.parse(localStorage.getItem(SAVED_KEY) ?? 'null');
    return Array.isArray(list) && list.length > 0 ? list : null;
  } catch {
    return null;
  }
};

/** De dónde salen los valores que se ven. Solo con `api` se puede guardar */
export type SettingsSource = 'api' | 'saved' | 'initial';

/**
 * Los valores del negocio para el panel. Sin conexión con la API muestra los últimos vistos en este equipo o,
 * si nunca se vieron, los iniciales; reintenta solo y se pone al día apenas conteste.
 */
export function useAdminSettings() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<BusinessSetting[] | null>(null);
  const [source, setSource] = useState<SettingsSource>('api');
  const [error, setError] = useState<string | null>(null);
  /** La API contesta pero es una versión sin esta configuración */
  const [unsupported, setUnsupported] = useState(false);
  const retryTick = useRetryTick(settings !== null && source !== 'api');
  const loaded = useRef(false);

  const token = useCallback(async () => {
    if (!user) throw new Error('Tu sesión no es válida, recarga la página');
    return user.getIdToken();
  }, [user]);

  const accept = useCallback((list: BusinessSetting[]) => {
    loaded.current = true;
    setSettings(list);
    setSource('api');
    setError(null);
    setUnsupported(false);
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); } catch { /* sin espacio: solo se pierde el respaldo */ }
  }, []);

  /** Lee los valores de la API en este momento. Lanza si no contesta */
  const fetchNow = useCallback(async () => {
    const list = await SettingsService.getAll(await token());
    accept(list);
    return list;
  }, [token, accept]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    networkOrSaved({
      network: async () => {
        try {
          return await SettingsService.getAll(await token());
        } catch (e) {
          if (!cancelled) setUnsupported(e instanceof HttpError && e.status === 404);
          throw e;
        }
      },
      saved: async () => readSaved() ?? INITIAL_SETTINGS,
      onValue: (list, from) => {
        if (cancelled) return;
        if (from === 'network') { accept(list); return; }
        if (loaded.current) return; // ya hay algo mejor en pantalla
        setSettings(list);
        setSource(readSaved() ? 'saved' : 'initial');
      },
      isDenied: isAccessDenied,
    }).catch((e) => {
      if (!cancelled) setError(e instanceof Error ? e.message : 'No se pudo cargar la configuración');
    });
    return () => { cancelled = true; };
  }, [user, token, accept, retryTick]);

  const save = useCallback(async (values: Record<string, SettingValue | null>) => {
    accept(await SettingsService.save(await token(), values));
    // que esta misma pestaña muestre ya lo nuevo fuera del panel
    refreshBusinessSettings().catch(() => {});
  }, [token, accept]);

  return { settings, source, unsupported, error, fetchNow, save };
}
