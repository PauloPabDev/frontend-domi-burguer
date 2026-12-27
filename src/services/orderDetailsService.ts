import { ClientService } from './clientService';
import { LocationService } from './locationService';
import { UserService } from './userService';
import type { DetailTable, DetailTables, Details } from '@/lib/offlineBoard';

/** De dónde sale cada dato que la orden solo trae como id */
const FETCH: { [T in DetailTable]: (id: string, token: string) => Promise<DetailTables[T]> } = {
  clients: async (id, token) => {
    const { body } = await ClientService.getById(id, token);
    return { name: body.name, phone: body.phone };
  },
  users: async (id, token) => {
    const { body } = await UserService.getUserById(id, token);
    return { name: body.name, phone: body.phone || undefined };
  },
  couriers: async (id, token) => {
    const { body } = await UserService.getUserById(id, token);
    return { id: body.id, name: body.name, photoURL: body.photoUrl };
  },
  locations: async (id, token) => (await LocationService.getByIdAuthenticated(id, token)).body,
};

// De a pocos: es trabajo de fondo y no puede quitarle señal a lo que el trabajador está mirando
const AT_A_TIME = 3;

/**
 * Pide los datos que faltan y los entrega por tandas, para que un corte a la mitad no pierda lo que ya
 * llegó. `failed` recibe los que no se pudieron traer.
 */
export async function fetchDetails(
  missing: Record<DetailTable, string[]>,
  token: string,
  { onBatch, onFail }: { onBatch: (details: Details) => Promise<void>; onFail: (table: DetailTable, id: string) => void },
): Promise<void> {
  const jobs = (Object.keys(missing) as DetailTable[]).flatMap((table) => missing[table].map((id) => ({ table, id })));
  for (let i = 0; i < jobs.length; i += AT_A_TIME) {
    const batch: Details = {};
    await Promise.all(
      jobs.slice(i, i + AT_A_TIME).map(async ({ table, id }) => {
        try {
          const value = await FETCH[table](id, token);
          (batch as Record<string, Record<string, unknown>>)[table] = { ...batch[table], [id]: value };
        } catch {
          onFail(table, id);
        }
      }),
    );
    await onBatch(batch);
  }
}
