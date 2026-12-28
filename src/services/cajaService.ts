import { getApiUrl } from '@/utils/apiUrl';
import { HttpError } from '@/utils/httpError';
import {
  CajaAccount, CajaAccountType, CajaCharge, CajaCloseRequest, CajaConfig, CajaCount, CajaCountResult, CajaCourierSummary,
  CajaCurrentShift, CajaMethodAccount, CajaMovement, CajaMovementInput, CajaPaymentInput, CajaPaymentResult,
  CajaRequestStatus, CajaShift, CajaShiftDetail,
} from '@/types/caja';

/**
 * Caja de recepción (`/api/v2/caja`). Los errores llegan con el mensaje de la API, en español y listo
 * para mostrar, y el código HTTP para distinguir un 409 (no se puede todavía) de un 403.
 */
export class CajaService {
  private static get base(): string {
    return `${getApiUrl()}api/v2/caja`;
  }

  /** Las fotos llegan como rutas relativas firmadas: se completan con el host de la API */
  private static absolute(path: string | null): string | null {
    if (!path || /^https?:\/\//.test(path)) return path;
    return `${getApiUrl().replace(/\/+$/, '')}${path}`;
  }

  private static withPhoto<T extends { photoUrl?: string | null }>(item: T): T {
    return 'photoUrl' in item ? { ...item, photoUrl: this.absolute(item.photoUrl ?? null) } : item;
  }

  private static async request<T>(token: string, path: string, init: RequestInit = {}, fallback = 'No se pudo completar la acción'): Promise<T> {
    const isForm = init.body instanceof FormData;
    const response = await fetch(`${this.base}${path}`, {
      ...init,
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body && !isForm ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new HttpError(data?.message || fallback, response.status);
    return (data?.body ?? null) as T;
  }

  private static json(method: string, body: unknown): RequestInit {
    return { method, body: JSON.stringify(body) };
  }

  /** JSON, o multipart si trae foto (el navegador pone el boundary) */
  private static withOptionalPhoto(method: string, fields: Record<string, unknown>, photo?: Blob | null): RequestInit {
    if (!photo) return this.json(method, fields);
    const form = new FormData();
    Object.entries(fields).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') form.append(key, String(value));
    });
    form.append('photo', photo, 'soporte.jpg');
    return { method, body: form };
  }

  // Configuración, cuentas y métodos

  static getConfig(token: string, kitchenId: string) {
    return this.request<CajaConfig>(token, `/config/${encodeURIComponent(kitchenId)}`);
  }

  static saveConfig(token: string, kitchenId: string, changes: Partial<Omit<CajaConfig, 'kitchenId'>>) {
    return this.request<CajaConfig>(token, `/config/${encodeURIComponent(kitchenId)}`, this.json('PUT', changes), 'No se pudo guardar la configuración');
  }

  static getAccounts(token: string, kitchenId?: string | null) {
    const query = kitchenId ? `?${new URLSearchParams({ kitchenId })}` : '';
    return this.request<CajaAccount[]>(token, `/cuentas${query}`).then((list) => list ?? []);
  }

  static createAccount(token: string, input: { type: Exclude<CajaAccountType, 'domiciliario'>; name: string; kitchenId: string | null }) {
    return this.request<CajaAccount>(token, '/cuentas', this.json('POST', input), 'No se pudo crear la cuenta');
  }

  static updateAccount(token: string, id: string, changes: { name?: string; active?: boolean }) {
    return this.request<CajaAccount>(token, `/cuentas/${encodeURIComponent(id)}`, this.json('PATCH', changes), 'No se pudo actualizar la cuenta');
  }

  static getMethodAccounts(token: string, kitchenId: string) {
    return this.request<CajaMethodAccount[]>(token, `/metodos/${encodeURIComponent(kitchenId)}`).then((list) => list ?? []);
  }

  static setMethodAccount(token: string, kitchenId: string, method: string, accountId: string | null) {
    return this.request<CajaMethodAccount[]>(token, `/metodos/${encodeURIComponent(kitchenId)}`, this.json('PUT', { method, accountId }), 'No se pudo guardar la cuenta del método');
  }

  // Turno y cierre

  static async getCurrentShift(token: string, kitchenId: string) {
    const shift = await this.request<CajaCurrentShift | null>(token, `/turnos/actual?${new URLSearchParams({ kitchenId })}`, {}, 'No se pudo cargar el turno');
    return shift ? { ...shift, movements: shift.movements.map((m) => this.withPhoto(m)) } : null;
  }

  static getShifts(token: string, kitchenId: string, businessDay?: string) {
    const query = new URLSearchParams({ kitchenId, ...(businessDay ? { businessDay } : {}) });
    return this.request<CajaShift[]>(token, `/turnos?${query}`).then((list) => list ?? []);
  }

  static async getShift(token: string, id: string) {
    const shift = await this.request<CajaShiftDetail>(token, `/turnos/${encodeURIComponent(id)}`);
    return { ...shift, movements: shift.movements.map((m) => this.withPhoto(m)) };
  }

  static openShift(token: string, kitchenId: string, count: CajaCount) {
    return this.request<CajaShift>(token, '/turnos', this.json('POST', { kitchenId, count }), 'No se pudo abrir el turno');
  }

  static saveCount(token: string, shiftId: string, count: CajaCount) {
    return this.request<CajaCountResult>(token, `/turnos/${encodeURIComponent(shiftId)}/conteo`, this.json('POST', { count }), 'No se pudo guardar el conteo');
  }

  static resubmit(token: string, shiftId: string) {
    return this.request<CajaCountResult>(token, `/turnos/${encodeURIComponent(shiftId)}/solicitud`, { method: 'POST' }, 'No se pudo volver a pedir la autorización');
  }

  static getRequests(token: string, status?: CajaRequestStatus) {
    const query = status ? `?${new URLSearchParams({ status })}` : '';
    return this.request<CajaCloseRequest[]>(token, `/solicitudes${query}`).then((list) => list ?? []);
  }

  static resolveRequest(token: string, id: string, resolution: 'approve' | 'reject', note?: string) {
    return this.request<CajaCountResult>(token, `/solicitudes/${encodeURIComponent(id)}/resolver`,
      this.json('POST', { resolution, ...(note ? { note } : {}) }), 'No se pudo resolver la solicitud');
  }

  // Plata

  static async createMovement(token: string, { photo, ...input }: CajaMovementInput) {
    const movement = await this.request<CajaMovement>(token, '/movimientos', this.withOptionalPhoto('POST', input, photo), 'No se pudo guardar el movimiento');
    return this.withPhoto(movement);
  }

  static reverseMovement(token: string, id: string, note: string) {
    return this.request<CajaMovement[]>(token, `/movimientos/${encodeURIComponent(id)}/reverso`, this.json('POST', { note }), 'No se pudo reversar el movimiento');
  }

  static getCouriers(token: string, shiftId: string) {
    return this.request<CajaCourierSummary[]>(token, `/turnos/${encodeURIComponent(shiftId)}/domiciliarios`).then((list) => list ?? []);
  }

  static payCourier(token: string, shiftId: string, input: CajaPaymentInput) {
    return this.request<CajaPaymentResult>(token, `/turnos/${encodeURIComponent(shiftId)}/pagos`, this.json('POST', input), 'No se pudo registrar el pago');
  }

  static registerShortfall(token: string, shiftId: string, input: { courierId: string; amount: number; note: string }) {
    return this.request<CajaMovement>(token, `/turnos/${encodeURIComponent(shiftId)}/faltantes`, this.json('POST', input), 'No se pudo anotar el faltante');
  }

  static async getCharges(token: string, kitchenId: string, businessDay?: string) {
    const query = new URLSearchParams({ kitchenId, ...(businessDay ? { businessDay } : {}) });
    const list = await this.request<CajaCharge[]>(token, `/cobros?${query}`);
    return (list ?? []).map((charge) => this.withPhoto(charge));
  }

  static async setChargeAccount(token: string, orderId: string, input: { accountId: string; reference?: string; photo?: Blob | null }) {
    const { photo, ...fields } = input;
    const charge = await this.request<CajaCharge>(token, `/cobros/${encodeURIComponent(orderId)}`,
      this.withOptionalPhoto('PATCH', fields, photo), 'No se pudo guardar la cuenta de la transferencia');
    return this.withPhoto(charge);
  }
}
