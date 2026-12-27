import type { TextRange } from '@/lib/orderSearch';

/** Texto con los tramos que coinciden con la búsqueda en amarillo */
export function HighlightedText({ text, ranges }: { text: string; ranges?: TextRange[] }) {
  if (!ranges?.length) return <>{text}</>;

  // Varias palabras de la búsqueda pueden caer en el mismo tramo: se unen
  const merged: [number, number][] = [];
  for (const [start, end] of [...ranges].sort((a, b) => a[0] - b[0])) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }

  return (
    <>
      {merged.map(([start, end], i) => (
        <span key={start}>
          {text.slice(i ? merged[i - 1][1] : 0, start)}
          <mark className="rounded bg-accent-yellow-80 text-inherit">{text.slice(start, end)}</mark>
        </span>
      ))}
      {text.slice(merged[merged.length - 1][1])}
    </>
  );
}
