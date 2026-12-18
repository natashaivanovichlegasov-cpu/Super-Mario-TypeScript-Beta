/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LevelData, TileType } from './types.ts';
import type { HexLevelCatalogItem, SmwWorldMapJson } from './smwWorldMap.ts';
import {
  KEY_CAVE_PIPE_TARGET,
  THEME_DEFAULT_BG,
  hasValidStageGoal,
  normalizeHexLevelCode,
} from './levels.ts';

export type MapAuditSeverity = 'error' | 'warning' | 'info';

export interface MapAuditDefect {
  severity: MapAuditSeverity;
  code: string;
  message: string;
  autoFixable: boolean;
  tx?: number;
  ty?: number;
  targetId?: string;
}

export interface StageAuditResult {
  id: string;
  name: string;
  hexId?: string;
  sourceFile?: string;
  theme: string;
  width: number;
  height: number;
  pipeWarpsCount: number;
  errorsCount: number;
  warningsCount: number;
  infoCount: number;
  status: 'ok' | 'warning' | 'error';
  defects: MapAuditDefect[];
}

export interface WorldIslandAuditResult {
  islandId: string;
  name: string;
  worldType: 'main' | 'subworld';
  nodesCount: number;
  pathsCount: number;
  decorationsCount: number;
  errorsCount: number;
  warningsCount: number;
  status: 'ok' | 'warning' | 'error';
  defects: MapAuditDefect[];
}

export interface EcosystemMapAuditReport {
  checkedAtIso: string;
  stagesChecked: number;
  stagesOk: number;
  stagesWithWarnings: number;
  stagesWithErrors: number;
  islandsChecked: number;
  islandsOk: number;
  islandsWithWarnings: number;
  islandsWithErrors: number;
  totalErrors: number;
  totalWarnings: number;
  autoFixableCount: number;
  stageResults: StageAuditResult[];
  islandResults: WorldIslandAuditResult[];
}

export interface PipeWarpAlignmentResult {
  warps: NonNullable<LevelData['pipeWarps']>;
  repairedCount: number;
}

const SOLID_SPAWN_TILES = new Set<TileType>([
  'ground',
  'underground_ground',
  'sea_ground',
  'ghost_floor',
  'ghost_brick',
  'brick',
  'underground_brick',
  'coral',
  'question',
  'question_empty',
  'hard_block',
  'bonus_block',
  'castle_brick',
  'castle_stone',
  'grass_ground',
  'dirt',
  'sand_ground',
  'sandstone_brick',
  'snow_ground',
  'ice_block',
  'wood_plank',
  'moss_stone',
  'cloud_block',
  'obsidian_brick',
  'note_block',
  'turn_block',
  'message_block',
  'pipe_top_left',
  'pipe_top_right',
  'pipe_warp_top_left',
  'pipe_warp_top_right',
  'pipe_body_left',
  'pipe_body_right',
  'pipe_horiz_top',
  'pipe_horiz_bottom',
  'pipe_horiz_right_top',
  'pipe_horiz_right_bottom',
  'bridge',
]);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const HEX_COLOR_FLEX_RE = /^#[0-9a-fA-F]{3,8}$/;

function isVerticalPipeTopPair(left?: TileType, right?: TileType): boolean {
  return (
    (left === 'pipe_top_left' || left === 'pipe_warp_top_left') &&
    (right === 'pipe_top_right' || right === 'pipe_warp_top_right')
  );
}

function isHorizLeftPipePair(top?: TileType, bot?: TileType): boolean {
  return top === 'pipe_horiz_top' && bot === 'pipe_horiz_bottom';
}

function isHorizRightPipePair(top?: TileType, bot?: TileType): boolean {
  return top === 'pipe_horiz_right_top' && bot === 'pipe_horiz_right_bottom';
}

function isGhostDoorPair(top?: TileType, bot?: TileType): boolean {
  return top === 'ghost_door_top' && bot === 'ghost_door_bottom';
}

/**
 * Aligns pipe warp hitboxes that are offset by 1 tile (placed directly onto the pipe lip/mouth tile
 * instead of the adjacent entry tile), preserving all valid warp destinations.
 */
