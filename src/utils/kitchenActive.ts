import { KitchenStatus } from '@/types/kitchens';

/** Sin `status` (datos viejos) cuenta como activa; cualquier otro valor distinto de 'active' no es operable. */
export const isKitchenActive = (k: { status?: KitchenStatus }) => !k.status || k.status === 'active';

/** Nombre para listas: marca las que no están activas */
export const kitchenLabel = (k: { name: string; status?: KitchenStatus }) =>
  isKitchenActive(k) ? k.name : `${k.name} (inactiva)`;
