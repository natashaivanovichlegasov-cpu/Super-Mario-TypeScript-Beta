/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase.ts';
import {
  ANTI_CHEAT_BOTS_COLLECTION,
  ANTI_CHEAT_INCIDENTS_COLLECTION,
  USER_MODERATION_COLLECTION,
} from './antiCheatBots.ts';
import {
  GAME_EXTENSIONS_CATALOG,
  GAME_EXTENSIONS_COLLECTION,
  GAME_EXTENSIONS_NOTES_MAX_LEN,
  GameExtensionDefinition,
  GameExtensionId,
  GameExtensionStates,
  isExtensionEnabled,
} from './extensions.ts';
import {
  WORLD_ONLINE_STAGES_COLLECTION,
  WORLD_ONLINE_WORLDS_COLLECTION,
} from './worldOnline.ts';

export const FIREBASE_FOLDER_CLASSIFICATION = 'Pasta' as const;
export const FIREBASE_JSON_FILE_CLASSIFICATION = 'Arquivo de Texto' as const;
export const EXTENSION_APP_FILE_CLASSIFICATION = 'Arquivo de Aplicação Editável' as const;

export const SYSTEM_ROOT_FOLDER_ID = 'sistema';
export const SYSTEM_ROOT_FOLDER_NAME = 'Sistema';
export const EXTENSIONS_PARENT_FOLDER_ID = 'sistema/extensoes';
export const EXTENSIONS_PARENT_FOLDER_NAME = 'Extensões';
export const EXTENSIONS_INNER_FOLDER_ID = 'sistema/extensoes/extensoes';
export const EXTENSIONS_INNER_FOLDER_NAME = 'Extensões';

export type OsViewMode = 'details' | 'icons';

export interface FirebaseCollectionCatalogEntry {
  id: string;
  label: string;
  description: string;
  classification: typeof FIREBASE_FOLDER_CLASSIFICATION;
  bureaucratWritable: boolean;
  bureaucratDeletable: boolean;
  readOnlyReason?: string;
  hasRoomSubcollections?: boolean;
}

export const FIREBASE_COLLECTIONS_CATALOG: readonly FirebaseCollectionCatalogEntry[] = [
  {
    id: 'users',
    label: 'users',
    description: 'Perfis privados de usuários autenticados (somente leitura admin por LGPD)',
    classification: FIREBASE_FOLDER_CLASSIFICATION,
    bureaucratWritable: false,
    bureaucratDeletable: false,
    readOnlyReason: 'As regras de segurança LGPD permitem edição/exclusão apenas pelo titular.',
  },
  {
    id: USER_MODERATION_COLLECTION,
    label: USER_MODERATION_COLLECTION,
    description: 'Registros administrativos de status, alertas e moderação de usuários',
    classification: FIREBASE_FOLDER_CLASSIFICATION,
    bureaucratWritable: true,
    bureaucratDeletable: true,
  },
  {
    id: GAME_EXTENSIONS_COLLECTION,
    label: GAME_EXTENSIONS_COLLECTION,
    description: 'Registro global de ativação das extensões do jogo',
    classification: FIREBASE_FOLDER_CLASSIFICATION,
    bureaucratWritable: true,
    bureaucratDeletable: true,
  },
  {
    id: ANTI_CHEAT_BOTS_COLLECTION,
    label: ANTI_CHEAT_BOTS_COLLECTION,
    description: 'Políticas e limites dos bots automáticos anti-trapaça',
    classification: FIREBASE_FOLDER_CLASSIFICATION,
    bureaucratWritable: true,
    bureaucratDeletable: true,
  },
  {
    id: ANTI_CHEAT_INCIDENTS_COLLECTION,
    label: ANTI_CHEAT_INCIDENTS_COLLECTION,
    description: 'Incidentes de pontuação suspeita e tempo anômalo de fase',
    classification: FIREBASE_FOLDER_CLASSIFICATION,
    bureaucratWritable: true,
    bureaucratDeletable: true,
  },
  {
    id: WORLD_ONLINE_STAGES_COLLECTION,
    label: WORLD_ONLINE_STAGES_COLLECTION,
    description: 'Fases oficiais em JSON do modo World Online',
    classification: FIREBASE_FOLDER_CLASSIFICATION,
    bureaucratWritable: true,
    bureaucratDeletable: true,
  },
  {
    id: WORLD_ONLINE_WORLDS_COLLECTION,
    label: WORLD_ONLINE_WORLDS_COLLECTION,
    description: 'Mapas de mundos e submundos do World Online',
    classification: FIREBASE_FOLDER_CLASSIFICATION,
    bureaucratWritable: true,
    bureaucratDeletable: true,
  },
  {
    id: 'community_levels',
    label: 'community_levels',
    description: 'Fases publicadas ou rascunhos enviados pela comunidade',
    classification: FIREBASE_FOLDER_CLASSIFICATION,
    bureaucratWritable: false,
    bureaucratDeletable: true,
    readOnlyReason: 'Edição direta bloqueada pelas regras (autor-only); moderação via exclusão permitida.',
  },
  {
    id: 'midi_tracks',
    label: 'midi_tracks',
    description: 'Trilhas MIDI em JSON hospedadas na nuvem',
    classification: FIREBASE_FOLDER_CLASSIFICATION,
    bureaucratWritable: false,
    bureaucratDeletable: true,
    readOnlyReason: 'Edição direta restrita ao autor; exclusão administrativa permitida.',
  },
  {
    id: 'rooms',
    label: 'rooms',
    description: 'Salas multiplayer em tempo real (com subpastas players, messages, events)',
    classification: FIREBASE_FOLDER_CLASSIFICATION,
    bureaucratWritable: false,
    bureaucratDeletable: false,
    hasRoomSubcollections: true,
    readOnlyReason: 'Salas em andamento são gerenciadas pelo host da partida.',
  },
  {
    id: 'content_reports',
    label: 'content_reports',
    description: 'Denúncias de moderação sob Marco Civil e LGPD',
    classification: FIREBASE_FOLDER_CLASSIFICATION,
    bureaucratWritable: true,
    bureaucratDeletable: true,
  },
] as const;

