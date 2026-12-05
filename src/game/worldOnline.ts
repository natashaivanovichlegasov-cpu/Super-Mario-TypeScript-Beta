/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  doc,
  getDocFromServer,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';
import {
  levelDataToFirestorePayload,
  firestoreDocToCommunityLevel,
} from './communityLevels.ts';
import {
  cloneLevelData,
  createSecretVault,
  createWorld1_1,
  createWorld1_2,
  createWorld1_4,
  createWorld2_2,
  createWorldGhostHouse,
  createWorldDesertStage,
  createWorldSnowStage,
  createWorldSkyStage,
  createWorldForestStage,
  createWorldVolcanoStage,
  createWorldNightStage,
  createWorldSunsetStage,
  createWorldStarWorldStage,
  normalizeHexLevelCode,
  parseImportedLevelFile,
  sanitizeCustomLevelEntities,
  THEME_DEFAULT_BG,
} from './levels.ts';
import {
  HEX_LEVEL_LIST,
  LM_OVERWORLD_GRID_COLS,
  LM_OVERWORLD_GRID_ROWS,
  mergeSingleWorldIntoPack,
  parseSingleWorldJson,
  SMW_WORLD_ISLAND_NAME,
  WORLD_JSON_FILES_REGISTRY,
  WORLD_STAGE_JSON_REGISTRY,
  createSmwWiki1SecretRoom,
  createSmwWikiWorldStage,
  getDefaultWorldMapJson,
  type SmwBoardPalette,
  type SmwMapDecoration,
  type SmwMapNode,
  type SmwPathSegment,
  type SmwWorldIslandConfig,
  type SmwWorldMapJson,
} from './smwWorldMap.ts';
import { EDITOR_MAX_LEVEL_WIDTH, LevelData } from './types.ts';
import { sanitizeCustomMidiBgm } from './midiBgm.ts';

export const WORLD_ONLINE_STAGES_COLLECTION = 'world_online_stages';
export const WORLD_ONLINE_WORLDS_COLLECTION = 'world_online_worlds';
export const BUREAUCRAT_GATE_COLLECTION = 'bureaucrat_gate';

export interface WorldOnlineStageRef {
  mapKey: string;
  suggestedFilename: string;
  hexId?: string;
}

export type WorldOnlineStageFetchResult =
  | {
      exists: true;
      mapKey: string;
      sourceFilename: string;
      updatedAtMs: number;
      uploadedByUid: string;
      level: LevelData;
    }
  | {
      exists: false;
      mapKey: string;
      suggestedFilename: string;
      canSeedFromRepo: boolean;
    };

export type WorldOnlineWorldFetchResult =
  | {
      exists: true;
      worldKey: string;
      sourceFilename: string;
      updatedAtMs: number;
      uploadedByUid: string;
      island: SmwWorldIslandConfig;
    }
  | {
      exists: false;
      worldKey: string;
      suggestedFilename: string;
      canSeedFromRepo: boolean;
    };

export interface WorldOnlineWorldsPackResult {
  worldPack: SmwWorldMapJson | null;
  uploadedWorlds: SmwWorldIslandConfig[];
  missingWorldKeys: { worldKey: string; suggestedFilename: string; label: string }[];
  defaultWorldExists: boolean;
}

