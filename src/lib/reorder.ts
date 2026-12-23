// "Volver a pedir": convierte un pedido del historial en líneas del carrito.
// - Cada producto se busca en el menú actual; lo que ya no está, está agotado o la API marca inactivo se quita.
// - Las adiciones y los "sin" se traducen con el catálogo de adiciones del sitio (mismo formato que arma el modal).
// - No se copia ningún código: ni el de descuento, ni los productos o adiciones que fueron premio de un código,
//   ni la tarjeta de bienvenida que la API agrega sola al primer pedido.
// - Los precios son los vigentes; si cambiaron respecto al pedido viejo se avisa.
// Sin dependencias para poder probarlo con `node --test`.

export type PriceList = Record<string, number>;

export interface ReorderSourceItem {
  id: string | number;
  name?: string;
  price?: number | null;
  quantity?: number | null;
  codes?: string[] | null;
  complements?: ReorderSourceItem[] | null;
}

export interface ReorderSourceOrder {
  orderItems: ReorderSourceItem[];
  codes?: string[] | null;
}

export interface ReorderMenuProduct {
  id: number;
  name: string;
  basePrice: number;
  image1: string;
  allowCustomization: boolean;
  customizationType: "burger" | "papas" | "none";
  soldOut?: boolean;
}

export interface ReorderCatalogComplement {
  id: number | string;
  name?: string;
  quantity: number;
  price?: number | null;
  type?: "removable" | "special" | "addable";
  additionId?: number;
  minusId?: number;
  minusComplement: boolean;
  icon?: string;
}

export interface ReorderLine<C extends ReorderCatalogComplement = ReorderCatalogComplement> {
  productId: number;
  name: string;
  price: number;
  basePrice: number;
  quantity: 1;
  image1: string;
  complements: C[];
  allowCustomization: boolean;
  customizationType: ReorderMenuProduct["customizationType"];
}

export type ReorderNotice =
  | { kind: "product_removed"; name: string }
  | { kind: "complement_removed"; name: string }
  | { kind: "gift_removed"; name: string }
  | { kind: "code_removed"; code: string }
  | { kind: "price_changed"; name: string; before: number; after: number };

export interface ReorderOptions<C extends ReorderCatalogComplement> {
  menu: ReorderMenuProduct[];
  catalog: C[];
  /** Precios vigentes de la API; si no hay, se usan los del menú y del catálogo */
  prices?: PriceList | null;
  /** Ids que la API marca inactivos */
  inactiveIds?: Iterable<string | number> | null;
  /** Adición que la API agrega sola a los clientes nuevos (tarjeta de bienvenida) */
  welcomeComplementId?: string | number;
}

export interface ReorderResult<C extends ReorderCatalogComplement> {
  lines: ReorderLine<C>[];
  notices: ReorderNotice[];
}

export const WELCOME_COMPLEMENT_ID = "26";

const known = (prices: PriceList | null | undefined, id: number | string) => {
  const price = prices?.[String(id)];
  return typeof price === "number" && Number.isFinite(price) && price >= 0 ? price : undefined;
};

const hasCodes = (item: { codes?: string[] | null }) => Array.isArray(item.codes) && item.codes.length > 0;

// Igual que calculateTotalPrice (src/lib/utils.ts): base + adiciones con precio
const lineTotal = (basePrice: number, complements: { price?: number | null; quantity: number }[]) =>
  complements.reduce(
    (total, c) => (c.price && c.price > 0 ? total + c.price * c.quantity : total),
    basePrice
  );

