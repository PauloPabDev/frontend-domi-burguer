"use client";

import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, Bike, Landmark, Loader2, Plus, Truck, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useKitchenSelector } from '@/hooks/kitchen/useKitchenSelector';
import { useCouriers } from '@/hooks/reception/useCouriers';
import { useCajaShift } from '@/hooks/caja/useCajaShift';
import { CajaService } from '@/services/cajaService';
import { OpenShiftForm } from '@/components/caja/OpenShiftForm';
import { MovementForm } from '@/components/caja/MovementForm';
import { TransfersPanel } from '@/components/caja/TransfersPanel';
import { CourierPayments } from '@/components/caja/CourierPayments';
import { CloseShift } from '@/components/caja/CloseShift';
import { ShiftResult } from '@/components/caja/ShiftResult';
import { ReverseButton } from '@/components/caja/ReverseButton';
import { CajaCountResult, CajaMovement, CajaMovementType } from '@/types/caja';
import { MOVEMENT_LABELS, drawerEffect, formatMoney } from '@/lib/caja';
import { formatTime } from '@/lib/dates';

type Screen = 'turno' | 'mov' | 'transferencias' | 'pagos' | 'cerrar';

const TITLES: Record<Screen, string> = {
  turno: 'Caja',
  mov: 'Registrar movimiento',
  transferencias: 'Transferencias',
  pagos: 'Pago a domiciliarios',
  cerrar: 'Cierre ciego',
};

// los pagos a domiciliarios se reversan desde su pantalla, y los cobros se corrigen en el pedido
const REVERSIBLE: CajaMovementType[] = ['gasto', 'pago_personal', 'base_domiciliario', 'menuda', 'retiro_caja_mayor', 'faltante'];

export default function RecepcionCajaPage() {
  const { selectedKitchen, selectedKitchenId } = useKitchenSelector();
  const { couriers } = useCouriers();
  const { shift, config, accounts, loading, error, refresh, token } = useCajaShift(selectedKitchenId);
  const [screen, setScreen] = useState<Screen>('turno');
  const [closed, setClosed] = useState<CajaCountResult | null>(null);

  const courierName = useMemo(() => new Map(couriers.map((c) => [c.id, c.name || c.email])), [couriers]);
  const drawerId = useMemo(
    () => accounts.find((a) => a.type === 'cajon' && a.kitchenId === selectedKitchenId)?.id ?? null,
    [accounts, selectedKitchenId],
  );

  const back = () => { setScreen('turno'); void refresh(); };

  if (!selectedKitchenId) {
    return (
      <p className="max-w-lg mx-auto rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-semibold px-4 py-3 text-center">
        Selecciona una sede arriba para ver su caja.
      </p>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-3 py-16 text-neutral-black-50">
        <Loader2 className="animate-spin" /> <span className="text-sm">Cargando la caja…</span>
      </div>
    );
  }

  const editable = shift && (shift.status === 'abierto' || shift.status === 'rechazado');
  const title = !shift ? (closed ? 'Turno cerrado' : 'Abrir turno') : TITLES[screen];

  return (
    <div className="max-w-lg mx-auto space-y-4">
      <div className="flex items-center gap-3">
        {shift && screen !== 'turno' && (
          <button type="button" onClick={back} aria-label="Volver a la caja" className="h-11 w-11 rounded-xl border border-neutral-black-20 flex items-center justify-center">
            <ArrowLeft size={18} />
          </button>
        )}
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wide text-primary-red uppercase">
            Caja · {selectedKitchen?.name ?? 'Sede'}{shift ? ` · noche del ${shift.businessDay}` : ''}
          </p>
          <h1 className="text-xl font-extrabold text-neutral-black-80">{title}</h1>
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</p>}

      {!shift && (closed ? (
        <ShiftResult shift={closed.shift} requests={closed.request ? [closed.request] : []} token={token} onChanged={refresh} />
      ) : (
        <OpenShiftForm
          config={config}
          onOpen={async (count) => {
            await CajaService.openShift(await token(), selectedKitchenId, count);
            await refresh();
          }}
        />
      ))}

      {shift && screen === 'turno' && (
        <>
          {shift.status !== 'abierto' && (
            <ShiftResult shift={shift} requests={shift.requests} token={token} onChanged={refresh} />
          )}

          {editable && (
            <>
              {shift.cashOverCap && (
                <button
                  type="button"
                  onClick={() => setScreen('mov')}
                  className="w-full flex gap-2 text-left rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900"
                >
                  <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                  <span>El cajón pasó el tope de efectivo. Haz un retiro a la caja mayor.</span>
                </button>
              )}

              <div className="grid grid-cols-3 gap-2">
                <Tile
                  Icon={Landmark}
                  value={shift.transfersWithoutAccount.length}
                  label="transferencias sin cuenta"
                  warn={shift.transfersWithoutAccount.length > 0}
                  onClick={() => setScreen('transferencias')}
                />
                <Tile Icon={Truck} value={shift.unbilledOrders.length} label="pedidos en la calle" warn={false} />
                <Tile
                  Icon={Bike}
                  value={new Set(shift.courierPayments.filter((p) => !p.revertedAt).map((p) => p.courierId)).size}
                  label="domiciliarios pagados"
                  warn={false}
                  onClick={() => setScreen('pagos')}
                />
              </div>

              {shift.unbilledOrders.length > 0 && (
                <div className="rounded-2xl border border-neutral-black-10 bg-white p-3 space-y-1.5">
                  <p className="text-xs font-semibold text-neutral-black-80">En Entregado, esperando que el domiciliario vuelva y se facture</p>
                  {shift.unbilledOrders.map((o) => (
                    <div key={o.orderId} className="flex justify-between text-sm">
                      <span>#{o.dailyOrderNumber ?? '?'} · {courierName.get(o.courierId ?? '') ?? 'Sin domiciliario'}</span>
                      <span className="tabular-nums text-neutral-black-50">{o.paymentMethod === 'cash' ? formatMoney(o.totalPrice) : 'Digital'}</span>
                    </div>
                  ))}
                </div>
              )}

              <Button size="lg" fullWidth onClick={() => setScreen('mov')}><Plus size={18} /> Registrar movimiento</Button>
              <Button size="lg" variant="light-outline" fullWidth onClick={() => setScreen('pagos')}><Wallet size={18} /> Pago a domiciliarios</Button>
            </>
          )}

          <MovementList
            movements={shift.movements}
            drawerId={drawerId}
            courierName={courierName}
            canReverse={!!editable}
            token={token}
            onChanged={refresh}
          />

          {shift.status === 'abierto' && (
            <Button size="lg" variant="outline" fullWidth onClick={() => setScreen('cerrar')}>Cerrar turno</Button>
          )}
        </>
      )}

      {shift && editable && screen === 'mov' && (
        <MovementForm shift={shift} config={config} accounts={accounts} couriers={couriers} token={token} onSaved={back} />
      )}
      {shift && editable && screen === 'transferencias' && (
        <TransfersPanel shift={shift} accounts={accounts} token={token} onChanged={refresh} />
      )}
      {shift && editable && screen === 'pagos' && (
        <CourierPayments shift={shift} accounts={accounts} token={token} onChanged={refresh} />
      )}
      {shift && shift.status === 'abierto' && screen === 'cerrar' && (
        <CloseShift
          shift={shift}
          token={token}
          onGoTransfers={() => setScreen('transferencias')}
          onDone={(result) => {
            if (!result.request) setClosed(result);
            setScreen('turno');
            void refresh();
          }}
        />
      )}
    </div>
  );
}

