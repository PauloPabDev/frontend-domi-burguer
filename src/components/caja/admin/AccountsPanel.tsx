"use client";

import { useCallback, useEffect, useState } from 'react';
import { addToast } from '@heroui/toast';
import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { CajaService } from '@/services/cajaService';
import { CajaAccount, CajaAccountType } from '@/types/caja';
import { ACCOUNT_TYPE_LABELS, formatMoney } from '@/lib/caja';
import { FIELD_CLASS } from '@/components/admin/fieldClass';

type CreatableType = Exclude<CajaAccountType, 'domiciliario'>;
const CREATABLE: CreatableType[] = ['transferencia', 'cajon', 'caja_menor', 'caja_mayor', 'datafono'];
const ORDER: CajaAccountType[] = ['cajon', 'caja_menor', 'caja_mayor', 'transferencia', 'datafono', 'domiciliario'];

/** Cuentas de todas las sedes: se crean, se editan y se desactivan; nunca se borran */
export function AccountsPanel({ kitchens, token, onChanged }: {
  kitchens: { id: string; name: string }[];
  token: () => Promise<string>;
  onChanged?: () => void;
}) {
  const [accounts, setAccounts] = useState<CajaAccount[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [type, setType] = useState<CreatableType>('transferencia');
  const [name, setName] = useState('');
  const [kitchenId, setKitchenId] = useState('');
  const [saving, setSaving] = useState(false);

  const kitchenName = (id: string | null) => (id ? kitchens.find((k) => k.id === id)?.name ?? id : 'Todas las sedes');

  const load = useCallback(async () => {
    try {
      setAccounts(await CajaService.getAccounts(await token()));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las cuentas');
    }
  }, [token]);

  useEffect(() => { void load(); }, [load]);

  const create = async () => {
    if (name.trim().length < 2) { setError('Escribe el nombre de la cuenta, por ejemplo «Nequi Paula»'); return; }
    setSaving(true);
    setError(null);
    try {
      await CajaService.createAccount(await token(), { type, name: name.trim(), kitchenId: kitchenId || null });
      setName('');
      addToast({ title: 'Cuenta creada', color: 'success', timeout: 3000 });
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear la cuenta');
    } finally {
      setSaving(false);
    }
  };

  const update = async (id: string, changes: { name?: string; active?: boolean }) => {
    try {
      await CajaService.updateAccount(await token(), id, changes);
      await load();
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar la cuenta');
    }
  };

  const sorted = [...accounts].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type) || a.name.localeCompare(b.name));

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-neutral-black-10 p-3 space-y-2">
        <p className="text-sm font-bold text-neutral-black-80">Nueva cuenta</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <select aria-label="Tipo de cuenta" value={type} onChange={(e) => setType(e.target.value as CreatableType)} className={FIELD_CLASS}>
            {CREATABLE.map((t) => <option key={t} value={t}>{ACCOUNT_TYPE_LABELS[t]}</option>)}
          </select>
          <input aria-label="Nombre" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Nombre, p. ej. Nequi Paula" className={FIELD_CLASS} />
          <select aria-label="Sede" value={kitchenId} onChange={(e) => setKitchenId(e.target.value)} className={FIELD_CLASS}>
            <option value="">Todas las sedes</option>
            {kitchens.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
        </div>
        <Button size="sm" onClick={create} loading={saving}>Crear cuenta</Button>
        <p className="text-[11px] text-neutral-black-50">Las cuentas de cada domiciliario se crean solas la primera vez que lleva plata.</p>
      </div>

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      <div className="divide-y divide-neutral-black-10 rounded-2xl border border-neutral-black-10">
        {sorted.map((account) => <AccountRow key={account.id} account={account} kitchenName={kitchenName(account.kitchenId)} onUpdate={update} />)}
        {sorted.length === 0 && <p className="p-4 text-sm text-neutral-black-50">Todavía no hay cuentas.</p>}
      </div>
    </div>
  );
}

function AccountRow({ account, kitchenName, onUpdate }: {
  account: CajaAccount;
  kitchenName: string;
  onUpdate: (id: string, changes: { name?: string; active?: boolean }) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(account.name);
  return (
    <div className={`flex flex-wrap items-center gap-3 px-3 py-2.5 ${account.active ? '' : 'opacity-50'}`}>
      <div className="min-w-0 flex-1">
        {editing ? (
          <div className="flex gap-2">
            <input aria-label="Nombre de la cuenta" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={FIELD_CLASS} />
            <Button size="sm" onClick={async () => { await onUpdate(account.id, { name: name.trim() }); setEditing(false); }}>Guardar</Button>
          </div>
        ) : (
          <p className="flex items-center gap-1.5 text-sm font-semibold text-neutral-black-80">
            {account.name}
            {account.type !== 'domiciliario' && (
              <button type="button" onClick={() => setEditing(true)} aria-label={`Cambiar el nombre de ${account.name}`} className="text-neutral-black-50">
                <Pencil size={12} />
              </button>
            )}
          </p>
        )}
        <p className="text-[11px] text-neutral-black-50">{ACCOUNT_TYPE_LABELS[account.type]} · {kitchenName}</p>
      </div>
      {typeof account.balance === 'number' && (
        <span className="text-sm font-bold tabular-nums text-neutral-black-80">{formatMoney(account.balance)}</span>
      )}
      {account.type !== 'domiciliario' && (
        <label className="flex items-center gap-2 text-xs text-neutral-black-50">
          {account.active ? 'Activa' : 'Inactiva'}
          <Switch checked={account.active} onCheckedChange={(active) => void onUpdate(account.id, { active })} aria-label={account.active ? 'Desactivar' : 'Activar'} />
        </label>
      )}
    </div>
  );
}
