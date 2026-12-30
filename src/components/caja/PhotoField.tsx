"use client";

import { useRef, useState } from 'react';
import { Camera, Check, Loader2 } from 'lucide-react';
import { compressImage } from '@/utils/imageCompress';

interface PhotoFieldProps {
  photo: Blob | null;
  onChange: (photo: Blob | null) => void;
  label?: string;
}

/** Foto opcional del soporte (recibo, comprobante). Se comprime antes de subir */
export function PhotoField({ photo, onChange, label = 'Foto del soporte (opcional)' }: PhotoFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onChange((await compressImage(file)).photo);
    } catch {
      setError('No se pudo leer la foto, intenta con otra');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="space-y-1">
      <input ref={input} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      <button
        type="button"
        onClick={() => (photo ? onChange(null) : input.current?.click())}
        className="w-full min-h-14 rounded-xl border-2 border-dashed border-neutral-black-20 bg-white px-3 text-sm font-semibold text-neutral-black-80 flex items-center justify-center gap-2"
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : photo ? <Check size={16} className="text-green-600" /> : <Camera size={16} />}
        {photo ? 'Foto agregada · tocar para quitarla' : label}
      </button>
      {error && <p className="text-[11px] text-red-700">{error}</p>}
    </div>
  );
}
