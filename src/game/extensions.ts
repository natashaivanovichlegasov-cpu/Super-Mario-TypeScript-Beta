/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  formatFirebaseUploadError,
  handleFirestoreError,
  OperationType,
} from '../firebase.ts';
import { maskEmailForDisplay } from './legalCompliance.ts';

export const GAME_EXTENSIONS_COLLECTION = 'game_extensions';
export const GAME_EXTENSIONS_REGISTRY_DOC_ID = 'registry';
export const GAME_EXTENSIONS_SCHEMA_VERSION = 1;
export const GAME_EXTENSIONS_NOTES_MAX_LEN = 300;

export const GAME_EXTENSION_IDS = [
  'snes_dsp_64bit',
  'hd_ultrahd_render',
  'world_online_cloud',
  'lunar_magic_editor',
  'multiplayer_sync',
  'voice_ui_translator',
  'smw_castle_fx',
  'pwa_offline_cache',
] as const;

export type GameExtensionId = (typeof GAME_EXTENSION_IDS)[number];

export type GameExtensionCategory = 'audio_graphics' | 'world_editor' | 'network_system';

export type GameExtensionStates = Record<GameExtensionId, boolean>;

export interface GameExtensionDefinition {
  id: GameExtensionId;
  name: string;
  description: string;
  impactWhenDisabled: string;
  category: GameExtensionCategory;
  version: string;
  critical: boolean;
  defaultEnabled: boolean;
}

export const GAME_EXTENSIONS_CATALOG: readonly GameExtensionDefinition[] = [
  {
    id: 'snes_dsp_64bit',
    name: 'Sintetizador S-DSP 128-Bit Full HD & MIDIs',
    description:
      'Motor de áudio 128-bit quad-precisão, dados digitais Ultra HD (.spc, .brr, .sf2, .xa, .str, .dat, .pak, .iso, .vb, .seq, .vh) e trilhas/fanfarras .MID.',
    impactWhenDisabled:
      'Reduz o áudio para ondas 8-bit simples sem Ultra S-DSP ou reprodução avançada de MIDI.',
    category: 'audio_graphics',
    version: '3.0.0',
    critical: true,
    defaultEnabled: true,
  },
  {
    id: 'hd_ultrahd_render',
    name: 'Renderização Gráfica HD & ULTRA HD',
    description:
      'Escala interna 4x/8x, suavização seletiva, sombras e efeitos luminosos em alta definição.',
    impactWhenDisabled:
      'Trava a qualidade visual no modo Clássico 256×240 (desativa HD e ULTRA HD).',
    category: 'audio_graphics',
    version: '1.8.0',
    critical: true,
    defaultEnabled: true,
  },
  {
    id: 'world_online_cloud',
    name: 'Modo World Online (Nuvem)',
    description:
      'Sincroniza ilhas, mapas oficiais e fases hospedadas no Firebase para o modo World Online.',
    impactWhenDisabled:
      'Bloqueia o acesso ao World Online e mantém apenas mapas locais offline.',
    category: 'world_editor',
    version: '1.5.2',
    critical: true,
    defaultEnabled: true,
  },
  {
    id: 'lunar_magic_editor',
    name: 'Editor Lunar Magic & Comunidade',
    description:
      'Editor de fases Map16, blocos customizados, canos warp e publicação na Comunidade.',
    impactWhenDisabled:
      'Desativa a abertura do Editor de Fases e da galeria online da Comunidade.',
    category: 'world_editor',
    version: '2.1.0',
    critical: false,
    defaultEnabled: true,
  },
  {
    id: 'multiplayer_sync',
    name: 'Multiplayer em Tempo Real',
    description:
      'Salas cooperativas e competitivas via WebSocket + Firestore com chat e sincronização de fase.',
    impactWhenDisabled:
      'Impede abrir ou entrar em salas de Multiplayer Online.',
    category: 'network_system',
    version: '1.6.0',
    critical: false,
    defaultEnabled: true,
  },
  {
    id: 'voice_ui_translator',
    name: 'Tradutor Universal & Voz ao Vivo',
    description:
      'Tradução automática da interface para dezenas de idiomas e tradutor de voz em tempo real.',
    impactWhenDisabled:
      'Desativa traduções remotas de interface e bloqueia o Tradutor de Voz ao Vivo.',
    category: 'network_system',
    version: '1.3.0',
    critical: false,
    defaultEnabled: true,
  },
  {
    id: 'smw_castle_fx',
    name: 'Efeitos Cinematográficos SMW & Castelos',
    description:
      'Cortina íris de abertura no Modo World e animação de demolição de castelos após chefes.',
    impactWhenDisabled:
      'Substitui abertura e demolição animada por transições diretas simples no mapa.',
    category: 'world_editor',
    version: '1.2.1',
    critical: false,
    defaultEnabled: true,
  },
  {
    id: 'pwa_offline_cache',
    name: 'Créditos Finais & Recursos PWA',
    description:
      'Sequência completa de créditos finais cinematográficos e suporte complementar offline/PWA.',
    impactWhenDisabled:
      'Restringe os créditos cinematográficos completos e avisos de instalação offline.',
    category: 'network_system',
    version: '1.4.0',
    critical: true,
    defaultEnabled: true,
  },
] as const;

