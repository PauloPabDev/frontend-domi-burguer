/**
 * Textos de la fila de un pedido en Contabilidad: productos, domiciliario y pago.
 * Sin dependencias para poder probarlo con `node --test`.
 */

type RowItem = {
  id: string | number;
  name?: string;
  quantity?: number | null;
  price?: number | null;
  complements?: RowItem[] | null;
};

const units = (item: RowItem) => item.quantity ?? 1;

/** El menú guarda los nombres en mayúsculas ("PAPAS VAQUERA"); en la fila se leen mejor así: "Papas vaquera". */
export function readableName(name?: string): string {
  const clean = name?.trim();
  if (!clean) return 'Producto';
  if (clean !== clean.toLocaleUpperCase('es')) return clean;
  const lower = clean.toLocaleLowerCase('es');
  return lower.charAt(0).toLocaleUpperCase('es') + lower.slice(1);
}

/**
 * Lista comprimida: junta las líneas del mismo producto y suma sus unidades.
 * Las adiciones no se detallan, solo se avisa que hay; el detalle está al desplegar la fila.
 */
export function summarizeItems(items?: RowItem[] | null): { text: string; extras: string | null } {
  const byProduct = new Map<string, { name: string; quantity: number }>();
  let hasExtras = false;
  let hasPaidExtras = false;

  for (const item of items ?? []) {
    const key = String(item.id);
    const current = byProduct.get(key);
    if (current) current.quantity += units(item);
    else byProduct.set(key, { name: readableName(item.name), quantity: units(item) });

    for (const complement of item.complements ?? []) {
      hasExtras = true;
      if ((complement.price ?? 0) > 0) hasPaidExtras = true;
    }
  }

  return {
    text: byProduct.size
      ? [...byProduct.values()].map((p) => `${p.quantity} ${p.name}`).join(' · ')
      : 'Sin productos',
    extras: hasPaidExtras ? 'con adiciones' : hasExtras ? 'con cambios' : null,
  };
}

/** Nombre del domiciliario. Si el pedido lo tiene asignado pero su nombre no cargó, no se dice que no tiene. */
export function courierLabel(order: { courierId?: string | null; courier?: { name?: string } }): string {
  if (order.courier?.name) return order.courier.name;
  return order.courierId ? 'Domiciliario sin nombre' : 'Sin domiciliario';
}

const PAYMENT_STATUS_TEXT: Record<string, string> = { approved: 'Pagado', failed: 'Pago fallido' };

/** Estado del pago: solo "approved" cuenta como pagado; sin dato se toma como pendiente. */
export function paymentStatusLabel(status?: string | null): string {
  return PAYMENT_STATUS_TEXT[status ?? ''] ?? 'Pendiente';
}
