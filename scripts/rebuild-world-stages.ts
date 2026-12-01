/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import path from 'node:path';
import type {
  BlockTile,
  EnemyType,
  ItemContent,
  LevelData,
  LevelTheme,
  TileType,
} from '../src/game/types.ts';
import {
  createBlankCustomLevel,
  hasValidStageGoal,
  isSmwExclamTileType,
  sanitizeMessageBlockText,
} from '../src/game/levels.ts';

function placePipe(
  tiles: (BlockTile | null)[][],
  tx: number,
  groundTopRow: number,
  height: number
) {
  for (let i = 0; i < height; i++) {
    const ty = groundTopRow - i;
    if (ty < 0 || ty >= tiles.length) continue;
    const isTop = i === height - 1;
    if (tiles[ty][tx] !== undefined) {
      tiles[ty][tx] = {
        type: isTop ? 'pipe_top_left' : 'pipe_body_left',
        content: 'none',
        bumpOffset: 0,
        bumpVel: 0,
      };
    }
    if (tiles[ty][tx + 1] !== undefined) {
      tiles[ty][tx + 1] = {
        type: isTop ? 'pipe_top_right' : 'pipe_body_right',
        content: 'none',
        bumpOffset: 0,
        bumpVel: 0,
      };
    }
  }
}

const WORLD_LEVELS_DIR = path.resolve(process.cwd(), 'src/game/worldLevels');
const WORLD_MAP_PATH = path.join(WORLD_LEVELS_DIR, 'world-map.json');

interface RawWorldMapNode {
  id: string;
  code: string;
  title: string;
  theme: LevelTheme;
  nodeKind?: string;
  stageKey?: string;
  hexId?: string;
  isCastle?: boolean;
  bossName?: string;
  subtitle?: string;
}

interface RawWorldMapIsland {
  id: string;
  number: number;
  name: string;
  nodes: RawWorldMapNode[];
}

interface RawWorldMap {
  islands: RawWorldMapIsland[];
}

interface PaletteConfig {
  topTile: TileType;
  subTile: TileType;
  platformTile: TileType;
  accentTile: TileType;
  bridgeTile: TileType;
  useLavaPits: boolean;
  isUnderwater: boolean;
  lowGravity: boolean;
  isCaveCeiling: boolean;
}

function getPaletteForTheme(theme: LevelTheme): PaletteConfig {
  switch (theme) {
    case 'underground':
      return {
        topTile: 'underground_ground',
        subTile: 'underground_brick',
        platformTile: 'underground_brick',
        accentTile: 'hard_block',
        bridgeTile: 'wood_plank',
        useLavaPits: false,
        isUnderwater: false,
        lowGravity: false,
        isCaveCeiling: true,
      };
    case 'underwater':
      return {
        topTile: 'sea_ground',
        subTile: 'sea_ground',
        platformTile: 'coral',
        accentTile: 'coral',
        bridgeTile: 'coral',
        useLavaPits: false,
        isUnderwater: true,
        lowGravity: false,
        isCaveCeiling: false,
      };
    case 'ghost_house':
      return {
        topTile: 'ghost_floor',
        subTile: 'ghost_brick',
        platformTile: 'ghost_brick',
        accentTile: 'wood_plank',
        bridgeTile: 'wood_plank',
        useLavaPits: false,
        isUnderwater: false,
        lowGravity: false,
        isCaveCeiling: true,
      };
    case 'castle':
      return {
        topTile: 'castle_brick',
        subTile: 'castle_stone',
        platformTile: 'castle_stone',
        accentTile: 'hard_block',
        bridgeTile: 'bridge',
        useLavaPits: true,
        isUnderwater: false,
        lowGravity: false,
        isCaveCeiling: true,
      };
    case 'desert':
      return {
        topTile: 'sand_ground',
        subTile: 'sandstone_brick',
        platformTile: 'sandstone_brick',
        accentTile: 'hard_block',
        bridgeTile: 'wood_plank',
        useLavaPits: false,
        isUnderwater: false,
        lowGravity: false,
        isCaveCeiling: false,
      };
    case 'snow':
      return {
        topTile: 'snow_ground',
        subTile: 'ice_block',
        platformTile: 'ice_block',
        accentTile: 'snow_ground',
        bridgeTile: 'wood_plank',
        useLavaPits: false,
        isUnderwater: false,
        lowGravity: false,
        isCaveCeiling: false,
      };
    case 'sky':
      return {
        topTile: 'cloud_block',
        subTile: 'cloud_block',
        platformTile: 'note_block',
        accentTile: 'cloud_block',
        bridgeTile: 'cloud_block',
        useLavaPits: false,
        isUnderwater: false,
        lowGravity: true,
        isCaveCeiling: false,
      };
    case 'forest':
      return {
        topTile: 'grass_ground',
        subTile: 'dirt',
        platformTile: 'wood_plank',
        accentTile: 'moss_stone',
        bridgeTile: 'bridge',
        useLavaPits: false,
        isUnderwater: false,
        lowGravity: false,
        isCaveCeiling: false,
      };
    case 'volcano':
      return {
        topTile: 'obsidian_brick',
        subTile: 'obsidian_brick',
        platformTile: 'moss_stone',
        accentTile: 'hard_block',
        bridgeTile: 'bridge',
        useLavaPits: true,
        isUnderwater: false,
        lowGravity: false,
        isCaveCeiling: false,
      };
    case 'night':
      return {
        topTile: 'grass_ground',
        subTile: 'dirt',
        platformTile: 'hard_block',
        accentTile: 'brick',
        bridgeTile: 'wood_plank',
        useLavaPits: false,
        isUnderwater: false,
        lowGravity: false,
        isCaveCeiling: false,
      };
    case 'sunset':
      return {
        topTile: 'grass_ground',
        subTile: 'dirt',
        platformTile: 'wood_plank',
        accentTile: 'brick',
        bridgeTile: 'bridge',
        useLavaPits: false,
        isUnderwater: false,
        lowGravity: false,
        isCaveCeiling: false,
      };
    case 'star_world':
      return {
        topTile: 'cloud_block',
        subTile: 'cloud_block',
        platformTile: 'note_block',
        accentTile: 'bonus_block',
        bridgeTile: 'cloud_block',
        useLavaPits: false,
        isUnderwater: false,
        lowGravity: true,
        isCaveCeiling: false,
      };
    case 'overworld':
    default:
      return {
        topTile: 'grass_ground',
        subTile: 'dirt',
        platformTile: 'brick',
        accentTile: 'hard_block',
        bridgeTile: 'bridge',
        useLavaPits: false,
        isUnderwater: false,
        lowGravity: false,
        isCaveCeiling: false,
      };
  }
}

function getExclamContent(type: TileType): ItemContent {
  switch (type) {
    case 'exclam_green':
      return 'feather';
    case 'exclam_red':
      return 'fireflower';
    case 'exclam_pink':
      return 'femboy';
    case 'exclam_blue':
      return 'leaf';
    case 'exclam_yellow':
    default:
      return 'mushroom';
  }
}

