import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Copy,
  FileAudio,
  ListMusic,
  Lock,
  MessageSquareText,
  Mic,
  Pause,
  Play,
  Plus,
  Scissors,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AudioLaneConfig, AudioTrackData, FrameData } from '../types/studio';
import {
  AUDIO_LIBRARY_ITEMS,
  blobToDataUrl,
  createAudioTrackFromSamples,
  formatRulerTime,
  formatTimecode,
  generateLibrarySamples,
  generateVoiceMakerSamples,
  splitAudioClipData,
  type VoiceMakerStyle,
} from '../utils/audioEngine';
import { downsampleAudioPeaks, expandTimelineTicks } from '../utils/canvasMath';

interface AudioStudioSheetProps {
  open: boolean;
  frames: FrameData[];
  currentFrameIndex: number;
  fps: number;
  isPlaying: boolean;
  audioTracks: AudioTrackData[];
  audioLanes: AudioLaneConfig[];
  masterMuted: boolean;
  onToggleMasterMute: () => void;
  onSelectFrame: (idx: number) => void;
  onTogglePlay: () => void;
  onSkipStart: () => void;
  onSkipEnd: () => void;
  onAddAudioClip: (clip: AudioTrackData) => void;
  onUpdateAudioClip: (id: string, patch: Partial<AudioTrackData>) => void;
  onDeleteAudioClip: (id: string) => void;
  onReplaceAudioClipWithSplit: (
    originalId: string,
    part1: AudioTrackData,
    part2: AudioTrackData
  ) => void;
  onUpdateLane: (laneIndex: number, patch: Partial<AudioLaneConfig>) => void;
  onAddLane: () => void;
  onClose: () => void;
}

type AddSubMode = 'none' | 'voicemaker' | 'library' | 'recorder';

const PX_PER_SEC = 140;
const VOICE_STYLES: { id: VoiceMakerStyle; label: string }[] = [
  { id: 'narrator', label: 'Narrator' },
  { id: 'chipmunk', label: 'Chipmunk' },
  { id: 'deep', label: 'Deep' },
  { id: 'robot', label: 'Robot' },
  { id: 'alien', label: 'Alien' },
];

