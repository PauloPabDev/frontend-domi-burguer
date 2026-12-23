"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { getLiveStatus, LIVE_STEPS, progressPercent } from "@/lib/liveOrderStatus";
import { LiveStatusIcon, TONE_CLASSES } from "./LiveStatusIcon";

interface LiveOrderHeroProps {
    status: string;
    /** Texto de arriba a la izquierda, p. ej. "PEDIDO DE HOY · #27" */
    heading: string;
    /** Algo a la derecha del encabezado (hora del pedido o la señal de conexión) */
    aside?: React.ReactNode;
    /** Hay conexión y el pedido sigue en curso: se anima para que se note que está vivo */
    animated: boolean;
}

/**
 * La parte grande y de color de la tarjeta: estado, qué significa y en qué paso va.
 * Al cambiar de estado el ícono y el texto entran con movimiento y la barra avanza.
 */
export function LiveOrderHero({ status, heading, aside, animated }: LiveOrderHeroProps) {
    const reduce = useReducedMotion();
    const info = getLiveStatus(status);
    const tone = TONE_CLASSES[info.tone];
    const moving = animated && !info.finished && !reduce;

    return (
        <div className={cn("flex flex-col gap-3 px-4 pb-4 pt-3.5 transition-colors duration-500", tone.solid, tone.text)}>
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span>{heading}</span>
                {aside}
            </div>

            <div className="flex items-center gap-3.5" aria-live="polite">
                <div className="relative h-16 w-16 shrink-0">
                    {moving && (
                        <span className="absolute inset-0 rounded-full bg-white/40 animate-ping [animation-duration:2s]" aria-hidden="true" />
                    )}
                    <AnimatePresence mode="popLayout" initial={false}>
                        <motion.div
                            key={info.icon}
                            initial={reduce ? false : { scale: 0.6, opacity: 0 }}
                            animate={moving ? { scale: 1, opacity: 1, y: [0, -4, 0] } : { scale: 1, opacity: 1, y: 0 }}
                            exit={reduce ? undefined : { scale: 0.6, opacity: 0 }}
                            transition={moving ? { y: { duration: 1.8, repeat: Infinity, ease: "easeInOut" }, default: { duration: 0.35 } } : { duration: 0.35 }}
                            className={cn("absolute inset-0 flex items-center justify-center rounded-full bg-white", tone.soft)}
                        >
                            <LiveStatusIcon icon={info.icon} className="h-8 w-8" strokeWidth={2.2} />
                        </motion.div>
                    </AnimatePresence>
                </div>
                <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                        key={info.title}
                        initial={reduce ? false : { y: 8, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={reduce ? undefined : { y: -8, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="flex min-w-0 flex-col gap-1"
                    >
                        <span className="text-[24px] font-extrabold leading-[26px]">{info.title}</span>
                        <span className="text-[13px] font-semibold leading-[17px]">{info.message}</span>
                    </motion.div>
                </AnimatePresence>
            </div>

            {info.step >= 0 && (
                <>
                    <div
                        className="relative h-1.5 overflow-hidden rounded-full bg-white/30"
                        role="progressbar"
                        aria-label="Avance del pedido"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={progressPercent(info.step)}
                    >
                        <div
                            className="relative h-full overflow-hidden rounded-full bg-accent-yellow-100 transition-[width] duration-700 ease-out motion-reduce:transition-none"
                            style={{ width: `${progressPercent(info.step)}%` }}
                        >
                            {moving && (
                                <motion.span
                                    aria-hidden="true"
                                    className="absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                                    initial={{ x: "-4rem" }}
                                    animate={{ x: "24rem" }}
                                    transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }}
                                />
                            )}
                        </div>
                    </div>
                    <ol className="grid grid-cols-5 gap-0.5">
                        {LIVE_STEPS.map((label, n) => {
                            const done = n <= info.step;
                            return (
                                <li key={label} className="flex flex-col items-center gap-1.5" aria-current={n === info.step ? "step" : undefined}>
                                    <span className={cn("h-3 w-3 rounded-full border-2", done ? "border-white bg-accent-yellow-100" : "border-white/60 bg-white/25")} />
                                    <span className={cn("text-center text-[10px] leading-3", n === info.step ? "font-extrabold" : "font-semibold", done ? "opacity-100" : "opacity-80")}>
                                        {label}
                                    </span>
                                </li>
                            );
                        })}
                    </ol>
                </>
            )}
        </div>
    );
}
