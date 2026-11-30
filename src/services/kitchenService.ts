import { Kitchen, KitchenOpenStatus, KitchenStatus } from '@/types/kitchens';
import { getApiUrl } from '@/utils/apiUrl';

interface KitchenResponse {
  body: Kitchen[];
}

export class KitchenService {
  private static get API_URL(): string {
    return getApiUrl();
  }

  static async findKitchens(): Promise<KitchenResponse> {
    try {
      const response = await fetch(`${this.API_URL}api/v2/kitchens`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        }
      });

      if (!response.ok) {
        throw new Error(`Error al cargar las cocinas: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error en findKitchenss:', error);
      throw error;
    }
  }
  static async findKitchensPublic(): Promise<KitchenResponse> {
    try {
      const response = await fetch(`${this.API_URL}api/v2/kitchens/public`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        }
      });

      if (!response.ok) {
        throw new Error(`Error al cargar las cocinas: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Error en findKitchenss:', error);
      throw error;
    }
  }

  static async findKitchensStatusPublic(): Promise<{ body: KitchenOpenStatus[] }> {
    const response = await fetch(`${this.API_URL}api/v2/kitchens/public/status`);

    if (!response.ok) {
      throw new Error(`Error al cargar el estado de las cocinas: ${response.statusText}`);
    }

    return await response.json();
  }

  /** Lista completa (admin): incluye inactivas y el campo `open` calculado en el servidor */
  static async getAllAdmin(token: string): Promise<KitchenResponse> {
    const response = await fetch(`${this.API_URL}api/v2/kitchens?limit=50`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error('Error al cargar las cocinas');
    return response.json();
  }

  /** Activa o desactiva una cocina (solo admin) */
  static async updateStatus(token: string, id: string, status: Extract<KitchenStatus, 'active' | 'inactive'>): Promise<void> {
    const response = await fetch(`${this.API_URL}api/v2/kitchens/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status }),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error((err as { message?: string }).message || 'No se pudo cambiar el estado de la cocina');
    }
  }
}
