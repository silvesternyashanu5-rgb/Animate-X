import React, { useState } from 'react';
import {
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import type { AudioTrackData, FrameData } from '../types/studio';

interface TimelineDockProps {
  frames: FrameData[];
  currentFrameIndex: number;
  fps: number;
  isPlaying: boolean;
  loop: boolean;
  hasCopiedFrame: boolean;
  audioTracks: AudioTrackData[];
  onSelectFrame: (index: number) => void;
  onTogglePlay: () => void;
  onToggleLoop: () => void;
  onAddBlankFrame: () => void;
  onDuplicateFrame: (index: number) => void;
  onCopyFrame: (index: number) => void;
  onPasteFrameAfter: (index: number) => void;
  onDeleteFrame: (index: number) => void;
  onChangeHold: (index: number, holdCount: number) => void;
  onOpenAudioStudio: () => void;
}

export const TimelineDock: React.FC<TimelineDockProps> = ({
  frames,
  currentFrameIndex,
  fps,
  isPlaying,
  loop,
  hasCopiedFrame,
  audioTracks,
  onSelectFrame,
  onTogglePlay,
  onToggleLoop,
  onAddBlankFrame,
  onDuplicateFrame,
  onCopyFrame,
  onPasteFrameAfter,
  onDeleteFrame,
  onChangeHold,
  onOpenAudioStudio,
}) => {
  const [frameMenuIndex, setFrameMenuIndex] = useState<number | null>(null);

  return (
    <section
      className="relative z-30 bg-[#1A1C22]/95 backdrop-blur-md border-t border-white/10 select-none"
      aria-label="Animation timeline and playback controls"
    >
      {/* Playback + Scrub Bar */}
      <div className="px-3 sm:px-4 py-1.5 flex items-center gap-2 sm:gap-3 border-b border-white/10">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
          className="min-h-[40px] min-w-[40px] rounded-xl bg-[#FF5A36] hover:bg-[#ff6d4d] text-white flex items-center justify-center shrink-0 transition-colors"
        >
          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>

        <button
          type="button"
          onClick={onToggleLoop}
          aria-label="Toggle loop playback"
          aria-pressed={loop}
          className={`min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
            loop
              ? 'bg-[#FF5A36]/20 border-[#FF5A36] text-[#FF5A36]'
              : 'bg-[#111215] border-white/10 text-[#9CA3AF] hover:text-white'
          }`}
        >
          <Repeat className="w-3.5 h-3.5" />
        </button>

        {/* Scrub Slider */}
        <div className="flex-1 flex items-center gap-2 min-w-0">
          <input
            type="range"
            min={0}
            max={Math.max(0, frames.length - 1)}
            value={currentFrameIndex}
            aria-label="Scrub animation frames"
            onChange={(e) => {
              setFrameMenuIndex(null);
              onSelectFrame(Number(e.target.value));
            }}
            className="w-full studio-range"
          />
        </div>

        <span className="text-xs font-mono text-[#C9CDD6] tabular-nums whitespace-nowrap shrink-0">
          F{currentFrameIndex + 1}/{frames.length} · {fps}fps
        </span>

        {/* Opens the upgraded Multi-Track Audio Studio Table */}
        <button
          type="button"
          onClick={onOpenAudioStudio}
          aria-label="Open audio studio editor"
          className="min-h-[38px] px-2.5 rounded-xl border bg-[#242730] hover:bg-[#2d313c] border-white/15 text-[#F4F5F7] text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <Music className="w-3.5 h-3.5 text-[#FF5A36]" />
          <span>Audio{audioTracks.length > 0 ? ` (${audioTracks.length})` : ''}</span>
        </button>
      </div>

      {/* Horizontal Frame Filmstrip */}
      <div className="px-3 py-2 flex items-center gap-2 overflow-x-auto studio-scroll">
        {frames.map((frame, idx) => {
          const isCurrent = idx === currentFrameIndex;
          return (
            <div key={frame.id} className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (isCurrent) {
                    setFrameMenuIndex(frameMenuIndex === idx ? null : idx);
                  } else {
                    setFrameMenuIndex(null);
                    onSelectFrame(idx);
                  }
                }}
                aria-label={`Frame ${idx + 1}${frame.holdCount > 1 ? ` held ${frame.holdCount}x` : ''}`}
                className={`relative w-16 h-11 rounded-xl border-2 overflow-hidden bg-[#111215] transition-all flex items-center justify-center ${
                  isCurrent
                    ? 'border-[#FF5A36] ring-2 ring-[#FF5A36]/30'
                    : 'border-white/10 hover:border-white/30'
                }`}
              >
                {frame.thumbnailDataUrl ? (
                  <img
                    src={frame.thumbnailDataUrl}
                    alt={`Frame ${idx + 1}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-[10px] font-mono text-[#6B7280]">
                    {idx + 1}
                  </span>
                )}
                <span className="absolute left-1 bottom-0.5 text-[10px] font-mono font-semibold text-white drop-shadow">
                  {idx + 1}
                </span>
                {frame.holdCount > 1 && (
                  <span className="absolute right-1 top-0.5 px-1 rounded bg-black/75 text-[9px] font-mono text-[#FF5A36]">
                    {frame.holdCount}x
                  </span>
                )}
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setFrameMenuIndex(null);
            onAddBlankFrame();
          }}
          aria-label="Add blank frame"
          className="min-w-[44px] h-11 rounded-xl border border-dashed border-white/25 hover:border-[#FF5A36] bg-[#111215]/70 hover:bg-[#FF5A36]/10 text-[#C9CDD6] hover:text-white flex items-center justify-center shrink-0 transition-colors"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {/* Frame Quick-Action Popover */}
      {frameMenuIndex !== null && frames[frameMenuIndex] && (
        <div
          className="absolute left-3 bottom-24 z-40 bg-[#242730] border border-white/15 rounded-2xl p-2.5 shadow-2xl flex flex-wrap items-center gap-1.5 max-w-[92vw]"
          role="dialog"
          aria-label={`Frame ${frameMenuIndex + 1} actions`}
        >
          <span className="text-[11px] font-mono text-[#9CA3AF] px-1.5">
            Frame {frameMenuIndex + 1}
          </span>
          <button
            type="button"
            onClick={() => {
              onDuplicateFrame(frameMenuIndex);
              setFrameMenuIndex(null);
            }}
            className="min-h-[36px] px-2.5 rounded-xl bg-[#1A1C22] hover:bg-white/10 text-xs text-[#F4F5F7] flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5 text-[#FF5A36]" />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onCopyFrame(frameMenuIndex);
              setFrameMenuIndex(null);
            }}
            className="min-h-[36px] px-2.5 rounded-xl bg-[#1A1C22] hover:bg-white/10 text-xs text-[#F4F5F7] flex items-center gap-1.5"
          >
            <ClipboardCopy className="w-3.5 h-3.5" />
            <span>Copy</span>
          </button>
          {hasCopiedFrame && (
            <button
              type="button"
              onClick={() => {
                onPasteFrameAfter(frameMenuIndex);
                setFrameMenuIndex(null);
              }}
              className="min-h-[36px] px-2.5 rounded-xl bg-[#1A1C22] hover:bg-white/10 text-xs text-[#F4F5F7] flex items-center gap-1.5"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Paste</span>
            </button>
          )}
          <div className="flex items-center gap-1 bg-[#1A1C22] rounded-xl px-2 min-h-[36px]">
            <span className="text-[11px] text-[#9CA3AF]">Hold</span>
            <button
              type="button"
              aria-label="Decrease frame hold"
              onClick={() =>
                onChangeHold(
                  frameMenuIndex,
                  Math.max(1, frames[frameMenuIndex].holdCount - 1)
                )
              }
              className="w-6 h-6 rounded bg-[#242730] text-xs font-mono text-white"
            >
              -
            </button>
            <span className="text-xs font-mono text-[#FF5A36] w-6 text-center">
              {frames[frameMenuIndex].holdCount}x
            </span>
            <button
              type="button"
              aria-label="Increase frame hold"
              onClick={() =>
                onChangeHold(
                  frameMenuIndex,
                  Math.min(12, frames[frameMenuIndex].holdCount + 1)
                )
              }
              className="w-6 h-6 rounded bg-[#242730] text-xs font-mono text-white"
            >
              +
            </button>
          </div>
          <button
            type="button"
            disabled={frames.length <= 1}
            onClick={() => {
              onDeleteFrame(frameMenuIndex);
              setFrameMenuIndex(null);
            }}
            className="min-h-[36px] px-2.5 rounded-xl bg-[#1A1C22] hover:bg-rose-500/20 disabled:opacity-35 text-xs text-rose-400 flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </div>
      )}
    </section>
  );
};
