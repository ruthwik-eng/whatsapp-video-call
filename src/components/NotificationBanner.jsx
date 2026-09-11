import React, { useEffect, useState } from 'react';
import { Bell, BellOff, X, CheckCircle2 } from 'lucide-react';
import {
  isPushNotificationSupported,
  getNotificationPermission,
  subscribeToPushNotifications,
} from '../lib/pushNotifications';

export default function NotificationBanner({ currentUser }) {
  const [permission, setPermission] = useState('granted');
  const [dismissed, setDismissed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (isPushNotificationSupported()) {
      setPermission(getNotificationPermission());
    }
  }, []);

  // If permission is already granted, attempt background subscription if not yet registered
  useEffect(() => {
    if (currentUser?.uid && permission === 'granted') {
      subscribeToPushNotifications(currentUser.uid);
    }
  }, [currentUser, permission]);

  const handleEnable = async () => {
    if (!currentUser?.uid) return;
    setLoading(true);
    try {
      const sub = await subscribeToPushNotifications(currentUser.uid);
      if (sub) {
        setPermission('granted');
        setSuccess(true);
        setTimeout(() => setDismissed(true), 3000);
      } else {
        setPermission(getNotificationPermission());
      }
    } catch (err) {
      console.warn('Error enabling notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  if (!isPushNotificationSupported() || dismissed || permission === 'granted') {
    return null;
  }

  return (
    <div className="mx-4 mt-3 mb-1 p-3.5 rounded-2xl bg-[#111b21] border border-[#00a884]/30 shadow-xl flex items-center justify-between text-xs animate-fadeIn">
      <div className="flex items-center space-x-3 pr-2">
        <div className="w-8 h-8 rounded-full bg-[#00a884]/15 text-[#00a884] flex items-center justify-center flex-shrink-0">
          <Bell className="w-4 h-4 animate-bounce" />
        </div>
        <div>
          <h4 className="font-semibold text-white">Enable Incoming Call Alerts</h4>
          <p className="text-neutral-400 text-[11px] leading-tight mt-0.5">
            Receive incoming video calls with sound and vibration even when the browser or this tab is closed.
          </p>
        </div>
      </div>

      <div className="flex items-center space-x-2 flex-shrink-0">
        {success ? (
          <div className="flex items-center space-x-1 text-emerald-400 font-semibold px-2 py-1">
            <CheckCircle2 className="w-4 h-4" />
            <span>Enabled</span>
          </div>
        ) : (
          <button
            onClick={handleEnable}
            disabled={loading}
            className="px-3.5 py-1.5 bg-[#00a884] hover:bg-[#02906f] active:scale-95 text-[#111b21] font-bold rounded-xl transition-all cursor-pointer shadow-md disabled:opacity-50"
          >
            {loading ? 'Enabling...' : 'Enable'}
          </button>
        )}

        <button
          onClick={() => setDismissed(true)}
          className="p-1 rounded-lg text-neutral-400 hover:text-white transition-colors cursor-pointer"
          title="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
