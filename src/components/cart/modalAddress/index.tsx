"use client";

import { useEffect, useRef, useState } from "react";
import { getIdToken } from "firebase/auth";
import { FormScreen } from "@/components/ui/modal";
import { modalErrorVariants } from "@/components/ui/modal/variants";
import { useAuth } from "@/contexts/AuthContext";
import { useCheckoutForm } from "@/contexts/CheckoutFormContext";
import { useAddressForm, type AddressFormState } from "@/hooks/address/useAddressForm";
import { useAddressSearch, type AddressSuggestion } from "@/hooks/address/useAddressSearch";
import { useAddressSubmit } from "@/hooks/address/useAddressSubmit";
import { getDoorError, getPlaceError } from "@/lib/addressSteps";
import { cn } from "@/lib/utils";
import { Address } from "@/types/address";
import { DoorStep } from "./DoorStep";
import { PlaceStep } from "./PlaceStep";

interface ModalAddressProps {
  isOpen: boolean;
  onClose: () => void;
  addressToEdit?: Address | null;
  /** Ofrecer las direcciones guardadas en el primer paso: solo donde se está pidiendo */
  showSavedLocations?: boolean;
  /** Avisa si quedó una dirección a medias, para ofrecer seguir con ella */
  onDraftChange?: (hasDraft: boolean) => void;
}

export const ModalAddress = ({ isOpen, onClose, showSavedLocations = false, onDraftChange }: ModalAddressProps) => {
  const { user } = useAuth();
  const { setLocation, setListLocationsClient, listLocationsClient } = useCheckoutForm();

  // Al cerrar no se borra nada: al volver, sigue donde iba
  const { formState, updateField, resetForm } = useAddressForm();
  const [step, setStep] = useState<1 | 2>(1);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);

  const addressRef = useRef<HTMLInputElement>(null);
  const floorRef = useRef<HTMLInputElement>(null);

  const search = useAddressSearch(formState.address, isOpen && step === 1 && !formState.coordinates);

  const hasDraft = formState.address.trim() !== "";
  useEffect(() => {
    onDraftChange?.(hasDraft);
  }, [hasDraft, onDraftChange]);

  const { submitAddress, isSubmitting } = useAddressSubmit(
    (location) => {
      // Solo agregamos la location, el cálculo del delivery se hace en el contexto
      setListLocationsClient([...listLocationsClient, location]);
      setLocation(location);
      onClose();
      resetForm();
      setStep(1);
    },
    (error) => {
      console.error("Error al crear dirección:", error);
    }
  );

  const goToStep = (next: 1 | 2) => {
    setFieldError(null);
    setSubmitError(null);
    setStep(next);
  };

  const handleFieldChange = <K extends keyof AddressFormState>(field: K, value: AddressFormState[K]) => {
    updateField(field, value);
    setFieldError(null);
  };

  const handleAddressChange = (value: string) => {
    handleFieldChange("address", value);
    // Las coordenadas eran de la dirección elegida: con otro texto llevarían el pedido al sitio anterior
    updateField("coordinates", null);
  };

  const handleSuggestion = async (suggestion: AddressSuggestion) => {
    if (openingId) return;
    setOpeningId(suggestion.placeId);
    setFieldError(null);
    const place = await search.getPlace(suggestion.placeId);
    setOpeningId(null);
    if (!place) {
      setFieldError("No pudimos ubicar esa dirección. Revisa tu conexión e intenta otra vez.");
      return;
    }
    updateField("address", place.address);
    updateField("coordinates", place.coordinates);
    goToStep(2);
  };

  const handleContinue = () => {
    const error = getPlaceError(formState.address, formState.coordinates);
    if (error) {
      setFieldError(error);
      addressRef.current?.focus();
      return;
    }
    goToStep(2);
  };

  const handleSave = async () => {
    if (isSubmitting) return;
    const error = getDoorError(formState.floor);
    if (error) {
      setFieldError(error);
      floorRef.current?.focus();
      return;
    }

    setSubmitError(null);
    try {
      const token = user ? await getIdToken(user) : null;
      await submitAddress(
        {
          name: formState.addressName.trim(),
          address: formState.address,
          coordinates: formState.coordinates,
          propertyType: formState.selectedType,
          floor: formState.floor.trim(),
          comment: formState.comment.trim(),
        },
        token
      );
    } catch {
      setSubmitError("No pudimos guardar la dirección. Revisa tu conexión e intenta otra vez.");
    }
  };

  return (
    <FormScreen
      open={isOpen}
      onClose={onClose}
      onBack={step === 2 ? () => goToStep(1) : undefined}
      title="Nueva dirección"
      step={step}
      totalSteps={2}
      submitLabel={step === 1 ? "CONTINUAR" : "GUARDAR DIRECCIÓN"}
      onSubmit={step === 1 ? handleContinue : handleSave}
      submitting={isSubmitting}
      submittingLabel="GUARDANDO..."
    >
      {submitError && (
        <div role="alert" className={cn(modalErrorVariants({ type: "error" }), "mb-4 text-left")}>
          {submitError}
        </div>
      )}

      {step === 1 ? (
        <PlaceStep
          inputRef={addressRef}
          address={formState.address}
          error={fieldError}
          search={search}
          openingId={openingId}
          savedLocations={showSavedLocations ? listLocationsClient : []}
          onAddressChange={handleAddressChange}
          onSuggestion={handleSuggestion}
          onSavedLocation={(location) => {
            setLocation(location);
            onClose();
          }}
          onSubmit={handleContinue}
        />
      ) : (
        <DoorStep
          floorRef={floorRef}
          formState={formState}
          error={fieldError}
          onFieldChange={handleFieldChange}
          onChangePlace={() => goToStep(1)}
          onSubmit={handleSave}
        />
      )}
    </FormScreen>
  );
};
