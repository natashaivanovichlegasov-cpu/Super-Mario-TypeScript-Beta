/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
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
import {
  canPersistOptionalLocalData,
  maskEmailForDisplay,
} from './legalCompliance.ts';
import { getHighScores } from './scoreboard.ts';

export const USER_MODERATION_COLLECTION = 'user_moderation';
export const ANTI_CHEAT_BOTS_COLLECTION = 'anti_cheat_bots';
export const ANTI_CHEAT_BOTS_CONFIG_DOC_ID = 'registry';
export const ANTI_CHEAT_BOTS_SCHEMA_VERSION = 1;
export const ANTI_CHEAT_INCIDENTS_COLLECTION = 'anti_cheat_incidents';

export type AntiCheatBotId =
  | 'score_sentinel'
  | 'stage_time_watchdog'
  | 'integrity_patrol_bot';

export type AntiCheatCategory =
  | 'suspicious_score'
  | 'suspicious_clear_time'
  | 'state_tampering';

export type AntiCheatSeverity = 'medium' | 'high' | 'critical';

export type AntiCheatIncidentStatus =
  | 'open'
  | 'confirmed_cheat'
  | 'false_positive'
  | 'resolved';

export type UserModerationStatus = 'active' | 'flagged' | 'suspended';

export interface AntiCheatBotConfig {
  configId: string;
  schemaVersion: number;
  patrolActive: boolean;
  patrolIntervalSec: number;
  scoreBotEnabled: boolean;
  maxSingleRunScore: number;
  maxStageScoreDelta: number;
  maxPointsPerSecond: number;
  timeBotEnabled: boolean;
  minStageClearSec: number;
  maxClearTilesPerSec: number;
  integrityBotEnabled: boolean;
  autoFlagOnCritical: boolean;
  lastPatrolSummary: string;
  lastPatrolAtMs: number;
  updatedByUid: string | null;
  updatedAtMs: number;
  source: 'firestore' | 'fallback';
  publishedOnServer: boolean;
}

export const DEFAULT_ANTI_CHEAT_BOT_CONFIG: AntiCheatBotConfig = {
  configId: ANTI_CHEAT_BOTS_CONFIG_DOC_ID,
  schemaVersion: ANTI_CHEAT_BOTS_SCHEMA_VERSION,
  patrolActive: true,
  patrolIntervalSec: 60,
  scoreBotEnabled: true,
  maxSingleRunScore: 250000,
  maxStageScoreDelta: 60000,
  maxPointsPerSecond: 1800,
  timeBotEnabled: true,
  minStageClearSec: 7,
  maxClearTilesPerSec: 16,
  integrityBotEnabled: true,
  autoFlagOnCritical: true,
  lastPatrolSummary: 'Aguardando primeira patrulha automática.',
  lastPatrolAtMs: 0,
  updatedByUid: null,
  updatedAtMs: 0,
  source: 'fallback',
  publishedOnServer: false,
};

export interface StageClearTelemetryInput {
  telemetryId?: string;
  targetUid?: string;
  targetName?: string;
  stageId: string;
  stageTitle: string;
  stageWidthTiles: number;
  stageTimeLimitSec: number;
  remainingTimeSec: number;
  clearDurationSec: number;
  scoreBefore: number;
  scoreAfter: number;
  coinsDelta?: number;
  usedDebugMode?: boolean;
  isBonusOrCustom?: boolean;
  recordedAtMs?: number;
}

export interface BotDetectionFinding {
  incidentKey: string;
  botId: AntiCheatBotId;
  category: AntiCheatCategory;
  severity: AntiCheatSeverity;
  stageId: string;
  stageTitle: string;
  score: number;
  scoreDelta: number;
  clearDurationSec: number;
  minExpectedSec: number;
  pointsPerSec: number;
  details: string;
}

export interface AntiCheatIncidentRecord {
  incidentId: string;
  reporterUid: string;
  targetUid: string;
  targetName: string;
  botId: AntiCheatBotId;
  category: AntiCheatCategory;
  severity: AntiCheatSeverity;
  status: AntiCheatIncidentStatus;
  stageId: string;
  stageTitle: string;
  score: number;
  scoreDelta: number;
  clearDurationSec: number;
  minExpectedSec: number;
  pointsPerSec: number;
  details: string;
  reviewedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
  source: 'firestore' | 'local';
}

export interface ManagedUserProfileRecord {
  uid: string;
  displayName: string;
  emailMasked: string;
  preferredCharacter: 'mario' | 'wazzima';
  lgpdConsentStatus: string;
  allowPublicPhoto: boolean;
  anonymizePublicName: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserModerationRecord {
  uid: string;
  displayName: string;
  status: UserModerationStatus;
  flagsCount: number;
  lastIncidentReason: string;
  note: string;
  moderatedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PatrolBotDescriptor {
  id: AntiCheatBotId;
  name: string;
  role: string;
  targetAnomaly: string;
}

export const PATROL_BOT_CATALOG: readonly PatrolBotDescriptor[] = [
  {
    id: 'score_sentinel',
    name: 'Sentinela de Pontuação',
    role: 'Patrulha picos de pontos por segundo, delta de fase e totais anômalos.',
    targetAnomaly: 'Pontuações suspeitas',
  },
  {
    id: 'stage_time_watchdog',
    name: 'Cronometrista Anti-Speedhack',
    role: 'Compara duração da fase, velocidade média em blocos/s e manipulação de relógio.',
    targetAnomaly: 'Tempo de finalização suspeito',
  },
  {
    id: 'integrity_patrol_bot',
    name: 'Patrulheiro de Integridade',
    role: 'Audita ranking, estados inválidos e anomalias de sala multiplayer.',
    targetAnomaly: 'Trapaças de estado e ranking',
  },
] as const;

export interface PatrolSweepInput {
  config: AntiCheatBotConfig;
  multiplayerPlayers?: Array<{
    id: string;
    name: string;
    score: number;
    lives: number;
    levelId?: string;
    stageCleared?: boolean;
  }>;
  existingIncidents?: AntiCheatIncidentRecord[];
  actorUid?: string | null;
  actorName?: string | null;
  persistSummaryToFirestore?: boolean;
}

export interface PatrolSweepResult {
  ranAtMs: number;
  scannedItemsCount: number;
  newFindingsCount: number;
  scoreAnomaliesCount: number;
  timeAnomaliesCount: number;
  integrityAnomaliesCount: number;
  createdIncidents: AntiCheatIncidentRecord[];
  summary: string;
}

const LOCAL_TELEMETRY_KEY = 'smb_anticheat_telemetry_v1';
const LOCAL_INCIDENTS_KEY = 'smb_anticheat_incidents_v1';
const MAX_LOCAL_TELEMETRY = 40;
const MAX_LOCAL_INCIDENTS = 100;

let inMemoryTelemetry: StageClearTelemetryInput[] = [];
let inMemoryIncidents: AntiCheatIncidentRecord[] = [];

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

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, num));
}

