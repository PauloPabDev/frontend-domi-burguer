"use client";

import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatJornada, monthGrid, rangeEnd, type Jornada, type JornadaRange } from '@/lib/jornadas';

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const MONTH_FMT = new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const monthOf = (day: Jornada) => {
  const [y, m] = day.split('-').map(Number);
  return { y, m };
};

/**
 * Calendario de jornadas: el primer toque marca el inicio y el segundo el final. Los días
 * después de hoy no se pueden tocar.
 */
export function RangeCalendar({
  range,
  today,
  onPick,
}: {
  range: JornadaRange;
  today: Jornada;
  onPick: (day: Jornada) => void;
}) {
  const [view, setView] = useState(() => monthOf(rangeEnd(range)));
  const end = rangeEnd(range);
  const current = monthOf(today);
  const isCurrentMonth = view.y === current.y && view.m === current.m;
  const move = (delta: number) =>
    setView(({ y, m }) => {
      const idx = y * 12 + (m - 1) + delta;
      return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
    });

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => move(-1)}
          aria-label="Mes anterior"
          className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-neutral-black-10"
        >
          <ChevronLeft size={18} />
        </button>
        <span className="text-sm font-bold text-neutral-black-80 first-letter:uppercase">
          {MONTH_FMT.format(new Date(Date.UTC(view.y, view.m - 1, 15)))}
        </span>
        <button
          type="button"
          onClick={() => move(1)}
          disabled={isCurrentMonth}
          aria-label="Mes siguiente"
          className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-neutral-black-10 disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-neutral-black-50" aria-hidden="true">
        {WEEKDAYS.map((d, i) => <span key={i}>{d}</span>)}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {monthGrid(view.y, view.m).map((day, i) => {
          if (!day) return <span key={`vacio-${i}`} aria-hidden="true" />;
          const future = day > today;
          const edge = day === range.from || day === end;
          const inside = day > range.from && day < end;
          return (
            <button
              key={day}
              type="button"
              disabled={future}
              onClick={() => onPick(day)}
              aria-pressed={edge || inside}
              aria-label={`${formatJornada(day)}${day === today ? ', hoy' : ''}`}
              className={cn(
                'h-10 rounded-xl text-sm transition-colors border',
                edge && 'bg-neutral-black-80 text-white font-bold border-transparent',
                inside && 'bg-red-50 text-neutral-black-80 border-transparent',
                !edge && !inside && 'border-transparent hover:bg-neutral-black-10',
                day === today && !edge && 'border-neutral-black-80 font-bold',
                future && 'text-neutral-black-20 hover:bg-transparent cursor-not-allowed',
              )}
            >
              {Number(day.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}
