/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Cloud MIDI service (R1.02.18D.4):
 * - Uploads .mid/.midi tracks to Firebase Firestore stored in JSON format (`midi_tracks`).
 * - Lists available Cloud MIDI tracks so each edited map can select one.
 * - Downloads the JSON MIDI document, compiles it into a valid binary Standard MIDI (.mid)
 *   buffer via `compileCustomMidiBgmToStandardMidiBytes`, and parses it for playback.
 * - Falls back cleanly to default stage music whenever the cloud MIDI is absent or unavailable.
 */
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';
import { cloneLevelData } from './levels.ts';
import {
  compileCloudMidiJsonToMidiExecution,
  compileCustomMidiBgmToStandardMidiBytes,
  CustomMidiBgm,
  MIDI_MAX_DURATION_SEC,
  MIDI_MAX_FILE_BYTES,
  MIDI_MAX_NOTES,
  MidiBgmNote,
  parseMidiFileToCustomBgm,
  sanitizeCustomMidiBgm,
} from './midiBgm.ts';
import { LevelData } from './types.ts';
import {
  getSafePublicDisplayName,
  sanitizePublicTextForLgpdAndMarcoCivil,
} from './legalCompliance.ts';

export const CLOUD_MIDI_COLLECTION = 'midi_tracks';
export const CLOUD_MIDI_TITLE_MAX_LEN = 64;
export const CLOUD_MIDI_OWNER_NAME_MAX_LEN = 50;

export interface CloudMidiTrackDocument {
  trackId: string;
  ownerUid: string;
  ownerName: string;
  title: string;
  bpm: number;
  durationSec: number;
  notesCount: number;
  notes: MidiBgmNote[];
  experimental: boolean;
  published: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CloudMidiTrackRecord {
  trackId: string;
  ownerUid: string;
  ownerName: string;
  title: string;
  bpm: number;
  durationSec: number;
  notesCount: number;
  bgm: CustomMidiBgm;
  published: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CompiledCloudMidiResult {
  trackId: string;
  title: string;
  compiledMidiBytes: Uint8Array;
  bgm: CustomMidiBgm;
}

export type CloudMidiJsonFetcher = (
  trackId: string
) => Promise<Record<string, unknown> | null> | Record<string, unknown> | null;

export function isValidCloudMidiTrackId(id: string): boolean {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

export function sanitizeCloudMidiTrackId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, 128);
  return isValidCloudMidiTrackId(trimmed) ? trimmed : undefined;
}

export function sanitizeCloudMidiTrackName(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, CLOUD_MIDI_TITLE_MAX_LEN);
  return trimmed.length > 0 ? trimmed : undefined;
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return 0;
}

function generateCloudMidiTrackId(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);
  const rand = Math.random().toString(36).slice(2, 8);
  return `midi_${slug || 'track'}_${Date.now()}_${rand}`.slice(0, 128);
}

export function buildCloudMidiTrackDocument(
  bgmInput: CustomMidiBgm,
  owner: { uid: string; displayName: string },
  options: { trackId: string; titleOverride?: string }
): CloudMidiTrackDocument {
  const cleanBgm = sanitizeCustomMidiBgm(bgmInput);
  if (!cleanBgm || cleanBgm.notes.length === 0) {
    throw new Error('O arquivo MIDI não possui notas reproduzíveis para envio à nuvem.');
  }

  const title =
    sanitizePublicTextForLgpdAndMarcoCivil(
      options.titleOverride || cleanBgm.name || 'MIDI BGM',
      CLOUD_MIDI_TITLE_MAX_LEN
    ) || 'MIDI BGM';
  const ownerName = getSafePublicDisplayName({
    displayName: owner.displayName,
    fallback: 'Jogador',
    maxLength: CLOUD_MIDI_OWNER_NAME_MAX_LEN,
  });
  const notes: MidiBgmNote[] = cleanBgm.notes.slice(0, MIDI_MAX_NOTES).map(n => {
    const note: MidiBgmNote = {
      t: Number(Math.max(0, Math.min(MIDI_MAX_DURATION_SEC, n.t)).toFixed(3)),
      d: Number(Math.max(0.04, Math.min(8, n.d)).toFixed(3)),
      m: Math.max(12, Math.min(108, Math.round(n.m))),
      v: Number(Math.max(0.15, Math.min(1, n.v)).toFixed(2)),
      r: (n.r === 3 ? 3 : n.r === 1 ? 1 : n.r === 2 ? 2 : 0) as 0 | 1 | 2 | 3,
    };
    if (note.r !== 3 && typeof n.p === 'number' && Number.isFinite(n.p) && n.p > 0) {
      note.p = Math.max(0, Math.min(127, Math.round(n.p)));
    }
    if (typeof n.pan === 'number' && Number.isFinite(n.pan) && Math.abs(n.pan) >= 0.05) {
      note.pan = Number(Math.max(-1, Math.min(1, n.pan)).toFixed(2));
    }
    if (note.r !== 3 && typeof n.bend === 'number' && Number.isFinite(n.bend) && Math.abs(n.bend) >= 0.05) {
      note.bend = Number(Math.max(-12, Math.min(12, n.bend)).toFixed(2));
    }
    return note;
  });

  return {
    trackId: options.trackId,
    ownerUid: owner.uid,
    ownerName,
    title,
    bpm: Math.max(20, Math.min(400, Math.round(cleanBgm.bpm || 120))),
    durationSec: Number(Math.max(0.5, Math.min(MIDI_MAX_DURATION_SEC, cleanBgm.durationSec)).toFixed(3)),
    notesCount: notes.length,
    notes,
    experimental: true,
    published: true,
  };
}