function clampNum(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return 0;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Recursively removes undefined fields from plain objects/arrays before writing to Firestore
 * while preserving Firestore sentinel values (serverTimestamp / FieldValue) and Timestamp instances.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(item => stripUndefinedDeep(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export interface FirestorePointMap {
  x: number;
  y: number;
}

export interface FirestoreWorldPathSegment {
  fromId: string;
  toId: string;
  fromOrder: number;
  toOrder: number;
  p0: FirestorePointMap;
  c1: FirestorePointMap;
  c2: FirestorePointMap;
  p1: FirestorePointMap;
  waypoints?: FirestorePointMap[];
  lineStyle?: 'straight' | 'orthogonal';
  isSecretRoute?: boolean;
  eventId?: number;
}

function toFirestorePointMap(pt: [number, number]): FirestorePointMap {
  return {
    x: Number.isFinite(pt[0]) ? pt[0] : 50,
    y: Number.isFinite(pt[1]) ? pt[1] : 50,
  };
}

export function serializeWorldPathsForFirestore(
  paths: SmwPathSegment[]
): FirestoreWorldPathSegment[] {
  return paths.slice(0, 128).map(seg => ({
    fromId: seg.fromId,
    toId: seg.toId,
    fromOrder: seg.fromOrder,
    toOrder: seg.toOrder,
    p0: toFirestorePointMap(seg.p0),
    c1: toFirestorePointMap(seg.c1),
    c2: toFirestorePointMap(seg.c2),
    p1: toFirestorePointMap(seg.p1),
    ...(Array.isArray(seg.waypoints) && seg.waypoints.length >= 2
      ? { waypoints: seg.waypoints.map(pt => toFirestorePointMap(pt)) }
      : {}),
    ...(seg.lineStyle ? { lineStyle: seg.lineStyle } : {}),
    ...(seg.isSecretRoute ? { isSecretRoute: true } : {}),
    ...(typeof seg.eventId === 'number' && Number.isFinite(seg.eventId)
      ? { eventId: seg.eventId }
      : {}),
  }));
}

/**
 * Detects any direct nested array (Array inside Array) which Firestore rejects on write.
 */
export function findNestedArrayPath(
  value: unknown,
  currentPath: string = 'root',
  insideArray: boolean = false
): string | null {
  if (Array.isArray(value)) {
    if (insideArray) return currentPath;
    for (let i = 0; i < value.length; i++) {
      const nested = findNestedArrayPath(value[i], `${currentPath}[${i}]`, true);
      if (nested) return nested;
    }
    return null;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const nested = findNestedArrayPath(v, `${currentPath}.${k}`, false);
      if (nested) return nested;
    }
  }
  return null;
}

export function buildWorldOnlineWorldDocData(
  worldKey: string,
  islandInput: SmwWorldIslandConfig,
  options: {
    id?: string;
    sourceFilename?: string;
    uploadedByUid: string;
    createdAt: unknown;
    updatedAt: unknown;
  }
) {
  const sanitizedIsland = parseSingleWorldJson({
    ...islandInput,
    id: worldKey,
  });

  const resolvedFilename =
    (options.sourceFilename || getWorldSuggestedFilename(worldKey)).trim().slice(0, 96) ||
    `worlds/${worldKey}.json`;

  const validPalettes = new Set<SmwBoardPalette>([
    'grass',
    'desert',
    'ocean',
    'haunted',
    'volcano',
    'snow',
    'sky',
    'forest',
    'night',
    'star',
  ]);
  const boardPalette: SmwBoardPalette =
    sanitizedIsland.boardPalette && validPalettes.has(sanitizedIsland.boardPalette)
      ? sanitizedIsland.boardPalette
      : 'grass';

  const nodes: SmwMapNode[] = sanitizedIsland.nodes.slice(0, 64).map(node => {
    if (!node.customMidiBgm) return node;
    const { customMidiBgm: _omitMidi, ...restNode } = node;
    return restNode;
  });
  const paths = serializeWorldPathsForFirestore(sanitizedIsland.paths);
  const decorations: SmwMapDecoration[] = (sanitizedIsland.decorations ?? []).slice(0, 128);

  return stripUndefinedDeep({
    worldKey,
    id: options.id && options.id.trim() ? options.id.trim() : worldKey,
    number: Math.floor(clampNum(sanitizedIsland.number || 1, 1, 99, 1)),
    worldType: sanitizedIsland.worldType === 'subworld' ? 'subworld' : 'main',
    parentWorldId: String(sanitizedIsland.parentWorldId || '').slice(0, 64),
    subworldId: String(sanitizedIsland.subworldId || '').slice(0, 64),
    overworldGrid: {
      cols: Math.floor(
        clampNum(sanitizedIsland.overworldGrid?.cols || LM_OVERWORLD_GRID_COLS, 10, 60, 25)
      ),
      rows: Math.floor(
        clampNum(sanitizedIsland.overworldGrid?.rows || LM_OVERWORLD_GRID_ROWS, 10, 60, 20)
      ),
    },
    name: (sanitizedIsland.name || worldKey).trim().slice(0, 64) || 'MUNDO ONLINE',
    subtitle: (sanitizedIsland.subtitle || '').trim().slice(0, 120),
    playable: Boolean(sanitizedIsland.playable),
    boardPalette,
    introStory: (sanitizedIsland.introStory || '').trim().slice(0, 400),
    nodes,
    paths,
    decorations,
    sourceFilename: resolvedFilename,
    uploadedByUid: options.uploadedByUid,
    createdAt: options.createdAt,
    updatedAt: options.updatedAt,
  });
}

export function normalizeWorldOnlineKey(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 128);
  return cleaned || 'wiki-1-overworld';
}

export function getWorldSuggestedFilename(worldKey: string): string {
  const norm = normalizeWorldOnlineKey(worldKey);
  const regEntry = WORLD_JSON_FILES_REGISTRY.find(entry => entry.id === norm);
  if (regEntry) return regEntry.filename;
  return `worlds/${norm}.json`;
}

/**
 * Checks Firestore Security Rules `/bureaucrat_gate/{uid}` to determine
 * whether the currently signed-in Google account is a verified bureaucrat.
 * Never embeds or compares email strings in client code.
 */
export async function checkIsBureaucrat(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.uid) return false;
  try {
    await getDocFromServer(doc(db, BUREAUCRAT_GATE_COLLECTION, user.uid));
    return true;
  } catch {
    return false;
  }
}

