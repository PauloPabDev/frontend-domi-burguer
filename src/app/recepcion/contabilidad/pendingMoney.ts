/**
 * Plata que todavía falta: pedidos con el pago sin aprobar o sin facturar.
 * Sin dependencias para poder probarlo con `node --test`.
 */

type PendingOrder = {
  status: string;
  totalPrice?: number | null;
  payment?: { status?: string | null } | null;
};

export interface PendingAmount {
  count: number;
  total: number;
}

export interface PendingMoney extends PendingAmount {
  /** El pago no está aprobado, vaya donde vaya el pedido */
  unapproved: PendingAmount;
  /** El pago ya está aprobado, pero el pedido no está facturado */
  uninvoiced: PendingAmount;
  /** Parte de `unapproved` que ya se facturó (solo un admin puede): también suma en Ventas totales */
  invoicedUnapproved: PendingAmount;
}

/** Anulados o devueltos: no hay plata que esperar */
const DEAD_STATUSES = new Set(['cancelled', 'deleted', 'rejected', 'failed', 'returned', 'refunded']);

export const isDeadOrder = (order: { status: string }) => DEAD_STATUSES.has(order.status);

const emptyAmount = (): PendingAmount => ({ count: 0, total: 0 });

const add = (amount: PendingAmount, value: number) => {
  amount.count++;
  amount.total += value;
};

/** Cada pedido cuenta una sola vez: si le falta la aprobación va ahí, aunque tampoco esté facturado. */
export function calculatePendingMoney(orders: PendingOrder[]): PendingMoney {
  const all = emptyAmount();
  const unapproved = emptyAmount();
  const uninvoiced = emptyAmount();
  const invoicedUnapproved = emptyAmount();

  for (const order of orders) {
    if (isDeadOrder(order)) continue;
    const approved = order.payment?.status === 'approved';
    const invoiced = order.status === 'invoiced';
    if (approved && invoiced) continue;

    const value = order.totalPrice ?? 0;
    add(all, value);
    add(approved ? uninvoiced : unapproved, value);
    if (invoiced) add(invoicedUnapproved, value);
  }

  return { ...all, unapproved, uninvoiced, invoicedUnapproved };
}