type ModuleKind =
  | 'rolling_terraces'
  | 'canopy_dual_route'
  | 'turn_block_skybridge'
  | 'moving_gorge'
  | 'pyramid_zig_zag'
  | 'pipe_garden'
  | 'note_bounce_tower'
  | 'pit_bridge_gauntlet'
  | 'stalactite_tunnel'
  | 'subterranean_chasm_bridge'
  | 'crystal_vault_maze'
  | 'thwomp_corridor'
  | 'pipe_foundry'
  | 'coral_pillars'
  | 'sunken_wreck_hull'
  | 'abyssal_trench'
  | 'kelp_slalom'
  | 'haunted_gallery'
  | 'phantom_elevator_hall'
  | 'library_stacks'
  | 'boo_courtyard'
  | 'lava_moat_bridges'
  | 'fortress_crushers'
  | 'magma_stair_climb'
  | 'twin_rampart_catwalk'
  | 'lava_platform_gauntlet';

const MODULES_BY_THEME: Record<LevelTheme, ModuleKind[]> = {
  overworld: ['rolling_terraces', 'pipe_garden', 'turn_block_skybridge', 'moving_gorge', 'canopy_dual_route', 'note_bounce_tower', 'pit_bridge_gauntlet'],
  desert: ['pyramid_zig_zag', 'pit_bridge_gauntlet', 'moving_gorge', 'turn_block_skybridge', 'pipe_garden', 'rolling_terraces'],
  snow: ['rolling_terraces', 'moving_gorge', 'turn_block_skybridge', 'pyramid_zig_zag', 'note_bounce_tower', 'pit_bridge_gauntlet'],
  sky: ['note_bounce_tower', 'moving_gorge', 'turn_block_skybridge', 'canopy_dual_route', 'pit_bridge_gauntlet'],
  forest: ['canopy_dual_route', 'pipe_garden', 'rolling_terraces', 'turn_block_skybridge', 'moving_gorge', 'pit_bridge_gauntlet'],
  night: ['rolling_terraces', 'turn_block_skybridge', 'thwomp_corridor', 'moving_gorge', 'pipe_garden', 'note_bounce_tower'],
  sunset: ['pit_bridge_gauntlet', 'pyramid_zig_zag', 'canopy_dual_route', 'moving_gorge', 'note_bounce_tower', 'turn_block_skybridge'],
  star_world: ['note_bounce_tower', 'turn_block_skybridge', 'moving_gorge', 'canopy_dual_route', 'pyramid_zig_zag'],
  underground: ['stalactite_tunnel', 'subterranean_chasm_bridge', 'crystal_vault_maze', 'thwomp_corridor', 'pipe_foundry', 'turn_block_skybridge'],
  underwater: ['coral_pillars', 'sunken_wreck_hull', 'abyssal_trench', 'kelp_slalom', 'pipe_garden'],
  ghost_house: ['haunted_gallery', 'phantom_elevator_hall', 'library_stacks', 'boo_courtyard', 'turn_block_skybridge'],
  volcano: ['lava_moat_bridges', 'magma_stair_climb', 'lava_platform_gauntlet', 'twin_rampart_catwalk', 'fortress_crushers'],
  castle: ['lava_moat_bridges', 'fortress_crushers', 'magma_stair_climb', 'twin_rampart_catwalk', 'lava_platform_gauntlet'],
};

interface StageBuildCtx {
  level: LevelData;
  pal: PaletteConfig;
  exclams: TileType[];
  exclamCursor: number;
  enemyPool: EnemyType[];
  enemyCursor: number;
  variant: number;
  setTile: (tx: number, ty: number, type: TileType, content?: ItemContent, extra?: Partial<BlockTile>) => void;
  clearGround: (x1: number, x2: number, lava?: boolean) => void;
  fillGround: (x1: number, x2: number, topRow?: number, topTile?: TileType, subTile?: TileType) => void;
  addRow: (x1: number, x2: number, y: number, type: TileType, content?: ItemContent) => void;
  addCoinArc: (xStart: number, yBase: number, count: number, peak?: number) => void;
  nextExclam: () => TileType;
  nextEnemy: (preferred?: EnemyType[]) => EnemyType;
  spawnGroundEnemy: (tx: number, topTileY: number, preferred?: EnemyType[]) => void;
  spawnAirOrWaterEnemy: (tx: number, ty: number, preferred?: EnemyType[]) => void;
}

function makeBuildCtx(
  level: LevelData,
  pal: PaletteConfig,
  exclams: TileType[],
  enemyPool: EnemyType[],
  variant: number
): StageBuildCtx {
  const setTile = (
    tx: number,
    ty: number,
    type: TileType,
    content: ItemContent = 'none',
    extra?: Partial<BlockTile>
  ) => {
    if (tx < 0 || tx >= level.width || ty < 0 || ty >= level.height) return;
    level.tiles[ty][tx] = {
      type,
      content,
      bumpOffset: 0,
      bumpVel: 0,
      ...(extra || {}),
    };
  };

  const clearGround = (x1: number, x2: number, lava = pal.useLavaPits) => {
    for (let x = Math.max(0, x1); x <= Math.min(level.width - 1, x2); x++) {
      if (lava) {
        setTile(x, 13, 'lava');
        setTile(x, 14, 'lava');
      } else {
        level.tiles[13][x] = null;
        level.tiles[14][x] = null;
      }
    }
  };

  const fillGround = (
    x1: number,
    x2: number,
    topRow = 13,
    topTile = pal.topTile,
    subTile = pal.subTile
  ) => {
    for (let x = Math.max(0, x1); x <= Math.min(level.width - 1, x2); x++) {
      setTile(x, topRow, topTile);
      for (let y = topRow + 1; y < level.height; y++) {
        setTile(x, y, subTile);
      }
    }
  };

  const addRow = (x1: number, x2: number, y: number, type: TileType, content: ItemContent = 'none') => {
    for (let x = Math.max(0, x1); x <= Math.min(level.width - 1, x2); x++) {
      setTile(x, y, type, content);
    }
  };

  const addCoinArc = (xStart: number, yBase: number, count: number, peak = 2) => {
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0.5;
      const dy = Math.round(Math.sin(t * Math.PI) * peak);
      level.coins.push({ x: (xStart + i) * 16 + 4, y: (yBase - dy) * 16 });
    }
  };

  const ctx: StageBuildCtx = {
    level,
    pal,
    exclams: exclams.length > 0 ? exclams : ['exclam_yellow'],
    exclamCursor: 0,
    enemyPool: enemyPool.length > 0 ? enemyPool : ['koopa'],
    enemyCursor: 0,
    variant,
    setTile,
    clearGround,
    fillGround,
    addRow,
    addCoinArc,
    nextExclam: () => {
      const t = ctx.exclams[ctx.exclamCursor % ctx.exclams.length];
      ctx.exclamCursor++;
      return t;
    },
    nextEnemy: (preferred?: EnemyType[]) => {
      if (preferred && preferred.length > 0) {
        const match = preferred.find(p => ctx.enemyPool.includes(p));
        if (match) return match;
      }
      const nonBoss = ctx.enemyPool.filter(e => e !== 'bowser');
      const source = nonBoss.length > 0 ? nonBoss : ['koopa' as EnemyType];
      const e = source[ctx.enemyCursor % source.length];
      ctx.enemyCursor++;
      return e;
    },
    spawnGroundEnemy: (tx: number, topTileY: number, preferred?: EnemyType[]) => {
      let type = ctx.nextEnemy(preferred);
      if (type === 'lava_bubble' || type === 'thwomp' || type === 'cheep_cheep' || type === 'fast_cheep' || type === 'blooper') {
        type = ctx.enemyPool.find(
          e => !['bowser', 'lava_bubble', 'thwomp', 'cheep_cheep', 'fast_cheep', 'blooper'].includes(e)
        ) ?? 'spiny';
      }
      const hOffset = type === 'rex' || type === 'koopa' || type === 'red_koopa' || type === 'dry_bones' || type === 'hammer_bro' || type === 'chargin_chuck' ? 24 : 16;
      level.enemies.push({
        type,
        x: tx * 16,
        y: topTileY * 16 - hOffset,
        facing: 'left',
      });
    },
    spawnAirOrWaterEnemy: (tx: number, ty: number, preferred?: EnemyType[]) => {
      const type = ctx.nextEnemy(preferred);
      level.enemies.push({
        type,
        x: tx * 16,
        y: ty * 16,
        facing: 'left',
      });
    },
  };

  return ctx;
}

