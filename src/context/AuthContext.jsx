import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
  signInWithPopup,
  GoogleAuthProvider,
} from 'firebase/auth';
import {
  doc,
  setDoc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribeProfile = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        // Ensure users/{uid} document exists, auto-provision if missing
        const userDocRef = doc(db, 'users', user.uid);
        try {
          const docSnap = await getDoc(userDocRef);
          if (!docSnap.exists()) {
            const fallbackData = {
              displayName: user.displayName || user.email.split('@')[0],
              email: user.email.toLowerCase(),
              usernameLower: (user.displayName || user.email.split('@')[0]).toLowerCase(),
              status: 'online',
              lastSeen: serverTimestamp(),
              createdAt: serverTimestamp(),
            };
            await setDoc(userDocRef, fallbackData);
            setUserProfile(fallbackData);
          }
        } catch (err) {
          console.warn('Could not check or provision user doc:', err);
        }

        unsubscribeProfile = onSnapshot(
          userDocRef,
          (snapshot) => {
            if (snapshot.exists()) {
              setUserProfile(snapshot.data());
            }
          },
          (error) => {
            console.error('Error listening to user profile:', error);
          }
        );
      } else {
        setCurrentUser(null);
        setUserProfile(null);
        if (unsubscribeProfile) {
          unsubscribeProfile();
          unsubscribeProfile = null;
        }
      }
      setLoading(false);
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  // Sign up a new user and initialize their users/{uid} profile document
  const signup = async (email, password, displayName) => {
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = displayName.trim();
    const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);

    // Update Firebase Auth profile
    if (trimmedName) {
      await updateProfile(cred.user, { displayName: trimmedName });
    }

    // Create user document according to specification
    const userDocRef = doc(db, 'users', cred.user.uid);
    const initialData = {
      displayName: trimmedName || trimmedEmail.split('@')[0],
      email: trimmedEmail,
      usernameLower: (trimmedName || trimmedEmail.split('@')[0]).toLowerCase(),
      status: 'offline',
      lastSeen: serverTimestamp(),
      createdAt: serverTimestamp(),
    };

    await setDoc(userDocRef, initialData);
    setUserProfile(initialData);
    return cred.user;
  };

  // Sign in existing user
  const login = async (email, password) => {
    const trimmedEmail = email.trim().toLowerCase();
    const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
    return cred.user;
  };

  // Sign in with Google Popup
  const loginWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);

    // Ensure users/{uid} document exists in Firestore
    if (cred.user) {
      const userDocRef = doc(db, 'users', cred.user.uid);
      try {
        const docSnap = await getDoc(userDocRef);
        if (!docSnap.exists()) {
          const initialData = {
            displayName: cred.user.displayName || cred.user.email.split('@')[0],
            email: cred.user.email.toLowerCase(),
            usernameLower: (cred.user.displayName || cred.user.email.split('@')[0]).toLowerCase(),
            status: 'online',
            lastSeen: serverTimestamp(),
            createdAt: serverTimestamp(),
          };
          await setDoc(userDocRef, initialData);
          setUserProfile(initialData);
        }
      } catch (err) {
        console.warn('Could not provision Google user doc:', err);
      }
    }
    return cred.user;
  };

  // Sign out user and mark status as offline
  const logout = async () => {
    if (auth.currentUser) {
      try {
        const userDocRef = doc(db, 'users', auth.currentUser.uid);
        await updateDoc(userDocRef, {
          status: 'offline',
          lastSeen: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Could not update status to offline before logout:', err);
      }
    }
    return signOut(auth);
  };

  const value = {
    currentUser,
    userProfile,
    loading,
    signup,
    login,
    loginWithGoogle,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
