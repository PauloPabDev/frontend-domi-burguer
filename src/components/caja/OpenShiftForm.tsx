"use client";

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CountGrid } from './CountGrid';
import { CajaConfig } from '@/types/caja';
import { compactCount, countTotal, emptyCount, formatMoney } from '@/lib/caja';

interface OpenShiftFormProps {
  config: CajaConfig | null;
  onOpen: (count: Record<string, number>) => Promise<void>;
}

/** Abrir turno: se cuenta la base por billetes y monedas */
export function OpenShiftForm({ config, onOpen }: OpenShiftFormProps) {
  const [count, setCount] = useState(emptyCount);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = countTotal(count);
  const differentBase = !!config && total !== config.drawerBase;

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await onOpen(compactCount(count));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo abrir el turno');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-black-80">
        Cuenta la base del cajón por billetes y monedas.
        {config && <> La base de la sede es <b>{formatMoney(config.drawerBase)}</b>.</>}
      </p>
      <CountGrid count={count} onChange={setCount} totalLabel="Base contada" />
      {differentBase && total > 0 && (
        <p className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
          No es la base de la sede. El turno abre igual y el administrador lo verá.
        </p>
      )}
      {error && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</p>}
      <Button size="lg" fullWidth onClick={submit} disabled={saving || total === 0} loading={saving}>
        Abrir turno
      </Button>
    </div>
  );
}
