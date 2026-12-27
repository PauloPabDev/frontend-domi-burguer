// Buscador del tablero de recepción: un solo campo para nombre, teléfono y dirección.
// - Sin tildes ni mayúsculas, y con letras que suenan igual ("Gomes" encuentra a Gómez).
// - Teléfono con espacios, con +57 o solo los últimos números.
// - Direcciones escritas distinto: "Kra 72 98", "cra.72 #98" y "Carrera 72 # 98-15" son la misma.
// Sin dependencias para poder probarlo con `node --test`.

/** Tramo del texto original que coincidió, para resaltarlo: [inicio, fin) */
export type TextRange = readonly [start: number, end: number];

export interface OrderMatch {
  name: TextRange[];
  address: TextRange[];
  floor: TextRange[];
  /** Tramos sobre los 10 dígitos de nationalPhone() */
  phone: TextRange[];
}

/** Lo que el buscador necesita de un pedido (WorkerOrder lo cumple) */
export interface SearchableOrder {
  id: string;
  clientId?: string;
  userId?: string;
  locationId?: string;
  client?: { name?: string; phone?: string };
  user?: { name?: string; phone?: string };
  location?: { address?: string; floor?: string };
  deliveryAddress?: { address?: string; floor?: string };
}

interface Word {
  text: string;
  start: number;
  end: number;
}

interface OrderIndex {
  name: Word[];
  address: Word[];
  floor: Word[];
  phone: string;
}

const STREET_TYPES = new Map<string, string>([
  ...['carrera', 'cra', 'cr', 'kra', 'kr', 'k'].map((w) => [w, 'cra'] as const),
  ...['calle', 'cll', 'cl', 'c'].map((w) => [w, 'cl'] as const),
  ...['diagonal', 'diag', 'dg'].map((w) => [w, 'dg'] as const),
  ...['transversal', 'transv', 'trans', 'tv', 'tr'].map((w) => [w, 'tv'] as const),
  ...['circular', 'circ', 'cq'].map((w) => [w, 'cq'] as const),
  ...['avenida', 'avda', 'av'].map((w) => [w, 'av'] as const),
]);

const STREET_NAMES: Record<string, string> = {
  cra: 'carrera', cl: 'calle', dg: 'diagonal', tv: 'transversal', cq: 'circular', av: 'avenida',
};

/** "No.", "Nro"… antes de un número no dicen nada */
const NUMBER_WORDS = new Set(['no', 'nro', 'num', 'numero', 'n']);

const MIN_PHONE_DIGITS = 3;

const digitsOf = (s?: string) => (s ?? '').replace(/\D/g, '');

/** Los 10 dígitos del celular, sin el +57 */
export const nationalPhone = (phone?: string) => digitsOf(phone).slice(-10);

// Un carácter por carácter: las posiciones siguen sirviendo para resaltar el texto original
const fold = (s: string) =>
  s.split('').map((c) => (c.normalize('NFD')[0] ?? ' ').toLowerCase()[0]).join('');

// Letras que en español suenan igual
const sound = (word: string) =>
  word
    .replace(/qu(?=[ei])/g, 'k')
    .replace(/c(?=[ei])/g, 's')
    .replace(/z/g, 's')
    .replace(/v/g, 'b')
    .replace(/ll/g, 'y')
    .replace(/(^|[^c])h/g, '$1')
    .replace(/c(?!h)/g, 'k')
    .replace(/(.)\1+/g, '$1');

const isNumber = (word?: Word) => !!word && /^\d/.test(word.text);

function wordsOf(text = ''): Word[] {
  const raw: Word[] = [];
  const pattern = /[a-z]+|\d+/g;
  const folded = fold(text);
  for (let m = pattern.exec(folded); m; m = pattern.exec(folded)) {
    raw.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  }
  const words: Word[] = [];
  for (let i = 0; i < raw.length; i++) {
    let word = raw[i];
    const next = raw[i + 1];
    if (NUMBER_WORDS.has(word.text) && isNumber(next)) continue;
    // "45 B" y "45B" son lo mismo
    if (/^\d+$/.test(word.text) && next && /^[a-z]$/.test(next.text) && next.start - word.end <= 1) {
      word = { text: word.text + next.text, start: word.start, end: next.end };
      i++;
    }
    words.push(word);
  }
  return words;
}

/** La vía se junta con su número ("cra72") para que "cra 80" no encuentre "Cra 45 # 80-12" */
function addressIndex(text?: string): Word[] {
  const words = wordsOf(text);
  return words.flatMap((word, i) => {
    const street = STREET_TYPES.get(word.text);
    const next = words[i + 1];
    if (!street || !isNumber(next)) return [word];
    return [
      { text: street + next.text, start: word.start, end: next.end },
      { ...word, text: street },
      // "carr", a medio escribir, también encuentra "Cra 45"
      { ...word, text: STREET_NAMES[street] },
    ];
  });
}

function queryTerms(query: string): string[] {
  const words = wordsOf(query);
  const terms: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const { text } = words[i];
    const street = STREET_TYPES.get(text);
    if (street && isNumber(words[i + 1])) terms.push(street + words[++i].text);
    else terms.push(street && text.length > 1 ? street : text);
  }
  return terms;
}

export const orderClientName = (o: SearchableOrder) => o.client?.name ?? o.user?.name ?? '';
export const orderPhone = (o: SearchableOrder) => o.client?.phone ?? o.user?.phone ?? '';

function indexOrder(order: SearchableOrder): OrderIndex {
  return {
    name: wordsOf(orderClientName(order)),
    address: addressIndex(order.location?.address ?? order.deliveryAddress?.address),
    floor: wordsOf(order.location?.floor ?? order.deliveryAddress?.floor),
    phone: nationalPhone(orderPhone(order)),
  };
}