function clampFloat(val: unknown, fallback: number, min: number, max: number): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, Math.round(num * 100) / 100));
}

function sanitizeDocId(raw: string, fallbackPrefix: string): string {
  const clean = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return clean.length >= 1 ? clean : `${fallbackPrefix}_${Date.now()}`;
}

export function sanitizeAntiCheatBotConfig(raw: unknown): AntiCheatBotConfig {
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  return {
    configId: ANTI_CHEAT_BOTS_CONFIG_DOC_ID,
    schemaVersion: clampInt(obj.schemaVersion, ANTI_CHEAT_BOTS_SCHEMA_VERSION, 1, 100),
    patrolActive:
      typeof obj.patrolActive === 'boolean'
        ? obj.patrolActive
        : DEFAULT_ANTI_CHEAT_BOT_CONFIG.patrolActive,
    patrolIntervalSec: clampInt(
      obj.patrolIntervalSec,
      DEFAULT_ANTI_CHEAT_BOT_CONFIG.patrolIntervalSec,
      15,
      3600
    ),
    scoreBotEnabled:
      typeof obj.scoreBotEnabled === 'boolean'
        ? obj.scoreBotEnabled
        : DEFAULT_ANTI_CHEAT_BOT_CONFIG.scoreBotEnabled,
    maxSingleRunScore: clampInt(
      obj.maxSingleRunScore,
      DEFAULT_ANTI_CHEAT_BOT_CONFIG.maxSingleRunScore,
      10000,
      10000000
    ),
    maxStageScoreDelta: clampInt(
      obj.maxStageScoreDelta,
      DEFAULT_ANTI_CHEAT_BOT_CONFIG.maxStageScoreDelta,
      5000,
      5000000
    ),
    maxPointsPerSecond: clampInt(
      obj.maxPointsPerSecond,
      DEFAULT_ANTI_CHEAT_BOT_CONFIG.maxPointsPerSecond,
      100,
      50000
    ),
    timeBotEnabled:
      typeof obj.timeBotEnabled === 'boolean'
        ? obj.timeBotEnabled
        : DEFAULT_ANTI_CHEAT_BOT_CONFIG.timeBotEnabled,
    minStageClearSec: clampFloat(
      obj.minStageClearSec,
      DEFAULT_ANTI_CHEAT_BOT_CONFIG.minStageClearSec,
      1,
      120
    ),
    maxClearTilesPerSec: clampFloat(
      obj.maxClearTilesPerSec,
      DEFAULT_ANTI_CHEAT_BOT_CONFIG.maxClearTilesPerSec,
      5,
      100
    ),
    integrityBotEnabled:
      typeof obj.integrityBotEnabled === 'boolean'
        ? obj.integrityBotEnabled
        : DEFAULT_ANTI_CHEAT_BOT_CONFIG.integrityBotEnabled,
    autoFlagOnCritical:
      typeof obj.autoFlagOnCritical === 'boolean'
        ? obj.autoFlagOnCritical
        : DEFAULT_ANTI_CHEAT_BOT_CONFIG.autoFlagOnCritical,
    lastPatrolSummary:
      typeof obj.lastPatrolSummary === 'string'
        ? obj.lastPatrolSummary.trim().slice(0, 240)
        : DEFAULT_ANTI_CHEAT_BOT_CONFIG.lastPatrolSummary,
    lastPatrolAtMs: clampInt(obj.lastPatrolAtMs, 0, 0, 9999999999999),
    updatedByUid: typeof obj.updatedByUid === 'string' ? obj.updatedByUid : null,
    updatedAtMs: timestampToMs(obj.updatedAt),
    source: 'fallback',
    publishedOnServer: false,
  };
}

export function buildAntiCheatBotRegistryPayload(input: {
  config: Partial<AntiCheatBotConfig>;
  updatedByUid: string;
  createdAt: unknown;
  updatedAt: unknown;
}) {
  const clean = sanitizeAntiCheatBotConfig(input.config);
  const cleanUid = sanitizeDocId(input.updatedByUid, 'bureaucrat');

  return {
    configId: ANTI_CHEAT_BOTS_CONFIG_DOC_ID,
    schemaVersion: ANTI_CHEAT_BOTS_SCHEMA_VERSION,
    patrolActive: clean.patrolActive,
    patrolIntervalSec: clean.patrolIntervalSec,
    scoreBotEnabled: clean.scoreBotEnabled,
    maxSingleRunScore: clean.maxSingleRunScore,
    maxStageScoreDelta: clean.maxStageScoreDelta,
    maxPointsPerSecond: clean.maxPointsPerSecond,
    timeBotEnabled: clean.timeBotEnabled,
    minStageClearSec: clean.minStageClearSec,
    maxClearTilesPerSec: clean.maxClearTilesPerSec,
    integrityBotEnabled: clean.integrityBotEnabled,
    autoFlagOnCritical: clean.autoFlagOnCritical,
    lastPatrolSummary: clean.lastPatrolSummary.slice(0, 240),
    lastPatrolAtMs: clean.lastPatrolAtMs,
    updatedByUid: cleanUid,
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
  };
}

