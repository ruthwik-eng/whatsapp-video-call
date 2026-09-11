/**
 * WebRTC configuration and PeerConnection factory.
 *
 * Constraints satisfied:
 * - Zero third-party calling/video SDKs (pure native browser RTCPeerConnection).
 * - Free STUN servers (Google public STUN) by default.
 * - Dynamic TURN support configured via environment variables without code modifications.
 */

export function getIceServers() {
  const iceServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
  ];

  // Optional TURN server credentials from environment variables
  const turnUrl = import.meta.env.VITE_TURN_URL;
  const turnUsername = import.meta.env.VITE_TURN_USERNAME;
  const turnCredential = import.meta.env.VITE_TURN_CREDENTIAL;

  if (turnUrl) {
    const turnEntry = { urls: turnUrl };
    if (turnUsername) turnEntry.username = turnUsername;
    if (turnCredential) turnEntry.credential = turnCredential;
    iceServers.push(turnEntry);
  }

  return iceServers;
}

/**
 * Creates and configures a browser-native RTCPeerConnection
 */
export function createPeerConnection() {
  const configuration = {
    iceServers: getIceServers(),
    iceCandidatePoolSize: 10,
  };

  return new RTCPeerConnection(configuration);
}

/**
 * Creates a synthetic animated video & audio media stream
 * Used gracefully when real camera/microphone devices are not physically connected
 * (e.g. headless browsers, VMs, or PCs without webcams), ensuring WebRTC handshakes succeed.
 */
export function createSyntheticMediaStream(label = 'You') {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  let frame = 0;
  let isRunning = true;

  function draw() {
    if (!isRunning) return;
    frame++;
    ctx.fillStyle = '#111b21';
    ctx.fillRect(0, 0, 640, 480);

    // Subtle background grid
    ctx.strokeStyle = '#222e35';
    ctx.lineWidth = 1;
    for (let x = 0; x < 640; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 480);
      ctx.stroke();
    }
    for (let y = 0; y < 480; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(640, y);
      ctx.stroke();
    }

    // Animated pulsing avatar circle
    const pulse = Math.sin(frame * 0.05) * 8;
    ctx.beginPath();
    ctx.arc(320, 220, 70 + pulse, 0, Math.PI * 2);
    ctx.fillStyle = '#00a884';
    ctx.fill();

    // Initials in avatar
    ctx.fillStyle = '#111b21';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label[0]?.toUpperCase() || 'U', 320, 220);

    // Label below
    ctx.fillStyle = '#e9edef';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(label, 320, 330);

    // Live WebRTC indicator
    ctx.fillStyle = '#00a884';
    ctx.font = '14px sans-serif';
    ctx.fillText('• Camera Active (640x480)', 320, 360);

    requestAnimationFrame(draw);
  }
  draw();

  const videoStream = canvas.captureStream ? canvas.captureStream(30) : null;
  const videoTrack = videoStream ? videoStream.getVideoTracks()[0] : null;

  // Add listener to stop animation when track is stopped
  if (videoTrack) {
    videoTrack.addEventListener('ended', () => {
      isRunning = false;
    });
  }

  // Generate a truly silent audio track using Web Audio API (zero hum, zero oscillator)
  let audioTrack = null;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      const audioCtx = new AudioContextClass();
      const dest = audioCtx.createMediaStreamDestination();
      // Absolute digital silence: silent buffer with no oscillator or drone
      const buffer = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
      const source = audioCtx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(dest);
      source.start();
      audioTrack = dest.stream.getAudioTracks()[0];
    }
  } catch (e) {
    console.warn('Synthetic audio creation not supported:', e);
  }

  const stream = new MediaStream();
  if (videoTrack) stream.addTrack(videoTrack);
  if (audioTrack) stream.addTrack(audioTrack);
  stream._isSynthetic = true;

  return stream;
}

