/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  EDITOR_MAX_LEVEL_WIDTH,
  type BlockTile,
  type EnemyType,
  type ItemContent,
  type LevelData,
  type LevelTheme,
  type TileType,
} from '../src/game/types.ts';
import {
  createBlankCustomLevel,
  hasValidStageGoal,
  isSmwExclamTileType,
  sanitizeMessageBlockText,
} from '../src/game/levels.ts';
import { getDefaultWorldMapJson, JOHANNNNES_CASTLE_1_BOSS_NAME } from '../src/game/smwWorldMap.ts';

const MAX_WORLD_STAGE_WIDTH = EDITOR_MAX_LEVEL_WIDTH; // 720 tiles (45 screens)
const MAX_SAFE_BLOCKS = 5800; // Firestore rule limit is 6400
const MAX_SAFE_ENEMIES = 120; // Firestore rule limit is 200
const MAX_SAFE_COINS = 240; // Firestore rule limit is 300
const MAX_SAFE_PLATFORMS = 34; // Firestore rule limit is 40

function placePipe(
  tiles: (BlockTile | null)[][],
  tx: number,
  groundTopRow: number,
  height: number,
  warp = false
) {
  for (let i = 0; i < height; i++) {
    const ty = groundTopRow - i;
    if (ty < 0 || ty >= tiles.length) continue;
    const isTop = i === height - 1;
    const leftType: TileType = isTop
      ? warp
        ? 'pipe_warp_top_left'
        : 'pipe_top_left'
      : 'pipe_body_left';
    const rightType: TileType = isTop
      ? warp
        ? 'pipe_warp_top_right'
        : 'pipe_top_right'
      : 'pipe_body_right';
    if (tiles[ty][tx] !== undefined) {
      tiles[ty][tx] = { type: leftType, content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    if (tiles[ty][tx + 1] !== undefined) {
      tiles[ty][tx + 1] = { type: rightType, content: 'none', bumpOffset: 0, bumpVel: 0 };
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
        topTile: 'castle_stone',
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

function getBiomeEnemyRoster(theme: LevelTheme, worldNum: number): EnemyType[] {
  const highTier = worldNum >= 5;
  const midTier = worldNum >= 3;
  switch (theme) {
    case 'overworld':
      return [
        'galoomba',
        'shy_guy',
        'para_goomba',
        'koopa',
        'red_koopa',
        'wiggler',
        'chain_chomp',
        ...(midTier ? (['boomerang_bro', 'lakitu', 'bob_omb'] as EnemyType[]) : []),
        ...(highTier ? (['koopatrol', 'sumo_bro'] as EnemyType[]) : []),
      ];
    case 'desert':
      return [
        'pokey',
        'shy_guy',
        'galoomba',
        'chain_chomp',
        'spiny',
        'monty_mole',
        'fire_bro',
        ...(midTier ? (['bob_omb', 'lakitu'] as EnemyType[]) : []),
        ...(highTier ? (['sumo_bro', 'boomerang_bro'] as EnemyType[]) : []),
      ];
    case 'snow':
      return [
        'galoomba',
        'para_goomba',
        'spike_top',
        'shy_guy',
        'sumo_bro',
        'buzzy_beetle',
        'chargin_chuck',
        ...(midTier ? (['boomerang_bro', 'fuzzy'] as EnemyType[]) : []),
        ...(highTier ? (['koopatrol', 'chain_chomp'] as EnemyType[]) : []),
      ];
    case 'sky':
      return [
        'para_goomba',
        'paratroopa',
        'lakitu',
        'fuzzy',
        'boomerang_bro',
        'shy_guy',
        'sumo_bro',
        ...(highTier ? (['magikoopa', 'fire_bro'] as EnemyType[]) : []),
      ];
    case 'forest':
      return [
        'wiggler',
        'galoomba',
        'shy_guy',
        'para_goomba',
        'rex',
        'monty_mole',
        'boomerang_bro',
        'fuzzy',
        ...(midTier ? (['lakitu', 'chain_chomp'] as EnemyType[]) : []),
      ];
    case 'night':
      return [
        'fuzzy',
        'swoop',
        'spike_top',
        'shy_guy',
        'boomerang_bro',
        'magikoopa',
        'chain_chomp',
        'buzzy_beetle',
        'thwomp',
      ];
    case 'sunset':
      return [
        'pokey',
        'wiggler',
        'fire_bro',
        'boomerang_bro',
        'para_goomba',
        'galoomba',
        'lakitu',
        'chargin_chuck',
      ];
    case 'star_world':
      return [
        'fuzzy',
        'magikoopa',
        'sumo_bro',
        'koopatrol',
        'pokey',
        'para_goomba',
        'lakitu',
        'chain_chomp',
        'bob_omb',
      ];
    case 'underground':
      return [
        'swoop',
        'spike_top',
        'bob_omb',
        'shy_guy',
        'galoomba',
        'buzzy_beetle',
        'monty_mole',
        'chain_chomp',
        ...(midTier ? (['fire_bro', 'koopatrol', 'fuzzy'] as EnemyType[]) : []),
        ...(highTier ? (['magikoopa', 'sumo_bro'] as EnemyType[]) : []),
      ];
    case 'underwater':
      return [
        'urchin',
        'torpedo_ted',
        'cheep_cheep',
        'fast_cheep',
        'blooper',
        'spike_top',
        'fuzzy',
        ...(midTier ? (['chain_chomp'] as EnemyType[]) : []),
      ];
    case 'ghost_house':
      return [
        'boo',
        'swoop',
        'magikoopa',
        'dry_bones',
        'fuzzy',
        'shy_guy',
        'bob_omb',
        'spike_top',
        'thwomp',
      ];
    case 'volcano':
      return [
        'fire_bro',
        'koopatrol',
        'sumo_bro',
        'bob_omb',
        'chain_chomp',
        'spike_top',
        'dry_bones',
        'magikoopa',
        'lava_bubble',
        'thwomp',
      ];
    case 'castle':
    default:
      return [
        'koopatrol',
        'fire_bro',
        'boomerang_bro',
        'sumo_bro',
        'magikoopa',
        'bob_omb',
        'spike_top',
        'chain_chomp',
        'dry_bones',
        'thwomp',
        'lava_bubble',
      ];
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
  | 'chain_chomp_alley'
  | 'bro_citadel_terrace'
  | 'pokey_dune_ridge'
  | 'stalactite_tunnel'
  | 'subterranean_chasm_bridge'
  | 'crystal_vault_maze'
  | 'thwomp_corridor'
  | 'pipe_foundry'
  | 'swoop_cavern'
  | 'coral_pillars'
  | 'sunken_wreck_hull'
  | 'abyssal_trench'
  | 'kelp_slalom'
  | 'torpedo_trench'
  | 'haunted_gallery'
  | 'phantom_elevator_hall'
  | 'library_stacks'
  | 'boo_courtyard'
  | 'magikoopa_library'
  | 'lava_moat_bridges'
  | 'fortress_crushers'
  | 'magma_stair_climb'
  | 'twin_rampart_catwalk'
  | 'lava_platform_gauntlet';

const MODULES_BY_THEME: Record<LevelTheme, ModuleKind[]> = {
  overworld: [
    'rolling_terraces',
    'pipe_garden',
    'chain_chomp_alley',
    'turn_block_skybridge',
    'moving_gorge',
    'canopy_dual_route',
    'note_bounce_tower',
    'bro_citadel_terrace',
    'pit_bridge_gauntlet',
  ],
  desert: [
    'pokey_dune_ridge',
    'pyramid_zig_zag',
    'pit_bridge_gauntlet',
    'chain_chomp_alley',
    'moving_gorge',
    'turn_block_skybridge',
    'bro_citadel_terrace',
    'pipe_garden',
    'rolling_terraces',
  ],
  snow: [
    'rolling_terraces',
    'moving_gorge',
    'bro_citadel_terrace',
    'turn_block_skybridge',
    'pyramid_zig_zag',
    'chain_chomp_alley',
    'note_bounce_tower',
    'pit_bridge_gauntlet',
  ],
  sky: [
    'note_bounce_tower',
    'moving_gorge',
    'turn_block_skybridge',
    'canopy_dual_route',
    'bro_citadel_terrace',
    'pit_bridge_gauntlet',
  ],
  forest: [
    'canopy_dual_route',
    'pipe_garden',
    'rolling_terraces',
    'chain_chomp_alley',
    'turn_block_skybridge',
    'moving_gorge',
    'bro_citadel_terrace',
    'pit_bridge_gauntlet',
  ],
  night: [
    'rolling_terraces',
    'chain_chomp_alley',
    'turn_block_skybridge',
    'thwomp_corridor',
    'moving_gorge',
    'magikoopa_library',
    'pipe_garden',
    'note_bounce_tower',
  ],
  sunset: [
    'pokey_dune_ridge',
    'pit_bridge_gauntlet',
    'pyramid_zig_zag',
    'canopy_dual_route',
    'bro_citadel_terrace',
    'moving_gorge',
    'note_bounce_tower',
    'turn_block_skybridge',
  ],
  star_world: [
    'note_bounce_tower',
    'turn_block_skybridge',
    'moving_gorge',
    'magikoopa_library',
    'canopy_dual_route',
    'bro_citadel_terrace',
    'pyramid_zig_zag',
  ],
  underground: [
    'stalactite_tunnel',
    'swoop_cavern',
    'subterranean_chasm_bridge',
    'crystal_vault_maze',
    'thwomp_corridor',
    'pipe_foundry',
    'chain_chomp_alley',
    'turn_block_skybridge',
  ],
  underwater: [
    'coral_pillars',
    'torpedo_trench',
    'sunken_wreck_hull',
    'abyssal_trench',
    'kelp_slalom',
    'pipe_garden',
  ],
  ghost_house: [
    'haunted_gallery',
    'magikoopa_library',
    'phantom_elevator_hall',
    'library_stacks',
    'boo_courtyard',
    'swoop_cavern',
    'turn_block_skybridge',
  ],
  volcano: [
    'lava_moat_bridges',
    'magma_stair_climb',
    'bro_citadel_terrace',
    'lava_platform_gauntlet',
    'twin_rampart_catwalk',
    'fortress_crushers',
    'chain_chomp_alley',
  ],
  castle: [
    'lava_moat_bridges',
    'fortress_crushers',
    'bro_citadel_terrace',
    'magma_stair_climb',
    'twin_rampart_catwalk',
    'magikoopa_library',
    'lava_platform_gauntlet',
  ],
};

function getEnemyHeightOffset(type: EnemyType): number {
  if (type === 'pokey') return 32;
  if (
    type === 'rex' ||
    type === 'koopa' ||
    type === 'red_koopa' ||
    type === 'dry_bones' ||
    type === 'hammer_bro' ||
    type === 'chargin_chuck' ||
    type === 'lakitu' ||
    type === 'magikoopa' ||
    type === 'boom_boom' ||
    type === 'koopatrol' ||
    type === 'fire_bro' ||
    type === 'boomerang_bro' ||
    type === 'sumo_bro' ||
    type === 'bowser_jr' ||
    type === 'thwomp'
  ) {
    return 24;
  }
  if (type === 'chain_chomp') return 20;
  return 16;
}

const AIR_OR_WATER_ONLY: EnemyType[] = [
  'lava_bubble',
  'thwomp',
  'cheep_cheep',
  'fast_cheep',
  'blooper',
  'torpedo_ted',
  'urchin',
  'lakitu',
  'swoop',
  'fuzzy',
  'boo',
  'paratroopa',
  'para_goomba',
];

const NON_GROUND_TYPES = new Set<EnemyType>([
  'bowser',
  'lava_bubble',
  'thwomp',
  'cheep_cheep',
  'fast_cheep',
  'blooper',
  'torpedo_ted',
  'urchin',
  'lakitu',
  'swoop',
  'fuzzy',
  'boo',
]);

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
  addPlatform: (plat: NonNullable<LevelData['floatingPlatforms']>[number]) => void;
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
    if (level.coins.length >= MAX_SAFE_COINS) return;
    for (let i = 0; i < count; i++) {
      if (level.coins.length >= MAX_SAFE_COINS) break;
      const t = count > 1 ? i / (count - 1) : 0.5;
      const dy = Math.round(Math.sin(t * Math.PI) * peak);
      level.coins.push({ x: (xStart + i) * 16 + 4, y: (yBase - dy) * 16 });
    }
  };

  const addPlatform: StageBuildCtx['addPlatform'] = (plat) => {
    if (!level.floatingPlatforms) level.floatingPlatforms = [];
    if (level.floatingPlatforms.length < MAX_SAFE_PLATFORMS) {
      const normalizedSpeed =
        plat.speed > 0.12
          ? Number(Math.min(0.06, Math.max(0.025, plat.speed * 0.035)).toFixed(3))
          : Math.max(0.015, plat.speed);
      level.floatingPlatforms.push({ ...plat, speed: normalizedSpeed });
    }
  };

  const ctx: StageBuildCtx = {
    level,
    pal,
    exclams: exclams.length > 0 ? exclams : ['exclam_yellow'],
    exclamCursor: 0,
    enemyPool: enemyPool.length > 0 ? enemyPool : ['galoomba', 'koopa'],
    enemyCursor: 0,
    variant,
    setTile,
    clearGround,
    fillGround,
    addRow,
    addCoinArc,
    addPlatform,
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
      const source = nonBoss.length > 0 ? nonBoss : ['galoomba' as EnemyType];
      const e = source[ctx.enemyCursor % source.length];
      ctx.enemyCursor++;
      return e;
    },
    spawnGroundEnemy: (tx: number, topTileY: number, preferred?: EnemyType[]) => {
      if (level.enemies.length >= MAX_SAFE_ENEMIES - 6) return;
      let type = ctx.nextEnemy(preferred);
      if (NON_GROUND_TYPES.has(type)) {
        type =
          ctx.enemyPool.find(e => !NON_GROUND_TYPES.has(e)) ??
          (pal.isUnderwater ? 'spike_top' : 'galoomba');
      }
      const hOffset = getEnemyHeightOffset(type);
      level.enemies.push({
        type,
        x: tx * 16,
        y: topTileY * 16 - hOffset,
        facing: 'left',
      });
    },
    spawnAirOrWaterEnemy: (tx: number, ty: number, preferred?: EnemyType[]) => {
      if (level.enemies.length >= MAX_SAFE_ENEMIES - 6) return;
      let type = ctx.nextEnemy(preferred);
      if (preferred && preferred.length > 0 && !ctx.enemyPool.includes(type)) {
        type = preferred[0];
      }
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
  const { pal, setTile, clearGround, fillGround, addRow, addCoinArc, addPlatform } = ctx;
  const endX = startX + span - 1;
  const midX = Math.floor((startX + endX) / 2);
  const bump = (actIndex + ctx.variant) % 2;

  // Single-row ceiling in indoor caves/houses/castles saves 720+ blocks across 720 columns (well within Firestore 6400 limit)
  if (pal.isCaveCeiling && !pal.isUnderwater) {
    addRow(startX, endX, 0, pal.subTile);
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
      if (actIndex % 2 === 0) placeEx(startX + 6, h1 - 4);
      fillGround(startX + 14, endX - 3, 12 - (1 - bump));
      clearGround(startX + 11, startX + 13, pal.useLavaPits);
      addRow(startX + 11, startX + 13, 10, pal.bridgeTile);
      if (actIndex % 2 === 0) addCoinArc(startX + 16, 7, 5, 2);
      ctx.spawnGroundEnemy(startX + 6, h1, ['galoomba', 'shy_guy', 'pokey']);
      ctx.spawnGroundEnemy(endX - 6, 12 - (1 - bump), ['wiggler', 'koopatrol', 'rex']);
      break;
    }

    case 'canopy_dual_route': {
      for (let x = startX + 5; x <= endX - 5; x += 11) {
        for (let y = 7; y <= 12; y++) setTile(x, y, pal.accentTile);
        addRow(x - 3, x + 3, 6 + bump, pal.platformTile);
      }
      addRow(midX - 2, midX + 2, 10, 'question', 'coin');
      if (actIndex % 2 === 1) placeEx(midX, 3 + bump);
      if (actIndex % 2 === 0) addCoinArc(startX + 4, 4, 6, 1);
      ctx.spawnGroundEnemy(startX + 8, 13, ['wiggler', 'galoomba', 'shy_guy']);
      ctx.spawnGroundEnemy(midX + 3, 6 + bump, ['para_goomba', 'paratroopa', 'boomerang_bro']);
      ctx.spawnAirOrWaterEnemy(endX - 7, 4, ['lakitu', 'para_goomba', 'fuzzy']);
      break;
    }

    case 'turn_block_skybridge': {
      clearGround(startX + 4, endX - 4, pal.useLavaPits);
      addRow(startX + 2, startX + 4, 11, pal.platformTile);
      addRow(startX + 6, startX + 11, 10 - bump, 'turn_block');
      addRow(startX + 13, startX + 16, 9, pal.platformTile);
      setTile(startX + 14, 9, 'note_block');
      addRow(startX + 18, endX - 5, 8 + bump, 'turn_block');
      if (actIndex % 2 === 0) placeEx(startX + 14, 5);
      addCoinArc(startX + 6, 6, 5, 2);
      ctx.spawnAirOrWaterEnemy(startX + 15, 5, ['para_goomba', 'fuzzy', 'paratroopa', 'boo']);
      break;
    }

    case 'moving_gorge': {
      clearGround(startX + 4, endX - 3, pal.useLavaPits);
      addRow(startX + 1, startX + 4, 12, pal.topTile);
      addPlatform({ x: (startX + 6) * 16, y: (11 - bump) * 16, width: 48, axis: 'horizontal', range: 44, speed: 1.25 });
      addPlatform({ x: (midX + 1) * 16, y: 9 * 16, width: 48, axis: 'vertical', range: 40, speed: 1.1 });
      addRow(midX - 1, midX + 1, 6, pal.accentTile);
      if (actIndex % 3 === 0) placeEx(midX, 3);
      if (actIndex % 2 === 1) addCoinArc(startX + 7, 7, 4, 2);
      ctx.spawnAirOrWaterEnemy(midX + 4, 5, ['fuzzy', 'para_goomba', 'boo', 'lava_bubble']);
      break;
    }

    case 'pyramid_zig_zag': {
      const baseTop = 11;
      addRow(startX + 3, startX + 14, baseTop, pal.topTile);
      addRow(startX + 6, startX + 11, baseTop - 2, pal.platformTile);
      addRow(startX + 8, startX + 10, baseTop - 4, pal.accentTile);
      clearGround(startX + 16, startX + 20, pal.useLavaPits);
      addRow(startX + 17, startX + 19, 10, pal.bridgeTile);
      addRow(startX + 21, endX - 2, 10 + bump, pal.platformTile);
      if (actIndex % 2 === 0) placeEx(startX + 9, 4);
      ctx.spawnGroundEnemy(startX + 4, baseTop, ['pokey', 'shy_guy', 'galoomba']);
      ctx.spawnGroundEnemy(startX + 23, 10 + bump, ['fire_bro', 'spike_top', 'bob_omb']);
      break;
    }

    case 'pipe_garden': {
      const hA = 2 + bump;
      const hB = 3 + ((actIndex + 1) % 2);
      placePipe(ctx.level.tiles, startX + 4, 12, hA);
      placePipe(ctx.level.tiles, startX + 12, 12, hB);
      addRow(startX + 16, startX + 21, 9 - bump, pal.platformTile);
      if (actIndex % 2 === 1) placeEx(startX + 18, 6);
      placePipe(ctx.level.tiles, endX - 5, 12, 3);
      ctx.spawnGroundEnemy(startX + 8, 13, ['galoomba', 'wiggler', 'shy_guy']);
      ctx.spawnGroundEnemy(startX + 18, 9 - bump, ['boomerang_bro', 'bob_omb']);
      break;
    }

    case 'note_bounce_tower': {
      addRow(startX + 3, startX + 5, 11, 'note_block');
      addRow(startX + 8, startX + 13, 8, pal.platformTile);
      addRow(startX + 15, startX + 17, 6, 'note_block');
      addRow(startX + 20, endX - 3, 9 - bump, pal.platformTile);
      if (actIndex % 2 === 0) placeEx(startX + 10, 4);
      setTile(startX + 11, 4, 'question', 'coin');
      ctx.spawnGroundEnemy(startX + 10, 8, ['para_goomba', 'sumo_bro', 'shy_guy']);
      ctx.spawnGroundEnemy(endX - 6, 9 - bump, ['koopatrol', 'boomerang_bro']);
      break;
    }

    case 'pit_bridge_gauntlet': {
      clearGround(startX + 4, endX - 3, pal.useLavaPits);
      addRow(startX + 4, startX + 11, 11 - bump, pal.bridgeTile);
      addRow(startX + 13, startX + 16, 9, pal.platformTile);
      if (actIndex % 2 === 1) placeEx(startX + 14, 5);
      addRow(startX + 18, endX - 3, 10 + bump, pal.bridgeTile);
      ctx.spawnGroundEnemy(startX + 8, 11 - bump, ['shy_guy', 'bob_omb', 'galoomba']);
      ctx.spawnGroundEnemy(startX + 21, 10 + bump, ['fire_bro', 'koopatrol', 'boomerang_bro']);
      break;
    }

    case 'chain_chomp_alley': {
      addRow(startX + 4, startX + 8, 9, pal.platformTile);
      setTile(startX + 6, 9, 'question', 'coin');
      clearGround(startX + 12, startX + 16, pal.useLavaPits);
      addRow(startX + 13, startX + 15, 10, pal.bridgeTile);
      addRow(startX + 18, endX - 4, 8 + bump, pal.accentTile);
      if (actIndex % 2 === 0) placeEx(startX + 20, 5);
      ctx.spawnGroundEnemy(startX + 10, 13, ['chain_chomp']);
      ctx.spawnGroundEnemy(endX - 6, 8 + bump, ['bob_omb', 'spike_top', 'koopatrol']);
      break;
    }

    case 'bro_citadel_terrace': {
      addRow(startX + 4, startX + 11, 9, pal.platformTile);
      addRow(startX + 14, startX + 22, 7, pal.accentTile);
      addRow(startX + 15, startX + 21, 10, 'turn_block');
      if (actIndex % 2 === 1) placeEx(startX + 18, 4);
      ctx.spawnGroundEnemy(startX + 7, 9, ['fire_bro', 'boomerang_bro', 'sumo_bro']);
      ctx.spawnGroundEnemy(startX + 18, 7, ['sumo_bro', 'koopatrol', 'boomerang_bro']);
      ctx.spawnGroundEnemy(endX - 5, 13, ['galoomba', 'shy_guy']);
      break;
    }

    case 'pokey_dune_ridge': {
      fillGround(startX + 3, startX + 10, 11);
      clearGround(startX + 12, startX + 15, false);
      addRow(startX + 12, startX + 15, 10, 'note_block');
      fillGround(startX + 17, endX - 3, 12 - bump);
      if (actIndex % 2 === 0) placeEx(midX, 6);
      ctx.spawnGroundEnemy(startX + 6, 11, ['pokey']);
      ctx.spawnGroundEnemy(endX - 7, 12 - bump, ['pokey', 'fire_bro', 'chain_chomp']);
      break;
    }

    case 'stalactite_tunnel': {
      for (let x = startX + 4; x <= endX - 4; x += 6) {
        const len = 1 + ((x + ctx.variant) % 3);
        for (let y = 1; y <= 1 + len; y++) setTile(x, y, pal.subTile);
      }
      addRow(startX + 6, startX + 13, 10, pal.platformTile);
      if (actIndex % 2 === 0) placeEx(startX + 10, 6);
      clearGround(startX + 15, startX + 18, false);
      addRow(startX + 15, startX + 18, 11, 'turn_block');
      addRow(startX + 20, endX - 3, 10, pal.platformTile);
      ctx.spawnGroundEnemy(startX + 9, 10, ['spike_top', 'buzzy_beetle', 'bob_omb']);
      ctx.spawnAirOrWaterEnemy(endX - 8, 4, ['swoop', 'fuzzy']);
      break;
    }

    case 'subterranean_chasm_bridge': {
      clearGround(startX + 4, endX - 4, false);
      addRow(startX + 4, startX + 10, 11, pal.bridgeTile);
      addPlatform({ x: (startX + 13) * 16, y: 10 * 16, width: 48, axis: 'horizontal', range: 44, speed: 1.2 });
      addRow(startX + 20, endX - 4, 10 - bump, pal.platformTile);
      if (actIndex % 2 === 1) placeEx(startX + 22, 6);
      ctx.spawnGroundEnemy(startX + 7, 11, ['shy_guy', 'bob_omb', 'galoomba']);
      ctx.spawnGroundEnemy(startX + 23, 10 - bump, ['koopatrol', 'fire_bro', 'spike_top']);
      break;
    }

    case 'crystal_vault_maze': {
      addRow(startX + 3, endX - 3, 8, pal.platformTile);
      setTile(startX + 10, 8, 'turn_block');
      setTile(startX + 11, 8, 'turn_block');
      setTile(startX + 20, 8, 'turn_block');
      if (actIndex % 2 === 0) placeEx(midX, 5);
      setTile(midX - 2, 10, 'question', 'coin');
      setTile(midX + 2, 10, 'question', 'coin');
      ctx.spawnGroundEnemy(startX + 8, 13, ['bob_omb', 'spike_top']);
      ctx.spawnGroundEnemy(startX + 16, 8, ['magikoopa', 'fire_bro', 'shy_guy']);
      break;
    }

    case 'thwomp_corridor': {
      addRow(startX + 4, startX + 22, 9, pal.accentTile);
      ctx.level.tiles[9][startX + 12] = null;
      ctx.level.tiles[9][startX + 13] = null;
      ctx.level.tiles[9][startX + 14] = null;
      setTile(startX + 12, 11, 'turn_block');
      setTile(startX + 13, 11, 'turn_block');
      setTile(startX + 14, 11, 'turn_block');
      if (actIndex % 2 === 1) placeEx(startX + 7, 6);
      ctx.spawnAirOrWaterEnemy(startX + 13, 4, ['thwomp']);
      ctx.spawnGroundEnemy(startX + 19, 9, ['koopatrol', 'spike_top', 'dry_bones']);
      break;
    }

    case 'pipe_foundry': {
      clearGround(startX + 7, startX + 10, false);
      clearGround(startX + 17, startX + 20, false);
      placePipe(ctx.level.tiles, startX + 3, 12, 2);
      placePipe(ctx.level.tiles, startX + 12, 12, 4);
      placePipe(ctx.level.tiles, startX + 22, 12, 3);
      addRow(startX + 7, startX + 10, 10, 'note_block');
      addRow(startX + 17, startX + 20, 9, pal.platformTile);
      if (actIndex % 2 === 0) placeEx(startX + 18, 6);
      ctx.spawnGroundEnemy(startX + 15, 13, ['bob_omb', 'chain_chomp', 'fire_bro']);
      break;
    }

    case 'swoop_cavern': {
      addRow(startX + 5, startX + 14, 10, pal.platformTile);
      clearGround(startX + 16, startX + 20, false);
      addRow(startX + 17, startX + 19, 9, pal.bridgeTile);
      if (actIndex % 2 === 0) placeEx(startX + 9, 6);
      ctx.spawnAirOrWaterEnemy(startX + 8, 2, ['swoop']);
      ctx.spawnAirOrWaterEnemy(endX - 6, 3, ['swoop', 'fuzzy']);
      ctx.spawnGroundEnemy(startX + 11, 10, ['spike_top', 'shy_guy']);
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
      if (actIndex % 2 === 0) placeEx(midX, 7);
      ctx.spawnAirOrWaterEnemy(startX + 8, 6, ['urchin', 'cheep_cheep']);
      ctx.spawnAirOrWaterEnemy(midX + 3, 8, ['torpedo_ted', 'fast_cheep']);
      ctx.spawnAirOrWaterEnemy(endX - 5, 5, ['blooper', 'urchin']);
      break;
    }

    case 'sunken_wreck_hull': {
      addRow(startX + 4, endX - 4, 4, 'wood_plank');
      addRow(startX + 4, endX - 4, 10, 'wood_plank');
      for (let y = 5; y <= 9; y++) {
        if (y !== 7 && y !== 8) setTile(startX + 4, y, 'wood_plank');
        if (y !== 6 && y !== 7) setTile(endX - 4, y, 'wood_plank');
      }
      if (actIndex % 2 === 1) placeEx(midX, 7);
      ctx.spawnAirOrWaterEnemy(startX + 10, 7, ['urchin', 'blooper']);
      ctx.spawnAirOrWaterEnemy(endX - 7, 6, ['torpedo_ted', 'fast_cheep']);
      break;
    }

    case 'abyssal_trench': {
      clearGround(startX + 5, endX - 5, false);
      addRow(startX + 7, startX + 12, 9, 'coral');
      addRow(startX + 16, startX + 21, 7, 'coral');
      if (actIndex % 2 === 0) placeEx(startX + 18, 4);
      ctx.spawnAirOrWaterEnemy(startX + 9, 11, ['urchin', 'cheep_cheep']);
      ctx.spawnAirOrWaterEnemy(startX + 14, 6, ['torpedo_ted']);
      ctx.spawnAirOrWaterEnemy(endX - 7, 10, ['fuzzy', 'blooper']);
      break;
    }

    case 'kelp_slalom': {
      for (let i = 0; i < 3; i++) {
        const px = startX + 5 + i * 8;
        placePipe(ctx.level.tiles, px, 12, 2 + (i % 3));
      }
      addRow(midX - 2, midX + 2, 5, 'coral');
      if (actIndex % 2 === 1) placeEx(midX, 3);
      ctx.spawnAirOrWaterEnemy(startX + 9, 5, ['urchin', 'cheep_cheep']);
      ctx.spawnAirOrWaterEnemy(startX + 18, 7, ['torpedo_ted', 'blooper']);
      break;
    }

    case 'torpedo_trench': {
      addRow(startX + 5, startX + 11, 8, 'coral');
      addRow(startX + 15, endX - 4, 5 + bump, 'coral');
      if (actIndex % 2 === 0) placeEx(startX + 8, 5);
      ctx.spawnAirOrWaterEnemy(startX + 12, 10, ['torpedo_ted']);
      ctx.spawnAirOrWaterEnemy(endX - 6, 7, ['urchin', 'torpedo_ted']);
      ctx.spawnGroundEnemy(startX + 8, 8, ['spike_top']);
      break;
    }

    case 'haunted_gallery': {
      addRow(startX + 4, startX + 14, 9, 'wood_plank');
      addRow(startX + 12, endX - 4, 6, 'ghost_brick');
      addRow(startX + 15, startX + 19, 10, 'turn_block');
      if (actIndex % 2 === 0) placeEx(startX + 17, 3);
      ctx.spawnGroundEnemy(startX + 8, 9, ['magikoopa', 'shy_guy', 'dry_bones']);
      ctx.spawnAirOrWaterEnemy(midX + 2, 5, ['boo', 'fuzzy']);
      break;
    }

    case 'phantom_elevator_hall': {
      clearGround(startX + 5, endX - 5, false);
      addPlatform({ x: (startX + 7) * 16, y: 10 * 16, width: 48, axis: 'vertical', range: 48, speed: 1.15 });
      addPlatform({ x: (midX + 1) * 16, y: 8 * 16, width: 48, axis: 'horizontal', range: 48, speed: 1.25 });
      addRow(midX - 1, midX + 3, 5, 'ghost_brick');
      if (actIndex % 2 === 1) placeEx(midX + 1, 2);
      ctx.spawnAirOrWaterEnemy(startX + 12, 6, ['boo', 'swoop']);
      ctx.spawnAirOrWaterEnemy(endX - 7, 5, ['fuzzy', 'boo']);
      break;
    }

    case 'library_stacks': {
      for (let x = startX + 5; x <= endX - 5; x += 6) {
        const h = 4 + ((x + actIndex) % 3);
        for (let y = 13 - h; y <= 12; y++) setTile(x, y, 'ghost_brick');
      }
      addRow(startX + 6, startX + 10, 7, 'turn_block');
      if (actIndex % 2 === 0) placeEx(midX, 5);
      ctx.spawnAirOrWaterEnemy(startX + 9, 4, ['boo', 'swoop']);
      ctx.spawnGroundEnemy(midX + 3, 13, ['magikoopa', 'bob_omb']);
      break;
    }

    case 'boo_courtyard': {
      clearGround(startX + 6, startX + 10, false);
      clearGround(startX + 17, startX + 21, false);
      addRow(startX + 6, startX + 10, 10, 'bridge');
      addRow(startX + 17, startX + 21, 9, 'bridge');
      addRow(startX + 11, startX + 16, 6, 'ghost_brick');
      if (actIndex % 2 === 1) placeEx(startX + 14, 3);
      ctx.spawnAirOrWaterEnemy(startX + 8, 6, ['boo', 'fuzzy']);
      ctx.spawnAirOrWaterEnemy(startX + 19, 5, ['thwomp', 'swoop']);
      break;
    }

    case 'magikoopa_library': {
      addRow(startX + 4, startX + 11, 10, pal.platformTile);
      addRow(startX + 14, endX - 4, 7, pal.accentTile);
      addRow(startX + 16, startX + 20, 10, 'turn_block');
      if (actIndex % 2 === 0) placeEx(startX + 7, 6);
      ctx.spawnGroundEnemy(startX + 17, 7, ['magikoopa']);
      ctx.spawnAirOrWaterEnemy(startX + 10, 4, ['fuzzy', 'boo']);
      ctx.spawnGroundEnemy(endX - 6, 13, ['koopatrol', 'spike_top']);
      break;
    }

    case 'lava_moat_bridges': {
      clearGround(startX + 4, endX - 4, true);
      addRow(startX + 4, startX + 12, 11, 'bridge');
      addRow(startX + 15, endX - 4, 10 - bump, 'bridge');
      addRow(startX + 11, startX + 15, 7, pal.accentTile);
      if (actIndex % 2 === 0) placeEx(startX + 13, 4);
      ctx.spawnAirOrWaterEnemy(startX + 13, 12, ['lava_bubble']);
      ctx.spawnGroundEnemy(startX + 19, 10 - bump, ['koopatrol', 'fire_bro', 'sumo_bro']);
      break;
    }

    case 'fortress_crushers': {
      addRow(startX + 5, endX - 5, 7, pal.subTile);
      setTile(startX + 10, 10, 'turn_block');
      setTile(startX + 11, 10, 'turn_block');
      if (actIndex % 2 === 1) placeEx(midX, 4);
      ctx.spawnAirOrWaterEnemy(startX + 10, 4, ['thwomp']);
      ctx.spawnAirOrWaterEnemy(endX - 8, 4, ['thwomp']);
      ctx.spawnGroundEnemy(midX + 2, 13, ['koopatrol', 'bob_omb', 'spike_top']);
      break;
    }

    case 'magma_stair_climb': {
      clearGround(startX + 3, endX - 3, true);
      addRow(startX + 4, startX + 9, 12, pal.topTile);
      addRow(startX + 11, startX + 16, 10, pal.topTile);
      addRow(startX + 18, startX + 23, 8, pal.topTile);
      addRow(startX + 12, startX + 16, 6, 'turn_block');
      if (actIndex % 2 === 0) placeEx(startX + 20, 5);
      ctx.spawnGroundEnemy(startX + 14, 10, ['fire_bro', 'dry_bones']);
      ctx.spawnGroundEnemy(startX + 21, 8, ['sumo_bro', 'boomerang_bro']);
      break;
    }

    case 'twin_rampart_catwalk': {
      addRow(startX + 4, endX - 4, 7, pal.platformTile);
      clearGround(startX + 8, startX + 13, true);
      clearGround(startX + 19, endX - 5, true);
      addRow(startX + 8, startX + 13, 11, 'bridge');
      addRow(startX + 19, endX - 5, 11, 'bridge');
      if (actIndex % 2 === 1) placeEx(startX + 14, 4);
      ctx.spawnGroundEnemy(startX + 10, 7, ['koopatrol', 'chain_chomp', 'fire_bro']);
      ctx.spawnAirOrWaterEnemy(startX + 21, 12, ['lava_bubble']);
      ctx.spawnGroundEnemy(endX - 7, 7, ['magikoopa', 'boomerang_bro']);
      break;
    }

    case 'lava_platform_gauntlet': {
      clearGround(startX + 4, endX - 3, true);
      addPlatform({ x: (startX + 6) * 16, y: 10 * 16, width: 48, axis: 'horizontal', range: 52, speed: 1.4 });
      addPlatform({ x: (midX + 2) * 16, y: 9 * 16, width: 48, axis: 'vertical', range: 44, speed: 1.25 });
      addRow(midX - 2, midX + 1, 6, 'bridge');
      if (actIndex % 2 === 0) placeEx(midX, 3);
      ctx.spawnAirOrWaterEnemy(startX + 11, 12, ['lava_bubble']);
      ctx.spawnAirOrWaterEnemy(endX - 6, 12, ['lava_bubble']);
      break;
    }
  }
}

function addSecretKeyAlcove(ctx: StageBuildCtx, xStart: number) {
  const { level, pal, setTile, addRow } = ctx;
  const yFloor = pal.isUnderwater ? 6 : 7;
  addRow(xStart, xStart + 10, yFloor, pal.accentTile);
  setTile(xStart + 2, yFloor - 1, 'turn_block');
  level.carryables = [...(level.carryables || []), { kind: 'key', x: (xStart + 3) * 16, y: (yFloor - 2) * 16 }];
  level.keyholes = [...(level.keyholes || []), { x: (xStart + 8) * 16, y: (yFloor - 1) * 16 }];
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
    fillGround(bridgeStart - 8, bridgeStart - 1, 13, 'castle_stone', 'castle_stone');
    clearGround(bridgeStart, axeTx, true);
    addRow(bridgeStart, bridgeEnd, 12, 'bridge');
    addRow(bridgeStart + 3, bridgeStart + 8, 7, 'castle_stone');
    fillGround(axeTx, level.width - 1, 13, 'castle_stone', 'castle_stone');
    addRow(0, level.width - 1, 0, 'castle_stone');

    for (let y = 1; y <= 8; y++) setTile(axeTx, y, 'castle_stone');
    setTile(axeTx, 11, 'axe');
    setTile(axeTx, 12, 'castle_stone');

    level.flagX = 999999;
    level.castleX = (level.width - 5) * 16;

    for (let cx = level.width - 7; cx <= level.width - 3; cx++) {
      for (let cy = 8; cy <= 12; cy++) setTile(cx, cy, 'castle_brick');
    }
    setTile(level.width - 7, 7, 'castle_crenel');
    setTile(level.width - 5, 7, 'castle_crenel');
    setTile(level.width - 3, 7, 'castle_crenel');

    // Mid-castle Boom Boom + final approach Bowser Jr. + Boss Bowser
    level.enemies.push(
      {
        type: 'boom_boom',
        x: Math.floor(level.width * 0.5) * 16,
        y: 13 * 16 - 24,
        facing: 'left',
      },
      {
        type: 'bowser_jr',
        x: (bridgeStart - 5) * 16,
        y: 13 * 16 - 24,
        facing: 'left',
      }
    );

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

    const hOffset = getEnemyHeightOffset(enemy.type);
    if (!AIR_OR_WATER_ONLY.includes(enemy.type)) {
      if (level.tiles[ty]?.[tx]) level.tiles[ty][tx] = null;
      if (hOffset >= 20 && ty - 1 >= 0 && level.tiles[ty - 1]?.[tx]) {
        level.tiles[ty - 1][tx] = null;
      }
    }

    const isFloatingOrWater = AIR_OR_WATER_ONLY.includes(enemy.type);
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
  level.enemies = safe.slice(0, MAX_SAFE_ENEMIES);
}

function enforcePayloadCaps(level: LevelData, label: string) {
  let blockCount = 0;
  for (let y = 0; y < level.tiles.length; y++) {
    for (let x = 0; x < level.tiles[y].length; x++) {
      if (level.tiles[y][x] !== null) blockCount++;
    }
  }
  if (blockCount > MAX_SAFE_BLOCKS) {
    throw new Error(`[${label}] Block count ${blockCount} exceeds safe budget ${MAX_SAFE_BLOCKS}`);
  }
  if (level.enemies.length > MAX_SAFE_ENEMIES) {
    level.enemies = level.enemies.slice(0, MAX_SAFE_ENEMIES);
  }
  if (level.coins.length > MAX_SAFE_COINS) {
    level.coins = level.coins.slice(0, MAX_SAFE_COINS);
  }
  if (level.floatingPlatforms && level.floatingPlatforms.length > 0) {
    level.floatingPlatforms = level.floatingPlatforms
      .slice(0, MAX_SAFE_PLATFORMS)
      .map(fp => ({
        ...fp,
        speed:
          fp.speed > 0.12
            ? Number(Math.min(0.06, Math.max(0.025, fp.speed * 0.035)).toFixed(3))
            : Math.max(0.015, fp.speed),
      }));
  }
  return blockCount;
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
  const width = MAX_WORLD_STAGE_WIDTH; // 720 tiles

  const level = createBlankCustomLevel(existingLevel.name || node.code, theme, width, existingLevel.id || `hex-${hexId}`);
  level.isCustom = false;
  level.hexId = hexId;
  level.smwNodeId = existingLevel.smwNodeId || node.id;
  if (existingLevel.smwWorldName) level.smwWorldName = existingLevel.smwWorldName;
  if (typeof existingLevel.isFinalCastle === 'boolean') level.isFinalCastle = existingLevel.isFinalCastle;
  level.biomeLabel = existingLevel.biomeLabel || `${node.code} · ${node.title.toUpperCase()}`;
  level.bgColor = existingLevel.bgColor;
  level.musicTrack = theme;
  level.timeLimit = isCastleBoss ? 900 : 840;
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

  // Preserve exclamation block colors from existing JSON (defaulting to yellow + world color)
  const foundExclams: TileType[] = [];
  for (const row of existingLevel.tiles || []) {
    for (const t of row || []) {
      if (t && isSmwExclamTileType(t.type) && !foundExclams.includes(t.type)) {
        foundExclams.push(t.type);
      }
    }
  }

  // Blend existing enemies with curated biome roster featuring the 20 new monsters & opponents
  const biomeRoster = getBiomeEnemyRoster(theme, worldNum);
  const combinedPool: EnemyType[] = [...biomeRoster];
  for (const e of existingLevel.enemies || []) {
    if (e.type !== 'bowser' && !combinedPool.includes(e.type)) {
      combinedPool.push(e.type);
    }
  }

  // Pick a unique 22-act module sequence across the 720 columns
  const ACT_COUNT = 22;
  const pool = MODULES_BY_THEME[theme] || MODULES_BY_THEME.overworld;
  const mods: ModuleKind[] = [];
  let offset = stageIndex;
  for (let attempt = 0; attempt < 120; attempt++) {
    mods.length = 0;
    const step = 1 + (attempt % Math.max(1, pool.length - 1));
    const twist = Math.floor(attempt / Math.max(1, pool.length));
    for (let act = 0; act < ACT_COUNT; act++) {
      const idx = (offset + act * step + ((act % 3 === 0 ? twist : 0))) % pool.length;
      mods.push(pool[idx]);
    }
    const sig = `${theme}:${mods.join('|')}`;
    if (!usedModuleSignatures.has(sig)) {
      usedModuleSignatures.add(sig);
      break;
    }
    offset++;
  }

  const ctx = makeBuildCtx(level, pal, foundExclams, combinedPool, stageIndex);

  // Start zone (0..11)
  ctx.fillGround(0, 11, 13);
  if (pal.isCaveCeiling && !pal.isUnderwater) {
    ctx.addRow(0, 11, 0, pal.subTile);
  }
  const introMsg = sanitizeMessageBlockText(
    `${node.code} - ${node.title}: ${node.subtitle || 'Boa sorte na longa travessia de 45 telas!'}`
  );
  ctx.setTile(6, 9, 'message_block', 'none', { message: introMsg });

  const startX = 12;
  const endReserved = isCastleBoss ? 25 : 22;
  const usable = width - startX - endReserved;
  const actSpan = Math.floor(usable / ACT_COUNT);

  for (let i = 0; i < ACT_COUNT; i++) {
    const ax = startX + i * actSpan;
    const span = i === ACT_COUNT - 1 ? width - endReserved - ax : actSpan;
    buildModule(ctx, mods[i], ax, span, i);
  }

  // 3 evenly spaced checkpoints across 720 tiles
  const cpActs = [6, 12, 17];
  level.checkpoints = cpActs.map(actIdx => {
    const cpTx = startX + actSpan * actIdx + 1;
    ctx.fillGround(cpTx - 1, cpTx + 2, 13);
    return { x: cpTx * 16, respawnPos: { x: cpTx * 16, y: 12 * 16 }, visible: true };
  });

  // Preserve secret exit Key + Keyhole for secret nodes (2-2, 3-3, 4-3, 5-3, 6-3/0224, 7-2/022E, 8-2/0348, 9-2/0320)
  const hasSecretKey =
    hexId === '0224' ||
    hexId === '022E' ||
    hexId === '0348' ||
    hexId === '0320' ||
    ((existingLevel.carryables || []).some(c => c.kind === 'key') && (existingLevel.keyholes?.length ?? 0) > 0);
  if (hasSecretKey) {
    const keyTx = startX + actSpan * 15 + 4;
    ctx.fillGround(keyTx - 3, keyTx + 12, 13);
    addSecretKeyAlcove(ctx, keyTx);
  }

  // Add mid-stage Boom Boom sentinel in fortresses/ghost houses/late worlds (non-boss)
  if (!isCastleBoss && (worldNum >= 5 || theme === 'ghost_house' || theme === 'volcano')) {
    const guardianTx = startX + actSpan * 19 + 10;
    ctx.fillGround(guardianTx - 3, guardianTx + 3, 13);
    level.enemies.push({
      type: 'boom_boom',
      x: guardianTx * 16,
      y: 13 * 16 - 24,
      facing: 'left',
    });
  }

  // Late-world vanguard Bowser Jr. on World 6/7 non-boss gauntlets
  if (!isCastleBoss && worldNum >= 6 && theme !== 'underwater') {
    const jrTx = startX + actSpan * 21 + 8;
    ctx.fillGround(jrTx - 2, jrTx + 2, 13);
    level.enemies.push({
      type: 'bowser_jr',
      x: jrTx * 16,
      y: 13 * 16 - 24,
      facing: 'left',
    });
  }

  // 4 W-Coins distributed evenly across the 45 screens
  const wOffsets = [0.16, 0.39, 0.63, 0.85];
  level.wCoins = wOffsets.map((ratio, idx) => {
    const wx = Math.round(startX + usable * ratio);
    const wy = pal.isUnderwater ? 4 + (idx % 3) * 2 : 4 + (idx % 2) * 2;
    return { x: wx * 16 + 2, y: wy * 16 };
  });

  finalizeGoal(ctx, isCastleBoss, node.bossName);
  sanitizeEnemiesOnGrid(level);
  enforcePayloadCaps(level, `${hexId} ${node.code}`);

  return level;
}

function buildMaximizedSwitchPalace(
  color: 'yellow' | 'green' | 'red' | 'pink' | 'blue',
  existingLevel: LevelData
): LevelData {
  const configs: Record<
    'yellow' | 'green' | 'red' | 'pink' | 'blue',
    {
      topTile: TileType;
      subTile: TileType;
      platTile: TileType;
      bridgeTile: TileType;
      enemies: EnemyType[];
      msg: string;
      exclam: TileType;
    }
  > = {
    yellow: {
      topTile: 'underground_ground',
      subTile: 'hard_block',
      platTile: 'brick',
      bridgeTile: 'bridge',
      enemies: ['galoomba', 'shy_guy', 'para_goomba', 'koopa', 'spike_top', 'chain_chomp', 'boomerang_bro'],
      msg: 'Palacio Amarelo Expandido (45 telas)! Ative o interruptor para liberar blocos [!] amarelos.',
      exclam: 'exclam_yellow',
    },
    green: {
      topTile: 'underground_ground',
      subTile: 'moss_stone',
      platTile: 'wood_plank',
      bridgeTile: 'bridge',
      enemies: ['wiggler', 'galoomba', 'para_goomba', 'shy_guy', 'monty_mole', 'boomerang_bro', 'fuzzy'],
      msg: 'Palacio Verde Expandido (45 telas)! Ative o interruptor gigante para liberar penas nos blocos [!] verdes.',
      exclam: 'exclam_green',
    },
    red: {
      topTile: 'underground_ground',
      subTile: 'underground_brick',
      platTile: 'hard_block',
      bridgeTile: 'bridge',
      enemies: ['fire_bro', 'koopatrol', 'bob_omb', 'chain_chomp', 'spike_top', 'sumo_bro', 'shy_guy'],
      msg: 'Palacio Vermelho Expandido (45 telas)! Flores de fogo aguardam atras dos blocos [!] vermelhos.',
      exclam: 'exclam_red',
    },
    pink: {
      topTile: 'underground_ground',
      subTile: 'ghost_brick',
      platTile: 'note_block',
      bridgeTile: 'wood_plank',
      enemies: ['fuzzy', 'para_goomba', 'magikoopa', 'swoop', 'galoomba', 'shy_guy', 'boomerang_bro'],
      msg: 'Palacio Rosa Expandido (45 telas)! Salte pelos blocos musicais ate o interruptor [!] rosa.',
      exclam: 'exclam_pink',
    },
    blue: {
      topTile: 'underground_ground',
      subTile: 'ice_block',
      platTile: 'ice_block',
      bridgeTile: 'bridge',
      enemies: ['sumo_bro', 'koopatrol', 'spike_top', 'chain_chomp', 'bob_omb', 'boomerang_bro', 'chargin_chuck'],
      msg: 'Palacio Azul Expandido (45 telas)! Domine o gelo e os oponentes blindados ate o interruptor azul.',
      exclam: 'exclam_blue',
    },
  };

  const cfg = configs[color];
  const width = MAX_WORLD_STAGE_WIDTH; // 720
  const level = createBlankCustomLevel(existingLevel.name, 'underground', width, existingLevel.id);
  level.isCustom = false;
  level.hexId = existingLevel.hexId;
  level.smwNodeId = existingLevel.smwNodeId || `wiki-switch-${color}`;
  level.smwWorldName = existingLevel.smwWorldName || 'Ilha WikiWorldWeb';
  level.isFinalCastle = false;
  level.biomeLabel = existingLevel.biomeLabel;
  level.bgColor = '#0c1230';
  level.musicTrack = 'bonus';
  level.useBonusBackdrop = true;
  level.timeLimit = 840;
  level.flagX = 999999;
  level.castleX = 999999;
  level.floatingPlatforms = [];
  level.coins = [];
  level.wCoins = [];
  level.enemies = [];

  const pal: PaletteConfig = {
    topTile: cfg.topTile,
    subTile: cfg.subTile,
    platformTile: cfg.platTile,
    accentTile: cfg.platTile,
    bridgeTile: cfg.bridgeTile,
    useLavaPits: false,
    isUnderwater: false,
    lowGravity: false,
    isCaveCeiling: true,
  };

  const variantIdx = ['yellow', 'green', 'red', 'pink', 'blue'].indexOf(color) + 7;
  const ctx = makeBuildCtx(level, pal, [cfg.exclam], cfg.enemies, variantIdx);
  ctx.fillGround(0, 13, 13);
  ctx.addRow(0, 13, 0, cfg.subTile);
  ctx.setTile(7, 9, 'message_block', 'none', { message: sanitizeMessageBlockText(cfg.msg) });

  const palaceModsByColor: Record<typeof color, ModuleKind[]> = {
    yellow: ['rolling_terraces', 'turn_block_skybridge', 'pipe_foundry', 'chain_chomp_alley', 'note_bounce_tower'],
    green: ['note_bounce_tower', 'canopy_dual_route', 'turn_block_skybridge', 'moving_gorge', 'bro_citadel_terrace'],
    red: ['bro_citadel_terrace', 'thwomp_corridor', 'chain_chomp_alley', 'pit_bridge_gauntlet', 'pipe_foundry'],
    pink: ['note_bounce_tower', 'phantom_elevator_hall', 'turn_block_skybridge', 'swoop_cavern', 'moving_gorge'],
    blue: ['crystal_vault_maze', 'bro_citadel_terrace', 'moving_gorge', 'subterranean_chasm_bridge', 'thwomp_corridor'],
  };

  const seq = palaceModsByColor[color];
  const ACT_COUNT = 22;
  const startX = 14;
  const endReserved = 26;
  const usable = width - startX - endReserved;
  const actSpan = Math.floor(usable / ACT_COUNT);
  for (let i = 0; i < ACT_COUNT; i++) {
    const ax = startX + i * actSpan;
    const span = i === ACT_COUNT - 1 ? width - endReserved - ax : actSpan;
    buildModule(ctx, seq[(i + variantIdx) % seq.length], ax, span, i);
  }

  // Boom Boom guarding palace foyer before final unobstructed Switch Dais
  const guardTx = width - 38;
  ctx.fillGround(guardTx - 4, guardTx + 4, 13);
  level.enemies.push({
    type: 'boom_boom',
    x: guardTx * 16,
    y: 13 * 16 - 24,
    facing: 'left',
  });

  // Switch Dais room at end (clean, unobstructed around switch tile)
  const swX = width - 13;
  ctx.fillGround(width - 26, width - 1, 13);
  ctx.addRow(width - 26, width - 1, 0, cfg.subTile);
  for (let x = swX - 5; x <= swX + 5; x++) {
    ctx.setTile(x, 11, cfg.topTile);
    ctx.setTile(x, 12, cfg.subTile);
  }
  ctx.setTile(swX, 10, `${color}_switch` as TileType);
  for (let x = width - 3; x < width; x++) {
    for (let y = 1; y <= 12; y++) ctx.setTile(x, y, cfg.subTile);
  }

  level.wCoins = [0.16, 0.39, 0.62, 0.85].map((r, i) => ({
    x: Math.round(startX + usable * r) * 16 + 2,
    y: (4 + (i % 2) * 2) * 16,
  }));
  level.checkpoints = [6, 12, 17].map(a => {
    const tx = startX + a * actSpan + 1;
    ctx.fillGround(tx - 1, tx + 2, 13);
    return { x: tx * 16, respawnPos: { x: tx * 16, y: 12 * 16 }, visible: true };
  });

  sanitizeEnemiesOnGrid(level);
  // Keep final dais completely free of enemies so switch test is always clean
  level.enemies = level.enemies.filter(e => e.x < (width - 25) * 16);
  enforcePayloadCaps(level, `wiki-switch-${color}`);
  return level;
}

function buildWorld1OverworldMaximized(existing: LevelData): LevelData {
  const width = MAX_WORLD_STAGE_WIDTH; // 720
  const level = createBlankCustomLevel(existing.name || 'W-1', 'overworld', width, existing.id || 'smw-wiki-1');
  level.isCustom = false;
  level.hexId = '0105';
  level.smwNodeId = 'wiki-1-overworld';
  level.smwWorldName = existing.smwWorldName || 'Ilha WikiWorldWeb';
  level.biomeLabel = existing.biomeLabel || "WIKIWORLDWEB · YOSHI'S ISLAND (EXTENDIDA)";
  level.bgColor = existing.bgColor || '#5c94fc';
  level.musicTrack = 'overworld';
  level.timeLimit = 840;
  level.floatingPlatforms = [];
  level.coins = [];
  level.wCoins = [];
  level.enemies = [];

  // Copy preserved hand-crafted opening 0..152 from existing W-1
  const copyWidth = Math.min(152, existing.width);
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < copyWidth; x++) {
      const tile = existing.tiles[y]?.[x];
      if (!tile) {
        level.tiles[y][x] = null;
        continue;
      }
      // Remove the old intermediate warp pipe tile if moving exit onward (keep pipe at x=1,y=3!)
      level.tiles[y][x] = { ...tile };
    }
  }
  for (const c of existing.coins || []) {
    if (c.x < copyWidth * 16) level.coins.push({ ...c });
  }
  for (const fp of existing.floatingPlatforms || []) {
    if (fp.x < copyWidth * 16) level.floatingPlatforms.push({ ...fp });
  }
  for (const e of existing.enemies || []) {
    if (e.x < copyWidth * 16) level.enemies.push({ ...e });
  }
  // Also sprinkle signature new overworld enemies inside x=20..150
  level.enemies.push(
    { type: 'galoomba', x: 24 * 16, y: 12 * 16, facing: 'left' },
    { type: 'shy_guy', x: 58 * 16, y: 12 * 16, facing: 'left' },
    { type: 'para_goomba', x: 96 * 16, y: 8 * 16, facing: 'left' },
    { type: 'wiggler', x: 132 * 16, y: 12 * 16, facing: 'left' }
  );

  // Preserve blue P-Switch
  level.carryables = (existing.carryables || []).filter(c => c.kind === 'p_switch_blue');
  if (level.carryables.length === 0) {
    level.carryables = [{ kind: 'p_switch_blue', x: 109 * 16, y: 12 * 16 }];
  }

  // Extend from x=152..697 using rich Overworld modules + new enemies!
  const pal = getPaletteForTheme('overworld');
  const w1Pool: EnemyType[] = [
    'galoomba',
    'shy_guy',
    'para_goomba',
    'wiggler',
    'chain_chomp',
    'boomerang_bro',
    'lakitu',
    'bob_omb',
    'koopa',
    'red_koopa',
    'paratroopa',
  ];
  const ctx = makeBuildCtx(level, pal, ['exclam_yellow'], w1Pool, 101);
  const extStart = 152;
  const endReserved = 22;
  const ACT_COUNT = 18;
  const usable = width - extStart - endReserved;
  const actSpan = Math.floor(usable / ACT_COUNT);
  const w1Mods: ModuleKind[] = [
    'rolling_terraces',
    'canopy_dual_route',
    'pipe_garden',
    'chain_chomp_alley',
    'turn_block_skybridge',
    'note_bounce_tower',
    'moving_gorge',
    'bro_citadel_terrace',
    'pit_bridge_gauntlet',
  ];
  for (let i = 0; i < ACT_COUNT; i++) {
    const ax = extStart + i * actSpan;
    const span = i === ACT_COUNT - 1 ? width - endReserved - ax : actSpan;
    buildModule(ctx, w1Mods[i % w1Mods.length], ax, span, i);
  }

  // Preserve smw-wiki-1-secret pipe warp at (1,3) AND place hex:0201 warp pipe in optional sub-pipe at x=686
  const secretWarp = (existing.pipeWarps || []).find(pw => pw.toLevel === 'smw-wiki-1-secret');
  const subworldWarp = (existing.pipeWarps || []).find(pw => pw.toLevel === 'hex:0201' || pw.targetHex === '0201');
  const pipeX = width - 34;
  ctx.fillGround(pipeX - 4, pipeX + 5, 13);
  placePipe(level.tiles, pipeX, 12, 2, true);
  level.tiles[9][pipeX] = null;
  level.tiles[9][pipeX + 1] = null;

  level.pipeWarps = [];
  if (secretWarp) {
    level.pipeWarps.push(secretWarp);
  } else {
    level.pipeWarps.push({
      from: { x: 16, y: 48, width: 32, height: 16 },
      toLevel: 'smw-wiki-1-secret',
      toPos: { x: 64, y: 192 },
      type: 'down',
    });
  }
  level.pipeWarps.push({
    from: { x: pipeX * 16, y: 10 * 16, width: 32, height: 16 },
    toLevel: 'hex:0201',
    targetHex: '0201',
    toPos: subworldWarp?.toPos || { x: 48, y: 176 },
    type: 'down',
    entryMode: 'pipe',
    destPipeDir: 'up',
  });

  // 3 checkpoints across the 720 columns
  level.checkpoints = [
    { x: 112 * 16, respawnPos: { x: 112 * 16, y: 12 * 16 }, visible: true },
    { x: 340 * 16, respawnPos: { x: 340 * 16, y: 12 * 16 }, visible: true },
    { x: 540 * 16, respawnPos: { x: 540 * 16, y: 12 * 16 }, visible: true },
  ];
  for (const cp of level.checkpoints) {
    ctx.fillGround(Math.floor(cp.x / 16) - 1, Math.floor(cp.x / 16) + 2, 13);
  }

  // 4 W-Coins spread across the entire 720-column adventure
  level.wCoins = [
    { x: 20 * 16, y: 6 * 16 },
    { x: 240 * 16, y: 4 * 16 },
    { x: 455 * 16, y: 5 * 16 },
    { x: 640 * 16, y: 4 * 16 },
  ];

  finalizeGoal(ctx, false);
  sanitizeEnemiesOnGrid(level);
  enforcePayloadCaps(level, 'wiki-1-overworld');
  return level;
}

function buildWiki2CavernaMaximized(existing: LevelData): LevelData {
  const width = MAX_WORLD_STAGE_WIDTH; // 720
  const level = createBlankCustomLevel(existing.name || 'W-2', 'underground', width, existing.id || 'smw-wiki-2');
  level.isCustom = false;
  level.hexId = '0106';
  level.smwNodeId = 'wiki-2-caverna';
  level.smwWorldName = existing.smwWorldName || 'Ilha WikiWorldWeb';
  level.biomeLabel = 'WIKIWORLDWEB · CAVERNA SUBTERRÂNEA PROFUNDA';
  level.bgColor = '#000000';
  level.musicTrack = 'underground';
  level.timeLimit = 840;
  level.floatingPlatforms = [];
  level.coins = [];
  level.wCoins = [];
  level.enemies = [];

  const pal = getPaletteForTheme('underground');
  const pool: EnemyType[] = [
    'swoop',
    'spike_top',
    'bob_omb',
    'shy_guy',
    'galoomba',
    'chain_chomp',
    'fire_bro',
    'koopatrol',
    'buzzy_beetle',
    'thwomp',
    'magikoopa',
  ];
  const ctx = makeBuildCtx(level, pal, ['exclam_yellow'], pool, 202);
  ctx.fillGround(0, 11, 13);
  ctx.addRow(0, 11, 0, pal.subTile);
  ctx.setTile(6, 9, 'message_block', 'none', {
    message: sanitizeMessageBlockText('Caverna Profunda (45 telas)! Cuidado com os Swoops no teto e cano secreto para Hex 0200.'),
  });
  level.carryables = [{ kind: 'p_switch_cyan', x: 10 * 16, y: 12 * 16 }];

  const ACT_COUNT = 22;
  const startX = 12;
  const endReserved = 28;
  const usable = width - startX - endReserved;
  const actSpan = Math.floor(usable / ACT_COUNT);
  const mods: ModuleKind[] = [
    'stalactite_tunnel',
    'swoop_cavern',
    'subterranean_chasm_bridge',
    'crystal_vault_maze',
    'chain_chomp_alley',
    'thwomp_corridor',
    'pipe_foundry',
    'bro_citadel_terrace',
  ];
  for (let i = 0; i < ACT_COUNT; i++) {
    const ax = startX + i * actSpan;
    const span = i === ACT_COUNT - 1 ? width - endReserved - ax : actSpan;
    buildModule(ctx, mods[i % mods.length], ax, span, i);
  }

  // Boom Boom guarding cavern exit pipe
  const guardTx = width - 40;
  ctx.fillGround(guardTx - 3, guardTx + 3, 13);
  level.enemies.push({ type: 'boom_boom', x: guardTx * 16, y: 13 * 16 - 24, facing: 'left' });

  // Iconic hex:0200 warp pipe near the end (x=688) right before Flagpole (x=709)
  const warpPipeX = width - 32;
  ctx.fillGround(warpPipeX - 4, warpPipeX + 6, 13);
  ctx.addRow(warpPipeX - 4, width - 1, 0, pal.subTile);
  placePipe(level.tiles, warpPipeX, 12, 2, true);
  level.tiles[9][warpPipeX] = null;
  level.tiles[9][warpPipeX + 1] = null;
  level.pipeWarps = [
    {
      from: { x: warpPipeX * 16, y: 10 * 16, width: 32, height: 16 },
      toLevel: 'hex:0200',
      targetHex: '0200',
      toPos: { x: 48, y: 176 },
      type: 'down',
      entryMode: 'pipe',
      destPipeDir: 'up',
    },
  ];

  level.checkpoints = [6, 12, 17].map(a => {
    const tx = startX + a * actSpan + 1;
    ctx.fillGround(tx - 1, tx + 2, 13);
    return { x: tx * 16, respawnPos: { x: tx * 16, y: 12 * 16 }, visible: true };
  });
  level.wCoins = [0.16, 0.39, 0.62, 0.84].map((r, i) => ({
    x: Math.round(startX + usable * r) * 16 + 2,
    y: (5 + (i % 2) * 2) * 16,
  }));

  finalizeGoal(ctx, false);
  sanitizeEnemiesOnGrid(level);
  enforcePayloadCaps(level, 'wiki-2-caverna');
  return level;
}

function buildWiki3AguaMaximized(existing: LevelData): LevelData {
  const width = MAX_WORLD_STAGE_WIDTH; // 720
  const level = createBlankCustomLevel(existing.name || 'W-3', 'underwater', width, existing.id || 'smw-wiki-3');
  level.isCustom = false;
  level.hexId = '0107';
  level.smwNodeId = 'wiki-3-agua';
  level.smwWorldName = existing.smwWorldName || 'Ilha WikiWorldWeb';
  level.biomeLabel = 'WIKIWORLDWEB · RECIFE ABISSAL (45 TELAS)';
  level.bgColor = '#1840b8';
  level.musicTrack = 'underwater';
  level.timeLimit = 840;
  level.floatingPlatforms = [];
  level.coins = [];
  level.wCoins = [];
  level.enemies = [];

  const pal = getPaletteForTheme('underwater');
  const pool: EnemyType[] = [
    'urchin',
    'torpedo_ted',
    'cheep_cheep',
    'fast_cheep',
    'blooper',
    'spike_top',
    'fuzzy',
    'chain_chomp',
  ];
  const ctx = makeBuildCtx(level, pal, ['exclam_yellow'], pool, 303);
  ctx.fillGround(0, 11, 13);
  ctx.setTile(6, 9, 'message_block', 'none', {
    message: sanitizeMessageBlockText('Mar Abissal de 45 telas! Desvie dos Ouricos e Torpedos Ted ate o cano da superficie.'),
  });

  const dryStartTx = width - 25; // 695 * 16 = 11120
  level.dryFinishStartX = dryStartTx * 16;

  const ACT_COUNT = 22;
  const startX = 12;
  const usable = dryStartTx - 12 - startX; // room before exit pipe
  const actSpan = Math.floor(usable / ACT_COUNT);
  const mods: ModuleKind[] = [
    'coral_pillars',
    'torpedo_trench',
    'sunken_wreck_hull',
    'abyssal_trench',
    'kelp_slalom',
  ];
  for (let i = 0; i < ACT_COUNT; i++) {
    const ax = startX + i * actSpan;
    const span = i === ACT_COUNT - 1 ? dryStartTx - 12 - ax : actSpan;
    buildModule(ctx, mods[i % mods.length], ax, span, i);
  }

  // Underwater exit pipe -> dry shore island (695..719)
  const exitPipeX = dryStartTx - 10; // 685
  ctx.fillGround(exitPipeX - 3, dryStartTx - 1, 13);
  placePipe(level.tiles, exitPipeX, 12, 3, true);
  level.tiles[9][exitPipeX] = null;
  level.tiles[9][exitPipeX + 1] = null;

  const emergePipeX = dryStartTx + 3; // 698
  ctx.fillGround(dryStartTx, width - 1, 13, 'grass_ground', 'dirt');
  // Barrier wall separating underwater from dry finish zone
  for (let y = 0; y <= 12; y++) {
    ctx.setTile(dryStartTx - 1, y, 'sea_ground');
  }
  placePipe(level.tiles, emergePipeX, 12, 2, false);

  level.pipeWarps = [
    {
      from: { x: exitPipeX * 16, y: 9 * 16, width: 32, height: 16 },
      toLevel: level.id,
      toPos: { x: emergePipeX * 16 + 8, y: 10 * 16 },
      type: 'down',
      entryMode: 'pipe',
      destPipeDir: 'up',
    },
  ];

  level.checkpoints = [6, 12, 17].map(a => {
    const tx = startX + a * actSpan + 1;
    ctx.fillGround(tx - 1, tx + 2, 13);
    return { x: tx * 16, respawnPos: { x: tx * 16, y: 12 * 16 }, visible: true };
  });
  level.wCoins = [0.16, 0.39, 0.62, 0.85].map((r, i) => ({
    x: Math.round(startX + usable * r) * 16 + 2,
    y: (4 + (i % 3) * 2) * 16,
  }));

  finalizeGoal(ctx, false);
  // Restore grass ground on dry island after finalizeGoal
  ctx.fillGround(dryStartTx, width - 1, 13, 'grass_ground', 'dirt');
  sanitizeEnemiesOnGrid(level);
  // Ensure dry island itself has no water enemies
  level.enemies = level.enemies.filter(e => e.x < (dryStartTx - 2) * 16);
  enforcePayloadCaps(level, 'wiki-3-agua');
  return level;
}

function buildWiki4MansaoMaximized(existing: LevelData): LevelData {
  const width = MAX_WORLD_STAGE_WIDTH; // 720
  const level = createBlankCustomLevel(existing.name || 'W-4', 'ghost_house', width, existing.id || 'smw-wiki-4');
  level.isCustom = false;
  level.hexId = '0108';
  level.smwNodeId = 'wiki-4-mansao';
  level.smwWorldName = existing.smwWorldName || 'Ilha WikiWorldWeb';
  level.biomeLabel = 'WIKIWORLDWEB · MANSÃO FANTASMA LABIRÍNTICA';
  level.bgColor = '#120822';
  level.musicTrack = 'ghost_house';
  level.timeLimit = 840;
  level.floatingPlatforms = [];
  level.coins = [];
  level.wCoins = [];
  level.enemies = [];

  const pal = getPaletteForTheme('ghost_house');
  const pool: EnemyType[] = [
    'boo',
    'swoop',
    'magikoopa',
    'dry_bones',
    'fuzzy',
    'shy_guy',
    'bob_omb',
    'spike_top',
    'thwomp',
  ];
  const ctx = makeBuildCtx(level, pal, ['exclam_yellow'], pool, 404);
  ctx.fillGround(0, 11, 13);
  ctx.addRow(0, 11, 0, pal.subTile);
  ctx.setTile(6, 9, 'message_block', 'none', {
    message: sanitizeMessageBlockText('Mansao Fantasma (45 telas)! Enfrente Magikoopas, Swoops e o guardiao Boom Boom ate a porta de saida.'),
  });

  const dryStartTx = width - 24; // 696 * 16 = 11136 > 160 * 16
  level.dryFinishStartX = dryStartTx * 16;

  const ACT_COUNT = 22;
  const startX = 12;
  const usable = dryStartTx - 10 - startX;
  const actSpan = Math.floor(usable / ACT_COUNT);
  const mods: ModuleKind[] = [
    'haunted_gallery',
    'magikoopa_library',
    'phantom_elevator_hall',
    'library_stacks',
    'boo_courtyard',
    'swoop_cavern',
    'turn_block_skybridge',
  ];
  for (let i = 0; i < ACT_COUNT; i++) {
    const ax = startX + i * actSpan;
    const span = i === ACT_COUNT - 1 ? dryStartTx - 10 - ax : actSpan;
    buildModule(ctx, mods[i % mods.length], ax, span, i);
  }

  // P-Switches + secret Key & Keyhole inside mansion
  level.carryables = [
    { kind: 'p_switch_blue', x: 52 * 16, y: 12 * 16 },
    { kind: 'p_switch_cyan', x: 390 * 16, y: 12 * 16 },
  ];
  const keyTx = startX + actSpan * 15 + 4;
  ctx.fillGround(keyTx - 3, keyTx + 12, 13);
  addSecretKeyAlcove(ctx, keyTx);

  // Boom Boom guarding the mansion foyer before exit door
  const guardTx = dryStartTx - 16;
  ctx.fillGround(guardTx - 4, dryStartTx - 1, 13);
  level.enemies.push({ type: 'boom_boom', x: guardTx * 16, y: 13 * 16 - 24, facing: 'left' });

  // Wall separating inside mansion from outside porch
  for (let y = 0; y <= 12; y++) {
    ctx.setTile(dryStartTx - 1, y, 'ghost_brick');
  }
  const exitDoorX = dryStartTx - 6; // 690
  ctx.setTile(exitDoorX, 11, 'ghost_door_top');
  ctx.setTile(exitDoorX, 12, 'ghost_door_bottom');

  const outsideDoorX = dryStartTx + 3; // 699
  ctx.fillGround(dryStartTx, width - 1, 13, 'grass_ground', 'dirt');
  ctx.setTile(outsideDoorX, 11, 'ghost_door_top');
  ctx.setTile(outsideDoorX, 12, 'ghost_door_bottom');

  level.pipeWarps = [
    {
      from: { x: exitDoorX * 16, y: 11 * 16, width: 16, height: 32 },
      toLevel: level.id,
      toPos: { x: outsideDoorX * 16, y: 12 * 16 },
      type: 'door',
    },
  ];

  level.checkpoints = [6, 12, 17].map(a => {
    const tx = startX + a * actSpan + 1;
    ctx.fillGround(tx - 1, tx + 2, 13);
    return { x: tx * 16, respawnPos: { x: tx * 16, y: 12 * 16 }, visible: true };
  });
  level.wCoins = [0.16, 0.39, 0.62, 0.84].map((r, i) => ({
    x: Math.round(startX + usable * r) * 16 + 2,
    y: (4 + (i % 2) * 2) * 16,
  }));

  finalizeGoal(ctx, false);
  ctx.fillGround(dryStartTx, width - 1, 13, 'grass_ground', 'dirt');
  sanitizeEnemiesOnGrid(level);
  level.enemies = level.enemies.filter(e => e.x < (dryStartTx - 2) * 16);
  enforcePayloadCaps(level, 'wiki-4-mansao');
  return level;
}

function buildWiki5CasteloMaximized(existing: LevelData): LevelData {
  const width = MAX_WORLD_STAGE_WIDTH; // 720
  const level = createBlankCustomLevel(existing.name || 'W-5', 'castle', width, existing.id || 'smw-wiki-5');
  level.isCustom = false;
  level.hexId = '0109';
  level.smwNodeId = 'wiki-5-castelo';
  level.smwWorldName = existing.smwWorldName || 'Ilha WikiWorldWeb';
  level.isFinalCastle = false;
  level.bossName = JOHANNNNES_CASTLE_1_BOSS_NAME;
  level.biomeLabel = 'CASTELO DE JOHANNNNES89 · FORTALEZA MÁXIMA';
  level.bgColor = '#140406';
  level.musicTrack = 'castle';
  level.timeLimit = 900;
  level.floatingPlatforms = [];
  level.coins = [];
  level.wCoins = [];
  level.enemies = [];

  const pal = getPaletteForTheme('castle');
  const pool: EnemyType[] = [
    'koopatrol',
    'fire_bro',
    'boomerang_bro',
    'sumo_bro',
    'magikoopa',
    'bob_omb',
    'spike_top',
    'chain_chomp',
    'dry_bones',
    'thwomp',
    'lava_bubble',
  ];
  const ctx = makeBuildCtx(level, pal, ['exclam_yellow'], pool, 505);
  ctx.fillGround(0, 11, 13);
  ctx.addRow(0, 11, 0, pal.subTile);
  ctx.setTile(6, 9, 'message_block', 'none', {
    message: sanitizeMessageBlockText(`Fortaleza de ${JOHANNNNES_CASTLE_1_BOSS_NAME} (45 telas)! Derrote Boom Boom, Bowser Jr. e o Chefe Final!`),
  });

  const ACT_COUNT = 22;
  const startX = 12;
  const endReserved = 25;
  const usable = width - startX - endReserved;
  const actSpan = Math.floor(usable / ACT_COUNT);
  const mods: ModuleKind[] = [
    'lava_moat_bridges',
    'fortress_crushers',
    'bro_citadel_terrace',
    'magma_stair_climb',
    'twin_rampart_catwalk',
    'magikoopa_library',
    'lava_platform_gauntlet',
  ];
  for (let i = 0; i < ACT_COUNT; i++) {
    const ax = startX + i * actSpan;
    const span = i === ACT_COUNT - 1 ? width - endReserved - ax : actSpan;
    buildModule(ctx, mods[i % mods.length], ax, span, i);
  }

  level.checkpoints = [6, 12, 17].map(a => {
    const tx = startX + a * actSpan + 1;
    ctx.fillGround(tx - 1, tx + 2, 13);
    return { x: tx * 16, respawnPos: { x: tx * 16, y: 12 * 16 }, visible: true };
  });
  level.wCoins = [0.16, 0.39, 0.62, 0.85].map((r, i) => ({
    x: Math.round(startX + usable * r) * 16 + 2,
    y: (4 + (i % 2) * 2) * 16,
  }));

  finalizeGoal(ctx, true, JOHANNNNES_CASTLE_1_BOSS_NAME);
  sanitizeEnemiesOnGrid(level);
  enforcePayloadCaps(level, 'wiki-5-castelo');
  return level;
}

function build0200Maximized(existing: LevelData): LevelData {
  const node: RawWorldMapNode = {
    id: 'hex-0200-exit',
    code: '0200',
    title: 'Planicie da Saida Secreta',
    theme: 'overworld',
    subtitle: 'Saida secreta da Caverna expandida para 45 telas com novos monstros!',
  };
  const used = new Set<string>();
  const built = buildUniqueWorldStage({
    hexId: '0200',
    node,
    worldNum: 2,
    existingLevel: {
      ...existing,
      smwNodeId: undefined,
      id: existing.id || 'hex-0200',
      biomeLabel: 'HEX 0200 · PLANÍCIE DA SAÍDA SECRETA (45 TELAS)',
      bgColor: '#5c94fc',
    },
    stageIndex: 77,
    usedModuleSignatures: used,
  });
  built.smwNodeId = undefined;
  return built;
}

function writeStageJson(filePath: string, level: LevelData) {
  fs.writeFileSync(
    filePath,
    JSON.stringify({ format: 'smb-custom-level', version: 1, level }) + '\n',
    'utf8'
  );
}

function main() {
  const wm = getDefaultWorldMapJson() as unknown as RawWorldMap;
  const usedSignatures = new Set<string>();
  let rebuiltCount = 0;
  let stageIdx = 0;

  // Pre-register World 1 signatures so 02xx/03xx stages never mirror wiki-1..wiki-5
  const preSeed: Array<[string, string[]]> = [
    ['overworld', ['rolling_terraces','canopy_dual_route','pipe_garden','chain_chomp_alley','turn_block_skybridge','note_bounce_tower','moving_gorge','bro_citadel_terrace','pit_bridge_gauntlet']],
    ['underground', ['stalactite_tunnel','swoop_cavern','subterranean_chasm_bridge','crystal_vault_maze','chain_chomp_alley','thwomp_corridor','pipe_foundry','bro_citadel_terrace']],
    ['underwater', ['coral_pillars','torpedo_trench','sunken_wreck_hull','abyssal_trench','kelp_slalom']],
    ['ghost_house', ['haunted_gallery','magikoopa_library','phantom_elevator_hall','library_stacks','boo_courtyard','swoop_cavern','turn_block_skybridge']],
    ['castle', ['lava_moat_bridges','fortress_crushers','bro_citadel_terrace','magma_stair_climb','twin_rampart_catwalk','magikoopa_library','lava_platform_gauntlet']],
  ];
  for (const [th, seq] of preSeed) {
    const acts22 = Array.from({ length: 22 }, (_, i) => seq[i % seq.length]);
    usedSignatures.add(`${th}:${acts22.join('|')}`);
  }

  const only03xxWorldNodes = process.argv.includes('--only-03xx-world-nodes');
  if (only03xxWorldNodes) {
    // Recompute existing 01xx/02xx signatures so new 03xx world stages are guaranteed distinct
    const fpExisting = (lvl: LevelData) => {
      const cols: string[] = [];
      for (let x = 0; x < lvl.width; x++) {
        let b = '';
        for (let y = 0; y < lvl.height; y++) b += lvl.tiles[y]?.[x]?.type[0] || '.';
        cols.push(b);
      }
      return `${lvl.width}|${cols.join('')}|${(lvl.floatingPlatforms || []).map(f => `${f.x},${f.y},${f.axis}`).join(';')}`;
    };
    const existingFingerprints = new Set<string>();
    for (const island of wm.islands) {
      for (const node of island.nodes) {
        if (node.nodeKind === 'subworld_portal' || !node.hexId || node.hexId.startsWith('03')) continue;
        const p = path.join(WORLD_LEVELS_DIR, `${node.hexId}.json`);
        if (fs.existsSync(p)) {
          const r = JSON.parse(fs.readFileSync(p, 'utf8'));
          existingFingerprints.add(fpExisting(r.level || r));
        }
      }
    }

    let secIdx = 120;
    for (const island of wm.islands) {
      for (const node of island.nodes) {
        if (node.nodeKind === 'subworld_portal' || !node.hexId || !node.hexId.startsWith('03')) continue;
        const filePath = path.join(WORLD_LEVELS_DIR, `${node.hexId}.json`);
        if (!fs.existsSync(filePath)) continue;
        const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        const existingLevel: LevelData = raw.level || raw;

        let nextLevel: LevelData;
        let guard = 0;
        do {
          nextLevel = buildUniqueWorldStage({
            hexId: node.hexId,
            node,
            worldNum: island.number || 8,
            existingLevel,
            stageIndex: secIdx + guard,
            usedModuleSignatures: usedSignatures,
          });
          guard++;
        } while (existingFingerprints.has(fpExisting(nextLevel)) && guard < 30);

        // Preserve world ownership metadata
        nextLevel.smwWorldName = island.name;

        // Add 2 alternative secondary entrances (#01, #02) on clear ground + shortcut pipeWarp (toEntranceId: 1)
        const se1Tx = 180;
        const se2Tx = 420;
        const pipeTx = 76;
        const pal = getPaletteForTheme(node.theme);
        for (const gx of [pipeTx - 1, pipeTx, pipeTx + 1, pipeTx + 2, se1Tx - 1, se1Tx, se1Tx + 1, se2Tx - 1, se2Tx, se2Tx + 1]) {
          for (let y = 8; y <= 12; y++) nextLevel.tiles[y][gx] = null;
          nextLevel.tiles[13][gx] = { type: pal.topTile, content: 'none', bumpOffset: 0, bumpVel: 0 };
          nextLevel.tiles[14][gx] = { type: pal.subTile, content: 'none', bumpOffset: 0, bumpVel: 0 };
        }
        placePipe(nextLevel.tiles, pipeTx, 12, 2, true);
        nextLevel.secondaryEntrances = [
          { id: 1, name: 'Atalho Central #01', x: se1Tx * 16, y: 12 * 16, entryMode: 'normal' },
          { id: 2, name: 'Rota Avançada #02', x: se2Tx * 16, y: 12 * 16, entryMode: 'normal' },
        ];
        nextLevel.pipeWarps = [
          {
            from: { x: pipeTx * 16, y: 10 * 16, width: 32, height: 16 },
            toLevel: nextLevel.id,
            toPos: { x: se1Tx * 16, y: 12 * 16 },
            toEntranceId: 1,
            type: 'down',
            entryMode: 'normal',
          },
        ];

        existingFingerprints.add(fpExisting(nextLevel));
        if (!hasValidStageGoal(nextLevel)) {
          throw new Error(`Invalid goal generated for ${node.hexId} (${node.code})`);
        }
        writeStageJson(filePath, nextLevel);
        rebuiltCount++;
        secIdx++;
        console.log(
          `[REBUILT 03XX WORLD] ${node.hexId} (${island.id}/${node.code} ${node.title}) -> w=${nextLevel.width}, theme=${nextLevel.theme}, keys=${nextLevel.carryables?.filter(c => c.kind === 'key').length ?? 0}, secEnt=${nextLevel.secondaryEntrances.length}`
        );
      }
    }
    console.log(`\nTotal rebuilt 03xx World stages: ${rebuiltCount}`);
    return;
  }

  // 1. World 1 main stages (wiki-1..5)
  const w1Builders: Array<{ file: string; build: (l: LevelData) => LevelData }> = [
    { file: 'wiki-1-overworld.json', build: buildWorld1OverworldMaximized },
    { file: 'wiki-2-caverna.json', build: buildWiki2CavernaMaximized },
    { file: 'wiki-3-agua.json', build: buildWiki3AguaMaximized },
    { file: 'wiki-4-mansao.json', build: buildWiki4MansaoMaximized },
    { file: 'wiki-5-castelo.json', build: buildWiki5CasteloMaximized },
  ];
  for (const item of w1Builders) {
    const filePath = path.join(WORLD_LEVELS_DIR, item.file);
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const existingLevel: LevelData = raw.level || raw;
    const nextLevel = item.build(existingLevel);
    if (!hasValidStageGoal(nextLevel)) {
      throw new Error(`Invalid goal generated for ${item.file}`);
    }
    writeStageJson(filePath, nextLevel);
    rebuiltCount++;
    console.log(
      `[REBUILT W1] ${item.file} -> w=${nextLevel.width}, theme=${nextLevel.theme}, enemies=${nextLevel.enemies.length}, fp=${nextLevel.floatingPlatforms?.length ?? 0}`
    );
  }

  // Also refresh smw-wiki-1-secret (must stay width=32 per R1.19.29D.5 regression test) with new classic enemies
  {
    const secretPath = path.join(WORLD_LEVELS_DIR, 'smw-wiki-1-secret.json');
    const raw = JSON.parse(fs.readFileSync(secretPath, 'utf8'));
    const secretLevel: LevelData = raw.level || raw;
    secretLevel.enemies = [
      { type: 'galoomba', x: 10 * 16, y: 12 * 16, facing: 'left' },
      { type: 'shy_guy', x: 19 * 16, y: 12 * 16, facing: 'left' },
    ];
    writeStageJson(secretPath, secretLevel);
    console.log(`[UPDATED SECRET] smw-wiki-1-secret.json -> w=${secretLevel.width}, enemies=galoomba,shy_guy`);
  }

  // 2. All 02xx stages mapped across Worlds 2..7 and Subworlds 1..7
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

      writeStageJson(filePath, nextLevel);
      rebuiltCount++;
      console.log(
        `[REBUILT] ${node.hexId} (${node.code} ${node.title}) -> w=${nextLevel.width}, theme=${nextLevel.theme}, enemies=${nextLevel.enemies.length}, fp=${nextLevel.floatingPlatforms?.length ?? 0}, wCoins=${nextLevel.wCoins?.length ?? 0}`
      );
    }
  }

  // 3. 0200.json (exit target from wiki-2-caverna)
  {
    const p0200 = path.join(WORLD_LEVELS_DIR, '0200.json');
    const raw = JSON.parse(fs.readFileSync(p0200, 'utf8'));
    const next0200 = build0200Maximized(raw.level || raw);
    if (!hasValidStageGoal(next0200)) throw new Error('Invalid goal for 0200.json');
    writeStageJson(p0200, next0200);
    rebuiltCount++;
    console.log(`[REBUILT] 0200.json -> w=${next0200.width}, enemies=${next0200.enemies.length}`);
  }

  // 4. All 5 Switch Palaces (Yellow, Green, Red, Pink, Blue)
  for (const color of ['yellow', 'green', 'red', 'pink', 'blue'] as const) {
    const filePath = path.join(WORLD_LEVELS_DIR, `wiki-switch-${color}.json`);
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const existingLevel: LevelData = raw.level || raw;
    const nextSwitch = buildMaximizedSwitchPalace(color, existingLevel);
    if (!hasValidStageGoal(nextSwitch)) {
      throw new Error(`Invalid switch goal for wiki-switch-${color}`);
    }
    writeStageJson(filePath, nextSwitch);
    rebuiltCount++;
    console.log(`[REBUILT] wiki-switch-${color} -> w=${nextSwitch.width}, enemies=${nextSwitch.enemies.length}`);
  }

  console.log(`\nTotal rebuilt stages: ${rebuiltCount} | Unique 02xx layouts: ${usedSignatures.size}`);
}

main();