export function resolveWorldOnlineStageRef(input: {
  node?: Pick<SmwMapNode, 'id' | 'stageKey' | 'hexId' | 'switchColor' | 'isSwitchPalace'>;
  toLevel?: string;
  targetHex?: string;
}): WorldOnlineStageRef {
  const normHex = normalizeHexLevelCode(input.targetHex) || normalizeHexLevelCode(input.node?.hexId);
  if (normHex) {
    const worldRegByHex = WORLD_STAGE_JSON_REGISTRY.find(e => e.hexId === normHex);
    if (worldRegByHex) {
      return {
        mapKey: normalizeWorldOnlineKey(worldRegByHex.key),
        suggestedFilename: worldRegByHex.filename,
        hexId: normHex,
      };
    }
    const hexItem = HEX_LEVEL_LIST.find(h => h.hexId === normHex);
    return {
      mapKey: normalizeWorldOnlineKey(`hex-${normHex}`),
      suggestedFilename: hexItem?.sourceFile || `${normHex}.json`,
      hexId: normHex,
    };
  }

  const rawRef = (input.toLevel || input.node?.stageKey || input.node?.id || '').trim();
  if (rawRef.startsWith('hex:')) {
    const subHex = normalizeHexLevelCode(rawRef.slice(4));
    if (subHex) {
      const worldRegByHex = WORLD_STAGE_JSON_REGISTRY.find(e => e.hexId === subHex);
      if (worldRegByHex) {
        return {
          mapKey: normalizeWorldOnlineKey(worldRegByHex.key),
          suggestedFilename: worldRegByHex.filename,
          hexId: subHex,
        };
      }
      const hexItem = HEX_LEVEL_LIST.find(h => h.hexId === subHex);
      return {
        mapKey: normalizeWorldOnlineKey(`hex-${subHex}`),
        suggestedFilename: hexItem?.sourceFile || `${subHex}.json`,
        hexId: subHex,
      };
    }
  }

  const regByKey = WORLD_STAGE_JSON_REGISTRY.find(e => e.key === rawRef);
  if (regByKey) {
    return {
      mapKey: normalizeWorldOnlineKey(regByKey.key),
      suggestedFilename: regByKey.filename,
      hexId: regByKey.hexId,
    };
  }

  if (rawRef === 'theme:night' || input.node?.stageKey === 'theme:night') {
    return { mapKey: 'hex-011A', suggestedFilename: 'theme-night.json', hexId: '011A' };
  }
  if (rawRef === 'theme:sunset' || input.node?.stageKey === 'theme:sunset') {
    return { mapKey: 'hex-011B', suggestedFilename: 'theme-sunset.json', hexId: '011B' };
  }
  if (rawRef === 'theme:star_world' || input.node?.stageKey === 'theme:star_world') {
    return { mapKey: 'hex-011C', suggestedFilename: 'theme-star-world.json', hexId: '011C' };
  }
  if (rawRef === 'theme:desert') {
    return { mapKey: 'hex-0115', suggestedFilename: 'theme-desert.json', hexId: '0115' };
  }
  if (rawRef === 'theme:snow') {
    return { mapKey: 'hex-0116', suggestedFilename: 'theme-snow.json', hexId: '0116' };
  }
  if (rawRef === 'theme:sky') {
    return { mapKey: 'hex-0117', suggestedFilename: 'theme-sky.json', hexId: '0117' };
  }
  if (rawRef === 'theme:forest') {
    return { mapKey: 'hex-0118', suggestedFilename: 'theme-forest.json', hexId: '0118' };
  }
  if (rawRef === 'theme:volcano') {
    return { mapKey: 'hex-0119', suggestedFilename: 'theme-volcano.json', hexId: '0119' };
  }

  if (rawRef === 'secret-vault') {
    return { mapKey: 'secret-vault', suggestedFilename: 'secret-vault.json' };
  }

  if (input.node?.isSwitchPalace && input.node.switchColor) {
    const swKey = `wiki-switch-${input.node.switchColor}`;
    const swReg = WORLD_STAGE_JSON_REGISTRY.find(e => e.key === swKey);
    if (swReg) {
      return {
        mapKey: normalizeWorldOnlineKey(swReg.key),
        suggestedFilename: swReg.filename,
        hexId: swReg.hexId,
      };
    }
  }

  const key = normalizeWorldOnlineKey(rawRef || 'wiki-1-overworld');
  return {
    mapKey: key,
    suggestedFilename: `${key}.json`,
  };
}

