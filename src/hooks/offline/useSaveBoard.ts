import { useCallback, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useSocket } from '@/contexts/SocketContext';
import { saveBoard, touchBoard } from '@/lib/offlineStore';
import { WorkerOrder } from '@/types/worker';

// Los eventos del socket y los datos de la API llegan en ráfaga: se guarda una vez al terminar
const SAVE_AFTER_MS = 600;
const TOUCH_EVERY_MS = 30_000;

/**
 * Guarda en el equipo las órdenes que se están viendo (ya con nombre, teléfono y dirección), para
 * mostrarlas si la app se abre sin internet. No pinta nada ni cambia estado: no agrega renders.
 */
export function useSaveBoard(orders: WorkerOrder[]) {
  const { getSaveTarget, orders: socketOrders } = useSocket();
  const path = usePathname();
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  // Las órdenes completadas llegan un instante después que las del socket: en ese instante no se guarda
  const inStep = orders.length === socketOrders.length;
  const inStepRef = useRef(inStep);
  inStepRef.current = inStep;
  const pending = useRef(false);

  const save = useCallback(() => {
    const target = getSaveTarget();
    if (!target || !inStepRef.current) return;
    pending.current = false;
    void saveBoard(target.owner, ordersRef.current, target.syncedAt, path);
  }, [getSaveTarget, path]);

  useEffect(() => {
    pending.current = true;
    const timer = setTimeout(save, SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [orders, inStep, save]);

  useEffect(() => {
    const timer = setInterval(() => {
      const target = getSaveTarget();
      if (target && !pending.current) void touchBoard(target.owner, target.syncedAt);
    }, TOUCH_EVERY_MS);

    // Al salir de la app (en el celular puede no volver a esta página) se guarda lo que falte
    const onHide = () => {
      if (document.visibilityState === 'hidden' && pending.current) save();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [getSaveTarget, save]);
}
