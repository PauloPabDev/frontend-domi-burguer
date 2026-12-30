"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { addToast } from '@heroui/toast';
import { Button } from '@/components/ui/button';
import { PhotoField } from './PhotoField';
import { CajaService } from '@/services/cajaService';
import { CajaAccount, CajaCharge, CajaShift } from '@/types/caja';
import { METHOD_LABELS, accountName, formatMoney, transferAccountsOf } from '@/lib/caja';

interface TransfersPanelProps {
  shift: CajaShift;
  accounts: CajaAccount[];
  token: () => Promise<string>;
  onChanged: () => void;
}

/**
 * Cada pago que no fue en efectivo queda con la cuenta exacta donde llegó. Recepción mira la cuenta
 * (no el pantallazo del cliente) y escoge cuál. Sin cuenta no se puede cerrar el turno.
 */
export function TransfersPanel({ shift, accounts, token, onChanged }: TransfersPanelProps) {
  const [charges, setCharges] = useState<CajaCharge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const options = useMemo(() => transferAccountsOf(accounts, shift.kitchenId), [accounts, shift.kitchenId]);

  const load = useCallback(async () => {
    try {
      const list = await CajaService.getCharges(await token(), shift.kitchenId, shift.businessDay);
      // primero las que no tienen cuenta
      setCharges(list.filter((c) => c.method !== 'cash').sort((a, b) => Number(!!a.accountId) - Number(!!b.accountId)));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los pagos');
    } finally {
      setLoading(false);
    }
  }, [token, shift.kitchenId, shift.businessDay]);

  useEffect(() => { void load(); }, [load]);

  if (loading) {
    return <div className="flex justify-center py-10 text-neutral-black-50"><Loader2 className="animate-spin" /></div>;
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-neutral-black-80">
        Abre la cuenta y confirma que la plata <b>llegó</b>. El pantallazo del cliente no basta: hay apps que los falsifican.
      </p>
      {options.length === 0 && (
        <p className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
          La sede no tiene cuentas de transferencia. Un administrador las crea en Admin › Caja.
        </p>
      )}
      {error && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</p>}
      {charges.length === 0 ? (
        <p className="py-8 text-center text-sm text-neutral-black-50">Esta noche no hay pagos por transferencia.</p>
      ) : (
        charges.map((charge) => (
          <ChargeRow
            key={charge.orderId}
            charge={charge}
            accounts={accounts}
            options={options}
            token={token}
            onSaved={() => { void load(); onChanged(); }}
          />
        ))
      )}
    </div>
  );
}

function ChargeRow({ charge, accounts, options, token, onSaved }: {
  charge: CajaCharge;
  accounts: CajaAccount[];
  options: CajaAccount[];
  token: () => Promise<string>;
  onSaved: () => void;
}) {
  const [accountId, setAccountId] = useState(charge.accountId ?? '');
  const [reference, setReference] = useState(charge.reference ?? '');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = accountId !== (charge.accountId ?? '') || reference !== (charge.reference ?? '') || !!photo;

  const save = async () => {
    if (!accountId) { setError('Escoge la cuenta donde llegó'); return; }
    setSaving(true);
    setError(null);
    try {
      await CajaService.setChargeAccount(await token(), charge.orderId, { accountId, reference: reference.trim() || undefined, photo });
      addToast({ title: `Pedido #${charge.dailyOrderNumber ?? '?'}`, description: `Queda en ${accountName(accounts, accountId)}`, color: 'success', timeout: 3000 });
      setPhoto(null);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`rounded-2xl border p-3 space-y-2 bg-white ${charge.accountId ? 'border-neutral-black-10' : 'border-amber-300'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-neutral-black-80">
          Pedido #{charge.dailyOrderNumber ?? '?'} · {METHOD_LABELS[charge.method] ?? charge.method}
        </span>
        <span className="text-sm font-bold tabular-nums">{formatMoney(charge.amount)}</span>
      </div>
      {charge.accountId ? (
        <p className="flex items-center gap-1 text-xs font-semibold text-green-700">
          <CheckCircle2 size={13} /> En {accountName(accounts, charge.accountId)}{charge.reference ? ` · ref. ${charge.reference}` : ''}
        </p>
      ) : (
        <p className="text-xs font-semibold text-amber-800">Falta la cuenta: sin ella no se puede cerrar el turno</p>
      )}
      <select
        aria-label={`Cuenta del pedido ${charge.dailyOrderNumber ?? ''}`}
        value={accountId}
        onChange={(e) => setAccountId(e.target.value)}
        className="w-full h-11 px-3 rounded-xl border border-neutral-black-20 bg-white text-sm"
      >
        <option value="">¿En qué cuenta llegó?</option>
        {options.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
      <input
        value={reference}
        onChange={(e) => setReference(e.target.value)}
        maxLength={100}
        placeholder="Últimos dígitos de la referencia (opcional)"
        aria-label="Referencia"
        className="w-full h-11 px-3 rounded-xl border border-neutral-black-20 bg-white text-sm focus:outline-none focus:border-primary-red"
      />
      <PhotoField photo={photo} onChange={setPhoto} label="Foto del comprobante (opcional)" />
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      {changed && <Button fullWidth onClick={save} loading={saving}>Guardar</Button>}
    </div>
  );
}
