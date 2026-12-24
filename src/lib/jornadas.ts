/**
 * Jornadas de Domi: la noche de operación va de 4:00 a. m. a 4:00 a. m. del día siguiente, en
 * hora de Bogotá, igual que `businessDay` en liveOrderStatus.ts y `orders.business_day` en la API.
 * Un pedido de las 12:40 a. m. del miércoles pertenece a la jornada del martes.
 *
 * Una jornada se escribe como 'AAAA-MM-DD' (el día en que empieza). Todo es puro y no depende
 * de la zona horaria del dispositivo.
 */

const BOGOTA_OFFSET_MS = -5 * 60 * 60 * 1000;
const SHIFT_MS = 4 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export type Jornada = string;

/** Rango elegido en el calendario: `to` es null mientras falta tocar el último día */
export type JornadaRange = { from: Jornada; to: Jornada | null };

const parse = (day: Jornada): [number, number, number] => {
  const [y, m, d] = day.split('-').map(Number);
  return [y, m, d];
};

const fromUtcDate = (ms: number): Jornada => new Date(ms).toISOString().slice(0, 10);

/** Jornada a la que pertenece un momento */
export const jornadaOf = (date: Date): Jornada =>
  fromUtcDate(date.getTime() + BOGOTA_OFFSET_MS - SHIFT_MS);

/** Primer instante de la jornada: las 4:00 a. m. de Bogotá de ese día */
export const jornadaStart = (day: Jornada): Date => {
  const [y, m, d] = parse(day);
  return new Date(Date.UTC(y, m - 1, d) + SHIFT_MS - BOGOTA_OFFSET_MS);
};

/** Último instante de la jornada: justo antes de las 4:00 a. m. del día siguiente */
export const jornadaEnd = (day: Jornada): Date => new Date(jornadaStart(day).getTime() + DAY_MS - 1);

export const addDays = (day: Jornada, n: number): Jornada => {
  const [y, m, d] = parse(day);
  return fromUtcDate(Date.UTC(y, m - 1, d) + n * DAY_MS);
};

/** Último día del rango, aunque solo se haya tocado el primero */
export const rangeEnd = (r: JornadaRange): Jornada => r.to ?? r.from;

/**
 * Toque en el calendario: el primer toque fija el inicio; el segundo, el final. Un toque
 * antes del inicio, o con el rango ya completo, empieza un rango nuevo.
 */
export const pickDay = (r: JornadaRange, day: Jornada): JornadaRange => {
  if (r.to !== null || day < r.from) return { from: day, to: null };
  return { from: r.from, to: day };
};

/** Minutos desde que empezó la jornada (0 = 4:00 a. m., 1200 = 12:00 a. m.) */
export const minutesIntoJornada = (date: Date): number => {
  const ms = (((date.getTime() + BOGOTA_OFFSET_MS - SHIFT_MS) % DAY_MS) + DAY_MS) % DAY_MS;
  return Math.floor(ms / 60000);
};

/** Pedido hecho después de medianoche: de 12:00 a. m. a 4:00 a. m. */
export const isMadrugada = (date: Date): boolean => minutesIntoJornada(date) >= 20 * 60;

/** Horas que se pueden elegir, en minutos desde las 4:00 a. m.; null = sin límite */
export const FROM_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'Inicio de la jornada', value: null },
  { label: '12:00 p. m.', value: 8 * 60 },
  { label: '4:00 p. m.', value: 12 * 60 },
  { label: '6:00 p. m.', value: 14 * 60 },
  { label: '8:00 p. m.', value: 16 * 60 },
];

export const TO_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'Cierre (4:00 a. m.)', value: null },
  { label: '10:00 p. m.', value: 18 * 60 },
  { label: '11:00 p. m.', value: 19 * 60 },
  { label: '12:00 a. m.', value: 20 * 60 },
  { label: '1:00 a. m.', value: 21 * 60 },
  { label: '2:00 a. m.', value: 22 * 60 },
];

/** ¿El momento cae dentro de las horas elegidas de su jornada? `to` no se incluye */
export const inHours = (date: Date, from: number | null, to: number | null): boolean => {
  const m = minutesIntoJornada(date);
  if (from !== null && m < from) return false;
  if (to !== null && m >= to) return false;
  return true;
};

/**
 * Cuadrícula de un mes, semanas de lunes a domingo. `null` rellena los huecos antes del día 1
 * y después del último.
 */
export const monthGrid = (year: number, month: number): (Jornada | null)[] => {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: (Jornada | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) cells.push(fromUtcDate(Date.UTC(year, month - 1, d)));
  while (cells.length % 7) cells.push(null);
  return cells;
};

const DAY_FMT = new Intl.DateTimeFormat('es-CO', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

/** 'mar 22 dic' */
export const formatJornada = (day: Jornada): string => {
  const [y, m, d] = parse(day);
  const parts = DAY_FMT.formatToParts(new Date(Date.UTC(y, m - 1, d, 12)));
  const get = (type: string) => (parts.find((p) => p.type === type)?.value ?? '').replace(/\./g, '');
  return `${get('weekday')} ${get('day')} ${get('month')}`;
};

/** 'mar 22 dic' o 'sáb 19 dic a mar 22 dic' */
export const formatRange = (r: JornadaRange): string => {
  const end = rangeEnd(r);
  return end === r.from ? formatJornada(r.from) : `${formatJornada(r.from)} a ${formatJornada(end)}`;
};