function Tile({ Icon, value, label, warn, onClick }: {
  Icon: React.ElementType; value: number; label: string; warn: boolean; onClick?: () => void;
}) {
  const body = (
    <>
      <Icon size={16} className="text-neutral-black-50" />
      <span className="text-2xl font-extrabold tabular-nums">{value}</span>
      <span className="text-[11px] leading-tight text-neutral-black-50">{label}</span>
    </>
  );
  const className = `flex flex-col gap-0.5 rounded-2xl border p-3 text-left ${warn ? 'bg-accent-yellow-20 border-accent-yellow-80' : 'bg-white border-neutral-black-10'}`;
  return onClick ? <button type="button" onClick={onClick} className={className}>{body}</button> : <div className={className}>{body}</div>;
}

function MovementList({ movements, drawerId, courierName, canReverse, token, onChanged }: {
  movements: CajaMovement[];
  drawerId: string | null;
  courierName: Map<string, string>;
  canReverse: boolean;
  token: () => Promise<string>;
  onChanged: () => void;
}) {
  const reversed = new Set(movements.map((m) => m.reversesId).filter(Boolean));
  const list = [...movements].reverse();
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-bold text-neutral-black-80">Movimientos del turno</h2>
        <span className="text-[11px] text-neutral-black-50">no se borran, se reversan</span>
      </div>
      {list.length === 0 ? (
        <p className="py-4 text-center text-xs text-neutral-black-50">Todavía no hay movimientos.</p>
      ) : (
        list.map((m) => {
          const effect = drawerEffect(m, drawerId);
          const who = m.courierId ? courierName.get(m.courierId) : null;
          return (
            <div key={m.id} className={`rounded-xl border border-neutral-black-10 bg-white px-3 py-2 ${reversed.has(m.id) ? 'opacity-50' : ''}`}>
              <div className="flex items-center gap-3">
                <span className="w-11 text-[11px] text-neutral-black-50 tabular-nums">{formatTime(m.createdAt)}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-neutral-black-80">{MOVEMENT_LABELS[m.type] ?? m.type}{reversed.has(m.id) ? ' (reversado)' : ''}</p>
                  <p className="text-[11px] text-neutral-black-50 truncate">
                    {[m.category, who, m.note].filter(Boolean).join(' · ') || '—'}
                    {m.photoUrl && <> · <a href={m.photoUrl} target="_blank" rel="noreferrer" className="underline">foto</a></>}
                  </p>
                </div>
                <span className={`text-sm font-bold tabular-nums ${effect > 0 ? 'text-green-700' : 'text-neutral-black-80'}`}>
                  {effect === 0 ? <span className="text-[11px] font-semibold text-neutral-black-50">no toca el cajón</span> : `${effect > 0 ? '+' : ''}${formatMoney(effect)}`}
                </span>
              </div>
              {canReverse && REVERSIBLE.includes(m.type) && !reversed.has(m.id) && (
                <div className="pl-14 pt-1"><ReverseButton movementId={m.id} token={token} onDone={onChanged} /></div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

