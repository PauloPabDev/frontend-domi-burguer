// Páginas que se guardan completas en el equipo para que la app abra sin internet.
// Las usan next.config.ts (qué guardar) y sw.ts (cuándo mostrarlo): sin imports.

/** Tableros con órdenes guardadas */
export const WORKER_SHELLS = ['/domiciliario', '/domiciliario/enfoque', '/cocina', '/recepcion'];

/** El inicio también: es lo que abre el icono de la app */
export const APP_SHELLS = ['/', ...WORKER_SHELLS];

/**
 * Dirección con la que se guarda. El parámetro evita que el service worker entregue la copia cuando sí
 * hay internet: la página pedida («/cocina») no coincide y se busca primero en la red.
 */
export const shellUrl = (path: string) => `${path}?copia-sin-internet`;