export function buildUserModerationPayload(input: {
  uid: string;
  displayName: string;
  status: UserModerationStatus;
  flagsCount: number;
  lastIncidentReason: string;
  note: string;
  moderatedByUid: string;
  createdAt: unknown;
  updatedAt: unknown;
}) {
  return {
    uid: sanitizeDocId(input.uid, 'user'),
    displayName: (String(input.displayName || 'Jogador').trim() || 'Jogador').slice(0, 50),
    status: input.status,
    flagsCount: clampInt(input.flagsCount, 0, 0, 9999),
    lastIncidentReason: String(input.lastIncidentReason || '').trim().slice(0, 240),
    note: String(input.note || '').trim().slice(0, 300),
    moderatedByUid: sanitizeDocId(input.moderatedByUid, 'bureaucrat'),
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
  };
}

export function buildAntiCheatIncidentPayload(input: {
  incidentId: string;
  reporterUid: string;
  targetUid: string;
  targetName: string;
  botId: AntiCheatBotId;
  category: AntiCheatCategory;
  severity: AntiCheatSeverity;
  status?: AntiCheatIncidentStatus;
  stageId: string;
  stageTitle: string;
  score: number;
  scoreDelta: number;
  clearDurationSec: number;
  minExpectedSec: number;
  pointsPerSec: number;
  details: string;
  reviewedByUid?: string;
  createdAt: unknown;
  updatedAt: unknown;
}) {
  return {
    incidentId: sanitizeDocId(input.incidentId, 'inc'),
    reporterUid: sanitizeDocId(input.reporterUid, 'reporter'),
    targetUid: sanitizeDocId(input.targetUid, 'local_player'),
    targetName: (String(input.targetName || 'Jogador').trim() || 'Jogador').slice(0, 50),
    botId: input.botId,
    category: input.category,
    severity: input.severity,
    status: input.status || 'open',
    stageId: (String(input.stageId || 'unknown').trim() || 'unknown').slice(0, 64),
    stageTitle: (String(input.stageTitle || 'Fase').trim() || 'Fase').slice(0, 64),
    score: clampInt(input.score, 0, 0, 999999999),
    scoreDelta: clampInt(input.scoreDelta, 0, 0, 999999999),
    clearDurationSec: clampFloat(input.clearDurationSec, 0, 0, 86400),
    minExpectedSec: clampFloat(input.minExpectedSec, 0, 0, 86400),
    pointsPerSec: clampFloat(input.pointsPerSec, 0, 0, 9999999),
    details: (String(input.details || 'Anomalia detectada pelo bot.').trim() || 'Anomalia detectada.').slice(0, 300),
    reviewedByUid: String(input.reviewedByUid || '').trim().slice(0, 128),
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
  };
}

export function computeExpectedMinClearSeconds(
  stageWidthTiles: number,
  config: AntiCheatBotConfig,
  isBonusOrCustom: boolean = false
): number {
  const safeWidth = Math.max(20, Math.min(1000, Number(stageWidthTiles) || 120));
  if (isBonusOrCustom && safeWidth <= 45) {
    return Math.min(config.minStageClearSec, 2.5);
  }
  // Allow up to ~55% shortcut/pipe skip vs full-width sprint at maxClearTilesPerSec
  const physicsFloor = (safeWidth * 0.45) / Math.max(5, config.maxClearTilesPerSec);
  return Math.round(Math.max(config.minStageClearSec, physicsFloor) * 100) / 100;
}