export const AudioStudioSheet: React.FC<AudioStudioSheetProps> = ({
  open,
  frames,
  currentFrameIndex,
  fps,
  isPlaying,
  audioTracks,
  audioLanes,
  masterMuted,
  onToggleMasterMute,
  onSelectFrame,
  onTogglePlay,
  onSkipStart,
  onSkipEnd,
  onAddAudioClip,
  onUpdateAudioClip,
  onDeleteAudioClip,
  onReplaceAudioClipWithSplit,
  onUpdateLane,
  onAddLane,
  onClose,
}) => {
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [subMode, setSubMode] = useState<AddSubMode>('none');
  const [activeLaneIndex, setActiveLaneIndex] = useState(0);
  const [volumeBadgeLane, setVolumeBadgeLane] = useState<number | null>(null);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [splitPanelOpen, setSplitPanelOpen] = useState(false);
  const [splitFraction, setSplitFraction] = useState(0.5);
  const [splittingBusy, setSplittingBusy] = useState(false);

  // Voice maker state
  const [voiceText, setVoiceText] = useState('Hello Animate X!');
  const [voiceStyle, setVoiceStyle] = useState<VoiceMakerStyle>('narrator');

  // Recorder state
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement>(null);
  const clipDragRef = useRef<{
    clipId: string;
    startClientX: number;
    origStartSec: number;
  } | null>(null);

  // Clean up recorder/preview audio on close/unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      previewAudioRef.current?.pause();
    };
  }, []);

  const ticks = useMemo(() => expandTimelineTicks(frames), [frames]);
  const safeFps = Math.max(1, fps);

  // Compute current timecode in seconds from frame tick position
  const currentTickIndex = useMemo(() => {
    const idx = ticks.findIndex((t) => t.frameIndex === currentFrameIndex);
    return idx >= 0 ? idx : 0;
  }, [ticks, currentFrameIndex]);

  const currentTimeSec = currentTickIndex / safeFps;
  const timelineDurationSec = Math.max(
    4,
    ticks.length / safeFps + 1,
    ...audioTracks.map((t) => (t.startTimeSec ?? t.startFrame / safeFps) + t.durationSec + 0.5)
  );
  const rulerWidthPx = Math.ceil(timelineDurationSec * PX_PER_SEC);
  const playheadX = currentTimeSec * PX_PER_SEC;

  if (!open) return null;

  const selectedClip = audioTracks.find((t) => t.id === selectedClipId) || null;

  const playPreviewUrl = (url: string) => {
    previewAudioRef.current?.pause();
    const audio = new Audio(url);
    previewAudioRef.current = audio;
    audio.play().catch(() => {});
  };

  const handleImportAudioFile = async (file: File) => {
    const dataUrl = await blobToDataUrl(file);
    let durationSec = 2;
    let peaks = Array(80).fill(0.2);
    try {
      const arr = await file.arrayBuffer();
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(arr);
      durationSec = decoded.duration;
      peaks = downsampleAudioPeaks(decoded.getChannelData(0), 96);
      await ctx.close();
    } catch {
      // Fallback peaks if decode fails
    }

    const startTimeSec = currentTimeSec;
    onAddAudioClip({
      id: `audio-${Date.now().toString(36)}`,
      name: file.name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Audio Clip',
      sourceType: 'upload',
      trackIndex: activeLaneIndex,
      startFrame: Math.round(startTimeSec * safeFps),
      startTimeSec,
      volume: 1,
      muted: false,
      durationSec,
      dataUrl,
      waveformPeaks: peaks,
    });
    setAddMenuOpen(false);
    setSubMode('none');
  };

  const handleAddLibraryItem = async (presetId: string, previewOnly = false) => {
    const item = AUDIO_LIBRARY_ITEMS.find((i) => i.id === presetId);
    if (!item) return;
    const { samples, durationSec } = generateLibrarySamples(presetId, 44100);
    const { dataUrl, peaks } = await createAudioTrackFromSamples(
      samples,
      durationSec,
      44100
    );
    if (previewOnly) {
      playPreviewUrl(dataUrl);
      return;
    }
    const startTimeSec = currentTimeSec;
    onAddAudioClip({
      id: `audio-${Date.now().toString(36)}`,
      name: item.name,
      sourceType: 'library',
      trackIndex: activeLaneIndex,
      startFrame: Math.round(startTimeSec * safeFps),
      startTimeSec,
      volume: 1,
      muted: false,
      durationSec,
      dataUrl,
      waveformPeaks: peaks,
    });
    setSubMode('none');
    setAddMenuOpen(false);
  };

  const handleVoiceMaker = async (previewOnly = false) => {
    const clean = voiceText.trim() || 'Hello!';
    const { samples, durationSec } = generateVoiceMakerSamples(
      clean,
      voiceStyle,
      44100
    );
    const { dataUrl, peaks } = await createAudioTrackFromSamples(
      samples,
      durationSec,
      44100
    );
    if (previewOnly) {
      playPreviewUrl(dataUrl);
      return;
    }
    const startTimeSec = currentTimeSec;
    onAddAudioClip({
      id: `audio-${Date.now().toString(36)}`,
      name: `Voice: ${clean.slice(0, 18)}`,
      sourceType: 'voicemaker',
      trackIndex: activeLaneIndex,
      startFrame: Math.round(startTimeSec * safeFps),
      startTimeSec,
      volume: 1,
      muted: false,
      durationSec,
      dataUrl,
      waveformPeaks: peaks,
    });
    setSubMode('none');
    setAddMenuOpen(false);
  };

  const handleToggleRecord = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      return;
    }

    setRecordError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordChunksRef.current = [];
      const captureStartTime = currentTimeSec;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordChunksRef.current, { type: 'audio/webm' });
        const dataUrl = await blobToDataUrl(blob);
        let durationSec = Math.max(0.5, recordSec || 1);
        let peaks = Array(80).fill(0.25);
        try {
          const arr = await blob.arrayBuffer();
          const ctx = new AudioContext();
          const decoded = await ctx.decodeAudioData(arr);
          durationSec = decoded.duration;
          peaks = downsampleAudioPeaks(decoded.getChannelData(0), 96);
          await ctx.close();
        } catch {
          // Fallback peaks
        }
        onAddAudioClip({
          id: `audio-${Date.now().toString(36)}`,
          name: `Recording ${audioTracks.length + 1}`,
          sourceType: 'mic',
          trackIndex: activeLaneIndex,
          startFrame: Math.round(captureStartTime * safeFps),
          startTimeSec: captureStartTime,
          volume: 1,
          muted: false,
          durationSec,
          dataUrl,
          waveformPeaks: peaks,
        });
        setSubMode('none');
        setAddMenuOpen(false);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSec(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSec((s) => s + 1);
      }, 1000);
    } catch {
      setRecordError('Microphone permission is unavailable in this browser.');
    }
  };

  const scrubFromClientX = (clientX: number) => {
    const scroller = timelineScrollRef.current;
    if (!scroller) return;
    const rect = scroller.getBoundingClientRect();
    const xInRuler = Math.max(0, clientX - rect.left + scroller.scrollLeft);
    const sec = xInRuler / PX_PER_SEC;
    const tickIdx = Math.min(
      Math.max(0, ticks.length - 1),
      Math.round(sec * safeFps)
    );
    const targetFrame = ticks[tickIdx]?.frameIndex ?? 0;
    onSelectFrame(targetFrame);
  };

  const rulerSeconds = Math.ceil(timelineDurationSec);

  return (
    <section
      className="relative z-35 bg-[#1A1C22] border-t border-white/15 flex flex-col select-none shadow-2xl"
      style={{ height: '58vh', minHeight: 330, maxHeight: 520 }}
      aria-label="Audio Studio Multi-Track Editor"
    >
      {/* Floating Timecode Pill centered above Transport */}
      <div className="absolute left-1/2 -translate-x-1/2 -top-7 z-40 px-4 py-1 rounded-t-xl bg-[#1A1C22] border border-b-0 border-white/15 text-xs font-mono font-semibold text-[#F4F5F7] tabular-nums shadow">
        {formatTimecode(currentTimeSec)}
      </div>

      {/* Hidden File Input for Add Audio */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/mp3,audio/wav,audio/mpeg,audio/ogg,audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportAudioFile(f);
          e.target.value = '';
        }}
      />

      {/* Audio Studio Top Transport Bar */}
      <div className="h-12 px-2.5 sm:px-4 border-b border-white/10 bg-[#1A1C22] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onClose}
            aria-label="Return to drawing timeline"
            className="min-h-[40px] px-2.5 rounded-xl flex items-center gap-1 text-xs font-medium text-[#C9CDD6] hover:text-white hover:bg-white/10 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Draw</span>
          </button>

          <button
            type="button"
            onClick={onToggleMasterMute}
            aria-label={masterMuted ? 'Unmute master audio' : 'Mute master audio'}
            className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center transition-colors ${
              masterMuted
                ? 'text-rose-400 bg-rose-500/15'
                : 'text-[#F4F5F7] hover:bg-white/10'
            }`}
          >
            {masterMuted ? (
              <VolumeX className="w-5 h-5" />
            ) : (
              <Volume2 className="w-5 h-5" />
            )}
          </button>
        </div>

        {/* Transport Controls: Skip Start | Play/Pause | Skip End */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onSkipStart}
            aria-label="Jump to first frame"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#C9CDD6] hover:text-white hover:bg-white/10 transition-colors"
          >
            <SkipBack className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause audio timeline' : 'Play audio timeline'}
            className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-white hover:bg-white/10 transition-colors"
          >
            {isPlaying ? (
              <Pause className="w-6 h-6 text-[#FF5A36]" />
            ) : (
              <Play className="w-6 h-6" />
            )}
          </button>
          <button
            type="button"
            onClick={onSkipEnd}
            aria-label="Jump to last frame"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#C9CDD6] hover:text-white hover:bg-white/10 transition-colors"
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>

        {/* Big '+' Add Audio Button */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setSubMode('none');
              setAddMenuOpen((v) => !v);
            }}
            aria-label="Open add audio menu"
            aria-expanded={addMenuOpen}
            className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-[#FF5A36] hover:bg-[#FF5A36]/15 transition-colors"
          >
            <Plus className="w-6 h-6 stroke-[2.5]" />
          </button>

          {/* 4-Option Add Audio Menu (Voice maker, Audio Library, Audio Recorder, Add Audio) */}
          {addMenuOpen && (
            <div
              role="menu"
              aria-label="Add audio options"
              className="absolute right-0 top-12 z-50 w-56 bg-[#242730] border border-white/15 rounded-2xl p-1.5 shadow-2xl space-y-0.5"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAddMenuOpen(false);
                  setSubMode('voicemaker');
                }}
                className="w-full min-h-[44px] px-3.5 rounded-xl text-left text-sm font-medium text-[#F4F5F7] hover:bg-white/10 flex items-center gap-3"
              >
                <MessageSquareText className="w-4 h-4 text-[#C9CDD6]" />
                <span>Voice maker</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAddMenuOpen(false);
                  setSubMode('library');
                }}
                className="w-full min-h-[44px] px-3.5 rounded-xl text-left text-sm font-medium text-[#F4F5F7] hover:bg-white/10 flex items-center gap-3"
              >
                <ListMusic className="w-4 h-4 text-[#C9CDD6]" />
                <span>Audio Library</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAddMenuOpen(false);
                  setSubMode('recorder');
                }}
                className="w-full min-h-[44px] px-3.5 rounded-xl text-left text-sm font-medium text-[#F4F5F7] hover:bg-white/10 flex items-center gap-3"
              >
                <Mic className="w-4 h-4 text-[#C9CDD6]" />
                <span>Audio Recorder</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAddMenuOpen(false);
                  fileInputRef.current?.click();
                }}
                className="w-full min-h-[44px] px-3.5 rounded-xl text-left text-sm font-medium text-[#F4F5F7] hover:bg-white/10 flex items-center gap-3"
              >
                <FileAudio className="w-4 h-4 text-[#C9CDD6]" />
                <span>Add Audio</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inline Sub-Panels for Voice Maker / Audio Library / Audio Recorder */}
      {subMode !== 'none' && (
        <div className="px-4 py-3 bg-[#242730] border-b border-white/15 space-y-3 shrink-0 max-h-56 overflow-y-auto studio-scroll">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#F4F5F7]">
              {subMode === 'voicemaker'
                ? `Voice Maker · Track ${activeLaneIndex + 1}`
                : subMode === 'library'
                  ? `Audio Library · Track ${activeLaneIndex + 1}`
                  : `Audio Recorder · Track ${activeLaneIndex + 1}`}
            </h3>
            <button
              type="button"
              onClick={() => setSubMode('none')}
              aria-label="Close audio tool panel"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[#9CA3AF] hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {subMode === 'voicemaker' && (
            <div className="space-y-2.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={voiceText}
                  onChange={(e) => setVoiceText(e.target.value)}
                  placeholder="Type character line..."
                  aria-label="Voice maker dialogue text"
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#111215] border border-white/10 text-xs text-white focus:outline-none focus:border-[#FF5A36]"
                />
                <button
                  type="button"
                  onClick={() => handleVoiceMaker(true)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#1A1C22] hover:bg-white/10 text-xs text-[#F4F5F7]"
                >
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => handleVoiceMaker(false)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#FF5A36] hover:bg-[#ff6d4d] text-xs font-semibold text-white"
                >
                  Add
                </button>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {VOICE_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setVoiceStyle(st.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                      voiceStyle === st.id
                        ? 'bg-[#FF5A36] text-white'
                        : 'bg-[#111215] text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {subMode === 'library' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {AUDIO_LIBRARY_ITEMS.map((item) => (
                <div
                  key={item.id}
                  className="bg-[#1A1C22] border border-white/10 rounded-xl px-3 py-1.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#F4F5F7] truncate">
                      {item.name}
                    </div>
                    <div className="text-[10px] font-mono text-[#9CA3AF]">
                      {item.category.toUpperCase()} · {item.durationSec.toFixed(2)}s
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAddLibraryItem(item.id, true)}
                      aria-label={`Preview ${item.name}`}
                      className="min-h-[32px] min-w-[32px] rounded-lg bg-[#111215] hover:bg-white/10 flex items-center justify-center text-[#C9CDD6]"
                    >
                      <Play className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddLibraryItem(item.id, false)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-[#FF5A36] hover:bg-[#ff6d4d] text-[11px] font-semibold text-white"
                    >
                      Add
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {subMode === 'recorder' && (
            <div className="flex items-center justify-between gap-3 bg-[#1A1C22] border border-white/10 rounded-xl p-3">
              <div>
                <div className="text-xs font-medium text-[#F4F5F7]">
                  {recording
                    ? `Recording onto Track ${activeLaneIndex + 1}...`
                    : `Ready to record at ${formatTimecode(currentTimeSec)}`}
                </div>
                <div className="text-[11px] font-mono text-[#9CA3AF] mt-0.5">
                  {recording ? formatRulerTime(recordSec) : 'Tap Record to capture voice acting'}
                </div>
                {recordError && (
                  <p className="text-[11px] text-rose-400 mt-1">{recordError}</p>
                )}
              </div>
              <button
                type="button"
                onClick={handleToggleRecord}
                className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors ${
                  recording
                    ? 'bg-rose-600 text-white'
                    : 'bg-[#FF5A36] hover:bg-[#ff6d4d] text-white'
                }`}
              >
                {recording ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop &amp; Save</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>Record</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Selected Clip Edit Bar: Clone, Split (Half or Custom), Delete, Volume */}
      {selectedClip && (() => {
        const clipStartSec = selectedClip.startTimeSec ?? selectedClip.startFrame / safeFps;
        const clipEndSec = clipStartSec + selectedClip.durationSec;
        const playheadInClip =
          currentTimeSec > clipStartSec + 0.05 && currentTimeSec < clipEndSec - 0.05;
        const isLaneLocked = Boolean(audioLanes[selectedClip.trackIndex ?? 0]?.locked);

        return (
          <div className="px-3 py-2 bg-[#242730] border-b border-white/15 space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-semibold text-[#F4F5F7] truncate max-w-[130px]">
                  {selectedClip.name}
                </span>
                <span className="text-[10px] font-mono text-[#9CA3AF]">
                  {selectedClip.durationSec.toFixed(2)}s
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const startSec = clipStartSec + selectedClip.durationSec;
                    const cloned: AudioTrackData = {
                      ...selectedClip,
                      id: `audio-${Date.now().toString(36)}`,
                      name: `${selectedClip.name} Clone`,
                      startTimeSec: startSec,
                      startFrame: Math.round(startSec * safeFps),
                    };
                    onAddAudioClip(cloned);
                    setSelectedClipId(cloned.id);
                    setSplitPanelOpen(false);
                  }}
                  aria-label="Clone audio clip"
                  className="min-h-[34px] px-2.5 rounded-lg bg-[#1A1C22] hover:bg-white/10 text-xs font-medium text-[#F4F5F7] flex items-center gap-1.5 transition-colors"
                >
                  <Copy className="w-3.5 h-3.5 text-[#C9CDD6]" />
                  <span>Clone</span>
                </button>

                <button
                  type="button"
                  disabled={isLaneLocked || selectedClip.durationSec < 0.2}
                  onClick={() => {
                    if (!splitPanelOpen && playheadInClip) {
                      setSplitFraction((currentTimeSec - clipStartSec) / selectedClip.durationSec);
                    } else if (!splitPanelOpen) {
                      setSplitFraction(0.5);
                    }
                    setSplitPanelOpen((v) => !v);
                  }}
                  aria-label="Split audio clip"
                  aria-expanded={splitPanelOpen}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-35 ${
                    splitPanelOpen
                      ? 'bg-[#FF5A36] text-white'
                      : 'bg-[#1A1C22] hover:bg-white/10 text-[#F4F5F7]'
                  }`}
                >
                  <Scissors className="w-3.5 h-3.5" />
                  <span>Split</span>
                </button>

                <button
                  type="button"
                  disabled={isLaneLocked}
                  onClick={() => {
                    onDeleteAudioClip(selectedClip.id);
                    setSelectedClipId(null);
                    setSplitPanelOpen(false);
                  }}
                  aria-label="Delete audio clip"
                  className="min-h-[34px] px-2.5 rounded-lg bg-[#1A1C22] hover:bg-rose-500/20 disabled:opacity-35 text-xs font-medium text-rose-400 flex items-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedClipId(null);
                    setSplitPanelOpen(false);
                  }}
                  aria-label="Dismiss audio clip editor"
                  className="min-h-[34px] min-w-[30px] rounded-lg hover:bg-white/10 text-[#9CA3AF] hover:text-white flex items-center justify-center"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Volume slider row */}
            <div className="flex items-center gap-2.5">
              <label
                htmlFor="clip-vol-range"
                className="text-[11px] font-mono text-[#9CA3AF] w-16 shrink-0"
              >
                Vol {Math.round(selectedClip.volume * 100)}%
              </label>
              <input
                id="clip-vol-range"
                type="range"
                min={0}
                max={100}
                value={Math.round(selectedClip.volume * 100)}
                onChange={(e) =>
                  onUpdateAudioClip(selectedClip.id, {
                    volume: Number(e.target.value) / 100,
                  })
                }
                className="flex-1 studio-range"
              />
            </div>

            {/* Interactive Split Audio Panel (Split in half or at any point) */}
            {splitPanelOpen && (
              <div className="bg-[#1A1C22] border border-white/10 rounded-xl p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-[#F4F5F7]">
                    Split Point ({Math.round(splitFraction * 100)}%)
                  </span>
                  <span className="font-mono text-[#FF5A36]">
                    {(selectedClip.durationSec * splitFraction).toFixed(2)}s /{' '}
                    {selectedClip.durationSec.toFixed(2)}s
                  </span>
                </div>

                {/* Live Mini Waveform with Coral Cut Marker */}
                <div className="relative h-9 bg-[#111215] rounded-lg px-1.5 flex items-center gap-[1.5px] overflow-hidden">
                  {selectedClip.waveformPeaks.map((pk, idx) => {
                    const maxP = Math.max(0.12, ...selectedClip.waveformPeaks);
                    return (
                      <span
                        key={idx}
                        className="flex-1 rounded-full bg-[#9CA3AF]/60"
                        style={{ height: `${Math.max(12, Math.round((pk / maxP) * 90))}%` }}
                      />
                    );
                  })}
                  <div
                    className="absolute top-0 bottom-0 w-[2px] bg-[#FF5A36] pointer-events-none"
                    style={{ left: `${splitFraction * 100}%` }}
                  />
                </div>

                <input
                  type="range"
                  min={10}
                  max={90}
                  value={Math.round(splitFraction * 100)}
                  aria-label="Split audio position percentage"
                  onChange={(e) => setSplitFraction(Number(e.target.value) / 100)}
                  className="w-full studio-range"
                />

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSplitFraction(0.5)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#242730] hover:bg-white/10 text-[11px] font-medium text-[#C9CDD6]"
                    >
                      In Half (50%)
                    </button>
                    {playheadInClip && (
                      <button
                        type="button"
                        onClick={() =>
                          setSplitFraction(
                            (currentTimeSec - clipStartSec) / selectedClip.durationSec
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-[#242730] hover:bg-white/10 text-[11px] font-medium text-[#C9CDD6]"
                      >
                        At Playhead
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={splittingBusy}
                    onClick={async () => {
                      setSplittingBusy(true);
                      try {
                        const [p1, p2] = await splitAudioClipData(
                          selectedClip,
                          splitFraction,
                          safeFps
                        );
                        onReplaceAudioClipWithSplit(selectedClip.id, p1, p2);
                        setSelectedClipId(p2.id);
                        setSplitPanelOpen(false);
                      } finally {
                        setSplittingBusy(false);
                      }
                    }}
                    className="min-h-[34px] px-3.5 rounded-lg bg-[#FF5A36] hover:bg-[#ff6d4d] disabled:opacity-50 text-xs font-semibold text-white"
                  >
                    {splittingBusy ? 'Splitting...' : 'Confirm Split'}
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Multi-Track Table: Left Lane Controls + Scrollable Ruler & Waveform Lanes */}
      <div className="flex-1 flex min-h-0 overflow-hidden bg-[#18191E]">
        {/* Left Sticky Lane Controls Column */}
        <div className="w-[58px] shrink-0 bg-[#1A1C22] border-r border-white/10 flex flex-col overflow-y-auto studio-scroll">
          {/* Top-left corner spacer matching Ruler height */}
          <div className="h-7 border-b border-white/10 flex items-center justify-center">
            <button
              type="button"
              onClick={onAddLane}
              aria-label="Add audio track lane"
              title="Add audio track"
              className="w-6 h-6 rounded-md text-[#9CA3AF] hover:text-white hover:bg-white/10 flex items-center justify-center"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {audioLanes.map((lane, laneIdx) => {
            const isSelectedLane = activeLaneIndex === laneIdx;
            const showVolBadge = volumeBadgeLane === laneIdx;
            return (
              <div
                key={lane.id}
                onClick={() => setActiveLaneIndex(laneIdx)}
                className={`relative h-[68px] border-b border-white/10 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                  isSelectedLane ? 'bg-[#242730]/80' : 'hover:bg-white/5'
                }`}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setVolumeBadgeLane(showVolBadge ? null : laneIdx);
                  }}
                  aria-label={`Track ${laneIdx + 1} volume and mute`}
                  className={`w-8 h-7 rounded-lg flex items-center justify-center transition-colors ${
                    lane.muted
                      ? 'text-rose-400'
                      : 'text-[#F4F5F7] hover:bg-white/10'
                  }`}
                >
                  {lane.muted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateLane(laneIdx, { locked: !lane.locked });
                  }}
                  aria-label={
                    lane.locked
                      ? `Unlock track ${laneIdx + 1}`
                      : `Lock track ${laneIdx + 1}`
                  }
                  className={`w-8 h-7 rounded-lg flex items-center justify-center transition-colors ${
                    lane.locked
                      ? 'text-[#FF5A36]'
                      : 'text-[#9CA3AF] hover:text-white hover:bg-white/10'
                  }`}
                >
                  {lane.locked ? (
                    <Lock className="w-3.5 h-3.5" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5" />
                  )}
                </button>

                {/* Circular Volume % & Mute Bubble */}
                {showVolBadge && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="fixed left-16 z-50 bg-[#242730] border border-white/15 rounded-2xl px-3 py-2 shadow-2xl flex items-center gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onUpdateLane(laneIdx, { muted: !lane.muted })}
                      aria-label={
                        lane.muted
                          ? `Unmute track ${laneIdx + 1}`
                          : `Mute track ${laneIdx + 1}`
                      }
                      title="Tap to mute/unmute"
                      className={`w-10 h-10 rounded-full border flex items-center justify-center text-[11px] font-mono font-semibold transition-colors ${
                        lane.muted
                          ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                          : 'bg-[#111215] border-white/15 text-white'
                      }`}
                    >
                      {lane.muted ? 'MUTE' : `${Math.round(lane.volume * 100)}%`}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(lane.volume * 100)}
                      aria-label={`Track ${laneIdx + 1} volume`}
                      onChange={(e) =>
                        onUpdateLane(laneIdx, {
                          volume: Number(e.target.value) / 100,
                          muted: Number(e.target.value) === 0,
                        })
                      }
                      className="w-24 studio-range"
                    />
                    <button
                      type="button"
                      onClick={() => setVolumeBadgeLane(null)}
                      aria-label="Close track volume"
                      className="w-6 h-6 rounded-md flex items-center justify-center text-[#9CA3AF] hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Right Scrollable Ruler + Multi-Track Waveforms + Vertical Playhead */}
        <div
          ref={timelineScrollRef}
          className="relative flex-1 overflow-x-auto overflow-y-auto studio-scroll bg-[#1F2128]"
        >
          <div
            className="relative min-h-full"
            style={{ width: Math.max(rulerWidthPx, 480) }}
          >
            {/* Time Ruler (Click or Drag to Scrub) */}
            <div
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                scrubFromClientX(e.clientX);
              }}
              onPointerMove={(e) => {
                if (e.buttons > 0 || e.pressure > 0) scrubFromClientX(e.clientX);
              }}
              className="sticky top-0 z-20 h-7 bg-[#1A1C22] border-b border-white/10 cursor-ew-resize studio-touch-canvas"
            >
              {Array.from({ length: rulerSeconds + 1 }).map((_, sec) => {
                const leftPx = sec * PX_PER_SEC;
                return (
                  <div
                    key={sec}
                    className="absolute top-0 bottom-0 border-l border-white/25"
                    style={{ left: leftPx }}
                  >
                    <span className="pl-1 text-[10px] font-mono text-[#9CA3AF]">
                      {formatRulerTime(sec)}
                    </span>
                    {/* Sub-second minor ticks */}
                    {[0.2, 0.4, 0.6, 0.8].map((sub) => (
                      <span
                        key={sub}
                        className="absolute bottom-0 w-px h-1.5 bg-white/15"
                        style={{ left: sub * PX_PER_SEC }}
                      />
                    ))}
                  </div>
                );
              })}
            </div>

            {/* Track Rows */}
            {audioLanes.map((lane, laneIdx) => {
              const laneClips = audioTracks.filter(
                (t) => (t.trackIndex ?? 0) === laneIdx
              );
              const isSelectedLane = activeLaneIndex === laneIdx;
              return (
                <div
                  key={lane.id}
                  onClick={() => setActiveLaneIndex(laneIdx)}
                  className={`relative h-[68px] border-b border-white/10 transition-colors ${
                    isSelectedLane ? 'bg-[#262831]' : 'bg-[#20222A]'
                  }`}
                >
                  {laneClips.map((clip) => {
                    const startSec =
                      clip.startTimeSec ?? clip.startFrame / safeFps;
                    const leftPx = Math.max(0, startSec * PX_PER_SEC);
                    const widthPx = Math.max(54, clip.durationSec * PX_PER_SEC);
                    const isClipSelected = clip.id === selectedClipId;
                    const isMuted = lane.muted || clip.muted;

                    return (
                      <div
                        key={clip.id}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedClipId(clip.id);
                          setActiveLaneIndex(laneIdx);
                          if (lane.locked) return;
                          e.currentTarget.setPointerCapture(e.pointerId);
                          clipDragRef.current = {
                            clipId: clip.id,
                            startClientX: e.clientX,
                            origStartSec: startSec,
                          };
                        }}
                        onPointerMove={(e) => {
                          if (!clipDragRef.current || clipDragRef.current.clipId !== clip.id)
                            return;
                          const dx = e.clientX - clipDragRef.current.startClientX;
                          const nextSec = Math.max(
                            0,
                            clipDragRef.current.origStartSec + dx / PX_PER_SEC
                          );
                          onUpdateAudioClip(clip.id, {
                            startTimeSec: nextSec,
                            startFrame: Math.round(nextSec * safeFps),
                          });
                        }}
                        onPointerUp={() => {
                          clipDragRef.current = null;
                        }}
                        className={`absolute top-1 bottom-1 rounded-xl border px-2 py-1 flex flex-col justify-between overflow-hidden cursor-grab active:cursor-grabbing studio-touch-canvas ${
                          isClipSelected
                            ? 'bg-[#2F323E] border-[#FF5A36]'
                            : 'bg-[#2A2D37]/90 border-white/10 hover:border-white/25'
                        }`}
                        style={{ left: leftPx, width: widthPx }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-medium text-[#F4F5F7] truncate">
                            {clip.name}
                          </span>
                          {lane.locked && (
                            <Lock className="w-2.5 h-2.5 text-[#FF5A36] shrink-0" />
                          )}
                        </div>

                        {/* Bipolar Centered Normalized Waveform */}
                        <div className="relative flex-1 flex items-center gap-[1.5px] my-0.5">
                          <div className="absolute left-0 right-0 top-1/2 h-px bg-white/15" />
                          {clip.waveformPeaks.map((peak, i) => {
                            const maxPeak = Math.max(0.1, ...clip.waveformPeaks);
                            const barPct = Math.max(
                              12,
                              Math.round((peak / maxPeak) * 96)
                            );
                            return (
                              <span
                                key={i}
                                className={`flex-1 rounded-full ${
                                  isMuted
                                    ? 'bg-[#6B7280]/40'
                                    : isClipSelected
                                      ? 'bg-[#FF5A36]'
                                      : 'bg-[#9CA3AF]/80'
                                }`}
                                style={{ height: `${barPct}%` }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {/* Continuous Coral-Pink Vertical Playhead Line */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 z-30 w-[2px] bg-[#FF5A36]"
              style={{ left: playheadX }}
            >
              <div className="w-2.5 h-2.5 -ml-[4px] bg-[#FF5A36] rotate-45 -mt-1" />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Synchronized Frame Filmstrip */}
      <div className="h-14 px-3 bg-[#141519] border-t border-white/10 flex items-center gap-2 overflow-x-auto studio-scroll shrink-0">
        {frames.map((frame, idx) => {
          const isCurrent = idx === currentFrameIndex;
          return (
            <button
              key={frame.id}
              type="button"
              onClick={() => onSelectFrame(idx)}
              aria-label={`Jump to frame ${idx + 1}`}
              className={`relative w-16 h-10 rounded-xl border-2 overflow-hidden bg-[#111215] shrink-0 transition-all ${
                isCurrent
                  ? 'border-[#FF5A36] ring-1 ring-[#FF5A36]/40'
                  : 'border-white/15 hover:border-white/30'
              }`}
            >
              {frame.thumbnailDataUrl && (
                <img
                  src={frame.thumbnailDataUrl}
                  alt={`Frame ${idx + 1}`}
                  className="w-full h-full object-contain"
                />
              )}
              <span
                className={`absolute right-1 top-1 px-1.5 py-0.2 rounded text-[10px] font-mono font-semibold ${
                  isCurrent
                    ? 'bg-[#FF5A36] text-white'
                    : 'bg-black/70 text-[#E5E7EB]'
                }`}
              >
                {idx + 1}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
