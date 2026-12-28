// Reglas de la caja que la pantalla necesita antes de llamar a la API. La API vuelve a calcular todo:
// esto es solo para mostrar el conteo y el pago mientras recepción los escribe.

import type {
  CajaAccount, CajaAccountType, CajaCount, CajaManualMovementType, CajaMovement, CajaMovementType, CajaShiftStatus,
} from '../types/caja.ts';

/** Billetes y monedas que acepta la API, de mayor a menor */
export const DENOMINATIONS = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50] as const;
/** Desde este valor son billetes */
export const SMALLEST_BILL = 2000;

export const emptyCount = (): CajaCount => Object.fromEntries(DENOMINATIONS.map((value) => [String(value), 0]));

/** Total en pesos de un conteo */
export const countTotal = (count: CajaCount | null | undefined): number =>
  Object.entries(count ?? {}).reduce((total, [value, quantity]) => total + Number(value) * (Number(quantity) || 0), 0);

/** Solo las denominaciones con algo, para mandarlas a la API */
export const compactCount = (count: CajaCount): CajaCount =>
  Object.fromEntries(Object.entries(count).filter(([, quantity]) => Number(quantity) > 0).map(([value, quantity]) => [value, Number(quantity)]));

/** "$45.000" → 45000. Ignora puntos, comas, espacios y el signo de pesos */
export const parseMoney = (text: string): number => {
  const digits = String(text ?? '').replace(/\D/g, '');
  return digits ? Number(digits) : 0;
};

export const formatMoney = (value: number): string =>
  `${value < 0 ? '−' : ''}$${Math.abs(Math.round(value)).toLocaleString('es-CO')}`;

export const formatDenomination = (value: number): string => `$${value.toLocaleString('es-CO')}`;

export type BaseMode = 'devuelve' | 'diferencia';

/**
 * Pago del final del turno, igual que en la API: el mayor entre sus domicilios y el mínimo de hoy.
 * `devuelve`: trae la base y se le paga entero. `diferencia`: se queda la base como parte del pago.
 */
export const courierSettlement = ({ deliveryTotal, minimum, base, baseMode }: {
  deliveryTotal: number; minimum: number; base: number; baseMode: BaseMode;
}) => {
  const owed = Math.max(deliveryTotal, minimum);
  const fromBase = baseMode === 'diferencia' ? Math.min(base, owed) : 0;
  return { owed, fromBase, toPay: owed - fromBase, baseReturned: base - fromBase };
};

/** Si el cierre necesita al administrador: diferencia en el límite o más, o pedidos sin facturar */
export const needsAuthorization = (difference: number, limit: number, unbilled = 0) =>
  Math.abs(difference) >= limit || unbilled > 0;

export const ACCOUNT_TYPE_LABELS: Record<CajaAccountType, string> = {
  cajon: 'Cajón',
  caja_menor: 'Caja menor',
  caja_mayor: 'Caja mayor',
  transferencia: 'Transferencia',
  datafono: 'Datáfono',
  domiciliario: 'Domiciliario',
};

export const MOVEMENT_LABELS: Record<CajaMovementType, string> = {
  cobro: 'Cobro',
  rendicion: 'Facturado al volver',
  ajuste: 'Ajuste',
  reverso: 'Reverso',
  gasto: 'Gasto',
  pago_personal: 'Pago a personal',
  base_domiciliario: 'Base a domiciliario',
  pago_domiciliario: 'Pago a domiciliario',
  menuda: 'Menuda',
  retiro_caja_mayor: 'Retiro a caja mayor',
  traslado: 'Traslado',
  faltante: 'Faltante',
};

export const SHIFT_STATUS_LABELS: Record<CajaShiftStatus, string> = {
  abierto: 'Abierto',
  por_autorizar: 'Esperando al administrador',
  rechazado: 'Rechazado por el administrador',
  cerrado: 'Cerrado',
};

/** Lo que recepción registra a mano desde el botón +. El ajuste y el traslado son del admin */
export const RECEPTION_MOVEMENTS: { type: CajaManualMovementType; label: string; hint: string }[] = [
  { type: 'gasto', label: 'Gasto', hint: 'Gas, empaques, un insumo urgente' },
  { type: 'pago_personal', label: 'Pago a personal', hint: 'Turno de un ayudante' },
  { type: 'base_domiciliario', label: 'Base a domiciliario', hint: 'Plata de cambio al empezar' },
  { type: 'menuda', label: 'Menuda', hint: 'Sencillo que entra al cajón' },
  { type: 'retiro_caja_mayor', label: 'Retiro a caja mayor', hint: 'Sacar plata del cajón' },
];

export const EXPENSE_CATEGORIES = ['Gas', 'Empaques', 'Insumo urgente', 'Aseo', 'Otro'];

/**
 * Cómo afecta un movimiento al cajón: + entra, − sale, 0 no lo toca.
 * Sirve para pintar la lista; el saldo lo calcula la API.
 */
export const drawerEffect = (movement: Pick<CajaMovement, 'fromAccountId' | 'toAccountId' | 'amount'>, drawerId?: string | null) => {
  if (!drawerId) return 0;
  if (movement.toAccountId === drawerId && movement.fromAccountId !== drawerId) return movement.amount;
  if (movement.fromAccountId === drawerId && movement.toAccountId !== drawerId) return -movement.amount;
  return 0;
};

/** Las cuentas a donde puede llegar una transferencia de la sede (más las de todas las sedes) */
export const transferAccountsOf = (accounts: CajaAccount[], kitchenId: string | null | undefined) =>
  accounts.filter((account) => account.active
    && ['transferencia', 'datafono'].includes(account.type)
    && (!account.kitchenId || account.kitchenId === kitchenId));

export const accountName = (accounts: CajaAccount[], id: string | null | undefined, fallback = '—') =>
  accounts.find((account) => account.id === id)?.name ?? fallback;

export const METHOD_LABELS: Record<string, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  bancolombia: 'Bancolombia',
  nequi: 'Nequi',
  credit_card: 'Tarjeta de crédito',
  debit_card: 'Tarjeta débito',
};
