/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  deleteUserProfileDoc,
  fetchUserProfileDoc,
  handleFirestoreError,
  OperationType,
  signOutGoogle,
} from '../firebase.ts';
import {
  ContentReportReason,
  ContentReportTargetType,
  getLegalPrivacyPreferences,
  getSafePublicDisplayName,
  getSafePublicPhotoUrl,
  sanitizePublicTextForLgpdAndMarcoCivil,
} from './legalCompliance.ts';
import {
  cloneLevelData,
  hasValidStageGoal,
  normalizeSecondaryEntrances,
  parseImportedLevelFile,
  sanitizeCustomLevelEntities,
  sanitizeMessageBlockText,
} from './levels.ts';
import {
  AutoScrollMode,
  BgParallaxMode,
  BlockTile,
  CarryableKind,
  EDITOR_MAX_LEVEL_WIDTH,
  EnemyType,
  FloatingPlatformSpec,
  ItemContent,
  LevelData,
  SecondaryEntrance,
  StageEntryConditionRule,
  TileType,
  WindMode,
} from './types.ts';
import { CustomMidiBgm, sanitizeCustomMidiBgm } from './midiBgm.ts';

export const COMMUNITY_LEVELS_COLLECTION = 'community_levels';
export const COMMUNITY_TITLE_MAX_LEN = 32;
export const COMMUNITY_DESC_MAX_LEN = 160;
export const COMMUNITY_AUTHOR_MAX_LEN = 50;
export const COMMUNITY_PHOTO_MAX_LEN = 300;
export const COMMUNITY_MAX_BLOCKS = 6400;
export const COMMUNITY_MAX_ENEMIES = 200;
export const COMMUNITY_MAX_COINS = 300;
export const COMMUNITY_MAX_WCOINS = 8;
export const COMMUNITY_MAX_PLATFORMS = 40;
export const COMMUNITY_MAX_CHECKPOINTS = 10;
export const COMMUNITY_MAX_WARPS = 24;
export const COMMUNITY_MAX_KEYHOLES = 12;
export const COMMUNITY_MAX_CARRYABLES = 20;
export const COMMUNITY_MAX_YOSHIS = 12;
export const FIRESTORE_SAFE_DOC_BYTES = 950_000;

const THEME_DEFAULT_BG: Record<LevelData['theme'], string> = {
  overworld: '#5c94fc',
  underground: '#000000',
  underwater: '#1044b0',
  castle: '#120808',
  ghost_house: '#140c24',
  desert: '#f5b864',
  snow: '#b8e0ff',
  sky: '#4ca6ff',
  forest: '#1b3b24',
  volcano: '#2a0b08',
  night: '#0c1438',
  sunset: '#c85840',
  star_world: '#141044',
};

export interface CommunityLevelBlock {
  x: number;
  y: number;
  type: TileType;
  content?: ItemContent;
  coinsLeft?: number;
  invisible?: boolean;
  message?: string;
}

export interface CommunityLevelPayload {
  blocks: CommunityLevelBlock[];
  enemies: { type: EnemyType; x: number; y: number }[];
  coins: { x: number; y: number }[];
  wCoins: { x: number; y: number }[];
  floatingPlatforms: FloatingPlatformSpec[];
  checkpoints: { x: number; respawnPos: { x: number; y: number }; visible?: boolean }[];
  pipeWarps: {
    from: { x: number; y: number; width: number; height: number };
    toLevel: string;
    toPos: { x: number; y: number };
    type: 'down' | 'right' | 'left' | 'door';
    targetHex?: string;
    entryMode?: 'normal' | 'pipe';
    destPipeDir?: 'up' | 'down' | 'left' | 'right';
    toEntranceId?: number;
  }[];
  keyholes: { x: number; y: number }[];
  carryables: { kind: CarryableKind; x: number; y: number }[];
  yoshis: { x: number; y: number }[];
  secondaryEntrances?: SecondaryEntrance[];
}

