"use client";

import { memo, useRef, useCallback } from 'react';
import { WorkerOrder, WorkerKitchen, STATUS_CONFIG } from '@/types/worker';
import { OrderStatus } from '@/types/orders';
import { PaymentChange, PaymentChangeRequestInput } from '@/types/paymentChangeRequest';
import { RecepcionOrderCard } from './RecepcionOrderCard';
import { cn } from '@/lib/utils';
import type { OrderMatches } from '@/lib/orderSearch';

interface OrderKanbanColumnProps {
  status: OrderStatus;
  orders: WorkerOrder[];
  kitchens: WorkerKitchen[];
  onStatusChange: (orderId: string, prev: OrderStatus, next: OrderStatus) => Promise<void>;
  onAssignCourier: (orderId: string, courierId: string | null) => Promise<void>;
  onAssignKitchen: (orderId: string, kitchenId: string) => Promise<void>;
  onDelete: (orderId: string) => Promise<void>;
  onPaymentMethodChange?: (orderId: string, previousMethod: string, method: string) => Promise<void>;
  onMarkPaid?: (orderId: string) => Promise<void>;
  onAdminPaymentChange?: (orderId: string, previousMethod: string, change: PaymentChange) => Promise<void>;
  onRequestPaymentChange?: (orderId: string, input: PaymentChangeRequestInput) => Promise<void>;
  /** Columna vacía reducida a una franja vertical (cuando el tablero no cabe a lo ancho) */
  collapsed?: boolean;
  /**
   * Resultado del buscador (null: no se está buscando). Las cards que no coinciden se ocultan
   * sin desmontarlas: filtrar y quitar el filtro no las vuelve a crear ni les borra el estado.
   */
  matches?: OrderMatches | null;
  /** Card que se señala un momento (pedido nuevo al quitar el filtro) */
  focusOrderId?: string | null;
}

/** Ancho de una columna expandida (debe coincidir con w-[230px]) */
export const KANBAN_COLUMN_WIDTH = 230;

/** Aro amarillo sobre la card que se acaba de traer a la vista */
export const FOCUS_RING =
  'relative after:absolute after:inset-0 after:rounded-[20px] after:ring-4 after:ring-inset after:ring-accent-yellow-100 after:pointer-events-none';

function blend(a: number, b: number, t: number) {
  return Math.round(a + (b - a) * t);
}

export const OrderKanbanColumn = memo(function OrderKanbanColumn({
  status,
  orders,
  kitchens,
  onStatusChange,
  onAssignCourier,
  onAssignKitchen,
  onDelete,
  onPaymentMethodChange,
  onMarkPaid,
  onAdminPaymentChange,
  onRequestPaymentChange,
  collapsed = false,
  matches = null,
  focusOrderId = null,
}: OrderKanbanColumnProps) {
  const cfg = STATUS_CONFIG[status];
  const count = matches ? orders.filter((o) => matches.has(o.id)).length : orders.length;
  const isEmpty = count === 0;
  // Al buscar, las columnas sin coincidencias se pliegan (en celular se ocultan)
  const slim = isEmpty && (collapsed || !!matches);
  const scrollRef = useRef<HTMLDivElement>(null);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 0) return;

    // Curva cuadrática: el color cambia más rápido cerca del fondo
    const pct = Math.min(el.scrollTop / max, 1);
    const eased = pct ** 1.8;

    // gris neutro → rojo
    const r = blend(212, 239, eased);
    const g = blend(212, 68, eased);
    const b = blend(212, 68, eased);

    el.style.setProperty('--scroll-thumb', `rgb(${r} ${g} ${b})`);
  }, []);

  return (
    <div
      className={cn(
        'shrink-0 h-full',
        slim ? 'w-10' : 'flex flex-col w-[230px]',
        // En celular los resultados van uno debajo de otro: ninguno queda escondido a la derecha
        matches && (isEmpty ? 'max-md:hidden' : 'max-md:w-full max-md:h-auto'),
      )}
    >
      {slim ? (
        <div
          title={`${cfg.label}: ${matches ? 'sin coincidencias' : 'sin órdenes'}`}
          className={cn('flex flex-col items-center gap-2 h-full py-3 rounded-xl', cfg.bg)}
        >
          <div className={cn('w-2 h-2 rounded-full shrink-0', cfg.dotColor)} />
          <span className={cn('text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white/60 shrink-0', cfg.color)}>
            0
          </span>
          <span className={cn('text-xs font-bold whitespace-nowrap [writing-mode:vertical-rl]', cfg.color)}>
            {cfg.label}
          </span>
        </div>
      ) : (
        <div className={cn('flex items-center gap-2 px-3 py-2 rounded-xl mb-2 shrink-0', cfg.bg)}>
          <div className={cn('w-2 h-2 rounded-full shrink-0', cfg.dotColor)} />
          <span className={cn('text-xs font-bold truncate', cfg.color)}>{cfg.label}</span>
          <span className={cn('text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white/60 shrink-0', cfg.color)}>
            {count}
          </span>
        </div>
      )}

      {isEmpty && !slim && (
        <div className="flex-1 rounded-2xl border border-dashed border-neutral-black-20 flex items-start justify-center pt-6 text-xs text-neutral-black-40">
          Sin órdenes
        </div>
      )}

      {/* Cards */}
      {orders.length > 0 && (
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          hidden={isEmpty}
          className={cn('kanban-scroll space-y-2 flex-1 overflow-y-auto pr-0.5', matches && 'max-md:overflow-visible')}
        >
          {orders.map((order) => {
            const match = matches?.get(order.id);
            return (
              <div
                key={order.id}
                data-order-id={order.id}
                hidden={!!matches && !match}
                className={cn(focusOrderId === order.id && FOCUS_RING)}
              >
                <RecepcionOrderCard
                  order={order}
                  kitchens={kitchens}
                  onStatusChange={onStatusChange}
                  onAssignCourier={onAssignCourier}
                  onAssignKitchen={onAssignKitchen}
                  onDelete={onDelete}
                  onPaymentMethodChange={onPaymentMethodChange}
                  onMarkPaid={onMarkPaid}
                  onAdminPaymentChange={onAdminPaymentChange}
                  onRequestPaymentChange={onRequestPaymentChange}
                  match={match}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});
