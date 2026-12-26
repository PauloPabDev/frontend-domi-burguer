"use client";

import dynamic from "next/dynamic";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { Loader2 } from "lucide-react";

// Lazy load modal pesado
const PhoneVerificationModal = dynamic(
    () => import("@/components/phone/PhoneVerificationModal").then(mod => mod.PhoneVerificationModal),
    { ssr: false }
);

function VerifyPhoneContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const redirectTo = searchParams.get("redirect") || "/cart";

    const { user, loading } = useAuth();
    const [modalOpen, setModalOpen] = useState(true);

    // Redirigir si no está autenticado
    useEffect(() => {
        if (!loading && !user) {
            router.push(`/login?redirect=/verify-phone?redirect=${encodeURIComponent(redirectTo)}`);
        }
    }, [user, loading, router, redirectTo]);

    // Si ya tiene teléfono verificado, redirigir
    useEffect(() => {
        if (!loading && user?.phoneNumber) {
            router.push(redirectTo);
        }
    }, [user, loading, router, redirectTo]);

    const handleOpenChange = (open: boolean) => {
        setModalOpen(open);
        if (open) return;
        // Se cierra solo después de la felicitación; si la persona canceló, vuelve a donde estaba
        if (user?.phoneNumber) router.replace(redirectTo);
        else router.back();
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <Loader2 className="animate-spin text-primary-red" size={70} />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50">
            <PhoneVerificationModal
                open={modalOpen}
                onOpenChange={handleOpenChange}
                mode="link"
                handleBackButton={false}
            />
        </div>
    );
}

export default function VerifyPhonePage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen flex items-center justify-center bg-gray-50">
                    <Loader2 className="animate-spin text-primary-red" size={70} />
                </div>
            }
        >
            <VerifyPhoneContent />
        </Suspense>
    );
}
