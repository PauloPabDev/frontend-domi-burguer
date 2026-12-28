"use client";

import { Minus, Plus } from 'lucide-react';
import { CajaCount } from '@/types/caja';
import { DENOMINATIONS, SMALLEST_BILL, countTotal, formatDenomination, formatMoney } from '@/lib/caja';

interface CountGridProps {
  count: CajaCount;
  onChange: (count: CajaCount) => void;
  totalLabel?: string;
}

/** Conteo por billetes y monedas: el sistema suma. Se puede escribir la cantidad o usar − y + */
export function CountGrid({ count, onChange, totalLabel = 'Total contado' }: CountGridProps) {
  const set = (value: number, quantity: number) => onChange({ ...count, [String(value)]: Math.max(0, Math.min(10000, quantity)) });

  const row = (value: number) => {
    const quantity = count[String(value)] ?? 0;
    return (
      <div key={value} className="flex items-center gap-2 rounded-xl border border-neutral-black-10 bg-white px-2.5 py-1.5">
        <span className="w-20 text-sm font-semibold text-neutral-black-80 tabular-nums">{formatDenomination(value)}</span>
        <button
          type="button"
          onClick={() => set(value, quantity - 1)}
          aria-label={`Quitar uno de ${formatDenomination(value)}`}
          className="h-10 w-10 shrink-0 rounded-lg border border-neutral-black-20 flex items-center justify-center text-neutral-black-80 active:bg-neutral-black-10"
        >
          <Minus size={16} />
        </button>
        <input
          inputMode="numeric"
          aria-label={`Cantidad de ${formatDenomination(value)}`}
          value={quantity === 0 ? '' : String(quantity)}
          placeholder="0"
          onChange={(e) => set(value, Number(e.target.value.replace(/\D/g, '')) || 0)}
          className="h-10 w-12 rounded-lg border border-neutral-black-20 text-center text-base font-bold tabular-nums focus:outline-none focus:border-primary-red"
        />
        <button
          type="button"
          onClick={() => set(value, quantity + 1)}
          aria-label={`Agregar uno de ${formatDenomination(value)}`}
          className="h-10 w-10 shrink-0 rounded-lg border border-neutral-black-20 flex items-center justify-center text-neutral-black-80 active:bg-neutral-black-10"
        >
          <Plus size={16} />
        </button>
        <span className="ml-auto text-xs text-neutral-black-50 tabular-nums">{formatMoney(value * quantity)}</span>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-neutral-black-50">Billetes</p>
        {DENOMINATIONS.filter((v) => v >= SMALLEST_BILL).map(row)}
      </div>
      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-neutral-black-50">Monedas</p>
        {DENOMINATIONS.filter((v) => v < SMALLEST_BILL).map(row)}
      </div>
      <div className="flex items-baseline justify-between rounded-xl bg-accent-yellow-20 px-4 py-3">
        <span className="text-sm font-semibold text-neutral-black-80">{totalLabel}</span>
        <span className="text-2xl font-extrabold text-neutral-black-80 tabular-nums">{formatMoney(countTotal(count))}</span>
      </div>
    </div>
  );
}
