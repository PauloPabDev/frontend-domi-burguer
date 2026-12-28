"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowLeft, ChevronDown, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Modal } from "../Modal";

// ============================================
// FORM SCREEN
// ============================================

export interface FormScreenProps {
  open: boolean;
  /** Salir. Lo escrito debe seguir ahí al volver: así no hace falta preguntar «¿seguro?» */
  onClose: () => void;
  /** Volver al paso anterior. Sin él, arriba sale la X de cerrar */
  onBack?: () => void;
  title: string;
  step: number;
  totalSteps: number;
  /** Dice lo que hace: «Enviar código», «Guardar dirección» */
  submitLabel: string;
  /** Si falta algo, llevar al campo y decirlo: el botón nunca se apaga en silencio */
  onSubmit: () => void;
  submitting?: boolean;
  submittingLabel?: string;
  /** Sin título ni botón, para la pantalla final. `title` queda para el lector de pantalla */
  bare?: boolean;
  /** Tocar fuera no cierra (solo se nota en computador) */
  dirty?: boolean;
  handleBackButton?: boolean;
  children: React.ReactNode;
}

const hideKeyboard = () => {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
};

/**
 * Formulario donde hay que escribir. En celular ocupa toda la pantalla: arriba se sale, abajo se sigue,
 * y el botón queda pegado encima del teclado. En computador es el modal centrado de siempre.
 * Para lo que solo se toca (elegir, confirmar) sigue siendo mejor la hoja de `Modal`.
 */
export function FormScreen({
  open,
  onClose,
  onBack,
  title,
  step,
  totalSteps,
  submitLabel,
  onSubmit,
  submitting = false,
  submittingLabel,
  bare = false,
  dirty,
  handleBackButton,
  children,
}: FormScreenProps) {
  const topRef = React.useRef<HTMLDivElement>(null);

  // Cada paso empieza desde arriba, aunque en el anterior se haya bajado
  React.useEffect(() => {
    topRef.current?.parentElement?.scrollTo?.({ top: 0 });
  }, [step]);

  const header = (
    <div className="shrink-0 sm:pt-2">
      <div className="flex items-center gap-1 py-1 pl-1.5 pr-5 sm:px-4">
        <button
          type="button"
          onClick={onBack ?? onClose}
          aria-label={onBack ? "Volver" : "Cerrar"}
          className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-neutral-black-80 transition-colors hover:bg-neutral-black-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-red/50"
        >
          {onBack ? <ArrowLeft className="size-6" aria-hidden="true" /> : <X className="size-6" aria-hidden="true" />}
        </button>
        <DialogPrimitive.Title className="flex-1 text-base font-bold text-neutral-black-80">{title}</DialogPrimitive.Title>
        <span className="text-sm font-semibold text-neutral-600">
          {step} de {totalSteps}
        </span>
      </div>
      <div className="h-1 bg-neutral-black-10" aria-hidden="true">
        <div
          className="h-full bg-accent-yellow-100 transition-[width] duration-200 motion-reduce:transition-none"
          style={{ width: `${(step / totalSteps) * 100}%` }}
        />
      </div>
    </div>
  );

  const footer = (
    <div className="flex w-full items-center gap-2">
      {/* El teclado de números del iPhone no trae cómo cerrarse */}
      <button
        type="button"
        onClick={hideKeyboard}
        aria-label="Bajar el teclado"
        className="hidden size-12 shrink-0 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-neutral-black-20 text-neutral-black-80 group-data-[keyboard=open]/modal:flex"
      >
        <ChevronDown className="size-6" aria-hidden="true" />
      </button>
      <Button
        type="button"
        size="lg"
        onClick={onSubmit}
        loading={submitting}
        loadingText={submittingLabel}
        className="min-w-0 flex-1 bg-primary-red-100 hover:bg-[#C40200]"
      >
        {submitLabel}
      </Button>
    </div>
  );

  return (
    <Modal
      open={open}
      onOpenChange={(next) => !next && onClose()}
      ariaLabel={bare ? title : undefined}
      customHeader={bare ? undefined : header}
      footer={bare ? false : footer}
      hideCloseButton
      mobileFullScreen
      dirty={dirty}
      handleBackButton={handleBackButton}
      onBackButton={() => {
        if (!onBack) return false;
        onBack();
        return true;
      }}
      bodyClassName="px-5 py-5 sm:min-h-[340px]"
    >
      <div ref={topRef} className={cn(bare && "flex min-h-full flex-col justify-center")}>
        {children}
      </div>
    </Modal>
  );
}

// ============================================
// FORM FIELD
// ============================================

export interface FormFieldProps {
  /** El mismo id del campo. El campo lleva además `aria-describedby={`${id}-error`}` */
  id: string;
  label: string;
  optional?: boolean;
  error?: string | null;
  className?: string;
  children: React.ReactNode;
}

/** Campo con su nombre siempre a la vista y el error justo encima, donde el teclado no lo tapa */
export function FormField({ id, label, optional = false, error, className, children }: FormFieldProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[15px] font-bold leading-tight text-neutral-black-80">
        {label}
        {optional && <span className="font-medium text-neutral-600"> (opcional)</span>}
      </label>
      <div id={`${id}-error`} role="alert" className="text-sm font-bold text-[#C40200]">
        {error && <p className="mb-1.5">{error}</p>}
      </div>
      {children}
    </div>
  );
}
