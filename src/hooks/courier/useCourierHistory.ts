import { useMemo } from 'react';
import { CourierStats } from '@/types/courier';
import { useHistory } from '@/hooks/offline/useHistory';
import { calendarDaySpan } from '@/lib/historySpan';
import { getStartOfDay } from '@/lib/dates';

/** Pedidos de hoy del domiciliario. Sin internet, los guardados de hoy o, si no hay, los de ayer. */
export const useCourierHistory = () => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const spans = [calendarDaySpan(new Date()), calendarDaySpan(yesterday)];
  const { orders, span, ...history } = useHistory('courier', null, spans);

  const stats: CourierStats = useMemo(() => ({
    earnings: orders.reduce((sum, o) => sum + (o.delivery.price || 0), 0),
    deliveries: orders.length,
    totalDistance: orders.reduce((sum, o) => sum + (o.delivery.distance || 0), 0),
  }), [orders]);

  const day = new Date(span?.from ?? spans[0].from);

  return { orders, stats, day, isToday: day >= getStartOfDay(), ...history };
};
