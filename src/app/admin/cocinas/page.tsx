"use client";

import { ChefHat, Loader2 } from 'lucide-react';
import { useAdminKitchens } from '@/hooks/admin/useAdminKitchens';
import { KitchenAdminCard } from '@/components/admin/KitchenAdminCard';

export default function AdminCocinasPage() {
  const { kitchens, loading, error, setActive } = useAdminKitchens();

  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-lg font-bold text-neutral-black-80 mb-5">Cocinas</h1>

      {loading ? (
        <div className="flex items-center justify-center py-16 gap-3 text-neutral-black-50">
          <Loader2 size={24} className="animate-spin" />
          <p className="text-sm">Cargando cocinas...</p>
        </div>
      ) : error ? (
        <p className="py-16 text-center text-sm text-red-600">{error}</p>
      ) : kitchens.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-neutral-black-50 border border-neutral-black-20 rounded-2xl">
          <ChefHat size={40} className="opacity-30" />
          <p className="text-sm">No hay cocinas registradas</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {kitchens.map((kitchen) => (
            <KitchenAdminCard key={kitchen.id} kitchen={kitchen} onSetActive={setActive} />
          ))}
        </div>
      )}
    </div>
  );
}