function buildModule(
  ctx: StageBuildCtx,
  kind: ModuleKind,
  startX: number,
  span: number,
  actIndex: number
) {
  const { level, pal, setTile, clearGround, fillGround, addRow, addCoinArc } = ctx;
  const endX = startX + span - 1;
  const midX = Math.floor((startX + endX) / 2);
  const bump = (actIndex + ctx.variant) % 2;

  // Base floor for non-sky modules
  if (pal.isCaveCeiling && !pal.isUnderwater) {
    addRow(startX, endX, 0, pal.subTile);
    if (actIndex % 2 === 0) addRow(startX, endX, 1, pal.subTile);
  }
  fillGround(startX, endX, 13);

  const placeEx = (tx: number, ty: number) => {
    const ex = ctx.nextExclam();
    setTile(tx, ty, ex, getExclamContent(ex));
  };

  switch (kind) {
    case 'rolling_terraces': {
      const h1 = 11 - bump;
      fillGround(startX + 2, startX + 10, h1);
      addRow(startX + 5, startX + 7, h1 - 4, 'question', 'coin');
      placeEx(startX + 6, h1 - 4);
      fillGround(startX + 14, endX - 3, 12 - (1 - bump));
      clearGround(startX + 11, startX + 13, pal.useLavaPits);
      addRow(startX + 11, startX + 13, 10, pal.bridgeTile);
      addCoinArc(startX + 16, 7, 6, 2);
      ctx.spawnGroundEnemy(startX + 6, h1);
      ctx.spawnGroundEnemy(endX - 6, 12 - (1 - bump));
      break;
    }

    case 'canopy_dual_route': {
      for (let x = startX + 4; x <= endX - 4; x += 11) {
        for (let y = 7; y <= 12; y++) {
          setTile(x, y, pal.accentTile);
        }
        addRow(x - 3, x + 3, 6 + bump, pal.platformTile);
      }
      addRow(midX - 2, midX + 2, 10, 'question', 'coin');
      placeEx(midX, 3 + bump);
      addCoinArc(startX + 3, 4, 8, 1);
      ctx.spawnGroundEnemy(startX + 8, 13);
      ctx.spawnGroundEnemy(midX + 4, 6 + bump, ['paratroopa', 'red_koopa', 'rex']);
      ctx.spawnGroundEnemy(endX - 5, 13);
      break;
    }

    case 'turn_block_skybridge': {
      clearGround(startX + 4, endX - 4, pal.useLavaPits);
      addRow(startX + 2, startX + 4, 11, pal.platformTile);
      addRow(startX + 6, startX + 11, 10 - bump, 'turn_block');
      addRow(startX + 13, startX + 16, 9, pal.platformTile);
      setTile(startX + 14, 9, 'note_block');
      addRow(startX + 18, endX - 5, 8 + bump, 'turn_block');
      placeEx(startX + 14, 5);
      addCoinArc(startX + 6, 6, 6, 2);
      ctx.spawnAirOrWaterEnemy(startX + 15, 5, ['paratroopa', 'boo']);
      break;
    }

    case 'moving_gorge': {
      clearGround(startX + 4, endX - 3, pal.useLavaPits);
      addRow(startX + 1, startX + 4, 12, pal.topTile);
      level.floatingPlatforms!.push(
        { x: (startX + 6) * 16, y: (11 - bump) * 16, width: 48, axis: 'horizontal', range: 44, speed: 1.25 },
        { x: (midX + 2) * 16, y: 9 * 16, width: 48, axis: 'vertical', range: 40, speed: 1.1 },
        { x: (endX - 9) * 16, y: 10 * 16, width: 48, axis: 'horizontal', range: 40, speed: 1.35 }
      );
      addRow(midX - 2, midX, 6, pal.accentTile);
      placeEx(midX - 1, 6);
      addCoinArc(startX + 7, 7, 5, 2);
      addCoinArc(endX - 8, 6, 5, 2);
      ctx.spawnAirOrWaterEnemy(midX + 4, 5, ['paratroopa', 'boo', 'lava_bubble']);
      break;
    }

    case 'pyramid_zig_zag': {
      const baseTop = 11;
      fillGround(startX + 3, startX + 15, baseTop);
      fillGround(startX + 6, startX + 12, baseTop - 2);
      fillGround(startX + 8, startX + 10, baseTop - 4);
      clearGround(startX + 17, startX + 21, pal.useLavaPits);
      addRow(startX + 18, startX + 20, 10, pal.bridgeTile);
      fillGround(startX + 22, endX - 2, 10 + bump);
      placeEx(startX + 9, 4);
      addCoinArc(startX + 6, 4, 6, 1);
      ctx.spawnGroundEnemy(startX + 4, baseTop);
      ctx.spawnGroundEnemy(startX + 24, 10 + bump);
      break;
    }

    case 'pipe_garden': {
      const hA = 2 + bump;
      const hB = 3 + ((actIndex + 1) % 2);
      placePipe(level.tiles, startX + 4, 12, hA);
      placePipe(level.tiles, startX + 12, 12, hB);
      addRow(startX + 16, startX + 21, 9 - bump, pal.platformTile);
      placeEx(startX + 18, 9 - bump);
      placePipe(level.tiles, endX - 5, 12, 3);
      addCoinArc(startX + 8, 7, 6, 2);
      ctx.spawnGroundEnemy(startX + 8, 13);
      ctx.spawnGroundEnemy(startX + 18, 9 - bump);
      ctx.spawnGroundEnemy(endX - 8, 13);
      break;
    }

    case 'note_bounce_tower': {
      addRow(startX + 3, startX + 5, 11, 'note_block');
      addRow(startX + 8, startX + 13, 8, pal.platformTile);
      addRow(startX + 15, startX + 17, 6, 'note_block');
      addRow(startX + 20, endX - 3, 9 - bump, pal.platformTile);
      placeEx(startX + 10, 4);
      setTile(startX + 11, 4, 'question', 'coin');
      addCoinArc(startX + 14, 3, 7, 1);
      ctx.spawnGroundEnemy(startX + 10, 8);
      ctx.spawnGroundEnemy(endX - 6, 9 - bump);
      break;
    }

    case 'pit_bridge_gauntlet': {
      clearGround(startX + 4, endX - 3, pal.useLavaPits);
      addRow(startX + 4, startX + 11, 11 - bump, pal.bridgeTile);
      addRow(startX + 13, startX + 16, 9, pal.platformTile);
      placeEx(startX + 14, 5);
      addRow(startX + 18, endX - 3, 10 + bump, pal.bridgeTile);
      addCoinArc(startX + 6, 7, 5, 1);
      addCoinArc(startX + 20, 6, 5, 1);
      ctx.spawnGroundEnemy(startX + 8, 11 - bump);
      ctx.spawnGroundEnemy(startX + 22, 10 + bump);
      break;
    }

    case 'stalactite_tunnel': {
      for (let x = startX + 4; x <= endX - 4; x += 6) {
        const len = 2 + ((x + ctx.variant) % 3);
        for (let y = 2; y <= 2 + len; y++) {
          setTile(x, y, pal.subTile);
        }
      }
      addRow(startX + 6, startX + 13, 10, pal.platformTile);
      placeEx(startX + 10, 6);
      clearGround(startX + 15, startX + 18, false);
      addRow(startX + 15, startX + 18, 11, 'turn_block');
      fillGround(startX + 20, endX - 2, 11);
      addCoinArc(startX + 21, 7, 6, 1);
      ctx.spawnGroundEnemy(startX + 9, 10);
      ctx.spawnGroundEnemy(startX + 23, 11);
      break;
    }

    case 'subterranean_chasm_bridge': {
      clearGround(startX + 4, endX - 4, false);
      addRow(startX + 4, startX + 10, 11, pal.bridgeTile);
      level.floatingPlatforms!.push({
        x: (startX + 13) * 16,
        y: 10 * 16,
        width: 48,
        axis: 'horizontal',
        range: 44,
        speed: 1.2,
      });
      addRow(startX + 20, endX - 4, 10 - bump, pal.platformTile);
      placeEx(startX + 22, 6);
      addCoinArc(startX + 5, 7, 5, 1);
      ctx.spawnGroundEnemy(startX + 7, 11);
      ctx.spawnGroundEnemy(startX + 23, 10 - bump);
      break;
    }

    case 'crystal_vault_maze': {
      addRow(startX + 3, endX - 3, 8, pal.platformTile);
      setTile(startX + 10, 8, 'turn_block');
      setTile(startX + 11, 8, 'turn_block');
      setTile(startX + 20, 8, 'turn_block');
      placeEx(midX, 5);
      setTile(midX - 2, 10, 'question', 'coin');
      setTile(midX + 2, 10, 'question', 'coin');
      addCoinArc(startX + 5, 5, 7, 1);
      ctx.spawnGroundEnemy(startX + 8, 13);
      ctx.spawnGroundEnemy(startX + 16, 8);
      ctx.spawnGroundEnemy(endX - 6, 13);
      break;
    }

    case 'thwomp_corridor': {
      addRow(startX + 4, startX + 24, 9, pal.accentTile);
      level.tiles[9][startX + 12] = null;
      level.tiles[9][startX + 13] = null;
      level.tiles[9][startX + 14] = null;
      setTile(startX + 12, 11, 'turn_block');
      setTile(startX + 13, 11, 'turn_block');
      setTile(startX + 14, 11, 'turn_block');
      placeEx(startX + 7, 6);
      addCoinArc(startX + 17, 6, 6, 1);
      ctx.spawnAirOrWaterEnemy(startX + 13, 4, ['thwomp']);
      ctx.spawnGroundEnemy(startX + 20, 9);
      ctx.spawnGroundEnemy(endX - 5, 13);
      break;
    }

    case 'pipe_foundry': {
      clearGround(startX + 7, startX + 10, false);
      clearGround(startX + 17, startX + 20, false);
      placePipe(level.tiles, startX + 3, 12, 2);
      placePipe(level.tiles, startX + 12, 12, 4);
      placePipe(level.tiles, startX + 22, 12, 3);
      addRow(startX + 7, startX + 10, 10, 'note_block');
      addRow(startX + 17, startX + 20, 9, pal.platformTile);
      placeEx(startX + 18, 6);
      addCoinArc(startX + 6, 7, 6, 2);
      ctx.spawnGroundEnemy(startX + 15, 13);
      ctx.spawnGroundEnemy(endX - 4, 13);
      break;
    }

    case 'coral_pillars': {
      for (let x = startX + 4; x <= endX - 4; x += 7) {
        const topPillar = (x + actIndex) % 2 === 0;
        if (topPillar) {
          for (let y = 2; y <= 6 + bump; y++) setTile(x, y, 'coral');
        } else {
          for (let y = 9 - bump; y <= 12; y++) setTile(x, y, 'coral');
        }
      }
      placeEx(midX, 7);
      addCoinArc(startX + 6, 9, 7, 2);
      ctx.spawnAirOrWaterEnemy(startX + 8, 6, ['cheep_cheep', 'blooper']);
      ctx.spawnAirOrWaterEnemy(midX + 4, 8, ['fast_cheep', 'cheep_cheep']);
      ctx.spawnAirOrWaterEnemy(endX - 5, 5, ['blooper', 'cheep_cheep']);
      break;
    }

    case 'sunken_wreck_hull': {
      addRow(startX + 4, endX - 4, 4, 'wood_plank');
      addRow(startX + 4, endX - 4, 10, 'wood_plank');
      for (let y = 5; y <= 9; y++) {
        if (y !== 7 && y !== 8) setTile(startX + 4, y, 'wood_plank');
        if (y !== 6 && y !== 7) setTile(endX - 4, y, 'wood_plank');
      }
      placeEx(midX, 7);
      addCoinArc(startX + 8, 7, 6, 1);
      ctx.spawnAirOrWaterEnemy(startX + 10, 7, ['blooper', 'cheep_cheep']);
      ctx.spawnAirOrWaterEnemy(endX - 7, 6, ['fast_cheep']);
      break;
    }

    case 'abyssal_trench': {
      clearGround(startX + 5, endX - 5, false);
      addRow(startX + 7, startX + 12, 9, 'coral');
      addRow(startX + 16, startX + 21, 7, 'coral');
      placeEx(startX + 18, 4);
      addCoinArc(startX + 7, 6, 6, 1);
      addCoinArc(startX + 16, 4, 6, 1);
      ctx.spawnAirOrWaterEnemy(startX + 9, 11, ['cheep_cheep', 'blooper']);
      ctx.spawnAirOrWaterEnemy(startX + 14, 6, ['fast_cheep']);
      ctx.spawnAirOrWaterEnemy(endX - 7, 10, ['blooper']);
      break;
    }

    case 'kelp_slalom': {
      for (let i = 0; i < 3; i++) {
        const px = startX + 5 + i * 8;
        placePipe(level.tiles, px, 12, 2 + (i % 3));
      }
      addRow(midX - 2, midX + 2, 5, 'coral');
      placeEx(midX, 3);
      addCoinArc(startX + 4, 6, 8, 2);
      ctx.spawnAirOrWaterEnemy(startX + 9, 5, ['cheep_cheep']);
      ctx.spawnAirOrWaterEnemy(startX + 18, 7, ['blooper']);
      ctx.spawnAirOrWaterEnemy(endX - 4, 6, ['fast_cheep']);
      break;
    }

    case 'haunted_gallery': {
      addRow(startX + 4, startX + 14, 9, 'wood_plank');
      addRow(startX + 12, endX - 4, 6, 'ghost_brick');
      addRow(startX + 15, startX + 19, 10, 'turn_block');
      placeEx(startX + 17, 3);
      addCoinArc(startX + 6, 6, 6, 1);
      ctx.spawnGroundEnemy(startX + 8, 9, ['dry_bones']);
      ctx.spawnAirOrWaterEnemy(midX + 2, 5, ['boo']);
      ctx.spawnGroundEnemy(endX - 6, 13, ['dry_bones']);
      break;
    }

    case 'phantom_elevator_hall': {
      clearGround(startX + 5, endX - 5, false);
      level.floatingPlatforms!.push(
        { x: (startX + 7) * 16, y: 10 * 16, width: 48, axis: 'vertical', range: 48, speed: 1.15 },
        { x: (midX + 1) * 16, y: 8 * 16, width: 48, axis: 'horizontal', range: 48, speed: 1.25 },
        { x: (endX - 9) * 16, y: 10 * 16, width: 48, axis: 'vertical', range: 44, speed: 1.1 }
      );
      addRow(midX - 1, midX + 3, 5, 'ghost_brick');
      placeEx(midX + 1, 5);
      addCoinArc(midX - 2, 3, 6, 1);
      ctx.spawnAirOrWaterEnemy(startX + 12, 6, ['boo']);
      ctx.spawnAirOrWaterEnemy(endX - 7, 5, ['boo']);
      break;
    }

    case 'library_stacks': {
      for (let x = startX + 5; x <= endX - 5; x += 6) {
        const h = 4 + ((x + actIndex) % 3);
        for (let y = 13 - h; y <= 12; y++) {
          setTile(x, y, 'ghost_brick');
        }
      }
      addRow(startX + 6, startX + 10, 7, 'turn_block');
      placeEx(midX, 5);
      addCoinArc(startX + 12, 6, 6, 2);
      ctx.spawnAirOrWaterEnemy(startX + 9, 4, ['boo']);
      ctx.spawnGroundEnemy(midX + 3, 13, ['dry_bones']);
      ctx.spawnAirOrWaterEnemy(endX - 6, 5, ['thwomp']);
      break;
    }

    case 'boo_courtyard': {
      clearGround(startX + 6, startX + 10, false);
      clearGround(startX + 17, startX + 21, false);
      addRow(startX + 6, startX + 10, 10, 'bridge');
      addRow(startX + 17, startX + 21, 9, 'bridge');
      addRow(startX + 11, startX + 16, 6, 'ghost_brick');
      placeEx(startX + 14, 3);
      addCoinArc(startX + 11, 4, 6, 1);
      ctx.spawnAirOrWaterEnemy(startX + 8, 6, ['boo']);
      ctx.spawnAirOrWaterEnemy(startX + 19, 5, ['thwomp']);
      ctx.spawnGroundEnemy(endX - 4, 13, ['dry_bones']);
      break;
    }

    case 'lava_moat_bridges': {
      clearGround(startX + 4, endX - 4, true);
      addRow(startX + 4, startX + 12, 11, 'bridge');
      addRow(startX + 15, endX - 4, 10 - bump, 'bridge');
      addRow(startX + 11, startX + 15, 7, pal.accentTile);
      placeEx(startX + 13, 4);
      addCoinArc(startX + 6, 7, 5, 1);
      ctx.spawnAirOrWaterEnemy(startX + 13, 12, ['lava_bubble']);
      ctx.spawnGroundEnemy(startX + 19, 10 - bump, ['dry_bones', 'spiny', 'chargin_chuck']);
      ctx.spawnAirOrWaterEnemy(endX - 6, 12, ['lava_bubble']);
      break;
    }

    case 'fortress_crushers': {
      addRow(startX + 5, endX - 5, 7, pal.subTile);
      setTile(startX + 10, 10, 'turn_block');
      setTile(startX + 11, 10, 'turn_block');
      placeEx(midX, 4);
      addCoinArc(startX + 14, 5, 6, 1);
      ctx.spawnAirOrWaterEnemy(startX + 10, 4, ['thwomp']);
      ctx.spawnAirOrWaterEnemy(endX - 8, 4, ['thwomp']);
      ctx.spawnGroundEnemy(midX + 2, 13, ['dry_bones', 'chargin_chuck', 'spiny']);
      break;
    }

    case 'magma_stair_climb': {
      clearGround(startX + 3, endX - 3, true);
      fillGround(startX + 4, startX + 9, 12);
      fillGround(startX + 11, startX + 16, 10);
      fillGround(startX + 18, startX + 23, 8);
      addRow(startX + 12, startX + 16, 6, 'turn_block');
      placeEx(startX + 20, 5);
      addCoinArc(startX + 12, 4, 6, 1);
      ctx.spawnGroundEnemy(startX + 14, 10, ['dry_bones', 'spiny']);
      ctx.spawnGroundEnemy(startX + 21, 8, ['hammer_bro', 'chargin_chuck']);
      break;
    }

    case 'twin_rampart_catwalk': {
      addRow(startX + 4, endX - 4, 7, pal.platformTile);
      clearGround(startX + 8, startX + 13, true);
      clearGround(startX + 19, endX - 5, true);
      addRow(startX + 8, startX + 13, 11, 'bridge');
      addRow(startX + 19, endX - 5, 11, 'bridge');
      placeEx(startX + 14, 4);
      addCoinArc(startX + 8, 4, 7, 1);
      ctx.spawnGroundEnemy(startX + 10, 7, ['chargin_chuck', 'spiny', 'rex']);
      ctx.spawnAirOrWaterEnemy(startX + 21, 12, ['lava_bubble']);
      ctx.spawnGroundEnemy(endX - 7, 7, ['dry_bones', 'hammer_bro']);
      break;
    }

    case 'lava_platform_gauntlet': {
      clearGround(startX + 4, endX - 3, true);
      level.floatingPlatforms!.push(
        { x: (startX + 6) * 16, y: 10 * 16, width: 48, axis: 'horizontal', range: 52, speed: 1.4 },
        { x: (midX + 2) * 16, y: 9 * 16, width: 48, axis: 'vertical', range: 44, speed: 1.25 },
        { x: (endX - 9) * 16, y: 10 * 16, width: 48, axis: 'horizontal', range: 44, speed: 1.45 }
      );
      addRow(midX - 2, midX + 1, 6, 'bridge');
      placeEx(midX, 3);
      addCoinArc(midX - 3, 4, 6, 1);
      ctx.spawnAirOrWaterEnemy(startX + 11, 12, ['lava_bubble']);
      ctx.spawnAirOrWaterEnemy(endX - 6, 12, ['lava_bubble']);
      break;
    }
  }
}

