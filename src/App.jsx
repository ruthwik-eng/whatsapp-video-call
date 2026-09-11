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
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </BrowserRouter>
  );
}
