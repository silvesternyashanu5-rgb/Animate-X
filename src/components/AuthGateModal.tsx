import React, { useState } from 'react';
import { Film, Layers, Sparkles, WifiOff } from 'lucide-react';

interface AuthGateModalProps {
  onGoogleSignIn: () => Promise<void>;
  onContinueOffline: () => void;
  authError: string | null;
}

export const AuthGateModal: React.FC<AuthGateModalProps> = ({
  onGoogleSignIn,
  onContinueOffline,
  authError,
}) => {
  const [signingIn, setSigningIn] = useState(false);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await onGoogleSignIn();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#111215] text-[#F4F5F7] flex flex-col justify-center items-center px-5 py-10">
      <div className="w-full max-w-lg bg-[#1A1C22] border border-white/10 rounded-3xl p-7 sm:p-9 space-y-7 shadow-2xl shadow-black/60">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FF5A36] flex items-center justify-center text-white shadow-lg shadow-[#FF5A36]/25">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F5F7] text-balance">
                Animate X
              </h1>
              <p className="text-xs text-[#9CA3AF]">
                2D Flipbook Animation Studio
              </p>
            </div>
          </div>

          <p className="text-sm sm:text-base text-[#C9CDD6] leading-relaxed pt-1">
            Sketch frame-by-frame with unlimited layers, onion skinning, audio
            waveform sync, and clean exports—free and without watermarks.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#9CA3AF]">
          <div className="flex items-start gap-2.5 bg-[#111215]/70 border border-white/5 rounded-2xl p-3.5">
            <Layers className="w-4 h-4 text-[#FF5A36] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#F4F5F7]">Unlimited Layers</div>
              <div className="mt-0.5">Clipping masks, Multiply &amp; Glow</div>
            </div>
          </div>
          <div className="flex items-start gap-2.5 bg-[#111215]/70 border border-white/5 rounded-2xl p-3.5">
            <Sparkles className="w-4 h-4 text-[#FF5A36] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#F4F5F7]">21 Brushes &amp; Erasers</div>
              <div className="mt-0.5">Pinch zoom, rotate &amp; stabilizer</div>
            </div>
          </div>
        </div>

        {authError && (
          <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-4 py-3">
            {authError}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#FF5A36] hover:bg-[#ff6d4d] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-3 transition-colors shadow-lg shadow-[#FF5A36]/20"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>

          <button
            type="button"
            onClick={onContinueOffline}
            className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#242730] hover:bg-[#2d313c] border border-white/10 text-[#F4F5F7] font-medium text-sm flex items-center justify-center gap-2.5 transition-colors"
          >
            <WifiOff className="w-4 h-4 text-[#9CA3AF]" />
            <span>Continue Offline (Local Studio)</span>
          </button>
        </div>

        <p className="text-xs text-center text-[#8B919E]">
          Your drawings auto-save offline in this browser. Sign in with Google
          anytime to back up project manifests to your account.
        </p>
      </div>
    </div>
  );
};