export const ROOM_SUBCOLLECTION_NAMES = ['players', 'messages', 'events'] as const;

export interface FirebaseJsonFileEntry {
  kind: 'json_text_file';
  classification: typeof FIREBASE_JSON_FILE_CLASSIFICATION;
  collectionPath: string;
  docId: string;
  fileName: string;
  fullPath: string;
  bytes: number;
  fieldsCount: number;
  updatedAtMs: number;
  jsonText: string;
  rawData: Record<string, unknown>;
}

export interface SystemFolderNode {
  id: string;
  parentId: string | null;
  name: string;
  classification: typeof FIREBASE_FOLDER_CLASSIFICATION;
  description: string;
}

export interface ExtensionAppFileEntry {
  kind: 'editable_application_file';
  classification: typeof EXTENSION_APP_FILE_CLASSIFICATION;
  folderId: string;
  extensionId: GameExtensionId;
  fileName: string;
  displayName: string;
  fullPath: string;
  version: string;
  category: GameExtensionDefinition['category'];
  critical: boolean;
  enabled: boolean;
  description: string;
  impactWhenDisabled: string;
  notes: string;
  updatedAtMs: number;
  appJsonText: string;
  bytes: number;
}

export interface SystemExtensionsTree {
  folders: Record<string, SystemFolderNode>;
  folderOrder: string[];
  extensionFiles: ExtensionAppFileEntry[];
}

export function classifyFirebaseEntityKind(
  nodeType: 'collection' | 'subcollection' | 'json_document'
): typeof FIREBASE_FOLDER_CLASSIFICATION | typeof FIREBASE_JSON_FILE_CLASSIFICATION {
  return nodeType === 'json_document'
    ? FIREBASE_JSON_FILE_CLASSIFICATION
    : FIREBASE_FOLDER_CLASSIFICATION;
}

export function formatOsBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (
    val &&
    typeof val === 'object' &&
    'toMillis' in val &&
    typeof (val as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return 0;
}

export function serializeFirestoreValueForJson(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return String(value);
    }
  }
  if (Array.isArray(value)) {
    return value.map((item) => serializeFirestoreValueForJson(item));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = serializeFirestoreValueForJson(v);
      }
    }
    return out;
  }
  return value;
}

export function getCollectionCatalogEntry(
  collectionPath: string
): FirebaseCollectionCatalogEntry | null {
  const root = collectionPath.split('/').filter(Boolean)[0] || '';
  if (!root) return null;
  if (collectionPath.includes('/') && root === 'rooms') {
    return {
      id: collectionPath,
      label: collectionPath.split('/').pop() || collectionPath,
      description: `Subcoleção da sala ${collectionPath.split('/')[1] || ''}`,
      classification: FIREBASE_FOLDER_CLASSIFICATION,
      bureaucratWritable: false,
      bureaucratDeletable: false,
      readOnlyReason: 'Subcoleção em tempo real da sala multiplayer.',
    };
  }
  return FIREBASE_COLLECTIONS_CATALOG.find((c) => c.id === root) || null;
}

