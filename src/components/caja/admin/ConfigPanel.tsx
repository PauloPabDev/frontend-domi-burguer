"use client";

import { useEffect, useState } from 'react';
import { addToast } from '@heroui/toast';
import { Button } from '@/components/ui/button';
import { MoneyField } from '../MoneyField';
import { CajaService } from '@/services/cajaService';
import { CajaConfig } from '@/types/caja';

/** Valores de cada sede: base del cajón, base para domiciliario, límite del cierre y tope de efectivo */
export function ConfigPanel({ kitchenId, token }: { kitchenId: string; token: () => Promise<string> }) {
  const [config, setConfig] = useState<CajaConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setConfig(null);
    (async () => {
      try {
        const value = await CajaService.getConfig(await token(), kitchenId);
        if (!cancelled) setConfig(value);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'No se pudo cargar la configuración');
      }
    })();
    return () => { cancelled = true; };
  }, [kitchenId, token]);

  if (!config) return <p className="text-sm text-neutral-black-50">{error ?? 'Cargando…'}</p>;

  const set = (key: keyof Omit<CajaConfig, 'kitchenId'>) => (value: number) => setConfig({ ...config, [key]: value });

  const save = async () => {
    if (config.differenceLimit < 1) { setError('El límite del cierre tiene que ser de al menos $1'); return; }
    setSaving(true);
    setError(null);
    try {
      const { drawerBase, courierBase, differenceLimit, drawerCap } = config;
      setConfig(await CajaService.saveConfig(await token(), kitchenId, { drawerBase, courierBase, differenceLimit, drawerCap }));
      addToast({ title: 'Configuración guardada', color: 'success', timeout: 3000 });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <MoneyField id="cfg-base" label="Base del cajón" value={config.drawerBase} onChange={set('drawerBase')} hint="Lo que se cuenta al abrir el turno" />
        <MoneyField id="cfg-domi" label="Base para domiciliario" value={config.courierBase} onChange={set('courierBase')} hint="Se le da al empezar a quien la pida" />
        <MoneyField id="cfg-limite" label="Límite de diferencia del cierre" value={config.differenceLimit} onChange={set('differenceLimit')} hint="Desde este valor, de más o de menos, la caja no deja cerrar y te pide autorizar" />
        <MoneyField id="cfg-tope" label="Tope de efectivo en el cajón" value={config.drawerCap} onChange={set('drawerCap')} hint="Al pasarlo, recepción ve el aviso de hacer un retiro" />
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <Button onClick={save} loading={saving}>Guardar configuración</Button>
    </div>
  );
}
