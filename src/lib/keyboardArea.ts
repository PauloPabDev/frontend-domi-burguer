/** Lo que mide el navegador: el alto de la página y la parte que se ve de verdad. */
export interface ViewportMeasure {
  /** Alto de la página (layout viewport): el teclado no lo cambia. */
  layoutHeight: number;
  /** visualViewport.height */
  height: number;
  /** visualViewport.offsetTop */
  offsetTop: number;
  /** visualViewport.scale */
  scale: number;
}

export interface VisibleArea {
  top: number;
  height: number;
}

/**
 * Lo que tapa un teclado siempre pasa de aquí. Por debajo quedan la barra de direcciones que se
 * esconde y los ~24 px que iOS 26 deja de menos al cerrar el teclado.
 */
const MIN_KEYBOARD_HEIGHT = 120;

/** Área libre encima del teclado, o null si no hay teclado abierto. */
export function getAreaAboveKeyboard({ layoutHeight, height, offsetTop, scale }: ViewportMeasure): VisibleArea | null {
  // Con zoom, el alto visible también baja: se compara como si no lo hubiera
  const covered = layoutHeight - height * scale;
  if (covered < MIN_KEYBOARD_HEIGHT) return null;
  return { top: Math.max(0, Math.round(offsetTop)), height: Math.round(height) };
}
