import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.apiKey !== 'undefined' &&
  firebaseConfig.projectId
);

let app = null;
let auth = null;
let db = null;

if (isFirebaseConfigured) {
  app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
  auth = getAuth(app);
  db = getFirestore(app);
} else {
  console.warn(
    'Firebase environment variables are missing! Set VITE_FIREBASE_* in your Vercel project settings.'
  );
  try {
    app = initializeApp({
      apiKey: 'AIzaSyFakeKeyForMissingEnvironmentVariables',
      projectId: 'missing-project',
      authDomain: 'missing-project.firebaseapp.com',
      appId: '1:123456789:web:abcdef',
    }, 'fallback-app');
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (e) {
    console.warn('Fallback init:', e);
  }
}

export { auth, db };
export default app;

