import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { PlayerCharacter } from './game/types.ts';
import {
  getLegalPrivacyPreferences,
  LegalPrivacyPreferences,
  maskEmailForDisplay,
} from './game/legalCompliance.ts';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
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
    emailMasked?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerIds?: string[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  // LGPD Art. 46: Never emit raw email/PII into client error logs or thrown JSON payloads.
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      emailMasked: auth.currentUser?.email ? maskEmailForDisplay(auth.currentUser.email) : null,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerIds:
        auth.currentUser?.providerData
          ?.map((provider) => provider.providerId)
          .filter((id): id is string => Boolean(id)) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFirebaseUploadError(
  error: unknown,
  scope: 'community' | 'world_online' | 'midi' = 'community'
): string {
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');
  if (!rawMessage.trim()) {
    return 'Falha inesperada ao enviar dados para a nuvem.';
  }

  let parsed: Partial<FirestoreErrorInfo> | null = null;
  if (rawMessage.trim().startsWith('{')) {
    try {
      parsed = JSON.parse(rawMessage) as Partial<FirestoreErrorInfo>;
    } catch {
      parsed = null;
    }
  }

  const coreMsg = (parsed?.error || rawMessage).trim();
  const lower = coreMsg.toLowerCase();

  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    if (parsed?.authInfo?.emailVerified === false) {
      return 'Sua conta Google precisa estar com e-mail verificado para publicar na nuvem.';
    }
    if (!parsed?.authInfo?.userId && rawMessage.includes('authInfo')) {
      return 'Sessão Google expirada ou desconectada. Faça login novamente antes de enviar.';
    }
    if (scope === 'world_online') {
      return 'Permissão negada no World Online: confirme que está conectado com uma conta de burocrata verificada ou tente reenviar.';
    }
    if (scope === 'midi') {
      return 'Permissão negada ao salvar MIDI na nuvem: verifique seu login Google e tente novamente.';
    }
    return 'Permissão negada pelo Firestore ao enviar o mapa: verifique seu login Google (e-mail verificado) e os dados da fase.';
  }

  if (
    lower.includes('exceeds the maximum allowed size') ||
    lower.includes('1048576') ||
    lower.includes('document size')
  ) {
    return 'O mapa ultrapassou o limite de ~1 MB do documento Firestore. Reduza o número de blocos ou notas MIDI.';
  }

  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return 'Cota temporária do Firebase atingida. Aguarde alguns instantes e tente novamente.';
  }

  if (lower.includes('offline') || lower.includes('unavailable') || lower.includes('network')) {
    return 'Sem conexão estável com o Firebase no momento. Verifique sua internet e tente novamente.';
  }

  if (lower.includes('invalid-argument') || lower.includes('nested arrays')) {
    return 'Estrutura inválida no mapa para envio ao Firestore. Valide o JSON da fase e tente novamente.';
  }

  return coreMsg;
}

// Validate connection to Firestore on boot
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  await upsertUserProfile(result.user, 'wazzima');
  return result.user;
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function upsertUserProfile(
  user: User,
  preferredCharacter: PlayerCharacter = 'wazzima'
): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || 'Jogador').slice(0, 50);
  const email = (user.email || 'user@google.com').slice(0, 120);
  const rawPhoto = (user.photoURL || '').trim().slice(0, 300);
  const photoUrl = /^https:\/\/.+/i.test(rawPhoto) ? rawPhoto : '';
  const prefs = getLegalPrivacyPreferences();

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoUrl,
        preferredCharacter,
        lgpdConsentStatus: prefs.consentStatus,
        lgpdConsentVersion: prefs.policyVersion,
        ...(prefs.consentStatus !== 'pending' ? { lgpdConsentAt: serverTimestamp() } : {}),
        allowPublicPhoto: prefs.allowPublicProfilePhoto,
        anonymizePublicName: prefs.anonymizePublicName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        photoUrl,
        preferredCharacter: snap.data()?.preferredCharacter || preferredCharacter,
        allowPublicPhoto: prefs.allowPublicProfilePhoto,
        anonymizePublicName: prefs.anonymizePublicName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncUserPrivacyConsentToCloud(
  prefs: LegalPrivacyPreferences
): Promise<void> {
  const user = auth.currentUser;
  if (!user || user.emailVerified === false) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await upsertUserProfile(user, 'wazzima');
      return;
    }
    await updateDoc(ref, {
      lgpdConsentStatus: prefs.consentStatus,
      lgpdConsentVersion: prefs.policyVersion,
      lgpdConsentAt: serverTimestamp(),
      allowPublicPhoto: prefs.allowPublicProfilePhoto,
      anonymizePublicName: prefs.anonymizePublicName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Falha ao sincronizar preferências LGPD no perfil:', path, error);
  }
}

export async function fetchUserProfileDoc(uid: string): Promise<Record<string, unknown> | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as Record<string, unknown>) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deleteUserProfileDoc(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updatePreferredCharacter(
  uid: string,
  preferredCharacter: PlayerCharacter
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      preferredCharacter,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
