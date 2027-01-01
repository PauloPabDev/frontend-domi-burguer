export type SettingValue = number | string[];

export type SettingType = 'integer' | 'phone' | 'productIds';

/** Un valor del negocio, como lo entrega `GET /api/v2/settings` */
export interface BusinessSetting {
  id: string;
  group: string;
  label: string;
  unit: string;
  type: SettingType;
  initial: SettingValue;
  min?: number;
  max?: number;
  value: SettingValue;
  isInitial: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
}
