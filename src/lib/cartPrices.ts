// Vuelve a calcular los precios del carrito con el catálogo vigente de la API.
// El carrito vive en localStorage: si un precio cambia después de agregar el producto, sin esto el
// cliente ve un total y la API cobra otro (la API siempre cobra el precio vigente).
// Sin dependencias para poder probarlo con `node --test`.

export type PriceList = Record<string, number>;

interface PricedComplement {
  id: number | string;
  quantity: number;
  price?: number | null;
  rewardCode?: string;
}

interface PricedLine {
  productId: number | string;
  name: string;
  price: number;
  basePrice: number;
  quantity: number;
  complements: PricedComplement[];
  rewardCode?: string;
}

export interface PriceChange {
  name: string;
  before: number;
  after: number;
}

const known = (prices: PriceList, id: number | string) => {
  const price = prices[String(id)];
  return typeof price === "number" && Number.isFinite(price) && price >= 0 ? price : undefined;
};

// Igual que calculateTotalPrice (src/lib/utils.ts): base + adiciones con precio
const lineTotal = (basePrice: number, complements: PricedComplement[]) =>
  complements.reduce(
    (total, complement) =>
      complement.price && complement.price > 0 ? total + complement.price * complement.quantity : total,
    basePrice
  );

export function repriceCart<T extends PricedLine>(
  items: T[],
  prices: PriceList
): { items: T[]; changes: PriceChange[] } {
  const changes: PriceChange[] = [];
  const repriced = items.map((item) => {
    // Los premios gratis conservan su precio: el descuento lo aplica la API con el código
    if (item.rewardCode) return item;
    const basePrice = known(prices, item.productId) ?? item.basePrice;
    const complements = item.complements.map((complement) => {
      if (complement.rewardCode) return complement;
      const price = known(prices, complement.id);
      return price === undefined || price === complement.price ? complement : { ...complement, price };
    });
    const price = lineTotal(basePrice, complements);
    if (price === item.price && basePrice === item.basePrice) return item;
    if (price !== item.price) changes.push({ name: item.name, before: item.price, after: price });
    return { ...item, basePrice, price, complements } as T;
  });
  return { items: repriced, changes };
}

// Lista de precios a partir de la respuesta de GET /api/v2/products
export function pricesFromProducts(products: unknown): PriceList | null {
  if (!Array.isArray(products)) return null;
  const prices: PriceList = {};
  for (const product of products) {
    const { id, price } = (product ?? {}) as { id?: unknown; price?: unknown };
    if ((typeof id === "string" || typeof id === "number") && typeof price === "number") prices[String(id)] = price;
  }
  return Object.keys(prices).length > 0 ? prices : null;
}
