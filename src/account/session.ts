import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { firebaseConfig } from './firebaseConfig';

export const firebaseApp = firebaseConfig ? initializeApp(firebaseConfig) : undefined;
export const auth = firebaseApp ? getAuth(firebaseApp) : undefined;

if (auth && import.meta.env.DEV && import.meta.env.VITE_FIREBASE_USE_EMULATORS === 'true') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9199', { disableWarnings: true });
}
