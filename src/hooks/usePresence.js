import { useEffect } from 'react';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';

/**
 * usePresence hook:
 * Maintains live online/offline presence in Firestore users/{uid}:
 * 1. Sets status: "online" and lastSeen on mount and window focus.
 * 2. Runs a 45-second heartbeat updating lastSeen.
 * 3. Sets status: "offline" on beforeunload and component unmount.
 */
export function usePresence(currentUser) {
  useEffect(() => {
    if (!currentUser?.uid) return;

    const userDocRef = doc(db, 'users', currentUser.uid);

    const setOnline = async () => {
      try {
        await updateDoc(userDocRef, {
          status: 'online',
          lastSeen: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Failed to set online status:', err);
      }
    };

    const setOffline = async () => {
      try {
        await updateDoc(userDocRef, {
          status: 'offline',
          lastSeen: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Failed to set offline status:', err);
      }
    };

    // Mark online immediately
    setOnline();

    // Heartbeat every 45 seconds to keep presence fresh
    const heartbeatInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        updateDoc(userDocRef, {
          lastSeen: serverTimestamp(),
        }).catch((err) => console.warn('Heartbeat error:', err));
      }
    }, 45000);

    const handleFocus = () => {
      setOnline();
    };

    const handleBeforeUnload = () => {
      // Best-effort offline update on tab close / navigation
      setOffline();
    };

    window.addEventListener('focus', handleFocus);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      clearInterval(heartbeatInterval);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      setOffline();
    };
  }, [currentUser?.uid]);
}

/**
 * Helper to determine if a contact is truly online:
 * Checks both status === 'online' and that lastSeen is within the last 2 minutes
 * (to guard against ungraceful disconnects like power loss or crashes).
 */
export function isContactOnline(userDoc) {
  if (!userDoc || userDoc.status !== 'online') return false;
  if (!userDoc.lastSeen) return true; // Just marked online

  const lastSeenDate = userDoc.lastSeen.toDate ? userDoc.lastSeen.toDate() : new Date(userDoc.lastSeen);
  const now = new Date();
  const diffMs = now.getTime() - lastSeenDate.getTime();
  // Within 2.5 minutes (heartbeat is 45s)
  return diffMs < 150000;
}
