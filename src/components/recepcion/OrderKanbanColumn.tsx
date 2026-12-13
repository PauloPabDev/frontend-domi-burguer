"use client";

import { useRef, useCallback } from 'react';
import { WorkerOrder, WorkerKitchen, STATUS_CONFIG } from '@/types/worker';
import { OrderStatus } from '@/types/orders';
import { PaymentChange, PaymentChangeRequestInput } from '@/types/paymentChangeRequest';
import { RecepcionOrderCard } from './RecepcionOrderCard';
import { cn } from '@/lib/utils';

interface OrderKanbanColumnProps {
  status: OrderStatus;
  orders: WorkerOrder[];
  kitchens: WorkerKitchen[];
  onStatusChange: (orderId: string, prev: OrderStatus, next: OrderStatus) => Promise<void>;
  onAssignCourier: (orderId: string, courierId: string | null) => Promise<void>;
  onAssignKitchen: (orderId: string, kitchenId: string) => Promise<void>;
  onDelete: (orderId: string, reason?: string) => Promise<void>;
  onPaymentMethodChange?: (orderId: string, previousMethod: string, method: string) => Promise<void>;
  onMarkPaid?: (orderId: string) => Promise<void>;
  onAdminPaymentChange?: (orderId: string, previousMethod: string, change: PaymentChange) => Promise<void>;
  onRequestPaymentChange?: (orderId: string, input: PaymentChangeRequestInput) => Promise<void>;
  /** Columna vacía reducida a una franja vertical (cuando el tablero no cabe a lo ancho) */
  collapsed?: boolean;
}

/** Ancho de una columna expandida (debe coincidir con w-[230px]) */
export const KANBAN_COLUMN_WIDTH = 230;

function blend(a: number, b: number, t: number) {
  return Math.round(a + (b - a) * t);
}

export const OrderKanbanColumn: React.FC<OrderKanbanColumnProps> = ({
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
}) => {
  const cfg = STATUS_CONFIG[status];
  const isEmpty = orders.length === 0;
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

  if (collapsed && isEmpty) {
    return (
      <div
        title={`${cfg.label}: sin órdenes`}
        className={cn('flex flex-col items-center gap-2 shrink-0 h-full w-10 py-3 rounded-xl', cfg.bg)}
      >
        <div className={cn('w-2 h-2 rounded-full shrink-0', cfg.dotColor)} />
        <span className={cn('text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white/60 shrink-0', cfg.color)}>
          0
        </span>
        <span className={cn('text-xs font-bold whitespace-nowrap [writing-mode:vertical-rl]', cfg.color)}>
          {cfg.label}
        </span>
      </div>
    );
  }

  return (
    <div
      className="flex flex-col shrink-0 h-full w-[230px]"
    >
      {/* Column header */}
      <div className={cn('flex items-center gap-2 px-3 py-2 rounded-xl mb-2 shrink-0', cfg.bg)}>
        <div className={cn('w-2 h-2 rounded-full shrink-0', cfg.dotColor)} />
        <span className={cn('text-xs font-bold truncate', cfg.color)}>{cfg.label}</span>
        <span className={cn('text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white/60 shrink-0', cfg.color)}>
          {orders.length}
        </span>
      </div>

      {isEmpty && (
        <div className="flex-1 rounded-2xl border border-dashed border-neutral-black-20 flex items-start justify-center pt-6 text-xs text-neutral-black-40">
          Sin órdenes
        </div>
      )}

      {/* Cards */}
      {!isEmpty && (
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="kanban-scroll space-y-2 flex-1 overflow-y-auto pr-0.5"
        >
          {orders.map((order) => (
            <RecepcionOrderCard
              key={order.id}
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
            />
          ))}
        </div>
      )}
    </div>
  );
};
