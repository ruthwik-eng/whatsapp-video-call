import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute() {
  const { currentUser, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0b141a] text-[#e9edef] flex flex-col items-center justify-center space-y-4">
        <div className="w-10 h-10 border-3 border-[#222e35] border-t-[#00a884] rounded-full animate-spin"></div>
        <p className="text-xs text-[#8696a0] tracking-wider uppercase font-medium">Loading...</p>
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
