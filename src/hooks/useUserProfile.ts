import { useState, useEffect, useRef } from 'react';
import { UserProfile } from '@/types/user';
import { UserService } from '@/services/userService';
import { useAuth } from '@/contexts/AuthContext';
import { useRetryTick } from '@/hooks/offline/useRetryTick';
import { loadWorker, saveWorker } from '@/lib/offlineStore';
import { networkOrSaved } from '@/lib/networkOrSaved';
import { isAccessDenied } from '@/utils/httpError';

export const useUserProfile = () => {
  const { user, savedUid } = useAuth();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Lo que se ve es el perfil guardado en el equipo: al volver el internet se pide el real
  const [stale, setStale] = useState(false);
  const retryTick = useRetryTick(stale, { onlyOnline: true });

  // De quién es el perfil que ya se ve: volver a pedirlo no puede tapar la página con el esqueleto
  const loadedFor = useRef<string | null>(null);

  const fetchUserProfile = async ({ quiet = false } = {}) => {
    if (!user) {
      const saved = savedUid ? await loadWorker(savedUid) : null;
      setUserProfile(saved?.profile ?? null);
      loadedFor.current = saved?.profile ? saved.uid : null;
      setLoading(false);
      return;
    }

    try {
      if (!quiet || loadedFor.current !== user.uid) setLoading(true);
      setError(null);

      await networkOrSaved<UserProfile>({
        network: async () => (await UserService.getCurrentUser(await user.getIdToken())).body,
        saved: async () => (await loadWorker(user.uid))?.profile,
        isDenied: isAccessDenied,
        onValue: (profile, source) => {
          setUserProfile(profile);
          loadedFor.current = user.uid;
          setStale(source === 'saved');
          setLoading(false);
          if (source === 'network') void saveWorker(user.uid, { profile });
        },
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Error al cargar el perfil';
      setError(errorMessage);
      console.error('Error fetching user profile:', err);
    } finally {
      setLoading(false);
    }
  };

  const refreshProfile = () => {
    fetchUserProfile();
  };

  useEffect(() => {
    fetchUserProfile({ quiet: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, savedUid, retryTick]);

  return {
    userProfile,
    loading,
    error,
    refreshProfile,
    refetch: refreshProfile
  };
};
