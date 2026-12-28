"use client";

import { useId, useRef, type KeyboardEvent, type RefObject } from "react";
import { MapComponent } from "@/components/map/map";
import { FormField } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import type { AddressFormState } from "@/hooks/address/useAddressForm";
import { PLACE_TYPES } from "@/lib/addressSteps";
import { cn } from "@/lib/utils";

interface DoorStepProps {
  floorRef: RefObject<HTMLInputElement | null>;
  formState: AddressFormState;
  error: string | null;
  onFieldChange: <K extends keyof AddressFormState>(field: K, value: AddressFormState[K]) => void;
  onChangePlace: () => void;
  onSubmit: () => void;
}

const COMMENT_MAX_LENGTH = 200;

/** Paso 2: cómo llegar a la puerta */
export function DoorStep({ floorRef, formState, error, onFieldChange, onChangePlace, onSubmit }: DoorStepProps) {
  const id = useId();
  const commentRef = useRef<HTMLTextAreaElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const placeType = PLACE_TYPES.find((type) => type.value === formState.selectedType) ?? PLACE_TYPES[0];

  const onEnter = (action: () => void) => (e: KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    action();
  };

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="min-w-0 text-[15px] font-bold leading-snug text-neutral-black-80">{formState.address}</p>
        <button
          type="button"
          onClick={onChangePlace}
          className="min-h-11 shrink-0 cursor-pointer text-[15px] font-semibold text-neutral-black-80 underline"
        >
          Cambiar
        </button>
      </div>

      {/* Con el teclado abierto el mapa solo estorba */}
      <div className="mb-4 h-32 overflow-hidden rounded-2xl bg-neutral-black-10 group-data-[keyboard=open]/modal:hidden sm:h-40">
        <MapComponent coordinates={formState.coordinates} minHeight="100%" className="h-full" showZoomControl={false} gestureHandling="cooperative" />
      </div>

      <fieldset className="mb-4">
        <legend className="mb-1.5 text-[15px] font-bold leading-tight text-neutral-black-80">¿Qué lugar es?</legend>
        <div className="flex flex-wrap gap-2">
          {PLACE_TYPES.map((type) => (
            <label key={type.value} className="relative cursor-pointer">
              <input
                type="radio"
                name={`${id}-type`}
                value={type.value}
                checked={type.value === placeType.value}
                onChange={() => onFieldChange("selectedType", type.value)}
                className="peer absolute inset-0 size-full cursor-pointer opacity-0"
              />
              <span className="flex min-h-11 items-center rounded-full border-[1.5px] border-neutral-black-50 px-3.5 text-sm font-semibold text-neutral-black-80 peer-checked:border-neutral-black-80 peer-checked:bg-accent-yellow-40 peer-focus-visible:ring-2 peer-focus-visible:ring-primary-red/50">
                {type.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <FormField id={`${id}-floor`} label={placeType.doorLabel} error={error} className="mb-4">
        <Input
          id={`${id}-floor`}
          ref={floorRef}
          value={formState.floor}
          onChange={(e) => onFieldChange("floor", e.target.value)}
          onKeyDown={onEnter(() => commentRef.current?.focus())}
          placeholder={placeType.doorHint}
          autoComplete="off"
          enterKeyHint="next"
          maxLength={255}
          aria-required="true"
          aria-invalid={!!error}
          aria-describedby={`${id}-floor-error`}
          className={cn("h-12 shadow-none", error && "border-2 border-[#C40200]")}
        />
      </FormField>

      <FormField id={`${id}-comment`} label="Referencia para el domiciliario" optional className="mb-4">
        <textarea
          id={`${id}-comment`}
          ref={commentRef}
          value={formState.comment}
          onChange={(e) => onFieldChange("comment", e.target.value)}
          onKeyDown={onEnter(() => nameRef.current?.focus())}
          placeholder="Ej: portón negro, al lado de la tienda"
          enterKeyHint="next"
          rows={2}
          maxLength={COMMENT_MAX_LENGTH}
          className="body-font block w-full resize-none rounded-2xl border-[1.5px] border-[#cccccc] px-5 py-3 text-base! outline-none placeholder:text-neutral-black-50 focus:border-[#808080]"
        />
      </FormField>

      <FormField id={`${id}-name`} label="Nombre para guardarla" optional>
        <Input
          id={`${id}-name`}
          ref={nameRef}
          value={formState.addressName}
          onChange={(e) => onFieldChange("addressName", e.target.value)}
          onKeyDown={onEnter(onSubmit)}
          placeholder="Ej: Casa de mi mamá"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={255}
          className="h-12 shadow-none"
        />
      </FormField>
    </>
  );
}
