// Páginas que se guardan completas en el equipo para que la app abra sin internet.
// Las usan next.config.ts (qué guardar) y sw.ts (cuándo mostrarlo): sin imports.

/** Tableros con órdenes guardadas. Las vistas particulares van antes que la general. */
export const BOARD_PATHS = ['/domiciliario/enfoque', '/domiciliario', '/cocina', '/recepcion'];

/** Historiales que se pueden consultar sin internet */
const HISTORY_PATHS = ['/domiciliario/historial', '/recepcion/historial'];

export const WORKER_SHELLS = [...BOARD_PATHS, ...HISTORY_PATHS];

/** El inicio también: es lo que abre el icono de la app */
export const APP_SHELLS = ['/', ...WORKER_SHELLS];

/**
 * Dirección con la que se guarda. El parámetro evita que el service worker entregue la copia cuando sí
 * hay internet: la página pedida («/cocina») no coincide y se busca primero en la red.
 */
export const shellUrl = (path: string) => `${path}?copia-sin-internet`;
