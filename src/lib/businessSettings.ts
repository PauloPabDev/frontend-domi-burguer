// Valores del negocio que los administradores cambian en /admin/configuracion. Mandan los de la API; los de
// aquí son el respaldo cuando no contesta (o todavía no los tiene), y son los mismos iniciales de Arceliuz
// (src/Settings/domain/settingsCatalog.js). Sin imports con «@/»: también lo usan las pruebas.

import type { BusinessSetting, SettingValue } from '../types/businessSettings.ts';

type Base = Pick<BusinessSetting, 'group' | 'label' | 'unit' | 'type' | 'initial' | 'min' | 'max'>;

const integer = (group: string, label: string, unit: string, initial: number, [min, max]: [number, number]): Base => ({
  group, label, unit, type: 'integer', initial, min, max,
});

const CATALOG: Record<string, Base> = {
  'delivery.baseFare': integer('domicilio', 'Tarifa base', 'pesos', 1500, [0, 50000]),
  'delivery.pricePerKm': integer('domicilio', 'Precio por kilómetro', 'pesos', 1250, [0, 20000]),
  'delivery.minPrice': integer('domicilio', 'Precio mínimo', 'pesos', 4000, [0, 50000]),
  'delivery.surcharge': integer('domicilio', 'Recargo por día especial (se suma a todo domicilio que se cobre)', 'pesos', 0, [0, 50000]),
  'delivery.roundingStep': integer('domicilio', 'El precio sube al siguiente múltiplo de', 'pesos', 500, [1, 10000]),
  'delivery.freeDistanceMeters': integer('domicilio', 'Gratis hasta esta distancia', 'metros', 102, [0, 10000]),
  'points.pesosPerPoint': integer('puntos', 'Pesos del pedido por cada punto (pedidos hechos por el cliente)', 'pesos', 10000, [1000, 1000000]),
  'points.perReferral': integer('puntos', 'Puntos por referir a un cliente nuevo', 'puntos', 65, [1, 1000]),
  'points.rewardProductIds': { group: 'puntos', label: 'Productos y adiciones que dan puntos', unit: 'productos', type: 'productIds', initial: ['44', '45', '38'] },
  'points.perRewardProduct': integer('puntos', 'Puntos por cada uno de esos productos', 'puntos', 1, [1, 1000]),
  'points.receptionDailyLimit': integer('puntos', 'Puntos que recepción puede dar a mano a un cliente por día', 'puntos', 20, [1, 1000]),
  'prizes.pointsRequired': integer('premios', 'Puntos para reclamar el combo gratis', 'puntos', 199, [1, 100000]),
  'prizes.validDays': integer('premios', 'Vigencia del código de un premio', 'días', 30, [1, 365]),
  'couriers.dailyGoal': integer('domiciliarios', 'Meta del día de un domiciliario', 'pesos', 80000, [1000, 1000000]),
  'orders.warnMinutes': integer('pedidos', 'El tiempo del pedido se pone amarillo a los', 'minutos', 20, [1, 240]),
  'orders.lateMinutes': integer('pedidos', 'El tiempo del pedido se pone rojo a los', 'minutos', 35, [1, 240]),
  'contact.whatsapp': { ...integer('contacto', 'WhatsApp de atención', '', 573506186772, [573000000000, 573999999999]), type: 'phone' },
};

/** La lista completa con los valores iniciales: lo que muestra el panel si nunca se ha conectado con la API */
export const INITIAL_SETTINGS: BusinessSetting[] = Object.entries(CATALOG).map(([id, base]) => ({
  id, ...base, value: base.initial, isInitial: true, updatedBy: null, updatedAt: null,
}));

// ---- Los que lee cualquier pantalla (`GET /api/v2/settings/public`) ----

export const PUBLIC_IDS = [
  'points.perReferral', 'points.receptionDailyLimit', 'prizes.pointsRequired',
  'couriers.dailyGoal', 'orders.warnMinutes', 'orders.lateMinutes', 'contact.whatsapp',
] as const;
export type PublicSettingId = (typeof PUBLIC_IDS)[number];
export type PublicSettings = Record<PublicSettingId, number>;

const inRange = (value: unknown, { min, max }: Pick<Base, 'min' | 'max'>): value is number =>
  Number.isInteger(value) && (value as number) >= (min ?? 0) && (value as number) <= (max ?? Infinity);

