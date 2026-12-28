"use client";

import { useState } from 'react';
import { Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CajaService } from '@/services/cajaService';

interface ReverseButtonProps {
  movementId: string;
  token: () => Promise<string>;
  onDone: () => void;
  label?: string;
}

/** Nada se borra: un error se corrige con un movimiento al revés, con su motivo */
export function ReverseButton({ movementId, token, onDone, label = 'Reversar' }: ReverseButtonProps) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (note.trim().length < 3) { setError('Escribe el motivo'); return; }
    setSaving(true);
    setError(null);
    try {
      await CajaService.reverseMovement(await token(), movementId, note.trim());
      setOpen(false);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo reversar');
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1 text-xs font-semibold text-neutral-black-50 underline">
        <Undo2 size={12} /> {label}
      </button>
    );
  }

  return (
    <div className="w-full space-y-1.5 pt-1">
      <input
        autoFocus
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={300}
        placeholder="¿Por qué se reversa?"
        aria-label="Motivo del reverso"
        className="w-full h-10 px-3 rounded-xl border border-neutral-black-20 bg-white text-sm"
      />
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      <div className="flex gap-2">
        <Button size="sm" variant="light-outline" onClick={() => setOpen(false)}>Cancelar</Button>
        <Button size="sm" variant="dark" onClick={save} loading={saving}>Reversar</Button>
      </div>
    </div>
  );
}
