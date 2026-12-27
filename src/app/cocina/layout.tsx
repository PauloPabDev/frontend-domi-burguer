"use client";

import { usePathname } from 'next/navigation';
import { useWorkerAccess } from '@/hooks/offline/useWorkerAccess';
import { SocketProvider } from '@/contexts/SocketContext';
import { KitchenNavbar } from '@/components/cocina/KitchenNavbar';
import { useKitchenSelector } from '@/hooks/kitchen/useKitchenSelector';
import { cn } from '@/lib/utils';

const COOK_ROLES = ['cook', 'admin'];

function KitchenLayoutInner({ children }: { children: React.ReactNode }) {
  const { kitchens, selectedKitchenId, selectedKitchen, selectKitchen } = useKitchenSelector();
  // En el panel de órdenes el nav va colapsado en un botón flotante, no reserva espacio arriba
  const navCollapsed = usePathname() === '/cocina';

  return (
    <SocketProvider role="cook" kitchenId={selectedKitchenId}>
      <KitchenNavbar
        kitchens={kitchens}
        selectedKitchen={selectedKitchen}
        onKitchenChange={selectKitchen}
      />
      <main className={cn('w-full px-4', navCollapsed ? 'mt-4 pb-24' : 'mt-[100px] pb-28 md:pb-6')}>
        {children}
      </main>
    </SocketProvider>
  );
}

export default function CocinaLayout({ children }: { children: React.ReactNode }) {
  const access = useWorkerAccess(COOK_ROLES);

  if (access === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-primary-red border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (access === 'denied') return null;

  return <KitchenLayoutInner>{children}</KitchenLayoutInner>;
}
