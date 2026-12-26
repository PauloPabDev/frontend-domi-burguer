"use client";

import { useState } from 'react';
import Image from 'next/image';
import { Bike, ChevronDown, ChevronRight, CreditCard, MapPin } from 'lucide-react';
import { WorkerOrder, PAYMENT_LABELS, STATUS_CONFIG } from '@/types/worker';
import { formatTime } from '@/lib/dates';
import { OrderNumberChip, OrderClientChip } from '@/components/ui/OrderClientChips';
import { OrderStatusBadge } from '@/components/ui/OrderStatusBadge';
import { PAYMENT_LOGOS } from '@/components/ui/OrderPaymentRow';
import { formatCOP } from '@/components/ui/OrderItemsList';
import { cn } from '@/lib/utils';
import { courierLabel, paymentStatusLabel, readableName, summarizeItems } from '../orderRowData';

function PaymentBadge({ order }: { order: WorkerOrder }) {
  const paid = order.payment?.status === 'approved';
  const logo = PAYMENT_LOGOS[order.paymentMethod];
  return (
    <span
      className={cn(
        'flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold whitespace-nowrap',
        paid ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800',
      )}
    >
      {logo ? (
        <Image src={logo.src} alt="" width={14} height={14} className="object-contain rounded-sm shrink-0" />
      ) : (
        <CreditCard size={12} className="shrink-0" aria-hidden="true" />
      )}
      {PAYMENT_LABELS[order.paymentMethod] ?? (order.paymentMethod || 'Sin método')} · {paymentStatusLabel(order.payment?.status)}
    </span>
  );
}

/**
 * Fila de Contabilidad: número, cliente, estado, pago, total, hora, domiciliario y productos a la vista.
 * Al tocarla se despliega con las adiciones de cada producto y la dirección, y desde ahí se abre el
 * detalle completo. Historial usa su propia fila, más corta (OrderRow).
 */
export function AccountingOrderRow({
  order,
  onOpen,
}: {
  order: WorkerOrder;
  onOpen: (order: WorkerOrder) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = `contabilidad-${order.id}-detalle`;
  const toggle = () => setExpanded((v) => !v);
  const products = summarizeItems(order.orderItems);
  const hasCourier = !!order.courierId || !!order.courier;
  const address = order.location?.address ?? order.deliveryAddress?.address;

  return (
    <div
      className={cn(
        'bg-white border border-neutral-black-10 rounded-2xl shadow-sm transition-shadow border-l-4',
        expanded ? 'shadow-md' : 'hover:shadow-md',
      )}
      style={{ borderLeftColor: STATUS_CONFIG[order.status]?.hex ?? '#e5e5e5' }}
    >
      {/* Un clic en cualquier parte la despliega (los chips tienen su propio menú) */}
      <div onClick={toggle} className="cursor-pointer space-y-2 px-3 py-2.5 sm:px-4">
        {/* Celular: número, cliente, total y hora arriba; estado y pago debajo. Computador: todo en una línea. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 md:flex-nowrap">
          <OrderNumberChip orderNumber={order.dailyOrderNumber} order={order} />

          <div className="flex min-w-0 flex-1 md:max-w-[220px] md:flex-initial">
            <OrderClientChip
              name={order.client?.name ?? order.user?.name}
              phone={order.client?.phone ?? order.user?.phone}
              clientId={order.clientId}
              avatarSrc={order.clientId ? order.client?.photoURL : order.user?.photoURL}
              isUser={!order.clientId && !!order.userId}
              origin={order.origin}
              size="sm"
              className="w-auto max-w-full shrink"
            />
          </div>

          <div className="order-1 flex shrink-0 basis-full flex-wrap items-center gap-2 md:order-none md:grow md:basis-auto">
            <OrderStatusBadge status={order.status} className="px-2.5 py-1 text-xs whitespace-nowrap" />
            <PaymentBadge order={order} />
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <span className="flex flex-col items-end whitespace-nowrap">
              <span className="text-sm font-bold text-neutral-black-80">{formatCOP(order.totalPrice)}</span>
              <span className="text-xs font-semibold text-neutral-500">{formatTime(order.createdAt)}</span>
            </span>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); toggle(); }}
              aria-expanded={expanded}
              aria-controls={detailsId}
              aria-label={`${expanded ? 'Ocultar' : 'Mostrar'} detalle del pedido #${order.dailyOrderNumber}`}
              className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-black-50 hover:bg-neutral-black-10 transition-colors"
            >
              <ChevronDown size={16} className={cn('transition-transform', expanded && 'rotate-180')} />
            </button>
          </div>
        </div>

        {/* Quién lo llevó y qué llevó */}
        <div className="flex flex-col gap-1 text-sm text-neutral-black-80 md:flex-row md:gap-4">
          <span className={cn('flex shrink-0 items-center gap-1.5 font-semibold', !hasCourier && 'font-normal text-neutral-500')}>
            <Bike size={14} className="shrink-0" aria-hidden="true" />
            <span className="sr-only">Domiciliario: </span>
            <span className="md:max-w-[180px] md:truncate">{courierLabel(order)}</span>
          </span>
          <span className="line-clamp-2 min-w-0">
            <span className="sr-only">Productos: </span>
            {products.text}
            {products.extras && <span className="text-neutral-500"> ({products.extras})</span>}
          </span>
        </div>
      </div>

      {expanded && (
        <div id={detailsId} className="space-y-3 border-t border-neutral-black-10 px-3 py-3 text-sm sm:px-4">
          <ul className="space-y-1.5">
            {order.orderItems.map((item, i) => (
              <li key={i} className="text-neutral-black-80">
                <span className="font-semibold">{item.quantity} {readableName(item.name)}</span>
                {!!item.complements?.length && (
                  <span className="block pl-4 text-xs text-neutral-600">
                    {item.complements
                      .map((c) => `${c.quantity > 1 ? `${c.quantity} ` : ''}${readableName(c.name)}`)
                      .join(', ')}
                  </span>
                )}
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {address && (
              <span className="flex min-w-0 items-center gap-1.5 text-xs text-neutral-600">
                <MapPin size={12} className="shrink-0" aria-hidden="true" />
                {address}
              </span>
            )}
            <button
              type="button"
              onClick={() => onOpen(order)}
              className="ml-auto flex shrink-0 items-center gap-1 rounded-xl bg-neutral-black-3 px-3 py-1.5 text-xs font-semibold text-neutral-black-80 hover:bg-neutral-black-10 transition-colors"
            >
              Ver pedido completo
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
