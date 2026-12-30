"use client";

import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CountGrid } from './CountGrid';
import { CajaService } from '@/services/cajaService';
import { CajaCountResult, CajaCurrentShift } from '@/types/caja';
import { compactCount, countTotal, emptyCount } from '@/lib/caja';

interface CloseShiftProps {
  shift: CajaCurrentShift;
  token: () => Promise<string>;
  onGoTransfers: () => void;
  onDone: (result: CajaCountResult) => void;
}

/** Cierre ciego: se cuenta el cajón sin ver cuánto debería haber. El conteo se guarda una sola vez */
export function CloseShift({ shift, token, onGoTransfers, onDone }: CloseShiftProps) {
  const [count, setCount] = useState(emptyCount);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const missingAccounts = shift.transfersWithoutAccount.length;
  const unbilled = shift.unbilledOrders.length;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      onDone(await CajaService.saveCount(await token(), shift.id, compactCount(count)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el conteo');
      setConfirming(false);
    } finally {
      setSaving(false);
    }
  };

  if (missingAccounts > 0) {
    return (
      <div className="space-y-3">
        <p className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">
          Antes de cerrar, escoge la cuenta de {missingAccounts === 1 ? 'la transferencia' : `las ${missingAccounts} transferencias`} de los pedidos{' '}
          {shift.transfersWithoutAccount.map((t) => `#${t.dailyOrderNumber ?? '?'}`).join(', ')}.
        </p>
        <Button size="lg" fullWidth onClick={onGoTransfers}>Ir a las transferencias</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {unbilled > 0 && (
        <p className="flex gap-2 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <span>
            {unbilled === 1 ? 'Un pedido sigue' : `${unbilled} pedidos siguen`} en Entregado sin facturar ({shift.unbilledOrders.map((o) => `#${o.dailyOrderNumber ?? '?'}`).join(', ')}).
            Esa plata no está en el cajón. Si cierras así, el cierre lo tiene que autorizar el administrador.
          </span>
        </p>
      )}
      <p className="text-sm text-neutral-black-80">
        Cuenta todo el efectivo del cajón. No verás cuánto debería haber hasta guardar el conteo.
        Si vas a sacar plata para la caja mayor, regístrala como retiro antes de contar.
      </p>
      <CountGrid count={count} onChange={setCount} totalLabel="Contado" />
      {error && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</p>}
      {confirming ? (
        <div className="space-y-2 rounded-2xl border border-neutral-black-20 p-3">
          <p className="text-sm text-neutral-black-80">El conteo se guarda una sola vez y no se puede cambiar. ¿Ya contaste todo?</p>
          <div className="flex gap-2">
            <Button variant="light-outline" fullWidth onClick={() => setConfirming(false)}>Volver a contar</Button>
            <Button variant="dark" fullWidth onClick={save} loading={saving}>Guardar conteo</Button>
          </div>
        </div>
      ) : (
        <Button size="lg" variant="dark" fullWidth onClick={() => setConfirming(true)} disabled={countTotal(count) === 0}>
          Guardar conteo y comparar
        </Button>
      )}
    </div>
  );
}