export function analyzeStageClearForCheats(
  input: StageClearTelemetryInput,
  config: AntiCheatBotConfig = DEFAULT_ANTI_CHEAT_BOT_CONFIG
): BotDetectionFinding[] {
  if (!config.patrolActive) return [];

  const findings: BotDetectionFinding[] = [];
  const safeStageId = (input.stageId || 'stage').slice(0, 64);
  const safeStageTitle = (input.stageTitle || safeStageId).slice(0, 64);
  const clearDurationSec = Math.max(0, Number.isFinite(input.clearDurationSec) ? input.clearDurationSec : 0);
  const rawDelta = (input.scoreAfter ?? 0) - (input.scoreBefore ?? 0);
  const scoreDelta = Math.max(0, Number.isFinite(rawDelta) ? Math.round(rawDelta) : 0);
  const totalScore = Math.max(0, Number.isFinite(input.scoreAfter) ? Math.round(input.scoreAfter) : 0);
  const effectiveSec = Math.max(0.25, clearDurationSec);
  const pointsPerSec = Math.round((scoreDelta / effectiveSec) * 100) / 100;
  const minExpectedSec = computeExpectedMinClearSeconds(
    input.stageWidthTiles,
    config,
    Boolean(input.isBonusOrCustom)
  );
  const widthTiles = Math.max(20, Number(input.stageWidthTiles) || 120);
  const tilesPerSec = clearDurationSec > 0 ? Math.round((widthTiles / clearDurationSec) * 100) / 100 : 999;

  // 1) Integrity anomalies (tampered/NaN/negative values or cheat-flagged high run)
  if (config.integrityBotEnabled) {
    const hasInvalidNums =
      !Number.isFinite(input.scoreBefore) ||
      !Number.isFinite(input.scoreAfter) ||
      !Number.isFinite(input.clearDurationSec) ||
      input.scoreAfter < 0 ||
      input.clearDurationSec < 0;

    if (hasInvalidNums) {
      findings.push({
        incidentKey: `integrity_${safeStageId}_${Math.round(clearDurationSec * 10)}_${totalScore}`,
        botId: 'integrity_patrol_bot',
        category: 'state_tampering',
        severity: 'critical',
        stageId: safeStageId,
        stageTitle: safeStageTitle,
        score: totalScore,
        scoreDelta,
        clearDurationSec,
        minExpectedSec,
        pointsPerSec,
        details: `Valores inválidos detectados ao concluir ${safeStageTitle} (possível adulteração em memória).`,
      });
    }
  }

  // 2) Stage completion time bot (suspiciously fast clear or timer tampering)
  if (config.timeBotEnabled && !input.usedDebugMode) {
    if (clearDurationSec < minExpectedSec) {
      const ratio = minExpectedSec > 0 ? clearDurationSec / minExpectedSec : 0;
      const severity: AntiCheatSeverity =
        ratio < 0.45 || clearDurationSec < 2.2 ? 'critical' : 'high';
      findings.push({
        incidentKey: `time_${safeStageId}_${Math.round(clearDurationSec * 100)}_${input.recordedAtMs || 0}`,
        botId: 'stage_time_watchdog',
        category: 'suspicious_clear_time',
        severity,
        stageId: safeStageId,
        stageTitle: safeStageTitle,
        score: totalScore,
        scoreDelta,
        clearDurationSec: Math.round(clearDurationSec * 100) / 100,
        minExpectedSec,
        pointsPerSec,
        details: `Tempo de finalização suspeito em ${safeStageTitle}: ${clearDurationSec.toFixed(1)}s (mínimo esperado: ${minExpectedSec.toFixed(1)}s, ritmo ${tilesPerSec.toFixed(1)} blocos/s).`,
      });
    } else if (
      input.stageTimeLimitSec > 0 &&
      input.remainingTimeSec > input.stageTimeLimitSec + 90
    ) {
      findings.push({
        incidentKey: `timer_tamper_${safeStageId}_${Math.round(input.remainingTimeSec)}`,
        botId: 'stage_time_watchdog',
        category: 'suspicious_clear_time',
        severity: 'critical',
        stageId: safeStageId,
        stageTitle: safeStageTitle,
        score: totalScore,
        scoreDelta,
        clearDurationSec: Math.round(clearDurationSec * 100) / 100,
        minExpectedSec,
        pointsPerSec,
        details: `Relógio restante (${Math.round(input.remainingTimeSec)}s) acima do limite original da fase (${Math.round(input.stageTimeLimitSec)}s).`,
      });
    }
  }

  // 3) Score anomaly bot (suspicious score delta, points/sec, or run total)
  if (config.scoreBotEnabled && !input.usedDebugMode) {
    const scoreRateSuspect =
      scoreDelta >= 2500 &&
      pointsPerSec > config.maxPointsPerSecond;
    const scoreDeltaSuspect = scoreDelta > config.maxStageScoreDelta;
    const totalScoreSuspect = totalScore > config.maxSingleRunScore;

    if (scoreDeltaSuspect || scoreRateSuspect || totalScoreSuspect) {
      const severity: AntiCheatSeverity =
        totalScore > config.maxSingleRunScore * 1.5 ||
        scoreDelta > config.maxStageScoreDelta * 1.5 ||
        pointsPerSec > config.maxPointsPerSecond * 2
          ? 'critical'
          : 'high';

      const reasons: string[] = [];
      if (scoreDeltaSuspect) {
        reasons.push(`+${scoreDelta.toLocaleString('pt-BR')} pts na fase (limite ${config.maxStageScoreDelta.toLocaleString('pt-BR')})`);
      }
      if (scoreRateSuspect) {
        reasons.push(`${Math.round(pointsPerSec).toLocaleString('pt-BR')} pts/s (limite ${config.maxPointsPerSecond.toLocaleString('pt-BR')})`);
      }
      if (totalScoreSuspect) {
        reasons.push(`total ${totalScore.toLocaleString('pt-BR')} pts (limite ${config.maxSingleRunScore.toLocaleString('pt-BR')})`);
      }

      findings.push({
        incidentKey: `score_${safeStageId}_${totalScore}_${scoreDelta}`,
        botId: 'score_sentinel',
        category: 'suspicious_score',
        severity,
        stageId: safeStageId,
        stageTitle: safeStageTitle,
        score: totalScore,
        scoreDelta,
        clearDurationSec: Math.round(clearDurationSec * 100) / 100,
        minExpectedSec,
        pointsPerSec,
        details: `Pontuação suspeita em ${safeStageTitle}: ${reasons.join(' · ')}.`,
      });
    }
  }

  return findings;
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    if (!canPersistOptionalLocalData()) return;
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

export function getLocalStageTelemetryHistory(): StageClearTelemetryInput[] {
  const persisted = readLocalJson<StageClearTelemetryInput[]>(LOCAL_TELEMETRY_KEY, []);
  return persisted.length > 0 ? persisted : [...inMemoryTelemetry];
}

export function appendLocalStageTelemetry(entry: StageClearTelemetryInput): void {
  const stamped: StageClearTelemetryInput = {
    ...entry,
    telemetryId: entry.telemetryId || `tel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    recordedAtMs: entry.recordedAtMs || Date.now(),
  };
  inMemoryTelemetry = [stamped, ...inMemoryTelemetry].slice(0, MAX_LOCAL_TELEMETRY);
  const current = getLocalStageTelemetryHistory().filter(
    (item) => item.telemetryId !== stamped.telemetryId
  );
  writeLocalJson(LOCAL_TELEMETRY_KEY, [stamped, ...current].slice(0, MAX_LOCAL_TELEMETRY));
}

export function getLocalAntiCheatIncidents(): AntiCheatIncidentRecord[] {
  const persisted = readLocalJson<AntiCheatIncidentRecord[]>(LOCAL_INCIDENTS_KEY, []);
  const combined = new Map<string, AntiCheatIncidentRecord>();
  for (const item of [...inMemoryIncidents, ...persisted]) {
    if (item && item.incidentId) {
      combined.set(item.incidentId, item);
    }
  }
  return Array.from(combined.values())
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, MAX_LOCAL_INCIDENTS);
}

export function saveLocalAntiCheatIncident(record: AntiCheatIncidentRecord): void {
  inMemoryIncidents = [
    record,
    ...inMemoryIncidents.filter((item) => item.incidentId !== record.incidentId),
  ].slice(0, MAX_LOCAL_INCIDENTS);
  const current = getLocalAntiCheatIncidents().filter(
    (item) => item.incidentId !== record.incidentId
  );
  writeLocalJson(LOCAL_INCIDENTS_KEY, [record, ...current].slice(0, MAX_LOCAL_INCIDENTS));
}

export function updateLocalAntiCheatIncidentStatus(
  incidentId: string,
  status: AntiCheatIncidentStatus,
  reviewedByUid: string,
  details?: string
): void {
  const now = Date.now();
  inMemoryIncidents = inMemoryIncidents.map((inc) =>
    inc.incidentId === incidentId
      ? {
          ...inc,
          status,
          reviewedByUid,
          details: details || inc.details,
          updatedAtMs: now,
        }
      : inc
  );
  const persisted = getLocalAntiCheatIncidents().map((inc) =>
    inc.incidentId === incidentId
      ? {
          ...inc,
          status,
          reviewedByUid,
          details: details || inc.details,
          updatedAtMs: now,
        }
      : inc
  );
  writeLocalJson(LOCAL_INCIDENTS_KEY, persisted);
}

export async function submitAntiCheatIncidentToFirestore(
  finding: BotDetectionFinding,
  meta: {
    targetUid?: string;
    targetName?: string;
    incidentId?: string;
  }
): Promise<AntiCheatIncidentRecord | null> {
  const now = Date.now();
  const user = auth.currentUser;
  const incidentId = sanitizeDocId(
    meta.incidentId || `inc_${now}_${Math.random().toString(36).slice(2, 7)}`,
    'inc'
  );
  const targetUid = sanitizeDocId(
    meta.targetUid || user?.uid || 'local_session',
    'player'
  );
  const targetName = (
    meta.targetName ||
    user?.displayName ||
    'Jogador Local'
  )
    .trim()
    .slice(0, 50);

  const localRecord: AntiCheatIncidentRecord = {
    incidentId,
    reporterUid: user?.uid || 'local_session',
    targetUid,
    targetName,
    botId: finding.botId,
    category: finding.category,
    severity: finding.severity,
    status: 'open',
    stageId: finding.stageId,
    stageTitle: finding.stageTitle,
    score: finding.score,
    scoreDelta: finding.scoreDelta,
    clearDurationSec: finding.clearDurationSec,
    minExpectedSec: finding.minExpectedSec,
    pointsPerSec: finding.pointsPerSec,
    details: finding.details,
    reviewedByUid: '',
    createdAtMs: now,
    updatedAtMs: now,
    source: 'local',
  };

  saveLocalAntiCheatIncident(localRecord);

  if (!user || !user.uid || user.emailVerified === false) {
    return localRecord;
  }

  const path = `${ANTI_CHEAT_INCIDENTS_COLLECTION}/${incidentId}`;
  try {
    const payload = buildAntiCheatIncidentPayload({
      incidentId,
      reporterUid: user.uid,
      targetUid,
      targetName,
      botId: finding.botId,
      category: finding.category,
      severity: finding.severity,
      status: 'open',
      stageId: finding.stageId,
      stageTitle: finding.stageTitle,
      score: finding.score,
      scoreDelta: finding.scoreDelta,
      clearDurationSec: finding.clearDurationSec,
      minExpectedSec: finding.minExpectedSec,
      pointsPerSec: finding.pointsPerSec,
      details: finding.details,
      reviewedByUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, ANTI_CHEAT_INCIDENTS_COLLECTION, incidentId), payload);
    const synced: AntiCheatIncidentRecord = { ...localRecord, source: 'firestore' };
    saveLocalAntiCheatIncident(synced);
    return synced;
  } catch (error) {
    console.warn('Falha não-bloqueante ao registrar incidente anti-trapaça na nuvem:', path, error);
    return localRecord;
  }
}

export async function recordStageClearTelemetryAndAudit(
  telemetry: StageClearTelemetryInput,
  config: AntiCheatBotConfig
): Promise<{
  findings: BotDetectionFinding[];
  criticalDetected: boolean;
  noticeMessage: string | null;
}> {
  appendLocalStageTelemetry(telemetry);
  const findings = analyzeStageClearForCheats(telemetry, config);
  if (findings.length === 0) {
    return { findings: [], criticalDetected: false, noticeMessage: null };
  }

  for (const finding of findings) {
    await submitAntiCheatIncidentToFirestore(finding, {
      targetUid: telemetry.targetUid,
      targetName: telemetry.targetName,
      incidentId: sanitizeDocId(finding.incidentKey, 'inc'),
    });
  }

  const criticalDetected = findings.some((f) => f.severity === 'critical');
  const primary = findings[0];
  return {
    findings,
    criticalDetected,
    noticeMessage: `Patrulha Anti-Trapaça (${
      primary.category === 'suspicious_clear_time'
        ? 'Tempo de Fase Suspeito'
        : primary.category === 'suspicious_score'
        ? 'Pontuação Suspeita'
        : 'Integridade'
    }): ${primary.details}`,
  };
}

export async function runAutomatedBotPatrolSweep(
  input: PatrolSweepInput
): Promise<PatrolSweepResult> {
  const { config } = input;
  const now = Date.now();
  const createdIncidents: AntiCheatIncidentRecord[] = [];
  let scannedItemsCount = 0;

  if (!config.patrolActive) {
    return {
      ranAtMs: now,
      scannedItemsCount: 0,
      newFindingsCount: 0,
      scoreAnomaliesCount: 0,
      timeAnomaliesCount: 0,
      integrityAnomaliesCount: 0,
      createdIncidents: [],
      summary: 'Patrulha automática desativada nas configurações.',
    };
  }

  const knownKeys = new Set<string>(
    [...(input.existingIncidents || []), ...getLocalAntiCheatIncidents()].map((i) => i.incidentId)
  );

  // 1) Sweep local high scores table
  const scores = getHighScores();
  for (const entry of scores) {
    scannedItemsCount += 1;
    if (config.scoreBotEnabled && entry.score > config.maxSingleRunScore) {
      const incidentId = sanitizeDocId(`patrol_score_${entry.id}_${entry.score}`, 'inc');
      if (!knownKeys.has(incidentId)) {
        knownKeys.add(incidentId);
        const finding: BotDetectionFinding = {
          incidentKey: incidentId,
          botId: 'score_sentinel',
          category: 'suspicious_score',
          severity: entry.score > config.maxSingleRunScore * 1.5 ? 'critical' : 'high',
          stageId: entry.world || 'ranking',
          stageTitle: `Ranking (${entry.world || '1-1'})`,
          score: entry.score,
          scoreDelta: entry.score,
          clearDurationSec: 0,
          minExpectedSec: config.minStageClearSec,
          pointsPerSec: 0,
          details: `Pontuação suspeita no Ranking (${entry.name}): ${entry.score.toLocaleString('pt-BR')} pts excede limite de ${config.maxSingleRunScore.toLocaleString('pt-BR')} pts.`,
        };
        const created = await submitAntiCheatIncidentToFirestore(finding, {
          incidentId,
          targetUid: input.actorUid || 'local_ranking',
          targetName: entry.name || 'Jogador',
        });
        if (created) createdIncidents.push(created);
      }
    }
  }

  // 2) Sweep local stage clear telemetry buffer
  const telemetries = getLocalStageTelemetryHistory();
  for (const tel of telemetries) {
    scannedItemsCount += 1;
    const findings = analyzeStageClearForCheats(tel, config);
    for (const f of findings) {
      const incidentId = sanitizeDocId(f.incidentKey, 'inc');
      if (!knownKeys.has(incidentId)) {
        knownKeys.add(incidentId);
        const created = await submitAntiCheatIncidentToFirestore(f, {
          incidentId,
          targetUid: tel.targetUid || input.actorUid || 'local_session',
          targetName: tel.targetName || input.actorName || 'Jogador Local',
        });
        if (created) createdIncidents.push(created);
      }
    }
  }

  // 3) Sweep active multiplayer peers (when inside a live match)
  if (config.integrityBotEnabled && input.multiplayerPlayers) {
    for (const rp of input.multiplayerPlayers) {
      scannedItemsCount += 1;
      if (rp.score > config.maxSingleRunScore || rp.lives > 150) {
        const incidentId = sanitizeDocId(`mp_${rp.id}_${rp.score}_${rp.lives}`, 'inc');
        if (!knownKeys.has(incidentId)) {
          knownKeys.add(incidentId);
          const finding: BotDetectionFinding = {
            incidentKey: incidentId,
            botId: 'integrity_patrol_bot',
            category: 'suspicious_score',
            severity: 'high',
            stageId: rp.levelId || 'multiplayer',
            stageTitle: `Sala Multiplayer (${rp.levelId || 'ativo'})`,
            score: Math.max(0, Math.round(rp.score)),
            scoreDelta: 0,
            clearDurationSec: 0,
            minExpectedSec: config.minStageClearSec,
            pointsPerSec: 0,
            details: `Jogador multiplayer ${rp.name} apresentou estado atípico (${rp.score.toLocaleString('pt-BR')} pts, ${rp.lives} vidas).`,
          };
          const created = await submitAntiCheatIncidentToFirestore(finding, {
            incidentId,
            targetUid: rp.id,
            targetName: rp.name,
          });
          if (created) createdIncidents.push(created);
        }
      }
    }
  }

  const scoreAnomaliesCount = createdIncidents.filter((i) => i.category === 'suspicious_score').length;
  const timeAnomaliesCount = createdIncidents.filter((i) => i.category === 'suspicious_clear_time').length;
  const integrityAnomaliesCount = createdIncidents.filter((i) => i.category === 'state_tampering').length;

  const summary =
    createdIncidents.length > 0
      ? `${scannedItemsCount} registros varridos · ${createdIncidents.length} nova(s) suspeita(s) (${scoreAnomaliesCount} pts, ${timeAnomaliesCount} tempo).`
      : `${scannedItemsCount} registros varridos em ${new Date(now).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · Nenhuma nova trapaça.`;

  if (input.persistSummaryToFirestore && auth.currentUser?.uid) {
    try {
      await saveAntiCheatBotConfigByBureaucrat({
        ...config,
        lastPatrolSummary: summary,
        lastPatrolAtMs: now,
      });
    } catch {
      // Non-fatal if rule/network prevents metadata save
    }
  }

  return {
    ranAtMs: now,
    scannedItemsCount,
    newFindingsCount: createdIncidents.length,
    scoreAnomaliesCount,
    timeAnomaliesCount,
    integrityAnomaliesCount,
    createdIncidents,
    summary,
  };
}

export async function loadAntiCheatBotConfigAtStartup(): Promise<AntiCheatBotConfig> {
  try {
    const ref = doc(db, ANTI_CHEAT_BOTS_COLLECTION, ANTI_CHEAT_BOTS_CONFIG_DOC_ID);
    const snap = await Promise.race([
      getDocFromServer(ref),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('timeout')), 5000)
      ),
    ]);
    if (!snap.exists()) {
      return { ...DEFAULT_ANTI_CHEAT_BOT_CONFIG };
    }
    const clean = sanitizeAntiCheatBotConfig(snap.data());
    return {
      ...clean,
      source: 'firestore',
      publishedOnServer: true,
    };
  } catch {
    return { ...DEFAULT_ANTI_CHEAT_BOT_CONFIG };
  }
}

export async function saveAntiCheatBotConfigByBureaucrat(
  config: Partial<AntiCheatBotConfig>
): Promise<AntiCheatBotConfig> {
  const user = auth.currentUser;
  if (!user || !user.uid) {
    throw new Error('Faça login com uma conta Google de burocrata para salvar configurações de bots.');
  }
  if (user.emailVerified === false) {
    throw new Error('Sua conta Google precisa estar com e-mail verificado.');
  }

  const path = `${ANTI_CHEAT_BOTS_COLLECTION}/${ANTI_CHEAT_BOTS_CONFIG_DOC_ID}`;
  const ref = doc(db, ANTI_CHEAT_BOTS_COLLECTION, ANTI_CHEAT_BOTS_CONFIG_DOC_ID);
  const clean = sanitizeAntiCheatBotConfig(config);

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      const payload = buildAntiCheatBotRegistryPayload({
        config: clean,
        updatedByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, {
        schemaVersion: ANTI_CHEAT_BOTS_SCHEMA_VERSION,
        patrolActive: clean.patrolActive,
        patrolIntervalSec: clean.patrolIntervalSec,
        scoreBotEnabled: clean.scoreBotEnabled,
        maxSingleRunScore: clean.maxSingleRunScore,
        maxStageScoreDelta: clean.maxStageScoreDelta,
        maxPointsPerSecond: clean.maxPointsPerSecond,
        timeBotEnabled: clean.timeBotEnabled,
        minStageClearSec: clean.minStageClearSec,
        maxClearTilesPerSec: clean.maxClearTilesPerSec,
        integrityBotEnabled: clean.integrityBotEnabled,
        autoFlagOnCritical: clean.autoFlagOnCritical,
        lastPatrolSummary: clean.lastPatrolSummary.slice(0, 240),
        lastPatrolAtMs: clean.lastPatrolAtMs,
        updatedByUid: sanitizeDocId(user.uid, 'bureaucrat'),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      ...clean,
      updatedByUid: user.uid,
      updatedAtMs: Date.now(),
      source: 'firestore',
      publishedOnServer: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listUsersForBureaucrat(
  limitCount: number = 50
): Promise<ManagedUserProfileRecord[]> {
  const path = 'users';
  const safeLimit = Math.max(1, Math.min(100, Math.round(limitCount)));
  try {
    const q = query(
      collection(db, path),
      orderBy('updatedAt', 'desc'),
      limit(safeLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      return {
        uid: typeof d.uid === 'string' ? d.uid : docSnap.id,
        displayName: typeof d.displayName === 'string' ? d.displayName : 'Jogador',
        emailMasked:
          typeof d.email === 'string' && d.email.trim()
            ? maskEmailForDisplay(d.email)
            : 'oculto',
        preferredCharacter: d.preferredCharacter === 'mario' ? 'mario' : 'wazzima',
        lgpdConsentStatus:
          typeof d.lgpdConsentStatus === 'string' ? d.lgpdConsentStatus : 'pending',
        allowPublicPhoto: Boolean(d.allowPublicPhoto),
        anonymizePublicName: Boolean(d.anonymizePublicName),
        createdAtMs: timestampToMs(d.createdAt),
        updatedAtMs: timestampToMs(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listUserModerationForBureaucrat(
  limitCount: number = 50
): Promise<UserModerationRecord[]> {
  const path = USER_MODERATION_COLLECTION;
  const safeLimit = Math.max(1, Math.min(100, Math.round(limitCount)));
  try {
    const q = query(
      collection(db, path),
      orderBy('updatedAt', 'desc'),
      limit(safeLimit)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const status =
        d.status === 'flagged' || d.status === 'suspended' ? d.status : 'active';
      return {
        uid: typeof d.uid === 'string' ? d.uid : docSnap.id,
        displayName: typeof d.displayName === 'string' ? d.displayName : 'Jogador',
        status,
        flagsCount: clampInt(d.flagsCount, 0, 0, 9999),
        lastIncidentReason:
          typeof d.lastIncidentReason === 'string' ? d.lastIncidentReason : '',
        note: typeof d.note === 'string' ? d.note : '',
        moderatedByUid: typeof d.moderatedByUid === 'string' ? d.moderatedByUid : '',
        createdAtMs: timestampToMs(d.createdAt),
        updatedAtMs: timestampToMs(d.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOwnModerationStatus(
  uid: string
): Promise<UserModerationRecord | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, USER_MODERATION_COLLECTION, uid));
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    const status =
      d.status === 'flagged' || d.status === 'suspended' ? d.status : 'active';
    return {
      uid: typeof d.uid === 'string' ? d.uid : uid,
      displayName: typeof d.displayName === 'string' ? d.displayName : 'Jogador',
      status,
      flagsCount: clampInt(d.flagsCount, 0, 0, 9999),
      lastIncidentReason:
        typeof d.lastIncidentReason === 'string' ? d.lastIncidentReason : '',
      note: typeof d.note === 'string' ? d.note : '',
      moderatedByUid: typeof d.moderatedByUid === 'string' ? d.moderatedByUid : '',
      createdAtMs: timestampToMs(d.createdAt),
      updatedAtMs: timestampToMs(d.updatedAt),
    };
  } catch {
    return null;
  }
}

export async function updateUserModerationByBureaucrat(input: {
  uid: string;
  displayName: string;
  status: UserModerationStatus;
  flagsCount: number;
  lastIncidentReason: string;
  note: string;
}): Promise<UserModerationRecord> {
  const user = auth.currentUser;
  if (!user || !user.uid || user.emailVerified === false) {
    throw new Error('Apenas burocratas verificados podem alterar o status de contas.');
  }

  const cleanUid = sanitizeDocId(input.uid, 'user');
  const path = `${USER_MODERATION_COLLECTION}/${cleanUid}`;
  const ref = doc(db, USER_MODERATION_COLLECTION, cleanUid);
  const now = Date.now();

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      const payload = buildUserModerationPayload({
        uid: cleanUid,
        displayName: input.displayName,
        status: input.status,
        flagsCount: input.flagsCount,
        lastIncidentReason: input.lastIncidentReason,
        note: input.note,
        moderatedByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, {
        displayName: (String(input.displayName || 'Jogador').trim() || 'Jogador').slice(0, 50),
        status: input.status,
        flagsCount: clampInt(input.flagsCount, 0, 0, 9999),
        lastIncidentReason: String(input.lastIncidentReason || '').trim().slice(0, 240),
        note: String(input.note || '').trim().slice(0, 300),
        moderatedByUid: sanitizeDocId(user.uid, 'bureaucrat'),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      uid: cleanUid,
      displayName: (String(input.displayName || 'Jogador').trim() || 'Jogador').slice(0, 50),
      status: input.status,
      flagsCount: clampInt(input.flagsCount, 0, 0, 9999),
      lastIncidentReason: String(input.lastIncidentReason || '').trim().slice(0, 240),
      note: String(input.note || '').trim().slice(0, 300),
      moderatedByUid: user.uid,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listAntiCheatIncidentsForBureaucrat(
  limitCount: number = 50
): Promise<AntiCheatIncidentRecord[]> {
  const path = ANTI_CHEAT_INCIDENTS_COLLECTION;
  const safeLimit = Math.max(1, Math.min(100, Math.round(limitCount)));
  const local = getLocalAntiCheatIncidents();

  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(safeLimit)
    );
    const snap = await getDocs(q);
    const cloudList: AntiCheatIncidentRecord[] = snap.docs.map((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const botId: AntiCheatBotId =
        d.botId === 'stage_time_watchdog' || d.botId === 'integrity_patrol_bot'
          ? d.botId
          : 'score_sentinel';
      const category: AntiCheatCategory =
        d.category === 'suspicious_clear_time' || d.category === 'state_tampering'
          ? d.category
          : 'suspicious_score';
      const severity: AntiCheatSeverity =
        d.severity === 'critical' || d.severity === 'high' ? d.severity : 'medium';
      const status: AntiCheatIncidentStatus =
        d.status === 'confirmed_cheat' ||
        d.status === 'false_positive' ||
        d.status === 'resolved'
          ? d.status
          : 'open';
      return {
        incidentId: typeof d.incidentId === 'string' ? d.incidentId : docSnap.id,
        reporterUid: typeof d.reporterUid === 'string' ? d.reporterUid : '',
        targetUid: typeof d.targetUid === 'string' ? d.targetUid : 'unknown',
        targetName: typeof d.targetName === 'string' ? d.targetName : 'Jogador',
        botId,
        category,
        severity,
        status,
        stageId: typeof d.stageId === 'string' ? d.stageId : 'unknown',
        stageTitle: typeof d.stageTitle === 'string' ? d.stageTitle : 'Fase',
        score: clampInt(d.score, 0, 0, 999999999),
        scoreDelta: clampInt(d.scoreDelta, 0, 0, 999999999),
        clearDurationSec: clampFloat(d.clearDurationSec, 0, 0, 86400),
        minExpectedSec: clampFloat(d.minExpectedSec, 0, 0, 86400),
        pointsPerSec: clampFloat(d.pointsPerSec, 0, 0, 9999999),
        details: typeof d.details === 'string' ? d.details : '',
        reviewedByUid: typeof d.reviewedByUid === 'string' ? d.reviewedByUid : '',
        createdAtMs: timestampToMs(d.createdAt),
        updatedAtMs: timestampToMs(d.updatedAt),
        source: 'firestore',
      };
    });

    const merged = new Map<string, AntiCheatIncidentRecord>();
    for (const item of local) merged.set(item.incidentId, item);
    for (const item of cloudList) merged.set(item.incidentId, item);
    return Array.from(merged.values())
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, safeLimit);
  } catch (error) {
    console.warn('Erro ao listar incidentes no Firestore:', formatFirebaseUploadError(error, 'world_online'));
    throw error;
  }
}

export async function reviewAntiCheatIncidentByBureaucrat(input: {
  incident: AntiCheatIncidentRecord;
  nextStatus: AntiCheatIncidentStatus;
  nextSeverity?: AntiCheatSeverity;
  noteAppend?: string;
}): Promise<AntiCheatIncidentRecord> {
  const user = auth.currentUser;
  if (!user || !user.uid || user.emailVerified === false) {
    throw new Error('Apenas burocratas verificados podem revisar incidentes anti-trapaça.');
  }

  const { incident, nextStatus } = input;
  const nextSeverity = input.nextSeverity || incident.severity;
  const nextDetails = (
    input.noteAppend && input.noteAppend.trim().length > 0
      ? `${incident.details} [${input.noteAppend.trim()}]`
      : incident.details
  ).slice(0, 300);

  updateLocalAntiCheatIncidentStatus(
    incident.incidentId,
    nextStatus,
    user.uid,
    nextDetails
  );

  if (incident.source === 'firestore') {
    const path = `${ANTI_CHEAT_INCIDENTS_COLLECTION}/${incident.incidentId}`;
    try {
      await updateDoc(doc(db, ANTI_CHEAT_INCIDENTS_COLLECTION, incident.incidentId), {
        status: nextStatus,
        severity: nextSeverity,
        reviewedByUid: sanitizeDocId(user.uid, 'bureaucrat'),
        details: nextDetails,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  return {
    ...incident,
    status: nextStatus,
    severity: nextSeverity,
    reviewedByUid: user.uid,
    details: nextDetails,
    updatedAtMs: Date.now(),
  };
}

export async function deleteAntiCheatIncidentByBureaucrat(
  incident: AntiCheatIncidentRecord
): Promise<void> {
  inMemoryIncidents = inMemoryIncidents.filter((i) => i.incidentId !== incident.incidentId);
  const current = getLocalAntiCheatIncidents().filter(
    (i) => i.incidentId !== incident.incidentId
  );
  writeLocalJson(LOCAL_INCIDENTS_KEY, current);

  if (incident.source === 'firestore') {
    const path = `${ANTI_CHEAT_INCIDENTS_COLLECTION}/${incident.incidentId}`;
    try {
      await deleteDoc(doc(db, ANTI_CHEAT_INCIDENTS_COLLECTION, incident.incidentId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
}
