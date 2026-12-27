"use client";

import { memo } from 'react';
import { Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface RecepcionSearchBannerProps {
  /** Hay texto escrito: el tablero está filtrado */
  active: boolean;
  count: number;
  total: number;
  /** Pedidos que entraron con el filtro puesto y que no se están viendo */
  hiddenNewCount: number;
  onQueryChange: (text: string) => void;
  onShowNew: () => void;
  onClose: () => void;
}

/**
 * Franja amarilla del buscador: se monta al abrirla desde la lupa y se queda mientras haya filtro,
 * para que nadie crea que está viendo todos los pedidos.
 *
 * El campo no es controlado: el texto vive en el input y aquí solo llega el resultado, así que la
 * franja se vuelve a pintar únicamente si cambia un número.
 */
export const RecepcionSearchBanner = memo(function RecepcionSearchBanner({
  active,
  count,
  total,
  hiddenNewCount,
  onQueryChange,
  onShowNew,
  onClose,
}: RecepcionSearchBannerProps) {
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        // «Buscar» en el teclado del celular: ya está filtrado, solo se guarda el teclado
        (document.activeElement as HTMLElement | null)?.blur();
      }}
      className="-mx-4 px-4 py-2 shrink-0 flex flex-wrap items-center gap-2 md:gap-3 bg-accent-yellow-100 text-neutral-black-80 motion-safe:animate-[search-banner-in_180ms_ease-out]"
    >
      <label className="basis-full md:basis-0 md:flex-1 min-w-0 flex items-center gap-2 h-11 rounded-full border-[1.5px] border-neutral-black-80 bg-white px-4 focus-within:ring-2 focus-within:ring-neutral-black-80/40">
        <Search size={18} className="shrink-0" aria-hidden="true" />
        <span className="sr-only">Buscar pedido por nombre, teléfono o dirección</span>
        <input
          type="text"
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder="Nombre, teléfono o dirección"
          onChange={(e) => onQueryChange(e.target.value)}
          // Al volver al campo, lo escrito queda seleccionado: buscar a otra persona es escribir encima
          onFocus={(e) => e.target.select()}
          // 16px: con menos, iPhone acerca la pantalla al tocar el campo
          className="w-full bg-transparent text-base font-semibold outline-none placeholder:font-medium placeholder:text-neutral-black-50"
        />
      </label>

      <span role="status" className="mr-auto md:mr-0 text-sm font-bold whitespace-nowrap">
        {active ? (
          <>
            {count} de {total}
            {/* En celular se acorta cuando aparece «1 nuevo · Ver», para que todo quepa en una fila */}
            <span className={cn(hiddenNewCount > 0 && 'max-md:sr-only')}> {total === 1 ? 'pedido' : 'pedidos'}</span>
          </>
        ) : (
          'Escribe para filtrar'
        )}
      </span>

      {hiddenNewCount > 0 && (
        <button
          type="button"
          onClick={onShowNew}
          title="Quitar el filtro y ver el pedido nuevo"
          className="h-9 px-3 rounded-full bg-primary-red hover:bg-primary-red-100 text-white text-[13px] font-bold whitespace-nowrap transition-colors"
        >
          {hiddenNewCount} {hiddenNewCount === 1 ? 'nuevo' : 'nuevos'} · Ver
        </button>
      )}

      <Button type="button" variant="dark" onClick={onClose} className="h-11 px-3.5 md:px-4">
        <X size={16} />
        Quitar filtro
      </Button>
    </form>
  );
});