export function repairPipeWarpHitboxesInLevel(
  level: Pick<LevelData, 'tiles' | 'width' | 'height' | 'pipeWarps'>
): PipeWarpAlignmentResult {
  const srcWarps = Array.isArray(level.pipeWarps) ? level.pipeWarps : [];
  if (srcWarps.length === 0) {
    return { warps: [], repairedCount: 0 };
  }
  let repairedCount = 0;
  const maxPxX = level.width * 16;
  const maxPxY = level.height * 16;

  const repaired = srcWarps.map(pw => {
    if (!pw || !pw.from) return pw;
    const fx = pw.from.x;
    const fy = pw.from.y;
    const fw = pw.from.width;
    const fh = pw.from.height;

    if (pw.type === 'down') {
      const tx = Math.floor(fx / 16);
      const tyBelow = Math.floor((fy + fh) / 16);
      const belowOk = isVerticalPipeTopPair(
        level.tiles[tyBelow]?.[tx]?.type,
        level.tiles[tyBelow]?.[tx + 1]?.type
      );
      if (belowOk) return pw;

      const tyInside = Math.floor(fy / 16);
      const insideOk = isVerticalPipeTopPair(
        level.tiles[tyInside]?.[tx]?.type,
        level.tiles[tyInside]?.[tx + 1]?.type
      );
      if (insideOk) {
        const nextY = Math.max(0, Math.min(maxPxY - fh, tyInside * 16 - fh));
        repairedCount++;
        return {
          ...pw,
          from: { ...pw.from, y: nextY },
        };
      }
    } else if (pw.type === 'right') {
      const mouthTx = Math.floor((fx + fw) / 16);
      const topTy = Math.floor(fy / 16);
      const okAhead = isHorizLeftPipePair(
        level.tiles[topTy]?.[mouthTx]?.type,
        level.tiles[topTy + 1]?.[mouthTx]?.type
      );
      if (okAhead) return pw;

      const insideTx = Math.floor(fx / 16);
      const okInside = isHorizLeftPipePair(
        level.tiles[topTy]?.[insideTx]?.type,
        level.tiles[topTy + 1]?.[insideTx]?.type
      );
      if (okInside && insideTx * 16 - fw >= 0) {
        repairedCount++;
        return {
          ...pw,
          from: { ...pw.from, x: insideTx * 16 - fw },
        };
      }
    } else if (pw.type === 'left') {
      const mouthTx = Math.floor(fx / 16) - 1;
      const topTy = Math.floor(fy / 16);
      const okBehind = isHorizRightPipePair(
        level.tiles[topTy]?.[mouthTx]?.type,
        level.tiles[topTy + 1]?.[mouthTx]?.type
      );
      if (okBehind) return pw;

      const insideTx = Math.floor(fx / 16);
      const okInside = isHorizRightPipePair(
        level.tiles[topTy]?.[insideTx]?.type,
        level.tiles[topTy + 1]?.[insideTx]?.type
      );
      if (okInside && (insideTx + 1) * 16 + fw <= maxPxX) {
        repairedCount++;
        return {
          ...pw,
          from: { ...pw.from, x: (insideTx + 1) * 16 },
        };
      }
    }

    return pw;
  });

  return { warps: repaired, repairedCount };
}

/**
 * Checks whether a stage is a valid connector/bonus subroom that exits cleanly via a return pipe/door warp.
 */
export function hasConnectorExitWarp(level: LevelData, knownHexes?: Set<string>): boolean {
  const warps = level.pipeWarps ?? [];
  if (warps.length === 0) return false;
  return warps.some(pw => {
    const destHex = normalizeHexLevelCode(pw.targetHex || pw.toLevel?.replace(/^hex:/i, ''));
    if (destHex) {
      if (!knownHexes || knownHexes.has(destHex)) return true;
    }
    return Boolean(
      pw.toLevel &&
        (pw.toLevel === KEY_CAVE_PIPE_TARGET ||
          pw.toLevel === '__SURFACE_EXIT__' ||
          pw.toLevel === '__GHOST_OUTSIDE_EXIT__' ||
          pw.toLevel === 'wiki-1-overworld')
    );
  });
}