export function buildReorder<C extends ReorderCatalogComplement>(
  order: ReorderSourceOrder,
  { menu, catalog, prices, inactiveIds, welcomeComplementId = WELCOME_COMPLEMENT_ID }: ReorderOptions<C>
): ReorderResult<C> {
  const inactive = new Set([...(inactiveIds ?? [])].map(String));
  const notices: ReorderNotice[] = [];
  const noticeKeys = new Set<string>();
  const notice = (n: ReorderNotice) => {
    const key = JSON.stringify(n.kind === "price_changed" ? { k: n.kind, n: n.name } : n);
    if (noticeKeys.has(key)) return;
    noticeKeys.add(key);
    notices.push(n);
  };
  const codesSeen = new Set<string>();
  const noteCodes = (codes?: string[] | null) =>
    codes?.forEach((code) => {
      if (code && !codesSeen.has(code)) {
        codesSeen.add(code);
        notice({ kind: "code_removed", code });
      }
    });

  noteCodes(order.codes);

  // Traduce una adición del pedido al formato del carrito
  const toCartComplement = (source: ReorderSourceItem): C | "skip" | null => {
    const id = String(source.id);
    if (id === String(welcomeComplementId)) return "skip";
    // Un mismo id de la API puede estar como "sin X" y como "solo Y" (p. ej. 22: sin salsa roja = solo salsa blanca).
    // Ambas formas envían el mismo id y el modal de adiciones las reconoce igual; se prefiere el "sin".
    const asRemoval = catalog.find((c) => c.minusId !== undefined && String(c.minusId) === id)
      ?? catalog.find((c) => c.type === "removable" && String(c.id) === id);
    if (asRemoval) {
      return { ...asRemoval, id: source.id, minusComplement: true, quantity: 1, price: 0 } as C;
    }
    // Los "removable" (salsas que ya trae el producto) no suman: la adición pagada es la entrada "addable"
    const asAddition = catalog.find(
      (c) => c.type !== "removable" && c.additionId !== undefined && String(c.additionId) === id
    );
    if (asAddition && !inactive.has(id)) {
      const price = known(prices, id) ?? asAddition.price ?? null;
      return {
        ...asAddition,
        id: source.id,
        minusComplement: false,
        quantity: Math.max(1, source.quantity ?? 1),
        price,
      } as C;
    }
    return null;
  };

  const lines: ReorderLine<C>[] = [];

  for (const item of order.orderItems ?? []) {
    const product = menu.find((p) => String(p.id) === String(item.id));
    const name = product?.name ?? item.name ?? "Un producto";

    // Productos que fueron premio de un código: no se repiten
    if (hasCodes(item)) {
      noteCodes(item.codes);
      notice({ kind: "gift_removed", name });
      continue;
    }

    if (!product || product.soldOut || inactive.has(String(item.id))) {
      notice({ kind: "product_removed", name });
      continue;
    }

    const complements: C[] = [];
    for (const source of item.complements ?? []) {
      if (hasCodes(source)) {
        noteCodes(source.codes);
        const gift = catalog.find((c) => c.type !== "removable" && String(c.additionId) === String(source.id));
        notice({ kind: "gift_removed", name: gift?.name ?? source.name ?? "Una adición" });
        continue;
      }
      const complement = toCartComplement(source);
      if (complement === "skip") continue;
      if (!complement) {
        notice({ kind: "complement_removed", name: source.name ?? "Una adición" });
        continue;
      }
      complements.push(complement);
    }

    const basePrice = known(prices, product.id) ?? product.basePrice;
    const price = lineTotal(basePrice, complements);

    // Precio de una unidad en el pedido viejo (sin la tarjeta de bienvenida)
    if (typeof item.price === "number") {
      const before = lineTotal(
        item.price,
        (item.complements ?? [])
          .filter((c) => String(c.id) !== String(welcomeComplementId) && !hasCodes(c))
          .filter((c) => complements.some((kept) => String(kept.id) === String(c.id)))
          .map((c) => ({ price: c.price, quantity: Math.max(1, c.quantity ?? 1) }))
      );
      if (before !== price) notice({ kind: "price_changed", name: product.name, before, after: price });
    }

    const units = Math.max(1, Math.floor(item.quantity ?? 1));
    for (let i = 0; i < units; i++) {
      lines.push({
        productId: product.id,
        name: product.name,
        price,
        basePrice,
        quantity: 1,
        image1: product.image1,
        complements: complements.map((c) => ({ ...c })),
        allowCustomization: product.allowCustomization,
        customizationType: product.customizationType,
      });
    }
  }

  return { lines, notices };
}

/** Ids inactivos a partir de la respuesta de GET /api/v2/products */
export function inactiveIdsFromProducts(products: unknown): string[] {
  if (!Array.isArray(products)) return [];
  return products
    .filter((p) => (p as { status?: unknown })?.status === "inactive")
    .map((p) => String((p as { id?: unknown }).id));
}
