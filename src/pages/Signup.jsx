import React, { useState } from 'react';
import { Link, useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Video, Mail, Lock, User, AlertCircle, ArrowRight } from 'lucide-react';

export default function Signup() {
  const { currentUser, signup } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // If already authenticated, redirect to Contacts immediately
  if (currentUser) {
    return <Navigate to="/contacts" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!displayName.trim()) {
      setError('Please enter your full name or nickname.');
      return;
    }
    if (!email.trim() || !password) {
      setError('Please provide a valid email and password.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    try {
      setError('');
      setSubmitting(true);
      await signup(email, password, displayName);
      navigate('/contacts');
    } catch (err) {
      console.error('Signup error:', err);
      if (err.code === 'auth/email-already-in-use') {
        setError('This email address is already registered. Please sign in instead.');
      } else if (err.code === 'auth/invalid-email') {
        setError('Please enter a valid email address.');
      } else if (err.code === 'auth/weak-password') {
        setError('Password is too weak. Please use at least 6 characters.');
      } else if (err.code === 'auth/operation-not-allowed') {
        setError('Email/Password provider is not enabled in Firebase Console. Please enable it under Authentication > Sign-in method.');
      } else {
        setError(err.message || 'Failed to create an account. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b141a] text-[#e9edef] flex flex-col justify-center items-center px-4 py-8">
      {/* WhatsApp green decorative top accent */}
      <div className="fixed top-0 left-0 right-0 h-1.5 bg-[#00a884]" />

      <div className="w-full max-w-md bg-[#111b21] border border-[#222e35] rounded-2xl p-8 shadow-2xl space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex p-3.5 rounded-2xl bg-[#00a884]/15 text-[#00a884] mb-2 shadow-inner">
            <Video className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#e9edef]">Create an Account</h1>
          <p className="text-sm text-[#8696a0]">Connect instantly with your contacts via WebRTC</p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-3.5 rounded-xl bg-[#ea0038]/10 border border-[#ea0038]/30 flex items-start space-x-3 text-[#ea0038] text-sm">
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <span className="leading-snug">{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#8696a0] uppercase tracking-wider">Your Name</label>
            <div className="relative">
              <User className="w-4 h-4 text-[#8696a0] absolute left-3.5 top-3.5" />
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Alex Taylor"
                className="w-full bg-[#202c33] text-[#e9edef] placeholder-[#8696a0] pl-10 pr-4 py-2.5 rounded-xl border border-transparent focus:border-[#00a884] focus:outline-none transition-all text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#8696a0] uppercase tracking-wider">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#8696a0] absolute left-3.5 top-3.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full bg-[#202c33] text-[#e9edef] placeholder-[#8696a0] pl-10 pr-4 py-2.5 rounded-xl border border-transparent focus:border-[#00a884] focus:outline-none transition-all text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#8696a0] uppercase tracking-wider">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8696a0] absolute left-3.5 top-3.5" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full bg-[#202c33] text-[#e9edef] placeholder-[#8696a0] pl-10 pr-4 py-2.5 rounded-xl border border-transparent focus:border-[#00a884] focus:outline-none transition-all text-sm"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#8696a0] uppercase tracking-wider">Confirm Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8696a0] absolute left-3.5 top-3.5" />
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full bg-[#202c33] text-[#e9edef] placeholder-[#8696a0] pl-10 pr-4 py-2.5 rounded-xl border border-transparent focus:border-[#00a884] focus:outline-none transition-all text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full mt-2 bg-[#00a884] hover:bg-[#02906f] active:scale-[0.99] text-[#111b21] font-semibold py-3 px-4 rounded-xl flex items-center justify-center space-x-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#00a884]/20"
          >
            {submitting ? (
              <div className="w-5 h-5 border-2 border-[#111b21] border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>Create Account</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Footer switch to Login */}
        <div className="pt-4 border-t border-[#222e35] text-center text-sm text-[#8696a0]">
          Already have an account?{' '}
          <Link to="/login" className="text-[#00a884] hover:underline font-semibold">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
