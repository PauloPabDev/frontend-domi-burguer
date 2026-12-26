"use client";

import { motion, useReducedMotion } from "framer-motion";

const COLORS = ["#FFC205", "#E73533", "#2ED573", "#FFCE37", "#ED6866"];

/** Papelitos repartidos en círculo: posiciones fijas para que siempre se vea igual */
const PIECES = Array.from({ length: 22 }, (_, i) => {
  const angle = (i / 22) * Math.PI * 2;
  const reach = 84 + (i % 4) * 22;
  return {
    x: Math.cos(angle) * reach,
    y: Math.sin(angle) * reach * 0.8,
    rotate: (i % 2 ? 1 : -1) * (120 + i * 14),
    color: COLORS[i % COLORS.length],
    round: i % 3 === 0,
  };
});

/** Felicitación de teléfono verificado: el círculo salta, el chulo se dibuja y salen papelitos. */
export function PhoneVerifiedCelebration({ phone }: { phone: string }) {
  const reduce = useReducedMotion();

  return (
    <div className="flex flex-col items-center gap-5 pb-10 pt-8 text-center">
      <div className="relative h-24 w-24" aria-hidden="true">
        {!reduce &&
          PIECES.map((piece, i) => (
            <motion.span
              key={i}
              className={`absolute left-1/2 top-1/2 -ml-1 -mt-1 ${piece.round ? "h-2 w-2 rounded-full" : "h-3 w-1.5 rounded-[1px]"}`}
              style={{ backgroundColor: piece.color }}
              initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
              animate={{ x: piece.x, y: piece.y + 26, scale: 1, opacity: 0, rotate: piece.rotate }}
              transition={{
                duration: 1.1,
                delay: 0.18,
                ease: [0.16, 1, 0.3, 1],
                scale: { duration: 0.2, delay: 0.18 },
                opacity: { duration: 0.4, delay: 0.85 },
              }}
            />
          ))}
        <motion.div
          className="absolute inset-0 flex items-center justify-center rounded-full bg-green-600 text-white"
          initial={reduce ? false : { scale: 0.3, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 17 }}
        >
          <svg viewBox="0 0 48 48" className="h-14 w-14" fill="none">
            <motion.path
              d="M13 25.5 21 33l15-17"
              stroke="currentColor"
              strokeWidth={5}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={reduce ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.32, delay: 0.14, ease: "easeOut" }}
            />
          </svg>
        </motion.div>
      </div>

      <motion.div
        role="status"
        initial={reduce ? false : { y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.28, delay: 0.1 }}
        className="flex flex-col gap-1.5"
      >
        <p className="text-2xl font-extrabold leading-tight text-neutral-black-80">¡Felicitaciones!</p>
        <p className="text-base text-neutral-600">
          Tu teléfono <span className="font-bold text-neutral-black-80">{phone}</span> quedó verificado.
        </p>
      </motion.div>
    </div>
  );
}
