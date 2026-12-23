"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { LiveNotice } from "@/lib/liveOrderStatus";
import { LiveStatusIcon, TONE_CLASSES } from "./LiveStatusIcon";

export interface LiveToast extends LiveNotice {
    id: number;
    orderId: string;
}

/**
 * Aviso de arriba en pantalla cuando cambia un pedido y el cliente está en otra página.
 * Mismo título, frase, ícono y color que la tarjeta de Mis pedidos.
 */
export function LiveOrderToasts({ toasts, onDismiss }: { toasts: LiveToast[]; onDismiss: (id: number) => void }) {
    const reduce = useReducedMotion();

    return (
        <div
            aria-live="polite"
            className="pointer-events-none fixed inset-x-3 top-3 z-[70] flex flex-col gap-2 md:left-auto md:right-4 md:w-[380px]"
        >
            <AnimatePresence initial={false}>
                {toasts.map((toast) => {
                    const tone = TONE_CLASSES[toast.tone];
                    return (
                        <motion.div
                            key={toast.id}
                            layout={!reduce}
                            initial={reduce ? { opacity: 0 } : { y: -40, opacity: 0, scale: 0.97 }}
                            animate={{ y: 0, opacity: 1, scale: 1 }}
                            exit={reduce ? { opacity: 0 } : { y: -24, opacity: 0 }}
                            transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            role="status"
                            className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-white py-3 pl-3.5 pr-2 shadow-[0_10px_30px_rgba(0,0,0,0.18)]"
                        >
                            <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", tone.solid, tone.text)}>
                                <LiveStatusIcon icon={toast.icon} className="h-[22px] w-[22px]" strokeWidth={2.2} />
                            </span>
                            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                <span className="text-[13px] font-extrabold leading-4 text-neutral-black-90">{toast.title}</span>
                                <span className="text-xs leading-4 text-[#5E5E5E]">{toast.body}</span>
                            </div>
                            <Link
                                href="/orders"
                                onClick={() => onDismiss(toast.id)}
                                className="flex min-h-11 items-center px-2 text-xs font-extrabold text-primary-red-100"
                            >
                                Ver
                            </Link>
                            <button
                                type="button"
                                aria-label="Cerrar aviso"
                                onClick={() => onDismiss(toast.id)}
                                className="flex h-11 w-8 items-center justify-center text-neutral-black-50 hover:text-neutral-black-90"
                            >
                                <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                        </motion.div>
                    );
                })}
            </AnimatePresence>
        </div>
    );
}
