"use client";

import { useWorkerAccess } from '@/hooks/offline/useWorkerAccess';
import { SocketProvider } from '@/contexts/SocketContext';
import { CourierNavbar } from '@/components/courier/CourierNavbar';
import { DomiciliarioSkeleton } from './DomiciliarioSkeleton';

const COURIER_ROLES = ['courier'];

export default function DomiciliarioLayout({ children }: { children: React.ReactNode }) {
  const access = useWorkerAccess(COURIER_ROLES);

  if (access === 'loading') {
    return <DomiciliarioSkeleton />;
  }

  if (access === 'denied') return null;

  return (
    <SocketProvider role="courier">
      <CourierNavbar />
      <main className="max-w-screen-xl mx-auto px-4 lg:px-6 mt-4 h-[calc(100dvh-1rem-6rem)] md:mt-[110px] md:h-[calc(100dvh-110px)] overflow-hidden">{children}</main>
    </SocketProvider>
  );
}
