"use client";

import { useState } from 'react';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CajaService } from '@/services/cajaService';
import { CajaCloseRequest, CajaShift } from '@/types/caja';
import { formatMoney } from '@/lib/caja';

interface ShiftResultProps {
  shift: CajaShift;
  requests: CajaCloseRequest[];
  token: () => Promise<string>;
  onChanged: () => void;
}

/** Lo que pasó al comparar el conteo: cerrado, esperando al administrador o rechazado */
export function ShiftResult({ shift, requests, token, onChanged }: ShiftResultProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const last = requests[requests.length - 1];
  const difference = shift.difference ?? 0;

  const resubmit = async () => {
    setSaving(true);
    setError(null);
    try {
      await CajaService.resubmit(await token(), shift.id);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo volver a pedir la autorización');
    } finally {
      setSaving(false);
    }
  };

  const banner = {
    cerrado: { Icon: CheckCircle2, tone: 'bg-green-50 border-green-200 text-green-800', text: 'Turno cerrado.' },
    por_autorizar: {
      Icon: Clock,
      tone: 'bg-amber-50 border-amber-200 text-amber-900',
      text: 'La caja no se puede cerrar desde aquí. La solicitud le llegó al administrador en su panel; cuando la autorice, el turno queda cerrado.',
    },
    rechazado: {
      Icon: XCircle,
      tone: 'bg-red-50 border-red-200 text-red-800',
      text: `El administrador no autorizó el cierre${last?.note ? `: «${last.note}»` : '.'} Corrige lo que falte (un gasto sin registrar, un faltante, un pedido sin facturar) y vuelve a pedir la autorización. El conteo sigue siendo el mismo.`,
    },
    abierto: null,
  }[shift.status];

  return (
    <div className="space-y-4">
      {shift.expected !== null && (
        <div className="rounded-2xl border border-neutral-black-10 bg-white p-4 space-y-2 text-sm">
          <div className="flex justify-between"><span>Contaste</span><b className="tabular-nums">{formatMoney(shift.countTotal ?? 0)}</b></div>
          <div className="flex justify-between"><span>Debía haber</span><b className="tabular-nums">{formatMoney(shift.expected)}</b></div>
          <div className="flex justify-between border-t border-neutral-black-10 pt-2">
            <span>Diferencia</span>
            <b className={`tabular-nums ${difference === 0 ? 'text-green-700' : 'text-red-700'}`}>{difference > 0 ? '+' : ''}{formatMoney(difference)}</b>
          </div>
          {shift.differenceLimit !== null && (
            <p className="text-[11px] text-neutral-black-50">Desde {formatMoney(shift.differenceLimit)} de diferencia, de más o de menos, lo autoriza el administrador.</p>
          )}
        </div>
      )}
      {banner && (
        <p className={`flex gap-2 rounded-2xl border px-4 py-3 text-sm ${banner.tone}`}>
          <banner.Icon size={18} className="shrink-0 mt-0.5" />
          <span>{banner.text}</span>
        </p>
      )}
      {error && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</p>}
      {shift.status === 'rechazado' && (
        <Button size="lg" fullWidth onClick={resubmit} loading={saving}>Volver a pedir autorización</Button>
      )}
    </div>
  );
}