function addSecretKeyAlcove(ctx: StageBuildCtx, xStart: number) {
  const { level, pal, setTile, addRow } = ctx;
  // Elevated reachable secret pocket holding Key + Keyhole
  const yFloor = pal.isUnderwater ? 6 : 7;
  addRow(xStart, xStart + 10, yFloor, pal.accentTile);
  setTile(xStart + 2, yFloor - 1, 'turn_block');
  level.carryables = [{ kind: 'key', x: (xStart + 3) * 16, y: (yFloor - 2) * 16 }];
  level.keyholes = [{ x: (xStart + 8) * 16, y: (yFloor - 1) * 16 }];
  // Easy stepping blocks up to alcove if not underwater
  if (!pal.isUnderwater) {
    setTile(xStart - 2, 10, 'note_block');
  }
}

function finalizeGoal(ctx: StageBuildCtx, isCastleBoss: boolean, bossName?: string) {
  const { level, pal, setTile, clearGround, fillGround, addRow } = ctx;

  if (isCastleBoss) {
    const bridgeStart = level.width - 24;
    const bridgeEnd = level.width - 13;
    const axeTx = level.width - 12;
    fillGround(bridgeStart - 8, bridgeStart - 1, 13, 'castle_brick', 'castle_stone');
    clearGround(bridgeStart, axeTx, true);
    addRow(bridgeStart, bridgeEnd, 12, 'bridge');
    addRow(bridgeStart + 3, bridgeStart + 8, 7, 'castle_brick');
    fillGround(axeTx, level.width - 1, 13, 'castle_brick', 'castle_stone');
    addRow(0, level.width - 1, 0, 'castle_stone');
    addRow(0, level.width - 1, 1, 'castle_stone');

    for (let y = 2; y <= 8; y++) setTile(axeTx, y, 'castle_brick');
    setTile(axeTx, 11, 'axe');
    setTile(axeTx, 12, 'castle_brick');

    level.flagX = 999999;
    level.castleX = (level.width - 5) * 16;

    // Decorative mini exit inside boss room
    for (let cx = level.width - 7; cx <= level.width - 3; cx++) {
      for (let cy = 8; cy <= 12; cy++) {
        setTile(cx, cy, 'castle_brick');
      }
    }
    setTile(level.width - 7, 7, 'castle_crenel');
    setTile(level.width - 5, 7, 'castle_crenel');
    setTile(level.width - 3, 7, 'castle_crenel');

    const bossEntry: { type: EnemyType; x: number; y: number; facing?: 'left' | 'right'; bossName?: string } = {
      type: 'bowser',
      x: (level.width - 18) * 16,
      y: 168,
      facing: 'left',
    };
    if (bossName) {
      bossEntry.bossName = bossName;
    }
    level.enemies.push(bossEntry);
  } else {
    const endStart = level.width - 22;
    fillGround(endStart, level.width - 1, 13);
    if (!pal.isUnderwater) {
      for (let s = 1; s <= 4; s++) {
        const sx = level.width - 20 + s;
        for (let sy = 13 - s; sy <= 12; sy++) {
          setTile(sx, sy, pal.platformTile);
        }
      }
    }
    const flagTx = level.width - 11;
    level.flagX = flagTx * 16;
    level.castleX = (level.width - 6) * 16;
    setTile(flagTx, 12, 'hard_block');
    for (let py = 3; py <= 11; py++) {
      setTile(flagTx, py, 'pole');
    }
    setTile(flagTx, 2, 'pole_top');

    const cLeft = level.width - 8;
    for (let cx = cLeft; cx <= cLeft + 4; cx++) {
      for (let cy = 8; cy <= 12; cy++) {
        setTile(cx, cy, 'castle_brick');
      }
    }
    setTile(cLeft, 7, 'castle_crenel');
    setTile(cLeft + 2, 7, 'castle_crenel');
    setTile(cLeft + 4, 7, 'castle_crenel');
  }
}

