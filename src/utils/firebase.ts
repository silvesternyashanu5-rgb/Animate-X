import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { ProjectManifest, UserSession } from '../types/studio';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionChecked = false;
export async function testFirestoreConnection(): Promise<void> {
  if (connectionChecked) return;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function toUserSession(user: User | null): UserSession | null {
  if (!user) return null;
  return {
    uid: user.uid,
    displayName: user.displayName || user.email?.split('@')[0] || 'Animator',
    email: user.email || '',
    photoURL: user.photoURL || undefined,
  };
}

export function subscribeAuth(callback: (user: UserSession | null) => void): () => void {
  return onAuthStateChanged(auth, (firebaseUser) => {
    callback(toUserSession(firebaseUser));
  });
}

export async function signInWithGoogle(): Promise<UserSession> {
  const cred = await signInWithPopup(auth, googleProvider);
  const session = toUserSession(cred.user);
  if (!session) throw new Error('Google Sign-In did not return a user.');
  await upsertUserProfile(session);
  return session;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function upsertUserProfile(user: UserSession): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const existing = await getDocFromServer(ref);
    const payload: Record<string, unknown> = {
      uid: user.uid,
      displayName: user.displayName.slice(0, 80) || 'Animator',
      email: user.email.slice(0, 160),
      updatedAt: serverTimestamp(),
    };
    if (user.photoURL && user.photoURL.length <= 512) {
      payload.photoURL = user.photoURL;
    }
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    } else {
      payload.createdAt = existing.data()?.createdAt || serverTimestamp();
      await setDoc(ref, payload, { merge: true });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncProjectManifestToCloud(
  userId: string,
  manifest: ProjectManifest
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const path = `users/${userId}/projects/${manifest.id}`;
  const ref = doc(db, 'users', userId, 'projects', manifest.id);
  try {
    const existing = await getDocFromServer(ref);
    const safeThumb =
      manifest.thumbnailDataUrl && manifest.thumbnailDataUrl.length <= 255000
        ? manifest.thumbnailDataUrl
        : undefined;
    const safePalette = (manifest.palette || []).slice(0, 32);

    const payload: Record<string, unknown> = {
      id: manifest.id,
      ownerId: userId,
      title: manifest.title.slice(0, 100) || 'Untitled Flipbook',
      width: Math.max(64, Math.min(3840, Math.round(manifest.width))),
      height: Math.max(64, Math.min(3840, Math.round(manifest.height))),
      fps: Math.max(1, Math.min(60, Math.round(manifest.fps))),
      backgroundType: manifest.backgroundType,
      backgroundColor: manifest.backgroundColor.slice(0, 16),
      paperTexture: manifest.paperTexture,
      frameCount: Math.max(1, Math.min(5000, Math.round(manifest.frameCount))),
      palette: safePalette,
      updatedAt: serverTimestamp(),
      createdAt: existing.exists()
        ? existing.data()?.createdAt || serverTimestamp()
        : serverTimestamp(),
    };
    if (safeThumb) {
      payload.thumbnailDataUrl = safeThumb;
    }

    await setDoc(ref, payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProjectFromCloud(userId: string, projectId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return;
  const path = `users/${userId}/projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCloudProjectManifests(userId: string): Promise<ProjectManifest[]> {
  if (!auth.currentUser || auth.currentUser.uid !== userId) return [];
  const path = `users/${userId}/projects`;
  try {
    const snap = await getDocs(collection(db, 'users', userId, 'projects'));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id),
        ownerId: String(data.ownerId),
        title: String(data.title),
        width: Number(data.width),
        height: Number(data.height),
        fps: Number(data.fps),
        backgroundType: data.backgroundType === 'color' ? 'color' : 'paper',
        backgroundColor: String(data.backgroundColor || '#FFFFFF'),
        paperTexture: data.paperTexture || 'smooth',
        frameCount: Number(data.frameCount || 1),
        thumbnailDataUrl: data.thumbnailDataUrl ? String(data.thumbnailDataUrl) : undefined,
        palette: Array.isArray(data.palette) ? data.palette.map(String) : [],
        createdAt: data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now(),
        updatedAt: data.updatedAt?.toMillis ? data.updatedAt.toMillis() : Date.now(),
        syncedToCloud: true,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
