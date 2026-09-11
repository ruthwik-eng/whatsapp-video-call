/**
 * Ringtone Manager for WhatsApp Video Call
 * Stores user-uploaded MP3/WAV/OGG/M4A audio in IndexedDB
 * and provides harmonic synthesizer fallbacks and volume control.
 */

const DB_NAME = 'whatsapp_videocall_audio';
const DB_VERSION = 1;
const STORE_NAME = 'ringtones';
const CUSTOM_RINGTONE_KEY = 'active_custom_ringtone';
const VOLUME_KEY = 'call_ringtone_volume';

/**
 * Open or upgrade the IndexedDB database
 */
function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB not supported in this browser'));
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Save user uploaded audio file to IndexedDB
 * @param {File|Blob} file 
 * @returns {Promise<{ name: string, size: number, type: string }>}
 */
export async function saveCustomRingtone(file) {
  if (!file) throw new Error('No file provided');

  const isAudio =
    file.type.startsWith('audio/') ||
    /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file.name);

  if (!isAudio) {
    throw new Error('Please select a valid audio file (.mp3, .wav, .ogg, .m4a)');
  }

  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);

    const record = {
      blob: file,
      name: file.name || 'custom-ringtone.mp3',
      size: file.size || 0,
      type: file.type || 'audio/mpeg',
      updatedAt: Date.now(),
    };

    const putRequest = store.put(record, CUSTOM_RINGTONE_KEY);

    putRequest.onsuccess = () => {
      resolve({
        name: record.name,
        size: record.size,
        type: record.type,
      });
    };

    putRequest.onerror = () => reject(putRequest.error);
  });
}

/**
 * Get the saved custom ringtone record from IndexedDB
 * @returns {Promise<{ blob: Blob, name: string, size: number, type: string } | null>}
 */
export async function getCustomRingtone() {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const getRequest = store.get(CUSTOM_RINGTONE_KEY);

      getRequest.onsuccess = () => {
        resolve(getRequest.result || null);
      };

      getRequest.onerror = () => {
        resolve(null);
      };
    });
  } catch (err) {
    console.warn('Could not read custom ringtone from IndexedDB:', err);
    return null;
  }
}

/**
 * Delete custom ringtone and revert to default
 */
export async function deleteCustomRingtone() {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const delRequest = store.delete(CUSTOM_RINGTONE_KEY);

      delRequest.onsuccess = () => resolve(true);
      delRequest.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

/**
 * Get ringtone volume (0.0 to 1.0)
 */
export function getRingtoneVolume() {
  try {
    const stored = localStorage.getItem(VOLUME_KEY);
    if (stored !== null) {
      const val = parseFloat(stored);
      if (!isNaN(val) && val >= 0 && val <= 1) return val;
    }
  } catch {}
  return 0.8;
}

/**
 * Set ringtone volume (0.0 to 1.0)
 */
export function setRingtoneVolume(volume) {
  try {
    const clamped = Math.max(0, Math.min(1, Number(volume) || 0.8));
    localStorage.setItem(VOLUME_KEY, String(clamped));
  } catch {}
}

/**
 * Play authentic melodic WhatsApp marimba chime via Web Audio API
 */
export function playDefaultMelodicChime(audioCtx, masterVolume = 0.8) {
  if (!audioCtx || audioCtx.state === 'closed') return;

  try {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    const now = audioCtx.currentTime;

    // Signature melodic marimba sequence (WhatsApp style chime)
    const notes = [
      { freq: 523.25, time: 0.00, dur: 0.22 },
      { freq: 659.25, time: 0.14, dur: 0.22 },
      { freq: 783.99, time: 0.28, dur: 0.25 },
      { freq: 1046.50, time: 0.44, dur: 0.45 },
    ];

    notes.forEach((n) => {
      const noteTime = now + n.time;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, noteTime);

      const noteVol = 0.18 * masterVolume;
      gain.gain.setValueAtTime(0.001, noteTime);
      gain.gain.exponentialRampToValueAtTime(noteVol, noteTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + n.dur);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(noteTime);
      osc.stop(noteTime + n.dur);
    });
  } catch (err) {
    console.warn('Web Audio chime error:', err);
  }
}

/**
 * Play soft outgoing ringback tone for caller
 */
export function playOutgoingRingback(audioCtx, masterVolume = 0.5) {
  if (!audioCtx || audioCtx.state === 'closed') return;

  try {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }

    const now = audioCtx.currentTime;
    [440, 480].forEach((freq) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      const vol = 0.06 * masterVolume;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.05);
      gain.gain.setValueAtTime(vol, now + 1.2);
      gain.gain.linearRampToValueAtTime(0.0001, now + 1.3);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(now);
      osc.stop(now + 1.3);
    });
  } catch (err) {
    console.warn('Outgoing ringback error:', err);
  }
}