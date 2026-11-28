import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected studio error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#111215] text-[#F4F5F7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#1A1C22] border border-white/10 rounded-2xl p-6 space-y-4">
            <h1 className="text-xl font-semibold text-[#F4F5F7]">
              Studio Recovery
            </h1>
            <p className="text-sm text-[#9CA3AF] leading-relaxed">
              Animate X encountered an unexpected error. Your local animation
              frames remain safely stored on this device.
            </p>
            <div className="text-xs font-mono text-rose-300 bg-black/30 rounded-xl p-3 overflow-auto max-h-32">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-[#FF5A36] hover:bg-[#ff6d4d] text-white font-semibold text-sm transition-colors"
            >
              Reload Animate X
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
