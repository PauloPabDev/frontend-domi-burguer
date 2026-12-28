// Flujo de caja y cierre de recepción. Contrato de la API en Arceliuz: .claude/docs/tareas/flujo-de-caja.md

export type CajaAccountType = 'cajon' | 'caja_menor' | 'caja_mayor' | 'transferencia' | 'datafono' | 'domiciliario';

export interface CajaAccount {
  id: string;
  type: CajaAccountType;
  name: string;
  /** null = de todas las sedes */
  kitchenId: string | null;
  userId: string | null;
  active: boolean;
  createdBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
  /** Solo lo ve el admin */
  balance?: number;
}

export interface CajaConfig {
  kitchenId: string;
  drawerBase: number;
  courierBase: number;
  differenceLimit: number;
  drawerCap: number;
}

export interface CajaMethodAccount {
  kitchenId: string;
  method: string;
  accountId: string;
}

/** Cantidad de billetes y monedas por denominación: `{ "50000": 2, "200": 3 }` */
export type CajaCount = Record<string, number>;

export type CajaShiftStatus = 'abierto' | 'por_autorizar' | 'rechazado' | 'cerrado';

export type CajaMovementType =
  | 'cobro' | 'rendicion' | 'ajuste' | 'reverso' | 'gasto' | 'pago_personal' | 'base_domiciliario'
  | 'pago_domiciliario' | 'menuda' | 'retiro_caja_mayor' | 'traslado' | 'faltante';

export interface CajaMovement {
  id: string;
  shiftId: string | null;
  kitchenId: string | null;
  businessDay: string | null;
  type: CajaMovementType;
  fromAccountId: string | null;
  toAccountId: string | null;
  amount: number;
  category: string | null;
  note: string | null;
  photoUrl: string | null;
  orderId: string | null;
  courierId: string | null;
  paymentId: string | null;
  reversesId: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface CajaCourierPayment {
  id: string;
  shiftId: string;
  courierId: string;
  deliveries: number;
  deliveryTotal: number;
  minimum: number;
  owed: number;
  base: number;
  baseMode: 'devuelve' | 'diferencia';
  method: 'cash' | 'transfer';
  accountId: string | null;
  createdBy: string | null;
  createdAt: string;
  revertedAt: string | null;
}

export interface CajaUnbilledOrder {
  orderId: string;
  dailyOrderNumber: number | null;
  courierId: string | null;
  paymentMethod: string | null;
  totalPrice: number;
}

export interface CajaRequestData {
  businessDay: string;
  expected: number;
  counted: number;
  difference: number;
  differenceLimit: number;
  pendingOrders: CajaUnbilledOrder[];
}

export type CajaRequestStatus = 'pending' | 'approved' | 'rejected';

export interface CajaCloseRequest {
  id: string;
  shiftId: string;
  kitchenId: string;
  status: CajaRequestStatus;
  data: CajaRequestData;
  requestedBy: string;
  requestedByName: string | null;
  createdAt: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
  note: string | null;
}

/** Como llega por socket al buzón de solicitudes: la solicitud aplanada */
export interface CajaCloseRequestMessage extends Omit<CajaCloseRequest, 'data'>, CajaRequestData {
  requestId: string;
  replay?: boolean;
}

export interface CajaShift {
  id: string;
  kitchenId: string;
  businessDay: string;
  status: CajaShiftStatus;
  openedBy: string;
  openedAt: string;
  openingCount: CajaCount;
  openingTotal: number;
  drawerBase: number;
  count: CajaCount | null;
  countTotal: number | null;
  countedBy: string | null;
  countedAt: string | null;
  /** null hasta guardar el conteo */
  expected: number | null;
  difference: number | null;
  differenceLimit: number | null;
  pendingOrders: CajaUnbilledOrder[] | null;
  closedAt: string | null;
  authorizedBy: string | null;
}

export interface CajaTransferWithoutAccount {
  orderId: string;
  dailyOrderNumber: number | null;
  businessDay: string;
  method: string;
  amount: number;
}

export interface CajaShiftDetail extends CajaShift {
  movements: CajaMovement[];
  courierPayments: CajaCourierPayment[];
  requests: CajaCloseRequest[];
}

export interface CajaCurrentShift extends CajaShiftDetail {
  transfersWithoutAccount: CajaTransferWithoutAccount[];
  unbilledOrders: CajaUnbilledOrder[];
  /** El cajón pasó el tope: hay que retirar (no dice cuánto hay) */
  cashOverCap: boolean;
}

export interface CajaCourierSummary {
  courierId: string;
  name: string;
  deliveries: number;
  deliveryTotal: number;
  /** Pedidos en Entregado sin facturar */
  unbilled: number;
  /** Plata en la calle a su nombre */
  street: number;
  /** Base que lleva sin saldar */
  base: number;
  payment: CajaCourierPayment | null;
}

export interface CajaPaymentInput {
  courierId: string;
  minimum: number;
  baseMode?: 'devuelve' | 'diferencia';
  method?: 'cash' | 'transfer';
  accountId?: string;
  note?: string;
}

export interface CajaPaymentResult extends CajaCourierPayment {
  fromBase: number;
  toPay: number;
  baseReturned: number;
}

export interface CajaCharge {
  orderId: string;
  kitchenId: string;
  businessDay: string;
  dailyOrderNumber: number | null;
  method: string;
  amount: number;
  deliveryPrice: number | null;
  orderStatus: string;
  paymentStatus: string | null;
  courierId: string | null;
  accountId: string | null;
  reference: string | null;
  photoUrl: string | null;
  updatedAt: string;
}

export type CajaManualMovementType = 'gasto' | 'pago_personal' | 'base_domiciliario' | 'menuda' | 'retiro_caja_mayor' | 'traslado' | 'ajuste';

export interface CajaMovementInput {
  shiftId?: string;
  type: CajaManualMovementType;
  amount: number;
  fromAccountId?: string;
  toAccountId?: string;
  courierId?: string;
  category?: string;
  note?: string;
  photo?: Blob | null;
}

export interface CajaCountResult {
  shift: CajaShift;
  request: CajaCloseRequest | null;
}
