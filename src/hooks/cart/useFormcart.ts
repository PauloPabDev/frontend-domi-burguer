import { useEffect } from "react";
import { BancolombiaIcon, MoneyIcon, NequiIcon } from "@/components/ui/icons";
import bancolombiaLogo from "@/media/img/bancolombia.png";
import nequiLogo from "@/media/img/nequi.png";
import efectivoLogo from "@/media/img/efectivo.jpeg";
import { useCartStore } from "@/store/cartStore";
import { useCheckoutFormStore } from "@/store/checkoutFormStore";
import { useAppliedCodeStore } from "@/store/appliedCodeStore";
import { useOrderSubmit } from "@/hooks/cart/useOrderSubmit";
import { useAuth } from "@/contexts/AuthContext";
import { PaymentMethod } from "@/types/paymentMethod";
import { OrderPayload } from "@/types/OrderPayload";
import { Address } from "@/types/address";
import { useRouter } from "next/navigation";
import { track } from "@/utils/analytics";
import { fetchLivePrices } from "@/lib/livePrices";
import { useReorderStore } from "@/store/reorderStore";


function useFormCart() {
  const { items, address, getSubtotal, getTotal } = useCartStore();
  const { formData, setFormData, setFormField, error, setError, isSubmitting, setIsSubmitting, setPhoneModalOpen } = useCheckoutFormStore();
  const { resetForm } = useCheckoutFormStore();
  const { clearCart } = useCartStore();
  const { clearAll: clearAppliedCode } = useAppliedCodeStore();
  const router = useRouter();
  const { user } = useAuth();
  const { submitOrder } = useOrderSubmit(
    (result) => {
      // Guardar última orden en localStorage ANTES de limpiar
      const lastOrder = {
        name: formData.name,
        phone: formData.phone,
        comment: formData.comment,
        address: address,
        orderItems: items,
        paymentMethod: formData.paymentMethod,
        prices: {
          subtotal: getSubtotal(),
          total: getTotal(),
        },
      };
      localStorage.setItem("lastOrder", JSON.stringify(lastOrder));

      // Limpiar carrito, formulario y código aplicado
      clearCart();
      resetForm();
      clearAppliedCode();
      useReorderStore.getState().clear();

      // Redirigir a la página de confirmación
      track('order_success', {
        order_id: result.body.id,
        total: getTotal(),
        subtotal: getSubtotal(),
        payment_method: formData.paymentMethod,
        item_count: items.length,
      });
      // Solo enlazamos al pedido real (/orders/[id]) cuando quedó asociado a
      // un usuario autenticado, que es lo único que esa página puede mostrar.
      router.push(user ? `/thankyou?orderId=${result.body.id}` : "/thankyou");
    },
    (apiError) => {
      console.error("Error submitting order:", apiError);
      track('order_failed', {
        error: apiError.message || 'unknown',
        item_count: items.length,
        payment_method: formData.paymentMethod,
      });
      setError(apiError.message || "Error al procesar la orden");
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  );

  const paymentMethods: PaymentMethod[] = [
    {
      id: "cash",
      label: "Efectivo",
      iconClass: "w-[38px] h-[32px]",
      icon: MoneyIcon,
      selected: true,
      logo: efectivoLogo,
    },
    {
      id: "bancolombia",
      label: "Bancolombia",
      iconClass: "w-[28px] h-[28px]",
      icon: BancolombiaIcon,
      selected: false,
      logo: bancolombiaLogo,
    },
    {
      id: "nequi",
      label: "Nequi",
      iconClass: "w-[36px] h-[25px]",
      icon: NequiIcon,
      selected: false,
      logo: nequiLogo,
    },
  ];

  // Actualizar el formulario con los datos del usuario cuando se autentica
  useEffect(() => {
    if (user) {
      setFormData({
        name: user.displayName || "",
        phone: user.phoneNumber || ""
      });
    }
  }, [user, setFormData]);

  useEffect(() => {
    if (address && error === "Debes agregar una dirección de entrega") {
      setError(null);
    }
  }, [address, error, setError]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormField(name as keyof typeof formData, value);
  };

  const handlePhoneChange = (value: string | undefined) => {
    setFormField("phone", value || "");
  };

  // Validación de campos
  const validateForm = (): boolean => {
    if (!formData.name.trim()) {
      setError("El nombre es requerido");
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return false;
    }

    if (!formData.phone.trim()) {
      // Con cuenta no hay dónde escribirlo: se verifica ahí mismo
      if (user) {
        setError(null);
        setPhoneModalOpen(true);
        return false;
      }
      setError("El teléfono es requerido");
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return false;
    }

    if (items.length === 0) {
      setError("El carrito está vacío");
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return false;
    }

    if (!address || !address.coordinates) {
      setError("Debes agregar una dirección de entrega");
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return false;
    }

    setError(null);
    return true;
  };


  interface BuildOrderPayloadParams {
    formData: typeof formData;
    address: Address;
    items: typeof items;
  }
  const buildOrderPayload = ({ formData, address, items }: BuildOrderPayloadParams): OrderPayload => {
    const orderPayload: OrderPayload = {
      name: formData.name,
      phone: formData.phone,
      comment: formData.comment,
      locationId: address?.id,
      delivery: {
        price: address?.deliveryPrice || 0,
        distance: address?.distance || 0,
      },
      orderItems: items.map((item) => ({
        id: item.productId.toString(),
        quantity: item.quantity,
        // Si el item es un premio gratis, incluir el código a nivel de item
        ...(item.rewardCode ? { codes: [item.rewardCode] } : {}),
        complements: item.complements.map((comp) => ({
          id: comp.id.toString(),
          quantity: comp.quantity,
          ...(comp?.rewardCode ? { codes: [comp.rewardCode] as [string] } : {}),
        })),
      })),
      paymentMethod: formData.paymentMethod,
    };
    if (user) {
      orderPayload.userId = user.uid;
    }
    return orderPayload;
  };

  // Maneja el envío de la orden
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }
    if (!address) {
      setError("Debes agregar una dirección de entrega");
      return;
    }

    track('checkout_submitted', {
      item_count: items.length,
      payment_method: formData.paymentMethod,
      has_address: true,
      is_authenticated: !!user,
    });

    setIsSubmitting(true);
    try {
      // La API cobra el precio vigente: si cambió desde que se armó el carrito, se actualiza el total
      // y se pide confirmar de nuevo, para que nunca se cobre distinto de lo que el cliente vio
      const livePrices = await fetchLivePrices();
      if (livePrices) {
        const changes = useCartStore.getState().syncPrices(livePrices);
        if (changes.length > 0) {
          const names = [...new Set(changes.map((change) => change.name))].join(", ");
          setError(`Actualizamos el precio de ${names}. Revisa el nuevo total y vuelve a confirmar tu pedido.`);
          track("cart_prices_updated", { lines: changes.length });
          return;
        }
      }

      const orderPayload = buildOrderPayload({ formData, address, items: useCartStore.getState().items });
      const token = await user?.getIdToken();
      await submitOrder({ orderPayload, token });
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    formData,
    handleChange,
    handleSubmit,
    handlePhoneChange,
    paymentMethods,
    isSubmitting,
    error,
    validateForm,
  };
}

export default useFormCart;
