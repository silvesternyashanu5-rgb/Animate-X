import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Share2,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallControlsProps {
  compact?: boolean;
}

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="bg-amber-500/15 border-b border-amber-500/25 px-4 py-2 text-xs text-amber-200 flex items-center justify-center gap-2"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-400" />
      <span>Offline mode — animations save locally on your device</span>
    </div>
  );
};

export const PWAInstallControls: React.FC<PWAInstallControlsProps> = () => {
  const {
    canNativeInstall,
    isInstalled,
    isIOS,
    appUrl,
    promptInstall,
  } = usePWAInstall();

  const [modalOpen, setModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = appUrl;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Animate X — 2D Flipbook Studio',
          text: 'Draw frame-by-frame 2D animations for free with Animate X.',
          url: appUrl,
        });
        return;
      } catch {
        // Fallback to copy if user dismisses share sheet
      }
    }
    await handleCopyLink();
  };

  const handleInstallClick = async () => {
    if (canNativeInstall) {
      const result = await promptInstall();
      if (result === 'accepted') return;
    }
    setModalOpen(true);
  };

  return (
    <>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          aria-label="App link and share options"
          title="Copy or share app link"
          className="min-h-[40px] min-w-[40px] sm:px-3 rounded-xl bg-[#1A1C22] hover:bg-[#242730] border border-white/10 text-xs font-medium text-[#C9CDD6] flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <Link2 className="w-3.5 h-3.5 text-[#FF5A36]" />
          <span className="hidden md:inline">App Link</span>
        </button>

        {!isInstalled && (
          <button
            type="button"
            onClick={handleInstallClick}
            aria-label="Install Animate X app"
            className="min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-[#1A1C22] hover:bg-[#242730] border border-[#FF5A36]/40 text-xs font-semibold text-[#F4F5F7] flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#FF5A36]" />
            <span>Install</span>
          </button>
        )}
      </div>

      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install and share Animate X"
        >
          <div className="w-full sm:max-w-md bg-[#1A1C22] border-t sm:border border-white/12 rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="Animate X app icon"
                  className="w-11 h-11 rounded-2xl border border-white/10 shrink-0"
                />
                <div>
                  <h2 className="text-base font-bold text-[#F4F5F7]">
                    Install & Share Animate X
                  </h2>
                  <p className="text-xs text-[#9CA3AF]">
                    Offline-ready app · Zero watermarks
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close install dialog"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-[#242730] text-[#9CA3AF] hover:text-white flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Direct App Link Card */}
            <div className="bg-[#111215] border border-white/10 rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#FF5A36]">
                  App Link
                </span>
                <a
                  href={appUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-[#C9CDD6] hover:text-white inline-flex items-center gap-1"
                >
                  <span>Open standalone</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="bg-[#1A1C22] border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-[#D1D5DB] break-all select-all">
                {appUrl}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="min-h-[42px] px-3 rounded-xl bg-[#242730] hover:bg-[#2d313d] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#FF5A36]" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="min-h-[42px] px-3 rounded-xl bg-[#242730] hover:bg-[#2d313d] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#FF5A36]" />
                  <span>Share Link</span>
                </button>
              </div>
            </div>

            {/* Native install CTA when available, else clear device steps */}
            {canNativeInstall ? (
              <button
                type="button"
                onClick={async () => {
                  const res = await promptInstall();
                  if (res === 'accepted') setModalOpen(false);
                }}
                className="w-full min-h-[46px] rounded-2xl bg-[#FF5A36] hover:bg-[#ff6d4d] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-lg shadow-[#FF5A36]/25"
              >
                <Download className="w-4 h-4" />
                <span>Install Animate X Now</span>
              </button>
            ) : (
              <div className="bg-[#111215] border border-white/10 rounded-2xl p-3.5 space-y-2 text-xs text-[#C9CDD6]">
                <div className="flex items-center gap-2 font-semibold text-[#F4F5F7]">
                  <Smartphone className="w-4 h-4 text-[#FF5A36]" />
                  <span>
                    {isIOS
                      ? 'Install on iPhone / iPad (Safari)'
                      : 'Install on Phone or Desktop'}
                  </span>
                </div>
                {isIOS ? (
                  <ol className="list-decimal list-inside space-y-1 text-[#9CA3AF]">
                    <li>
                      Tap <strong className="text-[#F4F5F7]">Open standalone</strong> above in Safari.
                    </li>
                    <li>
                      Tap the <strong className="text-[#F4F5F7]">Share</strong> button at the bottom bar.
                    </li>
                    <li>
                      Choose <strong className="text-[#F4F5F7]">Add to Home Screen</strong>.
                    </li>
                  </ol>
                ) : (
                  <ol className="list-decimal list-inside space-y-1 text-[#9CA3AF]">
                    <li>
                      Tap <strong className="text-[#F4F5F7]">Open standalone</strong> above in Chrome/Edge.
                    </li>
                    <li>
                      Open browser menu (<strong className="text-[#F4F5F7]">⋮</strong>) or address-bar install icon.
                    </li>
                    <li>
                      Tap <strong className="text-[#F4F5F7]">Install app</strong> / <strong className="text-[#F4F5F7]">Add to Home screen</strong>.
                    </li>
                  </ol>
                )}
              </div>
            )}
          </div>
        </div>,
          document.body
        )}
    </>
  );
};