/**
 * Returns a local repository stage template strictly for bureaucrat 1-click upload seeding.
 * Never used as a silent fallback during World Online gameplay.
 */
export function getLocalRepositoryStageTemplate(mapKey: string): LevelData | null {
  const normKey = normalizeWorldOnlineKey(mapKey);
  if (normKey === 'smw-wiki-1-secret') {
    return createSmwWiki1SecretRoom();
  }
  if (normKey === 'secret-vault') {
    return createSecretVault();
  }
  if (normKey === 'world-1-1') return createWorld1_1();
  if (normKey === 'world-1-2') return createWorld1_2();
  if (normKey === 'world-2-2') return createWorld2_2();
  if (normKey === 'world-ghost') return createWorldGhostHouse();
  if (normKey === 'world-1-4') return createWorld1_4();

  const worldReg = WORLD_STAGE_JSON_REGISTRY.find(
    e => normalizeWorldOnlineKey(e.key) === normKey
  );
  if (worldReg) {
    return createSmwWikiWorldStage(worldReg.key);
  }

  const hexCodeMatch = normKey.match(/^hex-([0-9a-fA-F]{4})$/);
  if (hexCodeMatch) {
    const code = hexCodeMatch[1].toUpperCase();
    const foundHex = HEX_LEVEL_LIST.find(h => h.hexId === code);
    if (foundHex) {
      return foundHex.loadLevel();
    }
    if (code === '0115') return createWorldDesertStage();
    if (code === '0116') return createWorldSnowStage();
    if (code === '0117') return createWorldSkyStage();
    if (code === '0118') return createWorldForestStage();
    if (code === '0119') return createWorldVolcanoStage();
    if (code === '011A') return createWorldNightStage();
    if (code === '011B') return createWorldSunsetStage();
    if (code === '011C') return createWorldStarWorldStage();
  }

  return null;
}

/**
 * Returns a local repository World/Subworld island template strictly for bureaucrat upload seeding.
 */
export function getLocalRepositoryWorldTemplate(worldKey: string): SmwWorldIslandConfig | null {
  const norm = normalizeWorldOnlineKey(worldKey);
  const regEntry = WORLD_JSON_FILES_REGISTRY.find(e => e.id === norm);
  if (regEntry) {
    try {
      return parseSingleWorldJson(regEntry.rawJson);
    } catch {
      return null;
    }
  }
  const def = getDefaultWorldMapJson();
  return def.islands.find(i => i.id === norm) ?? null;
}

export function getCanonicalWorldOnlineStageChoices(): {
  mapKey: string;
  label: string;
  filename: string;
}[] {
  const seen = new Set<string>();
  const items: { mapKey: string; label: string; filename: string }[] = [];
  for (const entry of WORLD_STAGE_JSON_REGISTRY) {
    const key = normalizeWorldOnlineKey(entry.key);
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      mapKey: key,
      label: `${entry.label} (${entry.filename})`,
      filename: entry.filename,
    });
  }
  for (const hexItem of HEX_LEVEL_LIST) {
    if (hexItem.isExampleMap) continue;
    const byRegistry = WORLD_STAGE_JSON_REGISTRY.find(e => e.hexId === hexItem.hexId);
    const key = byRegistry
      ? normalizeWorldOnlineKey(byRegistry.key)
      : normalizeWorldOnlineKey(`hex-${hexItem.hexId}`);
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      mapKey: key,
      label: `${hexItem.label} (${hexItem.sourceFile})`,
      filename: hexItem.sourceFile,
    });
  }
  items.push({
    mapKey: 'secret-vault',
    label: 'Porão Secreto (secret-vault.json)',
    filename: 'secret-vault.json',
  });
  return items;
}

