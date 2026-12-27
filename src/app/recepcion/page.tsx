"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutList, Rows3, Search } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useSocket } from '@/contexts/SocketContext';
import { useKitchenSelector } from '@/hooks/kitchen/useKitchenSelector';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useEnrichedOrders } from '@/hooks/useEnrichedOrders';
import { useSaveBoard } from '@/hooks/offline/useSaveBoard';
import { BoardStatusBanner, NoSavedOrders } from '@/components/offline/BoardStatusBanner';
import { useCourierPanel } from '@/contexts/CourierPanelContext';
import { usePaymentChangeRequest } from '@/hooks/reception/usePaymentChangeRequest';
import { useOrderSearch } from '@/hooks/recepcion/useOrderSearch';
import { OrderKanbanColumn, KANBAN_COLUMN_WIDTH } from '@/components/recepcion/OrderKanbanColumn';
import { RecepcionOrderList, type ListFilter } from '@/components/recepcion/RecepcionOrderList';
import { RecepcionSearchBanner } from '@/components/recepcion/RecepcionSearchBanner';
import { RecepcionSearchEmpty } from '@/components/recepcion/RecepcionSearchEmpty';
import { RecepcionKanbanSkeleton, RecepcionListSkeleton } from '@/components/recepcion/RecepcionBoardSkeleton';
import { CourierFilterPanel } from '@/components/recepcion/CourierFilterPanel';
import { OrderStatusPie } from '@/components/ui/OrderStatusPie';
import { WorkerOrderService } from '@/services/workerOrderService';
import { OrderStatus } from '@/types/orders';
import { WorkerOrder } from '@/types/worker';
import { PaymentChange } from '@/types/paymentChangeRequest';
import { notify } from '@/utils/notify';
import { cn } from '@/lib/utils';

const COMPACT_VIEW_KEY = 'domi_recepcion_compact_view';

const KANBAN_STATUSES: OrderStatus[] = [
  'fresh',
  'preparing',
  'ready_for_pickup',
  'dispatched',
  'delivered',
  'pending_payment',
];

const NO_ORDERS: WorkerOrder[] = [];

const KANBAN_GAP = 8; // gap-2 entre columnas
const KANBAN_FULL_WIDTH =
  KANBAN_STATUSES.length * KANBAN_COLUMN_WIDTH + (KANBAN_STATUSES.length - 1) * KANBAN_GAP;

// Cuánto se señala el pedido nuevo que se trae a la vista al quitar el filtro
const FOCUS_MS = 2500;