export const DEFAULT_GAME_EXTENSION_STATES: GameExtensionStates = {
  snes_dsp_64bit: true,
  hd_ultrahd_render: true,
  world_online_cloud: true,
  lunar_magic_editor: true,
  multiplayer_sync: true,
  voice_ui_translator: true,
  smw_castle_fx: true,
  pwa_offline_cache: true,
};

export type GameExtensionsLoadStatus = 'loading' | 'loaded' | 'missing' | 'error';

export interface GameExtensionsLoadResult {
  status: GameExtensionsLoadStatus;
  loaded: boolean;
  source: 'firestore' | 'default' | 'fallback';
  publishedOnServer?: boolean;
  states: GameExtensionStates;
  notes: string;
  updatedByUid: string | null;
  updatedAtMs: number;
  warningTitle: string | null;
  warningMessage: string | null;
  errorDetail: string | null;
}

export function createInitialGameExtensionsState(): GameExtensionsLoadResult {
  return {
    status: 'loading',
    loaded: false,
    source: 'fallback',
    publishedOnServer: false,
    states: { ...DEFAULT_GAME_EXTENSION_STATES },
    notes: '',
    updatedByUid: null,
    updatedAtMs: 0,
    warningTitle: null,
    warningMessage: null,
    errorDetail: null,
  };
}

export function sanitizeExtensionStates(raw: unknown): GameExtensionStates {
  const input =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const result = { ...DEFAULT_GAME_EXTENSION_STATES };
  for (const id of GAME_EXTENSION_IDS) {
    if (typeof input[id] === 'boolean') {
      result[id] = input[id] as boolean;
    }
  }
  return result;
}

export function isValidExtensionStatesMap(raw: unknown): raw is GameExtensionStates {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const obj = raw as Record<string, unknown>;
  for (const id of GAME_EXTENSION_IDS) {
    if (typeof obj[id] !== 'boolean') return false;
  }
  return true;
}

export function isExtensionEnabled(
  states: Partial<GameExtensionStates> | null | undefined,
  id: GameExtensionId
): boolean {
  if (!states) return DEFAULT_GAME_EXTENSION_STATES[id];
  const val = states[id];
  return typeof val === 'boolean' ? val : DEFAULT_GAME_EXTENSION_STATES[id];
}

export function getDisabledExtensions(states: GameExtensionStates): GameExtensionDefinition[] {
  return GAME_EXTENSIONS_CATALOG.filter((ext) => !isExtensionEnabled(states, ext.id));
}