/**
 * Requests camera and microphone streams from the browser.
 * Progressively negotiates 1080p FHD -> 720p HD -> fallback with echo cancellation.
 */
export async function getLocalUserMedia(
  preferredFacingMode = 'user',
  fallbackLabel = 'You'
) {
  const audioConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };

  try {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      // 1. Try 1080p Full HD first
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: preferredFacingMode,
            width: { ideal: 1920, min: 1280 },
            height: { ideal: 1080, min: 720 },
            frameRate: { ideal: 30, min: 24 },
          },
          audio: audioConstraints,
        });
        stream._isSynthetic = false;
        return stream;
      } catch (fhdErr) {
        console.info('1080p constraint unsupported, stepping down to 720p HD:', fhdErr.message);
      }

      // 2. Try 720p HD
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: preferredFacingMode,
            width: { ideal: 1280, min: 960 },
            height: { ideal: 720, min: 540 },
            frameRate: { ideal: 30 },
          },
          audio: audioConstraints,
        });
        stream._isSynthetic = false;
        return stream;
      } catch (hdErr) {
        console.info('720p constraint unsupported, stepping down to standard camera:', hdErr.message);
      }

      // 3. Fallback for desktops/laptops with generic webcam drivers
      const basicStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: audioConstraints,
      });
      basicStream._isSynthetic = false;
      return basicStream;
    }
  } catch (err) {
    console.warn(
      `Native media devices unavailable (${err.name}: ${err.message}). Using virtual stream.`
    );
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      throw err;
    }
  }

  return createSyntheticMediaStream(fallbackLabel);
}

/**
 * Switches between front ('user') and back ('environment') camera on mobile devices in HD.
 */
export async function switchCameraStream(currentStream, currentFacingMode = 'user') {
  const targetFacingMode = currentFacingMode === 'user' ? 'environment' : 'user';
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return { newStream: currentStream, newFacingMode: currentFacingMode };
  }

  // Stop current video track
  if (currentStream) {
    currentStream.getVideoTracks().forEach((t) => t.stop());
  }

  let newStream;
  try {
    newStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: targetFacingMode,
        width: { ideal: 1920, min: 1280 },
        height: { ideal: 1080, min: 720 },
      },
    });
  } catch {
    newStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: targetFacingMode,
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
    });
  }

  const newVideoTrack = newStream.getVideoTracks()[0];
  if (currentStream && newVideoTrack) {
    currentStream.getVideoTracks().forEach((t) => currentStream.removeTrack(t));
    currentStream.addTrack(newVideoTrack);
  }

  return { newStream: currentStream, newVideoTrack, newFacingMode: targetFacingMode };
}

/**
 * Requests display media for native screen sharing (WhatsApp desktop feature).
 */
export async function getScreenShareStream() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    throw new Error('Screen sharing is not supported in this browser.');
  }

  return await navigator.mediaDevices.getDisplayMedia({
    video: {
      cursor: 'always',
      width: { ideal: 1920, max: 2560 },
      height: { ideal: 1080, max: 1440 },
      frameRate: { ideal: 30 },
    },
    audio: false,
  });
}

/**
 * Tunes WebRTC RTCRtpSender encoding parameters for crystal-clear HD bandwidth (up to 3.5 Mbps).
 */
export async function applySenderBitrate(pc, maxBitrateBps = 3500000) {
  if (!pc || !pc.getSenders) return;
  try {
    const videoSender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
    if (videoSender) {
      const params = videoSender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      params.encodings[0].maxBitrate = maxBitrateBps;
      params.encodings[0].maxFramerate = 30;
      await videoSender.setParameters(params);
      console.log(`WebRTC video sender bitrate boosted to ${maxBitrateBps / 1000} kbps`);
    }
  } catch (err) {
    console.warn('Bitrate tuning notice:', err);
  }
}

/**
 * Safely stops all media tracks attached to a stream
 */
export function stopMediaStream(stream) {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    track.stop();
  });
}
