"use client";

import { PhoneNumberInput } from "@/components/ui/inputPhone";
import { useAuth } from "@/contexts/AuthContext";
import useFormCart from "@/hooks/cart/useFormcart";
import { useCheckoutFormStore } from "@/store/checkoutFormStore";
import { Phone } from "lucide-react";

const InputPhone = () => {
    const { user } = useAuth();
    const { setPhoneModalOpen } = useCheckoutFormStore();

    const {
        formData,
        handlePhoneChange,
    } = useFormCart();

    // Usuario autenticado: solo el aviso. La verificación la monta la página del carrito
    if (user) {
        if (user.phoneNumber) return null;
        return (
            <button
                type="button"
                onClick={() => setPhoneModalOpen(true)}
                className="w-full flex items-center gap-3 p-3 bg-amber-50 rounded-lg border border-amber-200 hover:bg-amber-100 transition-colors"
            >
                <Phone className="w-5 h-5 text-amber-600" />
                <div className="flex-1 text-left">
                    <p className="text-sm text-amber-700 font-medium">Verifica tu número de teléfono</p>
                    <p className="text-xs text-amber-600">Requerido para completar tu pedido</p>
                </div>
            </button>
        );
    }

    // Usuario no autenticado - mostrar input manual
    return (
        <div className="flex flex-col lg:flex-row w-full gap-2">
            <PhoneNumberInput
                className="pl-2 w-full"
                id="phone"
                name="phone"
                maxLength={20}
                placeholder="Escribe tu número de teléfono"
                onChange={handlePhoneChange}
                value={formData.phone}
            />
        </div>
    );
};

export default InputPhone;