export default function RecepcionPage() {
  const { user } = useAuth();
  const { userProfile } = useUserProfile();
  const { orders, ordersReady, ordersSource, boardStatus } = useSocket();
  const { kitchens } = useKitchenSelector();
  const { filterCourierIds, clearCourierFilter } = useCourierPanel();
  const enrichedOrders = useEnrichedOrders(orders, kitchens, ordersSource);
  useSaveBoard(enrichedOrders);
  const handleRequestPaymentChange = usePaymentChangeRequest();
  // Recepción cobra como siempre (elige el método mientras el pago no esté aprobado y lo
  // aprueba). Las correcciones (método con el pago aprobado, otros estados) las aplica un
  // admin; recepción se las pide con una solicitud.
  const isAdmin = userProfile?.roles?.includes('admin') ?? false;

  // Vista simple: preferencia por navegador. Se lee tras montar para no romper la hidratación.
  const [compactView, setCompactView] = useState(false);
  useEffect(() => {
    try {
      setCompactView(localStorage.getItem(COMPACT_VIEW_KEY) === '1');
    } catch {
      // Almacenamiento bloqueado: se queda la vista completa
    }
  }, []);

  const toggleCompactView = () => {
    setCompactView((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COMPACT_VIEW_KEY, next ? '1' : '0');
      } catch {
        // Sin persistencia: el cambio aplica solo a esta sesión
      }
      return next;
    });
  };

  const filteredOrders = useMemo(
    () =>
      filterCourierIds.size === 0
        ? enrichedOrders
        : enrichedOrders.filter((o) => o.courierId && filterCourierIds.has(o.courierId)),
    [enrichedOrders, filterCourierIds],
  );

  // El buscador mira todo el tablero, aunque haya un domiciliario o una pestaña elegidos;
  // al quitarlo, esos filtros siguen como estaban.
  const searchableOrders = useMemo(
    () => enrichedOrders.filter((o) => KANBAN_STATUSES.includes(o.status)),
    [enrichedOrders],
  );
  const {
    open: searchOpen, query, active: searching, matches, hiddenNew, loadingData,
    openSearch, closeSearch, changeQuery,
  } = useOrderSearch(searchableOrders);
  const noMatches = searching && matches?.size === 0;
  const boardOrders = searching ? searchableOrders : filteredOrders;

  const [listTab, setListTab] = useState<ListFilter>('all');
  const [focusOrderId, setFocusOrderId] = useState<string | null>(null);

  // Quita el filtro y trae a la vista el último pedido que entró mientras se buscaba
  const showNewOrder = useCallback(() => {
    const id = hiddenNew[hiddenNew.length - 1];
    const courierId = searchableOrders.find((o) => o.id === id)?.courierId;
    closeSearch();
    setListTab('all');
    // Con un domiciliario elegido, un pedido nuevo sin asignar seguiría escondido
    if (filterCourierIds.size > 0 && !(courierId && filterCourierIds.has(courierId))) clearCourierFilter();
    setFocusOrderId(id ?? null);
  }, [hiddenNew, searchableOrders, filterCourierIds, clearCourierFilter, closeSearch]);

  useEffect(() => {
    if (!focusOrderId) return;
    document
      .querySelector(`[data-order-id="${CSS.escape(focusOrderId)}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'center' });
    const timer = setTimeout(() => setFocusOrderId(null), FOCUS_MS);
    return () => clearTimeout(timer);
  }, [focusOrderId]);

  // Teclado: «/» abre el buscador y Escape lo quita. Con un modal abierto, Escape es del modal.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && searchOpen && !e.defaultPrevented) {
        closeSearch();
      } else if (e.key === '/' && !searchOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const target = e.target as HTMLElement;
        if (target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
        e.preventDefault(); // que la barra no quede escrita en el campo
        openSearch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, openSearch, closeSearch]);

  // Al cerrarlo, el foco vuelve a la lupa que lo abrió
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const wasSearchOpen = useRef(false);
  useEffect(() => {
    if (wasSearchOpen.current && !searchOpen) searchButtonRef.current?.focus({ preventScroll: true });
    wasSearchOpen.current = searchOpen;
  }, [searchOpen]);

  // Ancho disponible del tablero: si las columnas no caben, las vacías se colapsan
  const [boardWidth, setBoardWidth] = useState<number | null>(null);
  const boardObserver = useRef<ResizeObserver | null>(null);
  const boardRef = useCallback((el: HTMLDivElement | null) => {
    boardObserver.current?.disconnect();
    boardObserver.current = null;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setBoardWidth(entry.contentRect.width));
    observer.observe(el);
    boardObserver.current = observer;
  }, []);
  // Sin conexión no se deja el skeleton para siempre: salen las órdenes guardadas o el aviso de que no hay
  const loadingOrders = boardStatus === 'loading';
  const nothingToShow = !ordersReady && !loadingOrders;
  const collapseEmptyColumns = boardWidth !== null && boardWidth < KANBAN_FULL_WIDTH;

  const ordersByStatus = useMemo(
    () =>
      Object.fromEntries(
        KANBAN_STATUSES.map((status) => [status, boardOrders.filter((o) => o.status === status)]),
      ) as Partial<Record<OrderStatus, WorkerOrder[]>>,
    [boardOrders],
  );

  // Estables (useCallback): las cards tienen memo() y solo se repintan si cambia lo suyo
  const handleStatusChange = useCallback(async (orderId: string, prev: OrderStatus, next: OrderStatus) => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      await WorkerOrderService.changeStatus(token, orderId, prev, next);
    } catch (e) {
      notify.error('Error al cambiar estado', e instanceof Error ? e.message : undefined);
      throw e;
    }
  }, [user]);

  const handleAssignCourier = useCallback(async (orderId: string, courierId: string | null) => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      await WorkerOrderService.assignCourier(token, orderId, courierId);
    } catch (e) {
      notify.error('Error al asignar domiciliario', e instanceof Error ? e.message : undefined);
      throw e;
    }
  }, [user]);

  const handleAssignKitchen = useCallback(async (orderId: string, kitchenId: string) => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      await WorkerOrderService.assignKitchen(token, orderId, kitchenId);
      notify.success('Cocina actualizada', 'La cocina fue asignada correctamente.');
    } catch (e) {
      notify.error('Error al asignar cocina', e instanceof Error ? e.message : undefined);
      throw e;
    }
  }, [user]);

  const handlePaymentMethodChange = useCallback(async (orderId: string, previousMethod: string, method: string) => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      await WorkerOrderService.updatePaymentMethod(token, orderId, previousMethod, method);
    } catch (e) {
      notify.error('Error al cambiar método de pago', e instanceof Error ? e.message : undefined);
      throw e;
    }
  }, [user]);

  const handleMarkPaid = useCallback(async (orderId: string) => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      await WorkerOrderService.markPaid(token, orderId);
    } catch (e) {
      notify.error('Error al registrar pago', e instanceof Error ? e.message : undefined);
      throw e;
    }
  }, [user]);

  // Los errores los muestra el modal de corrección
  const handleAdminPaymentChange = useCallback(async (orderId: string, previousMethod: string, change: PaymentChange) => {
    if (!user) return;
    const token = await user.getIdToken();
    await WorkerOrderService.adminChangePayment(token, orderId, previousMethod, change);
    notify.success('Pago corregido', 'El cambio quedó registrado en el historial del pedido.');
  }, [user]);

  const paymentHandlers = {
    onPaymentMethodChange: handlePaymentMethodChange,
    ...(isAdmin
      ? { onAdminPaymentChange: handleAdminPaymentChange }
      : { onRequestPaymentChange: handleRequestPaymentChange }),
  };

  const handleDeleteOrder = useCallback(async (orderId: string) => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      await WorkerOrderService.deleteOrder(token, orderId);
      notify.success('Orden cancelada', 'La orden fue eliminada correctamente.');
    } catch (e) {
      notify.error('Error al cancelar orden', e instanceof Error ? e.message : undefined);
      throw e;
    }
  }, [user]);

  return (
    // Alto exacto del viewport: main aporta mt-[100px] + py-4 (16px arriba) y
    // el -mb-4 anula su padding inferior → 100 + 16 = 116px. Si no cuadra,
    // aparece un scroll de página. dvh evita el sobrante de la barra del navegador en móvil.
    <div className="isolate -mb-4 h-[calc(100dvh-116px-6rem)] md:h-[calc(100dvh-116px)] flex flex-col gap-2">
      {/* Buscando, toda la pantalla cambia de color: se nota que no se están viendo
          todos los pedidos. El `isolate` de arriba la deja detrás del tablero pero delante del fondo del body. */}
      {searchOpen && <div className="fixed inset-0 -z-10 bg-accent-yellow-20" aria-hidden="true" />}

      <BoardStatusBanner />

      {/* En celular, la franja del buscador reemplaza esta fila para dejarles más espacio a los pedidos */}
      <div className={cn('flex items-start gap-2 shrink-0', searchOpen && 'max-md:hidden')}>
        <CourierFilterPanel className="flex-1 min-w-0" />
        <div className="ml-auto flex items-center gap-2 shrink-0">
          <button
            ref={searchButtonRef}
            type="button"
            onClick={searchOpen ? closeSearch : openSearch}
            aria-expanded={searchOpen}
            aria-keyshortcuts="/"
            title={searchOpen ? 'Quitar búsqueda' : 'Buscar pedido (tecla /)'}
            className={cn(
              'flex items-center justify-center gap-1.5 text-xs font-semibold rounded-full border transition-all h-11 w-11 md:h-auto md:w-auto md:px-2.5 md:py-1',
              searchOpen
                ? 'bg-accent-yellow-100 text-neutral-black-80 border-neutral-black-80'
                : 'bg-white text-neutral-black-80 border-neutral-black-20 hover:border-neutral-black-50'
            )}
          >
            <Search className="size-5 md:size-[13px]" aria-hidden="true" />
            <span className="max-md:sr-only">Buscar</span>
          </button>
          <button
            type="button"
            onClick={toggleCompactView}
            aria-pressed={compactView}
            title={compactView ? 'Ver cards completas' : 'Simplificar cards'}
            className={cn(
              'flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border transition-all shrink-0',
              compactView
                ? 'bg-neutral-black-80 text-white border-transparent'
                : 'bg-white text-neutral-black-60 border-neutral-black-20 hover:border-neutral-black-40'
            )}
          >
            {compactView ? <Rows3 size={13} /> : <LayoutList size={13} />}
            {compactView ? 'Vista completa' : 'Vista simple'}
          </button>
        </div>
      </div>

      {searchOpen && (
        <RecepcionSearchBanner
          active={searching}
          count={matches?.size ?? 0}
          total={searchableOrders.length}
          hiddenNewCount={hiddenNew.length}
          onQueryChange={changeQuery}
          onShowNew={showNewOrder}
          onClose={closeSearch}
        />
      )}
      {noMatches && <RecepcionSearchEmpty query={query} loadingData={loadingData} onClose={closeSearch} />}

      {nothingToShow ? (
        <NoSavedOrders />
      ) : compactView ? (
        // Vista simple: una sola lista (sin columnas) que aprovecha todo el ancho
        <div className={cn('flex-1 min-h-0', noMatches && 'invisible')}>
          {loadingOrders ? (
            <RecepcionListSkeleton />
          ) : (
            <RecepcionOrderList
              orders={boardOrders}
              tab={listTab}
              onTabChange={setListTab}
              matches={matches}
              focusOrderId={focusOrderId}
              kitchens={kitchens}
              onStatusChange={handleStatusChange}
              onAssignCourier={handleAssignCourier}
              onAssignKitchen={handleAssignKitchen}
              onDelete={handleDeleteOrder}
              onMarkPaid={handleMarkPaid}
              {...paymentHandlers}
            />
          )}
        </div>
      ) : (
        <div
          ref={boardRef}
          className={cn(
            'flex-1 overflow-x-auto overflow-y-hidden min-h-0',
            searching && 'max-md:overflow-x-hidden max-md:overflow-y-auto',
            noMatches && 'invisible',
          )}
        >
          {loadingOrders ? (
            <RecepcionKanbanSkeleton />
          ) : (
            <div className={cn('flex gap-2 min-w-max h-full', searching && 'max-md:flex-col max-md:min-w-0 max-md:h-auto')}>
              {KANBAN_STATUSES.map((status) => (
                <OrderKanbanColumn
                  key={status}
                  status={status}
                  orders={ordersByStatus[status] ?? NO_ORDERS}
                  matches={matches}
                  focusOrderId={focusOrderId}
                  kitchens={kitchens}
                  onStatusChange={handleStatusChange}
                  onAssignCourier={handleAssignCourier}
                  onAssignKitchen={handleAssignKitchen}
                  onDelete={handleDeleteOrder}
                  onMarkPaid={handleMarkPaid}
                  {...paymentHandlers}
                  collapsed={collapseEmptyColumns}
                />
              ))}
            </div>
          )}
        </div>
      )}
      <OrderStatusPie orders={filteredOrders} />
    </div>
  );
}
