import type { Attribution } from '@/utils/measurement';

interface OrderPayload {
  name?: string;
  phone?: string;
  comment: string;
  locationId: string;
  userId?: string | null;
  delivery: {
    price: number;
    distance: number;
  };
  orderItems: {
    id: string;
    quantity: number;
    codes?: string[];
    complements: {
      id: string;
      quantity: number;
      codes?: [string | undefined] | undefined;
    }[];
  }[];
  paymentMethod: string;
  origin?: string;
  attribution?: Attribution;
}

export type { OrderPayload };