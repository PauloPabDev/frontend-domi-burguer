"use client";

import { useMemo, useState } from 'react';
import { addToast } from '@heroui/toast';
import { Button } from '@/components/ui/button';
import { MoneyField } from './MoneyField';
import { PhotoField } from './PhotoField';
import { CajaService } from '@/services/cajaService';
import { CajaAccount, CajaConfig, CajaManualMovementType, CajaShift } from '@/types/caja';
import { WorkerUser } from '@/types/worker';
import { EXPENSE_CATEGORIES, RECEPTION_MOVEMENTS, formatMoney } from '@/lib/caja';

interface MovementFormProps {
  shift: CajaShift;
  config: CajaConfig | null;
  accounts: CajaAccount[];
  couriers: WorkerUser[];
  token: () => Promise<string>;
  onSaved: () => void;
}

const chip = (on: boolean) =>
  `min-h-11 px-3.5 rounded-full border text-sm font-semibold transition-colors ${
    on ? 'bg-primary-red border-primary-red text-white' : 'bg-white border-neutral-black-20 text-neutral-black-80'
  }`;

/** Registrar en tres toques: qué pasó, cuánto y una foto si hay soporte */
export function MovementForm({ shift, config, accounts, couriers, token, onSaved }: MovementFormProps) {
  const [type, setType] = useState<CajaManualMovementType>('gasto');
  const [amount, setAmount] = useState(0);
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [note, setNote] = useState('');
  const [courierId, setCourierId] = useState('');
  const [fromAccountId, setFromAccountId] = useState('');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // gastos y pagos pueden salir de la caja menor si la sede tiene una
  const pettyCash = useMemo(
    () => accounts.filter((a) => a.active && a.type === 'caja_menor' && (!a.kitchenId || a.kitchenId === shift.kitchenId)),
    [accounts, shift.kitchenId],
  );
  const canUsePetty = (type === 'gasto' || type === 'pago_personal') && pettyCash.length > 0;

  const pick = (next: CajaManualMovementType) => {
    setType(next);
    setError(null);
    if (next === 'base_domiciliario' && config) setAmount(config.courierBase);
    if (next !== 'gasto' && next !== 'pago_personal') setFromAccountId('');
  };

  const missing =
    amount <= 0 ? 'Escribe el monto'
      : type === 'gasto' && note.trim().length < 3 ? 'Escribe en qué se gastó'
        : type === 'base_domiciliario' && !courierId ? 'Escoge el domiciliario'
          : null;

  const save = async () => {
    if (missing) { setError(missing); return; }
    setSaving(true);
    setError(null);
    try {
      await CajaService.createMovement(await token(), {
        shiftId: shift.id,
        type,
        amount,
        ...(type === 'gasto' ? { category } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(type === 'base_domiciliario' ? { courierId } : {}),
        ...(canUsePetty && fromAccountId ? { fromAccountId } : {}),
        photo,
      });
      addToast({ title: 'Movimiento guardado', description: `${RECEPTION_MOVEMENTS.find((m) => m.type === type)?.label} · ${formatMoney(amount)}`, color: 'success', timeout: 4000 });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el movimiento');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-neutral-black-80">¿Qué pasó?</p>
        <div className="flex flex-wrap gap-2">
          {RECEPTION_MOVEMENTS.map((m) => (
            <button key={m.type} type="button" onClick={() => pick(m.type)} className={chip(type === m.type)}>
              {m.label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-neutral-black-50">{RECEPTION_MOVEMENTS.find((m) => m.type === type)?.hint}</p>
      </div>

      {type === 'base_domiciliario' && (
        <div className="space-y-1">
          <label htmlFor="caja-courier" className="text-xs font-semibold text-neutral-black-80">Domiciliario</label>
          <select
            id="caja-courier"
            value={courierId}
            onChange={(e) => setCourierId(e.target.value)}
            className="w-full h-12 px-3 rounded-xl border border-neutral-black-20 bg-white text-sm"
          >
            <option value="">Escoge quién se lleva la base</option>
            {couriers.map((c) => <option key={c.id} value={c.id}>{c.name || c.email}</option>)}
          </select>
        </div>
      )}

      <MoneyField
        id="caja-monto"
        label="Monto"
        value={amount}
        onChange={setAmount}
        hint={type === 'base_domiciliario' && config ? `La base de la sede es ${formatMoney(config.courierBase)}` : undefined}
      />

      {type === 'gasto' && (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-neutral-black-80">Categoría</p>
          <div className="flex flex-wrap gap-2">
            {EXPENSE_CATEGORIES.map((c) => (
              <button key={c} type="button" onClick={() => setCategory(c)} className={chip(category === c)}>{c}</button>
            ))}
          </div>
        </div>
      )}

      {canUsePetty && (
        <div className="space-y-1">
          <label htmlFor="caja-desde" className="text-xs font-semibold text-neutral-black-80">Sale de</label>
          <select
            id="caja-desde"
            value={fromAccountId}
            onChange={(e) => setFromAccountId(e.target.value)}
            className="w-full h-12 px-3 rounded-xl border border-neutral-black-20 bg-white text-sm"
          >
            <option value="">Cajón</option>
            {pettyCash.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </div>
      )}

      <div className="space-y-1">
        <label htmlFor="caja-nota" className="text-xs font-semibold text-neutral-black-80">
          {type === 'gasto' ? 'En qué se gastó' : 'Nota (opcional)'}
        </label>
        <input
          id="caja-nota"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={300}
          className="w-full h-12 px-3 rounded-xl border border-neutral-black-20 bg-white text-sm focus:outline-none focus:border-primary-red"
        />
      </div>

      <PhotoField photo={photo} onChange={setPhoto} />

      {error && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</p>}
      <Button size="lg" fullWidth onClick={save} loading={saving}>Guardar</Button>
    </div>
  );
}
