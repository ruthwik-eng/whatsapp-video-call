import React, { useState, useEffect, useRef } from 'react';
import {
  Music,
  Upload,
  Play,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  CheckCircle,
  X,
  Sparkles,
  RefreshCw,
  Bell,
} from 'lucide-react';
import {
  saveCustomRingtone,
  getCustomRingtone,
  deleteCustomRingtone,
  getRingtoneVolume,
  setRingtoneVolume,
  playDefaultMelodicChime,
} from '../lib/ringtoneManager';

export default function RingtoneSettingsModal({ isOpen, onClose }) {
  const [customRingtone, setCustomRingtone] = useState(null);
  const [volume, setVolume] = useState(() => getRingtoneVolume());
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState('');
  const [testAlertState, setTestAlertState] = useState('');
  const fileInputRef = useRef(null);

  const audioRef = useRef(null);
  const audioCtxRef = useRef(null);
  const chimeIntervalRef = useRef(null);

  // Load existing saved ringtone on open
  useEffect(() => {
    if (!isOpen) return;

    let mounted = true;
    setLoading(true);
    getCustomRingtone()
      .then((record) => {
        if (mounted) {
          setCustomRingtone(record);
          setLoading(false);
        }
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
      stopAudio();
    };
  }, [isOpen]);

  const stopAudio = () => {
    setIsPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (chimeIntervalRef.current) {
      clearInterval(chimeIntervalRef.current);
      chimeIntervalRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  const playPreview = (blobOverride = null) => {
    stopAudio();
    setIsPlaying(true);

    const targetBlob = blobOverride || customRingtone?.blob;

    if (targetBlob) {
      // Play custom audio file
      const url = URL.createObjectURL(targetBlob);
      const audio = new Audio(url);
      audio.volume = volume;
      audio.loop = true;
      audioRef.current = audio;

      audio.play().catch((err) => {
        console.warn('Playback error:', err);
        setIsPlaying(false);
      });
    } else {
      // Play default WhatsApp marimba chime
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          playDefaultMelodicChime(ctx, volume);
          chimeIntervalRef.current = setInterval(() => {
            playDefaultMelodicChime(ctx, volume);
          }, 2200);
        }
      } catch (err) {
        console.warn('Web Audio playback error:', err);
        setIsPlaying(false);
      }
    }
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopAudio();
    } else {
      playPreview();
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setStatusMessage('Saving ringtone...');
      const saved = await saveCustomRingtone(file);
      setCustomRingtone({
        name: saved.name,
        size: saved.size,
        type: saved.type,
        blob: file,
      });
      setStatusMessage('Custom ringtone saved!');
      setTimeout(() => setStatusMessage(''), 3000);
      playPreview(file);
    } catch (err) {
      alert(err.message || 'Failed to save audio file.');
      setStatusMessage('');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async () => {
    stopAudio();
    await deleteCustomRingtone();
    setCustomRingtone(null);
    setStatusMessage('Restored to default WhatsApp chime');
    setTimeout(() => setStatusMessage(''), 3000);
    playPreview(null);
  };

  const handleVolumeChange = (e) => {
    const newVol = parseFloat(e.target.value);
    setVolume(newVol);
    setRingtoneVolume(newVol);
    if (audioRef.current) {
      audioRef.current.volume = newVol;
    }
  };

  const handleTestDeviceAlert = async () => {
    setTestAlertState('testing');
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([400, 200, 400, 200, 800]);
      }
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        if (reg && reg.showNotification) {
          await reg.showNotification('📞 WhatsApp Video Call (Test Ring)', {
            body: 'Incoming call alerts & vibrations are active on this device!',
            icon: '/vite.svg',
            badge: '/vite.svg',
            tag: 'test-ringtone-alert',
            renotify: true,
            vibrate: [400, 200, 400, 200, 800],
            requireInteraction: false,
          });
        }
      } else if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('📞 WhatsApp Video Call (Test Ring)', {
          body: 'Incoming call alerts & vibrations are active on this device!',
          icon: '/vite.svg',
        });
      }
      setTestAlertState('done');
      setTimeout(() => setTestAlertState(''), 3000);
    } catch (e) {
      console.warn('Device alert test error:', e);
      setTestAlertState('');
    }
  };

  if (!isOpen) return null;

  const formatFileSize = (bytes) => {
    if (!bytes) return '';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
      <div className="w-full max-w-md bg-[#111b21] border border-[#222e35] rounded-3xl p-6 sm:p-7 shadow-2xl space-y-6 text-[#e9edef] relative">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#222e35] pb-4">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-[#00a884]/15 text-[#00a884] flex items-center justify-center">
              <Music className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Ringtone Settings</h2>
              <p className="text-xs text-[#8696a0]">Customize your incoming video call ringtone</p>
            </div>
          </div>

          <button
            onClick={() => {
              stopAudio();
              onClose();
            }}
            className="p-1.5 rounded-xl text-neutral-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Ringtone Card */}
        <div className="bg-[#202c33]/60 rounded-2xl p-4 border border-white/5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-neutral-400 font-medium">Active Ringtone</span>
            {customRingtone ? (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#00a884]/20 text-[#00a884] border border-[#00a884]/30">
                Custom Audio
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-neutral-700/50 text-neutral-300">
                WhatsApp Chime
              </span>
            )}
          </div>

          <div className="flex items-center space-x-3 bg-[#111b21] p-3 rounded-xl border border-white/5">
            <div className="w-10 h-10 rounded-xl bg-[#00a884]/10 text-[#00a884] flex items-center justify-center flex-shrink-0">
              <Music className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-white text-xs truncate">
                {customRingtone ? customRingtone.name : 'WhatsApp Melodic Marimba'}
              </h3>
              <p className="text-[11px] text-neutral-400">
                {customRingtone
                  ? `${formatFileSize(customRingtone.size)} • Stored locally`
                  : 'Signature 4-note melodic chime'}
              </p>
            </div>

            {customRingtone && (
              <button
                onClick={handleDelete}
                title="Remove custom audio and restore default"
                className="p-2 text-neutral-400 hover:text-[#ea0038] hover:bg-[#202c33] rounded-xl transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Upload Custom Audio Input */}
        <div className="space-y-2">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="audio/mp3,audio/wav,audio/ogg,audio/m4a,audio/aac,audio/*"
            className="hidden"
            id="ringtone-upload-input"
          />
          <label
            htmlFor="ringtone-upload-input"
            className="w-full flex items-center justify-center space-x-2.5 py-3 px-4 rounded-2xl bg-[#202c33] hover:bg-[#2a3942] border border-dashed border-[#00a884]/40 hover:border-[#00a884] text-white font-semibold text-xs cursor-pointer transition-all active:scale-[0.99] shadow-sm"
          >
            <Upload className="w-4 h-4 text-[#00a884]" />
            <span>Upload MP3 / WAV Audio File</span>
          </label>
          <p className="text-[11px] text-neutral-400 text-center">
            Supports MP3, WAV, M4A, OGG. Stored securely on your device.
          </p>
        </div>

        {/* Volume Slider */}
        <div className="bg-[#202c33]/40 rounded-2xl p-4 border border-white/5 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-neutral-400 flex items-center space-x-1.5 font-medium">
              {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#00a884]" />}
              <span>Ringtone Volume</span>
            </span>
            <span className="font-bold text-white">{Math.round(volume * 100)}%</span>
          </div>

          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={volume}
            onChange={handleVolumeChange}
            className="w-full accent-[#00a884] h-1.5 bg-neutral-700 rounded-lg cursor-pointer"
          />

          {/* Device Alert & Vibration Test */}
          <div className="pt-2 border-t border-white/5">
            <button
              onClick={handleTestDeviceAlert}
              disabled={testAlertState === 'testing'}
              className="w-full flex items-center justify-center space-x-2 py-2 px-3 rounded-xl bg-[#111b21] hover:bg-[#202c33] active:scale-[0.99] border border-white/5 text-[#8696a0] hover:text-[#e9edef] text-xs transition-colors cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-[#00a884]" />
              <span>
                {testAlertState === 'testing'
                  ? 'Triggering phone vibration & alert...'
                  : testAlertState === 'done'
                  ? 'Alert & vibration triggered!'
                  : 'Test Phone Vibration & Push Alert'}
              </span>
            </button>
          </div>
        </div>

        {/* Feedback Status */}
        {statusMessage && (
          <div className="text-center text-xs text-emerald-400 font-medium animate-fadeIn">
            {statusMessage}
          </div>
        )}

        {/* Bottom Actions: Play/Stop Preview & Done */}
        <div className="flex items-center space-x-3 pt-2">
          <button
            onClick={handleTogglePlay}
            className={`flex-1 flex items-center justify-center space-x-2 py-3 px-4 rounded-2xl font-bold text-xs transition-all cursor-pointer shadow-md ${
              isPlaying
                ? 'bg-[#ea0038] hover:bg-[#d00030] text-white active:scale-95'
                : 'bg-[#00a884] hover:bg-[#02906f] text-[#111b21] active:scale-95'
            }`}
          >
            {isPlaying ? (
              <>
                <Square className="w-4 h-4 fill-current" />
                <span>Stop Preview</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>Test Play Ringtone</span>
              </>
            )}
          </button>

          <button
            onClick={() => {
              stopAudio();
              onClose();
            }}
            className="px-5 py-3 rounded-2xl bg-[#202c33] hover:bg-[#2a3942] text-white font-semibold text-xs transition-all active:scale-95"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}