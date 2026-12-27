// Tramos del historial que se guardan y se consultan sin internet. Los mismos que pide cada pantalla.

import { addDays, jornadaEnd, jornadaOf, jornadaStart, type Jornada } from './jornadas';
import type { HistorySpan } from './offlineStore';

const pad = (n: number) => String(n).padStart(2, '0');

/** El historial del domiciliario va por día del calendario, de medianoche a medianoche */
export function calendarDaySpan(date: Date): HistorySpan {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  const day = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;
  return { from: start.getTime(), to: end.getTime(), days: [day] };
}

/** El de recepción va por jornadas. Las que no han llegado no se cuentan. */
export function jornadasSpan(from: Jornada, to: Jornada, now = new Date()): HistorySpan {
  const today = jornadaOf(now);
  const days: Jornada[] = [];
  for (let day = from; day <= to && (day <= today || days.length === 0); day = addDays(day, 1)) days.push(day);
  return { from: jornadaStart(from).getTime(), to: jornadaEnd(to).getTime(), days };
}
