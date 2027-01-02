import type { WorkerKitchen } from '@/types/worker';
import type { MapMarker } from './MultiMarkerMap';

/** Pines de las cocinas que ya tienen coordenadas (ver useKitchenCoordinates) */
export const kitchenMarkers = (
  kitchens: WorkerKitchen[],
  coords: Map<string, MapMarker['position']>,
): MapMarker[] =>
  kitchens.flatMap((k) => {
    const position = coords.get(k.id);
    return position ? [{ id: `kitchen-${k.id}`, position, label: k.name, type: 'kitchen' as const }] : [];
  });
