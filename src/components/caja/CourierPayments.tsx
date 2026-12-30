"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bike, CheckCircle2, Loader2 } from 'lucide-react';
import { addToast } from '@heroui/toast';
import { Button } from '@/components/ui/button';
import { MoneyField } from './MoneyField';
import { ReverseButton } from './ReverseButton';
import { CajaService } from '@/services/cajaService';
import { CajaAccount, CajaCourierSummary, CajaShiftDetail } from '@/types/caja';
import { BaseMode, accountName, courierSettlement, formatMoney } from '@/lib/caja';

interface CourierPaymentsProps {
  shift: CajaShiftDetail;
  accounts: CajaAccount[];
  token: () => Promise<string>;
  onChanged: () => void;
}

const chip = (on: boolean, disabled = false) =>
  `min-h-11 px-3 rounded-full border text-sm font-semibold transition-colors ${
    disabled ? 'opacity-40 cursor-not-allowed' : ''
  } ${on ? 'bg-primary-red border-primary-red text-white' : 'bg-white border-neutral-black-20 text-neutral-black-80'}`;

/**
 * Pago a domiciliarios al final del turno: el mayor entre la suma de sus domicilios y el mínimo de hoy.
 * El mínimo cambia por día y no se guarda: recepción lo escribe aquí.
 */
export function CourierPayments({ shift, accounts, token, onChanged }: CourierPaymentsProps) {
  const [couriers, setCouriers] = useState<CajaCourierSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [minimum, setMinimum] = useState(0);
  const transferAccounts = useMemo(
    () => accounts.filter((a) => a.active && a.type === 'transferencia' && (!a.kitchenId || a.kitchenId === shift.kitchenId)),
    [accounts, shift.kitchenId],
  );

  const load = useCallback(async () => {
    try {
      setCouriers(await CajaService.getCouriers(await token(), shift.id));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los domiciliarios');
    } finally {
      setLoading(false);
    }
  }, [token, shift.id]);

  useEffect(() => { void load(); }, [load]);

  const changed = () => { void load(); onChanged(); };

  if (loading) {
    return <div className="flex justify-center py-10 text-neutral-black-50"><Loader2 className="animate-spin" /></div>;
  }

  return (
    <div className="space-y-4">
      <MoneyField
        id="caja-minimo"
        label="Mínimo de hoy"
        value={minimum}
        onChange={setMinimum}
        hint="Si sus domicilios no llegan al mínimo, se le paga el mínimo. Cambia por día: escríbelo antes de pagar."
      />
      {error && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</p>}
      {couriers.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-neutral-black-50">
          <Bike size={28} className="opacity-40" />
          <p className="text-sm">Ningún domiciliario tiene domicilios en este turno.</p>
        </div>
      ) : (
        couriers.map((courier) => (
          <CourierCard
            key={courier.courierId}
            courier={courier}
            shift={shift}
            minimum={minimum}
            accounts={accounts}
            transferAccounts={transferAccounts}
            token={token}
            onChanged={changed}
          />
        ))
      )}
    </div>
  );
}

