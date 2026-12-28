"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { CheckoutFormProvider } from "@/contexts/CheckoutFormContext";

import { useCartSubmit } from "@/hooks/cart/useCartSubmit";

// Components
import { LoadingOverlay } from "@/components/cart/loadingOverlay";
import { CheckoutForm } from "@/components/cart/CheckoutForm";
import { CartSummary } from "@/components/cart/CartSummary";
import { CartModals } from "@/components/cart/CartModals";
import { ReorderBanner, useReorderBannerVisible } from "@/components/cart/ReorderBanner";
import { useCheckoutFormStore } from "@/store/checkoutFormStore";

// Lazy load modal pesado
const PhoneVerificationModal = dynamic(
  () => import("@/components/phone/PhoneVerificationModal").then(mod => mod.PhoneVerificationModal),
  { ssr: false }
);

export default function Cart() {
  const { handleSubmitWithValidation, isSubmitting } = useCartSubmit();

  const { setFormData, isPhoneModalOpen, setPhoneModalOpen } = useCheckoutFormStore();
  const showReorderBanner = useReorderBannerVisible();

  // Callback cuando el teléfono se verifica exitosamente
  const handlePhoneVerified = (phoneNumber: string) => {
    // Actualizar el formData con el número verificado (el modal se cierra solo)
    setFormData({ phone: phoneNumber });
  };

  // El estado vive en el store, que sigue vivo al salir del carrito: que no reaparezca abierta al volver
  useEffect(() => () => setPhoneModalOpen(false), [setPhoneModalOpen]);

  return (
    <CheckoutFormProvider>
      <form onSubmit={handleSubmitWithValidation}>
        <LoadingOverlay isLoading={isSubmitting} />

        {/* Aviso de "Volver a pedir" */}
        <ReorderBanner />

        <div className={`flex flex-col xl:flex-row w-full xl:justify-around items-center xl:items-start gap-5 ${showReorderBanner ? "mt-5" : "mt-8 lg:mt-[130px]"} mb-[100px]`}>
          {/* Formulario de checkout */}
          <CheckoutForm />

          {/* Resumen del pedido */}
          <CartSummary />

          {/* Todos los modales */}
          <CartModals />

          {/* Se abre desde el aviso del formulario o al tocar COMPRAR, nunca sola al entrar */}
          <PhoneVerificationModal
            open={isPhoneModalOpen}
            onOpenChange={setPhoneModalOpen}
            mode="link"
            onSuccess={handlePhoneVerified}
          />
        </div>
      </form>
    </CheckoutFormProvider>
  );
}