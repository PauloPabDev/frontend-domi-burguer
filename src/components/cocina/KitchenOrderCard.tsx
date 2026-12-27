"use client";

import { WorkerOrder, STATUS_CONFIG } from '@/types/worker';
import { OrderStatus } from '@/types/orders';
import { OrderItemsCompactList } from '@/components/ui/OrderItemsCompactList';
import { OrderElapsedTime } from '@/components/ui/OrderElapsedTime';
import { OrderComment } from '@/components/ui/OrderComment';
import { OrderActionButtons } from '@/components/ui/OrderActionButtons';
import { OrderClientChip, getClientOriginKey, cardOriginColorMap } from '@/components/ui/OrderClientChips';
import { cn } from '@/lib/utils';

interface KitchenOrderCardProps {
  order: WorkerOrder;
  onStatusChange?: (orderId: string, prev: OrderStatus, next: OrderStatus) => Promise<void>;
}

const COOK_TRANSITIONS: Partial<Record<OrderStatus, { next: OrderStatus; label: string; variant: 'primary' | 'dark' }>> = {
  fresh: { next: 'preparing', label: 'Preparar', variant: 'primary' },
  preparing: { next: 'ready_for_pickup', label: 'Listo para despacho', variant: 'dark' },
};

// Misma estructura que recepción y domiciliario, sin precios, dirección ni hora de creación:
// cocina solo necesita qué preparar, para quién y cuánto lleva.
// 16px laterales, 12px verticales por sección.
// El radio de la card (24px) = radio de los botones (8px) + padding lateral (16px), para que sean concéntricos.
const SECTION = 'border-t border-neutral-black-10 px-4 py-3';

export const KitchenOrderCard: React.FC<KitchenOrderCardProps> = ({ order, onStatusChange }) => {
  const transition = COOK_TRANSITIONS[order.status];
  const statusConfig = STATUS_CONFIG[order.status];
  const isUser = !order.clientId && !!order.userId;
  const cardColor = cardOriginColorMap[getClientOriginKey(isUser, order?.origin)];

  return (
    // El estado se lee por el color del borde (los 4 lados); el fondo sigue indicando el origen del cliente.
    // La card llena el alto de su fila y el pedido absorbe lo que sobra: la acción queda siempre abajo,
    // a la misma altura en todas las cards de la fila.
    <div
      className={cn(
        'h-full flex flex-col rounded-3xl border-[3px] shadow-sm overflow-hidden',
        cardColor ?? 'bg-white'
      )}
      style={{ borderColor: statusConfig?.hex }}
    >
      <div className="px-4 py-3 space-y-2.5">
        {/* 1. Identificación: número · nombre del cliente · tiempo transcurrido */}
        <div className="flex items-center gap-2 min-w-0">
          <span className="shrink-0 min-w-8 h-8 px-2 flex items-center justify-center bg-primary-red rounded-full text-base font-bold text-white">
            {order.dailyOrderNumber}
          </span>
          <div className="flex-1 min-w-0">
            <OrderClientChip
              name={order.client?.name ?? order.user?.name}
              phone={order.client?.phone ?? order.user?.phone}
              clientId={order.clientId}
              avatarSrc={order.clientId ? order.client?.photoURL : order.user?.photoURL}
              showAvatar={false}
              isUser={isUser}
              origin={order?.origin}
              size="sm"
            />
          </div>
          <OrderElapsedTime createdAt={order.createdAt} status={order.status} className="shrink-0 text-sm leading-none" />
        </div>

        {/* Comentario completo: suele traer instrucciones de preparación */}
        {order.comment && <OrderComment comment={order.comment} />}
      </div>

      {/* 2. Pedido (sin precios), tamaño grande para leer de lejos */}
      <div className={cn(SECTION, 'flex-1')}>
        <OrderItemsCompactList items={order.orderItems} size="lg" />
      </div>

      {/* 3. Acción */}
      {transition && onStatusChange && (
        <div className={cn(SECTION, 'bg-neutral-black-5/60')}>
          <OrderActionButtons
            label={transition.label}
            variant={transition.variant}
            size="md"
            fullWidth
            buttonClassName="rounded-lg"
            onConfirm={() => onStatusChange(order.id, order.status, transition.next)}
          />
        </div>
      )}
    </div>
  );
};
