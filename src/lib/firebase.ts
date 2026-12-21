import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { FighterId, PublicFighterId } from '../game/types';

export const OWNER_EMAIL = 'fatimrafidhaka@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
  path: string | null,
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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function isOwnerUser(user: User | null): boolean {
  if (!user || !user.email || !user.emailVerified) return false;
  return user.email.toLowerCase() === OWNER_EMAIL;
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

/**
 * Verifies owner status against Firestore security rules (/ownerAccess/{uid})
 * which strictly enforce email == OWNER_EMAIL && email_verified == true.
 * Returns true only when both Firebase Auth identity AND Firestore rule check pass.
 */
export async function verifyOwnerAccessWithServer(user: User): Promise<boolean> {
  if (!isOwnerUser(user)) {
    return false;
  }
  const path = `ownerAccess/${user.uid}`;
  try {
    const ref = doc(db, 'ownerAccess', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerUid: user.uid,
        role: 'king_of_curses_owner',
        unlockedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    console.warn('Owner verification check rejected:', error);
    return false;
  }
}

export interface StoredMatchRecord {
  id: string;
  mode: 'local' | 'cpu';
  p1Fighter: FighterId;
  p2Fighter: PublicFighterId;
  winnerSide: 'p1' | 'p2' | 'draw';
  winnerFighter: FighterId | 'draw';
  p1Rounds: number;
  p2Rounds: number;
  durationSec: number;
  domainsCast: number;
  createdAtMs: number;
}

export async function saveMatchRecord(
  user: User,
  payload: Omit<StoredMatchRecord, 'id' | 'createdAtMs'>,
): Promise<void> {
  const path = 'matches';
  try {
    await addDoc(collection(db, path), {
      ownerId: user.uid,
      mode: payload.mode,
      p1Fighter: payload.p1Fighter,
      p2Fighter: payload.p2Fighter,
      winnerSide: payload.winnerSide,
      winnerFighter: payload.winnerFighter,
      p1Rounds: Math.max(0, Math.min(2, Math.round(payload.p1Rounds))),
      p2Rounds: Math.max(0, Math.min(2, Math.round(payload.p2Rounds))),
      durationSec: Math.max(0, Math.min(3600, Math.round(payload.durationSec))),
      domainsCast: Math.max(0, Math.min(100, Math.round(payload.domainsCast))),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadMatchHistory(user: User): Promise<StoredMatchRecord[]> {
  const path = 'matches';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', user.uid),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const data = docSnap.data();
        const created = data.createdAt;
        const ms =
          created && typeof created.toMillis === 'function'
            ? created.toMillis()
            : Date.now();
        return {
          id: docSnap.id,
          mode: (data.mode === 'local' ? 'local' : 'cpu') as 'local' | 'cpu',
          p1Fighter: data.p1Fighter,
          p2Fighter: data.p2Fighter,
          winnerSide: data.winnerSide,
          winnerFighter: data.winnerFighter,
          p1Rounds: Number(data.p1Rounds ?? 0),
          p2Rounds: Number(data.p2Rounds ?? 0),
          durationSec: Number(data.durationSec ?? 0),
          domainsCast: Number(data.domainsCast ?? 0),
          createdAtMs: ms,
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
