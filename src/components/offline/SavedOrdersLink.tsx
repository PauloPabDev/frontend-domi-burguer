"use client";

import { useEffect, useState } from 'react';
import { ArrowRight, WifiOff } from 'lucide-react';
import { isExpired } from '@/lib/offlineBoard';
import { readSavedMark, type SavedMark } from '@/lib/offlineStore';
import { useOnLine } from '@/hooks/offline/useOnLine';
import { hasInternet } from '@/utils/hasInternet';
import { cn } from '@/lib/utils';

/**
 * El icono de la app abre el inicio de clientes. Si un trabajador la abre sin internet, este botón lo
 * lleva a sus órdenes guardadas. A quien no tenga órdenes guardadas en este equipo no le aparece.
 */
export function SavedOrdersLink({ className }: { className?: string }) {
  const onLine = useOnLine();
  const [mark, setMark] = useState<SavedMark | null>(null);

  useEffect(() => {
    let cancelled = false;
    const saved = readSavedMark();
    if (!saved?.path || !saved.syncedAt || isExpired(saved.syncedAt)) {
      setMark(null);
      return;
    }
    void hasInternet().then((ok) => { if (!cancelled) setMark(ok ? null : saved); });
    return () => { cancelled = true; };
  }, [onLine]);

  if (!mark) return null;
  return (
    // <a> y no <Link>: sin internet la página completa sale del service worker; la navegación interna no
    <a
      href={mark.path}
      className={cn(
        'flex min-h-12 items-center justify-center gap-2 rounded-full bg-slate-700 px-5 text-sm font-bold text-white shadow-lg',
        className,
      )}
    >
      <WifiOff size={18} aria-hidden="true" />
      Sin internet · Ver mis órdenes guardadas
      <ArrowRight size={18} aria-hidden="true" />
    </a>
  );
}