function sanitizeEnemiesOnGrid(level: LevelData) {
  const safe: typeof level.enemies = [];
  for (const enemy of level.enemies) {
    if (enemy.x < 176) continue;
    if (enemy.type === 'bowser') {
      safe.push(enemy);
      continue;
    }
    const tx = Math.floor((enemy.x + 8) / 16);
    const ty = Math.floor((enemy.y + 8) / 16);
    if (tx < 11 || tx >= level.width - 12) continue;
    // Clear overlapping tile if needed so enemy isn't embedded in solid stone
    if (enemy.type !== 'thwomp' && enemy.type !== 'lava_bubble') {
      if (level.tiles[ty]?.[tx]) {
        level.tiles[ty][tx] = null;
      }
      if (ty - 1 >= 0 && level.tiles[ty - 1]?.[tx]) {
        level.tiles[ty - 1][tx] = null;
      }
    }
    // Never leave ground enemy directly over an empty abyss
    const isFloatingOrWater = ['paratroopa', 'boo', 'cheep_cheep', 'fast_cheep', 'blooper', 'lava_bubble', 'thwomp'].includes(enemy.type);
    if (!isFloatingOrWater) {
      let hasFloor = false;
      for (let checkY = ty; checkY < level.height; checkY++) {
        const t = level.tiles[checkY]?.[tx];
        if (t && t.type !== 'lava' && t.type !== 'empty') {
          hasFloor = true;
          break;
        }
      }
      if (!hasFloor) continue;
    }
    safe.push(enemy);
  }
  level.enemies = safe;
}

