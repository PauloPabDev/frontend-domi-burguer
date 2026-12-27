// Textos de «Última actualización». La fecha va siempre: pasada la medianoche, la hora sola confunde.

export function formatSyncTime(at: number, now = Date.now(), timeZone?: string): { exact: string; ago: string } {
  const exact = new Date(at).toLocaleString('es-CO', {
    weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone,
  });
  const minutes = Math.max(0, Math.floor((now - at) / 60_000));
  if (minutes < 1) return { exact, ago: 'hace menos de un minuto' };
  if (minutes < 60) return { exact, ago: `hace ${minutes} min` };
  const hours = Math.floor(minutes / 60);
  return { exact, ago: minutes % 60 ? `hace ${hours} h ${minutes % 60} min` : `hace ${hours} h` };
}
