"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { Input } from "@/components/ui/input";
import { PhoneNumberInput } from "@/components/ui/inputPhone";
import { useAuth } from "@/contexts/AuthContext";
import { PhoneAuthProvider, unlink, updatePhoneNumber, type User } from "firebase/auth";
import { getOrCreateRecaptchaVerifier, clearRecaptchaVerifier } from "@/lib/recaptcha";
import { auth } from "@/lib/firebase";
import { classifyOtpError, extractOtpCode, secondsLeft } from "@/lib/phoneOtp";
import { useWebOtp } from "@/hooks/useWebOtp";
import { FormField, FormScreen } from "@/components/ui/modal";
import { track } from "@/utils/analytics";
import { modalErrorVariants } from "@/components/ui/modal/variants";
import { cn } from "@/lib/utils";
import { getAuthErrorMessage } from "@/utils/authErrors";
import { PHONE_VERIFICATION } from "@/utils/constants/verificationConstants";
import { PhoneVerifiedCelebration } from "./PhoneVerifiedCelebration";

interface PhoneVerificationModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode?: "link" | "change";
  /**
   * Se llama apenas el teléfono queda verificado, mientras se ve la felicitación.
   * No hay que cerrar el modal aquí: se cierra solo con onOpenChange(false).
   */
  onSuccess?: (phoneNumber: string) => void;
  /** Ponerlo en false donde el modal ES la página (/verify-phone): ahí "atrás" ya sale de ella */
  handleBackButton?: boolean;
}

const { CODE_LENGTH, CODE_VALIDITY_SECONDS, MIN_PHONE_LENGTH, RESEND_COOLDOWN_SECONDS, SEND_STUCK_SECONDS, SUCCESS_VISIBLE_MS } =
  PHONE_VERIFICATION;

// El código pendiente se recuerda en sessionStorage: al ir a Mensajes a leer el SMS,
// el celular puede recargar la página y no se debe perder el paso.
const STORAGE_KEY_VERIFICATION_ID = "phone_verification_id";
const STORAGE_KEY_PHONE = "phone_verification_phone";
const STORAGE_KEY_TIMESTAMP = "phone_verification_timestamp";

const saveVerificationState = (verificationId: string, phone: string, sentAt: number) => {
  sessionStorage.setItem(STORAGE_KEY_VERIFICATION_ID, verificationId);
  sessionStorage.setItem(STORAGE_KEY_PHONE, phone);
  sessionStorage.setItem(STORAGE_KEY_TIMESTAMP, sentAt.toString());
};

const clearVerificationState = () => {
  sessionStorage.removeItem(STORAGE_KEY_VERIFICATION_ID);
  sessionStorage.removeItem(STORAGE_KEY_PHONE);
  sessionStorage.removeItem(STORAGE_KEY_TIMESTAMP);
};

const readVerificationState = () => {
  const verificationId = sessionStorage.getItem(STORAGE_KEY_VERIFICATION_ID);
  const phone = sessionStorage.getItem(STORAGE_KEY_PHONE);
  const sentAt = Number(sessionStorage.getItem(STORAGE_KEY_TIMESTAMP) ?? NaN);
  if (!verificationId || !phone || secondsLeft(sentAt, CODE_VALIDITY_SECONDS) === 0) return null;
  return { verificationId, phone, sentAt };
};