function buildUniqueWorldStage(opts: {
  hexId: string;
  node: RawWorldMapNode;
  worldNum: number;
  existingLevel: LevelData;
  stageIndex: number;
  usedModuleSignatures: Set<string>;
}): LevelData {
  const { hexId, node, worldNum, existingLevel, stageIndex, usedModuleSignatures } = opts;
  const isCastleBoss = Boolean(node.isCastle);
  const theme = node.theme;
  const pal = getPaletteForTheme(theme);

  // Target width in [164..220], strictly larger than before (76/88 -> 164..220)
  const baseWidth = isCastleBoss ? 178 + worldNum * 6 : 164 + worldNum * 5 + (stageIndex % 3) * 6;
  const width = Math.min(222, Math.max(164, baseWidth));

  const level = createBlankCustomLevel(existingLevel.name || node.code, theme, width, existingLevel.id || `hex-${hexId}`);
  level.isCustom = false;
  level.hexId = hexId;
  level.smwNodeId = existingLevel.smwNodeId || node.id;
  if (existingLevel.smwWorldName) level.smwWorldName = existingLevel.smwWorldName;
  if (typeof existingLevel.isFinalCastle === 'boolean') level.isFinalCastle = existingLevel.isFinalCastle;
  level.biomeLabel = existingLevel.biomeLabel || `${node.code} · ${node.title.toUpperCase()}`;
  level.bgColor = existingLevel.bgColor;
  level.musicTrack = theme;
  level.timeLimit = isCastleBoss ? 440 : 400;
  if (pal.lowGravity) level.lowGravity = true;
  if (node.bossName) level.bossName = node.bossName;
  level.floatingPlatforms = [];
  level.coins = [];
  level.wCoins = [];
  level.enemies = [];
  for (let y = 2; y <= 12; y++) {
    for (let x = Math.max(0, width - 28); x < width; x++) {
      level.tiles[y][x] = null;
    }
  }

  // Preserve exclamation block colors from existing JSON
  const foundExclams: TileType[] = [];
  for (const row of existingLevel.tiles || []) {
    for (const t of row || []) {
      if (t && isSmwExclamTileType(t.type) && !foundExclams.includes(t.type)) {
        foundExclams.push(t.type);
      }
    }
  }

  // Preserve enemy roster from existing JSON (filtering bowser into boss arena)
  const existingEnemyPool: EnemyType[] = [];
  for (const e of existingLevel.enemies || []) {
    if (e.type !== 'bowser' && !existingEnemyPool.includes(e.type)) {
      existingEnemyPool.push(e.type);
    }
  }

  // Pick a unique 5-module sequence for this stage
  const pool = MODULES_BY_THEME[theme] || MODULES_BY_THEME.overworld;
  const mods: ModuleKind[] = [];
  let offset = stageIndex;
  for (let attempt = 0; attempt < 40; attempt++) {
    mods.length = 0;
    for (let act = 0; act < 5; act++) {
      mods.push(pool[(offset + act * (1 + (attempt % Math.max(1, pool.length - 1)))) % pool.length]);
    }
    const sig = `${theme}:${mods.join('|')}`;
    if (!usedModuleSignatures.has(sig)) {
      usedModuleSignatures.add(sig);
      break;
    }
    offset++;
  }

  const ctx = makeBuildCtx(level, pal, foundExclams, existingEnemyPool, stageIndex);

  // Start zone (0..11)
  ctx.fillGround(0, 11, 13);
  if (pal.isCaveCeiling && !pal.isUnderwater) {
    ctx.addRow(0, 11, 0, pal.subTile);
    ctx.addRow(0, 11, 1, pal.subTile);
  }
  const introMsg = sanitizeMessageBlockText(
    `${node.code} - ${node.title}: ${node.subtitle || 'Boa sorte na travessia!'}`
  );
  ctx.setTile(6, 9, 'message_block', 'none', { message: introMsg });

  const startX = 12;
  const endReserved = isCastleBoss ? 25 : 22;
  const usable = width - startX - endReserved;
  const actSpan = Math.floor(usable / 5);

  for (let i = 0; i < 5; i++) {
    const ax = startX + i * actSpan;
    const span = i === 4 ? width - endReserved - ax : actSpan;
    buildModule(ctx, mods[i], ax, span, i);
  }

  // Checkpoint near act 3 start (solid floor guaranteed)
  const cpTx = startX + actSpan * 2 + 1;
  ctx.fillGround(cpTx - 1, cpTx + 2, 13);
  level.checkpoints = [{ x: cpTx * 16, respawnPos: { x: cpTx * 16, y: 12 * 16 }, visible: true }];

  // Preserve secret exit Key + Keyhole for secret nodes (2-2, 3-3, 4-3, 5-3)
  const hasSecretKey = (existingLevel.carryables || []).some(c => c.kind === 'key') && (existingLevel.keyholes?.length ?? 0) > 0;
  if (hasSecretKey) {
    const keyTx = startX + actSpan * 3 + 4;
    ctx.fillGround(keyTx - 3, keyTx + 12, 13);
    addSecretKeyAlcove(ctx, keyTx);
  }

  // 4 W-Coins distributed across Acts 1..5
  const wOffsets = [0.16, 0.36, 0.62, 0.80];
  level.wCoins = wOffsets.map((ratio, idx) => {
    const wx = Math.round(startX + usable * ratio);
    const wy = pal.isUnderwater ? 4 + (idx % 3) * 2 : 4 + (idx % 2) * 2;
    return { x: wx * 16 + 2, y: wy * 16 };
  });

  finalizeGoal(ctx, isCastleBoss, node.bossName);
  sanitizeEnemiesOnGrid(level);

  return level;
}

