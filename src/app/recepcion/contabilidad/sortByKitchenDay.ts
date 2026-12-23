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

export type KitchenDayOrder = {
  createdAt: string;
  dailyOrderNumber?: number | null;
};

export type KitchenDayGroup<T> = {
  /** Fecha del primer pedido del día de cocina. */
  startedAt: string;
  orders: T[];
};

const time = (o: KitchenDayOrder) => {
  const t = new Date(o.createdAt).getTime();
  return Number.isNaN(t) ? 0 : t;
};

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
    return { startedAt: sorted.reduce((min, o) => (time(o) < time(min) ? o : min), sorted[0]).createdAt, orders: sorted };
  });
}

/** Lista plana en el orden de la cocina: día por día y, dentro de cada día, #1, #2, #3… */
export function sortByKitchenDay<T extends KitchenDayOrder>(orders: T[]): T[] {
  return groupByKitchenDay(orders).flatMap((g) => g.orders);
}
