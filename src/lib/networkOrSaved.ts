/** Con señal mala una petición puede quedarse colgada un minuto: a los 4 s se sigue con lo guardado */
export const SAVED_AFTER_MS = 4000;

/**
 * Pide un dato por la red y, si falla o tarda demasiado, entrega el que está guardado en el equipo.
 * Si la red contesta después, `onValue` se llama otra vez con el dato nuevo.
 * `isDenied` distingue «el servidor dijo que no» de «no hubo red»: con un no, lo guardado no vale.
 */
export async function networkOrSaved<T>({
  network,
  saved,
  onValue,
  isDenied = () => false,
  waitMs = SAVED_AFTER_MS,
}: {
  network: () => Promise<T>;
  saved: () => Promise<T | null | undefined>;
  onValue: (value: T, source: 'network' | 'saved') => void;
  isDenied?: (error: unknown) => boolean;
  waitMs?: number;
}): Promise<void> {
  let settled = false;
  let delivered = false;

  const deliverSaved = async () => {
    const value = await saved();
    if (value == null || settled || delivered) return delivered;
    delivered = true;
    onValue(value, 'saved');
    return true;
  };

  const timer = setTimeout(() => void deliverSaved(), waitMs);
  try {
    const value = await network();
    settled = true;
    onValue(value, 'network');
  } catch (error) {
    if (isDenied(error) || !(await deliverSaved())) throw error;
  } finally {
    clearTimeout(timer);
  }
}
