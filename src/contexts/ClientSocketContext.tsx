"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import { ConnectionStatus } from '@/types/courier';
import { RawSocketOrder } from '@/types/rawSocketOrder';
import { useAuth } from '@/contexts/AuthContext';
import { getSocketUrl, SOCKET_OPTIONS } from '@/utils/socketConfig';
import { OrderService } from '@/services/orderService';
import { getLiveStatus, LiveNotice, LiveSnapshot, noticeFor } from '@/lib/liveOrderStatus';
import { LiveOrderToasts, LiveToast } from '@/components/orders/LiveOrderToasts';

/** Estado en vivo de un pedido del cliente, sin datos internos (solo si tiene domiciliario, no quién) */
export interface LiveOrderState extends LiveSnapshot {
  id: string;
  dailyOrderNumber?: number;
  /** Cuándo se supo el último dato (ms) */
  updatedAt: number;
  connected: boolean;
  /** Desde cuándo está sin conexión (ms), o null */
  disconnectedSince: number | null;
}

/** Lo mínimo de un pedido para empezar a seguirlo, venga del socket o de la API */
export interface WatchableOrder {
  id: string;
  status: string;
  dailyOrderNumber?: number;
  assignedCourierUserId?: string | null;
}

interface ClientSocketContextType {
  socket: Socket | null;
  connectionStatus: ConnectionStatus;
  /** Pedidos en curso que se están escuchando en vivo, por id */
  liveOrders: Record<string, LiveOrderState>;
  /** Empieza a escuchar en vivo los pedidos que sigan en curso (los terminados se ignoran) */
  watchOrders: (orders: WatchableOrder[]) => void;
  /** Vuelve a pedir el pedido a la API (botón Actualizar) */
  refreshOrder: (orderId: string) => Promise<void>;
}

const ClientSocketContext = createContext<ClientSocketContextType>({
  socket: null,
  connectionStatus: 'IDLE',
  liveOrders: {},
  watchOrders: () => {},
  refreshOrder: async () => {},
});

export const useClientSocket = () => useContext(ClientSocketContext);

const TOAST_DURATION_MS = 4500;
const OFFLINE_POLL_MS = 30_000;

// En Mis pedidos y en el detalle la tarjeta cambia sola: ahí no hace falta el aviso de arriba
const showsOrderOnScreen = (pathname: string | null) => !!pathname && pathname.startsWith('/orders');

