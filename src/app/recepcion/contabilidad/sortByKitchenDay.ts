/**
 * Ordena los pedidos de contabilidad como los cuenta la cocina: por día de cocina y, dentro
 * de cada día, por número del día (#1, #2, #3…), del primero al último.
 *
 * La API devuelve los pedidos sin un orden fijo. El número del día (`dailyOrderNumber`) lo
 * asigna la cocina con un contador que se reinicia a mano o por una tarea externa, no
 * necesariamente a medianoche; por eso el día de cocina no se saca del calendario sino de
 * cuándo vuelve a empezar la numeración.
 */

/** Pausa a partir de la cual una numeración más baja se toma como un día de cocina nuevo. */
const NEW_DAY_GAP_MS = 3 * 60 * 60 * 1000;

/**
 * La API manda las fechas como Timestamp de Firestore ({ _seconds, _nanoseconds });
 * también se acepta texto ISO, milisegundos o Date.
 */
export type OrderDate =
  | string
  | number
  | Date
  | { _seconds: number; _nanoseconds?: number }
  | { seconds: number; nanoseconds?: number }
  | null
  | undefined;

export type KitchenDayOrder = {
  createdAt: OrderDate;
  dailyOrderNumber?: number | null;
};

export type KitchenDayGroup<T> = {
  /** Fecha (ISO) del primer pedido del día de cocina, o null si ningún pedido trae fecha válida. */
  startedAt: string | null;
  orders: T[];
};

/** Milisegundos de una fecha de la API, o null si no se puede leer. */
export function orderDateToMillis(value: OrderDate): number | null {
  if (value === null || value === undefined || value === '') return null;
  let ms: number;
  if (value instanceof Date) ms = value.getTime();
  else if (typeof value === 'number') ms = value;
  else if (typeof value === 'string') ms = new Date(value).getTime();
  else if (typeof value === 'object' && '_seconds' in value && typeof value._seconds === 'number')
    ms = value._seconds * 1000 + Math.floor((value._nanoseconds ?? 0) / 1e6);
  else if (typeof value === 'object' && 'seconds' in value && typeof value.seconds === 'number')
    ms = value.seconds * 1000 + Math.floor((value.nanoseconds ?? 0) / 1e6);
  else return null;
  return Number.isFinite(ms) ? ms : null;
}

const time = (o: KitchenDayOrder) => orderDateToMillis(o.createdAt) ?? 0;

const num = (o: KitchenDayOrder) =>
  typeof o.dailyOrderNumber === 'number' && o.dailyOrderNumber > 0 ? o.dailyOrderNumber : null;

/** Agrupa por día de cocina (en orden cronológico) y ordena cada día por número del día. */
export function groupByKitchenDay<T extends KitchenDayOrder>(orders: T[]): KitchenDayGroup<T>[] {
  const chronological = [...orders].sort((a, b) => time(a) - time(b));
  const groups: { orders: T[]; maxNumber: number; lastTime: number }[] = [];

  for (const order of chronological) {
    const current = groups[groups.length - 1];
    const n = num(order);
    const t = time(order);
    const restarted =
      !!current &&
      n !== null &&
      n < current.maxNumber &&
      (n === 1 || t - current.lastTime >= NEW_DAY_GAP_MS);

    if (!current || restarted) {
      groups.push({ orders: [order], maxNumber: n ?? 0, lastTime: t });
    } else {
      current.orders.push(order);
      current.maxNumber = Math.max(current.maxNumber, n ?? 0);
      current.lastTime = t;
    }
  }

  return groups.map((g) => {
    const sorted = [...g.orders].sort((a, b) => {
      const na = num(a);
      const nb = num(b);
      // Un pedido sin número va al final de su día, por hora de creación.
      if (na === null || nb === null) {
        if (na !== nb) return na === null ? 1 : -1;
      } else if (na !== nb) {
        return na - nb;
      }
      return time(a) - time(b);
    });
    const times = sorted.map((o) => orderDateToMillis(o.createdAt)).filter((t): t is number => t !== null);
    const startedAt = times.length ? new Date(Math.min(...times)).toISOString() : null;
    return { startedAt, orders: sorted };
  });
}

/** Lista plana en el orden de la cocina: día por día y, dentro de cada día, #1, #2, #3… */
export function sortByKitchenDay<T extends KitchenDayOrder>(orders: T[]): T[] {
  return groupByKitchenDay(orders).flatMap((g) => g.orders);
}
