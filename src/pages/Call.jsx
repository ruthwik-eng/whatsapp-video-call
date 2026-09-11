import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { isContactOnline } from '../hooks/usePresence';
import {
  getLocalUserMedia,
  stopMediaStream,
  switchCameraStream,
  getScreenShareStream,
} from '../lib/webrtc';
import { startCall, answerCall, endCall, deleteCallAndSubcollections } from '../lib/signaling';
import { saveCallHistoryItem } from '../lib/callHistory';
import { playOutgoingRingback } from '../lib/ringtoneManager';
import {
  PhoneOff,
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  ShieldCheck,
  AlertTriangle,
  WifiOff,
  SwitchCamera,
  Volume2,
  ScreenShare,
  ScreenShareOff,
  Maximize2,
  Minimize2,
  Sparkles,
  Layers,
  Activity,
  FlipHorizontal,
} from 'lucide-react';

export default function Call() {
  const { callId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  const isCaller = location.state?.isCaller || false;
  const calleeUid = location.state?.calleeUid;
  const calleeName = location.state?.calleeName || 'Contact';

  const [callStatus, setCallStatus] = useState('initializing');
  const [activeCallId, setActiveCallId] = useState(callId || location.state?.callId || null);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [ringingSeconds, setRingingSeconds] = useState(30);
  const [errorMessage, setErrorMessage] = useState('');
  const [peerOfflineNotice, setPeerOfflineNotice] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [facingMode, setFacingMode] = useState('user');
  const [isManualMirror, setIsManualMirror] = useState(null); // null = auto (front=mirrored, back=natural), boolean = manual override

  // WhatsApp calling features state
  const [isViewSwapped, setIsViewSwapped] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [videoResolution, setVideoResolution] = useState({ width: 0, height: 0 });
  const [pipCorner, setPipCorner] = useState('top-right');

  // Streams in state to guarantee reliable re-attachment across re-renders
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);

  const primaryVideoRef = useRef(null);
  const secondaryVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const pcRef = useRef(null);
  const originalCameraTrackRef = useRef(null);
  const callCleanupRef = useRef(null);
  const timerIntervalRef = useRef(null);
  const missedTimeoutRef = useRef(null);
  const ringingIntervalRef = useRef(null);

  // Drag & Tap interaction tracking (Pointer Events for robust mobile & desktop support)
  const dragRef = useRef(null);
  const lastSwapTimeRef = useRef(0);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0, isDragging: false });

  // Determine streams for Primary (fullscreen) vs Secondary (PiP)
  const primaryStream = isViewSwapped ? localStream : remoteStream;
  const secondaryStream = isViewSwapped ? remoteStream : localStream;

  // Primary video attachment
  useEffect(() => {
    if (primaryVideoRef.current && primaryStream) {
      primaryVideoRef.current.srcObject = primaryStream;
      primaryVideoRef.current.play().catch((e) => console.warn('Primary video play error:', e));
    }
  }, [primaryStream, isViewSwapped]);

  // Secondary video attachment
  useEffect(() => {
    if (secondaryVideoRef.current && secondaryStream) {
      secondaryVideoRef.current.srcObject = secondaryStream;
      secondaryVideoRef.current.play().catch((e) => console.warn('Secondary video play error:', e));
    }
  }, [secondaryStream, isViewSwapped]);

  // Ensure remote audio stream is attached and playing independently
  useEffect(() => {
    if (remoteStream && remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream;
      remoteAudioRef.current.play().then(() => {
        setAudioBlocked(false);
      }).catch((e) => {
        console.warn('Remote audio autoplay prevented by browser:', e);
        setAudioBlocked(true);
      });
    }
  }, [remoteStream]);

  // Measure video resolution for HD badge
  const handleVideoMetadata = (e) => {
    const video = e.target;
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      setVideoResolution({ width: video.videoWidth, height: video.videoHeight });
    }
  };


  // Setup Call
  useEffect(() => {
    let isMounted = true;

    async function initCall() {
      try {
        setCallStatus('getting_media');
        let stream;
        try {
          stream = await getLocalUserMedia(
            facingMode,
            currentUser?.displayName || 'Me'
          );
        } catch (mediaErr) {
          if (mediaErr.name === 'NotAllowedError' || mediaErr.name === 'PermissionDeniedError') {
            setErrorMessage('Camera or microphone permission was denied. Please allow device access in browser settings.');
          } else if (mediaErr.name === 'NotFoundError' || mediaErr.name === 'DevicesNotFoundError') {
            setErrorMessage('No camera or microphone hardware found on your device.');
          }
          throw mediaErr;
        }

        if (!isMounted) {
          stopMediaStream(stream);
          return;
        }

        setLocalStream(stream);

        if (isCaller) {
          if (!calleeUid) {
            setErrorMessage('No contact selected for call.');
            setCallStatus('error');
            setTimeout(() => navigate('/contacts'), 2500);
            return;
          }

          setCallStatus('ringing');
          const callSession = await startCall({
            callerUser: currentUser,
            calleeUid,
            calleeName,
            localStream: stream,
            onRemoteStream: (rStream) => {
              setRemoteStream(rStream);
              setCallStatus('connected');
            },
            onStatusChange: (status) => {
              if (status === 'accepted') {
                setCallStatus('connected');
              } else if (status === 'declined') {
                setCallStatus('declined');
                setTimeout(() => navigate('/contacts'), 2500);
              } else if (status === 'ended') {
                setCallStatus('ended');
                setTimeout(() => navigate('/contacts'), 1500);
              } else if (status === 'missed') {
                setCallStatus('missed');
                setTimeout(() => navigate('/contacts'), 2500);
              } else if (status === 'peer_disconnected') {
                setPeerOfflineNotice(true);
              }
            },
          });

          setActiveCallId(callSession.callId);
          pcRef.current = callSession.pc;
          callCleanupRef.current = callSession.cleanup;
        } else {
          // Callee side answering call
          setCallStatus('connecting');
          const targetCallId = callId || location.state?.callId;
          if (!targetCallId) {
            setErrorMessage('Invalid or expired call reference.');
            setCallStatus('error');
            setTimeout(() => navigate('/contacts'), 2500);
            return;
          }

          const callSession = await answerCall({
            callId: targetCallId,
            localStream: stream,
            onRemoteStream: (rStream) => {
              setRemoteStream(rStream);
              setCallStatus('connected');
            },
            onStatusChange: (status) => {
              if (status === 'ended') {
                setCallStatus('ended');
                setTimeout(() => navigate('/contacts'), 1500);
              } else if (status === 'peer_disconnected') {
                setPeerOfflineNotice(true);
              }
            },
          });

          pcRef.current = callSession.pc;
          callCleanupRef.current = callSession.cleanup;
          setCallStatus('connected');
        }
      } catch (err) {
        console.error('Call initialization failed:', err);
        setCallStatus('error');
        if (!errorMessage) {
          setErrorMessage(err.message || 'Failed to connect video call.');
        }
      }
    }

    initCall();

    return () => {
      isMounted = false;
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (callCleanupRef.current) callCleanupRef.current();
      if (localStream) stopMediaStream(localStream);
    };
  }, [callId, isCaller, calleeUid]);

  // Monitor peer's live presence if peer UID is known
  useEffect(() => {
    if (!calleeUid || callStatus !== 'connected') return;

    const unsubscribePeer = onSnapshot(doc(db, 'users', calleeUid), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        // Only trigger offline notice if genuinely not online according to heartbeat
        if (!isContactOnline(data)) {
          setPeerOfflineNotice(true);
        } else {
          setPeerOfflineNotice(false);
        }
      }
    });

    return () => unsubscribePeer();
  }, [calleeUid, callStatus]);

  // 30-second timeout for ringing calls (caller side)
  useEffect(() => {
    if (isCaller && callStatus === 'ringing' && activeCallId) {
      setRingingSeconds(30);

      ringingIntervalRef.current = setInterval(() => {
        setRingingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);

      missedTimeoutRef.current = setTimeout(async () => {
        try {
          const { doc, updateDoc } = await import('firebase/firestore');
          const { db } = await import('../lib/firebase');
          await updateDoc(doc(db, 'calls', activeCallId), { status: 'missed' });
        } catch (e) {
          console.warn('Could not update call to missed:', e);
        }
        setCallStatus('missed');
        setTimeout(() => {
          deleteCallAndSubcollections(activeCallId);
          navigate('/contacts');
        }, 2500);
      }, 30000);
    } else {
      if (missedTimeoutRef.current) clearTimeout(missedTimeoutRef.current);
      if (ringingIntervalRef.current) clearInterval(ringingIntervalRef.current);
    }

    return () => {
      if (missedTimeoutRef.current) clearTimeout(missedTimeoutRef.current);
      if (ringingIntervalRef.current) clearInterval(ringingIntervalRef.current);
    };
  }, [isCaller, callStatus, activeCallId]);

  // Soft outgoing phone ringback tone while dialing contact
  useEffect(() => {
    if (!isCaller || callStatus !== 'ringing') return;

    let audioCtx = null;
    let ringbackInterval = null;
    let isPlaying = true;

    try {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (AudioCtxClass) {
        audioCtx = new AudioCtxClass();
        if (audioCtx.state === 'suspended') {
          audioCtx.resume().catch(() => {});
        }

        playOutgoingRingback(audioCtx, 0.4);
        ringbackInterval = setInterval(() => {
          if (!isPlaying) return;
          playOutgoingRingback(audioCtx, 0.4);
        }, 3000);
      }
    } catch (e) {
      console.warn('Outgoing ringback audio error:', e);
    }

    return () => {
      isPlaying = false;
      if (ringbackInterval) clearInterval(ringbackInterval);
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    };
  }, [isCaller, callStatus]);

  // Duration timer when connected
  useEffect(() => {
    if (callStatus === 'connected') {
      timerIntervalRef.current = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    }
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, [callStatus]);

  const handleEndCall = async () => {
    // Save to call history
    if (currentUser?.uid) {
      saveCallHistoryItem(currentUser.uid, {
        peerName: calleeName,
        peerUid: calleeUid,
        type: isCaller ? 'outgoing' : 'incoming',
        duration: callDuration,
      });
    }

    if (activeCallId) {
      await endCall(activeCallId);
    }
    if (callCleanupRef.current) {
      await callCleanupRef.current();
    }
    navigate('/contacts');
  };

  const toggleMute = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach((track) => {
        track.enabled = !track.enabled;
      });
      setIsMuted(!isMuted);
    }
  };

  const toggleVideo = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach((track) => {
        track.enabled = !track.enabled;
      });
      setIsVideoOff(!isVideoOff);
    }
  };

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
    const secs = (seconds % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };

  // Flip Camera (Front / Back)
  const handleSwitchCamera = async () => {
    if (!localStream || localStream._isSynthetic || isScreenSharing) return;
    try {
      const { newVideoTrack, newFacingMode } = await switchCameraStream(localStream, facingMode);
      setFacingMode(newFacingMode);
      setIsManualMirror(null); // Auto-adapt: front=mirrored, back=natural real world

      if (pcRef.current && newVideoTrack) {
        const sender = pcRef.current.getSenders().find((s) => s.track && s.track.kind === 'video');
        if (sender) {
          await sender.replaceTrack(newVideoTrack);
        }
      }
    } catch (err) {
      console.warn('Switching camera failed:', err);
    }
  };

  // Screen Sharing (WhatsApp Desktop feature)
  const handleToggleScreenShare = async () => {
    if (isScreenSharing) {
      await stopScreenShare();
      return;
    }

    try {
      const screenStream = await getScreenShareStream();
      const screenTrack = screenStream.getVideoTracks()[0];

      // Save original camera track
      if (localStream) {
        originalCameraTrackRef.current = localStream.getVideoTracks()[0];
      }

      // Replace track on WebRTC PeerConnection
      if (pcRef.current && screenTrack) {
        const videoSender = pcRef.current.getSenders().find((s) => s.track && s.track.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(screenTrack);
        }
      }

      // Update local stream with screen track
      if (localStream) {
        if (originalCameraTrackRef.current) {
          localStream.removeTrack(originalCameraTrackRef.current);
        }
        localStream.addTrack(screenTrack);
        localStream._isScreenShare = true;
        setLocalStream(new MediaStream(localStream.getTracks()));
      }

      setIsScreenSharing(true);

      // Restore camera when user stops screen share from browser banner
      screenTrack.onended = () => {
        stopScreenShare();
      };
    } catch (err) {
      console.warn('Screen sharing cancelled or unsupported:', err);
    }
  };

  const stopScreenShare = async () => {
    if (!isScreenSharing) return;

    if (localStream) {
      const currentTrack = localStream.getVideoTracks()[0];
      if (currentTrack) currentTrack.stop();
    }

    let cameraTrack = originalCameraTrackRef.current;
    if (!cameraTrack || cameraTrack.readyState === 'ended') {
      const freshStream = await getLocalUserMedia(facingMode, currentUser?.displayName || 'Me');
      cameraTrack = freshStream.getVideoTracks()[0];
    }

    if (pcRef.current && cameraTrack) {
      const videoSender = pcRef.current.getSenders().find((s) => s.track && s.track.kind === 'video');
      if (videoSender) {
        await videoSender.replaceTrack(cameraTrack);
      }
    }

    if (localStream && cameraTrack) {
      localStream.getVideoTracks().forEach((t) => localStream.removeTrack(t));
      localStream.addTrack(cameraTrack);
      localStream._isScreenShare = false;
      setLocalStream(new MediaStream(localStream.getTracks()));
    }

    setIsScreenSharing(false);
  };

  // Fullscreen Mode
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch((e) => console.warn(e));
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch((e) => console.warn(e));
    }
  };

  // Screen Tap for audio unblocking
  const handleScreenTap = () => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.play().then(() => {
        setAudioBlocked(false);
      }).catch((e) => console.warn('Tap audio play notice:', e));
    }
    if (primaryVideoRef.current && primaryVideoRef.current.paused) {
      primaryVideoRef.current.play().catch((e) => console.warn('Tap-to-play notice:', e));
    }
  };

  // PiP Drag & Tap Handlers (Pointer Events: unified & rock-solid on mobile touch and desktop mouse)
  const handlePipPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.stopPropagation();

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startTime: Date.now(),
      isDragging: false,
      hasMoved: false,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePipPointerMove = (e) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const dist = Math.hypot(dx, dy);

    // 18px movement threshold ensures gentle finger taps are not misinterpreted as drag gestures
    if (dist > 18) {
      dragRef.current.hasMoved = true;
      dragRef.current.isDragging = true;
      setDragOffset({ x: dx, y: dy, isDragging: true });
    }
  };

  const handlePipPointerUp = (e) => {
    if (!dragRef.current) return;
    e.stopPropagation();

    const { startX, startY, startTime, hasMoved } = dragRef.current;
    const clientX = e.clientX;
    const clientY = e.clientY;
    const duration = Date.now() - startTime;
    const dist = Math.hypot(clientX - startX, clientY - startY);

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    dragRef.current = null;
    setDragOffset({ x: 0, y: 0, isDragging: false });

    // TAP DETECTION:
    // If finger barely moved (< 18px) OR fast tap (< 300ms and < 35px), it is a TAP to swap!
    if (!hasMoved || dist < 18 || (duration < 300 && dist < 35)) {
      lastSwapTimeRef.current = Date.now();
      setIsViewSwapped((prev) => !prev);
      return;
    }

    // DRAG SNAP DETECTION:
    // User intentionally dragged window across the screen. Snap to closest corner!
    const midX = window.innerWidth / 2;
    const midY = window.innerHeight / 2;
    const isRight = clientX > midX;
    const isBottom = clientY > midY;

    if (!isRight && !isBottom) setPipCorner('top-left');
    else if (isRight && !isBottom) setPipCorner('top-right');
    else if (!isRight && isBottom) setPipCorner('bottom-left');
    else setPipCorner('bottom-right');
  };

  const handlePipPointerCancel = () => {
    dragRef.current = null;
    setDragOffset({ x: 0, y: 0, isDragging: false });
  };

  const handlePipClick = (e) => {
    e.stopPropagation();
    // Guard against double swap if pointerUp just fired within 350ms
    if (Date.now() - lastSwapTimeRef.current < 350) return;
    lastSwapTimeRef.current = Date.now();
    setIsViewSwapped((prev) => !prev);
  };

  const getPipCornerClasses = () => {
    switch (pipCorner) {
      case 'top-left':
        return 'top-20 left-4';
      case 'bottom-left':
        return 'bottom-28 left-4';
      case 'bottom-right':
        return 'bottom-28 right-4';
      case 'top-right':
      default:
        return 'top-20 right-4';
    }
  };

  const getResolutionLabel = () => {
    const h = videoResolution.height;
    if (h >= 1080) return '1080p FHD';
    if (h >= 720) return '720p HD';
    if (h > 0) return `${h}p`;
    return 'HD';
  };

  const isInsecureRemote =
    typeof window !== 'undefined' &&
    !window.isSecureContext &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1';

  // Mirroring logic:
  // - Front camera ('user'): mirrored by default (natural selfie mirror)
  // - Back camera ('environment'): NEVER mirrored (door on left stays on left, matching real world)
  // - Screen sharing / synthetic: NEVER mirrored
  // - Manual override: allows user to toggle mirroring anytime via button
  const trackFacingMode = localStream?.getVideoTracks()[0]?.getSettings?.()?.facingMode;
  const isFrontCamera = trackFacingMode
    ? trackFacingMode === 'user'
    : facingMode === 'user';

  const shouldMirrorLocal =
    !localStream?._isSynthetic &&
    !isScreenSharing &&
    (isManualMirror !== null ? isManualMirror : isFrontCamera);

  const isPrimaryMirrored = isViewSwapped && shouldMirrorLocal;
  const isSecondaryMirrored = !isViewSwapped && shouldMirrorLocal;

  return (
    <div
      onClick={handleScreenTap}
      className="relative w-full h-screen bg-[#0b141a] overflow-hidden flex flex-col justify-between select-none"
    >
      {/* Dedicated audio element for remote WebRTC audio */}
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Primary Video (Full Bleed Background - muted so browser never blocks rendering) */}
      <div className="absolute inset-0 bg-black flex items-center justify-center">
        <video
          ref={primaryVideoRef}
          autoPlay
          playsInline
          muted
          onLoadedMetadata={handleVideoMetadata}
          onResize={handleVideoMetadata}
          className={`w-full h-full object-cover transition-all duration-300 ${
            isPrimaryMirrored ? 'transform scale-x-[-1]' : ''
          }`}
        />

        {/* Remote placeholder if remote video is connecting or idle */}
        {callStatus !== 'connected' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0b141a]/95 backdrop-blur-md p-6 text-center space-y-4 z-10">
            <div className="w-24 h-24 rounded-full bg-[#202c33] border-2 border-[#00a884] flex items-center justify-center text-[#00a884] text-3xl font-bold animate-pulse shadow-2xl">
              {calleeName[0]?.toUpperCase() || 'C'}
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#e9edef]">{calleeName}</h2>
              <p className="text-sm text-[#00a884] font-medium mt-1 uppercase tracking-wider">
                {callStatus === 'getting_media' && 'Accessing HD Camera...'}
                {callStatus === 'ringing' && `Ringing... (${ringingSeconds}s)`}
                {callStatus === 'connecting' && 'Establishing P2P Connection...'}
                {callStatus === 'declined' && 'Call Declined'}
                {callStatus === 'missed' && 'No Answer (Call Missed)'}
                {callStatus === 'ended' && 'Call Ended'}
                {callStatus === 'error' && 'Connection Error'}
              </p>
            </div>

            {errorMessage && (
              <div className="max-w-xs p-3.5 rounded-2xl bg-[#ea0038]/15 border border-[#ea0038]/30 text-[#ea0038] text-xs flex items-center space-x-2 text-left">
                <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Peer Disconnected / Offline Notice Banner */}
      {peerOfflineNotice && (
        <div className="absolute top-16 left-4 right-4 z-30 max-w-md mx-auto p-3 rounded-2xl bg-[#ea0038]/90 text-white text-xs flex items-center justify-between shadow-2xl backdrop-blur-md animate-fadeIn">
          <div className="flex items-center space-x-2">
            <WifiOff className="w-4 h-4 flex-shrink-0" />
            <span>Connection weak or peer momentarily disconnected...</span>
          </div>
          <button
            onClick={handleEndCall}
            className="px-2.5 py-1 bg-white text-[#ea0038] font-bold rounded-lg ml-2 hover:bg-neutral-100 cursor-pointer"
          >
            End
          </button>
        </div>
      )}

      {/* Insecure HTTP Notice Banner for Mobile */}
      {isInsecureRemote && (
        <div className="absolute top-16 left-4 right-4 z-40 max-w-md mx-auto p-2.5 rounded-xl bg-amber-600/90 text-white text-xs flex items-center justify-between shadow-xl backdrop-blur-sm animate-fadeIn">
          <span>⚠️ Mobile camera blocked on HTTP. Please open <b>https://{window.location.hostname}:5173/</b></span>
        </div>
      )}

      {/* Audio Blocked Tap-To-Unmute Banner */}
      {audioBlocked && (
        <div className="absolute top-28 left-4 right-4 z-40 max-w-md mx-auto p-3 rounded-2xl bg-[#00a884] text-[#111b21] font-bold text-xs flex items-center justify-between shadow-2xl animate-bounce">
          <div className="flex items-center space-x-2">
            <Volume2 className="w-5 h-5 flex-shrink-0 text-[#111b21]" />
            <span>Audio paused by browser policy. Tap anywhere to unmute.</span>
          </div>
          <button
            onClick={handleScreenTap}
            className="px-3 py-1 bg-[#111b21] text-white rounded-xl text-xs font-semibold cursor-pointer"
          >
            Unmute
          </button>
        </div>
      )}

      {/* Technical Quality Stats Popover */}
      {showStats && (
        <div className="absolute top-18 left-4 z-40 w-72 p-4 rounded-2xl bg-[#111b21]/95 border border-white/10 shadow-2xl backdrop-blur-md text-xs text-[#e9edef] space-y-2.5 animate-fadeIn">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <div className="flex items-center space-x-1.5 font-bold text-[#00a884]">
              <Activity className="w-4 h-4" />
              <span>Call Quality & Stats</span>
            </div>
            <button onClick={() => setShowStats(false)} className="text-neutral-400 hover:text-white cursor-pointer">
              ✕
            </button>
          </div>
          <div className="space-y-1.5">
            <div className="flex justify-between">
              <span className="text-neutral-400">Resolution:</span>
              <span className="font-semibold text-emerald-400">
                {videoResolution.width > 0 ? `${videoResolution.width} x ${videoResolution.height}` : '1080p Full HD'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-400">Target Bitrate:</span>
              <span className="font-semibold">3.5 Mbps (HD Boost)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-400">Frame Rate:</span>
              <span className="font-semibold">30 FPS Smooth</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-400">Connection:</span>
              <span className="font-semibold text-emerald-400">P2P WebRTC Direct</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-400">Camera View:</span>
              <span className="font-semibold text-emerald-400">
                {isFrontCamera ? 'Front Camera' : 'Rear Camera'} • {shouldMirrorLocal ? 'Mirrored' : 'Natural'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-400">Audio Processing:</span>
              <span className="font-semibold">Echo Cancelled</span>
            </div>
          </div>
        </div>
      )}

      {/* Top Header Bar */}
      <div className="relative z-20 p-4 flex items-center justify-between bg-gradient-to-b from-black/80 via-black/40 to-transparent">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-full bg-[#00a884]/20 flex items-center justify-center text-[#00a884] font-bold text-sm">
            {calleeName[0]?.toUpperCase() || 'C'}
          </div>
          <div>
            <h3 className="font-semibold text-white text-sm leading-tight">
              {isViewSwapped ? `You (Self View) • with ${calleeName}` : calleeName}
            </h3>
            <div className="flex items-center space-x-1.5 text-xs text-neutral-300">
              {callStatus === 'connected' ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-[#00a884] inline-block animate-pulse" />
                  <span>{formatTimer(callDuration)}</span>
                </>
              ) : (
                <span className="capitalize">{callStatus}</span>
              )}
            </div>
          </div>
        </div>

        {/* Header Right Badges */}
        <div className="flex items-center space-x-2">
          {/* Mirror Flip Toggle Button */}
          <button
            onClick={() => setIsManualMirror((prev) => (prev === null ? !shouldMirrorLocal : !prev))}
            className={`flex items-center space-x-1 text-[11px] font-semibold px-2.5 py-1 rounded-full border backdrop-blur-md cursor-pointer transition-all ${
              shouldMirrorLocal
                ? 'text-neutral-300 bg-black/50 border-white/10 hover:bg-white/10'
                : 'text-emerald-400 bg-emerald-950/60 border-emerald-500/40 hover:bg-emerald-900/60'
            }`}
            title="Toggle horizontal mirror"
          >
            <FlipHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{shouldMirrorLocal ? 'Mirrored' : 'Natural'}</span>
          </button>

          {/* HD Quality Badge */}
          <button
            onClick={() => setShowStats(!showStats)}
            className="flex items-center space-x-1 text-[11px] font-bold text-emerald-400 bg-black/50 hover:bg-emerald-950/80 px-2.5 py-1 rounded-full border border-emerald-500/30 backdrop-blur-md cursor-pointer transition-all shadow-lg"
            title="Click for technical stats"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span>{getResolutionLabel()}</span>
          </button>

          {/* WebRTC P2P Tag */}
          <div className="hidden sm:flex items-center space-x-1 text-[11px] text-neutral-300 bg-black/50 px-2.5 py-1 rounded-full border border-white/10 backdrop-blur-md">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00a884]" />
            <span>Encrypted</span>
          </div>

          {/* Fullscreen Button */}
          <button
            onClick={toggleFullscreen}
            className="p-1.5 rounded-full bg-black/50 hover:bg-white/20 text-white border border-white/10 backdrop-blur-md transition-all cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Draggable Picture-in-Picture Floating Video Preview */}
      <div
        onPointerDown={handlePipPointerDown}
        onPointerMove={handlePipPointerMove}
        onPointerUp={handlePipPointerUp}
        onPointerCancel={handlePipPointerCancel}
        onClick={handlePipClick}
        style={{
          touchAction: 'none',
          transform: dragOffset.isDragging
            ? `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`
            : 'none',
        }}
        className={`absolute z-30 w-28 h-40 sm:w-36 sm:h-52 rounded-2xl overflow-hidden shadow-2xl border-2 border-[#222e35] bg-[#111b21] cursor-pointer group transition-transform touch-none select-none ${
          !dragOffset.isDragging ? 'duration-200' : ''
        } ${getPipCornerClasses()}`}
        title="Tap to swap views • Drag to move"
      >
        <video
          ref={secondaryVideoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover pointer-events-none ${
            isSecondaryMirrored ? 'transform scale-x-[-1]' : ''
          }`}
        />

        {/* Swap badge overlay on top right */}
        <div className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/60 text-[#00a884] backdrop-blur-sm pointer-events-none transition-transform group-hover:scale-110">
          <Layers className="w-3.5 h-3.5" />
        </div>

        {/* Swap indicator tooltip on hover */}
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-white text-[11px] font-semibold transition-opacity pointer-events-none">
          <Layers className="w-5 h-5 mb-1 text-[#00a884]" />
          <span>Tap to Swap</span>
        </div>

        {/* Video Off Overlay */}
        {((!isViewSwapped && isVideoOff) || (isViewSwapped && callStatus !== 'connected')) && (
          <div className="absolute inset-0 bg-[#111b21] flex items-center justify-center text-xs text-[#8696a0]">
            Camera Off
          </div>
        )}

        {/* Bottom Label Badge */}
        <div className="absolute bottom-1.5 left-2 text-[10px] font-semibold bg-black/70 px-2 py-0.5 rounded-full text-white backdrop-blur-sm pointer-events-none flex items-center space-x-1">
          <span>{!isViewSwapped ? 'You' : calleeName}</span>
        </div>
      </div>

      {/* Floating Call Controls Dock */}
      <div className="relative z-20 p-3 sm:p-6 flex items-center justify-center bg-gradient-to-t from-black/90 via-black/50 to-transparent">
        <div className="flex items-center space-x-2 sm:space-x-4 bg-[#111b21]/95 backdrop-blur-xl px-3 py-2.5 sm:px-5 sm:py-3 rounded-full border border-white/10 shadow-2xl">
          {/* Mute Mic Button */}
          <button
            onClick={toggleMute}
            className={`p-2.5 sm:p-3.5 rounded-full transition-all active:scale-95 cursor-pointer ${
              isMuted
                ? 'bg-[#ea0038] text-white shadow-lg shadow-[#ea0038]/30'
                : 'bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef]'
            }`}
            title={isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {/* Toggle Video Button */}
          <button
            onClick={toggleVideo}
            className={`p-2.5 sm:p-3.5 rounded-full transition-all active:scale-95 cursor-pointer ${
              isVideoOff
                ? 'bg-[#ea0038] text-white shadow-lg shadow-[#ea0038]/30'
                : 'bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef]'
            }`}
            title={isVideoOff ? 'Turn Video On' : 'Turn Video Off'}
          >
            {isVideoOff ? <VideoOff className="w-5 h-5" /> : <VideoIcon className="w-5 h-5" />}
          </button>

          {/* Flip Camera Button (Front / Back) */}
          <button
            onClick={handleSwitchCamera}
            disabled={isScreenSharing}
            className={`p-2.5 sm:p-3.5 rounded-full transition-all active:scale-95 cursor-pointer ${
              isScreenSharing
                ? 'bg-[#202c33]/50 text-neutral-500 cursor-not-allowed'
                : 'bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef]'
            }`}
            title="Flip Camera (Front / Back)"
          >
            <SwitchCamera className="w-5 h-5" />
          </button>

          {/* Screen Share Button (WhatsApp Desktop feature - only rendered if browser supports getDisplayMedia) */}
          {typeof navigator !== 'undefined' && navigator.mediaDevices?.getDisplayMedia && (
            <button
              onClick={handleToggleScreenShare}
              className={`p-2.5 sm:p-3.5 rounded-full transition-all active:scale-95 cursor-pointer ${
                isScreenSharing
                  ? 'bg-[#00a884] text-[#111b21] shadow-lg shadow-[#00a884]/40 font-bold'
                  : 'bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef]'
              }`}
              title={isScreenSharing ? 'Stop Screen Sharing' : 'Share Screen'}
            >
              {isScreenSharing ? <ScreenShareOff className="w-5 h-5" /> : <ScreenShare className="w-5 h-5" />}
            </button>
          )}

          {/* Swap Views Button */}
          <button
            onClick={() => {
              lastSwapTimeRef.current = Date.now();
              setIsViewSwapped((prev) => !prev);
            }}
            className={`p-2.5 sm:p-3.5 rounded-full transition-all active:scale-95 cursor-pointer ${
              isViewSwapped
                ? 'bg-[#00a884] text-[#111b21] shadow-lg shadow-[#00a884]/30'
                : 'bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef]'
            }`}
            title="Swap Primary & Secondary Views"
          >
            <Layers className="w-5 h-5" />
          </button>

          {/* End Call Button (Distinct Red Circular) */}
          <button
            onClick={handleEndCall}
            className="p-2.5 sm:p-3.5 rounded-full bg-[#ea0038] hover:bg-[#d00030] text-white shadow-lg shadow-[#ea0038]/40 transition-all active:scale-90 cursor-pointer"
            title="End Call"
          >
            <PhoneOff className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
}
