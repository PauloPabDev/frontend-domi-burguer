import type { PropertyType } from "../types/address";

/** Con menos letras Google devuelve sitios que no tienen que ver, y cada búsqueda se cobra */
export const MIN_SEARCH_LENGTH = 3;

export const PLACE_TYPES: { value: PropertyType; label: string; doorLabel: string; doorHint: string }[] = [
  // La API exige este dato también en una casa
  { value: "house", label: "Casa", doorLabel: "Piso o interior", doorHint: "Si es toda la casa, escribe «casa»" },
  { value: "building", label: "Edificio", doorLabel: "Torre y apartamento", doorHint: "Ej: Torre 2, apto 301" },
  { value: "urbanization", label: "Urbanización", doorLabel: "Unidad, torre y apartamento", doorHint: "Ej: Los Pinos, torre 1, apto 502" },
  { value: "office", label: "Oficina", doorLabel: "Edificio, piso y oficina", doorHint: "Ej: Edificio Centro, oficina 804" },
  { value: "hotel", label: "Hotel", doorLabel: "Hotel y habitación", doorHint: "Ej: Hotel Central, hab. 210" },
];

export const canSearch = (text: string) => text.trim().length >= MIN_SEARCH_LENGTH;

/** Sin elegirla de la lista no hay coordenadas, y sin coordenadas no se puede calcular el envío */
export function getPlaceError(address: string, coordinates: { lat: number; lng: number } | null): string | null {
  if (coordinates) return null;
  return canSearch(address)
    ? "Elige tu dirección de la lista, para calcular el envío."
    : "Escribe tu dirección y elígela de la lista.";
}

export function getDoorError(floor: string): string | null {
  return floor.trim() ? null : "Escribe este dato para que el domiciliario te encuentre.";
}
