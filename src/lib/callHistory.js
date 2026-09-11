/**
 * Call history persistence helper.
 * Stores recent calls per signed-in user in localStorage for instantaneous loading
 * without exhausting Firestore read quotas on the Spark plan.
 */

export function saveCallHistoryItem(userUid, item) {
  if (!userUid || !item) return;
  try {
    const key = `call_history_${userUid}`;
    const raw = localStorage.getItem(key);
    const list = raw ? JSON.parse(raw) : [];

    const newEntry = {
      id: Date.now().toString(),
      peerName: item.peerName || 'Contact',
      peerUid: item.peerUid || '',
      type: item.type || 'outgoing', // 'outgoing' | 'incoming' | 'missed'
      duration: item.duration || 0,
      timestamp: new Date().toISOString(),
    };

    // Keep the 30 most recent calls
    const updated = [newEntry, ...list].slice(0, 30);
    localStorage.setItem(key, JSON.stringify(updated));
  } catch (err) {
    console.warn('Failed to save call history:', err);
  }
}

export function getCallHistory(userUid) {
  if (!userUid) return [];
  try {
    const key = `call_history_${userUid}`;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.warn('Failed to read call history:', err);
    return [];
  }
}

export function clearCallHistory(userUid) {
  if (!userUid) return;
  try {
    localStorage.removeItem(`call_history_${userUid}`);
  } catch (err) {
    console.warn('Failed to clear call history:', err);
  }
}
