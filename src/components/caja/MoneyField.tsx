"use client";

import { formatMoney, parseMoney } from '@/lib/caja';

interface MoneyFieldProps {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  hint?: string;
}

/** Campo de pesos: se escribe con o sin puntos y se muestra con formato colombiano */
export function MoneyField({ id, label, value, onChange, hint }: MoneyFieldProps) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-xs font-semibold text-neutral-black-80">{label}</label>
      <input
        id={id}
        inputMode="numeric"
        value={value ? formatMoney(value) : ''}
        placeholder="$0"
        onChange={(e) => onChange(parseMoney(e.target.value))}
        className="w-full h-12 px-3 rounded-xl border border-neutral-black-20 bg-white text-xl font-bold tabular-nums focus:outline-none focus:border-primary-red"
      />
      {hint && <p className="text-[11px] text-neutral-black-50">{hint}</p>}
    </div>
  );
}
