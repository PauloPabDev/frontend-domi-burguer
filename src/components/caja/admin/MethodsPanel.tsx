"use client";

import { useCallback, useEffect, useState } from 'react';
import { CajaService } from '@/services/cajaService';
import { CajaAccount, CajaMethodAccount } from '@/types/caja';
import { METHOD_LABELS, transferAccountsOf } from '@/lib/caja';
import { FIELD_CLASS } from '@/components/admin/fieldClass';

const METHODS = ['nequi', 'bancolombia', 'transfer', 'debit_card', 'credit_card'];

/**
 * A qué cuenta llega cada método de pago en la sede. Con cuenta por defecto, la transferencia queda asignada
 * sola y recepción puede cambiarla; sin ella, recepción la escoge y sin escogerla no se cierra el turno.
 */
export function MethodsPanel({ kitchenId, token, version }: { kitchenId: string; token: () => Promise<string>; version: number }) {
  const [accounts, setAccounts] = useState<CajaAccount[]>([]);
  const [methods, setMethods] = useState<CajaMethodAccount[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const idToken = await token();
      const [list, mapping] = await Promise.all([CajaService.getAccounts(idToken, kitchenId), CajaService.getMethodAccounts(idToken, kitchenId)]);
      setAccounts(transferAccountsOf(list, kitchenId));
      setMethods(mapping);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los métodos');
    }
  }, [kitchenId, token]);

  useEffect(() => { void load(); }, [load, version]);

  const change = async (method: string, accountId: string) => {
    try {
      setMethods(await CajaService.setMethodAccount(await token(), kitchenId, method, accountId || null));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
    }
  };

  return (
    <div className="space-y-2">
      <p className="text-[11px] text-neutral-black-50">El efectivo siempre va al cajón.</p>
      {METHODS.map((method) => (
        <div key={method} className="flex items-center gap-3">
          <span className="w-36 text-sm font-semibold text-neutral-black-80">{METHOD_LABELS[method]}</span>
          <select
            aria-label={`Cuenta de ${METHOD_LABELS[method]}`}
            value={methods.find((m) => m.method === method)?.accountId ?? ''}
            onChange={(e) => void change(method, e.target.value)}
            className={FIELD_CLASS}
          >
            <option value="">Recepción la escoge en cada pago</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
