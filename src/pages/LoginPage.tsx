import React, { useState } from 'react';
import { Building2, ShieldCheck, KeyRound, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export const LoginPage: React.FC = () => {
  const { signInWithGoogle, authError } = useAuth();
  const [signingIn, setSigningIn] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch {
      // Handled by AuthContext
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Left Architectural Showcase Panel — GM University Campus */}
      <div className="relative lg:col-span-7 bg-[#0F1D3A] overflow-hidden flex flex-col justify-between min-h-[360px] lg:min-h-screen">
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
        {/* Measured scrim preserving the sunlit campus clock tower while keeping text crisp */}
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
            fees, biometric attendance, visitor gate logs, and maintenance requests.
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
      <div className="lg:col-span-5 flex flex-col justify-center px-8 py-12 sm:px-14 lg:px-16 bg-slate-50">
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
            Sign in to your account
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Use your institutional Google account. Hostel wardens enter the Admin Dashboard while
            residents are routed directly to the Student Portal.
          </p>

          {authError && (
            <div className="mt-6 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {authError}
            </div>
          )}

          <div className="mt-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <button
              type="button"
              onClick={handleLogin}
              disabled={signingIn}
              className="w-full inline-flex items-center justify-center gap-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 px-5 py-3 text-sm font-medium text-white transition-colors whitespace-nowrap"
            >
              {signingIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  Continue with Google Sign-In
                </>
              )}
            </button>

            <div className="pt-4 border-t border-slate-100 space-y-3 text-xs text-slate-600">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <p>
                  <span className="font-medium text-slate-900">Warden &amp; Admin Desk:</span>{' '}
                  Manage student registry, room inventory, transactional allocations, fee receipts,
                  visitors, attendance, and CSV reports.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <Building2 className="w-4 h-4 text-[#0F1D3A] shrink-0 mt-0.5" />
                <p>
                  <span className="font-medium text-slate-900">Resident Student Portal:</span> View
                  your allocated room, fee ledger, official notices, attendance logs, and raise
                  maintenance tickets.
                </p>
              </div>
            </div>
          </div>

          <p className="mt-8 text-xs text-slate-400">
            GM University · GMU Stay Hostel Administration Portal
          </p>
        </div>
      </div>
    </div>
  );
};
