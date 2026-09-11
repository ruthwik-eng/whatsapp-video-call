import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useIncomingCall } from './hooks/useIncomingCall';
import { usePresence } from './hooks/usePresence';
import ProtectedRoute from './routes/ProtectedRoute';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Contacts from './pages/Contacts';
import Call from './pages/Call';
import IncomingCallOverlay from './components/IncomingCallOverlay';
import { isFirebaseConfigured } from './lib/firebase';
import { AlertTriangle, KeyRound, ExternalLink } from 'lucide-react';

function MissingConfigScreen() {
  return (
    <div className="min-h-screen bg-[#0b141a] text-[#e9edef] flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-[#111b21] border border-white/10 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center space-x-3">
          <div className="w-12 h-12 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center flex-shrink-0">
            <KeyRound className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Firebase Setup Required on Vercel</h1>
            <p className="text-xs text-neutral-400">Environment variables are missing in your deployment</p>
          </div>
        </div>

        <div className="bg-[#202c33]/60 rounded-xl p-4 border border-white/5 space-y-3 text-xs leading-relaxed text-neutral-300">
          <p>
            Vite bundles environment variables at build time. Because your local <code className="text-[#00a884]">.env</code> is protected by gitignore, Vercel needs these variables in your project settings.
          </p>
          <div className="space-y-1.5 font-mono text-[11px] bg-black/40 p-3 rounded-lg text-emerald-400">
            <div>VITE_FIREBASE_API_KEY</div>
            <div>VITE_FIREBASE_AUTH_DOMAIN</div>
            <div>VITE_FIREBASE_PROJECT_ID</div>
            <div>VITE_FIREBASE_STORAGE_BUCKET</div>
            <div>VITE_FIREBASE_MESSAGING_SENDER_ID</div>
            <div>VITE_FIREBASE_APP_ID</div>
          </div>
        </div>

        <div className="space-y-2 text-xs text-neutral-300">
          <p className="font-semibold text-white">How to fix this:</p>
          <ol className="list-decimal list-inside space-y-1 text-neutral-400">
            <li>Go to <strong className="text-white">Vercel Dashboard &gt; Settings &gt; Environment Variables</strong>.</li>
            <li>Add the 6 keys above with values from your local <code className="text-[#00a884]">.env</code>.</li>
            <li>Click <strong className="text-white">Deployments &gt; Redeploy</strong>.</li>
            <li>In Firebase Console &gt; Auth &gt; Settings, add <strong className="text-[#00a884]">whatsapp-video-call.vercel.app</strong> to Authorized Domains.</li>
          </ol>
        </div>
      </div>
    </div>
  );
}

function AppContent() {
  const { currentUser } = useAuth();
  // App-wide presence: keeps user online while browsing contacts or in a video call
  usePresence(currentUser);

  const { incomingCall, declineCall } = useIncomingCall(currentUser);

  return (
    <>
      <Routes>
        {/* Public Authentication Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />

        {/* Protected Calling & Contacts Routes */}
        <Route element={<ProtectedRoute />}>
          <Route path="/contacts" element={<Contacts />} />
          <Route path="/call/:callId?" element={<Call />} />
          <Route path="/" element={<Navigate to="/contacts" replace />} />
        </Route>

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/contacts" replace />} />
      </Routes>

      {/* Global Real-time Incoming Call Overlay */}
      <IncomingCallOverlay
        incomingCall={incomingCall}
        onDecline={declineCall}
      />
    </>
  );
}

export default function App() {
  if (!isFirebaseConfigured) {
    return <MissingConfigScreen />;
  }

  return (
    <BrowserRouter>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </BrowserRouter>
  );
}
