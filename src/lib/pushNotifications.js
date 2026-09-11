import { doc, setDoc, deleteDoc, collection, getDocs } from 'firebase/firestore';
import { db } from './firebase';

const VAPID_PUBLIC_KEY =
  import.meta.env.VITE_VAPID_PUBLIC_KEY ||
  'BNfkmmfbUpL_v1_S3algTCF-_6WK8x8MeUVr8rZTx_IcX6S-D_BorEctwO9x1_RoNhrOAEpv0sJilhYnebBR5f4';

/**
 * Converts a base64 string to a Uint8Array for VAPID applicationServerKey
 */
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Checks if Web Push is supported by the current browser
 */
export function isPushNotificationSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/**
 * Returns the current notification permission state ('granted', 'denied', or 'default')
 */
export function getNotificationPermission() {
  if (!isPushNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

/**
 * Registers the background service worker and subscribes the user to Web Push
 */
export async function subscribeToPushNotifications(uid) {
  if (!isPushNotificationSupported() || !uid) return null;

  try {
    // 1. Request user permission
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      console.info('Notification permission was not granted:', permission);
      return null;
    }

    // 2. Register Service Worker
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/',
    });
    await navigator.serviceWorker.ready;

    // 3. Get existing or create new push subscription
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const convertedKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedKey,
      });
    }

    const subJson = subscription.toJSON();

    // 4. Create an endpoint hash as a stable document ID in Firestore
    const endpointHash = btoa(subJson.endpoint).slice(-24).replace(/[/+=]/g, '_');
    const subRef = doc(db, 'users', uid, 'pushSubscriptions', endpointHash);

    await setDoc(subRef, {
      subscription: subJson,
      userAgent: navigator.userAgent,
      updatedAt: Date.now(),
    });

    console.log('Web Push subscription successfully registered for background ringing');
    return subscription;
  } catch (err) {
    console.warn('Failed to subscribe to Web Push:', err);
    return null;
  }
}

/**
 * Dispatches a push notification to wake up the callee's device even when the browser is closed
 */
export async function sendCallPushNotification({ calleeUid, callId, callerName }) {
  if (!calleeUid || !callId) return;

  try {
    // 1. Fetch callee's active push subscriptions from Firestore
    const subsRef = collection(db, 'users', calleeUid, 'pushSubscriptions');
    const snap = await getDocs(subsRef);
    const subscriptions = [];
    snap.forEach((d) => {
      const data = d.data();
      if (data && data.subscription) {
        subscriptions.push(data.subscription);
      }
    });

    if (subscriptions.length === 0) {
      console.info('Callee has no push subscriptions registered.');
      return;
    }

    // 2. Dispatch to serverless function
    const response = await fetch('/api/notify-call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        subscriptions,
        calleeUid,
        callId,
        callerName: callerName || 'Someone',
      }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      console.warn('Call push notification dispatch notice:', errData);
    } else {
      const result = await response.json();
      console.log('Call push notification dispatched successfully:', result);
    }
  } catch (err) {
    // Fail gracefully so call signaling is never blocked by push notification issues
    console.warn('Call push notification request failed:', err);
  }
}
