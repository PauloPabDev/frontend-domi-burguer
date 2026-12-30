"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import { addToast } from '@heroui/toast';
import { ConnectionStatus } from '@/types/courier';
import { RawSocketOrder } from '@/types/rawSocketOrder';
import { WorkerOrder } from '@/types/worker';
import { CourierLocation } from '@/types/courierLocation';
import {
  PaymentChangeRequest,
  PaymentChangeRequestInput,
  PaymentChangeRequestResult,
  PaymentChangeResolution,
  SocketAck,
  SocketMessage,
} from '@/types/paymentChangeRequest';
import { PointsGrantRequest, PointsGrantRequestInput, PointsGrantRequestResult } from '@/types/pointsGrantRequest';
import { CajaCloseRequestMessage } from '@/types/caja';
import { CajaService } from '@/services/cajaService';
import { useAuth } from '@/contexts/AuthContext';
import { normalizeSocketOrder, normalizeSocketOrders } from '@/utils/normalizeSocketOrder';
import {
  playOrderNotification,
  playKitchenNotification,
  playSuccessNotification,
  playAlertNotification,
} from '@/utils/notificationSound';
import { getSocketUrl, SOCKET_OPTIONS } from '@/utils/socketConfig';
import { useBoardStatus } from '@/hooks/offline/useBoardStatus';
import { BoardReadOnlyProvider } from '@/contexts/BoardReadOnlyContext';
import type { BoardStatus } from '@/lib/boardStatus';
import { useKeepOffline } from '@/hooks/offline/useKeepOffline';
import { isBoardRole, type BoardOwner, type Details } from '@/lib/offlineBoard';
import { loadBoard, saveDetails, type LeftOrders } from '@/lib/offlineStore';

// Tiempo máximo esperando la respuesta (ack) del servidor a una solicitud
const ACK_TIMEOUT_MS = 10_000;

// Si no se pudo renovar el token al reconectar, cada cuánto se reintenta entrar
const LOGIN_RETRY_MS = 5_000;

interface SocketContextType {
  orders: WorkerOrder[];
  /** true cuando ya hay lista de pedidos, del servidor o guardada (distingue "cargando" de "sin pedidos") */
  ordersReady: boolean;
  connectionStatus: ConnectionStatus;
  /** Qué tan al día están las órdenes que se ven */
  boardStatus: BoardStatus;
  /** Última vez (ms) que las órdenes estuvieron al día. Solo importa cuando boardStatus no es 'live'. */
  lastSyncAt: number | null;
  /** 'saved': las órdenes en pantalla salieron de este equipo, no del servidor */
  ordersSource: 'server' | 'saved';
  /** Guarda en el equipo los clientes, direcciones… que una pantalla acaba de traer de la API */
  keepDetails: (details: Details) => void;
  reconnect: () => void;
  changeKitchen: (kitchenId: string | null) => void;
  /** Ubicación en vivo de domiciliarios (Traccar). Solo se llena para recepción/admin. */
  courierLocations: CourierLocation[];
  /** Solicitudes de cambio de pago pendientes. Solo les llegan a los admins. */
  paymentRequests: PaymentChangeRequest[];
  /** Recepción le pide a un admin cambiar el método o el estado del pago de una orden */
  requestPaymentChange: (
    orderId: string,
    input: PaymentChangeRequestInput
  ) => Promise<{ requestId: string; adminsOnline: number }>;
  /** Admin aprueba (el backend aplica el cambio) o rechaza una solicitud */
  resolvePaymentRequest: (requestId: string, resolution: PaymentChangeResolution) => Promise<void>;
  /** Solicitudes de puntos sobre el tope diario de recepción pendientes. Solo les llegan a los admins. */
  pointsRequests: PointsGrantRequest[];
  /** Recepción le pide a un admin aprobar puntos por encima de su tope diario */
  requestPointsGrant: (input: PointsGrantRequestInput) => Promise<{ requestId: string; adminsOnline: number }>;
  /** Admin aprueba (el backend suma los puntos) o rechaza una solicitud de puntos */
  resolvePointsRequest: (requestId: string, resolution: PaymentChangeResolution) => Promise<void>;
  /** Cierres de caja que esperan al administrador (se guardan en la base). Solo les llegan a los admins. */
  cashCloseRequests: CajaCloseRequestMessage[];
  /** Admin autoriza o rechaza un cierre de caja (por REST; el socket avisa a los demás) */
  resolveCashCloseRequest: (requestId: string, resolution: PaymentChangeResolution, note?: string) => Promise<void>;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket debe usarse dentro de SocketProvider');
  }
  return context;
};