export interface CommunityLevelDocument {
  levelId: string;
  authorUid: string;
  authorName: string;
  authorPhotoUrl: string;
  title: string;
  description: string;
  theme: LevelData['theme'];
  width: number;
  height: number;
  bgColor: string;
  bgColorTop?: string;
  musicTrack: string;
  timeLimit: number;
  enemySpeedMultiplier: number;
  useBonusBackdrop: boolean;
  autoScroll?: AutoScrollMode;
  windMode?: WindMode;
  slipperyFloor?: boolean;
  darknessMode?: boolean;
  bgParallaxMode?: BgParallaxMode;
  isWaterLevel?: boolean;
  noTimeLimit?: boolean;
  hexId: string;
  entryType: 'normal' | 'pipe';
  entryPipeDir: 'up' | 'down' | 'left' | 'right';
  entryFacing?: 'left' | 'right';
  marioStart: { x: number; y: number };
  flagX: number;
  castleX: number;
  dryFinishStartX: number;
  playsCount: number;
  clearsCount: number;
  published: boolean;
  biomeLabel?: string;
  entryConditions?: StageEntryConditionRule[];
  customMidiBgm?: CustomMidiBgm;
  cloudMidiTrackId?: string;
  cloudMidiTrackName?: string;
  levelPayload: CommunityLevelPayload;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommunityLevelRecord {
  docId: string;
  authorUid: string;
  authorName: string;
  authorPhotoUrl: string;
  title: string;
  description: string;
  theme: LevelData['theme'];
  width: number;
  playsCount: number;
  clearsCount: number;
  createdAtMs: number;
  updatedAtMs: number;
  level: LevelData;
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

export function isPlainObject(value: unknown): value is Record<string, unknown> {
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

export function estimateFirestoreDocumentBytes(value: unknown): number {
  try {
    const json = JSON.stringify(value);
    if (!json) return 0;
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(json).byteLength;
    }
    return json.length * 2;
  } catch {
    return 0;
  }
}

export function generateCommunityLevelDocId(seedPrefix: string = 'lvl'): string {
  const cleanPrefix = seedPrefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) || 'lvl';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${cleanPrefix}_${Date.now()}_${rand}`;
}

function round2(value: unknown, fallback: number = 0): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Number(num.toFixed(2));
}

export function levelDataToFirestorePayload(level: LevelData): CommunityLevelPayload {
  const sanitized = sanitizeCustomLevelEntities(cloneLevelData(level)).level;
  const blocks: CommunityLevelBlock[] = [];

  for (let y = 0; y < sanitized.height && y < 15; y++) {
    const row = sanitized.tiles[y];
    if (!row) continue;
    for (let x = 0; x < sanitized.width && x < EDITOR_MAX_LEVEL_WIDTH; x++) {
      const tile = row[x];
      if (!tile || tile.type === 'empty') continue;
      if (blocks.length >= COMMUNITY_MAX_BLOCKS) break;
      const block: CommunityLevelBlock = {
        x,
        y,
        type: tile.type,
      };
      if (tile.content && tile.content !== 'none') {
        block.content = tile.content;
      }
      if (typeof tile.coinsLeft === 'number' && Number.isFinite(tile.coinsLeft) && tile.coinsLeft > 0) {
        block.coinsLeft = Math.floor(tile.coinsLeft);
      }
      if (tile.invisible === true) {
        block.invisible = true;
      }
      if (tile.type === 'message_block' && typeof tile.message === 'string') {
        const cleanMsg = sanitizeMessageBlockText(tile.message);
        if (cleanMsg) {
          block.message = cleanMsg;
        }
      }
      blocks.push(block);
    }
  }

  const enemies = (sanitized.enemies ?? []).slice(0, COMMUNITY_MAX_ENEMIES).map(e => ({
    type: e.type,
    x: round2(e.x, 0),
    y: round2(e.y, 0),
  }));

  const coins = (sanitized.coins ?? []).slice(0, COMMUNITY_MAX_COINS).map(c => ({
    x: round2(c.x, 0),
    y: round2(c.y, 0),
  }));

  const wCoins = (sanitized.wCoins ?? []).slice(0, COMMUNITY_MAX_WCOINS).map(w => ({
    x: round2(w.x, 0),
    y: round2(w.y, 0),
  }));

  const floatingPlatforms: FloatingPlatformSpec[] = (sanitized.floatingPlatforms ?? [])
    .slice(0, COMMUNITY_MAX_PLATFORMS)
    .map(fp => ({
      x: round2(fp.x, 0),
      y: round2(fp.y, 120),
      width: Math.max(16, Math.round(clampNum(Number(fp.width ?? 48), 16, 256, 48))),
      height: Math.max(6, Math.round(clampNum(Number(fp.height ?? 10), 6, 48, 10))),
      axis: fp.axis === 'horizontal' ? 'horizontal' : 'vertical',
      range: clampNum(Number(fp.range ?? 32), 0, 512, 32),
      speed: clampNum(Number(fp.speed ?? 1), 0, 10, 1),
      phase: clampNum(Number(fp.phase ?? 0), 0, Math.PI * 4, 0),
    }));

  const checkpoints = (sanitized.checkpoints ?? []).slice(0, COMMUNITY_MAX_CHECKPOINTS).map(cp => ({
    x: round2(cp.x, 0),
    respawnPos: {
      x: round2(cp.respawnPos?.x, round2(cp.x, 0)),
      y: round2(cp.respawnPos?.y, 192),
    },
    visible: cp.visible !== false,
  }));

  const pipeWarps = (sanitized.pipeWarps ?? []).slice(0, COMMUNITY_MAX_WARPS).map(pw => {
    const warpType: 'down' | 'right' | 'left' | 'door' =
      pw.type === 'right' || pw.type === 'left' || pw.type === 'door' ? pw.type : 'down';
    const mapped: CommunityLevelPayload['pipeWarps'][number] = {
      from: {
        x: clampNum(Number(pw.from?.x ?? 0), 0, EDITOR_MAX_LEVEL_WIDTH * 16, 0),
        y: clampNum(Number(pw.from?.y ?? 0), 0, 240, 0),
        width: clampNum(Number(pw.from?.width ?? 16), 8, 64, 16),
        height: clampNum(Number(pw.from?.height ?? 16), 8, 64, 16),
      },
      toLevel: String(pw.toLevel || '').slice(0, 64),
      toPos: {
        x: clampNum(Number(pw.toPos?.x ?? 0), 0, EDITOR_MAX_LEVEL_WIDTH * 16, 0),
        y: clampNum(Number(pw.toPos?.y ?? 0), 0, 240, 0),
      },
      type: warpType,
    };
    if (typeof pw.targetHex === 'string' && pw.targetHex.trim()) {
      mapped.targetHex = pw.targetHex.trim().slice(0, 8);
    }
    if (pw.entryMode === 'normal' || pw.entryMode === 'pipe') {
      mapped.entryMode = pw.entryMode;
    }
    if (
      pw.destPipeDir === 'up' ||
      pw.destPipeDir === 'down' ||
      pw.destPipeDir === 'left' ||
      pw.destPipeDir === 'right'
    ) {
      mapped.destPipeDir = pw.destPipeDir;
    }
    if (typeof pw.toEntranceId === 'number' && Number.isFinite(pw.toEntranceId) && pw.toEntranceId >= 1) {
      mapped.toEntranceId = Math.floor(pw.toEntranceId);
    }
    return mapped;
  });

  const keyholes = (sanitized.keyholes ?? []).slice(0, COMMUNITY_MAX_KEYHOLES).map(k => ({
    x: round2(k.x, 0),
    y: round2(k.y, 0),
  }));

  const carryables = (sanitized.carryables ?? []).slice(0, COMMUNITY_MAX_CARRYABLES).map(c => ({
    kind: c.kind,
    x: round2(c.x, 0),
    y: round2(c.y, 0),
  }));

  const yoshis = (sanitized.yoshis ?? []).slice(0, COMMUNITY_MAX_YOSHIS).map(y => ({
    x: round2(y.x, 0),
    y: round2(y.y, 0),
  }));

  const secondaryEntrances = normalizeSecondaryEntrances(
    sanitized.secondaryEntrances,
    sanitized.width,
    sanitized.height
  );

  return stripUndefinedDeep({
    blocks,
    enemies,
    coins,
    wCoins,
    floatingPlatforms,
    checkpoints,
    pipeWarps,
    keyholes,
    carryables,
    yoshis,
    ...(secondaryEntrances && secondaryEntrances.length > 0 ? { secondaryEntrances } : {}),
  });
}

export function buildCommunityLevelDocument(
  level: LevelData,
  author: { uid: string; displayName: string; photoUrl?: string },
  options: {
    levelId: string;
    description?: string;
    playsCount?: number;
    clearsCount?: number;
  }
): CommunityLevelDocument {
  const sanitized = sanitizeCustomLevelEntities(cloneLevelData(level)).level;
  const theme: LevelData['theme'] =
    sanitized.theme === 'underground' ||
    sanitized.theme === 'underwater' ||
    sanitized.theme === 'castle' ||
    sanitized.theme === 'ghost_house' ||
    sanitized.theme === 'desert' ||
    sanitized.theme === 'snow' ||
    sanitized.theme === 'sky' ||
    sanitized.theme === 'forest' ||
    sanitized.theme === 'volcano' ||
    sanitized.theme === 'night' ||
    sanitized.theme === 'sunset' ||
    sanitized.theme === 'star_world'
      ? sanitized.theme
      : 'overworld';

  const width = Math.floor(clampNum(sanitized.width, 20, EDITOR_MAX_LEVEL_WIDTH, 100));
  const title =
    sanitizePublicTextForLgpdAndMarcoCivil(
      sanitized.name || 'FASE DA COMUNIDADE',
      COMMUNITY_TITLE_MAX_LEN
    ) || 'FASE DA COMUNIDADE';
  const description = sanitizePublicTextForLgpdAndMarcoCivil(
    options.description || '',
    COMMUNITY_DESC_MAX_LEN
  );
  const prefs = getLegalPrivacyPreferences();
  const authorName = getSafePublicDisplayName({
    displayName: author.displayName,
    fallback: 'Jogador',
    anonymize: prefs.anonymizePublicName,
    maxLength: COMMUNITY_AUTHOR_MAX_LEN,
  });
  const rawAuthorPhoto = (author.photoUrl || '').trim().slice(0, COMMUNITY_PHOTO_MAX_LEN);
  const photoAllowedByPrefs = prefs.consentStatus === 'pending' || prefs.allowPublicProfilePhoto;
  const authorPhotoUrl =
    photoAllowedByPrefs && /^https:\/\/.+/i.test(rawAuthorPhoto)
      ? `https://${rawAuthorPhoto.slice(8)}`
      : '';
  const rawBg = (sanitized.bgColor || THEME_DEFAULT_BG[theme]).trim().slice(0, 24);
  const bgColor = /^#[0-9a-fA-F]{3,8}$/.test(rawBg) ? rawBg : THEME_DEFAULT_BG[theme];
  const musicTrack = (sanitized.musicTrack || 'auto').trim().slice(0, 24) || 'auto';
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
  const castleX = clampNum(sanitized.castleX ?? Math.max(64, (width - 6) * 16), 0, 999999, 999999);
  const dryFinishStartX =
    typeof sanitized.dryFinishStartX === 'number' &&
    Number.isFinite(sanitized.dryFinishStartX) &&
    sanitized.dryFinishStartX >= 0
      ? clampNum(sanitized.dryFinishStartX, 0, maxPixelX, -1)
      : -1;

  const docObj: CommunityLevelDocument = {
    levelId: options.levelId,
    authorUid: author.uid,
    authorName,
    authorPhotoUrl,
    title,
    description,
    theme,
    width,
    height: 15,
    bgColor,
    musicTrack,
    timeLimit,
    enemySpeedMultiplier,
    useBonusBackdrop: Boolean(sanitized.useBonusBackdrop),
    hexId,
    entryType,
    entryPipeDir,
    marioStart,
    flagX,
    castleX,
    dryFinishStartX,
    playsCount: Math.max(0, Math.floor(options.playsCount ?? 0)),
    clearsCount: Math.max(0, Math.floor(options.clearsCount ?? 0)),
    published: true,
    levelPayload: levelDataToFirestorePayload(sanitized),
  };
  if (typeof sanitized.biomeLabel === 'string' && sanitized.biomeLabel.trim()) {
    docObj.biomeLabel = sanitized.biomeLabel.trim().slice(0, 48);
  }
  if (typeof sanitized.bgColorTop === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(sanitized.bgColorTop.trim())) {
    docObj.bgColorTop = sanitized.bgColorTop.trim();
  }
  if (
    sanitized.autoScroll === 'slow' ||
    sanitized.autoScroll === 'medium' ||
    sanitized.autoScroll === 'fast'
  ) {
    docObj.autoScroll = sanitized.autoScroll;
  }
  if (sanitized.windMode === 'left' || sanitized.windMode === 'right') {
    docObj.windMode = sanitized.windMode;
  }
  if (sanitized.slipperyFloor === true) {
    docObj.slipperyFloor = true;
  }
  if (sanitized.darknessMode === true) {
    docObj.darknessMode = true;
  }
  if (sanitized.bgParallaxMode === 'fixed' || sanitized.bgParallaxMode === 'fast') {
    docObj.bgParallaxMode = sanitized.bgParallaxMode;
  }
  if (sanitized.isWaterLevel === true) {
    docObj.isWaterLevel = true;
  }
  if (sanitized.noTimeLimit === true) {
    docObj.noTimeLimit = true;
  }
  if (sanitized.entryFacing === 'left' || sanitized.entryFacing === 'right') {
    docObj.entryFacing = sanitized.entryFacing;
  }
  if (Array.isArray(sanitized.entryConditions) && sanitized.entryConditions.length > 0) {
    docObj.entryConditions = sanitized.entryConditions.slice(0, 16).map(rule => {
      const cleanRule: StageEntryConditionRule = {
        id: String(rule.id || '').slice(0, 64),
        condition: rule.condition,
        effects: Array.isArray(rule.effects) ? rule.effects.slice(0, 8) : [],
      };
      if (rule.power !== undefined) cleanRule.power = rule.power;
      if (rule.switchColor !== undefined) cleanRule.switchColor = rule.switchColor;
      if (typeof rule.coinThreshold === 'number' && Number.isFinite(rule.coinThreshold)) {
        cleanRule.coinThreshold = rule.coinThreshold;
      }
      if (rule.blockTypeForCoins !== undefined) {
        cleanRule.blockTypeForCoins = rule.blockTypeForCoins;
      }
      if (typeof rule.label === 'string' && rule.label.trim()) {
        cleanRule.label = rule.label.trim().slice(0, 80);
      }
      return cleanRule;
    });
  }
  const cleanMidi = sanitizeCustomMidiBgm(sanitized.customMidiBgm);
  if (cleanMidi) {
    docObj.customMidiBgm = cleanMidi;
  }
  const cleanCloudMidiId =
    typeof sanitized.cloudMidiTrackId === 'string' &&
    /^[a-zA-Z0-9_-]{1,128}$/.test(sanitized.cloudMidiTrackId.trim())
      ? sanitized.cloudMidiTrackId.trim()
      : '';
  if (cleanCloudMidiId) {
    docObj.cloudMidiTrackId = cleanCloudMidiId;
    if (typeof sanitized.cloudMidiTrackName === 'string' && sanitized.cloudMidiTrackName.trim()) {
      docObj.cloudMidiTrackName = sanitized.cloudMidiTrackName.trim().slice(0, 64);
    }
  }
  return docObj;
}

export function firestoreDocToCommunityLevel(
  docId: string,
  raw: Record<string, unknown>
): CommunityLevelRecord {
  const rawTheme = String(raw.theme || 'overworld') as LevelData['theme'];
  const theme: LevelData['theme'] =
    rawTheme === 'underground' ||
    rawTheme === 'underwater' ||
    rawTheme === 'castle' ||
    rawTheme === 'ghost_house' ||
    rawTheme === 'desert' ||
    rawTheme === 'snow' ||
    rawTheme === 'sky' ||
    rawTheme === 'forest' ||
    rawTheme === 'volcano' ||
    rawTheme === 'night' ||
    rawTheme === 'sunset' ||
    rawTheme === 'star_world'
      ? rawTheme
      : 'overworld';
  const width = Math.floor(clampNum(Number(raw.width || 100), 20, EDITOR_MAX_LEVEL_WIDTH, 100));
  const height = 15;
  const tiles: (BlockTile | null)[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => null)
  );

