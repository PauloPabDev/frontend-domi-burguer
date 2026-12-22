import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { Address } from "@/types/address";
import { Complement, CustomizationType } from "@/types/products";
import { calculateTotalPrice } from "@/lib/utils";
import { repriceCart, PriceChange, PriceList } from "@/lib/cartPrices";
import generated from "@/data/prices.generated.json";

export interface CartItem {
  id: string;
  productId: number;
  name: string;
  price: number;
  basePrice: number;
  quantity: number;
  image1: string;
  complements: Complement[];
  allowCustomization: boolean;
  customizationType: CustomizationType;
  rewardCode?: string; // Presente solo en items agregados como premio gratis
}

interface CartStore {
  items: CartItem[];
  address: Address | null;

  addItem: (item: CartItem) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  removeComplement: (itemId: string, complementId: number | string) => void;
  updateItemComplements: (itemId: string, newComplements: Complement[]) => void; // NUEVA
  setAddress: (address: Address) => void;
  removeAddress: () => void; // NUEVA
  clearCart: () => void;
  /** Recalcula el carrito con los precios vigentes y devuelve qué líneas cambiaron de precio */
  syncPrices: (prices: PriceList) => PriceChange[];

  getTotal: () => number;
  getSubtotal: () => number;
  getItemCount: () => number;
  getDeliveryFee: () => number;
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      address: null,

      addItem: (item) =>
        set((state) => {
          const existingItem = state.items.find((i) => i.id === item.id);

          if (existingItem) {
            return {
              items: state.items.map((i) =>
                i.id === item.id
                  ? { ...i, quantity: i.quantity + item.quantity }
                  : i
              ),
            };
          }

          return { items: [...state.items, item] };
        }),

      removeItem: (id) =>
        set((state) => ({
          items: state.items.filter((item) => item.id !== id),
        })),

      updateQuantity: (id, quantity) =>
        set((state) => {
          if (quantity <= 0) {
            return { items: state.items.filter((item) => item.id !== id) };
          }
          return {
            items: state.items.map((item) =>
              item.id === id ? { ...item, quantity } : item
            ),
          };
        }),

      removeComplement: (itemId, complementId) =>
        set((state) => {
          const itemIndex = state.items.findIndex((i) => i.id === itemId);
          if (itemIndex === -1) return state;

          const itemToRemoveFrom = state.items[itemIndex];

          const updatedComplements = itemToRemoveFrom.complements.filter(
            (c) => c.id !== complementId
          );
          const newPrice = calculateTotalPrice(
            itemToRemoveFrom.basePrice,
            updatedComplements
          );
          const newItems = [...state.items];
          newItems[itemIndex] = {
            ...itemToRemoveFrom,
            complements: updatedComplements,
            price: newPrice,
          };

          return { items: newItems };
        }),

      // NUEVA FUNCIÓN: Actualiza los complementos de un item del carrito
      updateItemComplements: (itemId, newComplements) =>
        set((state) => {
          const itemIndex = state.items.findIndex((i) => i.id === itemId);
          if (itemIndex === -1) return state;

          const item = state.items[itemIndex];
          const newPrice = calculateTotalPrice(item.basePrice, newComplements);
          const newItems = [...state.items];
          newItems[itemIndex] = {
            ...item,
            complements: newComplements,
            price: newPrice,
          };

          return { items: newItems };
        }),

      setAddress: (address) => set({ address }),
      removeAddress: () => set({ address: null }),
      clearCart: () => set({ items: [] }),

      syncPrices: (prices) => {
        const { items, changes } = repriceCart(get().items, prices);
        if (items.some((item, index) => item !== get().items[index])) set({ items });
        return changes;
      },

      getDeliveryFee: () => {
        const address = get().address;
        return address?.deliveryPrice || 0;
      },

      getSubtotal: () => {
        const subtotal = get().items.reduce((sum, item) => {
          return sum + (item.price || 0) * item.quantity;
        }, 0);

        return subtotal;
      },

      getTotal: () => {
        const subtotal = get().getSubtotal();
        const deliveryFee = get().getDeliveryFee();
        const total = subtotal + deliveryFee;

        return total;
      },

      getItemCount: () => {
        return get().items.reduce((sum, item) => sum + item.quantity, 0);
      },
    }),
    {
      name: "cart-storage-v1",
      storage: createJSONStorage(() => localStorage),
      // Un carrito guardado de otra visita se pone al día con los precios de esta versión del sitio;
      // antes de enviar se vuelve a revisar contra la API (useFormcart)
      onRehydrateStorage: () => (state) => {
        state?.syncPrices(generated.prices as PriceList);
      },
    }
  )
);
