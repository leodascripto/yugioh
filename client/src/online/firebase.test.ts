import { describe, expect, it } from 'vitest';
import { readFirebaseConfig } from './firebase';

const full = {
  VITE_FIREBASE_API_KEY: 'key',
  VITE_FIREBASE_AUTH_DOMAIN: 'demo.firebaseapp.com',
  VITE_FIREBASE_DATABASE_URL: 'https://demo-default-rtdb.firebaseio.com',
  VITE_FIREBASE_PROJECT_ID: 'demo',
  VITE_FIREBASE_APP_ID: '1:1:web:1',
};

describe('readFirebaseConfig', () => {
  it('reads a complete config', () => {
    // Arrange / Act
    const config = readFirebaseConfig(full);
    // Assert
    expect(config?.databaseURL).toBe(full.VITE_FIREBASE_DATABASE_URL);
  });

  it('accepts regional database hosts', () => {
    const config = readFirebaseConfig({ ...full, VITE_FIREBASE_DATABASE_URL: 'https://demo-default-rtdb.southamerica-east1.firebasedatabase.app' });
    expect(config).not.toBeNull();
  });

  it('is off while the database URL is missing', () => {
    expect(readFirebaseConfig({ ...full, VITE_FIREBASE_DATABASE_URL: '' })).toBeNull();
  });

  it('refuses a database URL that is not an HTTPS Firebase host', () => {
    expect(readFirebaseConfig({ ...full, VITE_FIREBASE_DATABASE_URL: 'http://demo.firebaseio.com' })).toBeNull();
    expect(readFirebaseConfig({ ...full, VITE_FIREBASE_DATABASE_URL: 'https://evil.example.com' })).toBeNull();
  });
});
