"use client";

import { Cookie, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { Switch } from "@/components/ui/switch";
import { useConsentStore } from "@/store/consentStore";

const STATUS = { true: "Aceptadas", false: "Rechazadas", null: "Sin decidir" } as const;

export function CookiesSection() {
    const analytics = useConsentStore((s) => s.analytics);
    const setAnalytics = useConsentStore((s) => s.setAnalytics);

    return (
        <div id="cookies" className="mb-8 scroll-mt-24">
            <h2 className="text-sm font-bold text-neutral-400 uppercase tracking-wide mb-4">COOKIES</h2>

            <div className="border border-gray-200 rounded-xl divide-y divide-gray-100">
                <div className="flex items-center justify-between gap-4 p-4">
                    <div className="flex items-center gap-4">
                        <ShieldCheck className="w-5 h-5 text-neutral-500 shrink-0" />
                        <div>
                            <p className="font-medium text-neutral-800">Necesarias</p>
                            <p className="text-xs text-neutral-500">Mantienen tu sesión, el carrito y tus preferencias. Siempre activas.</p>
                        </div>
                    </div>
                    <Switch checked disabled aria-label="Cookies necesarias" />
                </div>

                <div className="flex items-center justify-between gap-4 p-4">
                    <div className="flex items-center gap-4">
                        <Cookie className="w-5 h-5 text-neutral-500 shrink-0" />
                        <div>
                            <p className="font-medium text-neutral-800">Analíticas (Microsoft Clarity)</p>
                            <p className="text-xs text-neutral-500">
                                {STATUS[String(analytics) as keyof typeof STATUS]} · Mapas de calor y grabaciones anónimas para mejorar la web
                            </p>
                        </div>
                    </div>
                    <Switch checked={analytics === true} onCheckedChange={setAnalytics} aria-label="Cookies analíticas" />
                </div>
            </div>

            <p className="text-xs text-neutral-500 mt-3">
                Se guarda solo en este navegador.{" "}
                <Link href="/legal#politicas" className="underline font-semibold">
                    Más info
                </Link>
            </p>
        </div>
    );
}
