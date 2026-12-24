"use client";

import { cn } from '@/lib/utils';
import type { KitchenStatus } from '@/types/kitchens';
import { kitchenLabel } from '@/utils/kitchenActive';
import {
  addDays, FROM_OPTIONS, TO_OPTIONS, rangeEnd, pickDay, type Jornada, type JornadaRange,
} from '@/lib/jornadas';
import { RangeCalendar } from './RangeCalendar';

type KitchenOption = { id: string; name: string; status?: KitchenStatus };

const sectionTitle = 'text-[11px] font-bold uppercase tracking-wider text-neutral-black-50';

/** Cocina, jornadas y horas. Cada cambio se aplica enseguida: no hay botón Buscar. */
export function HistorialFilters({
  kitchens,
  selectedKitchenId,
  onSelectKitchen,
  range,
  onRangeChange,
  today,
  fromMin,
  toMin,
  onFromChange,
  onToChange,
}: {
  kitchens: KitchenOption[];
  selectedKitchenId: string | null;
  onSelectKitchen: (id: string) => void;
  range: JornadaRange;
  onRangeChange: (range: JornadaRange) => void;
  today: Jornada;
  fromMin: number | null;
  toMin: number | null;
  onFromChange: (v: number | null) => void;
  onToChange: (v: number | null) => void;
}) {
  const quick = [
    { label: 'Hoy', range: { from: today, to: today } },
    { label: 'Anoche', range: { from: addDays(today, -1), to: addDays(today, -1) } },
    { label: 'Últimas 7', range: { from: addDays(today, -6), to: today } },
    { label: 'Este mes', range: { from: `${today.slice(0, 8)}01`, to: today } },
  ];
  const isQuick = (r: JornadaRange) => r.from === range.from && r.to === rangeEnd(range);

  return (
    <div className="space-y-5">
      {kitchens.length > 1 && (
        <div className="space-y-2">
          <p className={sectionTitle}>Cocina</p>
          <div className="flex flex-wrap gap-2">
            {kitchens.map((k) => (
              <button
                key={k.id}
                type="button"
                aria-pressed={k.id === selectedKitchenId}
                onClick={() => onSelectKitchen(k.id)}
                className={cn(
                  'min-h-10 px-4 rounded-full text-sm font-semibold border transition-colors',
                  k.id === selectedKitchenId
                    ? 'bg-neutral-black-80 text-white border-transparent'
                    : 'border-neutral-black-20 text-neutral-black-80 hover:bg-neutral-black-10',
                )}
              >
                {kitchenLabel(k)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <p className={sectionTitle}>Jornadas</p>
        <p className="text-xs text-neutral-black-50">Toca el primer día y luego el último</p>
        <RangeCalendar range={range} today={today} onPick={(day) => onRangeChange(pickDay(range, day))} />
        <div className="flex flex-wrap gap-1.5 pt-1">
          {quick.map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => onRangeChange(q.range)}
              aria-pressed={isQuick(q.range)}
              className={cn(
                'min-h-9 px-3 rounded-full text-xs font-semibold transition-colors',
                isQuick(q.range) ? 'bg-neutral-black-80 text-white' : 'bg-neutral-black-10 text-neutral-black-80 hover:bg-neutral-black-20',
              )}
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <p className={sectionTitle}>Horas de cada jornada</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-xs text-neutral-black-80">
            Desde
            <select
              value={fromMin ?? ''}
              onChange={(e) => onFromChange(e.target.value === '' ? null : Number(e.target.value))}
              className="min-h-10 rounded-xl border border-neutral-black-20 bg-white px-2 text-sm text-neutral-black-80"
            >
              {FROM_OPTIONS.map((o) => <option key={o.label} value={o.value ?? ''}>{o.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-neutral-black-80">
            Hasta
            <select
              value={toMin ?? ''}
              onChange={(e) => onToChange(e.target.value === '' ? null : Number(e.target.value))}
              className="min-h-10 rounded-xl border border-neutral-black-20 bg-white px-2 text-sm text-neutral-black-80"
            >
              {TO_OPTIONS.map((o) => <option key={o.label} value={o.value ?? ''}>{o.label}</option>)}
            </select>
          </label>
        </div>
        <p className="text-xs text-neutral-black-50 leading-relaxed">
          Cada jornada va de 4:00 a. m. a 4:00 a. m. Un pedido a la 1:00 a. m. cuenta en la jornada del día anterior.
        </p>
      </div>
    </div>
  );
}
