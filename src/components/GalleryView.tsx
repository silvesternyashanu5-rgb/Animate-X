import React, { useRef, useState } from 'react';
import {
  Copy,
  Download,
  Film,
  LogIn,
  LogOut,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ProjectFullData, UserSession } from '../types/studio';
import { OfflineBanner, PWAInstallControls } from './PWAInstallControls';

interface GalleryViewProps {
  projects: ProjectFullData[];
  user: UserSession | null;
  onOpenProject: (projectId: string) => void;
  onNewProject: () => void;
  onDuplicateProject: (projectId: string) => void;
  onRenameProject: (projectId: string, newTitle: string) => void;
  onDeleteProject: (projectId: string) => void;
  onExportAnx: (projectId: string) => void;
  onImportAnx: (file: File) => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export const GalleryView: React.FC<GalleryViewProps> = ({
  projects,
  user,
  onOpenProject,
  onNewProject,
  onDuplicateProject,
  onRenameProject,
  onDeleteProject,
  onExportAnx,
  onImportAnx,
  onSignIn,
  onSignOut,
}) => {
  const [search, setSearch] = useState('');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = projects.filter((p) =>
    p.manifest.title.toLowerCase().includes(search.trim().toLowerCase())
  );

  const startRename = (projectId: string, currentTitle: string) => {
    setMenuOpenId(null);
    setRenamingId(projectId);
    setRenameValue(currentTitle);
  };

  const commitRename = (projectId: string) => {
    const trimmed = renameValue.trim();
    if (trimmed) {
      onRenameProject(projectId, trimmed);
    }
    setRenamingId(null);
  };

  return (
    <div className="min-h-screen bg-[#111215] text-[#F4F5F7] flex flex-col">
      <OfflineBanner />
      {/* Top Bar Contract: Brand — Search/Nav — Primary Action */}
      <header className="sticky top-0 z-30 bg-[#111215]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-6">
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#FF5A36] flex items-center justify-center text-white">
              <Film className="w-4 h-4" />
            </div>
            <span className="text-base sm:text-lg font-bold tracking-tight whitespace-nowrap shrink-0 font-display">
              Animate X
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 ml-auto shrink-0">
            <PWAInstallControls />

            {user ? (
              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden lg:inline text-xs text-[#9CA3AF] truncate max-w-[140px]">
                  {user.displayName}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Sign out"
                  className="min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-[#1A1C22] hover:bg-[#242730] border border-white/10 text-xs font-medium text-[#C9CDD6] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[40px] px-2.5 sm:px-3.5 rounded-xl bg-[#1A1C22] hover:bg-[#242730] border border-white/10 text-xs font-medium text-[#F4F5F7] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5 text-[#FF5A36]" />
                <span>Sign In</span>
              </button>
            )}

            <button
              type="button"
              onClick={onNewProject}
              aria-label="New Project"
              className="hidden sm:flex min-h-[40px] px-4 rounded-xl bg-[#FF5A36] hover:bg-[#ff6d4d] text-white text-xs sm:text-sm font-semibold items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors shadow-lg shadow-[#FF5A36]/20"
            >
              <Plus className="w-4 h-4" />
              <span>New Project</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-24">
        {/* Controls Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F5F7]">
              Studio Projects
            </h1>
            <p className="text-xs sm:text-sm text-[#9CA3AF] mt-1">
              {projects.length} {projects.length === 1 ? 'animation' : 'animations'} saved offline
              {user ? ' · Cloud sync active' : ' · Local browser storage'}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search animations..."
                aria-label="Search animations"
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#1A1C22] border border-white/10 text-sm text-[#F4F5F7] placeholder:text-[#6B7280] focus:outline-none focus:border-[#FF5A36]"
              />
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".anx,.json,.zip"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportAnx(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#1A1C22] hover:bg-[#242730] border border-white/10 text-xs font-medium text-[#C9CDD6] flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <Upload className="w-4 h-4 text-[#9CA3AF]" />
              <span>Import .anx</span>
            </button>
          </div>
        </div>

        {/* Project Grid */}
        {filtered.length === 0 ? (
          <div className="bg-[#1A1C22] border border-white/10 rounded-3xl p-10 text-center space-y-4">
            <p className="text-base font-medium text-[#F4F5F7]">
              {search ? 'No projects match your search' : 'No animations yet'}
            </p>
            <p className="text-sm text-[#9CA3AF] max-w-md mx-auto">
              Start a fresh flipbook canvas with unlimited layers, or import an
              existing .anx project archive.
            </p>
            <button
              type="button"
              onClick={onNewProject}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF5A36] hover:bg-[#ff6d4d] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Animation</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((proj) => {
              const m = proj.manifest;
              const isMenuOpen = menuOpenId === m.id;
              const isRenaming = renamingId === m.id;
              const isDeleting = confirmDeleteId === m.id;

              return (
                <div
                  key={m.id}
                  className="group relative bg-[#1A1C22] border border-white/10 hover:border-white/20 rounded-2xl overflow-hidden transition-colors flex flex-col"
                >
                  {/* Thumbnail Trigger */}
                  <button
                    type="button"
                    onClick={() => onOpenProject(m.id)}
                    aria-label={`Open project ${m.title}`}
                    className="relative w-full aspect-video bg-[#111215] overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A36]"
                  >
                    {m.thumbnailDataUrl ? (
                      <img
                        src={m.thumbnailDataUrl}
                        alt={`${m.title} preview`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-[#6B7280]">
                        Blank Canvas
                      </div>
                    )}
                  </button>

                  {/* Card Footer */}
                  <div className="p-4 flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            commitRename(m.id);
                          }}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onBlur={() => commitRename(m.id)}
                            aria-label="Rename project title"
                            className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#111215] border border-[#FF5A36] text-sm text-white focus:outline-none"
                          />
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenProject(m.id)}
                          className="text-left w-full focus:outline-none"
                        >
                          <h2 className="text-base font-semibold text-[#F4F5F7] truncate">
                            {m.title}
                          </h2>
                        </button>
                      )}

                      {/* Zero-Pill Unboxed Metadata */}
                      <div className="flex items-center gap-2 text-xs text-[#9CA3AF] mt-1 font-mono tabular-nums">
                        <span>
                          {proj.frames.length}{' '}
                          {proj.frames.length === 1 ? 'frame' : 'frames'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{m.fps} FPS</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {m.width}×{m.height}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setMenuOpenId(isMenuOpen ? null : m.id)
                      }
                      aria-label={`Project options for ${m.title}`}
                      className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#9CA3AF] hover:text-white hover:bg-white/5 transition-colors"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Quick Context Menu */}
                  {isMenuOpen && (
                    <div className="absolute right-3 bottom-14 z-20 w-48 bg-[#242730] border border-white/15 rounded-2xl p-1.5 shadow-xl space-y-0.5">
                      <button
                        type="button"
                        onClick={() => startRename(m.id, m.title)}
                        className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[#F4F5F7] hover:bg-white/10 flex items-center gap-2.5"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[#9CA3AF]" />
                        <span>Rename</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpenId(null);
                          onDuplicateProject(m.id);
                        }}
                        className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[#F4F5F7] hover:bg-white/10 flex items-center gap-2.5"
                      >
                        <Copy className="w-3.5 h-3.5 text-[#9CA3AF]" />
                        <span>Duplicate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpenId(null);
                          onExportAnx(m.id);
                        }}
                        className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-[#F4F5F7] hover:bg-white/10 flex items-center gap-2.5"
                      >
                        <Download className="w-3.5 h-3.5 text-[#9CA3AF]" />
                        <span>Backup (.anx)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpenId(null);
                          setConfirmDeleteId(m.id);
                        }}
                        className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-medium text-rose-400 hover:bg-rose-500/15 flex items-center gap-2.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}

                  {/* Inline Delete Confirmation */}
                  {isDeleting && (
                    <div className="px-4 pb-4 pt-1 flex items-center justify-between gap-2 bg-rose-500/10 border-t border-rose-500/20">
                      <span className="text-xs text-rose-200">Delete project?</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#C9CDD6] hover:bg-white/10"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteProject(m.id);
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500"
                        >
                          Confirm
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Mobile Floating '+' Button for rapid thumb reach */}
      <button
        type="button"
        onClick={onNewProject}
        aria-label="Create new animation project"
        className="sm:hidden fixed right-5 bottom-5 z-30 w-14 h-14 rounded-2xl bg-[#FF5A36] hover:bg-[#ff6d4d] text-white shadow-xl shadow-[#FF5A36]/30 flex items-center justify-center active:scale-95 transition-transform"
      >
        <Plus className="w-6 h-6" />
      </button>
    </div>
  );
};