function buildUniqueSwitchPalace(color: 'green' | 'red' | 'pink' | 'blue', existingLevel: LevelData): LevelData {
  const configs: Record<
    'green' | 'red' | 'pink' | 'blue',
    { width: number; topTile: TileType; subTile: TileType; platTile: TileType; bridgeTile: TileType; enemies: EnemyType[]; msg: string }
  > = {
    green: {
      width: 128,
      topTile: 'underground_ground',
      subTile: 'moss_stone',
      platTile: 'wood_plank',
      bridgeTile: 'bridge',
      enemies: ['paratroopa', 'koopa', 'monty_mole', 'spiny'],
      msg: 'Palacio Verde! Ative o interruptor gigante para liberar penas nas caixas [!] verdes.',
    },
    red: {
      width: 134,
      topTile: 'underground_ground',
      subTile: 'underground_brick',
      platTile: 'hard_block',
      bridgeTile: 'bridge',
      enemies: ['red_koopa', 'hammer_bro', 'buzzy_beetle', 'spiny'],
      msg: 'Palacio Vermelho! Flores de fogo aguardam atras dos blocos [!] vermelhos.',
    },
    pink: {
      width: 140,
      topTile: 'underground_ground',
      subTile: 'ghost_brick',
      platTile: 'note_block',
      bridgeTile: 'wood_plank',
      enemies: ['koopa', 'paratroopa', 'rex', 'red_koopa'],
      msg: 'Palacio Rosa! Salte pelos blocos musicais ate o interruptor [!] rosa.',
    },
    blue: {
      width: 146,
      topTile: 'underground_ground',
      subTile: 'ice_block',
      platTile: 'ice_block',
      bridgeTile: 'bridge',
      enemies: ['buzzy_beetle', 'chargin_chuck', 'paratroopa', 'spiny'],
      msg: 'Palacio Azul! Domine o gelo e os blocos giratorios ate o interruptor azul.',
    },
  };

  const cfg = configs[color];
  const level = createBlankCustomLevel(existingLevel.name, 'underground', cfg.width, existingLevel.id);
  level.isCustom = false;
  level.hexId = existingLevel.hexId;
  level.smwNodeId = existingLevel.smwNodeId || `wiki-switch-${color}`;
  level.smwWorldName = existingLevel.smwWorldName || 'Ilha WikiWorldWeb';
  level.isFinalCastle = false;
  level.biomeLabel = existingLevel.biomeLabel;
  level.bgColor = '#0c1230';
  level.musicTrack = 'bonus';
  level.useBonusBackdrop = true;
  level.timeLimit = 300;
  level.flagX = 999999;
  level.castleX = 999999;
  level.floatingPlatforms = [];
  level.coins = [];
  level.wCoins = [];
  level.enemies = [];
  for (let y = 2; y <= 12; y++) {
    for (let x = Math.max(0, cfg.width - 28); x < cfg.width; x++) {
      level.tiles[y][x] = null;
    }
  }

  const setT = (tx: number, ty: number, type: TileType, extra?: Partial<BlockTile>) => {
    if (tx < 0 || tx >= level.width || ty < 0 || ty >= level.height) return;
    level.tiles[ty][tx] = { type, content: 'none', bumpOffset: 0, bumpVel: 0, ...(extra || {}) };
  };
  const fillG = (x1: number, x2: number, top = 13) => {
    for (let x = x1; x <= x2; x++) {
      setT(x, top, cfg.topTile);
      for (let y = top + 1; y < level.height; y++) setT(x, y, cfg.subTile);
    }
  };
  const clearG = (x1: number, x2: number) => {
    for (let x = x1; x <= x2; x++) {
      level.tiles[13][x] = null;
      level.tiles[14][x] = null;
    }
  };

  // Ceiling + floor
  for (let x = 0; x < cfg.width; x++) {
    setT(x, 0, cfg.subTile);
    setT(x, 1, cfg.subTile);
  }
  fillG(0, cfg.width - 1, 13);
  setT(7, 9, 'message_block', { message: sanitizeMessageBlockText(cfg.msg) });

  // Unique section per palace color
  if (color === 'green') {
    clearG(22, 34);
    for (let x = 23; x <= 32; x++) setT(x, 10, 'turn_block');
    fillG(44, 58, 10);
    placePipe(level.tiles, 68, 12, 3);
    clearG(78, 96);
    level.floatingPlatforms!.push(
      { x: 80 * 16, y: 11 * 16, width: 48, axis: 'horizontal', range: 48, speed: 1.2 },
      { x: 90 * 16, y: 9 * 16, width: 48, axis: 'vertical', range: 36, speed: 1.1 }
    );
  } else if (color === 'red') {
    placePipe(level.tiles, 20, 12, 2);
    placePipe(level.tiles, 30, 12, 4);
    clearG(40, 56);
    for (let x = 42; x <= 54; x++) setT(x, 11, cfg.bridgeTile);
    for (let x = 64; x <= 82; x++) setT(x, 8, cfg.platTile);
    clearG(86, 102);
    for (let x = 88; x <= 93; x++) setT(x, 10, 'turn_block');
    for (let x = 96; x <= 100; x++) setT(x, 9, cfg.platTile);
  } else if (color === 'pink') {
    for (let x = 20; x <= 25; x++) setT(x, 10, 'note_block');
    clearG(26, 44);
    for (let x = 28; x <= 34; x++) setT(x, 7, cfg.platTile);
    for (let x = 38; x <= 42; x++) setT(x, 9, 'turn_block');
    fillG(52, 68, 11);
    clearG(72, 104);
    level.floatingPlatforms!.push(
      { x: 75 * 16, y: 10 * 16, width: 48, axis: 'vertical', range: 44, speed: 1.15 },
      { x: 86 * 16, y: 9 * 16, width: 56, axis: 'horizontal', range: 52, speed: 1.3 },
      { x: 98 * 16, y: 10 * 16, width: 48, axis: 'vertical', range: 40, speed: 1.2 }
    );
  } else {
    for (let x = 18; x <= 42; x++) setT(x, 13, 'ice_block');
    clearG(43, 60);
    for (let x = 45; x <= 51; x++) setT(x, 10, 'turn_block');
    for (let x = 54; x <= 58; x++) setT(x, 9, 'ice_block');
    for (let x = 66; x <= 90; x++) setT(x, 13, 'ice_block');
    for (let x = 72; x <= 84; x++) setT(x, 8, 'hard_block');
    clearG(94, 112);
    level.floatingPlatforms!.push(
      { x: 96 * 16, y: 10 * 16, width: 48, axis: 'horizontal', range: 52, speed: 1.35 },
      { x: 106 * 16, y: 9 * 16, width: 48, axis: 'horizontal', range: 40, speed: 1.25 }
    );
  }

  // Coin trails + 4 W-Coins
  for (let i = 0; i < 4; i++) {
    const wx = Math.round(24 + i * ((cfg.width - 48) / 3));
    level.wCoins!.push({ x: wx * 16 + 2, y: (4 + (i % 2) * 2) * 16 });
    for (let c = 0; c < 4; c++) {
      level.coins.push({ x: (wx + c) * 16 + 4, y: 6 * 16 });
    }
  }

  // Enemies along gauntlet
  cfg.enemies.forEach((etype, idx) => {
    const ex = Math.round(26 + idx * ((cfg.width - 54) / cfg.enemies.length));
    const isFly = etype === 'paratroopa';
    level.enemies.push({
      type: etype,
      x: ex * 16,
      y: isFly ? 7 * 16 : 11 * 16,
      facing: 'left',
    });
  });

  // Switch Dais room at end
  const swX = cfg.width - 13;
  fillG(cfg.width - 24, cfg.width - 1, 13);
  for (let x = swX - 5; x <= swX + 5; x++) {
    setT(x, 11, cfg.topTile);
    setT(x, 12, cfg.subTile);
  }
  setT(swX, 10, `${color}_switch` as TileType);
  // Right wall boundary
  for (let x = cfg.width - 3; x < cfg.width; x++) {
    for (let y = 2; y <= 12; y++) setT(x, y, cfg.subTile);
  }

  level.checkpoints = [{ x: Math.floor(cfg.width / 2) * 16, respawnPos: { x: Math.floor(cfg.width / 2) * 16, y: 12 * 16 }, visible: true }];
  sanitizeEnemiesOnGrid(level);
  return level;
}

