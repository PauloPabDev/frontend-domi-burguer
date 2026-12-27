import Link from 'next/link';
import { Button, buttonVariants } from '@/components/ui/button';
import { nationalPhone, parseQuery } from '@/lib/orderSearch';

interface RecepcionSearchEmptyProps {
  query: string;
  /** Hay pedidos cuyo cliente o dirección no ha terminado de llegar */
  loadingData: boolean;
  onClose: () => void;
}

/** Ningún pedido del tablero coincide: decir por qué puede ser y dar la salida */
export function RecepcionSearchEmpty({ query, loadingData, onClose }: RecepcionSearchEmptyProps) {
  const text = query.trim();
  const isPhone = parseQuery(text).kind === 'phone';
  const phone = isPhone ? nationalPhone(text) : '';
  // Historial compara el teléfono sin espacios ni indicativo
  const historialText = phone.length >= 7 ? phone : text;

  return (
    <div className="mx-auto mt-6 max-w-md px-2 flex flex-col items-center gap-3 text-center text-neutral-black-80">
      <p className="text-base font-bold break-words max-w-full">Ningún pedido del tablero coincide con «{text}»</p>
      <p className="text-sm">
        {loadingData
          ? 'Algunos pedidos todavía están cargando el nombre y la dirección; aparecerán aquí si coinciden.'
          : 'Los pedidos ya facturados no están aquí: se buscan en Historial, por nombre o teléfono.'}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" onClick={onClose}>Quitar filtro</Button>
        <Link
          href={`/recepcion/historial?buscar=${encodeURIComponent(historialText)}`}
          className={buttonVariants({ variant: 'light-outline' })}
        >
          Buscar en Historial
        </Link>
        {phone.length === 10 && (
          <Link
            href={`/recepcion/cliente?phone=${encodeURIComponent(`+57${phone}`)}`}
            className={buttonVariants({ variant: 'light-outline' })}
          >
            Ver el cliente
          </Link>
        )}
      </div>
    </div>
  );
}
