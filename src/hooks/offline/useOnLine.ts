import { useSyncExternalStore } from 'react';

const subscribe = (onChange: () => void) => {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
};

/** false = el equipo no tiene red. true no asegura que haya internet: para eso está hasInternet(). */
export const useOnLine = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
