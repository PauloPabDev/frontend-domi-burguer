"use client";

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, ChefHat, History, RefreshCw, Search, ShoppingBag, SlidersHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSocket } from '@/contexts/SocketContext';
import { useHistory } from '@/hooks/offline/useHistory';
import { HistoryStatusBanner } from '@/components/offline/BoardStatusBanner';
import { useKitchenSelector } from '@/hooks/kitchen/useKitchenSelector';
import { useEnrichedOrders } from '@/hooks/useEnrichedOrders';
import { isKitchenActive } from '@/utils/kitchenActive';
import { WorkerOrder } from '@/types/worker';
import { RecepcionOrderDetailModal } from '@/components/recepcion/RecepcionOrderDetailModal';
import {
  FROM_OPTIONS, TO_OPTIONS, formatJornada, formatRange, inHours, isMadrugada, jornadaOf,
  rangeEnd, type JornadaRange,
} from '@/lib/jornadas';
import { jornadasSpan } from '@/lib/historySpan';
import { orderDateToMillis, sortByKitchenDay } from '../contabilidad/sortByKitchenDay';
import { normalize } from '../contabilidad/utils';
import { OrderRow } from '../contabilidad/components/OrderRow';
import { ContabilidadSkeleton } from '../contabilidad/components/ContabilidadSkeleton';
import { HistorialFilters } from './components/HistorialFilters';

const SIN_FECHA = 'sin-fecha';

/**
 * Historial de pedidos por jornada (de 4:00 a. m. a 4:00 a. m.). Se elige cocina, rango de
 * jornadas en un calendario y, si hace falta, las horas; cada cambio carga enseguida.
 * Las cifras de ventas y pagos viven en Contabilidad.
 */
