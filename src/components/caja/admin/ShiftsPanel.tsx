"use client";

import { useCallback, useEffect, useState } from 'react';
import { CajaService } from '@/services/cajaService';
import { CajaCloseRequest, CajaShift } from '@/types/caja';
import { SHIFT_STATUS_LABELS, formatMoney } from '@/lib/caja';
import { Button } from '@/components/ui/button';

/** Turnos de la sede y cierres por autorizar. Los mismos llegan al buzón de solicitudes del panel */
export function ShiftsPanel({ kitchenId, kitchenName, token }: {
  kitchenId: string;
  kitchenName: (id: string) => string;
  token: () => Promise<string>;
}) {
  const [shifts, setShifts] = useState<CajaShift[]>([]);
  const [requests, setRequests] = useState<CajaCloseRequest[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const idToken = await token();
      const [list, pending] = await Promise.all([CajaService.getShifts(idToken, kitchenId), CajaService.getRequests(idToken, 'pending')]);
      setShifts(list);
      setRequests(pending);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los turnos');
    }
  }, [kitchenId, token]);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-4">
      {requests.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-bold text-neutral-black-80">Cierres por autorizar</p>
          {requests.map((request) => (
            <RequestRow key={request.id} request={request} kitchenName={kitchenName(request.kitchenId)} token={token} onDone={load} />
          ))}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="overflow-x-auto rounded-2xl border border-neutral-black-10">
        <table className="w-full text-sm">
          <thead className="text-[11px] text-neutral-black-50">
            <tr className="border-b border-neutral-black-10">
              <th className="px-3 py-2 text-left font-semibold">Noche</th>
              <th className="px-3 py-2 text-left font-semibold">Estado</th>
              <th className="px-3 py-2 text-right font-semibold">Contado</th>
              <th className="px-3 py-2 text-right font-semibold">Esperado</th>
              <th className="px-3 py-2 text-right font-semibold">Diferencia</th>
            </tr>
          </thead>
          <tbody>
            {shifts.map((s) => (
              <tr key={s.id} className="border-b border-neutral-black-5 last:border-0">
                <td className="px-3 py-2 tabular-nums">{s.businessDay}</td>
                <td className="px-3 py-2">{SHIFT_STATUS_LABELS[s.status]}</td>
                <td className="px-3 py-2 text-right tabular-nums">{s.countTotal === null ? '—' : formatMoney(s.countTotal)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{s.expected === null ? '—' : formatMoney(s.expected)}</td>
                <td className={`px-3 py-2 text-right tabular-nums font-semibold ${s.difference ? 'text-red-700' : ''}`}>
                  {s.difference === null ? '—' : `${s.difference > 0 ? '+' : ''}${formatMoney(s.difference)}`}
                </td>
              </tr>
            ))}
            {shifts.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-4 text-center text-neutral-black-50">La sede todavía no ha abierto turnos de caja.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RequestRow({ request, kitchenName, token, onDone }: {
  request: CajaCloseRequest; kitchenName: string; token: () => Promise<string>; onDone: () => void;
}) {
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { difference, expected, counted, differenceLimit, pendingOrders } = request.data;

  const resolve = async (resolution: 'approve' | 'reject') => {
    setLoading(resolution);
    setError(null);
    try {
      await CajaService.resolveRequest(await token(), request.id, resolution, note.trim() || undefined);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo resolver');
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="rounded-2xl border border-amber-300 bg-white p-3 space-y-2 text-sm">
      <p className="font-semibold text-neutral-black-80">{kitchenName} · noche del {request.data.businessDay} · pidió {request.requestedByName || 'recepción'}</p>
      <p>
        Contó {formatMoney(counted)}, esperado {formatMoney(expected)}:{' '}
        <b className="text-red-700">{difference > 0 ? '+' : ''}{formatMoney(difference)}</b> (límite {formatMoney(differenceLimit)}).
        {pendingOrders.length > 0 && ` ${pendingOrders.length} pedido${pendingOrders.length === 1 ? '' : 's'} sin facturar.`}
      </p>
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Nota para recepción (opcional)" aria-label="Nota para recepción" className="w-full h-10 px-3 rounded-xl border border-neutral-black-20 text-sm" />
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      <div className="flex gap-2">
        <Button size="sm" variant="light-outline" onClick={() => resolve('reject')} loading={loading === 'reject'}>Rechazar</Button>
        <Button size="sm" onClick={() => resolve('approve')} loading={loading === 'approve'}>Autorizar cierre</Button>
      </div>
    </div>
  );
}
