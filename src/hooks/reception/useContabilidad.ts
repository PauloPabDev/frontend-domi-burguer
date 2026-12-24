"use client";

import { useState, useCallback, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { WorkerOrder } from '@/types/worker';
import { WorkerOrderService } from '@/services/workerOrderService';

export const useContabilidad = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<WorkerOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Solo cuenta la última consulta: si se cambian las fechas rápido, una respuesta vieja no pisa a la nueva
  const lastRequest = useRef(0);

  const fetchOrders = useCallback(async (startDate: string, endDate: string, kitchenId?: string) => {
    if (!user) return;
    const requestId = ++lastRequest.current;
    setLoading(true);
    setError(null);
    try {
      const token = await user.getIdToken();
      const { body } = await WorkerOrderService.getOrdersByDay(token, startDate, endDate, kitchenId);
      const normalized = (body ?? []).map((o) => {
        const raw = o as WorkerOrder & { assignedCourierUserId?: string };
        if (!o.courierId && raw.assignedCourierUserId) {
          return { ...o, courierId: raw.assignedCourierUserId };
        }
        return o;
      });
      if (requestId !== lastRequest.current) return;
      setOrders(normalized);
    } catch (e) {
      if (requestId !== lastRequest.current) return;
      setError(e instanceof Error ? e.message : 'Error al cargar pedidos');
    } finally {
      if (requestId === lastRequest.current) setLoading(false);
    }
  }, [user]);

  return { orders, loading, error, fetchOrders };
};
