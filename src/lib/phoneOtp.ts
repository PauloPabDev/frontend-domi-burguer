/** Lógica sin interfaz de la verificación del teléfono por SMS (PhoneVerificationModal). */

const CODE_LENGTH = 6;

/**
 * Saca el código de lo que llegue al campo: tecleado, pegado, puesto por el celular
 * ("123 456") o el SMS entero ("123456 es tu código…").
 */
export function extractOtpCode(raw: string | null | undefined): string {
  if (!raw) return "";
  // Sin lookbehind: Safari anterior a 16.4 no lo entiende y tumbaría toda la página.
  const whole = raw.match(/(?:^|\D)(\d{3}[\s-]?\d{3})(?!\d)/);
  return (whole ? whole[1] : raw).replace(/\D/g, "").slice(0, CODE_LENGTH);
}

export function secondsLeft(since: number, durationSeconds: number, now = Date.now()): number {
  if (!Number.isFinite(since)) return 0;
  return Math.max(0, Math.ceil(durationSeconds - (now - since) / 1000));
}

/**
 * Qué puede hacer la persona después de que falla la verificación:
 * - retype: el código está mal, se escribe de nuevo.
 * - resend: ese código ya no sirve, hay que pedir otro.
 * - change-number: el código estaba bien pero el número no se puede usar.
 * - retry: falló otra cosa (red, límite); el mismo código puede servir.
 */
export type OtpFailure = "retype" | "resend" | "change-number" | "retry";

export function classifyOtpError(code: string): OtpFailure {
  switch (code) {
    case "auth/invalid-verification-code":
    case "auth/missing-verification-code":
      return "retype";
    case "auth/code-expired":
    case "auth/invalid-verification-id":
    case "auth/missing-verification-id":
      return "resend";
    case "auth/credential-already-in-use":
    case "auth/account-exists-with-different-credential":
    case "auth/phone-number-already-exists":
      return "change-number";
    default:
      return "retry";
  }
}
