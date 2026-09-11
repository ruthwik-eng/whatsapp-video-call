import { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { declineCall } from '../lib/signaling';

/**
 * useIncomingCall hook:
 * Listens for incoming calls directed to currentUser where status is "ringing".
 */
export function useIncomingCall(currentUser) {
  const [incomingCall, setIncomingCall] = useState(null);

  useEffect(() => {
    if (!currentUser?.uid) {
      setIncomingCall(null);
      return;
    }

    const callsQuery = query(
      collection(db, 'calls'),
      where('calleeId', '==', currentUser.uid),
      where('status', '==', 'ringing')
    );

    const unsubscribe = onSnapshot(
      callsQuery,
      (snapshot) => {
        if (!snapshot.empty) {
          const docSnap = snapshot.docs[0];
          setIncomingCall({ id: docSnap.id, ...docSnap.data() });
        } else {
          setIncomingCall(null);
        }
      },
      (error) => {
        console.error('Error listening for incoming calls:', error);
      }
    );

    return () => unsubscribe();
  }, [currentUser?.uid]);

  const handleDecline = async () => {
    if (incomingCall) {
      await declineCall(incomingCall.id);
      setIncomingCall(null);
    }
  };

  return {
    incomingCall,
    declineCall: handleDecline,
  };
}