export default function HistorialPage() {
  const { keepDetails } = useSocket();
  const { kitchens, selectedKitchenId: operativeKitchenId, selectKitchen } = useKitchenSelector();
  // Una cocina inactiva se puede consultar (histórico) pero no puede ser la cocina de trabajo
  const [inactiveKitchenId, setInactiveKitchenId] = useState<string | null>(null);
  const selectedKitchenId = inactiveKitchenId ?? operativeKitchenId;
  const handleSelectKitchen = (id: string) => {
    const inactive = !isKitchenActive(kitchens.find((k) => k.id === id) ?? {});
    setInactiveKitchenId(inactive ? id : null);
    if (!inactive) selectKitchen(id);
  };
  const selectedKitchen = kitchens.find((k) => k.id === selectedKitchenId) ?? null;
  const [today] = useState(() => jornadaOf(new Date()));
  const [range, setRange] = useState<JornadaRange>({ from: today, to: today });
  const end = rangeEnd(range);
  const spans = useMemo(
    () => (selectedKitchenId ? [jornadasSpan(range.from, end)] : null),
    [selectedKitchenId, range.from, end],
  );
  const { orders: rawOrders, loading, error, source, syncedAt, refetch } = useHistory('reception', selectedKitchenId, spans);
  const allOrders = useEnrichedOrders(rawOrders, kitchens, source ?? undefined, keepDetails);
  const [fromMin, setFromMin] = useState<number | null>(null);
  const [toMin, setToMin] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCourier, setSelectedCourier] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const selectedOrder = allOrders.find((o) => o.id === selectedOrderId) ?? null;

  // El buscador de Pedidos manda aquí lo que no encontró en el tablero: /recepcion/historial?buscar=…
  useEffect(() => {
    const text = new URLSearchParams(window.location.search).get('buscar');
    if (text) setSearch(text);
  }, []);

  const couriers = useMemo(() => {
    const map = new Map<string, string>();
    allOrders.forEach((o) => {
      if (o.assignedCourierUserId) map.set(o.assignedCourierUserId, o.courier?.name ?? 'Desconocido');
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [allOrders]);

  const filteredOrders = useMemo(() => {
    const q = normalize(search);
    const hoursSet = fromMin !== null || toMin !== null;
    return allOrders.filter((order) => {
      if (selectedCourier && order.courierId !== selectedCourier) return false;
      if (hoursSet) {
        const ms = orderDateToMillis(order.createdAt);
        if (ms !== null && !inHours(new Date(ms), fromMin, toMin)) return false;
      }
      if (q) {
        const fields = [
          order.dailyOrderNumber?.toString(),
          order.client?.name,
          order.client?.phone,
          order.user?.name,
          order.user?.phone,
        ];
        if (!fields.some((f) => normalize(f).includes(q))) return false;
      }
      return true;
    });
  }, [allOrders, selectedCourier, search, fromMin, toMin]);

  // Una sección por jornada, la más reciente arriba; dentro, el último pedido arriba y el #1 abajo
  const groups = useMemo(() => {
    const byJornada = new Map<string, WorkerOrder[]>();
    for (const order of filteredOrders) {
      const ms = orderDateToMillis(order.createdAt);
      const key = ms === null ? SIN_FECHA : jornadaOf(new Date(ms));
      byJornada.set(key, [...(byJornada.get(key) ?? []), order]);
    }
    return Array.from(byJornada.entries())
      .sort(([a], [b]) => (a === SIN_FECHA ? 1 : b === SIN_FECHA ? -1 : a < b ? 1 : -1))
      .map(([key, orders]) => ({ key, orders: sortByKitchenDay(orders).reverse() }));
  }, [filteredOrders]);

  const hoursLabel = fromMin === null && toMin === null
    ? 'toda la jornada'
    : `de ${FROM_OPTIONS.find((o) => o.value === fromMin)?.label.toLowerCase()} a ${TO_OPTIONS.find((o) => o.value === toMin)?.label.toLowerCase()}`;
  const summary = `${selectedKitchen?.name ?? 'Sin cocina'} · ${formatRange(range)} · ${hoursLabel}`;
  const hasActiveFilters = !!(search || selectedCourier);

  const filters = (
    <HistorialFilters
      kitchens={kitchens}
      selectedKitchenId={selectedKitchenId}
      onSelectKitchen={handleSelectKitchen}
      range={range}
      onRangeChange={setRange}
      today={today}
      fromMin={fromMin}
      toMin={toMin}
      onFromChange={setFromMin}
      onToChange={setToMin}
    />
  );

  return (
    <>
    <div className="isolate max-w-6xl mx-auto pb-10 lg:flex lg:items-start lg:gap-6">
      {/* Filtros fijos a la izquierda en pantallas anchas */}
      <aside aria-label="Filtros del historial" className="hidden lg:block w-80 shrink-0 rounded-2xl border border-neutral-black-20 bg-white p-5">
        {filters}
      </aside>

      <div className="flex-1 min-w-0 space-y-4">
        <HistoryStatusBanner source={source} syncedAt={syncedAt} onRetry={refetch} />
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary-red flex items-center justify-center shrink-0">
            <History size={20} className="text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-bold text-neutral-black-80 leading-none">Historial</h1>
            <p className="text-xs text-neutral-black-50 mt-0.5">Pedidos por jornada, de 4:00 a. m. a 4:00 a. m.</p>
          </div>
          <Link href="/recepcion/contabilidad" className="hidden sm:inline text-xs font-semibold text-primary-red hover:underline">
            Ventas y pagos en Contabilidad
          </Link>
        </div>

        {/* Resumen del filtro: en el celular abre el panel */}
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-expanded={sheetOpen}
          className="lg:hidden w-full flex items-center justify-between gap-3 rounded-2xl border border-neutral-black-20 bg-white px-4 py-3 text-left"
        >
          <span className="min-w-0">
            <span className="block text-sm font-bold text-neutral-black-80 truncate">{summary}</span>
            <span className="block text-xs text-neutral-black-50">{filteredOrders.length} pedidos</span>
          </span>
          <span className="flex items-center gap-1.5 text-sm font-semibold text-neutral-black-80 shrink-0">
            <SlidersHorizontal size={16} /> Filtros
          </span>
        </button>
        <div className="hidden lg:flex items-center gap-3 flex-wrap">
          <span className="rounded-full bg-neutral-black-80 text-white text-sm font-semibold px-4 py-2">{summary}</span>
          <span className="text-sm text-neutral-black-80"><strong>{filteredOrders.length}</strong> pedidos</span>
        </div>

        {/* Buscar y domiciliario */}
        <div className="flex gap-2 flex-wrap">
          <label className="flex-1 min-w-48 flex items-center gap-2 rounded-full border border-neutral-black-20 bg-white px-4 min-h-11">
            <Search size={16} className="text-neutral-black-50 shrink-0" aria-hidden="true" />
            <span className="sr-only">Buscar por cliente, teléfono o número</span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cliente, teléfono o número"
              className="flex-1 bg-transparent text-sm outline-none"
            />
          </label>
          {couriers.length > 0 && (
            <label className="flex items-center">
              <span className="sr-only">Domiciliario</span>
              <select
                value={selectedCourier}
                onChange={(e) => setSelectedCourier(e.target.value)}
                className="min-h-11 rounded-full border border-neutral-black-20 bg-white px-4 text-sm text-neutral-black-80"
              >
                <option value="">Todos los domiciliarios</option>
                {couriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          )}
        </div>

        {!selectedKitchenId && (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-neutral-black-50 border border-neutral-black-20 rounded-2xl">
            <ChefHat size={36} className="opacity-30" />
            <p className="text-sm">Selecciona una cocina para cargar los pedidos</p>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0" />
            {error}
            <Button variant="ghost" size="sm" onClick={refetch} className="ml-auto" aria-label="Reintentar">
              <RefreshCw size={14} />
            </Button>
          </div>
        )}

        {loading && <ContabilidadSkeleton />}

        {!loading && !error && selectedKitchenId && filteredOrders.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-neutral-black-50 border border-neutral-black-20 rounded-2xl">
            <ShoppingBag size={36} className="opacity-30" />
            <p className="text-sm">
              {allOrders.length === 0 ? 'No hay pedidos en estas jornadas' : 'No hay pedidos que coincidan con los filtros'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => { setSearch(''); setSelectedCourier(''); }}
                className="text-xs text-primary-red font-semibold hover:underline"
              >
                Limpiar búsqueda
              </button>
            )}
          </div>
        )}

        {!loading && filteredOrders.length > 0 && (
          <div className="space-y-5">
            {groups.map((group) => (
              <section key={group.key} className="space-y-2" aria-label={group.key === SIN_FECHA ? 'Sin fecha' : formatJornada(group.key)}>
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-sm font-bold text-neutral-black-80">
                    {group.key === SIN_FECHA ? 'Sin fecha' : formatJornada(group.key)}
                    {group.key === today && <span className="ml-2 text-xs font-semibold text-primary-red">hoy</span>}
                  </h2>
                  <span className="text-xs font-semibold text-neutral-black-50">
                    {group.orders.length} pedido{group.orders.length !== 1 ? 's' : ''}
                  </span>
                </div>
                {group.orders.map((order) => {
                  const ms = orderDateToMillis(order.createdAt);
                  return (
                    <OrderRow
                      key={order.id}
                      order={order}
                      madrugada={ms !== null && isMadrugada(new Date(ms))}
                      onOpen={(o) => setSelectedOrderId(o.id)}
                    />
                  );
                })}
              </section>
            ))}
          </div>
        )}
      </div>
    </div>

      {/* Panel de filtros en el celular. Fuera del `isolate`, para que quede encima de la barra */}
      {sheetOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <button
            type="button"
            aria-label="Cerrar filtros"
            onClick={() => setSheetOpen(false)}
            className="absolute inset-0 bg-black/40"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Filtros del historial"
            className="absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-3xl bg-white px-4 pt-3 pb-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-neutral-black-80">Filtros</h2>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Cerrar"
                className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-neutral-black-10"
              >
                <X size={18} />
              </button>
            </div>
            {filters}
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="w-full min-h-12 rounded-2xl bg-primary-red text-white text-base font-bold"
            >
              {loading ? 'Cargando…' : `Ver ${filteredOrders.length} pedidos`}
            </button>
          </div>
        </div>
      )}

      {selectedOrder && (
        <RecepcionOrderDetailModal
          order={selectedOrder}
          kitchens={kitchens}
          readOnly
          onClose={() => setSelectedOrderId(null)}
        />
      )}
    </>
  );
}