export function getDisabledCriticalExtensions(states: GameExtensionStates): GameExtensionDefinition[] {
  return GAME_EXTENSIONS_CATALOG.filter(
    (ext) => ext.critical && !isExtensionEnabled(states, ext.id)
  );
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

export function buildGameExtensionsRegistryWritePayload(input: {
  states: Partial<GameExtensionStates>;
  notes?: string;
  updatedByUid: string;
  createdAt: unknown;
  updatedAt: unknown;
}) {
  const cleanNotes = String(input.notes ?? '')
    .trim()
    .slice(0, GAME_EXTENSIONS_NOTES_MAX_LEN);
  const cleanStates = sanitizeExtensionStates(input.states);
  const cleanUid = String(input.updatedByUid || '').trim().slice(0, 128);

  return {
    registryId: GAME_EXTENSIONS_REGISTRY_DOC_ID,
    schemaVersion: GAME_EXTENSIONS_SCHEMA_VERSION,
    states: cleanStates,
    ...(cleanNotes.length > 0 ? { notes: cleanNotes } : { notes: '' }),
    updatedByUid: cleanUid,
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
  };
}

export function buildExtensionsLoadWarning(
  kind: 'missing' | 'error',
  detail?: string | null
): { title: string; message: string } {
  if (kind === 'missing') {
    return {
      title: 'Extensões do jogo não carregadas',
      message:
        'As extensões configuradas pelo administrador burocrata ainda não foram carregadas do servidor. O jogo pode não funcionar corretamente.',
    };
  }
  return {
    title: 'Falha ao carregar extensões ao entrar no jogo',
    message:
      detail && detail.trim().length > 0
        ? `Não foi possível carregar as extensões do servidor (${detail}). O jogo pode não funcionar corretamente.`
        : 'Não foi possível carregar as extensões do servidor ao entrar no jogo. O jogo pode não funcionar corretamente.',
  };
}

function logStartupExtensionsReadFailure(error: unknown, path: string): string {
  const errorMsg = error instanceof Error ? error.message : String(error ?? 'Erro desconhecido');
  const errInfo = {
    error: errorMsg,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      emailMasked: auth.currentUser?.email ? maskEmailForDisplay(auth.currentUser.email) : null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerIds:
        auth.currentUser?.providerData
          ?.map((provider) => provider.providerId)
          .filter((id): id is string => Boolean(id)) || [],
    },
    operationType: OperationType.GET,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return formatFirebaseUploadError(error, 'world_online');
}

export async function loadGameExtensionsAtStartup(options?: {
  timeoutMs?: number;
  simulateFailure?: boolean;
}): Promise<GameExtensionsLoadResult> {
  const path = `${GAME_EXTENSIONS_COLLECTION}/${GAME_EXTENSIONS_REGISTRY_DOC_ID}`;
  const timeoutMs = Math.max(1500, Math.min(15000, options?.timeoutMs ?? 7000));

  if (options?.simulateFailure) {
    const detail = 'Falha simulada no carregamento das extensões';
    const warning = buildExtensionsLoadWarning('error', detail);
    return {
      status: 'error',
      loaded: false,
      source: 'fallback',
      states: { ...DEFAULT_GAME_EXTENSION_STATES },
      notes: '',
      updatedByUid: null,
      updatedAtMs: 0,
      warningTitle: warning.title,
      warningMessage: warning.message,
      errorDetail: detail,
    };
  }

  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  try {
    const ref = doc(db, GAME_EXTENSIONS_COLLECTION, GAME_EXTENSIONS_REGISTRY_DOC_ID);
    let snap;
    try {
      snap = await Promise.race([
        getDocFromServer(ref),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => {
            reject(new Error('network timeout'));
          }, timeoutMs);
        }),
      ]);
    } catch (serverErr) {
      const msg = serverErr instanceof Error ? serverErr.message.toLowerCase() : '';
      const isPermDenied = msg.includes('permission') || msg.includes('insufficient');
      if (isPermDenied) {
        throw serverErr;
      }
      // Try Firestore local cache if server request timed out or device is offline
      const cachedSnap = await getDoc(ref);
      if (!cachedSnap.exists()) {
        throw serverErr;
      }
      snap = cachedSnap;
    }

    if (!snap.exists()) {
      // Server responded cleanly (works even without login) and no bureaucrat override doc exists yet:
      // all built-in extensions start active cleanly without false failure warnings.
      return {
        status: 'loaded',
        loaded: true,
        source: 'default',
        publishedOnServer: false,
        states: { ...DEFAULT_GAME_EXTENSION_STATES },
        notes: '',
        updatedByUid: null,
        updatedAtMs: 0,
        warningTitle: null,
        warningMessage: null,
        errorDetail: null,
      };
    }

    const data = snap.data() as Record<string, unknown>;
    if (!isValidExtensionStatesMap(data?.states)) {
      const warning = buildExtensionsLoadWarning('error', 'Registro de extensões corrompido ou incompleto');
      return {
        status: 'error',
        loaded: false,
        source: 'fallback',
        publishedOnServer: false,
        states: { ...DEFAULT_GAME_EXTENSION_STATES },
        notes: '',
        updatedByUid: null,
        updatedAtMs: 0,
        warningTitle: warning.title,
        warningMessage: warning.message,
        errorDetail: 'Estrutura de estados das extensões inválida no servidor.',
      };
    }

    return {
      status: 'loaded',
      loaded: true,
      source: 'firestore',
      publishedOnServer: true,
      states: sanitizeExtensionStates(data.states),
      notes: typeof data.notes === 'string' ? data.notes.slice(0, GAME_EXTENSIONS_NOTES_MAX_LEN) : '',
      updatedByUid: typeof data.updatedByUid === 'string' ? data.updatedByUid : null,
      updatedAtMs: timestampToMs(data.updatedAt),
      warningTitle: null,
      warningMessage: null,
      errorDetail: null,
    };
  } catch (error) {
    const readable = logStartupExtensionsReadFailure(error, path);
    const warning = buildExtensionsLoadWarning('error', readable);
    return {
      status: 'error',
      loaded: false,
      source: 'fallback',
      publishedOnServer: false,
      states: { ...DEFAULT_GAME_EXTENSION_STATES },
      notes: '',
      updatedByUid: null,
      updatedAtMs: 0,
      warningTitle: warning.title,
      warningMessage: warning.message,
      errorDetail: readable,
    };
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }
}