  const payload = (raw.levelPayload && typeof raw.levelPayload === 'object'
    ? raw.levelPayload
    : {}) as Record<string, unknown>;

  if (Array.isArray(payload.blocks)) {
    for (const item of payload.blocks) {
      if (!item || typeof item !== 'object') continue;
      const b = item as Record<string, unknown>;
      const bx = Math.floor(Number(b.x));
      const by = Math.floor(Number(b.y));
      if (!Number.isFinite(bx) || !Number.isFinite(by)) continue;
      if (bx < 0 || bx >= width || by < 0 || by >= height) continue;
      const type = String(b.type || '') as TileType;
      if (!type || type === 'empty') continue;
      const tile: BlockTile = {
        type,
        content: (String(b.content || 'none') as ItemContent) || 'none',
        bumpOffset: 0,
        bumpVel: 0,
      };
      if (typeof b.coinsLeft === 'number' && Number.isFinite(b.coinsLeft) && b.coinsLeft > 0) {
        tile.coinsLeft = Math.floor(b.coinsLeft);
      }
      if (b.invisible === true) {
        tile.invisible = true;
      }
      if (type === 'message_block' && typeof b.message === 'string') {
        const cleanMsg = sanitizeMessageBlockText(b.message);
        if (cleanMsg) {
          tile.message = cleanMsg;
        }
      }
      tiles[by][bx] = tile;
    }
  }

