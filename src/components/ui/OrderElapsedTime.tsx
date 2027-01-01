"use client";

import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { OrderStatus } from '@/types/orders';
import { cn } from '@/lib/utils';
import { useBusinessSetting } from '@/store/businessSettingsStore';

// Estados en los que el tiempo transcurrido sigue siendo relevante
const TIMED_STATUSES: OrderStatus[] = ['fresh', 'preparing', 'ready_for_pickup', 'dispatched'];

function useElapsedMinutes(createdAt: string, active: boolean) {
  const getMinutes = () => Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / 60_000));
  const [minutes, setMinutes] = useState(getMinutes);

  useEffect(() => {
    if (!active) return;
    setMinutes(getMinutes());
    const id = setInterval(() => setMinutes(getMinutes()), 30_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createdAt, active]);

  return minutes;
}

interface OrderElapsedTimeProps {
  createdAt: string;
  status: OrderStatus;
  className?: string;
}

/** Minutos desde que se creó la orden; ámbar y rojo según los minutos de la configuración del negocio. Oculto en estados finales. */
export function OrderElapsedTime({ createdAt, status, className }: OrderElapsedTimeProps) {
  const active = TIMED_STATUSES.includes(status);
  const elapsed = useElapsedMinutes(createdAt, active);
  const warnMinutes = useBusinessSetting('orders.warnMinutes');
  const lateMinutes = useBusinessSetting('orders.lateMinutes');

  if (!active) return null;

  return (
    <span
      className={cn(
        'flex items-center gap-0.5 font-bold',
        elapsed >= lateMinutes
          ? 'text-primary-red'
          : elapsed >= warnMinutes
            ? 'text-amber-600'
            : 'text-neutral-black-100',
        className,
      )}
    >
      <Clock size={10} />
      {elapsed}m
    </span>
  );
}
