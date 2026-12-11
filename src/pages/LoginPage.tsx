import React, { useEffect, useState } from 'react';
import {
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

type AuthMode = 'login' | 'register' | 'setup-admin';

export const LoginPage: React.FC = () => {
  const {
    login,
    registerStudent,
    setupAdmin,
    needsAdminSetup,
    authError,
    clearAuthError,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(needsAdminSetup ? 'setup-admin' : 'login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (needsAdminSetup) {
      setMode('setup-admin');
    } else if (mode === 'setup-admin') {
      setMode('login');
    }
  }, [needsAdminSetup, mode]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setLocalError(null);
    clearAuthError();
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (mode !== 'login') {
      if (fullName.trim().length < 2) {
        setLocalError('Please enter your full name.');
        return;
      }
      if (password.length < 8) {
        setLocalError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'setup-admin') {
        await setupAdmin(fullName.trim(), email.trim(), password);
      } else if (mode === 'register') {
        await registerStudent(fullName.trim(), email.trim(), password);
      } else {
        await login(email.trim(), password);
      }
    } catch {
      // Handled by AuthContext
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Left Architectural Showcase Panel — GM University Campus */}
      <div className="relative lg:col-span-7 bg-[#0F1D3A] overflow-hidden flex flex-col justify-between min-h-[340px] lg:min-h-screen">
        {!imgFailed ? (
          <img
            src="/assets/aistudio/image_dce531a7.png"
            alt="GM University Engineering Block Campus"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0F1D3A] via-[#172B54] to-[#0B152A]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B152B]/95 via-[#0F1D3A]/40 to-[#0B152B]/45" />

        <div className="relative z-10 p-8 lg:p-10 flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#5A181F] ring-1 ring-amber-300/50 shadow-md shrink-0">
            <img
              src="/assets/aistudio/image_7c0c318b.png"
              alt="GM University Logo"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <span className="block text-xl font-bold text-white font-display tracking-tight leading-none">
              GMU Stay
            </span>
            <span className="block text-xs text-amber-200/95 font-medium mt-1">
              GM University · Hostel Management
            </span>
          </div>
        </div>

        <div className="relative z-10 p-8 lg:p-10 max-w-xl">
          <h1
            className="text-3xl lg:text-4xl font-semibold text-white font-display leading-tight tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            Smart Residential Living at GM University
          </h1>
          <p className="mt-3.5 text-sm lg:text-base text-slate-100 leading-relaxed">
            One unified portal for wardens and residents to manage rooms, bed allocations, hostel
            fees, mess meals, security food deliveries, visitor logs, and maintenance requests.
          </p>

          <div className="mt-7 pt-5 border-t border-white/20 grid grid-cols-3 gap-6 text-white">
            <div>
              <p className="text-xs text-slate-300">Hostel Blocks</p>
              <p className="mt-1 text-lg font-semibold font-mono tabular-nums">Blocks A–C</p>
            </div>
            <div>
              <p className="text-xs text-slate-300">Portal Access</p>
              <p className="mt-1 text-lg font-semibold font-display">Admin &amp; Student</p>
            </div>
            <div>
              <p className="text-xs text-slate-300">University</p>
              <p className="mt-1 text-lg font-semibold font-display">GM University</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Sign-In Form Panel */}
      <div className="lg:col-span-5 flex flex-col justify-center px-8 py-10 sm:px-14 lg:px-16 bg-slate-50">
        <div className="w-full max-w-md mx-auto">
          <div className="flex items-center gap-3.5 mb-6">
            <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#5A181F] border border-amber-700/30 shadow-xs shrink-0">
              <img
                src="/assets/aistudio/image_7c0c318b.png"
                alt="GM University Emblem"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <p className="text-base font-bold text-slate-900 font-display tracking-tight">
                GMU Stay
              </p>
              <p className="text-xs text-[#6B1D24] font-medium">
                GM University · Innovating Minds
              </p>
            </div>
          </div>

          <h2 className="text-2xl font-semibold text-slate-900 font-display tracking-tight">
            {mode === 'setup-admin'
              ? 'Set up Admin Login'
              : mode === 'register'
                ? 'Create Student Account'
                : 'Sign in to your account'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
            {mode === 'setup-admin'
              ? 'Create your administrator email and password once to activate normal login for GMU Stay.'
              : mode === 'register'
                ? 'Use the email registered with the hostel office to view your room, fees, mess menu, and notices.'
                : 'Enter your email and password. Wardens open the Admin Dashboard and students open the Student Portal.'}
          </p>

          {/* Mode Switcher */}
          <div className="mt-6 flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg">
            {needsAdminSetup && (
              <button
                type="button"
                onClick={() => switchMode('setup-admin')}
                className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'setup-admin'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Admin Setup
              </button>
            )}
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Student Sign Up
            </button>
          </div>

          {displayError && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {displayError}
            </div>
          )}

          <div className="mt-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode !== 'login' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={mode === 'setup-admin' ? 'Hostel Warden Name' : 'Student Full Name'}
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@gmuniversity.edu"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={mode === 'login' ? 1 : 8}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'login' ? 'Enter your password' : 'Minimum 8 characters'}
                    className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode !== 'login' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-5 py-2.5 text-sm font-medium text-white transition-colors whitespace-nowrap"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {mode === 'setup-admin'
                      ? 'Saving Admin Account...'
                      : mode === 'register'
                        ? 'Creating Account...'
                        : 'Signing in...'}
                  </>
                ) : mode === 'setup-admin' ? (
                  'Set Admin Password & Continue'
                ) : mode === 'register' ? (
                  'Create Student Account'
                ) : (
                  'Sign In'
                )}
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 space-y-2.5 text-xs text-slate-600">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <p>
                  <span className="font-medium text-slate-900">Warden &amp; Admin Desk:</span>{' '}
                  Manage students, rooms, allocations, fees, mess menu, lost items, and food
                  deliveries.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <Building2 className="w-4 h-4 text-[#0F1D3A] shrink-0 mt-0.5" />
                <p>
                  <span className="font-medium text-slate-900">Resident Student Portal:</span> View
                  room details, fee payments, daily mess menu, food delivery desk, and notices.
                </p>
              </div>
            </div>
          </div>

          <p className="mt-6 text-xs text-slate-400">
            GM University · GMU Stay Hostel Administration Portal
          </p>
        </div>
      </div>
    </div>
  );
};