export function subscribeGameExtensions(
  onUpdate: (res: GameExtensionsLoadResult) => void,
  onError?: (err: unknown) => void
): () => void {
  const ref = doc(db, GAME_EXTENSIONS_COLLECTION, GAME_EXTENSIONS_REGISTRY_DOC_ID);
  const path = `${GAME_EXTENSIONS_COLLECTION}/${GAME_EXTENSIONS_REGISTRY_DOC_ID}`;
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        if (snap.metadata?.fromCache) {
          return;
        }
        onUpdate({
          status: 'loaded',
          loaded: true,
          source: 'default',
          publishedOnServer: false,
          states: { ...DEFAULT_GAME_EXTENSION_STATES },
          notes: '',
          updatedByUid: null,
          updatedAtMs: 0,
          warningTitle: null,
          warningMessage: null,
          errorDetail: null,
        });
        return;
      }
      const data = snap.data() as Record<string, unknown>;
      if (!isValidExtensionStatesMap(data?.states)) return;
      onUpdate({
        status: 'loaded',
        loaded: true,
        source: 'firestore',
        publishedOnServer: true,
        states: sanitizeExtensionStates(data.states),
        notes: typeof data.notes === 'string' ? data.notes.slice(0, GAME_EXTENSIONS_NOTES_MAX_LEN) : '',
        updatedByUid: typeof data.updatedByUid === 'string' ? data.updatedByUid : null,
        updatedAtMs: timestampToMs(data.updatedAt),
        warningTitle: null,
        warningMessage: null,
        errorDetail: null,
      });
    },
    (error) => {
      logStartupExtensionsReadFailure(error, path);
      onError?.(error);
    }
  );
}

export async function saveGameExtensionsByBureaucrat(input: {
  states: Partial<GameExtensionStates>;
  notes?: string;
}): Promise<GameExtensionsLoadResult> {
  const user = auth.currentUser;
  if (!user || !user.uid) {
    throw new Error('Faça login com uma conta Google de burocrata para gerenciar extensões.');
  }
  if (user.emailVerified === false) {
    throw new Error('Sua conta Google precisa estar com e-mail verificado para gerenciar extensões.');
  }

  const path = `${GAME_EXTENSIONS_COLLECTION}/${GAME_EXTENSIONS_REGISTRY_DOC_ID}`;
  const ref = doc(db, GAME_EXTENSIONS_COLLECTION, GAME_EXTENSIONS_REGISTRY_DOC_ID);
  const cleanStates = sanitizeExtensionStates(input.states);
  const cleanNotes = String(input.notes ?? '').trim().slice(0, GAME_EXTENSIONS_NOTES_MAX_LEN);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      const payload = buildGameExtensionsRegistryWritePayload({
        states: cleanStates,
        notes: cleanNotes,
        updatedByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, {
        schemaVersion: GAME_EXTENSIONS_SCHEMA_VERSION,
        states: cleanStates,
        notes: cleanNotes,
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      status: 'loaded',
      loaded: true,
      source: 'firestore',
      publishedOnServer: true,
      states: cleanStates,
      notes: cleanNotes,
      updatedByUid: user.uid,
      updatedAtMs: Date.now(),
      warningTitle: null,
      warningMessage: null,
      errorDetail: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
