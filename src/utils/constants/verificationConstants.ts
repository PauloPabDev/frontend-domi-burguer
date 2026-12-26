export const PHONE_VERIFICATION = {
  /** Cuánto se recuerda un código ya enviado si la persona cierra la ventana o la página se recarga */
  CODE_VALIDITY_SECONDS: 15 * 60,
  /** Espera antes de poder pedir otro SMS (Firebase limita los envíos seguidos al mismo número) */
  RESEND_COOLDOWN_SECONDS: 30,
  /** Si el envío no responde en este tiempo, se ofrece intentarlo otra vez */
  SEND_STUCK_SECONDS: 15,
  MIN_PHONE_LENGTH: 8,
  CODE_LENGTH: 6,
  /** Lo que se ve la celebración antes de cerrarse sola */
  SUCCESS_VISIBLE_MS: 1400,
} as const;
