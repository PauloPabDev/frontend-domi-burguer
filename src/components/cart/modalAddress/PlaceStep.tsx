"use client";

import { useEffect, useId, useState, type RefObject } from "react";
import { Loader2, MapPin } from "lucide-react";
import { FormField } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import type { AddressSuggestion, useAddressSearch } from "@/hooks/address/useAddressSearch";
import { cn } from "@/lib/utils";
import type { Location } from "@/types/locations";

interface PlaceStepProps {
  inputRef: RefObject<HTMLInputElement | null>;
  address: string;
  error: string | null;
  search: Pick<ReturnType<typeof useAddressSearch>, "suggestions" | "status">;
  /** Id de la sugerencia que se está abriendo */
  openingId: string | null;
  savedLocations: Location[];
  onAddressChange: (value: string) => void;
  onSuggestion: (suggestion: AddressSuggestion) => void;
  onSavedLocation: (location: Location) => void;
  onSubmit: () => void;
}

const rowClasses =
  "flex min-h-[54px] w-full cursor-pointer items-center gap-3 border-t border-neutral-black-10 py-2.5 text-left";

function RowText({ main, secondary }: { main: string; secondary: string }) {
  return (
    <span className="min-w-0 flex-1 text-[15px] leading-snug text-neutral-black-80">
      {main}
      {secondary && <span className="block text-sm text-neutral-600">{secondary}</span>}
    </span>
  );
}

/** Paso 1: buscar la dirección y elegirla de la lista, o tocar una guardada */
export function PlaceStep({
  inputRef,
  address,
  error,
  search: { suggestions, status },
  openingId,
  savedLocations,
  onAddressChange,
  onSuggestion,
  onSavedLocation,
  onSubmit,
}: PlaceStepProps) {
  const id = useId();
  const inputId = `${id}-address`;
  const listId = `${id}-list`;
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => setActiveIndex(-1), [suggestions]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (suggestions[activeIndex]) onSuggestion(suggestions[activeIndex]);
      else onSubmit();
    } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && suggestions.length > 0) {
      e.preventDefault();
      const move = e.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) => Math.min(Math.max(index + move, -1), suggestions.length - 1));
    }
  };

  return (
    <>
      <h3 className="mb-4 text-[21px] font-extrabold leading-tight text-neutral-black-80">¿A dónde llevamos tu pedido?</h3>

      <FormField id={inputId} label="Dirección" error={error} className="mb-3">
        <Input
          id={inputId}
          ref={inputRef}
          value={address}
          onChange={(e) => onAddressChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ej: Carrera 70 # 100"
          // La lista es la de Google: las del navegador se pondrían encima
          autoComplete="off"
          enterKeyHint="search"
          role="combobox"
          aria-expanded={suggestions.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
          aria-invalid={!!error}
          aria-describedby={`${inputId}-error`}
          className={cn("h-12 shadow-none", error && "border-2 border-[#C40200]")}
        />
      </FormField>

      <ul id={listId} role="listbox" aria-label="Direcciones encontradas">
        {suggestions.map((suggestion, index) => (
          <li
            key={suggestion.placeId}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === activeIndex}
            onClick={() => onSuggestion(suggestion)}
            className={cn(rowClasses, "hover:bg-neutral-black-3", index === activeIndex && "bg-accent-yellow-20")}
          >
            {openingId === suggestion.placeId ? (
              <Loader2 className="size-5 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <MapPin className="size-5 shrink-0 text-primary-red-100" aria-hidden="true" />
            )}
            <RowText main={suggestion.main} secondary={suggestion.secondary} />
          </li>
        ))}
      </ul>
      {suggestions.length > 0 && (
        <p className="border-t border-neutral-black-10 py-2 text-xs text-neutral-600">
          Resultados de <span translate="no">Google Maps</span>
        </p>
      )}

      <p role="status" className="text-sm text-neutral-600">
        {status === "searching" && suggestions.length === 0 && "Buscando..."}
        {status === "empty" && "No la encontramos. Prueba solo con la calle y el número, como «Carrera 70 # 100»."}
        {status === "error" && "No pudimos buscar la dirección. Revisa tu conexión y vuelve a escribirla."}
      </p>

      {status === "idle" && savedLocations.length > 0 && (
        <section aria-labelledby={`${id}-saved`}>
          <h4 id={`${id}-saved`} className="mb-2 mt-2 text-[15px] font-bold text-neutral-black-80">
            Tus direcciones guardadas
          </h4>
          {savedLocations.map((location) => (
            <button
              key={location.id}
              type="button"
              onClick={() => onSavedLocation(location)}
              className={cn(rowClasses, "hover:bg-neutral-black-3")}
            >
              <MapPin className="size-5 shrink-0 text-primary-red-100" aria-hidden="true" />
              <RowText
                main={location.name || location.address}
                secondary={[location.name && location.address, location.floor].filter(Boolean).join(", ")}
              />
            </button>
          ))}
        </section>
      )}
    </>
  );
}
