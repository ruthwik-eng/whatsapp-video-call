import React, { useEffect, useState } from 'react';
import { Bell, BellOff, X, CheckCircle2, Volume2 } from 'lucide-react';
import {
  isPushNotificationSupported,
  getNotificationPermission,
  subscribeToPushNotifications,
} from '../lib/pushNotifications';

export default function NotificationBanner({ currentUser }) {
  const [permission, setPermission] = useState(() => {
    if (!isPushNotificationSupported()) return 'unsupported';
    return getNotificationPermission();
  });
  const [dismissed, setDismissed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [testRingState, setTestRingState] = useState(''); // '' | 'ringing' | 'done'

  useEffect(() => {
    if (isPushNotificationSupported()) {
      const current = getNotificationPermission();
      setPermission(current);
    }
  }, []);

  // Sync push subscription with Firestore whenever user is logged in & permission is granted
  useEffect(() => {
    if (currentUser?.uid && permission === 'granted') {
      subscribeToPushNotifications(currentUser.uid);
    }
  }, [currentUser?.uid, permission]);

  const handleEnable = async () => {
    if (!currentUser?.uid) return;
    setLoading(true);
    try {
      const sub = await subscribeToPushNotifications(currentUser.uid);
      const perm = getNotificationPermission();
      setPermission(perm);
      if (sub && perm === 'granted') {
        handleTestRing();
      }
    } catch (err) {
      console.warn('Error enabling notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleTestRing = async () => {
    setTestRingState('ringing');
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        if (reg && reg.showNotification) {
          await reg.showNotification('📞 WhatsApp Video Call (Test)', {
            body: 'Background call ringing is working! Your phone/PC will ring even when this tab is closed.',
            icon: '/vite.svg',
            badge: '/vite.svg',
            tag: 'test-call-ring',
            renotify: true,
            vibrate: [300, 100, 300, 100, 300, 100, 600],
            requireInteraction: false,
          });
        }
      } else if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('📞 WhatsApp Video Call (Test)', {
          body: 'Background call ringing is working! Your phone/PC will ring even when this tab is closed.',
          icon: '/vite.svg',
        });
      }
      setTestRingState('done');
      setTimeout(() => setTestRingState(''), 3000);
    } catch (err) {
      console.warn('Failed to dispatch test notification:', err);
      setTestRingState('');
    }
  };

  // Once alerts are active and granted, completely hide the banner for a clean UI
  if (dismissed || permission === 'granted') {
    return null;
  }

  const isDenied = permission === 'denied';
  const isUnsupported = permission === 'unsupported' || !isPushNotificationSupported();

  return (
    <div
      className={`p-4 rounded-2xl border shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-all animate-fadeIn ${
        isGranted
          ? 'bg-[#111b21] border-[#00a884]/40 text-neutral-200'
          : isDenied
          ? 'bg-[#1a1512] border-amber-500/40 text-amber-100'
          : 'bg-[#111b21] border-[#00a884]/40 text-neutral-200'
      }`}
    >
      <div className="flex items-start sm:items-center space-x-3.5 pr-2">
        <div
          className={`w-9 h-9 rounded-2xl flex items-center justify-center flex-shrink-0 ${
            isGranted
              ? 'bg-[#00a884]/20 text-[#00a884]'
              : isDenied
              ? 'bg-amber-500/20 text-amber-400'
              : 'bg-[#00a884]/20 text-[#00a884]'
          }`}
        >
          {isGranted ? (
            <CheckCircle2 className="w-5 h-5 text-[#00a884]" />
          ) : isDenied ? (
            <BellOff className="w-5 h-5 text-amber-400" />
          ) : (
            <Bell className="w-5 h-5 text-[#00a884] animate-bounce" />
          )}
        </div>

        <div className="space-y-0.5">
          <div className="flex items-center space-x-2">
            <h4 className="font-semibold text-white text-sm">
              {isGranted
                ? 'Call Alerts Active'
                : isDenied
                ? 'Notifications Blocked in Browser'
                : isUnsupported
                ? 'Background Alerts Not Supported'
                : 'Enable Incoming Call Alerts'}
            </h4>
            {isGranted && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#00a884]/20 text-[#00a884] border border-[#00a884]/30">
                Ready
              </span>
            )}
          </div>

          <p className="text-neutral-400 text-xs leading-relaxed max-w-xl">
            {isGranted
              ? 'This device will ring with sound & vibration when someone video calls you, even if your browser is closed.'
              : isDenied
              ? 'Notifications are blocked in your browser. Click the lock/tune icon in the address bar to set Notifications to "Allow".'
              : isUnsupported
              ? 'Your browser does not support background Web Push. On iPhone, tap Share > "Add to Home Screen" to enable background alerts.'
              : 'Allow notifications so your device rings with sound and vibration even when this tab or browser is closed.'}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-end space-x-2.5 flex-shrink-0 pt-1 sm:pt-0">
        {isGranted && (
          <button
            onClick={handleTestRing}
            disabled={testRingState === 'ringing'}
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-[#202c33] hover:bg-[#2a3942] active:scale-95 text-[#00a884] font-semibold rounded-xl transition-all cursor-pointer border border-[#00a884]/30 shadow-sm"
          >
            <Volume2 className="w-4 h-4" />
            <span>
              {testRingState === 'ringing'
                ? 'Ringing...'
                : testRingState === 'done'
                ? 'Rung!'
                : 'Test Ring'}
            </span>
          </button>
        )}

        {!isGranted && !isDenied && !isUnsupported && (
          <button
            onClick={handleEnable}
            disabled={loading}
            className="px-4 py-2 bg-[#00a884] hover:bg-[#02906f] active:scale-95 text-[#111b21] font-bold rounded-xl transition-all cursor-pointer shadow-md disabled:opacity-50"
          >
            {loading ? 'Enabling...' : 'Enable Alerts'}
          </button>
        )}

        <button
          onClick={() => setDismissed(true)}
          className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          title="Dismiss banner"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