/** Completa con los iniciales lo que falte o no sirva: una respuesta rara nunca deja un texto con «undefined puntos» */
export const withFallback = (values: unknown): PublicSettings => {
  const given = (values && typeof values === 'object' ? values : {}) as Record<string, unknown>;
  return Object.fromEntries(PUBLIC_IDS.map((id) => {
    const value = given[id];
    return [id, inRange(value, CATALOG[id]) ? value : CATALOG[id].initial];
  })) as PublicSettings;
};

export const whatsappUrl = (phone: number, text: string) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;

// ---- Panel de administración ----

export type SettingValues = Record<string, SettingValue | null>;

export const sameValue = (a: SettingValue | null, b: SettingValue | null) => {
  if (!Array.isArray(a) || !Array.isArray(b)) return a === b;
  return a.length === b.length && a.every((id) => b.includes(id));
};

/** Los valores vigentes con los cambios sin guardar encima */
export const mergeDraft = (settings: BusinessSetting[], draft: SettingValues): SettingValues =>
  Object.fromEntries(settings.map(({ id, value }) => [id, id in draft ? draft[id] : value]));

export const formatSetting = ({ type, unit }: Pick<BusinessSetting, 'type' | 'unit'>, value: number): string => {
  if (type === 'phone') return String(value).replace(/^57(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3');
  const number = value.toLocaleString('es-CO');
  if (unit === 'pesos') return `$${number}`;
  return unit ? `${number} ${value === 1 ? unit.slice(0, -1) : unit}` : number;
};

/** Por qué no se puede guardar este valor, o null si sirve. La API lo vuelve a revisar */
export const problemWith = (setting: BusinessSetting, value: SettingValue | null, values: SettingValues = {}): string | null => {
  if (Array.isArray(value)) return null;
  if (value === null) return 'Escribe un valor';
  if (setting.type === 'phone') return inRange(value, setting) ? null : 'Escribe un celular de 10 dígitos que empiece por 3';
  const { min, max } = setting;
  if (!inRange(value, setting)) {
    return `Tiene que estar entre ${formatSetting({ ...setting, unit: setting.unit === 'pesos' ? 'pesos' : '' }, min ?? 0)} y ${formatSetting(setting, max ?? 0)}`;
  }
  const warn = values['orders.warnMinutes'];
  if (setting.id === 'orders.lateMinutes' && typeof warn === 'number' && value <= warn) return 'Tiene que ser más que los minutos del amarillo';
  return null;
};

/** El doble o más, o la mitad o menos: casi siempre es un cero de más o de menos */
export const isBigChange = (before: SettingValue, after: SettingValue | null): boolean =>
  typeof before === 'number' && typeof after === 'number' && before > 0 && before !== after
  && (after >= before * 2 || after <= before / 2);

/** Lo que se manda a la API. Volver al valor inicial va como null: así deja de estar fijado a mano */
export const toPayload = (settings: BusinessSetting[], draft: SettingValues): SettingValues =>
  Object.fromEntries(Object.entries(draft).map(([id, value]) => {
    const initial = settings.find((s) => s.id === id)?.initial ?? null;
    return [id, sameValue(value, initial) ? null : value];
  }));

/**
 * Precio del domicilio con unos valores, igual que lo calcula la API (CalculateDeliveryByLocationAndKitchen).
 * Solo sirve para mostrar ejemplos en el panel: el precio que se cobra siempre lo da la API.
 */
export const exampleDeliveryPrice = (values: SettingValues, meters: number): number | null => {
  const [base, perKm, minPrice, surcharge, step, free] = ['baseFare', 'pricePerKm', 'minPrice', 'surcharge', 'roundingStep', 'freeDistanceMeters']
    .map((key) => values[`delivery.${key}`]);
  if (![base, perKm, minPrice, surcharge, step, free].every((v) => typeof v === 'number') || (step as number) < 1) return null;
  if (meters <= (free as number)) return 0;
  const price = (meters / 1000) * (perKm as number) + (base as number);
  if (price <= (minPrice as number)) return (minPrice as number) + (surcharge as number);
  return Math.ceil(price / (step as number)) * (step as number) + (surcharge as number);
};
