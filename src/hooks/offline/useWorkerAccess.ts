import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { useUserProfile } from '@/hooks/useUserProfile';

/**
 * Quién puede entrar a un panel de trabajo. Sin internet valen la sesión y el perfil guardados en el
 * equipo, para que la app abra igual.
 */
export function useWorkerAccess(roles: string[]): 'loading' | 'allowed' | 'denied' {
  const { user, savedUid, loading: authLoading } = useAuth();
  const { userProfile, loading: profileLoading } = useUserProfile();
  const router = useRouter();

  const loading = (authLoading && !savedUid) || profileLoading;
  const hasSession = !!user || !!savedUid;
  const hasRole = !userProfile || roles.some((role) => userProfile.roles?.includes(role));

  useEffect(() => {
    if (loading) return;
    if (!hasSession) router.replace('/login');
    else if (!hasRole) router.replace('/');
  }, [loading, hasSession, hasRole, router]);

  if (loading) return 'loading';
  return hasSession && hasRole ? 'allowed' : 'denied';
}
