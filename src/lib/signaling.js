import {
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { createPeerConnection, stopMediaStream, applySenderBitrate } from './webrtc';
import { sendCallPushNotification } from './pushNotifications';


/**
 * Caller starts a new video call.
 */
export async function startCall({
  callerUser,
  calleeUid,
  calleeName,
  localStream,
  onRemoteStream,
  onStatusChange,
}) {
  // Verify that callee user document exists
  const calleeDocSnap = await getDoc(doc(db, 'users', calleeUid));
  if (!calleeDocSnap.exists()) {
    throw new Error('Contact user document does not exist.');
  }

  const pc = createPeerConnection();
  const remoteStream = new MediaStream();

  // Attach local media tracks
  if (localStream) {
    localStream.getTracks().forEach((track) => {
      pc.addTrack(track, localStream);
    });
  }

  // Receive remote tracks with native WebRTC stream binding
  pc.ontrack = (event) => {
    console.log('Caller received remote track:', event.track.kind);
    const nativeStream = event.streams && event.streams[0] ? event.streams[0] : null;
    if (nativeStream) {
      if (onRemoteStream) onRemoteStream(nativeStream);
    } else {
      if (!remoteStream.getTracks().some((t) => t.id === event.track.id)) {
        remoteStream.addTrack(event.track);
      }
      if (onRemoteStream) onRemoteStream(remoteStream);
    }
  };

  // Monitor WebRTC connection states
  pc.oniceconnectionstatechange = () => {
    console.log('Caller ICE state:', pc.iceConnectionState);
    if (pc.iceConnectionState === 'failed') {
      if (onStatusChange) onStatusChange('peer_disconnected');
    }
  };
  pc.onconnectionstatechange = () => {
    console.log('Caller connection state:', pc.connectionState);
    if (pc.connectionState === 'connected') {
      applySenderBitrate(pc, 3500000);
    } else if (pc.connectionState === 'failed') {
      if (onStatusChange) onStatusChange('peer_disconnected');
    }
  };

  // Generate reference for calls/{callId}
  const callDocRef = doc(collection(db, 'calls'));
  const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
  const answerCandidatesCol = collection(callDocRef, 'answerCandidates');

  // Push local ICE candidates into offerCandidates subcollection
  pc.onicecandidate = (event) => {
    if (event.candidate) {
      addDoc(offerCandidatesCol, event.candidate.toJSON()).catch((err) =>
        console.warn('Error saving offer candidate:', err)
      );
    }
  };

  // Create and set local SDP Offer
  const offerDescription = await pc.createOffer();
  await pc.setLocalDescription(offerDescription);
  applySenderBitrate(pc, 3500000);

  const offer = {
    sdp: offerDescription.sdp,
    type: offerDescription.type,
  };

  // Write call document
  await setDoc(callDocRef, {
    callerId: callerUser.uid,
    callerName: callerUser.displayName || callerUser.email,
    calleeId: calleeUid,
    calleeName: calleeName || 'Contact',
    status: 'ringing',
    offer,
    answer: null,
    createdAt: serverTimestamp(),
  });

  // Dispatch background Web Push notification so callee device rings even if browser is closed
  sendCallPushNotification({
    calleeUid,
    callId: callDocRef.id,
    callerName: callerUser.displayName || callerUser.email || 'Someone',
  });

  let unsubscribeCall = null;
  let unsubscribeAnswerCandidates = null;
  let isRemoteDescriptionSet = false;
  const queuedAnswerCandidates = [];

  // Listen for answer and status updates on call document
  unsubscribeCall = onSnapshot(callDocRef, async (snapshot) => {
    if (!snapshot.exists()) {
      if (onStatusChange) onStatusChange('ended');
      return;
    }

    const data = snapshot.data();

    if (onStatusChange && data.status) {
      onStatusChange(data.status);
    }

    // When callee answers, set remote description and drain queued candidates
    if (!pc.currentRemoteDescription && data.answer) {
      const answerDescription = new RTCSessionDescription(data.answer);
      await pc.setRemoteDescription(answerDescription);
      isRemoteDescriptionSet = true;
      applySenderBitrate(pc, 3500000);

      while (queuedAnswerCandidates.length > 0) {
        const candidate = queuedAnswerCandidates.shift();
        await pc.addIceCandidate(candidate).catch((err) =>
          console.warn('Error adding queued answer candidate:', err)
        );
      }
    }
  });

  // Listen for remote ICE candidates from callee with race-condition queue
  unsubscribeAnswerCandidates = onSnapshot(answerCandidatesCol, (snapshot) => {
    snapshot.docChanges().forEach((change) => {
      if (change.type === 'added') {
        const candidate = new RTCIceCandidate(change.doc.data());
        if (isRemoteDescriptionSet && pc.currentRemoteDescription) {
          pc.addIceCandidate(candidate).catch((err) =>
            console.warn('Error adding answer candidate:', err)
          );
        } else {
          queuedAnswerCandidates.push(candidate);
        }
      }
    });
  });

  const cleanup = async () => {
    if (unsubscribeCall) unsubscribeCall();
    if (unsubscribeAnswerCandidates) unsubscribeAnswerCandidates();
    pc.close();
    stopMediaStream(localStream);
  };

  return {
    callId: callDocRef.id,
    pc,
    cleanup,
  };
}

/**
 * Callee answers an incoming video call.
 */
export async function answerCall({
  callId,
  localStream,
  onRemoteStream,
  onStatusChange,
}) {
  const callDocRef = doc(db, 'calls', callId);

  // Fetch offer
  const callSnapshot = await getDoc(callDocRef);
  if (!callSnapshot.exists()) {
    throw new Error('Call document not found or expired.');
  }

  const pc = createPeerConnection();
  const remoteStream = new MediaStream();

  // Attach local media tracks
  if (localStream) {
    localStream.getTracks().forEach((track) => {
      pc.addTrack(track, localStream);
    });
  }

  // Receive remote tracks with native WebRTC stream binding
  pc.ontrack = (event) => {
    console.log('Callee received remote track:', event.track.kind);
    const nativeStream = event.streams && event.streams[0] ? event.streams[0] : null;
    if (nativeStream) {
      if (onRemoteStream) onRemoteStream(nativeStream);
    } else {
      if (!remoteStream.getTracks().some((t) => t.id === event.track.id)) {
        remoteStream.addTrack(event.track);
      }
      if (onRemoteStream) onRemoteStream(remoteStream);
    }
  };

  // Monitor WebRTC connection states
  pc.oniceconnectionstatechange = () => {
    console.log('Callee ICE state:', pc.iceConnectionState);
    if (pc.iceConnectionState === 'failed') {
      if (onStatusChange) onStatusChange('peer_disconnected');
    }
  };
  pc.onconnectionstatechange = () => {
    console.log('Callee connection state:', pc.connectionState);
    if (pc.connectionState === 'connected') {
      applySenderBitrate(pc, 3500000);
    } else if (pc.connectionState === 'failed') {
      if (onStatusChange) onStatusChange('peer_disconnected');
    }
  };

  const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
  const answerCandidatesCol = collection(callDocRef, 'answerCandidates');

  // Push local ICE candidates into answerCandidates subcollection
  pc.onicecandidate = (event) => {
    if (event.candidate) {
      addDoc(answerCandidatesCol, event.candidate.toJSON()).catch((err) =>
        console.warn('Error saving answer candidate:', err)
      );
    }
  };

  let isRemoteDescriptionSet = false;
  const queuedOfferCandidates = [];

  const callData = callSnapshot.data();
  const offerDescription = callData.offer;
  await pc.setRemoteDescription(new RTCSessionDescription(offerDescription));
  isRemoteDescriptionSet = true;

  // Generate local answer
  const answerDescription = await pc.createAnswer();
  await pc.setLocalDescription(answerDescription);
  applySenderBitrate(pc, 3500000);

  const answer = {
    type: answerDescription.type,
    sdp: answerDescription.sdp,
  };

  // Update call document with answer and accepted status
  await updateDoc(callDocRef, {
    answer,
    status: 'accepted',
  });

  let unsubscribeCall = null;
  let unsubscribeOfferCandidates = null;

  // Listen for status changes
  unsubscribeCall = onSnapshot(callDocRef, (snapshot) => {
    if (!snapshot.exists()) {
      if (onStatusChange) onStatusChange('ended');
      return;
    }
    const data = snapshot.data();
    if (onStatusChange && data.status) {
      onStatusChange(data.status);
    }
  });

  // Listen for offer ICE candidates with candidate queuing safety
  unsubscribeOfferCandidates = onSnapshot(offerCandidatesCol, (snapshot) => {
    snapshot.docChanges().forEach((change) => {
      if (change.type === 'added') {
        const candidate = new RTCIceCandidate(change.doc.data());
        if (isRemoteDescriptionSet && pc.currentRemoteDescription) {
          pc.addIceCandidate(candidate).catch((err) =>
            console.warn('Error adding offer candidate:', err)
          );
        } else {
          queuedOfferCandidates.push(candidate);
        }
      }
    });
  });

  const cleanup = async () => {
    if (unsubscribeCall) unsubscribeCall();
    if (unsubscribeOfferCandidates) unsubscribeOfferCandidates();
    pc.close();
    stopMediaStream(localStream);
  };

  return {
    callId,
    pc,
    cleanup,
  };
}

/**
 * Declines an incoming call.
 */
export async function declineCall(callId) {
  try {
    const callDocRef = doc(db, 'calls', callId);
    await updateDoc(callDocRef, { status: 'declined' });
  } catch (err) {
    console.warn('Error declining call:', err);
  }
}

/**
 * Marks call ended and triggers deletion of document and subcollections.
 */
export async function endCall(callId) {
  try {
    const callDocRef = doc(db, 'calls', callId);
    await updateDoc(callDocRef, { status: 'ended' });
    // Trigger cleanup with slight delay so peer gets notified of 'ended' state
    setTimeout(() => {
      deleteCallAndSubcollections(callId);
    }, 1200);
  } catch (err) {
    console.warn('Error ending call:', err);
  }
}

/**
 * Purges calls/{callId} along with offerCandidates and answerCandidates subcollections
 * Ensures Firestore doesn't accumulate stale signaling records.
 */
export async function deleteCallAndSubcollections(callId) {
  if (!callId) return;
  try {
    const callDocRef = doc(db, 'calls', callId);

    // Fetch and delete offerCandidates
    const offerCandidatesCol = collection(callDocRef, 'offerCandidates');
    const offerSnaps = await getDocs(offerCandidatesCol);
    const deleteOffers = offerSnaps.docs.map((d) => deleteDoc(d.ref));

    // Fetch and delete answerCandidates
    const answerCandidatesCol = collection(callDocRef, 'answerCandidates');
    const answerSnaps = await getDocs(answerCandidatesCol);
    const deleteAnswers = answerSnaps.docs.map((d) => deleteDoc(d.ref));

    await Promise.allSettled([...deleteOffers, ...deleteAnswers]);

    // Delete root call document
    await deleteDoc(callDocRef);
  } catch (err) {
    console.warn('Error purging call document and subcollections:', err);
  }
}