function firestoreDocToWorldOnlineStage(
  mapKey: string,
  raw: Record<string, unknown>
): LevelData {
  const rec = firestoreDocToCommunityLevel(mapKey, raw);
  const lowGravity = raw.lowGravity === true;
  const lockLeftScroll = raw.lockLeftScroll === true;
  const smwNodeId =
    typeof raw.smwNodeId === 'string' && raw.smwNodeId.trim()
      ? raw.smwNodeId.trim().slice(0, 64)
      : undefined;
  const smwWorldName =
    typeof raw.smwWorldName === 'string' && raw.smwWorldName.trim()
      ? raw.smwWorldName.trim().slice(0, 64)
      : SMW_WORLD_ISLAND_NAME;
  const bossName =
    typeof raw.bossName === 'string' && raw.bossName.trim()
      ? raw.bossName.trim().slice(0, 48)
      : undefined;
  const isFinalCastle = raw.isFinalCastle === true;

  const biomeLabel =
    typeof raw.biomeLabel === 'string' && raw.biomeLabel.trim()
      ? raw.biomeLabel.trim().slice(0, 48)
      : rec.level.biomeLabel;

  return {
    ...rec.level,
    id: mapKey,
    lowGravity,
    lockLeftScroll,
    smwNodeId,
    smwWorldName,
    bossName,
    biomeLabel,
    isFinalCastle,
    isCustom: false,
  };
}

