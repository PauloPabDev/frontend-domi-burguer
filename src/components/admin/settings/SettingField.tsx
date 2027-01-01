"use client";

import { AlertTriangle, RotateCcw } from 'lucide-react';
import { BusinessSetting, SettingValue } from '@/types/businessSettings';
import { formatSetting, isBigChange, sameValue } from '@/lib/businessSettings';
import { cn } from '@/lib/utils';
import { ProductIdsField } from './ProductIdsField';

const PHONE_PREFIX = '57';

interface SettingFieldProps {
  setting: BusinessSetting;
  /** Lo escrito, o el valor vigente si no se ha tocado. null = vacío */
  value: SettingValue | null;
  onChange: (value: SettingValue | null) => void;
  problem: string | null;
  hint?: string;
  /** Nombre de quien lo cambió por última vez */
  changedBy?: string;
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Bogota' });

/** Un valor del negocio: se escribe, avisa si no sirve o parece un error, y se puede devolver al inicial */
export function SettingField({ setting, value, onChange, problem, hint, changedBy }: SettingFieldProps) {
  const { id, type, unit } = setting;
  const changed = !sameValue(value, setting.value);
  const isMoney = unit === 'pesos';
  const isPhone = type === 'phone';

  const handleText = (text: string) => {
    let digits = text.replace(/\D/g, '');
    if (isPhone && digits.length > 10 && digits.startsWith(PHONE_PREFIX)) digits = digits.slice(PHONE_PREFIX.length);
    digits = digits.slice(0, isPhone ? 10 : 9);
    onChange(digits === '' ? null : Number(isPhone ? PHONE_PREFIX + digits : digits));
  };

  const text = typeof value !== 'number' ? ''
    : isPhone ? String(value).slice(PHONE_PREFIX.length)
      : `${isMoney ? '$' : ''}${value.toLocaleString('es-CO')}`;

  return (
    <div className={cn('rounded-2xl border p-3 space-y-1.5 transition-colors', changed ? 'border-accent-yellow-80 bg-accent-yellow-10' : 'border-transparent')}>
      <label htmlFor={type === 'productIds' ? undefined : id} className="block text-sm font-semibold text-neutral-black-80">
        {setting.label}
      </label>

      {type === 'productIds' ? (
        <ProductIdsField label={setting.label} value={Array.isArray(value) ? value : []} onChange={onChange} />
      ) : (
        <div className="flex items-center gap-2">
          <input
            id={id}
            inputMode="numeric"
            autoComplete="off"
            value={text}
            onChange={(e) => handleText(e.target.value)}
            aria-invalid={problem !== null}
            aria-describedby={`${id}-info`}
            className={cn(
              'w-full max-w-48 h-12 px-3 rounded-xl border bg-white text-xl font-bold tabular-nums focus:outline-none focus:border-primary-red',
              problem ? 'border-red-500' : 'border-neutral-black-20',
            )}
          />
          {!isMoney && unit && <span className="text-sm text-neutral-black-50">{unit}</span>}
        </div>
      )}

      <div id={`${id}-info`} className="space-y-1 text-xs text-neutral-black-50">
        {problem && <p role="alert" className="font-semibold text-red-700">{problem}</p>}
        {!problem && isBigChange(setting.value, value) && (
          <p role="status" className="flex items-start gap-1 font-semibold text-amber-800">
            <AlertTriangle size={13} className="mt-0.5 shrink-0" />
            Es un cambio grande (ahora está en {formatSetting(setting, setting.value as number)}). Revisa los ceros.
          </p>
        )}
        {hint && <p>{hint}</p>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {changed ? (
            <button type="button" onClick={() => onChange(setting.value)} className="font-semibold text-neutral-black-80 underline">
              Deshacer
            </button>
          ) : setting.updatedAt && (
            <span>Cambiado el {formatDate(setting.updatedAt)}{changedBy ? ` por ${changedBy}` : ''}</span>
          )}
          {!sameValue(value, setting.initial) && (
            <button type="button" onClick={() => onChange(setting.initial)} className="inline-flex items-center gap-1 font-semibold text-neutral-black-80 underline">
              <RotateCcw size={11} />
              Volver al inicial{typeof setting.initial === 'number' ? ` (${formatSetting(setting, setting.initial)})` : ''}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