export async function listFirebaseFolderDocuments(
  collectionPath: string,
  limitCount: number = 50
): Promise<FirebaseJsonFileEntry[]> {
  const cleanPath = collectionPath.split('/').filter(Boolean).join('/');
  if (!cleanPath) return [];
  const safeLimit = Math.max(1, Math.min(100, Math.round(limitCount)));

  try {
    const segs = cleanPath.split('/');
    const colRef =
      segs.length === 1
        ? collection(db, segs[0])
        : segs.length === 3
        ? collection(db, segs[0], segs[1], segs[2])
        : null;
    if (!colRef) {
      throw new Error(`Caminho de coleção inválido: ${cleanPath}`);
    }

    const snap = await getDocs(query(colRef, limit(safeLimit)));
    const entries: FirebaseJsonFileEntry[] = snap.docs.map((docSnap) => {
      const rawData = docSnap.data() as Record<string, unknown>;
      const serialized = serializeFirestoreValueForJson(rawData) as Record<string, unknown>;
      const jsonText = JSON.stringify(serialized, null, 2);
      const updatedMs =
        timestampToMs(rawData.updatedAt) || timestampToMs(rawData.createdAt) || 0;
      const bytes = new Blob([jsonText]).size;

      return {
        kind: 'json_text_file',
        classification: FIREBASE_JSON_FILE_CLASSIFICATION,
        collectionPath: cleanPath,
        docId: docSnap.id,
        fileName: `${docSnap.id}.json`,
        fullPath: `/${cleanPath}/${docSnap.id}.json`,
        bytes,
        fieldsCount: Object.keys(rawData).length,
        updatedAtMs: updatedMs,
        jsonText,
        rawData,
      };
    });

    return entries.sort((a, b) => a.fileName.localeCompare(b.fileName, 'pt-BR'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, cleanPath);
  }
}

export async function saveFirebaseJsonDocumentByBureaucrat(input: {
  collectionPath: string;
  docId: string;
  rawJsonText: string;
  existingRawData?: Record<string, unknown>;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.uid || user.emailVerified === false) {
    throw new Error('Autenticação de administrador burocrata verificada é obrigatória.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(input.rawJsonText);
  } catch {
    throw new Error('Erro de sintaxe no arquivo texto JSON. Corrija as aspas/chaves antes de salvar.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('O conteúdo do arquivo texto deve ser um objeto JSON válido ({ ... }).');
  }

  const rootCollection = input.collectionPath.split('/').filter(Boolean)[0] || '';
  const catalog = getCollectionCatalogEntry(input.collectionPath);
  if (!catalog?.bureaucratWritable) {
    throw new Error(
      catalog?.readOnlyReason ||
        `A coleção "${rootCollection}" está protegida como somente leitura nesta visualização.`
    );
  }

  const docPath = `${input.collectionPath}/${input.docId}`;
  const docRef = doc(db, input.collectionPath, input.docId);
  const nextData = { ...(parsed as Record<string, unknown>) };
  const existing = input.existingRawData || {};

  // Preserve immutable createdAt if present in Firestore snapshot, or stamp serverTimestamp()
  if (existing.createdAt !== undefined && existing.createdAt !== null) {
    nextData.createdAt = existing.createdAt;
  } else {
    nextData.createdAt = serverTimestamp();
  }
  nextData.updatedAt = serverTimestamp();

  // Synchronize mandatory identity / immutable key fields per Firestore Security Rules
  try {
    if (rootCollection === GAME_EXTENSIONS_COLLECTION) {
      await updateDoc(docRef, {
        schemaVersion:
          typeof nextData.schemaVersion === 'number' ? nextData.schemaVersion : 1,
        states: nextData.states,
        notes: typeof nextData.notes === 'string' ? nextData.notes.slice(0, 300) : '',
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
      return;
    }

    if (rootCollection === ANTI_CHEAT_BOTS_COLLECTION) {
      await updateDoc(docRef, {
        schemaVersion:
          typeof nextData.schemaVersion === 'number' ? nextData.schemaVersion : 1,
        patrolActive: Boolean(nextData.patrolActive),
        patrolIntervalSec: Number(nextData.patrolIntervalSec ?? 60),
        scoreBotEnabled: Boolean(nextData.scoreBotEnabled),
        maxSingleRunScore: Number(nextData.maxSingleRunScore ?? 250000),
        maxStageScoreDelta: Number(nextData.maxStageScoreDelta ?? 60000),
        maxPointsPerSecond: Number(nextData.maxPointsPerSecond ?? 1800),
        timeBotEnabled: Boolean(nextData.timeBotEnabled),
        minStageClearSec: Number(nextData.minStageClearSec ?? 7),
        maxClearTilesPerSec: Number(nextData.maxClearTilesPerSec ?? 16),
        integrityBotEnabled: Boolean(nextData.integrityBotEnabled),
        autoFlagOnCritical: Boolean(nextData.autoFlagOnCritical),
        lastPatrolSummary: String(nextData.lastPatrolSummary ?? '').slice(0, 240),
        lastPatrolAtMs: Number(nextData.lastPatrolAtMs ?? 0),
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
      return;
    }

    if (rootCollection === USER_MODERATION_COLLECTION) {
      await updateDoc(docRef, {
        displayName: String(nextData.displayName || existing.displayName || 'Jogador').slice(0, 50),
        status: nextData.status || 'active',
        flagsCount: Math.max(0, Math.min(9999, Math.round(Number(nextData.flagsCount ?? 0)))),
        lastIncidentReason: String(nextData.lastIncidentReason ?? '').slice(0, 240),
        note: String(nextData.note ?? '').slice(0, 300),
        moderatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
      return;
    }

    if (rootCollection === ANTI_CHEAT_INCIDENTS_COLLECTION) {
      await updateDoc(docRef, {
        status: nextData.status || existing.status || 'open',
        severity: nextData.severity || existing.severity || 'medium',
        reviewedByUid: user.uid,
        details: String(nextData.details ?? existing.details ?? '').slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    if (rootCollection === 'content_reports') {
      await updateDoc(docRef, {
        status: nextData.status || 'reviewed',
        updatedAt: serverTimestamp(),
      });
      return;
    }

    if (rootCollection === WORLD_ONLINE_STAGES_COLLECTION) {
      nextData.mapKey = input.docId;
      nextData.uploadedByUid = user.uid;
      await setDoc(docRef, nextData);
      return;
    }

    if (rootCollection === WORLD_ONLINE_WORLDS_COLLECTION) {
      nextData.worldKey = input.docId;
      nextData.id =
        typeof existing.id === 'string' && existing.id.trim() ? existing.id : input.docId;
      nextData.uploadedByUid = user.uid;
      await setDoc(docRef, nextData);
      return;
    }

    await setDoc(docRef, nextData);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteFirebaseDocumentByBureaucrat(input: {
  collectionPath: string;
  docId: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.uid || user.emailVerified === false) {
    throw new Error('Autenticação de administrador burocrata verificada é obrigatória.');
  }
  const catalog = getCollectionCatalogEntry(input.collectionPath);
  if (!catalog?.bureaucratDeletable) {
    throw new Error(
      catalog?.readOnlyReason || 'Exclusão não permitida pelas regras de segurança para esta pasta.'
    );
  }
  const docPath = `${input.collectionPath}/${input.docId}`;
  try {
    await deleteDoc(doc(db, input.collectionPath, input.docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

/**
 * Builds the OS-style hierarchical filesystem for Game Extensions:
 *   Sistema (Pasta do Sistema)
 *     └── Extensões (Pasta)
 *           └── Extensões (Pasta de Aplicações)
 *                 └── <ext>.app.json (Arquivo de Aplicação Editável)
 */
export function buildSystemExtensionsFileTree(input: {
  states: GameExtensionStates;
  notes: string;
  updatedAtMs: number;
}): SystemExtensionsTree {
  const folders: Record<string, SystemFolderNode> = {
    [SYSTEM_ROOT_FOLDER_ID]: {
      id: SYSTEM_ROOT_FOLDER_ID,
      parentId: null,
      name: SYSTEM_ROOT_FOLDER_NAME,
      classification: FIREBASE_FOLDER_CLASSIFICATION,
      description: 'Pasta principal do sistema operacional do jogo.',
    },
    [EXTENSIONS_PARENT_FOLDER_ID]: {
      id: EXTENSIONS_PARENT_FOLDER_ID,
      parentId: SYSTEM_ROOT_FOLDER_ID,
      name: EXTENSIONS_PARENT_FOLDER_NAME,
      classification: FIREBASE_FOLDER_CLASSIFICATION,
      description: 'Diretório de módulos de extensão dentro de Sistema.',
    },
    [EXTENSIONS_INNER_FOLDER_ID]: {
      id: EXTENSIONS_INNER_FOLDER_ID,
      parentId: EXTENSIONS_PARENT_FOLDER_ID,
      name: EXTENSIONS_INNER_FOLDER_NAME,
      classification: FIREBASE_FOLDER_CLASSIFICATION,
      description:
        'Pasta das extensões contendo todos os arquivos de aplicações editáveis do sistema.',
    },
  };

  const extensionFiles: ExtensionAppFileEntry[] = GAME_EXTENSIONS_CATALOG.map((ext) => {
    const enabled = isExtensionEnabled(input.states, ext.id);
    const fileName = `${ext.id}.app.json`;
    const manifest = {
      id: ext.id,
      name: ext.name,
      classification: EXTENSION_APP_FILE_CLASSIFICATION,
      executableType: 'editable-application',
      systemPath: `${SYSTEM_ROOT_FOLDER_NAME}/${EXTENSIONS_PARENT_FOLDER_NAME}/${EXTENSIONS_INNER_FOLDER_NAME}/${fileName}`,
      version: ext.version,
      category: ext.category,
      critical: ext.critical,
      enabled,
      description: ext.description,
      impactWhenDisabled: ext.impactWhenDisabled,
      adminNotes: input.notes || '',
    };
    const appJsonText = JSON.stringify(manifest, null, 2);
    return {
      kind: 'editable_application_file',
      classification: EXTENSION_APP_FILE_CLASSIFICATION,
      folderId: EXTENSIONS_INNER_FOLDER_ID,
      extensionId: ext.id,
      fileName,
      displayName: ext.name,
      fullPath: `${SYSTEM_ROOT_FOLDER_NAME}/${EXTENSIONS_PARENT_FOLDER_NAME}/${EXTENSIONS_INNER_FOLDER_NAME}/${fileName}`,
      version: ext.version,
      category: ext.category,
      critical: ext.critical,
      enabled,
      description: ext.description,
      impactWhenDisabled: ext.impactWhenDisabled,
      notes: input.notes || '',
      updatedAtMs: input.updatedAtMs,
      appJsonText,
      bytes: new Blob([appJsonText]).size,
    };
  });

  return {
    folders,
    folderOrder: [
      SYSTEM_ROOT_FOLDER_ID,
      EXTENSIONS_PARENT_FOLDER_ID,
      EXTENSIONS_INNER_FOLDER_ID,
    ],
    extensionFiles,
  };
}

export function getSystemFolderBreadcrumbs(
  folderId: string,
  tree: SystemExtensionsTree
): SystemFolderNode[] {
  const chain: SystemFolderNode[] = [];
  let cursor: SystemFolderNode | undefined = tree.folders[folderId];
  let guard = 0;
  while (cursor && guard < 10) {
    chain.unshift(cursor);
    cursor = cursor.parentId ? tree.folders[cursor.parentId] : undefined;
    guard += 1;
  }
  return chain;
}

export function getSystemFolderDirectSubfolders(
  folderId: string,
  tree: SystemExtensionsTree
): SystemFolderNode[] {
  return tree.folderOrder
    .map((id) => tree.folders[id])
    .filter((f): f is SystemFolderNode => Boolean(f && f.parentId === folderId));
}

export function getSystemFolderApplicationFiles(
  folderId: string,
  tree: SystemExtensionsTree
): ExtensionAppFileEntry[] {
  return tree.extensionFiles.filter((file) => file.folderId === folderId);
}

export function parseEditableExtensionAppJson(input: {
  rawJsonText: string;
  extensionId: GameExtensionId;
  fallbackEnabled: boolean;
  fallbackNotes: string;
}): { enabled: boolean; notes: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input.rawJsonText);
  } catch {
    throw new Error('JSON inválido no arquivo de aplicação editável.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('O manifesto do aplicativo deve ser um objeto JSON válido.');
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.id !== undefined && obj.id !== input.extensionId) {
    throw new Error(
      `O campo "id" (${String(obj.id)}) deve corresponder à aplicação "${input.extensionId}".`
    );
  }
  if (obj.enabled !== undefined && typeof obj.enabled !== 'boolean') {
    throw new Error('O campo "enabled" deve ser verdadeiro (true) ou falso (false).');
  }

  const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : input.fallbackEnabled;
  const notes =
    typeof obj.adminNotes === 'string'
      ? obj.adminNotes.trim().slice(0, GAME_EXTENSIONS_NOTES_MAX_LEN)
      : input.fallbackNotes;

  return { enabled, notes };
}
