'use client';

import { ToastProvider } from '@heroui/toast';
import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';

export type ToastPlacement =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

// Override manual de la posición (usado por /design/toasts para previsualizar).
// null = posición automática según la ruta.
let placementOverride: ToastPlacement | null = null;
const listeners = new Set<() => void>();

export function setToastPlacementOverride(placement: ToastPlacement | null) {
  placementOverride = placement;
  listeners.forEach((listener) => listener());
}

export function useToastPlacementOverride() {
  return useSyncExternalStore(
    (callback) => {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    () => placementOverride,
    () => null,
  );
}

// La barra superior del sitio de clientes solo existe desde lg (ver navbar.tsx)
const DESKTOP_QUERY = '(min-width: 1024px)';
// Estas rutas tienen su propia barra superior también en celular
const STAFF_PREFIXES = ['/cocina', '/domiciliario', '/admin'];

function useIsDesktop() {
  return useSyncExternalStore(
    (callback) => {
      const query = window.matchMedia(DESKTOP_QUERY);
      query.addEventListener('change', callback);
      return () => query.removeEventListener('change', callback);
    },
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false,
  );
}

export function AppToastProvider() {
  const pathname = usePathname();
  const override = useToastPlacementOverride();
  const isRecepcion = pathname?.startsWith('/recepcion');

  const isDesktop = useIsDesktop();
  const hasTopBar = !isRecepcion && (isDesktop || STAFF_PREFIXES.some((prefix) => pathname?.startsWith(prefix)));

  const placement = override ?? (isRecepcion ? 'bottom-right' : 'top-right');
  const toastOffset = !placement.startsWith('top') ? 20 : hasTopBar ? 100 : isRecepcion ? 20 : 12;

  return (
    <ToastProvider
      placement={placement}
      toastOffset={toastOffset}
      maxVisibleToasts={10}
    />
  );
}