function main() {
  const wm = JSON.parse(fs.readFileSync(WORLD_MAP_PATH, 'utf8')) as RawWorldMap;
  const usedSignatures = new Set<string>();
  let rebuiltCount = 0;
  let stageIdx = 0;

  for (const island of wm.islands) {
    for (const node of island.nodes) {
      if (node.nodeKind === 'subworld_portal' || !node.hexId) continue;
      if (!node.hexId.startsWith('02')) continue;

      const filePath = path.join(WORLD_LEVELS_DIR, `${node.hexId}.json`);
      if (!fs.existsSync(filePath)) continue;

      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const existingLevel: LevelData = raw.level || raw;

      const nextLevel = buildUniqueWorldStage({
        hexId: node.hexId,
        node,
        worldNum: island.number || 1,
        existingLevel,
        stageIndex: stageIdx++,
        usedModuleSignatures: usedSignatures,
      });

      if (!hasValidStageGoal(nextLevel)) {
        throw new Error(`Invalid goal generated for ${node.hexId} (${node.code})`);
      }

      fs.writeFileSync(
        filePath,
        JSON.stringify({ format: 'smb-custom-level', version: 1, level: nextLevel }, null, 2) + '\n',
        'utf8'
      );
      rebuiltCount++;
      console.log(
        `[REBUILT] ${node.hexId} (${node.code} ${node.title}) -> w=${nextLevel.width}, theme=${nextLevel.theme}, enemies=${nextLevel.enemies.length}, fp=${nextLevel.floatingPlatforms?.length ?? 0}, wCoins=${nextLevel.wCoins?.length ?? 0}`
      );
    }
  }

  for (const color of ['green', 'red', 'pink', 'blue'] as const) {
    const filePath = path.join(WORLD_LEVELS_DIR, `wiki-switch-${color}.json`);
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const existingLevel: LevelData = raw.level || raw;
    const nextSwitch = buildUniqueSwitchPalace(color, existingLevel);
    if (!hasValidStageGoal(nextSwitch)) {
      throw new Error(`Invalid switch goal for wiki-switch-${color}`);
    }
    fs.writeFileSync(
      filePath,
      JSON.stringify({ format: 'smb-custom-level', version: 1, level: nextSwitch }, null, 2) + '\n',
      'utf8'
    );
    rebuiltCount++;
    console.log(`[REBUILT] wiki-switch-${color} -> w=${nextSwitch.width}, enemies=${nextSwitch.enemies.length}`);
  }

  console.log(`\nTotal rebuilt stages: ${rebuiltCount} | Unique layouts: ${usedSignatures.size}`);
}

main();
