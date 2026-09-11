/**
 * Background Service Worker for Web Push Incoming Call Notifications
 * Wakes up device and alerts users even when the website or browser is closed.
 */

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    try {
      data = { title: 'Incoming Video Call', body: event.data.text() };
    } catch {
      data = { title: 'Incoming Video Call', body: 'Someone is video calling you' };
    }
  }

  const callerName = data.callerName || 'Someone';
  const callId = data.callId || '';
  const title = data.title || `📞 Incoming Call from ${callerName}`;
  const targetUrl = data.url || (callId ? `/call/${callId}` : '/contacts');

  const options = {
    body: data.body || `${callerName} is video calling you. Tap to answer!`,
    icon: '/vite.svg',
    badge: '/vite.svg',
    tag: callId ? `incoming-call-${callId}` : 'incoming-call',
    renotify: true,
    requireInteraction: true, // Persists on screen until answered or dismissed (phone call UX)
    silent: false,
    sound: '/ringtone.mp3',
    vibrate: [500, 250, 500, 250, 1000, 300, 500, 250, 500, 250, 1000, 300, 500, 250, 500],
    actions: [
      { action: 'answer', title: '📞 Answer' },
      { action: 'decline', title: '❌ Decline' },
    ],
    data: {
      callId,
      callerName,
      url: targetUrl,
    },
  };

  // Wake up any background or minimized window to start playing custom audio
  const clientWakeup = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((clientList) => {
      clientList.forEach((client) => {
        client.postMessage({
          type: 'INCOMING_CALL_PUSH',
          callId,
          callerName,
        });
      });
    });

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      clientWakeup,
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const action = event.action;
  const notificationData = event.notification.data || {};
  const targetUrl = notificationData.url || '/contacts';

  if (action === 'decline') {
    // Dismissed / Declined
    return;
  }

  // Answer or clicked notification banner: Focus or open window
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
