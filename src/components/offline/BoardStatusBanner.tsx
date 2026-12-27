"use client";

import { useEffect, useState } from 'react';
import { CloudOff, RefreshCw, WifiOff } from 'lucide-react';
import { useSocket } from '@/contexts/SocketContext';
import { formatSyncTime } from '@/lib/syncTime';
import type { BoardStatus } from '@/lib/boardStatus';
import { cn } from '@/lib/utils';

type StaleStatus = Exclude<BoardStatus, 'loading' | 'live'>;

const LOOK: Record<StaleStatus, { Icon: typeof WifiOff; title: string; detail: string; banner: string; page: string }> = {
  offline: {
    Icon: WifiOff,
    title: 'Sin internet',
    detail: 'Órdenes guardadas en este equipo, solo para ver.',
    banner: 'bg-slate-700 text-white',
    page: 'bg-slate-300',
  },
  'no-realtime': {
    Icon: CloudOff,
    title: 'Sin tiempo real',
    detail: 'No están llegando los cambios. Reconectando…',
    banner: 'bg-orange-800 text-white',
    page: 'bg-orange-100',
  },
  syncing: {
    Icon: RefreshCw,
    title: 'Actualizando',
    detail: 'Son las últimas órdenes guardadas, mientras llegan las de ahora.',
    banner: 'bg-teal-800 text-white',
    page: 'bg-teal-50',
  },
};

/** «Última actualización», con el tiempo transcurrido al día sin repintar el tablero */
function LastSync({ at }: { at: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [at]);
  const { exact, ago } = formatSyncTime(at, now);
  return (
    <p className="mt-0.5 text-[13px] font-bold tabular-nums sm:pl-[34px]">
      Última actualización: <time dateTime={new Date(at).toISOString()}>{exact}</time> · {ago}
    </p>
  );
}

/**
 * Franja del tablero cuando no está en tiempo real; además le cambia el color a toda la página.
 * Va dentro de un contenedor con `isolate`: así el fondo queda detrás del tablero y delante del body.
 */
export function BoardStatusBanner({ className }: { className?: string }) {
  const { boardStatus, lastSyncAt, ordersReady, reconnect } = useSocket();
  if (boardStatus === 'loading' || boardStatus === 'live') return null;
  const { Icon, title, detail, banner, page } = LOOK[boardStatus];

  return (
    <>
      <div className={cn('fixed inset-0 -z-10', page)} aria-hidden="true" />
      <div role="status" className={cn('shrink-0 rounded-2xl px-4 py-2.5 leading-snug', banner, className)}>
        <div className="flex items-center gap-3">
          <Icon size={22} className={cn('shrink-0', boardStatus === 'syncing' && 'motion-safe:animate-spin')} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-extrabold">{title}</p>
            <p className="text-[13px] font-semibold">
              {boardStatus === 'offline' && !ordersReady ? 'No hay órdenes guardadas en este equipo.' : detail}
            </p>
          </div>
          {boardStatus !== 'syncing' && (
            <button
              type="button"
              onClick={reconnect}
              className="shrink-0 min-h-11 rounded-full border border-white/60 px-3.5 text-[13px] font-bold hover:bg-white/10 transition-colors"
            >
              Reintentar
            </button>
          )}
        </div>
        {/* En su propio renglón: en el celular así la franja ocupa menos y la orden queda a la vista */}
        {ordersReady && lastSyncAt !== null && <LastSync at={lastSyncAt} />}
      </div>
    </>
  );
}

/** Lugar de la lista cuando no hay conexión ni órdenes guardadas. No dice «no hay pedidos»: no se sabe. */
export function NoSavedOrders() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 px-6 py-16 text-center text-neutral-black-80">
      <WifiOff size={44} className="opacity-50" aria-hidden="true" />
      <p className="text-lg font-extrabold">No se pudieron cargar las órdenes</p>
      <p className="max-w-[34ch] text-sm font-semibold">Aparecerán aquí apenas vuelva la conexión.</p>
    </div>
  );
}
