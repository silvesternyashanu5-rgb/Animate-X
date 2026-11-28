import React, { useState } from 'react';
import { Check, Download, Film, FileArchive, Image, Sparkles, X } from 'lucide-react';
import type { ExportFormat, ProjectFullData } from '../types/studio';
import {
  exportAnimatedGif,
  exportPngSequence,
  exportVideoWithAudio,
  triggerBlobDownload,
} from '../utils/exporter';
import { exportAnxArchive } from '../utils/storage';

interface ExportModalProps {
  open: boolean;
  project: ProjectFullData;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  project,
  onClose,
}) => {
  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [scale, setScale] = useState<number>(1);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const { manifest, frames } = project;

  const handleExport = async () => {
    setExporting(true);
    setProgress(0);
    setStage('Preparing canvas frames...');
    setDoneMessage(null);
    setError(null);

    try {
      if (format === 'mp4') {
        const res = await exportVideoWithAudio(project, scale, (p) => {
          setProgress(p.progress);
          setStage(p.stage);
        });
        triggerBlobDownload(res.blob, res.filename);
        setDoneMessage(`Saved ${res.filename} (${res.codecLabel}, zero watermark)`);
      } else if (format === 'gif') {
        const res = await exportAnimatedGif(project, scale, (p) => {
          setProgress(p.progress);
          setStage(p.stage);
        });
        triggerBlobDownload(res.blob, res.filename);
        setDoneMessage(`Saved ${res.filename} (${frames.length} frames)`);
      } else if (format === 'png-sequence') {
        const res = await exportPngSequence(project, scale, (p) => {
          setProgress(p.progress);
          setStage(p.stage);
        });
        triggerBlobDownload(res.blob, res.filename);
        setDoneMessage(`Saved ${res.filename} (transparent PNG sequence)`);
      } else {
        setProgress(0.5);
        setStage('Packaging .anx project archive...');
        const blob = await exportAnxArchive(project);
        const safe = (manifest.title || 'animate-x').replace(/[^a-zA-Z0-9_\-]+/g, '_');
        const filename = `${safe}.anx`;
        triggerBlobDownload(blob, filename);
        setDoneMessage(`Saved ${filename} (full layers & audio)`);
      }
      setProgress(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed on this device.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-movie-title"
    >
      <div className="w-full sm:max-w-lg bg-[#1A1C22] border border-white/10 rounded-t-3xl sm:rounded-3xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 id="export-movie-title" className="text-xl font-bold text-[#F4F5F7]">
              Export Movie
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-0.5 font-mono tabular-nums">
              {manifest.title} · {frames.length} frames · {manifest.fps} FPS · Zero Watermarks
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#9CA3AF] hover:text-white hover:bg-white/5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Format Options */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {[
            {
              id: 'mp4' as ExportFormat,
              title: 'MP4 / WebM Video',
              sub: 'Includes audio & frame holds',
              icon: Film,
            },
            {
              id: 'gif' as ExportFormat,
              title: 'Animated GIF',
              sub: 'Looping shareable animation',
              icon: Sparkles,
            },
            {
              id: 'png-sequence' as ExportFormat,
              title: 'PNG Sequence (.zip)',
              sub: 'Transparent background frames',
              icon: Image,
            },
            {
              id: 'anx' as ExportFormat,
              title: 'Project Backup (.anx)',
              sub: 'Full layers, palette & audio',
              icon: FileArchive,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = format === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFormat(item.id)}
                className={`min-h-[56px] p-3.5 rounded-2xl border text-left flex items-start gap-3 transition-colors ${
                  active
                    ? 'bg-[#FF5A36]/15 border-[#FF5A36] text-[#F4F5F7]'
                    : 'bg-[#111215] border-white/10 text-[#9CA3AF] hover:text-white hover:border-white/25'
                }`}
              >
                <Icon
                  className={`w-5 h-5 shrink-0 mt-0.5 ${
                    active ? 'text-[#FF5A36]' : 'text-[#9CA3AF]'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F4F5F7]">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-[#9CA3AF] mt-0.5">
                    {item.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Resolution Scale */}
        {format !== 'anx' && (
          <div className="flex items-center justify-between bg-[#111215] border border-white/10 rounded-2xl p-3">
            <div>
              <div className="text-xs font-semibold text-[#F4F5F7]">Resolution</div>
              <div className="text-[11px] font-mono text-[#9CA3AF]">
                {Math.round(manifest.width * scale)} × {Math.round(manifest.height * scale)} px
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {[
                { label: 'Full (1x)', value: 1 },
                { label: 'Half (0.5x)', value: 0.5 },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setScale(opt.value)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-medium transition-colors ${
                    scale === opt.value
                      ? 'bg-[#FF5A36] text-white'
                      : 'bg-[#242730] text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Progress / Status */}
        {exporting && (
          <div className="space-y-2">
            <div className="flex justify-between text-xs text-[#C9CDD6]">
              <span>{stage}</span>
              <span className="font-mono">{Math.round(progress * 100)}%</span>
            </div>
            <div className="h-2 rounded-full bg-[#111215] overflow-hidden">
              <div
                className="h-full bg-[#FF5A36] transition-all duration-150"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {doneMessage && (
          <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl px-3.5 py-2.5">
            <Check className="w-4 h-4 shrink-0" />
            <span>{doneMessage}</span>
          </div>
        )}

        {error && (
          <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={exporting}
          onClick={handleExport}
          className="w-full min-h-[48px] rounded-2xl bg-[#FF5A36] hover:bg-[#ff6d4d] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-lg shadow-[#FF5A36]/20"
        >
          <Download className="w-4 h-4" />
          <span>{exporting ? 'Rendering Locally...' : 'Render & Download'}</span>
        </button>
      </div>
    </div>
  );
};
