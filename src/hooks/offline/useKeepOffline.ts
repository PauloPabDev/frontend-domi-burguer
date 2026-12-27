import { useCallback, useEffect, useRef } from 'react';
import type { User } from 'firebase/auth';
import { usePathname } from 'next/navigation';
import { useProducts } from '@/contexts/ProductsContext';
import { BOARD_PATHS } from '@/lib/appShells';
import type { BoardOwner } from '@/lib/offlineBoard';
import {
  cleanOfflineData, missingDetails, saveBoard, saveDetails, saveHistory, saveProducts, touchBoard,
  type LeftOrders,
} from '@/lib/offlineStore';
import { fetchHistory, todaySpan } from '@/services/historyService';
import { fetchDetails } from '@/services/orderDetailsService';
import type { WorkerOrder } from '@/types/worker';

// Los eventos del socket llegan en ráfaga: se guarda una vez al terminar
const SAVE_AFTER_MS = 600;
const TOUCH_EVERY_MS = 30_000;
const CLEAN_EVERY_MS = 60 * 60_000;
// Las pantallas piden primero lo suyo; después se trae lo que nadie pidió
const FILL_AFTER_MS = 5_000;
const HISTORY_AFTER_MS = 4_000;

/**
 * Guarda en el equipo todo lo que llega, cada cosa en su tabla: las órdenes del tiempo real, el
 * historial de hoy, los clientes, las direcciones y los productos. Funciona en cualquier pantalla del
 * trabajador, no solo en el tablero. No cambia ningún estado: no agrega renders.
 */
export function useKeepOffline({
  user, orders, live, kitchenId, getSaveTarget, takeLeft,
}: {
  user: User | null;
  /** Las órdenes como llegan del socket */
  orders: WorkerOrder[];
  live: boolean;
  kitchenId: string | null;
  /** De quién son las órdenes en pantalla y a qué hora estaban al día */
  getSaveTarget: () => { owner: BoardOwner; syncedAt: number } | null;
  /** Entrega, una sola vez, las órdenes que salieron del tablero */
  takeLeft: () => LeftOrders;
}) {
  const { products } = useProducts();
  const pathname = usePathname();

  const now = { user, orders, pathname, live };
  const latest = useRef(now);
  latest.current = now;
  const pending = useRef(false);
  // Día del historial que ya se guardó completo y que el tiempo real mantiene al día
  const syncedDay = useRef<string | null>(null);

  // ── Datos que las órdenes solo traen como id ──
  const failedIds = useRef(new Set<string>());
  const filling = useRef<Promise<void>>(Promise.resolve());
  const fill = useCallback((owner: BoardOwner, list: WorkerOrder[]) => {
    filling.current = filling.current.then(async () => {
      const currentUser = latest.current.user;
      if (!currentUser || !list.length) return;
      const missing = await missingDetails(owner, list);
      if (!missing) return;
      for (const table of Object.keys(missing) as (keyof typeof missing)[]) {
        missing[table] = missing[table].filter((id) => !failedIds.current.has(`${table}:${id}`));
      }
      if (Object.values(missing).every((ids) => ids.length === 0)) return;
      try {
        await fetchDetails(missing, await currentUser.getIdToken(), {
          onBatch: (details) => saveDetails(owner, details),
          onFail: (table, id) => failedIds.current.add(`${table}:${id}`),
        });
      } catch {
        // sin token no hay internet: se intenta de nuevo al reconectar
      }
    });
  }, []);

  // ── Órdenes ──
  const save = useCallback(() => {
    const target = getSaveTarget();
    if (!target) return;
    pending.current = false;
    // Al abrir la app sin internet se va al tablero, aunque lo último que se vio fuera otra pantalla
    const path = latest.current.pathname;
    const board = BOARD_PATHS.includes(path) ? path : BOARD_PATHS.find((p) => path.startsWith(p)) ?? path;
    void saveBoard(target.owner, latest.current.orders, target.syncedAt, board, takeLeft());
  }, [getSaveTarget, takeLeft]);

  useEffect(() => {
    pending.current = true;
    const saveTimer = setTimeout(save, SAVE_AFTER_MS);
    const fillTimer = setTimeout(() => {
      const target = getSaveTarget();
      if (target) fill(target.owner, orders);
    }, FILL_AFTER_MS);
    return () => {
      clearTimeout(saveTimer);
      clearTimeout(fillTimer);
    };
  }, [orders, save, fill, getSaveTarget]);

  // ── Historial de hoy ──
  const syncHistory = useCallback(async () => {
    const target = getSaveTarget();
    const span = target && todaySpan(target.owner.role);
    const currentUser = latest.current.user;
    if (!target || !span || !currentUser) return;
    const askedAt = Date.now();
    try {
      const history = await fetchHistory(target.owner, span, await currentUser.getIdToken());
      await saveHistory(target.owner, span, history, askedAt);
      syncedDay.current = span.days[0];
      fill(target.owner, history);
    } catch {
      // sin historial guardado siguen estando las órdenes del tablero
    }
  }, [getSaveTarget, fill]);

  useEffect(() => {
    syncedDay.current = null;
    failedIds.current.clear();
    if (!live) return;
    const timer = setTimeout(syncHistory, HISTORY_AFTER_MS);
    return () => clearTimeout(timer);
  }, [live, kitchenId, syncHistory]);

  // ── Productos ──
  useEffect(() => {
    if (user && products.size > 0) void saveProducts(user.uid, products.values());
  }, [user, products]);

  useEffect(() => {
    const touchTimer = setInterval(() => {
      const target = getSaveTarget();
      if (!target) return;
      const today = todaySpan(target.owner.role)?.days[0] ?? null;
      const day = syncedDay.current === today ? today : null;
      // Cambió el día con la app abierta, o el servidor no contestó la primera vez
      if (today && !day && latest.current.live) void syncHistory();
      if (!pending.current) void touchBoard(target.owner, target.syncedAt, day);
    }, TOUCH_EVERY_MS);
    const cleanTimer = setInterval(() => {
      const uid = latest.current.user?.uid;
      if (uid) void cleanOfflineData(uid);
    }, CLEAN_EVERY_MS);

    // Al salir de la app (en el celular puede no volver a esta página) se guarda lo que falte
    const onHide = () => {
      if (document.visibilityState === 'hidden' && pending.current) save();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearInterval(touchTimer);
      clearInterval(cleanTimer);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [getSaveTarget, save, syncHistory]);
}
