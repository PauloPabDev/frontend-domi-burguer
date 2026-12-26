"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneNumberInput } from "@/components/ui/inputPhone";
import { useAuth } from "@/contexts/AuthContext";
import { PhoneAuthProvider, unlink, updatePhoneNumber, type User } from "firebase/auth";
import { getOrCreateRecaptchaVerifier, clearRecaptchaVerifier } from "@/lib/recaptcha";
import { auth } from "@/lib/firebase";
import { classifyOtpError, extractOtpCode, secondsLeft } from "@/lib/phoneOtp";
import { useWebOtp } from "@/hooks/useWebOtp";
import { Modal } from "@/components/ui/modal";
import { track } from "@/utils/analytics";
import { ConfirmModal } from "@/components/ui/modal/presets/ConfirmModal";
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

  const [errorMsg, setErrorMsg] = useState<{ message: string; hint?: string } | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showUnlinkConfirm, setShowUnlinkConfirm] = useState(false);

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

  // Uno por instancia: el carrito monta dos modales y con el mismo id se borraban el reCAPTCHA entre sí
  const recaptchaContainerId = `phone-recaptcha-${useId().replace(/\W/g, "")}`;
  const codeInputId = useId();

  const updateCode = (value: string) => {
    codeRef.current = value;
    setCode(value);
  };

  const { listen, stop: stopListeningForSms } = useWebOtp();

  const goToPhoneStep = (keepPhone: boolean) => {
    stopListeningForSms();
    clearVerificationState();
    pendingRef.current = null;
    updateCode("");
    setSentAt(0);
    if (!keepPhone) setPhone("");
    setStep("phone");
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
        goToPhoneStep(true);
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
      goToPhoneStep(false);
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
    if (!phone || phone.length < MIN_PHONE_LENGTH) {
      setErrorMsg({
        message: "Ingresa un número de teléfono válido.",
        hint: "Revisa que hayas escrito el número completo, sin espacios ni letras, incluyendo el indicativo del país (ej: +57 300 123 4567).",
      });
      return;
    }

    const attempt = ++sendAttemptRef.current;
    const isResend = step === "code";
    // Mientras sale el nuevo SMS, un código que llegue no se debe probar contra el envío anterior
    const previousPending = pendingRef.current;
    pendingRef.current = null;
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

      setShowUnlinkConfirm(false);
      setSuccessMsg("Teléfono desvinculado. Ahora puedes agregar uno nuevo.");
    } catch (e: unknown) {
      const { message, hint } = getAuthErrorMessage(e);
      setErrorMsg({ message, hint });
    } finally {
      setUnlinking(false);
    }
  };

  const title =
    mode === "change" ? "Cambiar número de teléfono" : "Verificar teléfono";
  const description =
    step === "code"
      ? undefined
      : mode === "change"
        ? "Ingresa tu nuevo número de teléfono para vincularlo a tu cuenta."
        : "Verifica tu número de celular para vincularlo a tu cuenta.";
  const succeeded = step === "success";

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={succeeded ? undefined : title}
      description={succeeded ? undefined : description}
      ariaLabel={succeeded ? "Teléfono verificado" : undefined}
      size="md"
      footer={false}
      variant="form"
      dirty={sending || step === "code"}
      handleBackButton={handleBackButton}
    >
      <div className="flex flex-col w-full gap-5">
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

        {/* Modal de confirmación para desvincular */}
        <ConfirmModal
          open={showUnlinkConfirm}
          onOpenChange={setShowUnlinkConfirm}
          title="Desvincular teléfono"
          message={`¿Estás seguro de que deseas desvincular el número ${user?.phoneNumber}? Tendrás que verificar un nuevo número.`}
          onConfirm={handleUnlinkPhone}
          confirmText="DESVINCULAR"
          cancelText="CANCELAR"
          destructive
          loading={unlinking}
        />

        {/* Teléfono actual (solo en modo cambio) */}
        {mode === "change" && step === "phone" && user?.phoneNumber && (
          <div className="p-4 border border-gray-200 rounded-xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-neutral-400 uppercase tracking-wide">Teléfono actual</p>
                <p className="font-semibold text-neutral-800 mt-1">{user.phoneNumber}</p>
              </div>
            </div>
            <button
              onClick={() => setShowUnlinkConfirm(true)}
              disabled={unlinking}
              className="mt-3 w-full py-2 text-sm font-medium text-red-500 border border-red-200 rounded-lg hover:bg-red-50 transition-colors disabled:opacity-50"
            >
              {unlinking ? "Desvinculando..." : "Desvincular teléfono"}
            </button>
          </div>
        )}

        {/* Step 1: Ingresar teléfono */}
        {step === "phone" && (
          <div className="space-y-4">
            <div>
              <label className="text-xs text-neutral-500 uppercase tracking-wide mb-2 block">
                Número de teléfono
              </label>
              <PhoneNumberInput
                value={phone}
                onChange={(value: string | undefined) => setPhone(value || "")}
                placeholder="Ej: 300 123 4567"
                className="w-full"
                onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                  if (e.key === "Enter" && !sending && phone.length >= MIN_PHONE_LENGTH) {
                    e.preventDefault();
                    handleSendCode();
                  }
                }}
              />
            </div>

            <Button
              onClick={handleSendCode}
              disabled={sending || phone.length < MIN_PHONE_LENGTH}
              className="text-white rounded-xl w-full h-12 text-base font-medium"
            >
              {sending ? "Enviando..." : "ENVIAR CÓDIGO"}
            </Button>

            {sendStuck && (
              <button
                type="button"
                onClick={handleSendCode}
                className="w-full py-2 text-center text-sm text-neutral-600"
              >
                ¿Se quedó pensando? <span className="underline">Intentar otra vez</span>
              </button>
            )}
          </div>
        )}

        {/* Step 2: Verificar código */}
        {step === "code" && (
          <div className="space-y-4">
            <p className="text-sm text-neutral-600">
              Enviamos un SMS a <span className="font-semibold text-neutral-black-80">{phone}</span>.{" "}
              <button type="button" onClick={() => goToPhoneStep(true)} disabled={verifying} className="underline">
                Cambiar número
              </button>
            </p>

            <motion.div animate={codeShake}>
              <label
                htmlFor={codeInputId}
                className="text-xs text-neutral-500 uppercase tracking-wide mb-2 block"
              >
                Código de 6 dígitos
              </label>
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
                    void handleVerify("button");
                  }
                }}
                readOnly={verifying}
                aria-invalid={!!errorMsg && !code}
                aria-describedby={`${codeInputId}-help`}
                className={cn(
                  "w-full h-14 text-center text-2xl! tracking-[0.4em] indent-[0.4em] font-semibold rounded-xl border-gray-300 focus:border-primary-red",
                  errorMsg && !code && "border-primary-red"
                )}
                placeholder="000000"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
              />
              <p id={`${codeInputId}-help`} className="mt-2 text-center text-xs text-neutral-500">
                Se verifica solo al completar los 6 dígitos.
              </p>
            </motion.div>

            <Button
              onClick={() => handleVerify("button")}
              disabled={verifying || code.length < CODE_LENGTH}
              className="text-white rounded-xl w-full h-12 text-base font-medium"
            >
              {verifying ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  Verificando...
                </>
              ) : (
                "VERIFICAR"
              )}
            </Button>

            <button
              type="button"
              onClick={handleSendCode}
              disabled={(sending && !sendStuck) || verifying || resendIn > 0}
              className="text-sm text-neutral-600 hover:text-neutral-800 self-center w-full text-center py-2"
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
          </div>
        )}

        {succeeded && <PhoneVerifiedCelebration phone={phone} />}

        <div id={recaptchaContainerId} />
      </div>
    </Modal>
  );
};

export default PhoneVerificationModal;
