import type { BoardOwner, BoardRole } from '@/lib/offlineBoard';
import type { HistorySpan } from '@/lib/offlineStore';
import { calendarDaySpan, jornadasSpan } from '@/lib/historySpan';
import { jornadaOf } from '@/lib/jornadas';
import { CourierService } from './courierService';
import { WorkerOrderService } from './workerOrderService';
import type { RawSocketOrder } from '@/types/rawSocketOrder';
import type { WorkerOrder } from '@/types/worker';
import { normalizeSocketOrder } from '@/utils/normalizeSocketOrder';

/** El historial de hoy de cada rol; null si no tiene historial */
export function todaySpan(role: BoardRole): HistorySpan | null {
  if (role === 'courier') return calendarDaySpan(new Date());
  if (role !== 'reception') return null;
  const today = jornadaOf(new Date());
  return jornadasSpan(today, today);
}

/** Pedidos de un tramo: los del domiciliario, o los de la cocina de recepción */
export async function fetchHistory(owner: BoardOwner, span: HistorySpan, token: string): Promise<WorkerOrder[]> {
  const from = new Date(span.from).toISOString();
  const to = new Date(span.to).toISOString();
  const { body } = owner.role === 'courier'
    ? await CourierService.getHistory(token, owner.uid, from, to)
    : await WorkerOrderService.getOrdersByDay(token, from, to, owner.kitchenId ?? undefined);
  // La API manda la orden igual que el socket: se le ponen los nombres que usan las pantallas
  return (body ?? []).map((raw) => ({
    ...normalizeSocketOrder(raw as unknown as RawSocketOrder),
    userId: raw.userId ?? undefined, // el cliente con cuenta, no quien tomó el pedido
  }));
}