export async function fetchWorldOnlineStage(mapKeyRaw: string): Promise<WorldOnlineStageFetchResult> {
  const mapKey = normalizeWorldOnlineKey(mapKeyRaw);
  const path = `${WORLD_ONLINE_STAGES_COLLECTION}/${mapKey}`;
  try {
    const snap = await getDocFromServer(doc(db, WORLD_ONLINE_STAGES_COLLECTION, mapKey));
    if (!snap.exists()) {
      const reg = WORLD_STAGE_JSON_REGISTRY.find(e => normalizeWorldOnlineKey(e.key) === mapKey);
      const suggestedFilename = reg?.filename || `${mapKey}.json`;
      return {
        exists: false,
        mapKey,
        suggestedFilename,
        canSeedFromRepo: Boolean(getLocalRepositoryStageTemplate(mapKey)),
      };
    }
    const raw = snap.data() as Record<string, unknown>;
    const level = firestoreDocToWorldOnlineStage(mapKey, raw);
    return {
      exists: true,
      mapKey,
      sourceFilename: String(raw.sourceFilename || `${mapKey}.json`),
      updatedAtMs: timestampToMs(raw.updatedAt),
      uploadedByUid: String(raw.uploadedByUid || ''),
      level,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    throw err;
  }
}

const VALID_WORLD_ONLINE_STAGE_THEMES = new Set<LevelData['theme']>([
  'overworld',
  'underground',
  'underwater',
  'castle',
  'ghost_house',
  'desert',
  'snow',
  'sky',
  'forest',
  'volcano',
  'night',
  'sunset',
  'star_world',
]);

export function buildWorldOnlineStageDocData(
  mapKeyRaw: string,
  levelInput: LevelData,
  options: {
    sourceFilename?: string;
    smwNodeId?: string;
    smwWorldName?: string;
    bossName?: string;
    isFinalCastle?: boolean;
    uploadedByUid: string;
    createdAt: unknown;
    updatedAt: unknown;
  }
) {
  const mapKey = normalizeWorldOnlineKey(mapKeyRaw);
  const sanitized = sanitizeCustomLevelEntities(cloneLevelData(levelInput)).level;
  const theme: LevelData['theme'] = VALID_WORLD_ONLINE_STAGE_THEMES.has(sanitized.theme)
    ? sanitized.theme
    : 'overworld';
  const width = Math.floor(clampNum(sanitized.width, 20, EDITOR_MAX_LEVEL_WIDTH, 100));
  const title =
    (sanitized.name || mapKey.toUpperCase()).trim().slice(0, 32) || 'WORLD ONLINE STAGE';
  const sourceFilename =
    (options.sourceFilename || `${mapKey}.json`).trim().slice(0, 96) || `${mapKey}.json`;
  const rawBg = (sanitized.bgColor || THEME_DEFAULT_BG[theme] || '#5c94fc').trim().slice(0, 24);
  const bgColor = /^#[0-9a-fA-F]{3,8}$/.test(rawBg) ? rawBg : (THEME_DEFAULT_BG[theme] || '#5c94fc');
  const musicTrack = (sanitized.musicTrack || '').trim().slice(0, 24) || 'auto';
  const timeLimit = Math.floor(clampNum(sanitized.timeLimit, 60, 999, 400));
  const enemySpeedMultiplier = Number(
    clampNum(sanitized.enemySpeedMultiplier ?? 1, 0.5, 3, 1).toFixed(2)
  );
  const hexId = (sanitized.hexId || '').trim().slice(0, 8);
  const entryType: 'normal' | 'pipe' = sanitized.entryType === 'pipe' ? 'pipe' : 'normal';
  const entryPipeDir: 'up' | 'down' | 'left' | 'right' =
    sanitized.entryPipeDir === 'down' ||
    sanitized.entryPipeDir === 'left' ||
    sanitized.entryPipeDir === 'right'
      ? sanitized.entryPipeDir
      : 'up';

  const maxPixelX = EDITOR_MAX_LEVEL_WIDTH * 16;
  const marioStart = {
    x: clampNum(sanitized.marioStart?.x ?? 48, 0, maxPixelX, 48),
    y: clampNum(sanitized.marioStart?.y ?? 192, 0, 240, 192),
  };
  const flagX = clampNum(sanitized.flagX ?? 999999, 0, 999999, 999999);
  const castleX = clampNum(
    sanitized.castleX ?? Math.max(64, (width - 6) * 16),
    0,
    999999,
    999999
  );
  const dryFinishStartX =
    typeof sanitized.dryFinishStartX === 'number' && Number.isFinite(sanitized.dryFinishStartX)
      ? clampNum(sanitized.dryFinishStartX, -1, maxPixelX, -1)
      : -1;

  const payload = stripUndefinedDeep(levelDataToFirestorePayload(sanitized));
  return stripUndefinedDeep({
    mapKey,
    sourceFilename,
    title,
    theme,
    width,
    height: 15,
    bgColor,
    bgColorTop:
      typeof sanitized.bgColorTop === 'string' &&
      /^#[0-9a-fA-F]{3,8}$/.test(sanitized.bgColorTop.trim())
        ? sanitized.bgColorTop.trim()
        : undefined,
    musicTrack,
    timeLimit,
    enemySpeedMultiplier,
    useBonusBackdrop: Boolean(sanitized.useBonusBackdrop),
    lowGravity: Boolean(sanitized.lowGravity),
    lockLeftScroll: Boolean(sanitized.lockLeftScroll),
    autoScroll:
      sanitized.autoScroll === 'slow' ||
      sanitized.autoScroll === 'medium' ||
      sanitized.autoScroll === 'fast'
        ? sanitized.autoScroll
        : undefined,
    windMode:
      sanitized.windMode === 'left' || sanitized.windMode === 'right'
        ? sanitized.windMode
        : undefined,
    slipperyFloor: sanitized.slipperyFloor === true ? true : undefined,
    darknessMode: sanitized.darknessMode === true ? true : undefined,
    bgParallaxMode:
      sanitized.bgParallaxMode === 'fixed' || sanitized.bgParallaxMode === 'fast'
        ? sanitized.bgParallaxMode
        : undefined,
    isWaterLevel: sanitized.isWaterLevel === true ? true : undefined,
    noTimeLimit: sanitized.noTimeLimit === true ? true : undefined,
    hexId,
    entryType,
    entryPipeDir,
    entryFacing:
      sanitized.entryFacing === 'left' || sanitized.entryFacing === 'right'
        ? sanitized.entryFacing
        : undefined,
    marioStart,
    flagX,
    castleX,
    dryFinishStartX,
    smwNodeId: String(options.smwNodeId ?? sanitized.smwNodeId ?? '').slice(0, 64),
    smwWorldName: String(
      options.smwWorldName ?? sanitized.smwWorldName ?? SMW_WORLD_ISLAND_NAME
    ).slice(0, 64),
    bossName: String(options.bossName ?? sanitized.bossName ?? '').slice(0, 48),
    biomeLabel: typeof sanitized.biomeLabel === 'string' && sanitized.biomeLabel.trim()
      ? sanitized.biomeLabel.trim().slice(0, 48)
      : undefined,
    entryConditions: Array.isArray(sanitized.entryConditions) && sanitized.entryConditions.length > 0
      ? sanitized.entryConditions.slice(0, 16).map(rule => ({
          ...rule,
          id: String(rule.id || '').slice(0, 64),
          effects: Array.isArray(rule.effects) ? rule.effects.slice(0, 8) : [],
          ...(typeof rule.label === 'string' && rule.label.trim()
            ? { label: rule.label.trim().slice(0, 80) }
            : {}),
        }))
      : undefined,
    customMidiBgm: sanitizeCustomMidiBgm(sanitized.customMidiBgm),
    cloudMidiTrackId:
      typeof sanitized.cloudMidiTrackId === 'string' &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(sanitized.cloudMidiTrackId.trim())
        ? sanitized.cloudMidiTrackId.trim()
        : undefined,
    cloudMidiTrackName:
      typeof sanitized.cloudMidiTrackId === 'string' &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(sanitized.cloudMidiTrackId.trim()) &&
      typeof sanitized.cloudMidiTrackName === 'string' &&
      sanitized.cloudMidiTrackName.trim()
        ? sanitized.cloudMidiTrackName.trim().slice(0, 64)
        : undefined,
    isFinalCastle: Boolean(options.isFinalCastle ?? sanitized.isFinalCastle),
    uploadedByUid: options.uploadedByUid,
    levelPayload: payload,
    createdAt: options.createdAt,
    updatedAt: options.updatedAt,
  });
}

export async function uploadWorldOnlineStage(
  mapKeyRaw: string,
  levelInput: LevelData,
  options?: {
    sourceFilename?: string;
    smwNodeId?: string;
    smwWorldName?: string;
    bossName?: string;
    isFinalCastle?: boolean;
  }
): Promise<{ mapKey: string; title: string; sourceFilename: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Faça login com Google antes de enviar mapas para o World Online.');
  }
  const mapKey = normalizeWorldOnlineKey(mapKeyRaw);
  const path = `${WORLD_ONLINE_STAGES_COLLECTION}/${mapKey}`;

  const docRef = doc(db, WORLD_ONLINE_STAGES_COLLECTION, mapKey);
  let existingCreatedAt: unknown = serverTimestamp();
  try {
    const existingSnap = await getDocFromServer(docRef);
    const existingCreated = existingSnap.exists() ? existingSnap.data()?.createdAt : undefined;
    if (existingCreated instanceof Timestamp) {
      existingCreatedAt = existingCreated;
    }
  } catch {
    // ignore read failure; rules check will run on write
  }

  const docData = buildWorldOnlineStageDocData(mapKey, levelInput, {
    ...options,
    uploadedByUid: user.uid,
    createdAt: existingCreatedAt,
    updatedAt: serverTimestamp(),
  });

  const nestedArrayPath = findNestedArrayPath(docData);
  if (nestedArrayPath) {
    throw new Error(`Payload inválido para Firestore (array aninhado em ${nestedArrayPath}).`);
  }

  try {
    await setDoc(docRef, docData);
    return { mapKey, title: docData.title, sourceFilename: docData.sourceFilename };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function uploadWorldOnlineStageFromJsonText(
  mapKeyRaw: string,
  rawJson: string,
  sourceFilename?: string
): Promise<{ mapKey: string; title: string; sourceFilename: string; level: LevelData }> {
  const parsed = parseImportedLevelFile(rawJson);
  const res = await uploadWorldOnlineStage(mapKeyRaw, parsed, {
    sourceFilename: sourceFilename || `${normalizeWorldOnlineKey(mapKeyRaw)}.json`,
  });
  return { ...res, level: parsed };
}

function firestoreDocToWorldIsland(
  worldKey: string,
  raw: Record<string, unknown>
): SmwWorldIslandConfig {
  const rawIsland = {
    ...raw,
    id: String(raw.id || worldKey),
  };
  return parseSingleWorldJson(rawIsland);
}

export async function fetchWorldOnlineWorld(worldKeyRaw: string): Promise<WorldOnlineWorldFetchResult> {
  const worldKey = normalizeWorldOnlineKey(worldKeyRaw);
  const path = `${WORLD_ONLINE_WORLDS_COLLECTION}/${worldKey}`;
  try {
    const snap = await getDocFromServer(doc(db, WORLD_ONLINE_WORLDS_COLLECTION, worldKey));
    if (!snap.exists()) {
      return {
        exists: false,
        worldKey,
        suggestedFilename: getWorldSuggestedFilename(worldKey),
        canSeedFromRepo: Boolean(getLocalRepositoryWorldTemplate(worldKey)),
      };
    }
    const raw = snap.data() as Record<string, unknown>;
    return {
      exists: true,
      worldKey,
      sourceFilename: String(raw.sourceFilename || getWorldSuggestedFilename(worldKey)),
      updatedAtMs: timestampToMs(raw.updatedAt),
      uploadedByUid: String(raw.uploadedByUid || ''),
      island: firestoreDocToWorldIsland(worldKey, raw),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    throw err;
  }
}

export async function fetchWorldOnlineWorlds(): Promise<WorldOnlineWorldsPackResult> {
  const path = WORLD_ONLINE_WORLDS_COLLECTION;
  try {
    const snaps = await Promise.all(
      WORLD_JSON_FILES_REGISTRY.map(reg =>
        getDocFromServer(doc(db, WORLD_ONLINE_WORLDS_COLLECTION, reg.id))
      )
    );
    const uploadedById = new Map<string, SmwWorldIslandConfig>();

    for (let i = 0; i < WORLD_JSON_FILES_REGISTRY.length; i++) {
      const snap = snaps[i];
      const reg = WORLD_JSON_FILES_REGISTRY[i];
      if (!snap.exists()) continue;
      try {
        const raw = snap.data() as Record<string, unknown>;
        const island = firestoreDocToWorldIsland(reg.id, raw);
        uploadedById.set(island.id, island);
      } catch {
        // Ignore malformed world entry
      }
    }

    const uploadedWorlds: SmwWorldIslandConfig[] = [];
    const missingWorldKeys: { worldKey: string; suggestedFilename: string; label: string }[] = [];

    for (const reg of WORLD_JSON_FILES_REGISTRY) {
      const found = uploadedById.get(reg.id);
      if (found) {
        uploadedWorlds.push(found);
      } else {
        missingWorldKeys.push({
          worldKey: reg.id,
          suggestedFilename: reg.filename,
          label: `${reg.worldType === 'subworld' ? 'Submundo' : 'Mundo'} ${reg.number} (${reg.filename})`,
        });
      }
    }

    const defaultWorldExists = uploadedById.has('wikiworld');
    let worldPack: SmwWorldMapJson | null = null;
    if (uploadedWorlds.length > 0) {
      worldPack = {
        format: 'smb-world-map',
        version: 1,
        design: 'smb3',
        defaultIslandId: defaultWorldExists ? 'wikiworld' : uploadedWorlds[0].id,
        islands: uploadedWorlds,
      };
    }

    return {
      worldPack,
      uploadedWorlds,
      missingWorldKeys,
      defaultWorldExists,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    throw err;
  }
}

export async function uploadWorldOnlineWorld(
  worldKeyRaw: string,
  islandInput: SmwWorldIslandConfig,
  sourceFilename?: string
): Promise<{ worldKey: string; name: string; sourceFilename: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Faça login com Google antes de enviar mapas de mundo para o World Online.');
  }
  const worldKey = normalizeWorldOnlineKey(worldKeyRaw || islandInput.id);
  const path = `${WORLD_ONLINE_WORLDS_COLLECTION}/${worldKey}`;

  const docRef = doc(db, WORLD_ONLINE_WORLDS_COLLECTION, worldKey);
  let existingId = worldKey;
  let existingCreatedAt: unknown = serverTimestamp();
  try {
    const existingSnap = await getDocFromServer(docRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (
        typeof existingData?.id === 'string' &&
        /^[a-zA-Z0-9_-]{1,128}$/.test(existingData.id.trim())
      ) {
        existingId = existingData.id.trim();
      }
      if (existingData?.createdAt instanceof Timestamp) {
        existingCreatedAt = existingData.createdAt;
      }
    }
  } catch {
    // ignore read failure
  }

  const docData = buildWorldOnlineWorldDocData(worldKey, islandInput, {
    id: existingId,
    sourceFilename,
    uploadedByUid: user.uid,
    createdAt: existingCreatedAt,
    updatedAt: serverTimestamp(),
  });

  const nestedArrayPath = findNestedArrayPath(docData);
  if (nestedArrayPath) {
    throw new Error(`Payload inválido para Firestore (array aninhado em ${nestedArrayPath}).`);
  }

  try {
    await setDoc(docRef, docData);
    return {
      worldKey,
      name: docData.name,
      sourceFilename: docData.sourceFilename,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function uploadWorldOnlineWorldFromJsonText(
  worldKeyRaw: string,
  rawJson: string,
  sourceFilename?: string
): Promise<{ worldKey: string; name: string; sourceFilename: string; island: SmwWorldIslandConfig }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Arquivo JSON de mundo inválido.');
  }
  let targetIsland: SmwWorldIslandConfig;
  if (parsed && typeof parsed === 'object' && 'islands' in parsed && Array.isArray((parsed as { islands: unknown[] }).islands)) {
    const pack = parsed as { islands: unknown[] };
    const matched = pack.islands.find(
      item => item && typeof item === 'object' && (item as { id?: string }).id === worldKeyRaw
    );
    targetIsland = parseSingleWorldJson(matched ?? pack.islands[0]);
  } else {
    targetIsland = parseSingleWorldJson(parsed);
  }
  const res = await uploadWorldOnlineWorld(
    worldKeyRaw || targetIsland.id,
    targetIsland,
    sourceFilename
  );
  return {
    ...res,
    island: { ...targetIsland, id: res.worldKey },
  };
}

export function mergeUploadedWorldIntoPack(
  currentPack: SmwWorldMapJson | null,
  island: SmwWorldIslandConfig
): SmwWorldMapJson {
  const base =
    currentPack ||
    ({
      format: 'smb-world-map',
      version: 1,
      design: 'smb3',
      defaultIslandId: island.id,
      islands: [],
    } satisfies SmwWorldMapJson);
  return mergeSingleWorldIntoPack(base, island);
}
