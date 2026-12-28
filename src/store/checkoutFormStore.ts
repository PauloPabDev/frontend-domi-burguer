import { create } from "zustand";

interface CheckoutFormData {
  name: string;
  phone: string;
  comment: string;
  paymentMethod: string;
}

interface CheckoutFormStore {
  formData: CheckoutFormData;
  error: string | null;
  isSubmitting: boolean;
  /** Verificación del teléfono: la abren el aviso del formulario y el botón COMPRAR */
  isPhoneModalOpen: boolean;
  setFormField: <K extends keyof CheckoutFormData>(field: K, value: CheckoutFormData[K]) => void;
  setFormData: (data: Partial<CheckoutFormData>) => void;
  setError: (error: string | null) => void;
  setIsSubmitting: (isSubmitting: boolean) => void;
  setPhoneModalOpen: (isPhoneModalOpen: boolean) => void;
  resetForm: () => void;
}

const initialFormData: CheckoutFormData = {
  name: "",
  phone: "",
  comment: "",
  paymentMethod: "cash",
};

export const useCheckoutFormStore = create<CheckoutFormStore>()((set) => ({
  formData: initialFormData,
  error: null,
  isSubmitting: false,
  isPhoneModalOpen: false,

  setFormField: (field, value) =>
    set((state) => ({
      formData: { ...state.formData, [field]: value },
      error: null,
    })),

  setFormData: (data) =>
    set((state) => ({
      formData: { ...state.formData, ...data },
    })),

  setError: (error) => set({ error }),

  setIsSubmitting: (isSubmitting) => set({ isSubmitting }),

  setPhoneModalOpen: (isPhoneModalOpen) => set({ isPhoneModalOpen }),

  resetForm: () => set({ formData: initialFormData, error: null, isSubmitting: false }),
}));