/** Rango resaltado si la palabra empieza por el término; null si no coincide */
function matchWord(word: Word, term: string): TextRange | null {
  const plain = word.text.length === word.end - word.start;
  if (word.text.startsWith(term)) return [word.start, plain ? word.start + term.length : word.end];
  if (term.length > 2 && /^[a-z]+$/.test(term) && sound(word.text).startsWith(sound(term))) {
    return [word.start, word.end];
  }
  return null;
}

type ParsedQuery =
  | { kind: 'all' }
  | { kind: 'phone'; digits: string; onlyPhone: boolean; terms: string[] }
  | { kind: 'text'; terms: string[] };

export function parseQuery(raw: string): ParsedQuery {
  const query = raw.trim();
  const terms = queryTerms(query);
  if (/^[\d\s()+.-]+$/.test(query) && /\d/.test(query)) {
    const international = query.startsWith('+');
    let digits = digitsOf(query);
    if ((international || digits.length > 10) && digits.startsWith('57')) digits = digits.slice(2);
    // "+", "+5" y "+57": todavía está escribiendo el indicativo
    else if (international && '57'.startsWith(digits)) digits = '';
    return { kind: 'phone', digits, onlyPhone: international || /[()]/.test(query), terms };
  }
  return terms.length ? { kind: 'text', terms } : { kind: 'all' };
}

function matchIndex(index: OrderIndex, query: ParsedQuery): OrderMatch | null {
  const match: OrderMatch = { name: [], address: [], floor: [], phone: [] };
  if (query.kind === 'all') return match;

  const inPhone = (digits: string) => {
    const at = digits.length >= MIN_PHONE_DIGITS ? index.phone.indexOf(digits) : -1;
    if (at >= 0) match.phone.push([at, at + digits.length]);
    return at >= 0;
  };

  if (query.kind === 'phone') {
    if (inPhone(query.digits)) return match;
    // "57 300 000…" a medio escribir, sin el +
    if (/^57\d{3}/.test(query.digits) && index.phone.startsWith(query.digits.slice(2))) {
      match.phone.push([0, query.digits.length - 2]);
      return match;
    }
    if (query.onlyPhone) return index.phone.startsWith(query.digits) ? match : null;
  }

  for (const term of query.terms) {
    let found = false;
    for (const field of ['name', 'address', 'floor'] as const) {
      for (const word of index[field]) {
        const range = matchWord(word, term);
        if (!range) continue;
        match[field].push(range);
        found = true;
      }
    }
    if (/^\d+$/.test(term) && inPhone(term)) found = true;
    if (!found) return null;
  }
  return match;
}

export const matchOrder = (order: SearchableOrder, query: string) => matchIndex(indexOrder(order), parseQuery(query));

const sameRanges = (a: TextRange[], b: TextRange[]) =>
  a.length === b.length && a.every((r, i) => r[0] === b[i][0] && r[1] === b[i][1]);

const sameMatch = (a: OrderMatch, b: OrderMatch) =>
  sameRanges(a.name, b.name) && sameRanges(a.address, b.address) &&
  sameRanges(a.floor, b.floor) && sameRanges(a.phone, b.phone);

export type OrderMatches = ReadonlyMap<string, OrderMatch>;

/**
 * Buscador con memoria, pensado para React: conserva las mismas referencias mientras el resultado
 * no cambie. Así una card con memo() solo se vuelve a pintar si cambió lo que ella resalta, y si
 * nada cambió se devuelve el mismo Map. Cada pedido se indexa una sola vez.
 */
export function createOrderSearcher() {
  const indexes = new WeakMap<SearchableOrder, OrderIndex>();
  let previous: OrderMatches = new Map();

  return (orders: SearchableOrder[], rawQuery: string): OrderMatches => {
    const query = parseQuery(rawQuery);
    const next = new Map<string, OrderMatch>();
    let changed = false;
    for (const order of orders) {
      let index = indexes.get(order);
      if (!index) indexes.set(order, (index = indexOrder(order)));
      const match = matchIndex(index, query);
      if (!match) continue;
      const before = previous.get(order.id);
      const kept = before && sameMatch(before, match) ? before : match;
      if (kept !== before) changed = true;
      next.set(order.id, kept);
    }
    if (changed || next.size !== previous.size) previous = next;
    return previous;
  };
}

/** Pedidos cuyo cliente o dirección todavía no llega: aún no se pueden encontrar */
export const isMissingData = (o: SearchableOrder) =>
  (!!o.clientId && !o.client) || (!!o.userId && !o.clientId && !o.user) || (!!o.locationId && !o.location && !o.deliveryAddress);

/** Lo que había en el tablero al empezar a buscar */
export interface SearchBaseline {
  ids: ReadonlySet<string>;
  kitchenIds: ReadonlySet<string | undefined>;
}

type KitchenOrder = SearchableOrder & { kitchenId?: string };

export const takeBaseline = (orders: KitchenOrder[]): SearchBaseline => ({
  ids: new Set(orders.map((o) => o.id)),
  kitchenIds: new Set(orders.map((o) => o.kitchenId)),
});

/**
 * Pedidos que entraron con el filtro puesto y que el filtro esconde. Si se cambia de cocina
 * a mitad de búsqueda, los de la otra cocina no cuentan como nuevos.
 */
export function newHiddenIds(orders: KitchenOrder[], matches: OrderMatches, baseline: SearchBaseline): string[] {
  return orders
    .filter((o) => !baseline.ids.has(o.id) && !matches.has(o.id))
    .filter((o) => !o.kitchenId || !baseline.ids.size || baseline.kitchenIds.has(o.kitchenId))
    .map((o) => o.id);
}
