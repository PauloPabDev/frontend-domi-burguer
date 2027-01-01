import { getApiUrl } from '@/utils/apiUrl';
import { HttpError } from '@/utils/httpError';
import { BusinessSetting, SettingValue } from '@/types/businessSettings';

/** Valores del negocio (`/api/v2/settings`). Cambiarlos es solo de administradores; los públicos los lee cualquiera */
export class SettingsService {
  private static async request<T>(path: string, init: RequestInit, fallback: string): Promise<T> {
    const response = await fetch(`${getApiUrl()}api/v2/settings${path}`, { cache: 'no-store', ...init });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new HttpError(data?.message || fallback, response.status);
    return data?.body as T;
  }

  /** { id: valor }. Quien lo usa pasa la respuesta por `withFallback` */
  static getPublic(timeoutMs = 8000) {
    return this.request<unknown>('/public', { signal: AbortSignal.timeout(timeoutMs) }, 'No se pudo leer la configuración');
  }

  static getAll(token: string) {
    return this.request<BusinessSetting[]>('', { headers: { Authorization: `Bearer ${token}` } }, 'No se pudo cargar la configuración');
  }

  /** Entran todos o ninguno; `null` devuelve un valor al inicial. Responde la lista completa ya actualizada */
  static save(token: string, values: Record<string, SettingValue | null>) {
    return this.request<BusinessSetting[]>('', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ values }),
    }, 'No se pudo guardar la configuración');
  }
}