export function auditLevelConfiguration(
  level: LevelData,
  options?: {
    knownHexes?: Set<string>;
    sourceFile?: string;
  }
): StageAuditResult {
  const defects: MapAuditDefect[] = [];
  const knownHexes = options?.knownHexes;
  const maxPxX = level.width * 16;
  const maxPxY = level.height * 16;

  // 1. Dimensions & tile matrix integrity
  if (!Number.isInteger(level.width) || level.width < 20 || level.width > 720) {
    defects.push({
      severity: 'error',
      code: 'BAD_WIDTH',
      message: `Largura inválida (${level.width} blocos). Intervalo permitido: 20 a 720.`,
      autoFixable: true,
    });
  }
  if (!Number.isInteger(level.height) || level.height !== 15) {
    defects.push({
      severity: 'error',
      code: 'BAD_HEIGHT',
      message: `Altura inválida (${level.height} blocos). Esperado: 15.`,
      autoFixable: true,
    });
  }
  if (!Array.isArray(level.tiles) || level.tiles.length !== level.height) {
    defects.push({
      severity: 'error',
      code: 'TILES_ROWS_MISMATCH',
      message: `Matriz de tiles possui ${level.tiles?.length ?? 0} linhas em vez de ${level.height}.`,
      autoFixable: true,
    });
  } else {
    for (let y = 0; y < level.height; y++) {
      if (!Array.isArray(level.tiles[y]) || level.tiles[y].length !== level.width) {
        defects.push({
          severity: 'error',
          code: 'TILES_COLS_MISMATCH',
          message: `Linha ${y} da matriz de tiles tem ${level.tiles[y]?.length ?? 0} colunas em vez de ${level.width}.`,
          autoFixable: true,
          ty: y,
        });
        break;
      }
    }
  }

  // 2. Core parameters
  if (!Number.isFinite(level.timeLimit) || level.timeLimit < 60 || level.timeLimit > 999) {
    defects.push({
      severity: 'error',
      code: 'BAD_TIME_LIMIT',
      message: `Tempo limite inválido (${level.timeLimit}s). Deve estar entre 60 e 999.`,
      autoFixable: true,
    });
  }
  if (
    level.enemySpeedMultiplier !== undefined &&
    (!Number.isFinite(level.enemySpeedMultiplier) ||
      level.enemySpeedMultiplier < 0.5 ||
      level.enemySpeedMultiplier > 3)
  ) {
    defects.push({
      severity: 'warning',
      code: 'BAD_SPEED_MULTIPLIER',
      message: `Velocidade de inimigos fora do padrão (${level.enemySpeedMultiplier}x). Esperado: 0.5 a 3.0.`,
      autoFixable: true,
    });
  }
  if (level.bgColor && !HEX_COLOR_FLEX_RE.test(level.bgColor)) {
    defects.push({
      severity: 'warning',
      code: 'BAD_BG_COLOR',
      message: `Cor de fundo inválida ("${level.bgColor}").`,
      autoFixable: true,
    });
  } else if (level.bgColor && !HEX_COLOR_RE.test(level.bgColor)) {
    defects.push({
      severity: 'info',
      code: 'NON_CANONICAL_BG_COLOR',
      message: `Cor de fundo "${level.bgColor}" usa formato curto; recomendado #RRGGBB.`,
      autoFixable: true,
    });
  }

  // 3. Mario Start
  const sx = level.marioStart?.x;
  const sy = level.marioStart?.y;
  if (
    typeof sx !== 'number' ||
    typeof sy !== 'number' ||
    !Number.isFinite(sx) ||
    !Number.isFinite(sy) ||
    sx < 0 ||
    sx >= maxPxX ||
    sy < 0 ||
    sy >= maxPxY
  ) {
    defects.push({
      severity: 'error',
      code: 'BAD_MARIO_START',
      message: `Posição inicial de Mário inválida (${sx}, ${sy}).`,
      autoFixable: true,
    });
  } else {
    const startTx = Math.max(0, Math.min(level.width - 1, Math.floor(sx / 16)));
    const startTy = Math.max(0, Math.min(level.height - 1, Math.floor(sy / 16)));
    const startTile = level.tiles[startTy]?.[startTx];
    if (level.entryType !== 'pipe' && startTile && SOLID_SPAWN_TILES.has(startTile.type) && !startTile.invisible) {
      defects.push({
        severity: 'error',
        code: 'SPAWN_BLOCKED',
        message: `Início (Mário) está dentro de bloco sólido (${startTile.type}) em (${startTx}, ${startTy}).`,
        autoFixable: true,
        tx: startTx,
        ty: startTy,
      });
    } else if (level.entryType !== 'pipe' && !level.isWaterLevel && level.theme !== 'underwater') {
      let hasFloor = false;
      for (let y = startTy + 1; y < level.height; y++) {
        const t = level.tiles[y]?.[startTx];
        if (t && SOLID_SPAWN_TILES.has(t.type)) {
          hasFloor = true;
          break;
        }
      }
      if (!hasFloor) {
        defects.push({
          severity: 'warning',
          code: 'SPAWN_OVER_PIT',
          message: `Início (Mário) em (${startTx}, ${startTy}) sem chão sólido logo abaixo.`,
          autoFixable: false,
          tx: startTx,
          ty: startTy,
        });
      }
    }
  }

  // 4. Flag / Castle bounds
  if (
    Number.isFinite(level.flagX) &&
    level.flagX > 0 &&
    level.flagX < 999000 &&
    level.flagX > maxPxX + 32
  ) {
    defects.push({
      severity: 'error',
      code: 'BAD_FLAG_X',
      message: `Poste/Bandeira fora dos limites do mapa (flagX=${level.flagX}, largura=${maxPxX}px).`,
      autoFixable: true,
    });
  }
  if (
    Number.isFinite(level.castleX) &&
    level.castleX > 0 &&
    level.castleX < 999000 &&
    level.castleX > maxPxX + 128
  ) {
    defects.push({
      severity: 'warning',
      code: 'BAD_CASTLE_X',
      message: `Castelo fora dos limites do mapa (castleX=${level.castleX}, largura=${maxPxX}px).`,
      autoFixable: true,
    });
  }

  // 5. Entities out of bounds
  const outEnemies = (level.enemies ?? []).filter(
    e => !Number.isFinite(e.x) || !Number.isFinite(e.y) || e.x < 0 || e.x > maxPxX + 32 || e.y < -64 || e.y > maxPxY + 64
  );
  if (outEnemies.length > 0) {
    defects.push({
      severity: 'warning',
      code: 'OUT_OF_BOUNDS_ENEMIES',
      message: `${outEnemies.length} inimigo(s) fora dos limites da fase.`,
      autoFixable: true,
    });
  }
  const outCoins = (level.coins ?? []).filter(
    c => !Number.isFinite(c.x) || !Number.isFinite(c.y) || c.x < 0 || c.x > maxPxX + 16 || c.y < -16 || c.y > maxPxY + 16
  );
  if (outCoins.length > 0) {
    defects.push({
      severity: 'warning',
      code: 'OUT_OF_BOUNDS_COINS',
      message: `${outCoins.length} moeda(s) fora dos limites da fase.`,
      autoFixable: true,
    });
  }

  // 6. Pipe warps & hitbox alignment
  for (const pw of level.pipeWarps ?? []) {
    const wTx = Math.max(0, Math.min(level.width - 1, Math.floor(pw.from.x / 16)));
    const wTy = Math.max(0, Math.min(level.height - 1, Math.floor(pw.from.y / 16)));
    if (!pw.toLevel?.trim() && !pw.targetHex?.trim()) {
      defects.push({
        severity: 'error',
        code: 'WARP_NO_DEST',
        message: `Cano/Porta Warp em (${wTx}, ${wTy}) sem destino definido.`,
        autoFixable: false,
        tx: wTx,
        ty: wTy,
      });
    } else if (pw.targetHex && knownHexes) {
      const normalized = normalizeHexLevelCode(pw.targetHex);
      if (normalized && !knownHexes.has(normalized)) {
        defects.push({
          severity: 'warning',
          code: 'WARP_UNKNOWN_HEX',
          message: `Warp em (${wTx}, ${wTy}) aponta para HEX "${normalized}" desconhecido.`,
          autoFixable: false,
          tx: wTx,
          ty: wTy,
        });
      }
    }

    if (
      pw.from.x < 0 ||
      pw.from.y < 0 ||
      pw.from.x + pw.from.width > maxPxX ||
      pw.from.y + pw.from.height > maxPxY
    ) {
      defects.push({
        severity: 'error',
        code: 'WARP_OUT_OF_BOUNDS',
        message: `Hitbox de Warp em (${wTx}, ${wTy}) ultrapassa os limites do mapa.`,
        autoFixable: true,
        tx: wTx,
        ty: wTy,
      });
    }

    if (pw.type === 'down') {
      const lipTx = Math.floor(pw.from.x / 16);
      const lipTyBelow = Math.floor((pw.from.y + pw.from.height) / 16);
      const okBelow = isVerticalPipeTopPair(
        level.tiles[lipTyBelow]?.[lipTx]?.type,
        level.tiles[lipTyBelow]?.[lipTx + 1]?.type
      );
      if (!okBelow) {
        const lipTyInside = Math.floor(pw.from.y / 16);
        const okInside = isVerticalPipeTopPair(
          level.tiles[lipTyInside]?.[lipTx]?.type,
          level.tiles[lipTyInside]?.[lipTx + 1]?.type
        );
        if (okInside) {
          defects.push({
            severity: 'error',
            code: 'WARP_HITBOX_OFFSET',
            message: `Warp vertical em (${lipTx}, ${lipTyInside}) está 1 bloco baixo (sobre a boca do cano em vez de acima).`,
            autoFixable: true,
            tx: lipTx,
            ty: lipTyInside,
          });
        } else {
          defects.push({
            severity: 'warning',
            code: 'WARP_NO_PIPE_TILE',
            message: `Warp vertical em (${wTx}, ${wTy}) sem par pipe_top correspondente abaixo.`,
            autoFixable: false,
            tx: wTx,
            ty: wTy,
          });
        }
      }
    } else if (pw.type === 'right') {
      const mouthTx = Math.floor((pw.from.x + pw.from.width) / 16);
      const topTy = Math.floor(pw.from.y / 16);
      const okAhead = isHorizLeftPipePair(
        level.tiles[topTy]?.[mouthTx]?.type,
        level.tiles[topTy + 1]?.[mouthTx]?.type
      );
      if (!okAhead) {
        const insideTx = Math.floor(pw.from.x / 16);
        const okInside = isHorizLeftPipePair(
          level.tiles[topTy]?.[insideTx]?.type,
          level.tiles[topTy + 1]?.[insideTx]?.type
        );
        if (okInside) {
          defects.push({
            severity: 'error',
            code: 'WARP_HITBOX_OFFSET',
            message: `Warp horizontal (dir) em (${insideTx}, ${topTy}) está deslocado 1 bloco sobre o cano.`,
            autoFixable: true,
            tx: insideTx,
            ty: topTy,
          });
        }
      }
    } else if (pw.type === 'left') {
      const mouthTx = Math.floor(pw.from.x / 16) - 1;
      const topTy = Math.floor(pw.from.y / 16);
      const okBehind = isHorizRightPipePair(
        level.tiles[topTy]?.[mouthTx]?.type,
        level.tiles[topTy + 1]?.[mouthTx]?.type
      );
      if (!okBehind) {
        const insideTx = Math.floor(pw.from.x / 16);
        const okInside = isHorizRightPipePair(
          level.tiles[topTy]?.[insideTx]?.type,
          level.tiles[topTy + 1]?.[insideTx]?.type
        );
        if (okInside) {
          defects.push({
            severity: 'error',
            code: 'WARP_HITBOX_OFFSET',
            message: `Warp horizontal (esq) em (${insideTx}, ${topTy}) está deslocado 1 bloco sobre o cano.`,
            autoFixable: true,
            tx: insideTx,
            ty: topTy,
          });
        }
      }
    } else if (pw.type === 'door') {
      const dTx = Math.floor(pw.from.x / 16);
      const dTy = Math.floor(pw.from.y / 16);
      if (!isGhostDoorPair(level.tiles[dTy]?.[dTx]?.type, level.tiles[dTy + 1]?.[dTx]?.type)) {
        defects.push({
          severity: 'warning',
          code: 'DOOR_NO_TILE',
          message: `Porta Fantasma Warp em (${dTx}, ${dTy}) sem tiles ghost_door correspondentes.`,
          autoFixable: false,
          tx: dTx,
          ty: dTy,
        });
      }
    }
  }

  // 7. Goal / Connector exit check
  if (!hasValidStageGoal(level)) {
    if (hasConnectorExitWarp(level, knownHexes)) {
      defects.push({
        severity: 'info',
        code: 'CONNECTOR_STAGE_EXIT',
        message: 'Subsala conectora: conclui/retorna via cano/porta Warp válido.',
        autoFixable: false,
      });
    } else {
      defects.push({
        severity: 'error',
        code: 'NO_GOAL',
        message: 'Fase sem objetivo final (Poste SMW, Machado de Castelo, Switch [!], Fechadura ou Warp de saída).',
        autoFixable: false,
        tx: Math.max(0, level.width - 8),
        ty: 11,
      });
    }
  }

  const errorsCount = defects.filter(d => d.severity === 'error').length;
  const warningsCount = defects.filter(d => d.severity === 'warning').length;
  const infoCount = defects.filter(d => d.severity === 'info').length;

  return {
    id: level.id,
    name: level.name,
    hexId: level.hexId,
    sourceFile: options?.sourceFile,
    theme: level.theme,
    width: level.width,
    height: level.height,
    pipeWarpsCount: level.pipeWarps?.length ?? 0,
    errorsCount,
    warningsCount,
    infoCount,
    status: errorsCount > 0 ? 'error' : warningsCount > 0 ? 'warning' : 'ok',
    defects,
  };
}

