// Qué tan al día está el tablero de un trabajador. Función pura para probarla con `node --test`;
// los relojes y los eventos del navegador están en useBoardStatus.

export type BoardStatus =
  /** Abriendo: todavía no hay órdenes ni se sabe si hay conexión */
  | 'loading'
  /** Las órdenes llegan en tiempo real */
  | 'live'
  /** No hay internet */
  | 'offline'
  /** Hay internet, pero el tiempo real está caído */
  | 'no-realtime'
  /** Hay conexión, pero las órdenes de ahora no han llegado */
  | 'syncing';

export interface BoardSignals {
  /** El servidor ya mandó las órdenes de esta conexión y sigue abierta */
  live: boolean;
  /** Se alcanzó a estar en vivo o a mostrar órdenes guardadas */
  hasOrders: boolean;
  socketConnected: boolean;
  /** navigator.onLine: si es false no hay red; si es true puede no haber internet */
  onLine: boolean;
  /** Lo que se comprobó pidiéndole algo a nuestro propio sitio */
  internet: 'unknown' | 'ok' | 'down';
  /** Ya pasó el margen que se le da a un corte corto antes de avisar */
  graceOver: boolean;
}

export function getBoardStatus({ live, hasOrders, socketConnected, onLine, internet, graceOver }: BoardSignals): BoardStatus {
  if (!onLine) return 'offline';
  if (live) return 'live';
  // Un parpadeo de la red no cambia la página de color
  if (!graceOver) return hasOrders ? 'live' : 'loading';
  if (socketConnected) return 'syncing';
  return internet === 'down' ? 'offline' : 'no-realtime';
}