export const ClientSocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const pathname = usePathname();
  const socketRef = useRef<Socket | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('IDLE');
  // Se actualiza en cada render (no en un efecto) para que emitLogin siempre
  // lea la ruta más reciente, sin depender de que un efecto ya haya corrido.
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  // Evita duplicar el primer envío de página: el login inicial ya la manda.
  const hasSkippedInitialPageEffect = useRef(false);

  // Un socket por pedido en curso: hoy la API solo avisa los cambios de estado en la sala de cada pedido
  const watchersRef = useRef<Map<string, Socket>>(new Map());
  const liveRef = useRef<Record<string, LiveOrderState>>({});
  const [liveOrders, setLiveOrders] = useState<Record<string, LiveOrderState>>({});
  const [toasts, setToasts] = useState<LiveToast[]>([]);
  const toastSeq = useRef(0);

  const pushToast = useCallback((notice: LiveNotice, orderId: string) => {
    const id = ++toastSeq.current;
    // un aviso por pedido a la vez: el nuevo reemplaza al anterior, igual que el push
    setToasts((prev) => [...prev.filter((t) => t.orderId !== orderId), { ...notice, id, orderId }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), TOAST_DURATION_MS);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const stopWatching = useCallback((orderId: string) => {
    const watcher = watchersRef.current.get(orderId);
    if (!watcher) return;
    watcher.removeAllListeners();
    watcher.io.removeAllListeners();
    watcher.disconnect();
    watchersRef.current.delete(orderId);
  }, []);

  /** Aplica un dato nuevo del pedido y avisa arriba si cambió algo que el cliente deba saber */
  const applyUpdate = useCallback((orderId: string, patch: Partial<LiveOrderState>, opts: { whileAway?: boolean } = {}) => {
    const previous = liveRef.current[orderId];
    if (!previous) return;
    const next: LiveOrderState = { ...previous, ...patch, updatedAt: Date.now() };
    liveRef.current = { ...liveRef.current, [orderId]: next };
    setLiveOrders(liveRef.current);

    const notice = noticeFor(previous, next, next.dailyOrderNumber, opts);
    if (notice && !showsOrderOnScreen(pathnameRef.current)) pushToast(notice, orderId);

    if (getLiveStatus(next.status).finished) stopWatching(orderId);
  }, [pushToast, stopWatching]);

  const setConnection = useCallback((orderId: string, connected: boolean) => {
    const previous = liveRef.current[orderId];
    if (!previous || previous.connected === connected) return;
    const next = { ...previous, connected, disconnectedSince: connected ? null : Date.now() };
    liveRef.current = { ...liveRef.current, [orderId]: next };
    setLiveOrders(liveRef.current);
  }, []);

  const refreshOrder = useCallback(async (orderId: string, opts: { whileAway?: boolean } = {}) => {
    if (!user || !liveRef.current[orderId]) return;
    try {
      const token = await user.getIdToken();
      const { body } = await OrderService.getOrderById(orderId, token);
      const order = body as typeof body & { assignedCourierUserId?: string | null };
      applyUpdate(orderId, { status: order.status, courierAssigned: !!order.assignedCourierUserId }, opts);
    } catch {
      // sin red: queda el último dato conocido y la señal sigue en "Sin conexión"
    }
  }, [user, applyUpdate]);

  const startWatching = useCallback((order: WatchableOrder) => {
    if (!user || !order?.id || watchersRef.current.has(order.id)) return;
    if (getLiveStatus(order.status).finished) return;

    liveRef.current = {
      ...liveRef.current,
      [order.id]: liveRef.current[order.id] ?? {
        id: order.id,
        status: order.status,
        courierAssigned: !!order.assignedCourierUserId,
        dailyOrderNumber: order.dailyOrderNumber,
        updatedAt: Date.now(),
        connected: false,
        disconnectedSince: Date.now(),
      },
    };
    setLiveOrders(liveRef.current);

    const watcher = io(`${getSocketUrl()}/apiV2`, SOCKET_OPTIONS);
    watchersRef.current.set(order.id, watcher);
    let hadConnected = false;

    watcher.on('connect', async () => {
      setConnection(order.id, true);
      const token = await user.getIdToken();
      watcher.emit('login', { token, role: 'client', orderId: order.id, page: pathnameRef.current });
      // al volver de un corte, lo que pasó mientras tanto sale en un solo aviso
      if (hadConnected) refreshOrder(order.id, { whileAway: true });
      hadConnected = true;
    });
    watcher.on('disconnect', () => setConnection(order.id, false));
    watcher.on('connect_error', () => setConnection(order.id, false));

    // order/remove llega en cada cambio de estado; order/update cuando se edita el pedido
    // (productos, pago, domiciliario). De los dos se toma solo el estado y si tiene domiciliario.
    const onOrder = (raw: RawSocketOrder) => {
      if (!raw || raw.id !== order.id) return;
      applyUpdate(order.id, {
        status: raw.status,
        ...(raw.assignedCourierUserId !== undefined && { courierAssigned: !!raw.assignedCourierUserId }),
      });
    };
    watcher.on('order/update', onOrder);
    watcher.on('order/remove', onOrder);
    watcher.on('order/delete', (raw: RawSocketOrder) => {
      if (raw?.id === order.id) applyUpdate(order.id, { status: 'deleted' });
    });
  }, [user, applyUpdate, refreshOrder, setConnection]);

  const watchOrders = useCallback((orders: WatchableOrder[]) => {
    orders.forEach(startWatching);
  }, [startWatching]);

  const emitLogin = useCallback(async () => {
    if (!socketRef.current?.connected || !user) return;
    const token = await user.getIdToken();
    socketRef.current.emit('login', { token, role: 'client', page: pathnameRef.current });
  }, [user]);

  useEffect(() => {
    if (!user) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setSocket(null);
      setConnectionStatus('IDLE');
      return;
    }

    const socketUrl = getSocketUrl();
    const instance = io(`${socketUrl}/apiV2`, SOCKET_OPTIONS);
    socketRef.current = instance;
    setSocket(instance);
    setConnectionStatus('CONNECTING');

    instance.on('connect', () => {
      setConnectionStatus('CONNECTED');
      emitLogin();
    });

    instance.on('disconnect', (reason) => {
      setConnectionStatus(reason === 'io client disconnect' ? 'DISCONNECTED' : 'RECONNECTING');
    });

    instance.on('connect_error', () => {
      setConnectionStatus('DISCONNECTED');
    });

    instance.io.on('reconnect_attempt', () => {
      setConnectionStatus('RECONNECTING');
    });

    instance.io.on('reconnect', () => {
      setConnectionStatus('CONNECTED');
      emitLogin();
    });

    // Pedidos en curso del cliente al conectar. Antes salía un aviso genérico por cada uno en cada
    // conexión; ahora solo se empiezan a escuchar y avisan cuando de verdad cambian.
    instance.on('order/init', (raws: RawSocketOrder[]) => {
      if (Array.isArray(raws)) watchOrders(raws);
    });

    const watchers = watchersRef.current;
    return () => {
      instance.removeAllListeners();
      instance.io.removeAllListeners();
      instance.disconnect();
      socketRef.current = null;
      Array.from(watchers.keys()).forEach(stopWatching);
      liveRef.current = {};
      setLiveOrders({});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Al volver a la app (el celular la tenía en segundo plano) se revisan los pedidos en curso
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      Object.keys(liveRef.current).forEach((id) => refreshOrder(id, { whileAway: true }));
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refreshOrder]);

  // Sin conexión por un rato: se consulta la API cada 30 s mientras la página esté a la vista
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      Object.values(liveRef.current)
        .filter((o) => !o.connected && o.disconnectedSince !== null && Date.now() - o.disconnectedSince >= OFFLINE_POLL_MS)
        .forEach((o) => refreshOrder(o.id, { whileAway: true }));
    }, OFFLINE_POLL_MS);
    return () => clearInterval(timer);
  }, [refreshOrder]);

  // Informa cambios de ruta posteriores al login inicial (que ya mandó la
  // página de entrada). Si el socket está desconectado en este instante no
  // pasa nada: el próximo login/reconexión ya manda la página correcta vía
  // pathnameRef.
  useEffect(() => {
    if (!hasSkippedInitialPageEffect.current) {
      hasSkippedInitialPageEffect.current = true;
      return;
    }
    if (socketRef.current?.connected) {
      socketRef.current.emit('presence/page', { page: pathname });
    }
  }, [pathname]);

  return (
    <ClientSocketContext.Provider value={{ socket, connectionStatus, liveOrders, watchOrders, refreshOrder }}>
      {children}
      <LiveOrderToasts toasts={toasts} onDismiss={dismissToast} />
    </ClientSocketContext.Provider>
  );
};
