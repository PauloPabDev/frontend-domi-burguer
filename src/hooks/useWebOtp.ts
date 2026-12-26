import { useCallback, useEffect, useRef } from "react";
import { extractOtpCode } from "@/lib/phoneOtp";

/**
 * Lee el código del SMS en Chrome para Android (WebOTP). El navegador siempre pide
 * permiso y solo ofrece mensajes que lleguen DESPUÉS de llamar a `listen` y cuya última
 * línea sea "@dominio-del-sitio #código". Por eso se escucha antes de pedir el SMS.
 * En iPhone no existe: allá lo sugiere el teclado por autocomplete="one-time-code".
 */
export function useWebOtp() {
  const controller = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
  }, []);

  const listen = useCallback((onCode: (code: string) => void) => {
    stop();
    if (!("OTPCredential" in window)) return;
    const current = new AbortController();
    controller.current = current;
    navigator.credentials
      .get({ otp: { transport: ["sms"] }, signal: current.signal })
      .then((credential) => {
        const code = extractOtpCode((credential as OTPCredential | null)?.code);
        if (!current.signal.aborted && code) onCode(code);
      })
      .catch(() => {
        // No dio permiso, se canceló o el SMS no trae el formato: se escribe a mano.
      });
  }, [stop]);

  useEffect(() => stop, [stop]);

  return { listen, stop };
}
