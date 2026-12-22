import { initializeApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';

/**
 * Configuración de Firebase.
 *
 * Todo viene de variables de entorno (.env.local en desarrollo, Settings →
 * Environment Variables en Vercel). No hay valores de respaldo a propósito: si falta
 * una, el sitio debe fallar de forma clara y no usar en silencio una clave vieja.
 * Next solo sustituye `process.env.NEXT_PUBLIC_X` escrito literal, por eso no se
 * leen con un bucle ni con corchetes.
 */
const required = {
  NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const missing = Object.entries(required)
  .filter(([, value]) => !value)
  .map(([name]) => name);

if (missing.length > 0) {
  throw new Error(
    `Firebase: faltan variables de entorno (${missing.join(', ')}). ` +
      'Defínelas en .env.local o en Vercel (Settings → Environment Variables) y vuelve a compilar.'
  );
}

const firebaseConfig = {
  apiKey: required.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: required.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: required.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: required.NEXT_PUBLIC_FIREBASE_APP_ID,
  // Opcionales: Auth y Firestore no los necesitan (no se usa Analytics ni Storage)
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

/**
 * Inicializar Firebase solo si no hay instancias existentes
 */
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

/**
 * Servicios de Firebase
 */
export const auth = getAuth(app);
export const db = getFirestore(app);

/**
 * Forzar español para los SMS de verificación telefónica (y demás correos/
 * mensajes de Firebase Auth) sin depender del idioma del navegador. Se fija
 * una sola vez aquí para que aplique a todos los flujos de teléfono (login,
 * vincular, cambiar), no solo a la pantalla de login.
 */
auth.languageCode = 'es';

/**
 * Configurar emuladores para desarrollo local si es necesario
 */
if (process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true') {

  //miramos si estamos en que url estamos , pues  esa misma vamos a usar para el emulador de auth
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';

  connectAuthEmulator(auth, `http://${hostname}:9099`);
  connectFirestoreEmulator(db, hostname, 8080);
  console.log('Firebase emulators connected');
}

export default app;