import { useCallback, useEffect, useRef, useState } from "react";
import { useLoadScript } from "@react-google-maps/api";
import { canSearch } from "@/lib/addressSteps";

const libraries: "places"[] = ["places"];

const SEARCH_DELAY_MS = 250;
/** Zona donde reparten las cocinas: medio grado alrededor de Pedregal */
const DELIVERY_BOUNDS = { north: 6.8017314, south: 5.8017314, east: -75.0743796, west: -76.0743796 };

export interface AddressSuggestion {
  placeId: string;
  main: string;
  secondary: string;
}

export interface SelectedPlace {
  address: string;
  coordinates: { lat: number; lng: number };
}

type SearchStatus = "idle" | "searching" | "ready" | "empty" | "error";

/**
 * Sugerencias de direcciones de Google para pintarlas en la página. El cuadro que trae Google
 * (`Autocomplete`) flota fuera del modal y con el teclado del celular puede quedar tapado o corrido.
 */
export function useAddressSearch(query: string, enabled: boolean) {
  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY as string,
    libraries,
  });

  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [status, setStatus] = useState<SearchStatus>("idle");
  // Google cobra juntas las búsquedas y la dirección elegida si comparten este token
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | undefined>(undefined);

  const searchable = enabled && canSearch(query);

  useEffect(() => {
    if (!searchable) {
      setSuggestions([]);
      setStatus("idle");
      return;
    }
    if (loadError) {
      setStatus("error");
      return;
    }
    setStatus("searching");
    if (!isLoaded) return;

    let stale = false; // llegó otra letra antes que esta respuesta
    const timer = setTimeout(() => {
      const { AutocompleteService, AutocompleteSessionToken, PlacesServiceStatus } = google.maps.places;
      sessionTokenRef.current ??= new AutocompleteSessionToken();
      void new AutocompleteService()
        .getPlacePredictions(
          {
            input: query.trim(),
            componentRestrictions: { country: "co" },
            locationRestriction: DELIVERY_BOUNDS,
            sessionToken: sessionTokenRef.current,
          },
          (predictions, serviceStatus) => {
            if (stale) return;
            const found = (predictions ?? []).map((prediction) => ({
              placeId: prediction.place_id,
              main: prediction.structured_formatting.main_text,
              secondary: prediction.structured_formatting.secondary_text ?? "",
            }));
            setSuggestions(found);
            if (serviceStatus === PlacesServiceStatus.OK && found.length > 0) setStatus("ready");
            else if (serviceStatus === PlacesServiceStatus.OK || serviceStatus === PlacesServiceStatus.ZERO_RESULTS) setStatus("empty");
            else setStatus("error");
          }
        )
        // El fallo ya llegó por el callback; aquí solo se evita el rechazo sin atender
        ?.catch(() => undefined);
    }, SEARCH_DELAY_MS);

    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, searchable, isLoaded, loadError]);

  /** Dirección completa y coordenadas de una sugerencia, o null si Google no las pudo dar */
  const getPlace = useCallback(
    (placeId: string) =>
      new Promise<SelectedPlace | null>((resolve) => {
        new google.maps.places.PlacesService(document.createElement("div")).getDetails(
          { placeId, fields: ["geometry", "formatted_address"], sessionToken: sessionTokenRef.current },
          (place) => {
            sessionTokenRef.current = undefined; // la sesión de cobro termina al elegir
            const position = place?.geometry?.location;
            resolve(
              position && place.formatted_address
                ? { address: place.formatted_address, coordinates: { lat: position.lat(), lng: position.lng() } }
                : null
            );
          }
        );
      }),
    []
  );

  return { suggestions, status, getPlace };
}
