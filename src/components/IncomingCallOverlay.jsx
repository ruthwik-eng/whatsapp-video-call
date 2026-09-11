import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Video, PhoneOff, Phone } from 'lucide-react';
import {
  getCustomRingtone,
  getRingtoneVolume,
  playDefaultMelodicChime,
} from '../lib/ringtoneManager';

export default function IncomingCallOverlay({ incomingCall, onDecline }) {
  const navigate = useNavigate();
  const audioInstanceRef = useRef(null);

  // Play custom audio file or WhatsApp melodic marimba chime
  useEffect(() => {
    if (!incomingCall) return;

    let isPlaying = true;
    let audioCtx = null;
    let intervalId = null;
    let objectUrl = null;
    const masterVolume = getRingtoneVolume();

    // Check for user-uploaded custom ringtone first
    getCustomRingtone()
      .then((customRecord) => {
        if (!isPlaying) return;

        if (customRecord?.blob) {
          // Play custom MP3/WAV
          objectUrl = URL.createObjectURL(customRecord.blob);
          const audio = new Audio(objectUrl);
          audio.volume = masterVolume;
          audio.loop = true;
          audioInstanceRef.current = audio;

          audio.play().catch((err) => {
            console.warn('Custom ringtone autoplay error, fallback to chime:', err);
            startDefaultChime();
          });
        } else {
          startDefaultChime();
        }
      })
      .catch(() => {
        if (isPlaying) startDefaultChime();
      });

    const startDefaultChime = () => {
      try {
        const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
        if (AudioCtxClass) {
          audioCtx = new AudioCtxClass();
          if (audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
          }

          playDefaultMelodicChime(audioCtx, masterVolume);
          intervalId = setInterval(() => {
            if (!isPlaying) return;
            playDefaultMelodicChime(audioCtx, masterVolume);
          }, 2200);
        }
      } catch (e) {
        console.warn('Web Audio chime not permitted:', e);
      }
    };

    // Physical device vibration (phones & vibrating devices)
    let vibrateInterval = null;
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([400, 200, 400, 200, 800]);
        vibrateInterval = setInterval(() => {
          navigator.vibrate([400, 200, 400, 200, 800]);
        }, 2000);
      } catch (e) {
        console.warn('Vibration API error:', e);
      }
    }

    // If tab is in background/minimized, trigger an immediate high-priority system notification
    if (typeof document !== 'undefined' && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      try {
        const notif = new Notification(`📞 Incoming Call from ${incomingCall.callerName || 'Someone'}`, {
          body: 'Tap to answer WhatsApp Video Call',
          icon: '/vite.svg',
          tag: `incoming-${incomingCall.id}`,
          requireInteraction: true,
        });
        notif.onclick = () => {
          window.focus();
          notif.close();
        };
      } catch (e) {
        console.warn('Foreground notification error:', e);
      }
    }

    return () => {
      isPlaying = false;
      if (audioInstanceRef.current) {
        audioInstanceRef.current.pause();
        audioInstanceRef.current.currentTime = 0;
        audioInstanceRef.current = null;
      }
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
      if (intervalId) clearInterval(intervalId);
      if (vibrateInterval) clearInterval(vibrateInterval);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(0);
      }
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    };
  }, [incomingCall?.id]);

  if (!incomingCall) return null;

  const handleAccept = () => {
    navigate(`/call/${incomingCall.id}`, {
      state: {
        isCaller: false,
        callId: incomingCall.id,
        calleeUid: incomingCall.callerId,
        calleeName: incomingCall.callerName || 'Caller',
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn select-none">
      <div className="w-full max-w-sm bg-[#111b21] border border-[#222e35] rounded-3xl p-8 shadow-2xl flex flex-col items-center text-center space-y-8 relative overflow-hidden">
        {/* Decorative ambient glow */}
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-48 h-48 bg-[#00a884]/20 rounded-full blur-3xl pointer-events-none" />

        {/* Caller Avatar with Animated Rings */}
        <div className="relative mt-2">
          {/* Pulsing Concentric Rings */}
          <div className="absolute inset-0 -m-3 rounded-full border-2 border-[#00a884]/40 animate-ping" />
          <div className="absolute inset-0 -m-6 rounded-full border border-[#00a884]/20 animate-pulse" />

          <div className="relative w-24 h-24 rounded-full bg-[#202c33] border-2 border-[#00a884] flex items-center justify-center text-[#00a884] text-3xl font-bold shadow-xl">
            {incomingCall.callerName?.[0]?.toUpperCase() || 'C'}
          </div>
        </div>

        {/* Caller Information */}
        <div className="space-y-1.5 z-10">
          <h2 className="text-xl font-bold text-[#e9edef] tracking-tight">
            {incomingCall.callerName || 'Incoming Call'}
          </h2>
          <div className="flex items-center justify-center space-x-1.5 text-xs text-[#00a884] font-semibold tracking-wider uppercase">
            <Video className="w-3.5 h-3.5" />
            <span className="animate-pulse">WhatsApp Video Call...</span>
          </div>
        </div>

        {/* Action Buttons: Decline (Red) and Accept (Green) */}
        <div className="flex items-center justify-center space-x-10 z-10 w-full pt-2">
          {/* Decline Button */}
          <div className="flex flex-col items-center space-y-2">
            <button
              onClick={onDecline}
              title="Decline Call"
              className="w-16 h-16 rounded-full bg-[#ea0038] hover:bg-[#d00030] text-white flex items-center justify-center shadow-lg shadow-[#ea0038]/40 active:scale-90 transition-all"
            >
              <PhoneOff className="w-7 h-7" />
            </button>
            <span className="text-xs text-[#8696a0] font-medium">Decline</span>
          </div>

          {/* Accept Button */}
          <div className="flex flex-col items-center space-y-2">
            <button
              onClick={handleAccept}
              title="Accept Call"
              className="w-16 h-16 rounded-full bg-[#00a884] hover:bg-[#02906f] text-[#111b21] flex items-center justify-center shadow-xl shadow-[#00a884]/30 hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              <Video className="w-7 h-7" />
            </button>
            <span className="text-xs text-[#00a884] font-medium">Accept</span>
          </div>
        </div>
      </div>
    </div>
  );
}
