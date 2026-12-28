import { useEffect, useState } from "react";
import { getAreaAboveKeyboard, type VisibleArea } from "@/lib/keyboardArea";

/**
 * Parte de la pantalla que queda libre mientras el teclado del celular está abierto, o null si no lo está.
 *
 * Ni `dvh` ni `bottom: 0` se enteran del teclado en iPhone ni en Chrome de Android: el teclado se pone
 * encima de la página sin encogerla. Lo único que lo mide es visualViewport.
 *
 * No depende del foco a propósito: al tocar un botón el campo lo pierde, y mover el modal antes de
 * que llegue el click haría que el toque cayera en otro lado.
 */
export function useAreaAboveKeyboard(enabled: boolean): VisibleArea | null {
  const [area, setArea] = useState<VisibleArea | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!enabled || !viewport) return;

    const update = () => {
      const next = getAreaAboveKeyboard({
        layoutHeight: document.documentElement.clientHeight,
        height: viewport.height,
        offsetTop: viewport.offsetTop,
        scale: viewport.scale,
      });
      setArea((prev) => (prev?.top === next?.top && prev?.height === next?.height ? prev : next));
    };

    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      setArea(null);
    };
  }, [enabled]);

  return area;
}
