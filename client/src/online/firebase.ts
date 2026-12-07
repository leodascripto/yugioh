import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, signInAnonymously, type User } from 'firebase/auth';
import { getDatabase, type Database } from 'firebase/database';

/**
 * Firebase for online duels: anonymous sign-in plus the Realtime Database.
 * The web config is public by design (Firebase protects data with the
 * database rules in database.rules.json), but it still comes from the
 * environment (VITE_FIREBASE_*), never from the source code.
 */
export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  databaseURL: string;
  projectId: string;
  appId: string;
}

// Literal import.meta.env so Vite replaces it at build time.
const env: Record<string, string | undefined> = import.meta.env ?? {};

export const readFirebaseConfig = (source: Record<string, string | undefined> = env): FirebaseWebConfig | null => {
  const config: FirebaseWebConfig = {
    apiKey: source.VITE_FIREBASE_API_KEY?.trim() ?? '',
    authDomain: source.VITE_FIREBASE_AUTH_DOMAIN?.trim() ?? '',
    databaseURL: source.VITE_FIREBASE_DATABASE_URL?.trim() ?? '',
    projectId: source.VITE_FIREBASE_PROJECT_ID?.trim() ?? '',
    appId: source.VITE_FIREBASE_APP_ID?.trim() ?? '',
  };
  const complete = Object.values(config).every(Boolean);
  // Only HTTPS Firebase database hosts are accepted.
  const validUrl = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(firebaseio\.com|firebasedatabase\.app)\/?$/i.test(config.databaseURL);
  return complete && validUrl ? config : null;
};

export const isFirebaseConfigured = (): boolean => readFirebaseConfig() !== null;

let app: FirebaseApp | null = null;

const firebaseApp = (): FirebaseApp => {
  if (app) return app;
  const config = readFirebaseConfig();
  if (!config) throw new Error('Firebase não configurado (VITE_FIREBASE_* no .env.local).');
  app = initializeApp(config);
  return app;
};

export const onlineDatabase = (): Database => getDatabase(firebaseApp());

/** Signs in anonymously once per browser; the uid identifies the player in a room. */
export const ensureOnlineUser = async (): Promise<User> => {
  const auth = getAuth(firebaseApp());
  if (auth.currentUser) return auth.currentUser;
  const { user } = await signInAnonymously(auth);
  return user;
};
