'use client';

import React, { useCallback, useContext, useEffect, useState, createContext } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  AnonymousAuthDisabledError,
  auth,
  signInAsGuest,
  signInWithGoogle,
  signOutUser,
} from '@/lib/firebase';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  anonymousDisabled: boolean;
  ensureAuthenticated: () => Promise<User>;
  loginWithGoogle: () => Promise<User>;
  logout: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  authReady: false,
  anonymousDisabled: false,
  ensureAuthenticated: async () => {
    throw new Error('FirebaseProvider not mounted');
  },
  loginWithGoogle: async () => {
    throw new Error('FirebaseProvider not mounted');
  },
  logout: async () => {},
});

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [anonymousDisabled, setAnonymousDisabled] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const ensureAuthenticated = useCallback(async (): Promise<User> => {
    if (auth.currentUser) return auth.currentUser;
    try {
      const guest = await signInAsGuest();
      setAnonymousDisabled(false);
      return guest;
    } catch (err) {
      if (err instanceof AnonymousAuthDisabledError) {
        setAnonymousDisabled(true);
      }
      throw err;
    }
  }, []);

  const loginWithGoogle = useCallback(async (): Promise<User> => {
    const googleUser = await signInWithGoogle();
    setAnonymousDisabled(false);
    return googleUser;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    await signOutUser();
  }, []);

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        anonymousDisabled,
        ensureAuthenticated,
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase() {
  return useContext(FirebaseContext);
}