export const PhoneVerificationModal: React.FC<PhoneVerificationModalProps> = ({
  open,
  onOpenChange,
  mode = "link",
  onSuccess,
  handleBackButton = true,
}) => {
  const { user } = useAuth();
  const reduceMotion = useReducedMotion();
  const codeShake = useAnimationControls();

  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code" | "success">("phone");

  const [sending, setSending] = useState(false);
  const [sendStuck, setSendStuck] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [unlinking, setUnlinking] = useState(false);

  /** Falta un dato: se dice en el campo. errorMsg es para lo que responde Firebase */
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<{ message: string; hint?: string } | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmingUnlink, setConfirmingUnlink] = useState(false);

  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(0);
  const resendIn = secondsLeft(sentAt, RESEND_COOLDOWN_SECONDS, now);

  // En refs porque el SMS puede llegar solo entre un render y otro
  const pendingRef = useRef<{ verificationId: string; phone: string } | null>(null);
  const codeRef = useRef("");
  const verifyingRef = useRef(false);
  const sendAttemptRef = useRef(0);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const codeInputRef = useRef<HTMLInputElement>(null);
  const phoneFieldRef = useRef<HTMLDivElement>(null);

  // Uno por instancia: con el mismo id, dos modales montados se borraban el reCAPTCHA entre sí
  const recaptchaContainerId = `phone-recaptcha-${useId().replace(/\W/g, "")}`;
  const codeInputId = useId();
  const phoneInputId = useId();

  const updateCode = (value: string) => {
    codeRef.current = value;
    setCode(value);
  };

  const { listen, stop: stopListeningForSms } = useWebOtp();

  /** Vuelve a pedir el número y olvida el código enviado. El número escrito se queda. */
  const restartFromPhone = () => {
    stopListeningForSms();
    clearVerificationState();
    pendingRef.current = null;
    updateCode("");
    setSentAt(0);
    setFieldError(null);
    setStep("phone");
  };

  /** Flecha de volver: el código enviado sigue sirviendo si el número no cambia */
  const backToPhoneStep = () => {
    if (verifyingRef.current) return;
    stopListeningForSms();
    updateCode("");
    setFieldError(null);
    setErrorMsg(null);
    setSuccessMsg(null);
    setStep("phone");
  };

  const goToCodeStep = () => {
    setFieldError(null);
    setErrorMsg(null);
    setNow(Date.now());
    setStep("code");
  };

  const handlePhoneChange = (value: string | undefined) => {
    setPhone(value || "");
    setFieldError(null);
    if (pendingRef.current && pendingRef.current.phone !== value) {
      // Ese código era para el otro número
      clearVerificationState();
      pendingRef.current = null;
      setSentAt(0);
    }
  };

  const showError = (e: unknown, during: "send" | "verify") => {
    const error = getAuthErrorMessage(e);
    track("phone_verification_error", { code: error.code, during });
    setErrorMsg(
      classifyOtpError(error.code) === "change-number"
        ? {
            message: "Ese número ya está en otra cuenta de Domi Burguer.",
            hint: "Usa otro número, o entra con la cuenta en la que lo verificaste antes.",
          }
        : { message: error.message, hint: error.hint }
    );
  };

  /**
   * Firebase pudo guardar el teléfono aunque la respuesta no llegara (se cayó la red) o
   * aunque el código ya se hubiera usado. Antes eso mostraba un error con el teléfono verificado.
   */
  const wasSavedAnyway = async (currentUser: User, verifiedPhone: string, previousPhone: string | null) => {
    if (previousPhone === verifiedPhone) return false;
    try {
      await currentUser.reload();
      return currentUser.phoneNumber === verifiedPhone;
    } catch {
      return false;
    }
  };

  const celebrate = (via: string, verifiedPhone: string) => {
    track("phone_verified", { mode, via });
    stopListeningForSms();
    clearVerificationState();
    setErrorMsg(null);
    setSuccessMsg(null);
    setStep("success");
    // La página se actualiza detrás mientras se ve la felicitación: al cerrarse no hay que esperar nada
    onSuccess?.(verifiedPhone);
    closeTimerRef.current = setTimeout(() => onOpenChange(false), SUCCESS_VISIBLE_MS);
  };

  const handleVerify = async (via: "typed" | "webotp" | "button") => {
    const pending = pendingRef.current;
    const value = codeRef.current;
    // El ref, y no el estado, evita mandar el mismo código dos veces con un doble toque
    if (!user || !pending || value.length < CODE_LENGTH || verifyingRef.current) return;

    verifyingRef.current = true;
    setVerifying(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    const previousPhone = user.phoneNumber;

    try {
      // Sirve para agregar y para cambiar: el número viejo solo se reemplaza si el código es correcto
      await updatePhoneNumber(user, PhoneAuthProvider.credential(pending.verificationId, value));
      celebrate(via, pending.phone);
    } catch (e: unknown) {
      const failure = classifyOtpError(getAuthErrorMessage(e).code);
      if (failure !== "retype" && failure !== "change-number" && (await wasSavedAnyway(user, pending.phone, previousPhone))) {
        celebrate(via, pending.phone);
        return;
      }
      showError(e, "verify");
      if (failure === "change-number") {
        restartFromPhone();
        return;
      }
      if (failure === "resend") setSentAt(0); // ese código ya no sirve: que pueda pedir otro de una vez
      if (failure !== "retry") {
        updateCode("");
        if (!reduceMotion) void codeShake.start({ x: [0, -9, 8, -6, 4, 0], transition: { duration: 0.36 } });
      }
      codeInputRef.current?.focus();
    } finally {
      verifyingRef.current = false;
      setVerifying(false);
    }
  };

  /** Guarda el código y, si ya está completo, lo verifica sin esperar el botón */
  const receiveCode = (raw: string, via: "typed" | "webotp") => {
    const next = extractOtpCode(raw);
    const changed = next !== codeRef.current;
    updateCode(next);
    setFieldError(null);
    if (changed && next.length === CODE_LENGTH) void handleVerify(via);
  };

  const listenForSms = () => listen((value) => receiveCode(value, "webotp"));

  useEffect(() => {
    return () => {
      clearRecaptchaVerifier(recaptchaContainerId);
      clearTimeout(closeTimerRef.current);
    };
  }, [recaptchaContainerId]);

  useEffect(() => {
    if (!open) {
      clearRecaptchaVerifier(recaptchaContainerId);
      clearTimeout(closeTimerRef.current);
      stopListeningForSms();
      return;
    }

    track("phone_verification_opened", { mode });
    setErrorMsg(null);
    setSuccessMsg(null);
    setFieldError(null);
    setConfirmingUnlink(false);

    const pending = readVerificationState();
    if (pending) {
      pendingRef.current = pending;
      updateCode("");
      setPhone(pending.phone);
      setSentAt(pending.sentAt);
      setNow(Date.now());
      setStep("code");
      listenForSms();
    } else {
      restartFromPhone();
      if (step === "success") setPhone(""); // ese número ya quedó verificado la vez pasada
    }
    // Solo al abrir o cerrar: con más dependencias se borraba lo que la persona iba escribiendo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const countingDown = open && step === "code";
  useEffect(() => {
    if (!countingDown) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [countingDown]);

  useEffect(() => {
    if (!sending) return;
    const timer = setTimeout(() => setSendStuck(true), SEND_STUCK_SECONDS * 1000);
    return () => {
      clearTimeout(timer);
      setSendStuck(false);
    };
  }, [sending]);

  const handleSendCode = async () => {
    if (!user) {
      setErrorMsg({
        message: "Debes iniciar sesión para verificar tu teléfono.",
        hint: "Inicia sesión y vuelve a intentarlo.",
      });
      return;
    }

    // Validación básica: debe tener al menos código de país (+X) y algunos dígitos
    if (phone.length < MIN_PHONE_LENGTH) {
      setFieldError("Escribe tu número de celular completo.");
      phoneFieldRef.current?.querySelector("input")?.focus();
      return;
    }

    const isResend = step === "code";
    // Volvió con la flecha y no cambió el número: el código ya va en camino, no hace falta gastar otro SMS
    if (!isResend && pendingRef.current?.phone === phone && secondsLeft(sentAt, RESEND_COOLDOWN_SECONDS) > 0) {
      goToCodeStep();
      listenForSms();
      return;
    }

    const attempt = ++sendAttemptRef.current;
    // Mientras sale el nuevo SMS, un código que llegue no se debe probar contra el envío anterior
    const previousPending = pendingRef.current;
    pendingRef.current = null;
    setFieldError(null);
    setErrorMsg(null);
    setSuccessMsg(null);
    setSendStuck(false);
    setSending(true);
    updateCode("");
    // Antes de pedir el SMS: Chrome solo entrega los que llegan después de empezar a escuchar
    listenForSms();

    try {
      const recaptchaVerifier = getOrCreateRecaptchaVerifier(recaptchaContainerId);
      const verificationId = await new PhoneAuthProvider(auth).verifyPhoneNumber(phone, recaptchaVerifier);

      const at = Date.now();
      pendingRef.current = { verificationId, phone };
      saveVerificationState(verificationId, phone, at);
      setSentAt(at);
      setNow(at);
      setStep("code");
      setSending(false);
      if (isResend) setSuccessMsg("Te enviamos otro código. Usa el más reciente.");
      // El SMS pudo llegar (y leerse) antes que esta respuesta
      if (codeRef.current.length === CODE_LENGTH) void handleVerify("webotp");
      else if (isResend) codeInputRef.current?.focus();
    } catch (e: unknown) {
      if (attempt !== sendAttemptRef.current) return; // lo reemplazó un intento más nuevo
      pendingRef.current = previousPending;
      setSending(false);
      stopListeningForSms();
      showError(e, "send");
    }
  };

  const handleUnlinkPhone = async () => {
    if (!user || !user.phoneNumber) return;

    try {
      setUnlinking(true);
      setErrorMsg(null);

      await unlink(user, "phone");
      await user.reload();

      setConfirmingUnlink(false);
      setSuccessMsg("Teléfono desvinculado. Ahora puedes agregar uno nuevo.");
    } catch (e: unknown) {
      const { message, hint } = getAuthErrorMessage(e);
      setErrorMsg({ message, hint });
    } finally {
      setUnlinking(false);
    }
  };

  const handleVerifyButton = () => {
    if (code.length < CODE_LENGTH) {
      setFieldError(`Escribe los ${CODE_LENGTH} números del código.`);
      codeInputRef.current?.focus();
      return;
    }
    void handleVerify("button");
  };

  const succeeded = step === "success";
  const onCodeStep = step === "code";

  return (
    <FormScreen
      open={open}
      onClose={() => onOpenChange(false)}
      onBack={onCodeStep ? backToPhoneStep : undefined}
      title={succeeded ? "Teléfono verificado" : mode === "change" ? "Cambiar teléfono" : "Verificar teléfono"}
      step={onCodeStep ? 2 : 1}
      totalSteps={2}
      submitLabel={onCodeStep ? "VERIFICAR" : "ENVIAR CÓDIGO"}
      onSubmit={onCodeStep ? handleVerifyButton : handleSendCode}
      submitting={onCodeStep ? verifying : sending}
      submittingLabel={onCodeStep ? "VERIFICANDO..." : "ENVIANDO..."}
      bare={succeeded}
      dirty={sending || onCodeStep}
      handleBackButton={handleBackButton}
    >
      <div className="flex w-full flex-col gap-4">
        {/* Mensajes de error/éxito */}
        {errorMsg && (
          <div role="alert" className={cn(modalErrorVariants({ type: "error" }), "text-left")}>
            <p className="font-medium">{errorMsg.message}</p>
            {errorMsg.hint && <p className="mt-1 text-xs opacity-80">{errorMsg.hint}</p>}
          </div>
        )}

        {successMsg && (
          <div role="status" className={cn(modalErrorVariants({ type: "success" }))}>
            {successMsg}
          </div>
        )}

        {/* Paso 1: el número */}
        {step === "phone" && (
          <>
            <div>
              <h3 className="text-[21px] font-extrabold leading-tight text-neutral-black-80">
                {mode === "change" ? "¿Cuál es tu nuevo celular?" : "¿Cuál es tu celular?"}
              </h3>
              <p className="mt-1.5 text-sm text-neutral-600">Te mandamos un código por SMS.</p>
            </div>

            <div ref={phoneFieldRef}>
              <FormField id={phoneInputId} label="Número de celular" error={fieldError}>
                <PhoneNumberInput
                  id={phoneInputId}
                  value={phone}
                  onChange={handlePhoneChange}
                  placeholder="Ej: 300 123 4567"
                  className="w-full"
                  enterKeyHint="send"
                  aria-invalid={!!fieldError}
                  aria-describedby={`${phoneInputId}-error`}
                  onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    if (!sending) void handleSendCode();
                  }}
                />
              </FormField>
            </div>

            {sendStuck && (
              <button type="button" onClick={handleSendCode} className="min-h-11 w-full text-center text-sm text-neutral-600">
                ¿Se quedó pensando? <span className="underline">Intentar otra vez</span>
              </button>
            )}

            {/* Teléfono actual (solo en modo cambio). La pregunta sale aquí mismo, no en otro modal encima */}
            {mode === "change" && user?.phoneNumber && (
              <div className="rounded-xl border border-gray-200 p-4">
                <p className="text-sm text-neutral-600">Teléfono actual</p>
                <p className="mt-1 font-semibold text-neutral-800">{user.phoneNumber}</p>
                {confirmingUnlink ? (
                  <div role="alert" className="mt-3">
                    <p className="text-sm text-neutral-black-80">
                      ¿Desvincular este número? Tendrás que verificar uno nuevo para pedir.
                    </p>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmingUnlink(false)}
                        disabled={unlinking}
                        className="min-h-11 flex-1 rounded-full border border-neutral-black-50 text-sm font-bold text-neutral-black-80"
                      >
                        CANCELAR
                      </button>
                      <button
                        type="button"
                        onClick={handleUnlinkPhone}
                        disabled={unlinking}
                        className="min-h-11 flex-1 rounded-full border border-primary-red-100 text-sm font-bold text-primary-red-100 disabled:opacity-50"
                      >
                        {unlinking ? "DESVINCULANDO..." : "DESVINCULAR"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingUnlink(true)}
                    className="mt-1 min-h-11 text-sm font-medium text-primary-red-100 underline"
                  >
                    Desvincular teléfono
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {/* Paso 2: el código */}
        {onCodeStep && (
          <>
            <div>
              <h3 className="text-[21px] font-extrabold leading-tight text-neutral-black-80">Escribe el código</h3>
              <p id={`${codeInputId}-help`} className="mt-1.5 text-sm text-neutral-600">
                Lo mandamos al <span className="font-semibold text-neutral-black-80">{phone}</span>. Se verifica solo al sexto
                número.
              </p>
            </div>

            <motion.div animate={codeShake}>
              <FormField id={codeInputId} label={`Código de ${CODE_LENGTH} números`} error={fieldError}>
                {/* Sin maxLength: recortaría un código pegado como "123 456". Lo limpia extractOtpCode. */}
                <Input
                  id={codeInputId}
                  ref={codeInputRef}
                  name="one-time-code"
                  type="text"
                  value={code}
                  onChange={(e) => receiveCode(e.target.value, "typed")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleVerifyButton();
                    }
                  }}
                  readOnly={verifying}
                  aria-invalid={!!fieldError || (!!errorMsg && !code)}
                  aria-describedby={`${codeInputId}-help ${codeInputId}-error`}
                  className={cn(
                    "h-14 w-full rounded-2xl text-center indent-[0.4em] text-2xl! font-semibold tracking-[0.4em]",
                    (fieldError || (errorMsg && !code)) && "border-2 border-[#C40200]"
                  )}
                  placeholder="000000"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  enterKeyHint="done"
                  autoFocus
                />
              </FormField>
            </motion.div>

            <button
              type="button"
              onClick={handleSendCode}
              disabled={(sending && !sendStuck) || verifying || resendIn > 0}
              className="min-h-11 w-full self-center text-center text-sm text-neutral-600 hover:text-neutral-800"
            >
              {sending && !sendStuck ? (
                "Enviando otro código..."
              ) : resendIn > 0 ? (
                `¿No te llegó? Reenviar en ${resendIn} s`
              ) : (
                <>
                  ¿No te llegó? <span className="underline">Reenviar código</span>
                </>
              )}
            </button>
          </>
        )}

        {succeeded && <PhoneVerifiedCelebration phone={phone} />}

        <div id={recaptchaContainerId} />
      </div>
    </FormScreen>
  );
};

export default PhoneVerificationModal;