interface SocketProviderProps {
  children: React.ReactNode;
  role: string;
  kitchenId?: string | null;
}

export const SocketProvider: React.FC<SocketProviderProps> = ({
  children,
  role,
  kitchenId: initialKitchenId = null,
}) => {
  const { user, savedUid } = useAuth();
  const uid = user?.uid ?? savedUid;
  const pathname = usePathname();
  const socketRef = useRef<Socket | null>(null);
  const initialized = useRef(false);
  const kitchenIdRef = useRef<string | null>(initialKitchenId ?? null);
  // Se actualiza en cada render (no en un efecto) para que emitLogin siempre
  // lea la ruta más reciente, sin depender de que un efecto ya haya corrido.
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  // Evita duplicar el primer envío de página: el login inicial ya la manda.
  const hasSkippedInitialPageEffect = useRef(false);

  const [orders, setOrders] = useState<WorkerOrder[]>([]);
  const [ordersReady, setOrdersReady] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('IDLE');
  const [courierLocations, setCourierLocations] = useState<CourierLocation[]>([]);
  const [paymentRequests, setPaymentRequests] = useState<PaymentChangeRequest[]>([]);
  const [pointsRequests, setPointsRequests] = useState<PointsGrantRequest[]>([]);
  const [cashCloseRequests, setCashCloseRequests] = useState<CajaCloseRequestMessage[]>([]);
  const orderIdsRef = useRef<Set<string>>(new Set());
  const courierAssignedIdsRef = useRef<Set<string>>(new Set());

  // El socket vive más que cada render: siempre entra con la sesión actual, aunque al abrir la
  // página sin señal todavía no se supiera cuál era.
  const userRef = useRef(user);
  userRef.current = user;

  // `live`: el servidor ya mandó las órdenes de esta conexión. Estar conectado no basta.
  const [live, setLive] = useState(false);
  const [ordersSource, setOrdersSource] = useState<'server' | 'saved'>('server');
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const lastSeenRef = useRef(0);
  const liveOwnerRef = useRef<BoardOwner | null>(null);

  const [savedKitchenId, setSavedKitchenId] = useState(initialKitchenId);

  const loseLive = useCallback(() => {
    setLive(false);
    if (lastSeenRef.current) setLastSyncAt(lastSeenRef.current);
  }, []);

  const getSaveTarget = useCallback(
    () => (liveOwnerRef.current ? { owner: liveOwnerRef.current, syncedAt: lastSeenRef.current } : null),
    [],
  );

  // Lo que sale del tablero (facturado, reasignado, eliminado) hasta la próxima vez que se guarda
  const leftRef = useRef<LeftOrders>({ removed: [], deletedIds: [] });
  const takeLeft = useCallback(() => {
    const left = leftRef.current;
    leftRef.current = { removed: [], deletedIds: [] };
    return left;
  }, []);

  useKeepOffline({ user, orders, live, kitchenId: initialKitchenId ?? null, getSaveTarget, takeLeft });

  const keepDetails = useCallback((details: Details) => {
    const uid = userRef.current?.uid;
    if (uid && isBoardRole(role)) void saveDetails({ uid, role }, details);
  }, [role]);

  const sortOrders = useCallback((list: WorkerOrder[]) => {
    return [...list].sort((a, b) => a.dailyOrderNumber - b.dailyOrderNumber);
  }, []);

  const loginRetryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const emitLoginRef = useRef<(overrideKitchenId?: string | null) => void>(() => {});

  const emitLogin = useCallback(async (overrideKitchenId?: string | null) => {
    const currentUser = userRef.current;
    if (!socketRef.current?.connected || !currentUser) return;
    let token: string;
    try {
      token = await currentUser.getIdToken();
    } catch {
      // El socket conectó, pero Firebase aún no responde
      if (loginRetryRef.current) clearTimeout(loginRetryRef.current);
      loginRetryRef.current = setTimeout(() => emitLoginRef.current(overrideKitchenId), LOGIN_RETRY_MS);
      return;
    }
    if (!socketRef.current?.connected) return;
    const kId = overrideKitchenId !== undefined ? overrideKitchenId : kitchenIdRef.current;
    // Recepción sin cocina elegida: el servidor rechazaría el login y cerraría el socket, y
    // las solicitudes (que traen su propio token) se quedarían sin conexión. Se omite hasta elegir cocina.
    if (role === 'reception' && !kId) return;
    // Al entrar, el servidor reenvía las solicitudes que siguen pendientes; se
    // vacía la bandeja para no conservar las que se resolvieron estando desconectado.
    setPaymentRequests([]);
    setPointsRequests([]);
    socketRef.current.emit('login', { token, role, kitchenId: kId, page: pathnameRef.current });
  }, [role]);
  useEffect(() => {
    emitLoginRef.current = emitLogin;
  }, [emitLogin]);

  // Emite con el token del usuario y espera la respuesta { ok, data } | { ok: false, error }
  const emitWithAck = useCallback(async <T,>(event: string, payload: Record<string, unknown>): Promise<T> => {
    const socket = socketRef.current;
    if (!socket?.connected || !user) {
      throw new Error('Sin conexión con el servidor, intenta de nuevo en un momento');
    }
    const token = await user.getIdToken();
    let ack: SocketAck<T>;
    try {
      ack = await socket.timeout(ACK_TIMEOUT_MS).emitWithAck(event, { ...payload, token });
    } catch {
      throw new Error('El servidor no respondió, intenta de nuevo');
    }
    if (!ack.ok) throw new Error(ack.error);
    return ack.data;
  }, [user]);

  const requestPaymentChange = useCallback(
    (orderId: string, input: PaymentChangeRequestInput) =>
      emitWithAck<{ requestId: string; adminsOnline: number }>('order/paymentChangeRequest', { orderId, ...input }),
    [emitWithAck]
  );

  const resolvePaymentRequest = useCallback(
    async (requestId: string, resolution: PaymentChangeResolution) => {
      await emitWithAck('order/paymentChangeRequest/resolve', { requestId, resolution });
      setPaymentRequests((prev) => prev.filter((r) => r.id !== requestId));
    },
    [emitWithAck]
  );

  const requestPointsGrant = useCallback(
    (input: PointsGrantRequestInput) =>
      emitWithAck<{ requestId: string; adminsOnline: number }>('points/grantRequest', { ...input }),
    [emitWithAck]
  );

  const resolvePointsRequest = useCallback(
    async (requestId: string, resolution: PaymentChangeResolution) => {
      await emitWithAck('points/grantRequest/resolve', { requestId, resolution });
      setPointsRequests((prev) => prev.filter((r) => r.id !== requestId));
    },
    [emitWithAck]
  );

  const resolveCashCloseRequest = useCallback(
    async (requestId: string, resolution: PaymentChangeResolution, note?: string) => {
      if (!user) throw new Error('Tu sesión no es válida, recarga la página');
      await CajaService.resolveRequest(await user.getIdToken(), requestId, resolution, note);
      setCashCloseRequests((prev) => prev.filter((r) => r.requestId !== requestId));
    },
    [user]
  );

  const reconnect = useCallback(() => {
    if (!socketRef.current) return;
    if (socketRef.current.connected) emitLogin();
    else socketRef.current.connect();
  }, [emitLogin]);

  const liveRef = useRef(live);
  liveRef.current = live;

  const changeKitchen = useCallback((id: string | null) => {
    kitchenIdRef.current = id;
    // Sin conexión, las órdenes en pantalla son de la otra cocina: se cambian por las guardadas de esta
    if (!liveRef.current) {
      liveOwnerRef.current = null;
      setOrders([]);
      setOrdersReady(false);
      setLastSyncAt(null);
      setSavedKitchenId(id);
    }
    emitLogin(id);
  }, [emitLogin]);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const socketUrl = getSocketUrl();
    socketRef.current = io(`${socketUrl}/apiV2`, SOCKET_OPTIONS);
    setConnectionStatus('CONNECTING');

    socketRef.current.on('connect', () => {
      setConnectionStatus('CONNECTED');
      emitLogin();
    });

    // Cualquier cosa que mande el servidor (también su latido, cada 25 s) confirma que se está al día
    const seen = () => { lastSeenRef.current = Date.now(); };
    socketRef.current.onAny(seen);
    socketRef.current.io?.on('ping', seen);

    socketRef.current.on('disconnect', (reason) => {
      loseLive();
      if (reason === 'io client disconnect') {
        setConnectionStatus('DISCONNECTED');
      } else {
        setConnectionStatus('RECONNECTING');
      }
    });

    socketRef.current.on('connect_error', () => {
      setConnectionStatus('DISCONNECTED');
    });

    socketRef.current.io?.on('reconnect_attempt', () => {
      setConnectionStatus('RECONNECTING');
    });

    socketRef.current.io?.on('reconnect', () => {
      setConnectionStatus('CONNECTED');
      emitLogin();
    });

    socketRef.current.on('order/init', (incoming: RawSocketOrder[]) => {
      const normalized = normalizeSocketOrders(incoming);
      orderIdsRef.current = new Set(normalized.map((o) => o.id));
      courierAssignedIdsRef.current = new Set(normalized.filter((o) => o.courierId).map((o) => o.id));
      setOrders(sortOrders(normalized));
      setOrdersReady(true);
      setOrdersSource('server');
      setLive(true);
      liveOwnerRef.current =
        userRef.current && isBoardRole(role)
          ? { uid: userRef.current.uid, role, kitchenId: kitchenIdRef.current }
          : null;
    });

    // Ubicación en vivo de domiciliarios (Traccar) — solo llega para recepción/admin
    socketRef.current.on('courierLocation/init', (snapshot: CourierLocation[]) => {
      setCourierLocations(snapshot);
    });

    socketRef.current.on('courierLocation/update', (changed: CourierLocation[]) => {
      setCourierLocations((prev) => {
        const map = new Map(prev.map((c) => [c.id, c]));
        changed.forEach((c) => map.set(c.id, c));
        return Array.from(map.values());
      });
    });

    const notifyNewKitchenOrder = (order: WorkerOrder) => {
      playKitchenNotification();
      const itemsSummary = order.orderItems.slice(0, 2).map((i) => i.name).join(', ');
      const extra = order.orderItems.length > 2 ? ` +${order.orderItems.length - 2} más` : '';
      addToast({
        title: `Nueva orden #${order.dailyOrderNumber}`,
        description: `${order.client?.name ?? 'Cliente'} · ${itemsSummary}${extra}`,
        color: 'warning',
        timeout: 2000,
      });
    };

    const notifyReception = (title: string, description: string, color: 'warning' | 'success') => {
      playOrderNotification();
      addToast({
        title,
        description,
        color,
        variant: 'flat',
        size: 'sm',
        timeout: 4000,
        hideCloseButton: true,
        shouldShowTimeoutProgress: true,
      });
    };

    socketRef.current.on('order/create', (raw: RawSocketOrder) => {
      const order = normalizeSocketOrder(raw);
      orderIdsRef.current.add(order.id);
      if (order.courierId) courierAssignedIdsRef.current.add(order.id);
      setOrders((prev) => {
        const map = new Map(prev.map((o) => [o.id, o]));
        map.set(order.id, order);
        return sortOrders(Array.from(map.values()));
      });
      if (role === 'cook') {
        notifyNewKitchenOrder(order);
      }
      if (role === 'reception') {
        const itemsSummary = order.orderItems.slice(0, 2).map((i) => i.name).join(', ');
        const extra = order.orderItems.length > 2 ? ` +${order.orderItems.length - 2} más` : '';
        notifyReception(
          `Nueva orden #${order.dailyOrderNumber}`,
          `${order.client?.name ?? 'Cliente'} · ${itemsSummary}${extra}`,
          'warning',
        );
      }
    });

    socketRef.current.on('order/update', (raw: RawSocketOrder) => {
      const order = normalizeSocketOrder(raw);
      const isNew = !orderIdsRef.current.has(order.id);

      if (role === 'courier' && isNew) {
        addToast({
          title: 'Nueva orden asignada',
          description: order.client?.name ?? 'Cliente',
          color: 'success',
          timeout: 5000,
        });
      }

      if (role === 'cook' && isNew) {
        notifyNewKitchenOrder(order);
      }

      if (role === 'reception') {
        if (isNew) {
          const itemsSummary = order.orderItems.slice(0, 2).map((i) => i.name).join(', ');
          const extra = order.orderItems.length > 2 ? ` +${order.orderItems.length - 2} más` : '';
          notifyReception(
            `Nueva orden #${order.dailyOrderNumber}`,
            `${order.client?.name ?? 'Cliente'} · ${itemsSummary}${extra}`,
            'warning',
          );
        } else if (order.courierId && !courierAssignedIdsRef.current.has(order.id)) {
          notifyReception(
            `Orden asignada #${order.dailyOrderNumber}`,
            `${order.courier?.name ?? 'Domiciliario'} · ${order.client?.name ?? 'Cliente'}`,
            'success',
          );
        }
      }

      orderIdsRef.current.add(order.id);
      if (order.courierId) {
        courierAssignedIdsRef.current.add(order.id);
      } else {
        courierAssignedIdsRef.current.delete(order.id);
      }
      setOrders((prev) => {
        const map = new Map(prev.map((o) => [o.id, o]));
        map.set(order.id, order);
        return sortOrders(Array.from(map.values()));
      });
    });

    socketRef.current.on('order/remove', (raw: RawSocketOrder) => {
      const order = normalizeSocketOrder(raw);
      leftRef.current.removed = [...leftRef.current.removed.filter((o) => o.id !== order.id), order];
      orderIdsRef.current.delete(order.id);
      courierAssignedIdsRef.current.delete(order.id);
      setOrders((prev) => {
        const map = new Map(prev.map((o) => [o.id, o]));
        map.delete(order.id);
        return sortOrders(Array.from(map.values()));
      });
    });

    // Mensajes del servidor. Algunos son texto suelto (avisos de sala) y se ignoran;
    // los de tipo paymentChangeRequest* son las solicitudes de cambio de pago.
    socketRef.current.on('message', (msg: SocketMessage | string) => {
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'paymentChangeRequest') {
        const request = msg.data as PaymentChangeRequest;
        setPaymentRequests((prev) => (prev.some((r) => r.id === request.id) ? prev : [...prev, request]));
        if (!request.replay) {
          playOrderNotification();
          addToast({
            title: `Solicitud de cambio de pago · #${request.dailyOrderNumber}`,
            description: msg.message,
            color: 'warning',
            timeout: 8000,
          });
        }
        return;
      }

      // Otro admin (o este mismo) ya la resolvió
      if (msg.type === 'paymentChangeRequestResolved') {
        const { requestId } = msg.data as PaymentChangeRequestResult;
        setPaymentRequests((prev) => prev.filter((r) => r.id !== requestId));
        return;
      }

      if (msg.type === 'pointsGrantRequest') {
        const request = msg.data as PointsGrantRequest;
        setPointsRequests((prev) => (prev.some((r) => r.id === request.id) ? prev : [...prev, request]));
        if (!request.replay) {
          playOrderNotification();
          addToast({
            title: `Solicitud de puntos · ${request.userName}`,
            description: msg.message,
            color: 'warning',
            timeout: 8000,
          });
        }
        return;
      }

      if (msg.type === 'pointsGrantRequestResolved') {
        const { requestId } = msg.data as PointsGrantRequestResult;
        setPointsRequests((prev) => prev.filter((r) => r.id !== requestId));
        return;
      }

      // Cierres de caja: se guardan en la base y llegan otra vez al conectarse (replay)
      if (msg.type === 'cashCloseRequest') {
        const request = msg.data as CajaCloseRequestMessage;
        setCashCloseRequests((prev) => (prev.some((r) => r.requestId === request.requestId) ? prev : [...prev, request]));
        if (!request.replay) {
          playOrderNotification();
          addToast({ title: 'Cierre de caja por autorizar', description: msg.message, color: 'warning', timeout: 8000 });
        }
        return;
      }

      if (msg.type === 'cashCloseRequestResolved') {
        const { requestId } = msg.data as CajaCloseRequestMessage;
        setCashCloseRequests((prev) => prev.filter((r) => r.requestId !== requestId));
        return;
      }

      // Respuesta a una solicitud (de pago, de puntos o de cierre de caja) que hizo este usuario
      if (msg.type === 'cashCloseRequestResult') {
        const approved = (msg.data as CajaCloseRequestMessage).status === 'approved';
        if (approved) playSuccessNotification();
        else playAlertNotification();
        addToast({
          title: approved ? 'Cierre de caja autorizado' : 'Cierre de caja rechazado',
          description: msg.message,
          color: approved ? 'success' : 'danger',
          timeout: 8000,
        });
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('caja:resolved'));
        return;
      }

      if (msg.type === 'paymentChangeRequestResult' || msg.type === 'pointsGrantRequestResult') {
        const approved = (msg.data as PaymentChangeRequestResult | PointsGrantRequestResult).resolution === 'approve';
        if (approved) playSuccessNotification();
        else playAlertNotification();
        addToast({
          title: approved ? 'Solicitud aprobada' : 'Solicitud rechazada',
          description: msg.message,
          color: approved ? 'success' : 'danger',
          timeout: 8000,
        });
      }
    });

    socketRef.current.on('order/delete', (raw: RawSocketOrder) => {
      const order = normalizeSocketOrder(raw);
      leftRef.current.deletedIds.push(order.id);
      orderIdsRef.current.delete(order.id);
      courierAssignedIdsRef.current.delete(order.id);
      setOrders((prev) => {
        const map = new Map(prev.map((o) => [o.id, o]));
        map.delete(order.id);
        return sortOrders(Array.from(map.values()));
      });
    });

    return () => {
      if (loginRetryRef.current) clearTimeout(loginRetryRef.current);
      socketRef.current?.offAny();
      socketRef.current?.removeAllListeners();
      socketRef.current?.io?.removeAllListeners();
      socketRef.current?.disconnect();
      socketRef.current = null;
      initialized.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (connectionStatus === 'CONNECTED') {
      emitLogin();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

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

  useEffect(() => {
    if (!navigator.onLine) {
      setConnectionStatus('OFFLINE');
    }

    const handleOffline = () => {
      setConnectionStatus('OFFLINE');
      loseLive();
    };
    const handleOnline = () => {
      if (!socketRef.current) return;
      if (socketRef.current.connected) {
        // El corte fue tan corto que el socket no se enteró: se piden las órdenes de nuevo por si algo cambió
        setConnectionStatus('CONNECTED');
        emitLoginRef.current();
      } else {
        socketRef.current.connect();
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [loseLive]);

  const status = useBoardStatus({
    live,
    hasOrders: ordersReady,
    socketConnected: connectionStatus === 'CONNECTED',
  });

  // Conectado y sin nada que mostrar todavía: sigue siendo «cargando»
  const boardStatus = status === 'syncing' && !ordersReady ? 'loading' : status;

  // Sin órdenes del servidor (no hay conexión, o van demorando): se muestran las últimas que quedaron
  // guardadas en este equipo. Si llegan pronto no se tocan, para no pintar un instante órdenes viejas.
  const needsSaved = !ordersReady && status !== 'loading' && status !== 'live';
  useEffect(() => {
    if (!needsSaved || !uid || !isBoardRole(role)) return;
    let cancelled = false;
    void loadBoard({ uid, role, kitchenId: savedKitchenId }).then((board) => {
      if (cancelled || !board) return;
      orderIdsRef.current = new Set(board.orders.map((o) => o.id));
      courierAssignedIdsRef.current = new Set(board.orders.filter((o) => o.courierId).map((o) => o.id));
      setOrders(sortOrders(board.orders));
      setLastSyncAt(board.syncedAt);
      setOrdersSource('saved');
      setOrdersReady(true);
    });
    return () => { cancelled = true; };
  }, [needsSaved, uid, role, savedKitchenId, sortOrders]);

  return (
    <BoardReadOnlyProvider value={boardStatus === 'offline'}>
    <SocketContext.Provider
      value={{
        orders,
        ordersReady,
        connectionStatus,
        boardStatus,
        lastSyncAt,
        ordersSource,
        keepDetails,
        reconnect,
        changeKitchen,
        courierLocations,
        paymentRequests,
        requestPaymentChange,
        resolvePaymentRequest,
        pointsRequests,
        requestPointsGrant,
        resolvePointsRequest,
        cashCloseRequests,
        resolveCashCloseRequest,
      }}
    >
      {children}
    </SocketContext.Provider>
    </BoardReadOnlyProvider>
  );
};