  const rawStart =
    raw.marioStart && typeof raw.marioStart === 'object'
      ? (raw.marioStart as Record<string, unknown>)
      : {};
  const title = String(raw.title || 'FASE COMUNIDADE').slice(0, COMMUNITY_TITLE_MAX_LEN);
  const authorName = String(raw.authorName || 'Jogador').slice(0, COMMUNITY_AUTHOR_MAX_LEN);
  const musicTrackRaw = String(raw.musicTrack || 'auto');
  const dryFinishStartX =
    typeof raw.dryFinishStartX === 'number' && raw.dryFinishStartX >= 0
      ? raw.dryFinishStartX
      : undefined;

  const baseLevel: LevelData = {
    id: `cloud-${docId}`,
    name: title,
    theme,
    width,
    height,
    tiles,
    enemies: Array.isArray(payload.enemies)
      ? (payload.enemies as LevelData['enemies']).map(e => ({
          type: e.type,
          x: Number(e.x),
          y: Number(e.y),
        }))
      : [],
    coins: Array.isArray(payload.coins)
      ? (payload.coins as LevelData['coins']).map(c => ({
          x: Number(c.x),
          y: Number(c.y),
        }))
      : [],
    wCoins: Array.isArray(payload.wCoins)
      ? (payload.wCoins as { x: number; y: number }[]).map(w => ({
          x: Number(w.x),
          y: Number(w.y),
        }))
      : undefined,
    floatingPlatforms: Array.isArray(payload.floatingPlatforms)
      ? (payload.floatingPlatforms as FloatingPlatformSpec[]).map(fp => ({ ...fp }))
      : undefined,
    checkpoints: Array.isArray(payload.checkpoints)
      ? (payload.checkpoints as NonNullable<LevelData['checkpoints']>).map(cp => ({
          x: Number(cp.x),
          respawnPos: { x: Number(cp.respawnPos.x), y: Number(cp.respawnPos.y) },
          visible: cp.visible !== false,
        }))
      : undefined,
    pipeWarps: Array.isArray(payload.pipeWarps)
      ? (payload.pipeWarps as Record<string, unknown>[]).map(rawPw => {
          const fromObj = (rawPw.from && typeof rawPw.from === 'object' ? rawPw.from : {}) as Record<string, unknown>;
          const toPosObj = (rawPw.toPos && typeof rawPw.toPos === 'object' ? rawPw.toPos : {}) as Record<string, unknown>;
          const rawType = rawPw.type;
          const warpType: 'down' | 'right' | 'left' | 'door' =
            rawType === 'right' || rawType === 'left' || rawType === 'door' ? rawType : 'down';
          const rawToLevel = String(rawPw.toLevel || '');
          const entry: NonNullable<LevelData['pipeWarps']>[number] = {
            from: {
              x: Number(fromObj.x ?? 0),
              y: Number(fromObj.y ?? 0),
              width: Number(fromObj.width ?? 16),
              height: Number(fromObj.height ?? 16),
            },
            toLevel: rawToLevel === String(raw.levelId) ? `cloud-${docId}` : rawToLevel,
            toPos: {
              x: Number(toPosObj.x ?? 0),
              y: Number(toPosObj.y ?? 0),
            },
            type: warpType,
          };
          if (typeof rawPw.targetHex === 'string' && rawPw.targetHex.trim()) {
            entry.targetHex = rawPw.targetHex.trim();
          }
          if (rawPw.entryMode === 'normal' || rawPw.entryMode === 'pipe') {
            entry.entryMode = rawPw.entryMode;
          }
          if (
            rawPw.destPipeDir === 'up' ||
            rawPw.destPipeDir === 'down' ||
            rawPw.destPipeDir === 'left' ||
            rawPw.destPipeDir === 'right'
          ) {
            entry.destPipeDir = rawPw.destPipeDir;
          }
          if (
            typeof rawPw.toEntranceId === 'number' &&
            Number.isFinite(rawPw.toEntranceId) &&
            rawPw.toEntranceId >= 1
          ) {
            entry.toEntranceId = Math.floor(rawPw.toEntranceId);
          }
          return entry;
        })
      : undefined,
    keyholes: Array.isArray(payload.keyholes)
      ? (payload.keyholes as { x: number; y: number }[]).map(k => ({
          x: Number(k.x),
          y: Number(k.y),
        }))
      : undefined,
    carryables: Array.isArray(payload.carryables)
      ? (payload.carryables as NonNullable<LevelData['carryables']>).map(c => ({
          kind: c.kind,
          x: Number(c.x),
          y: Number(c.y),
        }))
      : undefined,
    yoshis: Array.isArray(payload.yoshis)
      ? (payload.yoshis as { x: number; y: number }[]).map(y => ({
          x: Number(y.x),
          y: Number(y.y),
        }))
      : undefined,
    secondaryEntrances: normalizeSecondaryEntrances(payload.secondaryEntrances, width, height),
    marioStart: {
      x: clampNum(Number(rawStart.x ?? 48), 0, (width - 2) * 16, 48),
      y: clampNum(Number(rawStart.y ?? 192), 0, (height - 2) * 16, 192),
    },
    flagX: clampNum(Number(raw.flagX ?? 999999), 0, 999999, 999999),
    castleX: clampNum(Number(raw.castleX ?? Math.max(64, (width - 6) * 16)), 0, 999999, Math.max(64, (width - 6) * 16)),
    dryFinishStartX,
    bgColor: String(raw.bgColor || THEME_DEFAULT_BG[theme]),
    bgColorTop:
      typeof raw.bgColorTop === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(raw.bgColorTop.trim())
        ? raw.bgColorTop.trim()
        : undefined,
    musicTrack:
      musicTrackRaw !== 'auto'
        ? (musicTrackRaw as LevelData['musicTrack'])
        : undefined,
    timeLimit: Math.floor(clampNum(Number(raw.timeLimit ?? 400), 60, 999, 400)),
    enemySpeedMultiplier: clampNum(Number(raw.enemySpeedMultiplier ?? 1), 0.5, 3, 1),
    useBonusBackdrop: Boolean(raw.useBonusBackdrop),
    autoScroll:
      raw.autoScroll === 'slow' || raw.autoScroll === 'medium' || raw.autoScroll === 'fast'
        ? raw.autoScroll
        : undefined,
    windMode: raw.windMode === 'left' || raw.windMode === 'right' ? raw.windMode : undefined,
    slipperyFloor: raw.slipperyFloor === true ? true : undefined,
    darknessMode: raw.darknessMode === true ? true : undefined,
    bgParallaxMode:
      raw.bgParallaxMode === 'fixed' || raw.bgParallaxMode === 'fast' || raw.bgParallaxMode === 'normal'
        ? raw.bgParallaxMode
        : undefined,
    isWaterLevel: raw.isWaterLevel === true ? true : undefined,
    noTimeLimit: raw.noTimeLimit === true ? true : undefined,
    hexId: typeof raw.hexId === 'string' && raw.hexId.trim() ? raw.hexId.trim() : undefined,
    entryType: raw.entryType === 'pipe' ? 'pipe' : 'normal',
    entryPipeDir:
      raw.entryPipeDir === 'down' || raw.entryPipeDir === 'left' || raw.entryPipeDir === 'right'
        ? raw.entryPipeDir
        : 'up',
    entryFacing: raw.entryFacing === 'left' || raw.entryFacing === 'right' ? raw.entryFacing : undefined,
    biomeLabel:
      typeof raw.biomeLabel === 'string' && raw.biomeLabel.trim()
        ? raw.biomeLabel.trim().slice(0, 48)
        : `COMUNIDADE · ${authorName.toUpperCase().slice(0, 14)}`,
    entryConditions: Array.isArray(raw.entryConditions)
      ? (raw.entryConditions as StageEntryConditionRule[]).map(rule => ({
          ...rule,
          effects: Array.isArray(rule.effects) ? [...rule.effects] : [],
        }))
      : undefined,
    customMidiBgm: sanitizeCustomMidiBgm(raw.customMidiBgm),
    cloudMidiTrackId:
      typeof raw.cloudMidiTrackId === 'string' &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(raw.cloudMidiTrackId.trim())
        ? raw.cloudMidiTrackId.trim()
        : undefined,
    cloudMidiTrackName:
      typeof raw.cloudMidiTrackId === 'string' &&
      raw.cloudMidiTrackId.trim() &&
      typeof raw.cloudMidiTrackName === 'string' &&
      raw.cloudMidiTrackName.trim()
        ? raw.cloudMidiTrackName.trim().slice(0, 64)
        : undefined,
    isCustom: true,
  };

