"use client";

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useAdminKitchens } from '@/hooks/admin/useAdminKitchens';
import { ConfigPanel } from '@/components/caja/admin/ConfigPanel';
import { AccountsPanel } from '@/components/caja/admin/AccountsPanel';
import { MethodsPanel } from '@/components/caja/admin/MethodsPanel';
import { ShiftsPanel } from '@/components/caja/admin/ShiftsPanel';

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="rounded-3xl border border-neutral-black-10 bg-white p-4 space-y-3">
    <h2 className="text-base font-bold text-neutral-black-80">{title}</h2>
    {children}
  </section>
);

/** Caja para administradores: valores de cada sede, cuentas, métodos de pago y turnos */
export default function AdminCajaPage() {
  const { user } = useAuth();
  const { kitchens, loading } = useAdminKitchens();
  const [kitchenId, setKitchenId] = useState<string | null>(null);
  // al crear o desactivar una cuenta, la lista de métodos se vuelve a cargar
  const [accountsVersion, setAccountsVersion] = useState(0);

  useEffect(() => {
    if (!kitchenId && kitchens.length) setKitchenId(kitchens.find((k) => k.status === 'active')?.id ?? kitchens[0].id);
  }, [kitchens, kitchenId]);

  const token = useCallback(async () => {
    if (!user) throw new Error('Tu sesión no es válida, recarga la página');
    return user.getIdToken();
  }, [user]);

  const kitchenName = useCallback((id: string) => kitchens.find((k) => k.id === id)?.name ?? id, [kitchens]);

  if (loading || !kitchenId) {
    return <div className="flex justify-center py-16 text-neutral-black-50"><Loader2 className="animate-spin" /></div>;
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold text-neutral-black-80">Caja</h1>
        <div className="flex gap-1.5">
          {kitchens.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => setKitchenId(k.id)}
              className={`min-h-10 px-4 rounded-full border text-sm font-semibold ${k.id === kitchenId ? 'bg-primary-red border-primary-red text-white' : 'bg-white border-neutral-black-20 text-neutral-black-80'}`}
            >
              {k.name}
            </button>
          ))}
        </div>
      </div>

      <Section title={`Turnos de ${kitchenName(kitchenId)}`}>
        <ShiftsPanel kitchenId={kitchenId} kitchenName={kitchenName} token={token} />
      </Section>
      <Section title={`Valores de ${kitchenName(kitchenId)}`}>
        <ConfigPanel kitchenId={kitchenId} token={token} />
      </Section>
      <Section title={`A qué cuenta llega cada método en ${kitchenName(kitchenId)}`}>
        <MethodsPanel kitchenId={kitchenId} token={token} version={accountsVersion} />
      </Section>
      <Section title="Cuentas">
        <AccountsPanel kitchens={kitchens} token={token} onChanged={() => setAccountsVersion((v) => v + 1)} />
      </Section>
    </div>
  );
}
