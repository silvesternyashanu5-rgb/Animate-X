import { useCallback, useEffect, useState } from 'react';
import { AuthGateModal } from './components/AuthGateModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GalleryView } from './components/GalleryView';
import { NewProjectModal } from './components/NewProjectModal';
import { StudioView } from './components/StudioView';
import type { PaperTexture, ProjectFullData, UserSession } from './types/studio';
import { triggerBlobDownload } from './utils/exporter';
import {
  deleteProjectFromCloud,
  signInWithGoogle,
  signOutAccount,
  subscribeAuth,
  syncProjectManifestToCloud,
  testFirestoreConnection,
} from './utils/firebase';
import {
  createNewProjectData,
  deleteLocalProject,
  ensureSeedDemoProject,
  exportAnxArchive,
  generateId,
  getAllLocalProjects,
  importAnxArchive,
  saveLocalProject,
} from './utils/storage';

const OFFLINE_DISMISSED_KEY = 'animate-x-offline-entered';

function StudioApp() {
  const [user, setUser] = useState<UserSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [enteredStudio, setEnteredStudio] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return true;
    return localStorage.getItem(OFFLINE_DISMISSED_KEY) === '1';
  });
  const [authError, setAuthError] = useState<string | null>(null);

  const [projects, setProjects] = useState<ProjectFullData[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [newModalOpen, setNewModalOpen] = useState(false);

  const ownerId = user?.uid || 'local-artist';

  const loadProjects = useCallback(async () => {
    const list = await ensureSeedDemoProject(ownerId);
    setProjects(list);
  }, [ownerId]);

  useEffect(() => {
    testFirestoreConnection();
    const unsub = subscribeAuth((session) => {
      setUser(session);
      setAuthReady(true);
      if (session) {
        setEnteredStudio(true);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      const session = await signInWithGoogle();
      setUser(session);
      setEnteredStudio(true);
      // Sync existing local project manifests up to user's Firestore space
      const current = await getAllLocalProjects();
      for (const proj of current) {
        await syncProjectManifestToCloud(session.uid, proj.manifest).catch(
          () => {}
        );
      }
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google Sign-In could not complete. You can continue offline anytime.'
      );
    }
  };

  const handleContinueOffline = () => {
    localStorage.setItem(OFFLINE_DISMISSED_KEY, '1');
    setEnteredStudio(true);
  };

  const handleCreateProject = async (params: {
    title: string;
    width: number;
    height: number;
    fps: number;
    backgroundType: 'color' | 'paper';
    backgroundColor: string;
    paperTexture: PaperTexture;
    backgroundImageDataUrl?: string;
    importedVideoFrameUrls?: string[];
  }) => {
    const created = await createNewProjectData({
      ...params,
      ownerId,
    });
    setNewModalOpen(false);
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.manifest.id);
    if (user) {
      syncProjectManifestToCloud(user.uid, created.manifest).catch(() => {});
    }
  };

  const handleDuplicateProject = async (projectId: string) => {
    const src = projects.find((p) => p.manifest.id === projectId);
    if (!src) return;
    const now = Date.now();
    const cloned: ProjectFullData = {
      manifest: {
        ...src.manifest,
        id: generateId('proj'),
        ownerId,
        title: `${src.manifest.title} Copy`,
        createdAt: now,
        updatedAt: now,
      },
      frames: src.frames.map((f) => ({
        ...f,
        id: generateId('frame'),
        layers: f.layers.map((l) => ({ ...l, id: generateId('layer') })),
      })),
      audioTracks: src.audioTracks.map((a) => ({ ...a, id: generateId('audio') })),
      referenceImageDataUrl: src.referenceImageDataUrl,
    };
    await saveLocalProject(cloned);
    setProjects((prev) => [cloned, ...prev]);
    if (user) {
      syncProjectManifestToCloud(user.uid, cloned.manifest).catch(() => {});
    }
  };

  const handleRenameProject = async (projectId: string, newTitle: string) => {
    const target = projects.find((p) => p.manifest.id === projectId);
    if (!target) return;
    const updated: ProjectFullData = {
      ...target,
      manifest: {
        ...target.manifest,
        title: newTitle.slice(0, 100),
        updatedAt: Date.now(),
      },
    };
    await saveLocalProject(updated);
    setProjects((prev) =>
      prev.map((p) => (p.manifest.id === projectId ? updated : p))
    );
    if (user) {
      syncProjectManifestToCloud(user.uid, updated.manifest).catch(() => {});
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    await deleteLocalProject(projectId);
    setProjects((prev) => prev.filter((p) => p.manifest.id !== projectId));
    if (user) {
      deleteProjectFromCloud(user.uid, projectId).catch(() => {});
    }
  };

  const handleExportAnx = async (projectId: string) => {
    const target = projects.find((p) => p.manifest.id === projectId);
    if (!target) return;
    const blob = await exportAnxArchive(target);
    const safe = (target.manifest.title || 'animate-x').replace(
      /[^a-zA-Z0-9_\-]+/g,
      '_'
    );
    triggerBlobDownload(blob, `${safe}.anx`);
  };

  const handleImportAnx = async (file: File) => {
    try {
      const imported = await importAnxArchive(file, ownerId);
      setProjects((prev) => [imported, ...prev]);
      if (user) {
        syncProjectManifestToCloud(user.uid, imported.manifest).catch(() => {});
      }
    } catch (err) {
      console.error('Failed to import .anx archive', err);
    }
  };

  const handleSyncManifest = useCallback(
    (latest: ProjectFullData) => {
      if (user) {
        syncProjectManifestToCloud(user.uid, latest.manifest).catch(() => {});
      }
    },
    [user]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#111215] flex items-center justify-center text-sm text-[#9CA3AF]">
        Loading Animate X...
      </div>
    );
  }

  if (!enteredStudio && !user) {
    return (
      <AuthGateModal
        onGoogleSignIn={handleGoogleSignIn}
        onContinueOffline={handleContinueOffline}
        authError={authError}
      />
    );
  }

  const activeProject = projects.find((p) => p.manifest.id === activeProjectId);
  if (activeProject) {
    return (
      <StudioView
        key={activeProject.manifest.id}
        initialProject={activeProject}
        onSyncManifest={handleSyncManifest}
        onBackToGallery={(latest) => {
          setProjects((prev) => {
            const next = prev.map((p) =>
              p.manifest.id === latest.manifest.id ? latest : p
            );
            next.sort((a, b) => b.manifest.updatedAt - a.manifest.updatedAt);
            return next;
          });
          setActiveProjectId(null);
        }}
      />
    );
  }

  return (
    <>
      <GalleryView
        projects={projects}
        user={user}
        onOpenProject={(id) => setActiveProjectId(id)}
        onNewProject={() => setNewModalOpen(true)}
        onDuplicateProject={handleDuplicateProject}
        onRenameProject={handleRenameProject}
        onDeleteProject={handleDeleteProject}
        onExportAnx={handleExportAnx}
        onImportAnx={handleImportAnx}
        onSignIn={() => {
          localStorage.removeItem(OFFLINE_DISMISSED_KEY);
          setEnteredStudio(false);
        }}
        onSignOut={async () => {
          await signOutAccount();
          setUser(null);
        }}
      />
      <NewProjectModal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        onCreate={handleCreateProject}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudioApp />
    </ErrorBoundary>
  );
}
