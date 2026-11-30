"use client";

import { useState } from 'react';
import { ChefHat, MapPin, Phone, Receipt, Loader2 } from 'lucide-react';
import { Kitchen } from '@/types/kitchens';
import { cn } from '@/lib/utils';

interface KitchenAdminCardProps {
  kitchen: Kitchen;
  onSetActive: (id: string, active: boolean) => Promise<void>;
}

export const KitchenAdminCard: React.FC<KitchenAdminCardProps> = ({ kitchen, onSetActive }) => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = kitchen.status === 'active';

  const toggle = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSetActive(kitchen.id, !active);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cambiar el estado');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={cn('rounded-2xl border bg-white p-4 flex flex-col gap-3', active ? 'border-neutral-black-20' : 'border-red-200 bg-neutral-black-10/60')}>
      <div className="flex items-start gap-3">
        <div className={cn('w-10 h-10 rounded-full flex items-center justify-center shrink-0', active ? 'bg-violet-100' : 'bg-neutral-black-20')}>
          <ChefHat size={18} className={active ? 'text-violet-600' : 'text-neutral-black-50'} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sm text-neutral-black-80 truncate">{kitchen.name}</p>
          <div className="flex flex-wrap gap-1 mt-1">
            <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full', active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700')}>
              {active ? 'Activa' : 'Inactiva'}
            </span>
            {active && kitchen.open != null && (
              <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full', kitchen.open ? 'bg-green-50 text-green-700' : 'bg-neutral-black-10 text-neutral-black-60')}>
                {kitchen.open ? 'Abierta ahora' : 'Cerrada ahora'}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={active}
          aria-label={active ? `Desactivar ${kitchen.name}` : `Activar ${kitchen.name}`}
          disabled={saving}
          onClick={toggle}
          className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60', active ? 'bg-green-500' : 'bg-neutral-black-50')}
        >
          {saving
            ? <Loader2 size={14} className="absolute inset-0 m-auto animate-spin text-white" />
            : <span className={cn('absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', active && 'translate-x-5')} />}
        </button>
      </div>

      <ul className="space-y-1 text-xs text-neutral-black-60">
        {kitchen.address && <li className="flex gap-2"><MapPin size={13} className="mt-0.5 shrink-0" />{kitchen.address}</li>}
        {kitchen.phone && <li className="flex gap-2"><Phone size={13} className="mt-0.5 shrink-0" />{kitchen.phone}</li>}
        <li className="flex gap-2"><Receipt size={13} className="mt-0.5 shrink-0" />{kitchen.dailyOrders ?? 0} pedidos hoy</li>
      </ul>

      {!active && <p className="text-xs text-red-600">Los clientes no la ven ni pueden pedirle mientras esté inactiva.</p>}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
};