  const sanitized = sanitizeCustomLevelEntities(baseLevel).level;
  return {
    docId,
    authorUid: String(raw.authorUid || ''),
    authorName,
    authorPhotoUrl: String(raw.authorPhotoUrl || ''),
    title,
    description: String(raw.description || '').slice(0, COMMUNITY_DESC_MAX_LEN),
    theme,
    width,
    playsCount: Math.max(0, Math.floor(Number(raw.playsCount ?? 0))),
    clearsCount: Math.max(0, Math.floor(Number(raw.clearsCount ?? 0))),
    createdAtMs: timestampToMs(raw.createdAt),
    updatedAtMs: timestampToMs(raw.updatedAt),
    level: sanitized,
  };
}

export async function uploadLevelToFirebase(
  level: LevelData,
  options?: { description?: string; titleOverride?: string }
): Promise<CommunityLevelRecord> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Faça login com sua conta Google antes de enviar fases para a nuvem.');
  }
  if (user.emailVerified === false) {
    throw new Error('Sua conta Google precisa estar com e-mail verificado para publicar fases na nuvem.');
  }

  const preparedInput = cloneLevelData(level);
  if (options?.titleOverride && options.titleOverride.trim()) {
    preparedInput.name = options.titleOverride.trim().toUpperCase().slice(0, COMMUNITY_TITLE_MAX_LEN);
  }
  const sanitized = sanitizeCustomLevelEntities(preparedInput).level;
  const hasWarpExit = (sanitized.pipeWarps ?? []).some(
    pw => Boolean(pw.toLevel?.trim() || pw.targetHex?.trim())
  );
  if (!hasValidStageGoal(sanitized) && !hasWarpExit) {
    throw new Error(
      'A fase precisa de um objetivo de fim (Bandeira, Castelo/Machado, Fechadura, Saída ou Cano/Porta de saída) antes de ser publicada na nuvem.'
    );
  }

  const levelId = generateCommunityLevelDocId('lvl');
  const docPath = `${COMMUNITY_LEVELS_COLLECTION}/${levelId}`;
  const payload = stripUndefinedDeep(
    buildCommunityLevelDocument(
      sanitized,
      {
        uid: user.uid,
        displayName: getSafePublicDisplayName({
          displayName: user.displayName,
          fallback: 'Jogador',
          maxLength: COMMUNITY_AUTHOR_MAX_LEN,
        }),
        photoUrl: getSafePublicPhotoUrl(user.photoURL),
      },
      {
        levelId,
        description: options?.description || '',
        playsCount: 0,
        clearsCount: 0,
      }
    )
  );

  const nestedArrayPath = findNestedArrayPath(payload);
  if (nestedArrayPath) {
    throw new Error(`Payload inválido para Firestore (array aninhado em ${nestedArrayPath}).`);
  }
  const docBytes = estimateFirestoreDocumentBytes(payload);
  if (docBytes > FIRESTORE_SAFE_DOC_BYTES) {
    throw new Error(
      `A fase gerou ${Math.round(docBytes / 1024)} KB e excedeu o limite seguro do Firestore (~950 KB). Reduza blocos ou notas MIDI.`
    );
  }

  try {
    await setDoc(doc(db, COMMUNITY_LEVELS_COLLECTION, levelId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return firestoreDocToCommunityLevel(levelId, {
      ...payload,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function uploadJsonLevelToFirebase(
  rawJson: string,
  options?: { description?: string; titleOverride?: string }
): Promise<{ record: CommunityLevelRecord; parsedLevel: LevelData }> {
  const parsedLevel = parseImportedLevelFile(rawJson);
  const record = await uploadLevelToFirebase(parsedLevel, options);
  return { record, parsedLevel };
}

export async function fetchPublishedCommunityLevels(maxResults: number = 40): Promise<CommunityLevelRecord[]> {
  try {
    const q = query(
      collection(db, COMMUNITY_LEVELS_COLLECTION),
      where('published', '==', true),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    const records = snap.docs.map(d =>
      firestoreDocToCommunityLevel(d.id, d.data() as Record<string, unknown>)
    );
    records.sort((a, b) => b.createdAtMs - a.createdAtMs || b.updatedAtMs - a.updatedAtMs);
    return records;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COMMUNITY_LEVELS_COLLECTION);
  }
}

export function subscribePublishedCommunityLevels(
  onLevels: (levels: CommunityLevelRecord[]) => void,
  onError?: (err: Error) => void,
  maxResults: number = 40
): () => void {
  const q = query(
    collection(db, COMMUNITY_LEVELS_COLLECTION),
    where('published', '==', true),
    limit(maxResults)
  );
  return onSnapshot(
    q,
    snapshot => {
      const records = snapshot.docs.map(d =>
        firestoreDocToCommunityLevel(d.id, d.data() as Record<string, unknown>)
      );
      records.sort((a, b) => b.createdAtMs - a.createdAtMs || b.updatedAtMs - a.updatedAtMs);
      onLevels(records);
    },
    error => {
      try {
        handleFirestoreError(error, OperationType.LIST, COMMUNITY_LEVELS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function deleteCommunityLevel(docId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Faça login com sua conta Google para excluir suas fases.');
  }
  const path = `${COMMUNITY_LEVELS_COLLECTION}/${docId}`;
  try {
    await deleteDoc(doc(db, COMMUNITY_LEVELS_COLLECTION, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordCommunityLevelPlay(docId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || user.emailVerified === false) return;
  const path = `${COMMUNITY_LEVELS_COLLECTION}/${docId}`;
  try {
    await updateDoc(doc(db, COMMUNITY_LEVELS_COLLECTION, docId), {
      playsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Falha ao registrar jogada na fase da comunidade:', path, error);
  }
}

export async function recordCommunityLevelClear(docId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || user.emailVerified === false) return;
  const path = `${COMMUNITY_LEVELS_COLLECTION}/${docId}`;
  try {
    await updateDoc(doc(db, COMMUNITY_LEVELS_COLLECTION, docId), {
      clearsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Falha ao registrar conclusão da fase da comunidade:', path, error);
  }
}

export const CONTENT_REPORTS_COLLECTION = 'content_reports';

export async function submitContentReport(input: {
  targetType: ContentReportTargetType;
  targetId: string;
  reason: ContentReportReason;
  details?: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Faça login com sua conta Google para enviar uma denúncia de moderação.');
  }
  if (user.emailVerified === false) {
    throw new Error('Sua conta Google precisa estar com e-mail verificado para enviar denúncias.');
  }
  const cleanTargetId = input.targetId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanTargetId) {
    throw new Error('Identificador de conteúdo inválido para denúncia.');
  }
  const reportId = generateCommunityLevelDocId('rep');
  const cleanDetails = sanitizePublicTextForLgpdAndMarcoCivil(input.details || '', 280);
  const path = `${CONTENT_REPORTS_COLLECTION}/${reportId}`;
  try {
    await setDoc(doc(db, CONTENT_REPORTS_COLLECTION, reportId), {
      reportId,
      reporterUid: user.uid,
      targetType: input.targetType,
      targetId: cleanTargetId,
      reason: input.reason,
      details: cleanDetails,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserCloudExportSummary(uid: string): Promise<{
  profile: Record<string, unknown> | null;
  levels: Array<Record<string, unknown>>;
  midiTracks: Array<Record<string, unknown>>;
}> {
  const profile = await fetchUserProfileDoc(uid);
  const levelsSnap = await getDocs(
    query(collection(db, COMMUNITY_LEVELS_COLLECTION), where('authorUid', '==', uid), limit(100))
  );
  const midiSnap = await getDocs(
    query(collection(db, 'midi_tracks'), where('ownerUid', '==', uid), limit(100))
  );
  return {
    profile,
    levels: levelsSnap.docs.map(d => ({ id: d.id, title: d.data()?.title, theme: d.data()?.theme })),
    midiTracks: midiSnap.docs.map(d => ({ id: d.id, title: d.data()?.title, bpm: d.data()?.bpm })),
  };
}

export async function purgeAllUserCloudData(): Promise<{
  deletedLevels: number;
  deletedMidis: number;
  deletedProfile: boolean;
}> {
  const user = auth.currentUser;
  if (!user) {
    return { deletedLevels: 0, deletedMidis: 0, deletedProfile: false };
  }
  const uid = user.uid;
  let deletedLevels = 0;
  let deletedMidis = 0;
  let deletedProfile = false;

  const levelsSnap = await getDocs(
    query(collection(db, COMMUNITY_LEVELS_COLLECTION), where('authorUid', '==', uid), limit(100))
  );
  for (const d of levelsSnap.docs) {
    await deleteDoc(doc(db, COMMUNITY_LEVELS_COLLECTION, d.id));
    deletedLevels += 1;
  }

  const midiSnap = await getDocs(
    query(collection(db, 'midi_tracks'), where('ownerUid', '==', uid), limit(100))
  );
  for (const d of midiSnap.docs) {
    await deleteDoc(doc(db, 'midi_tracks', d.id));
    deletedMidis += 1;
  }

  try {
    await deleteUserProfileDoc(uid);
    deletedProfile = true;
  } catch {
    deletedProfile = false;
  }

  await signOutGoogle();
  return { deletedLevels, deletedMidis, deletedProfile };
}