/**
 * Safely fixes common configuration defects inside a LevelData copy without altering layout intent.
 */
export function repairLevelConfigurationDefects(input: LevelData): {
  level: LevelData;
  fixesApplied: string[];
} {
  const fixesApplied: string[] = [];
  const nextWidth = Math.max(20, Math.min(720, Math.round(Number.isFinite(input.width) ? input.width : 40)));
  const nextHeight = 15;
  if (nextWidth !== input.width) fixesApplied.push(`Largura ajustada (${input.width} → ${nextWidth})`);
  if (nextHeight !== input.height) fixesApplied.push(`Altura ajustada (${input.height} → 15)`);

  const nextTiles = Array.from({ length: nextHeight }, (_, y) => {
    const srcRow = Array.isArray(input.tiles?.[y]) ? input.tiles[y] : [];
    return Array.from({ length: nextWidth }, (_, x) => srcRow[x] ?? null);
  });
  if (
    !Array.isArray(input.tiles) ||
    input.tiles.length !== nextHeight ||
    input.tiles.some(r => !Array.isArray(r) || r.length !== nextWidth)
  ) {
    fixesApplied.push(`Matriz de tiles normalizada para ${nextWidth}×${nextHeight}`);
  }

  const maxPxX = nextWidth * 16;
  const maxPxY = nextHeight * 16;

  let timeLimit = Number.isFinite(input.timeLimit) ? Math.round(input.timeLimit) : 400;
  if (timeLimit < 60 || timeLimit > 999) {
    const prev = timeLimit;
    timeLimit = Math.max(60, Math.min(999, timeLimit));
    fixesApplied.push(`Tempo limite ajustado (${prev}s → ${timeLimit}s)`);
  }

  let enemySpeedMultiplier = input.enemySpeedMultiplier;
  if (
    enemySpeedMultiplier !== undefined &&
    (!Number.isFinite(enemySpeedMultiplier) || enemySpeedMultiplier < 0.5 || enemySpeedMultiplier > 3)
  ) {
    const prev = enemySpeedMultiplier;
    enemySpeedMultiplier = Math.max(0.5, Math.min(3, Number.isFinite(enemySpeedMultiplier) ? enemySpeedMultiplier : 1));
    fixesApplied.push(`Velocidade de inimigos ajustada (${prev} → ${enemySpeedMultiplier})`);
  }

  let bgColor = input.bgColor;
  if (!bgColor || !HEX_COLOR_RE.test(bgColor)) {
    const fallback = THEME_DEFAULT_BG[input.theme] || '#5c94fc';
    if (bgColor && /^#([0-9a-fA-F]{3})$/.test(bgColor)) {
      const r = bgColor[1];
      const g = bgColor[2];
      const b = bgColor[3];
      bgColor = `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
      fixesApplied.push(`Cor de fundo expandida para ${bgColor}`);
    } else {
      bgColor = fallback;
      fixesApplied.push(`Cor de fundo restaurada para ${fallback}`);
    }
  }

  let marioX = Number.isFinite(input.marioStart?.x) ? input.marioStart.x : 48;
  let marioY = Number.isFinite(input.marioStart?.y) ? input.marioStart.y : 192;
  if (marioX < 0 || marioX >= maxPxX || marioY < 0 || marioY >= maxPxY) {
    marioX = Math.max(16, Math.min(maxPxX - 32, marioX));
    marioY = Math.max(16, Math.min(maxPxY - 32, marioY));
    fixesApplied.push(`Início (Mário) reposicionado dentro dos limites (${marioX}, ${marioY})`);
  }
  const startTx = Math.max(0, Math.min(nextWidth - 1, Math.floor(marioX / 16)));
  const startTy = Math.max(0, Math.min(nextHeight - 1, Math.floor(marioY / 16)));
  if (
    input.entryType !== 'pipe' &&
    nextTiles[startTy]?.[startTx] &&
    SOLID_SPAWN_TILES.has(nextTiles[startTy][startTx]!.type) &&
    !nextTiles[startTy][startTx]!.invisible
  ) {
    nextTiles[startTy][startTx] = null;
    if (startTy > 0 && nextTiles[startTy - 1]?.[startTx] && SOLID_SPAWN_TILES.has(nextTiles[startTy - 1][startTx]!.type)) {
      nextTiles[startTy - 1][startTx] = null;
    }
    fixesApplied.push(`Bloco sólido liberado no início (Mário) em (${startTx}, ${startTy})`);
  }

  let flagX = input.flagX;
  if (Number.isFinite(flagX) && flagX > 0 && flagX < 999000 && flagX > maxPxX + 32) {
    flagX = Math.max(64, maxPxX - 96);
    fixesApplied.push(`flagX ajustado para ${flagX}px`);
  }

  let castleX = input.castleX;
  if (Number.isFinite(castleX) && castleX > 0 && castleX < 999000 && castleX > maxPxX + 128) {
    castleX = Math.max(64, maxPxX - 64);
    fixesApplied.push(`castleX ajustado para ${castleX}px`);
  }

  const enemies = (input.enemies ?? []).filter(
    e => Number.isFinite(e.x) && Number.isFinite(e.y) && e.x >= 0 && e.x <= maxPxX + 32 && e.y >= -64 && e.y <= maxPxY + 64
  );
  if (enemies.length !== (input.enemies ?? []).length) {
    fixesApplied.push(`${(input.enemies ?? []).length - enemies.length} inimigo(s) fora do mapa removido(s)`);
  }

  const coins = (input.coins ?? []).filter(
    c => Number.isFinite(c.x) && Number.isFinite(c.y) && c.x >= 0 && c.x <= maxPxX + 16 && c.y >= -16 && c.y <= maxPxY + 16
  );
  if (coins.length !== (input.coins ?? []).length) {
    fixesApplied.push(`${(input.coins ?? []).length - coins.length} moeda(s) fora do mapa removida(s)`);
  }

  const pipeAlign = repairPipeWarpHitboxesInLevel({
    tiles: nextTiles,
    width: nextWidth,
    height: nextHeight,
    pipeWarps: input.pipeWarps,
  });
  if (pipeAlign.repairedCount > 0) {
    fixesApplied.push(`${pipeAlign.repairedCount} hitbox(es) de Cano Warp realinhada(s) com a abertura do cano`);
  }

  const boundedWarps = pipeAlign.warps.map(pw => {
    const w = Math.max(8, Math.min(48, pw.from.width));
    const h = Math.max(8, Math.min(80, pw.from.height));
    const x = Math.max(0, Math.min(maxPxX - w, pw.from.x));
    const y = Math.max(0, Math.min(maxPxY - h, pw.from.y));
    if (x !== pw.from.x || y !== pw.from.y || w !== pw.from.width || h !== pw.from.height) {
      fixesApplied.push(`Hitbox de Warp ajustada aos limites do mapa (${x}, ${y})`);
      return { ...pw, from: { x, y, width: w, height: h } };
    }
    return pw;
  });

  return {
    level: {
      ...input,
      width: nextWidth,
      height: nextHeight,
      tiles: nextTiles,
      timeLimit,
      enemySpeedMultiplier,
      bgColor,
      marioStart: { x: marioX, y: marioY },
      flagX,
      castleX,
      enemies,
      coins,
      pipeWarps: boundedWarps.length > 0 ? boundedWarps : undefined,
    },
    fixesApplied,
  };
}

export function auditWorldMapPack(
  pack: SmwWorldMapJson,
  knownHexes?: Set<string>
): WorldIslandAuditResult[] {
  const worldIds = new Set(pack.islands.map(i => i.id));
  return pack.islands.map(island => {
    const defects: MapAuditDefect[] = [];
    const nodeIds = new Set<string>();
    for (const node of island.nodes) {
      if (nodeIds.has(node.id)) {
        defects.push({
          severity: 'error',
          code: 'DUPLICATE_NODE_ID',
          message: `Nó duplicado "${node.id}".`,
          autoFixable: false,
          targetId: node.id,
        });
      }
      nodeIds.add(node.id);
    }

    if (island.worldType === 'main' && island.subworldId && !worldIds.has(island.subworldId)) {
      defects.push({
        severity: 'error',
        code: 'MISSING_SUBWORLD',
        message: `Submundo referenciado "${island.subworldId}" não existe.`,
        autoFixable: false,
        targetId: island.subworldId,
      });
    }
    if (island.worldType === 'subworld' && island.parentWorldId && !worldIds.has(island.parentWorldId)) {
      defects.push({
        severity: 'error',
        code: 'MISSING_PARENT_WORLD',
        message: `Mundo pai referenciado "${island.parentWorldId}" não existe.`,
        autoFixable: false,
        targetId: island.parentWorldId,
      });
    }

    if (island.nodes.length > 64) {
      defects.push({
        severity: 'error',
        code: 'TOO_MANY_NODES',
        message: `Mundo possui ${island.nodes.length} nós (limite Firestore: 64).`,
        autoFixable: false,
      });
    }
    if (island.paths.length > 128) {
      defects.push({
        severity: 'error',
        code: 'TOO_MANY_PATHS',
        message: `Mundo possui ${island.paths.length} estradas (limite Firestore: 128).`,
        autoFixable: false,
      });
    }
    if ((island.decorations?.length ?? 0) > 128) {
      defects.push({
        severity: 'warning',
        code: 'TOO_MANY_DECORATIONS',
        message: `Mundo possui ${island.decorations?.length ?? 0} decorações (limite Firestore: 128).`,
        autoFixable: false,
      });
    }

    for (const node of island.nodes) {
      if (
        !Number.isFinite(node.mapX) ||
        !Number.isFinite(node.mapY) ||
        node.mapX < 0 ||
        node.mapX > 100 ||
        node.mapY < 0 ||
        node.mapY > 100
      ) {
        defects.push({
          severity: 'error',
          code: 'NODE_OUT_OF_BOUNDS',
          message: `Nó "${node.id}" fora dos limites do tabuleiro (${node.mapX}%, ${node.mapY}%).`,
          autoFixable: false,
          targetId: node.id,
        });
      }
      if (node.targetIslandId && !worldIds.has(node.targetIslandId)) {
        defects.push({
          severity: 'error',
          code: 'PORTAL_TARGET_MISSING',
          message: `Portal "${node.id}" aponta para mundo inexistente "${node.targetIslandId}".`,
          autoFixable: false,
          targetId: node.id,
        });
      } else if (node.targetIslandId && node.targetNodeId) {
        const destIsland = pack.islands.find(i => i.id === node.targetIslandId);
        if (destIsland && !destIsland.nodes.some(dn => dn.id === node.targetNodeId)) {
          defects.push({
            severity: 'error',
            code: 'PORTAL_TARGET_NODE_MISSING',
            message: `Portal "${node.id}" aponta para nó inexistente "${node.targetNodeId}" em "${node.targetIslandId}".`,
            autoFixable: false,
            targetId: node.id,
          });
        }
      }
      if (node.hexId && knownHexes) {
        const normalized = normalizeHexLevelCode(node.hexId);
        if (normalized && !knownHexes.has(normalized)) {
          defects.push({
            severity: 'warning',
            code: 'NODE_UNKNOWN_HEX',
            message: `Nó "${node.id}" aponta para HEX "${normalized}" ausente.`,
            autoFixable: false,
            targetId: node.id,
          });
        }
      }
    }

    for (const pathSeg of island.paths) {
      if (!nodeIds.has(pathSeg.fromId) || !nodeIds.has(pathSeg.toId)) {
        defects.push({
          severity: 'error',
          code: 'BROKEN_PATH',
          message: `Estrada referencia nó inexistente (${pathSeg.fromId} → ${pathSeg.toId}).`,
          autoFixable: false,
        });
      }
    }

    if (island.nodes.length > 1) {
      const adj = new Map<string, Set<string>>();
      for (const n of island.nodes) adj.set(n.id, new Set());
      for (const p of island.paths) {
        adj.get(p.fromId)?.add(p.toId);
        adj.get(p.toId)?.add(p.fromId);
      }
      const visited = new Set<string>([island.nodes[0].id]);
      const queue = [island.nodes[0].id];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const nxt of adj.get(cur) ?? []) {
          if (!visited.has(nxt)) {
            visited.add(nxt);
            queue.push(nxt);
          }
        }
      }
      const unreachable = island.nodes.filter(n => !visited.has(n.id));
      if (unreachable.length > 0) {
        defects.push({
          severity: 'warning',
          code: 'UNREACHABLE_NODES',
          message: `Nós sem conexão por estrada: ${unreachable.map(n => n.id).join(', ')}.`,
          autoFixable: false,
        });
      }
    }

    const errorsCount = defects.filter(d => d.severity === 'error').length;
    const warningsCount = defects.filter(d => d.severity === 'warning').length;
    return {
      islandId: island.id,
      name: island.name,
      worldType: island.worldType === 'subworld' ? 'subworld' : 'main',
      nodesCount: island.nodes.length,
      pathsCount: island.paths.length,
      decorationsCount: island.decorations?.length ?? 0,
      errorsCount,
      warningsCount,
      status: errorsCount > 0 ? 'error' : warningsCount > 0 ? 'warning' : 'ok',
      defects,
    };
  });
}

export function auditAllGameMaps(
  hexEntries: readonly HexLevelCatalogItem[],
  worldPack: SmwWorldMapJson
): EcosystemMapAuditReport {
  const knownHexes = new Set(hexEntries.map(h => h.hexId.toUpperCase()));
  const stageResults: StageAuditResult[] = [];
  for (const entry of hexEntries) {
    try {
      const lvl = entry.loadLevel();
      stageResults.push(
        auditLevelConfiguration(lvl, {
          knownHexes,
          sourceFile: entry.sourceFile,
        })
      );
    } catch (err) {
      stageResults.push({
        id: entry.key,
        name: entry.label,
        hexId: entry.hexId,
        sourceFile: entry.sourceFile,
        theme: 'unknown',
        width: 0,
        height: 0,
        pipeWarpsCount: 0,
        errorsCount: 1,
        warningsCount: 0,
        infoCount: 0,
        status: 'error',
        defects: [
          {
            severity: 'error',
            code: 'LOAD_FAILURE',
            message: err instanceof Error ? err.message : 'Falha ao carregar JSON do mapa.',
            autoFixable: false,
          },
        ],
      });
    }
  }

  const islandResults = auditWorldMapPack(worldPack, knownHexes);

  const stagesOk = stageResults.filter(s => s.status === 'ok').length;
  const stagesWithWarnings = stageResults.filter(s => s.status === 'warning').length;
  const stagesWithErrors = stageResults.filter(s => s.status === 'error').length;

  const islandsOk = islandResults.filter(i => i.status === 'ok').length;
  const islandsWithWarnings = islandResults.filter(i => i.status === 'warning').length;
  const islandsWithErrors = islandResults.filter(i => i.status === 'error').length;

  const totalErrors =
    stageResults.reduce((acc, s) => acc + s.errorsCount, 0) +
    islandResults.reduce((acc, i) => acc + i.errorsCount, 0);
  const totalWarnings =
    stageResults.reduce((acc, s) => acc + s.warningsCount, 0) +
    islandResults.reduce((acc, i) => acc + i.warningsCount, 0);
  const autoFixableCount = stageResults.reduce(
    (acc, s) => acc + s.defects.filter(d => d.autoFixable).length,
    0
  );

  return {
    checkedAtIso: new Date().toISOString(),
    stagesChecked: stageResults.length,
    stagesOk,
    stagesWithWarnings,
    stagesWithErrors,
    islandsChecked: islandResults.length,
    islandsOk,
    islandsWithWarnings,
    islandsWithErrors,
    totalErrors,
    totalWarnings,
    autoFixableCount,
    stageResults,
    islandResults,
  };
}
