"use client";

import { useEffect, useState } from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { BusinessSetting, SettingValue } from '@/types/businessSettings';
import { formatSetting, isBigChange, SettingValues } from '@/lib/businessSettings';
import { useProductName } from './ProductIdsField';
import { DeliveryExamples } from './DeliveryExamples';

interface ReviewChangesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settings: BusinessSetting[];
  draft: SettingValues;
  /** Hay cocinas recibiendo pedidos ahora mismo */
  kitchensOpen: boolean;
  saving: boolean;
  error: string | null;
  onConfirm: () => void;
}

/** Último paso antes de guardar: qué cambia, de cuánto a cuánto, y una casilla para confirmar que se revisó */
export function ReviewChangesModal({ open, onOpenChange, settings, draft, kitchensOpen, saving, error, onConfirm }: ReviewChangesModalProps) {
  const [checked, setChecked] = useState(false);
  const nameOf = useProductName();
  const changes = settings.filter(({ id }) => id in draft);
  const delivery = changes.some(({ group }) => group === 'domicilio');

  useEffect(() => { if (open) setChecked(false); }, [open]);

  const show = (setting: BusinessSetting, value: SettingValue | null) => {
    if (Array.isArray(value)) return value.length ? value.map(nameOf).join(', ') : 'Ninguno';
    return value === null ? '—' : formatSetting(setting, value);
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => { if (!saving) onOpenChange(next); }}
      title="Revisa antes de guardar"
      headerIcon={<ShieldAlert className="h-8 w-8 text-amber-600" />}
      closeOnOutsideClick={false}
      footer={{
        cancel: { label: 'SEGUIR EDITANDO', disabled: saving },
        confirm: {
          label: changes.length === 1 ? 'GUARDAR 1 CAMBIO' : `GUARDAR ${changes.length} CAMBIOS`,
          onClick: onConfirm,
          disabled: !checked || saving,
          loading: saving,
          loadingText: 'Guardando…',
        },
      }}
    >
      <div className="space-y-4">
        <ul className="divide-y divide-neutral-black-10 rounded-2xl border border-neutral-black-10">
          {changes.map((setting) => {
            const after = draft[setting.id];
            return (
              <li key={setting.id} className="p-3 space-y-1">
                <p className="text-xs text-neutral-black-60">{setting.label}</p>
                <p className="text-base tabular-nums">
                  <span className="sr-only">Antes </span><s className="text-neutral-black-50">{show(setting, setting.value)}</s>
                  <span aria-hidden="true" className="px-2 text-neutral-black-50">→</span>
                  <span className="sr-only">, ahora </span><strong className="text-neutral-black-80">{show(setting, after)}</strong>
                </p>
                {isBigChange(setting.value, after) && (
                  <p className="flex items-start gap-1 text-xs font-semibold text-amber-800">
                    <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                    Es un cambio grande. Revisa los ceros.
                  </p>
                )}
              </li>
            );
          })}
        </ul>

        {delivery && <DeliveryExamples settings={settings} draft={draft} />}

        {delivery && kitchensOpen && (
          <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <p>Hay cocinas abiertas. A quien tenga el carrito listo se le pedirá recargar para ver el domicilio nuevo. Si puedes, hazlo después de cerrar.</p>
          </div>
        )}

        <label className="flex items-start gap-3 rounded-2xl border border-neutral-black-20 p-3 cursor-pointer">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-primary-red" />
          <span className="text-sm text-neutral-black-80">Revisé los valores y sé que empiezan a valer de inmediato para todos.</span>
        </label>

        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      </div>
    </Modal>
  );
}