function CourierCard({ courier, shift, minimum, accounts, transferAccounts, token, onChanged }: {
  courier: CajaCourierSummary;
  shift: CajaShiftDetail;
  minimum: number;
  accounts: CajaAccount[];
  transferAccounts: CajaAccount[];
  token: () => Promise<string>;
  onChanged: () => void;
}) {
  const [baseMode, setBaseMode] = useState<BaseMode>('diferencia');
  const [method, setMethod] = useState<'cash' | 'transfer'>('cash');
  const [accountId, setAccountId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shortfallOpen, setShortfallOpen] = useState(false);

  // por transferencia la base vuelve en efectivo al cajón
  const mode: BaseMode = method === 'transfer' ? 'devuelve' : baseMode;
  const settlement = courierSettlement({ deliveryTotal: courier.deliveryTotal, minimum, base: courier.base, baseMode: mode });
  const payment = courier.payment;

  const pay = async () => {
    if (minimum <= 0) { setError('Escribe arriba el mínimo de hoy'); return; }
    if (method === 'transfer' && !accountId) { setError('Escoge la cuenta de donde sale la transferencia'); return; }
    setSaving(true);
    setError(null);
    try {
      await CajaService.payCourier(await token(), shift.id, {
        courierId: courier.courierId,
        minimum,
        baseMode: mode,
        method,
        ...(method === 'transfer' ? { accountId } : {}),
      });
      addToast({ title: `Pago a ${courier.name}`, description: `${formatMoney(settlement.owed)} registrado como nómina`, color: 'success', timeout: 4000 });
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el pago');
    } finally {
      setSaving(false);
    }
  };

  const paymentMovement = shift.movements.find((m) => m.paymentId === payment?.id && m.type !== 'reverso');

  return (
    <div className="rounded-2xl border border-neutral-black-10 bg-white p-3 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-base font-bold text-neutral-black-80">{courier.name}</span>
        {payment && <span className="flex items-center gap-1 text-xs font-semibold text-green-700"><CheckCircle2 size={13} /> Pagado</span>}
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-neutral-black-5 px-3 py-2">
          <p className="text-[11px] text-neutral-black-50">Domicilios</p>
          <p className="font-bold tabular-nums">{courier.deliveries} · {formatMoney(courier.deliveryTotal)}</p>
        </div>
        <div className="rounded-xl bg-neutral-black-5 px-3 py-2">
          <p className="text-[11px] text-neutral-black-50">Base que lleva</p>
          <p className="font-bold tabular-nums">{courier.base ? formatMoney(courier.base) : 'Sin base'}</p>
        </div>
      </div>
      {courier.unbilled > 0 && (
        <p className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
          Tiene {courier.unbilled} pedido{courier.unbilled === 1 ? '' : 's'} en Entregado sin facturar ({formatMoney(courier.street)} en la calle).
        </p>
      )}

      {payment ? (
        <div className="space-y-2">
          <p className="text-sm text-neutral-black-80">
            Se le pagaron <b>{formatMoney(payment.owed)}</b> {payment.method === 'transfer' ? `por transferencia desde ${accountName(accounts, payment.accountId)}` : 'en efectivo'}
            {payment.base > 0 && (payment.baseMode === 'diferencia' ? ', descontando su base' : ', con la base devuelta')}.
          </p>
          {paymentMovement && <ReverseButton movementId={paymentMovement.id} token={token} onDone={onChanged} label="Reversar el pago" />}
        </div>
      ) : (
        <>
          {courier.base > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-neutral-black-80">Su base de {formatMoney(courier.base)}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setBaseMode('diferencia')} disabled={method === 'transfer'} className={chip(mode === 'diferencia', method === 'transfer')}>
                  Se la queda: pagar la diferencia
                </button>
                <button type="button" onClick={() => setBaseMode('devuelve')} className={chip(mode === 'devuelve')}>
                  La devuelve: pagar entero
                </button>
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-neutral-black-80">¿Cómo se le paga?</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setMethod('cash')} className={chip(method === 'cash')}>Efectivo</button>
              <button type="button" onClick={() => setMethod('transfer')} className={chip(method === 'transfer')} disabled={transferAccounts.length === 0}>
                Transferencia
              </button>
            </div>
            {method === 'transfer' && (
              <select
                aria-label="Cuenta de donde sale la transferencia"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-neutral-black-20 bg-white text-sm"
              >
                <option value="">¿Desde qué cuenta?</option>
                {transferAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            )}
          </div>
          {minimum > 0 && (
            <p className="rounded-xl bg-accent-yellow-20 px-3 py-2 text-sm text-neutral-black-80">
              Le tocan <b>{formatMoney(settlement.owed)}</b>
              {courier.deliveryTotal >= minimum ? ' (sus domicilios pasan el mínimo)' : ' (no llegó al mínimo: se le paga el mínimo)'}.{' '}
              {method === 'transfer'
                ? `Sale de ${accountName(accounts, accountId, 'la cuenta que escojas')}, no del cajón.${courier.base ? ` La base de ${formatMoney(courier.base)} vuelve en efectivo al cajón.` : ''}`
                : settlement.fromBase > 0
                  ? `Se queda ${formatMoney(settlement.fromBase)} de la base y del cajón salen ${formatMoney(settlement.toPay)}.${settlement.baseReturned ? ` Devuelve ${formatMoney(settlement.baseReturned)} de base.` : ''}`
                  : `Del cajón salen ${formatMoney(settlement.toPay)}.${courier.base ? ` Devuelve la base de ${formatMoney(courier.base)}.` : ''}`}
            </p>
          )}
          {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
          <Button fullWidth onClick={pay} loading={saving} disabled={minimum <= 0}>Registrar pago</Button>
        </>
      )}

      <button type="button" onClick={() => setShortfallOpen((o) => !o)} className="text-xs font-semibold text-neutral-black-50 underline">
        {shortfallOpen ? 'Cancelar' : 'Entregó menos efectivo del que debía'}
      </button>
      {shortfallOpen && <ShortfallForm shiftId={shift.id} courierId={courier.courierId} token={token} onSaved={() => { setShortfallOpen(false); onChanged(); }} />}
    </div>
  );
}

function ShortfallForm({ shiftId, courierId, token, onSaved }: { shiftId: string; courierId: string; token: () => Promise<string>; onSaved: () => void }) {
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (amount <= 0 || note.trim().length < 3) { setError('Escribe cuánto faltó y por qué'); return; }
    setSaving(true);
    setError(null);
    try {
      await CajaService.registerShortfall(await token(), shiftId, { courierId, amount, note: note.trim() });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo anotar el faltante');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2 rounded-xl bg-neutral-black-5 p-3">
      <MoneyField id={`faltante-${courierId}`} label="Cuánto faltó" value={amount} onChange={setAmount} hint="Queda a su nombre" />
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={300}
        placeholder="Qué pasó"
        aria-label="Qué pasó"
        className="w-full h-11 px-3 rounded-xl border border-neutral-black-20 bg-white text-sm"
      />
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      <Button fullWidth variant="dark" onClick={save} loading={saving}>Anotar faltante</Button>
    </div>
  );
}