export function firestoreDocToCloudMidiRecord(
  docId: string,
  raw: Record<string, unknown>
): CloudMidiTrackRecord | null {
  const cleanBgm = sanitizeCustomMidiBgm({
    name: raw.title ?? raw.name ?? 'MIDI BGM',
    bpm: raw.bpm,
    durationSec: raw.durationSec,
    notes: raw.notes,
    experimental: true,
  });
  if (!cleanBgm) return null;

  const title = String(raw.title || cleanBgm.name || 'MIDI BGM').slice(0, CLOUD_MIDI_TITLE_MAX_LEN);
  cleanBgm.name = title;

  return {
    trackId: String(raw.trackId || docId),
    ownerUid: String(raw.ownerUid || ''),
    ownerName: String(raw.ownerName || 'Jogador').slice(0, CLOUD_MIDI_OWNER_NAME_MAX_LEN),
    title,
    bpm: cleanBgm.bpm,
    durationSec: cleanBgm.durationSec,
    notesCount: cleanBgm.notes.length,
    bgm: cleanBgm,
    published: raw.published !== false,
    createdAtMs: timestampToMs(raw.createdAt),
    updatedAtMs: timestampToMs(raw.updatedAt),
  };
}

export async function uploadCustomMidiJsonToCloud(
  bgm: CustomMidiBgm,
  options?: { titleOverride?: string }
): Promise<CloudMidiTrackRecord> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Faça login com sua conta Google antes de enviar arquivos MIDI para a nuvem.');
  }
  if (user.emailVerified === false) {
    throw new Error('Sua conta Google precisa estar com e-mail verificado para enviar trilhas MIDI na nuvem.');
  }
  const trackId = generateCloudMidiTrackId(options?.titleOverride || bgm.name || 'midi');
  const path = `${CLOUD_MIDI_COLLECTION}/${trackId}`;
  const docPayload = buildCloudMidiTrackDocument(
    bgm,
    {
      uid: user.uid,
      displayName: getSafePublicDisplayName({
        displayName: user.displayName,
        fallback: 'Jogador',
        maxLength: CLOUD_MIDI_OWNER_NAME_MAX_LEN,
      }),
    },
    {
      trackId,
      titleOverride: options?.titleOverride,
    }
  );

  try {
    await setDoc(doc(db, CLOUD_MIDI_COLLECTION, trackId), {
      ...docPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    const record = firestoreDocToCloudMidiRecord(trackId, {
      ...docPayload,
      createdAt: now,
      updatedAt: now,
    });
    if (!record) {
      throw new Error('Falha ao estruturar registro JSON do MIDI enviado.');
    }
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function uploadMidiFileToCloud(
  input: ArrayBuffer | Uint8Array,
  filename: string,
  titleOverride?: string
): Promise<CloudMidiTrackRecord> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength > MIDI_MAX_FILE_BYTES) {
    throw new Error('Arquivo MIDI excede o limite de 512 KB.');
  }
  const parsedBgm = parseMidiFileToCustomBgm(bytes, filename);
  return uploadCustomMidiJsonToCloud(parsedBgm, { titleOverride });
}

export async function fetchPublishedCloudMidiTracks(
  maxResults: number = 50
): Promise<CloudMidiTrackRecord[]> {
  try {
    const q = query(
      collection(db, CLOUD_MIDI_COLLECTION),
      where('published', '==', true),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    const records: CloudMidiTrackRecord[] = [];
    for (const d of snap.docs) {
      const rec = firestoreDocToCloudMidiRecord(d.id, d.data() as Record<string, unknown>);
      if (rec) records.push(rec);
    }
    records.sort((a, b) => b.createdAtMs - a.createdAtMs || b.updatedAtMs - a.updatedAtMs);
    return records;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, CLOUD_MIDI_COLLECTION);
  }
}

export function subscribePublishedCloudMidiTracks(
  onTracks: (tracks: CloudMidiTrackRecord[]) => void,
  onError?: (err: Error) => void,
  maxResults: number = 50
): () => void {
  const q = query(
    collection(db, CLOUD_MIDI_COLLECTION),
    where('published', '==', true),
    limit(maxResults)
  );
  return onSnapshot(
    q,
    snapshot => {
      const records: CloudMidiTrackRecord[] = [];
      for (const d of snapshot.docs) {
        const rec = firestoreDocToCloudMidiRecord(d.id, d.data() as Record<string, unknown>);
        if (rec) records.push(rec);
      }
      records.sort((a, b) => b.createdAtMs - a.createdAtMs || b.updatedAtMs - a.updatedAtMs);
      onTracks(records);
    },
    err => {
      try {
        handleFirestoreError(err, OperationType.LIST, CLOUD_MIDI_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function deleteCloudMidiTrack(trackId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Faça login com sua conta Google para excluir arquivos MIDI da nuvem.');
  }
  const cleanId = sanitizeCloudMidiTrackId(trackId);
  if (!cleanId) {
    throw new Error('Identificador de trilha MIDI inválido.');
  }
  const path = `${CLOUD_MIDI_COLLECTION}/${cleanId}`;
  try {
    await deleteDoc(doc(db, CLOUD_MIDI_COLLECTION, cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

async function defaultFirestoreCloudMidiJsonFetcher(
  trackId: string
): Promise<Record<string, unknown> | null> {
  const ref = doc(db, CLOUD_MIDI_COLLECTION, trackId);
  try {
    const serverSnap = await getDocFromServer(ref);
    return serverSnap.exists() ? (serverSnap.data() as Record<string, unknown>) : null;
  } catch {
    try {
      const cacheSnap = await getDoc(ref);
      return cacheSnap.exists() ? (cacheSnap.data() as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
}

/**
 * Downloads the Cloud MIDI JSON document for `trackId`, compiles it into binary `.mid` bytes,
 * and parses the compiled binary back into playable `CustomMidiBgm`.
 * Returns `null` safely if the cloud track is absent, deleted, malformed, or unreachable.
 */
export async function downloadAndCompileCloudMidiTrack(
  trackId: string,
  options?: { fetcher?: CloudMidiJsonFetcher; timeoutMs?: number }
): Promise<CompiledCloudMidiResult | null> {
  const cleanId = sanitizeCloudMidiTrackId(trackId);
  if (!cleanId) return null;

  const fetcher = options?.fetcher ?? defaultFirestoreCloudMidiJsonFetcher;
  const timeoutMs = Math.max(400, options?.timeoutMs ?? 2800);

  let rawJson: Record<string, unknown> | null = null;
  try {
    rawJson = await Promise.race([
      Promise.resolve(fetcher(cleanId)),
      new Promise<null>(resolve => setTimeout(() => resolve(null), timeoutMs)),
    ]);
  } catch {
    return null;
  }

  if (!rawJson || typeof rawJson !== 'object') {
    return null;
  }

  const title =
    sanitizeCloudMidiTrackName(rawJson.title) ||
    sanitizeCloudMidiTrackName(rawJson.name) ||
    cleanId;

  const compiled = compileCloudMidiJsonToMidiExecution(
    {
      name: title,
      bpm: rawJson.bpm,
      durationSec: rawJson.durationSec,
      notes: rawJson.notes,
      experimental: true,
    },
    `${title}.mid`
  );
  if (!compiled) {
    return null;
  }

  return {
    trackId: cleanId,
    title: compiled.bgm.name,
    compiledMidiBytes: compiled.compiledMidiBytes,
    bgm: compiled.bgm,
  };
}

/**
 * Resolves Cloud MIDI BGM for a LevelData prior to stage execution:
 * - If `level.cloudMidiTrackId` is set: fetches the JSON from cloud, compiles it to `.mid`,
 *   and attaches the compiled BGM to the level.
 * - If the cloud MIDI is absent or unavailable: clears `customMidiBgm` on the resolved copy so
 *   the engine cleanly executes the default stage music.
 */
export async function resolveLevelCloudMidiForExecution(
  levelInput: LevelData,
  options?: { fetcher?: CloudMidiJsonFetcher; timeoutMs?: number }
): Promise<{
  level: LevelData;
  source: 'cloud_midi_compiled' | 'fallback_default' | 'local_midi' | 'default_sound';
  compiledMidiBytes?: Uint8Array;
}> {
  const level = cloneLevelData(levelInput);
  const trackId = sanitizeCloudMidiTrackId(level.cloudMidiTrackId);
  if (!trackId) {
    return {
      level,
      source: level.customMidiBgm ? 'local_midi' : 'default_sound',
    };
  }

  const compiled = await downloadAndCompileCloudMidiTrack(trackId, options);
  if (!compiled) {
    level.customMidiBgm = undefined;
    return {
      level,
      source: 'fallback_default',
    };
  }

  level.customMidiBgm = {
    ...compiled.bgm,
    notes: compiled.bgm.notes.map(n => ({ ...n })),
  };
  level.cloudMidiTrackId = compiled.trackId;
  level.cloudMidiTrackName = compiled.title;
  return {
    level,
    source: 'cloud_midi_compiled',
    compiledMidiBytes: compiled.compiledMidiBytes,
  };
}

export function triggerDownloadCompiledMidiFile(bgm: CustomMidiBgm, filename?: string): Uint8Array {
  const bytes = compileCustomMidiBgmToStandardMidiBytes(bgm);
  const safeBase = (filename || bgm.name || 'musica')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'musica';
  const outName = safeBase.toLowerCase().endsWith('.mid') ? safeBase : `${safeBase}.mid`;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const copied = new Uint8Array(bytes.byteLength);
    copied.set(bytes);
    const blob = new Blob([copied.buffer], { type: 'audio/midi' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = outName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return bytes;
}
