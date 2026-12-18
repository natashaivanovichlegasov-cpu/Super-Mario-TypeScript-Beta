/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  LevelData,
  BlockTile,
  TileType,
  Point,
  EnemyType,
  ItemContent,
  FloatingPlatformSpec,
  CarryableKind,
  CarryablePlacement,
  KeyholePlacement,
  MarioPower,
  SmwSwitchColor,
  StageEntryConditionKind,
  StageEntryConditionRule,
  StageEntryContext,
  StageEntryEffectKind,
  AutoScrollMode,
  WindMode,
  BgParallaxMode,
  SecondaryEntrance,
  EDITOR_MAX_LEVEL_WIDTH,
  MESSAGE_BLOCK_MAX_LEN,
} from './types.ts';
import { EnemySpawnManager } from './enemySpawnManager.ts';
import {
  CustomMidiBgm,
  parseMidiFileToCustomBgm,
  sanitizeCustomMidiBgm,
} from './midiBgm.ts';

// Helper to create empty grid
function createEmptyGrid(width: number, height: number): (BlockTile | null)[][] {
  const grid: (BlockTile | null)[][] = [];
  for (let y = 0; y < height; y++) {
    grid[y] = [];
    for (let x = 0; x < width; x++) {
      grid[y][x] = null;
    }
  }
  return grid;
}

// Helper to build standard pipe
function placePipe(
  grid: (BlockTile | null)[][],
  x: number,
  bottomY: number,
  height: number,
  isWarp = false
) {
  const topY = bottomY - height + 1;
  // Pipe Head (Top Lip)
  grid[topY][x] = {
    type: isWarp ? 'pipe_warp_top_left' : 'pipe_top_left',
    content: 'none',
    bumpOffset: 0,
    bumpVel: 0,
  };
  grid[topY][x + 1] = {
    type: isWarp ? 'pipe_warp_top_right' : 'pipe_top_right',
    content: 'none',
    bumpOffset: 0,
    bumpVel: 0,
  };

  // Pipe Body
  for (let y = topY + 1; y <= bottomY; y++) {
    grid[y][x] = {
      type: 'pipe_body_left',
      content: 'none',
      bumpOffset: 0,
      bumpVel: 0,
    };
    grid[y][x + 1] = {
      type: 'pipe_body_right',
      content: 'none',
      bumpOffset: 0,
      bumpVel: 0,
    };
  }
}

// Build World 1-1 (Authentic NES reproduction)
export function createWorld1_1(): LevelData {
  const width = 214;
  const height = 15;
  const grid = createEmptyGrid(width, height);
  const enemies: { type: EnemyType; x: number; y: number }[] = [];
  const coins: Point[] = [];

  // 1. Ground tiles (y = 13 and 14) with pits at standard NES locations
  const pits = [
    [69, 70],
    [86, 88],
    [153, 154],
  ];

  for (let x = 0; x < width; x++) {
    const isPit = pits.some(([pStart, pEnd]) => x >= pStart && x <= pEnd);
    if (!isPit) {
      grid[13][x] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
      grid[14][x] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }

  // 2. Initial Blocks & Questions
  // Tile 16: ? (Coin)
  grid[9][16] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0 };

  // Tile 20-24: [Brick] [Brick] [Brick] [? (Coin)] [Brick]
  grid[9][20] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][21] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][22] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][23] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0 };
  grid[9][24] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // Goomba 1
  enemies.push({ type: 'goomba', x: 22 * 16, y: 12 * 16 });

  // 3. Pipes
  // Tile 28: 2-tile high pipe
  placePipe(grid, 28, 12, 2);

  // Tile 38: 3-tile high pipe
  placePipe(grid, 38, 12, 3);
  enemies.push({ type: 'goomba', x: 40 * 16, y: 12 * 16 });

  // Tile 46: 4-tile high pipe with Piranha plant
  placePipe(grid, 46, 12, 4);
  enemies.push({ type: 'piranha', x: 46 * 16 + 8, y: (12 - 4 + 1) * 16 });

  // Goomba pair
  enemies.push({ type: 'goomba', x: 51 * 16, y: 12 * 16 });
  enemies.push({ type: 'goomba', x: 53 * 16, y: 12 * 16 });

  // Tile 57: Warp Pipe to secret underground coin vault!
  placePipe(grid, 57, 12, 4, true);

  // 4. Area after first pit (Pit at 69-70)
  // Tile 77-79: Brick row
  grid[9][77] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][78] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][79] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // High brick platform (Tile 80-87, y=5) guarded by a Hammer Brother
  for (let bx = 80; bx <= 87; bx++) {
    grid[5][bx] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  enemies.push({ type: 'hammer_bro', x: 83 * 16, y: 5 * 16 - 24 });

  // Goombas patrolling under platform
  enemies.push({ type: 'goomba', x: 82 * 16, y: 12 * 16 });
  enemies.push({ type: 'goomba', x: 84 * 16, y: 12 * 16 });

  // Authentic NES Hidden Coin Block in mid-air gap (Tile 89, y=5)
  grid[5][89] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0, invisible: true };

  // Area after second pit (Pit at 86-88)
  // Tile 91-94: Brick row with multi-hit coin block!
  grid[9][91] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][92] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][93] = { type: 'brick', content: 'coin', bumpOffset: 0, bumpVel: 0, coinsLeft: 5 };
  grid[9][94] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // Brick row at tile 100-102
  grid[9][100] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][101] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][102] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // Bouncing Paratroopa & Koopa Troopa patrolling
  enemies.push({ type: 'paratroopa', x: 105 * 16, y: 10 * 16 });
  enemies.push({ type: 'koopa', x: 107 * 16, y: 11 * 16 });

  // Question coin blocks at tile 109 & 112 (y=5)
  grid[9][109] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0 };
  grid[5][112] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0 };

  // Goombas at tile 115
  enemies.push({ type: 'goomba', x: 115 * 16, y: 12 * 16 });
  enemies.push({ type: 'goomba', x: 117 * 16, y: 12 * 16 });

  // 5. First Staircase (Tile 124-128 up, 130-134 down)
  // Up steps:
  for (let s = 1; s <= 4; s++) {
    const sx = 123 + s;
    for (let sy = 13 - s; sy <= 12; sy++) {
      grid[sy][sx] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }
  // Down steps:
  for (let s = 4; s >= 1; s--) {
    const sx = 128 + (4 - s + 1);
    for (let sy = 13 - s; sy <= 12; sy++) {
      grid[sy][sx] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }

  // 6. Second Staircase with Pit (Tile 138-142 up, Pit at 143-144, 145-148 down)
  for (let s = 1; s <= 4; s++) {
    const sx = 137 + s;
    for (let sy = 13 - s; sy <= 12; sy++) {
      grid[sy][sx] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }
  for (let s = 4; s >= 1; s--) {
    const sx = 144 + (4 - s + 1);
    for (let sy = 13 - s; sy <= 12; sy++) {
      grid[sy][sx] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }

  // 7. Pipe exit from underground (Tile 163)
  placePipe(grid, 163, 12, 2);

  // Brick platforms with Goombas & Hammer Brother
  grid[9][168] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][169] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][170] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0 };
  grid[9][171] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  enemies.push({ type: 'hammer_bro', x: 169 * 16 + 8, y: 9 * 16 - 24 });
  enemies.push({ type: 'goomba', x: 174 * 16, y: 12 * 16 });
  enemies.push({ type: 'goomba', x: 176 * 16, y: 12 * 16 });

  // Paratroopa & Koopa before final staircase
  enemies.push({ type: 'paratroopa', x: 159 * 16, y: 10 * 16 });
  enemies.push({ type: 'koopa', x: 178 * 16, y: 11 * 16 });

  // Authentic NES Hidden Coin Block before the final staircase (Tile 179, y=9)
  grid[9][179] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0, invisible: true };

  // 8. Grand Final Staircase (Tile 181-188) leading to Flagpole
  for (let s = 1; s <= 8; s++) {
    const sx = 180 + s;
    for (let sy = 13 - s; sy <= 12; sy++) {
      grid[sy][sx] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }

  // Single landing block at 189
  grid[12][189] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // 9. Flagpole at tile 198 (base at y=12, top at y=2)
  grid[12][198] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
  for (let y = 3; y <= 11; y++) {
    grid[y][198] = { type: 'pole', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  grid[2][198] = { type: 'pole_top', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // 10. Castle at tiles 202 - 208
  for (let cx = 202; cx <= 207; cx++) {
    for (let cy = 8; cy <= 12; cy++) {
      grid[cy][cx] = { type: 'castle_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    // Crenels on top
    if (cx % 2 === 0) {
      grid[7][cx] = { type: 'castle_crenel', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }
  // Castle door
  grid[11][204] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[12][204] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };

  return {
    id: 'world-1-1',
    name: 'WORLD 1-1',
    theme: 'overworld',
    width,
    height,
    tiles: grid,
    enemies,
    coins,
    marioStart: { x: 40, y: 192 },
    flagX: 198 * 16,
    castleX: 204 * 16,
    bgColor: '#5c94fc',
    timeLimit: 400,
    checkpoints: [
      {
        x: 100 * 16, // Halfway checkpoint at tile 100 (after 2nd pit)
        respawnPos: { x: 102 * 16, y: 192 },
      },
    ],
    pipeWarps: [
      {
        from: { x: 57 * 16, y: 8 * 16, width: 32, height: 16 },
        toLevel: 'secret-vault',
        toPos: { x: 32, y: 64 },
        type: 'down',
      },
    ],
  };
}

// Build World 1-1 Secret Underground Coin Vault
export function createSecretVault(): LevelData {
  const width = 24;
  const height = 15;
  const grid = createEmptyGrid(width, height);
  const coins: Point[] = [];

  // Underground ceiling & floor
  for (let x = 0; x < width; x++) {
    grid[0][x] = { type: 'underground_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[1][x] = { type: 'underground_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[13][x] = { type: 'underground_ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[14][x] = { type: 'underground_ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  // Left wall
  for (let y = 0; y < 13; y++) {
    grid[y][0] = { type: 'underground_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  // Coin field (3 rows of coins)
  for (let cx = 5; cx <= 16; cx++) {
    coins.push({ x: cx * 16 + 8, y: 7 * 16 });
    coins.push({ x: cx * 16 + 8, y: 9 * 16 });
    coins.push({ x: cx * 16 + 8, y: 11 * 16 });
  }

  // Exit pipe at right
  placePipe(grid, 20, 12, 4, true);

  return {
    id: 'secret-vault',
    name: 'SECRET VAULT',
    theme: 'underground',
    width,
    height,
    tiles: grid,
    enemies: [],
    coins,
    marioStart: { x: 32, y: 64 },
    flagX: -9999, // FIX: No flagpole in secret vault!
    castleX: -9999, // FIX: No castle in secret vault!
    bgColor: '#000000',
    timeLimit: 400,
    pipeWarps: [
      {
        from: { x: 20 * 16, y: 8 * 16, width: 32, height: 16 },
        toLevel: 'world-1-1',
        toPos: { x: 163 * 16 + 8, y: 11 * 16 - 16 },
        type: 'down',
      },
      {
        from: { x: 20 * 16 - 6, y: 9 * 16, width: 8, height: 64 },
        toLevel: 'world-1-1',
        toPos: { x: 163 * 16 + 8, y: 11 * 16 - 16 },
        type: 'right',
      },
    ],
  };
}

// Build World 1-2 Underground Level
export function createWorld1_2(): LevelData {
  const width = 180;
  const height = 15;
  const grid = createEmptyGrid(width, height);
  const enemies: { type: EnemyType; x: number; y: number }[] = [];
  const coins: Point[] = [];

  // Blue brick ceiling & floor for underground portion (tiles 0-144)
  for (let x = 0; x < 145; x++) {
    grid[0][x] = { type: 'underground_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[1][x] = { type: 'underground_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    if (x < 70 || x > 74) {
      grid[13][x] = { type: 'underground_ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
      grid[14][x] = { type: 'underground_ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }

  // Outdoor surface ground (tiles 145-180) - opens to sky
  for (let x = 145; x < width; x++) {
    grid[13][x] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[14][x] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  // Initial drop pipe
  placePipe(grid, 2, 12, 10);

  // Enemies and platforms
  enemies.push({ type: 'goomba', x: 20 * 16, y: 12 * 16 });
  enemies.push({ type: 'goomba', x: 24 * 16, y: 12 * 16 });
  enemies.push({ type: 'koopa', x: 36 * 16, y: 11 * 16 });

  // Hidden Coin Block in upper platform gap (Tile 44, y=5)
  grid[5][44] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0, invisible: true };

  // Brick platforms
  for (let bx = 18; bx <= 28; bx++) {
    grid[8][bx] = { type: 'underground_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  // Underground Paratroopa & Hammer Brother guarding the exit passage
  enemies.push({ type: 'paratroopa', x: 96 * 16, y: 10 * 16 });
  enemies.push({ type: 'hammer_bro', x: 118 * 16, y: 13 * 16 - 24 });

  // Underground exit pipe (Tile 145, 4 tiles high)
  placePipe(grid, 145, 12, 4, true);

  // Surface emergence pipe (Tile 154, 2 tiles high)
  placePipe(grid, 154, 12, 2);

  // Outdoor surface staircase leading to Flagpole (Tiles 160-167)
  for (let s = 1; s <= 8; s++) {
    const sx = 159 + s;
    for (let sy = 13 - s; sy <= 12; sy++) {
      grid[sy][sx] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }

  // Landing block at tile 168
  grid[12][168] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // Flagpole at tile 171
  grid[12][171] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
  for (let y = 3; y <= 11; y++) {
    grid[y][171] = { type: 'pole', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  grid[2][171] = { type: 'pole_top', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // Castle at tiles 174-179
  for (let cx = 174; cx <= 179; cx++) {
    for (let cy = 8; cy <= 12; cy++) {
      grid[cy][cx] = { type: 'castle_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    if (cx % 2 === 0) {
      grid[7][cx] = { type: 'castle_crenel', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }
  grid[11][176] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[12][176] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };

  return {
    id: 'world-1-2',
    name: 'WORLD 1-2',
    theme: 'underground',
    width,
    height,
    tiles: grid,
    enemies,
    coins,
    marioStart: { x: 64, y: 192 },
    flagX: 171 * 16,
    castleX: 176 * 16,
    bgColor: '#000000',
    timeLimit: 400,
    checkpoints: [
      {
        x: 75 * 16,
        respawnPos: { x: 75 * 16, y: 192 },
      },
    ],
    pipeWarps: [
      {
        from: { x: 145 * 16, y: 8 * 16, width: 32, height: 16 },
        toLevel: 'world-1-2',
        toPos: { x: 154 * 16 + 8, y: 11 * 16 - 16 },
        type: 'down',
      },
    ],
  };
}

// Build World 2-2 Underwater Stage
export function createWorld2_2(): LevelData {
  const width = 206;
  const height = 15;
  const grid = createEmptyGrid(width, height);
  const enemies: { type: EnemyType; x: number; y: number }[] = [];
  const coins: Point[] = [];

  const pits = [
    [42, 44],
    [88, 91],
    [134, 137],
  ];

  // Underwater floor (tiles 0-174)
  for (let x = 0; x < 175; x++) {
    const isPit = pits.some(([pStart, pEnd]) => x >= pStart && x <= pEnd);
    if (!isPit) {
      grid[13][x] = { type: 'sea_ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
      grid[14][x] = { type: 'sea_ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }

  // Coin arcs above underwater abyss pits
  pits.forEach(([pStart, pEnd]) => {
    for (let cx = pStart; cx <= pEnd; cx++) {
      coins.push({ x: cx * 16 + 8, y: 9 * 16 });
      coins.push({ x: cx * 16 + 8, y: 11 * 16 });
    }
  });

  // 1. Coral reefs & starter blocks
  for (let x = 18; x <= 21; x++) {
    grid[11][x] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[12][x] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  coins.push({ x: 19 * 16 + 8, y: 8 * 16 });
  coins.push({ x: 20 * 16 + 8, y: 8 * 16 });

  // Starter coral & coin question block
  grid[8][26] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[8][27] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[8][28] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[8][29] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0 };
  grid[8][30] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // Early underwater enemies
  enemies.push({ type: 'cheep_cheep', x: 28 * 16, y: 6 * 16 });
  enemies.push({ type: 'blooper', x: 35 * 16, y: 7 * 16 });

  // 2. Coral tunnel & ceiling formation (tiles 50-63)
  for (let x = 50; x <= 62; x++) {
    grid[4][x] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
    if (x >= 53 && x <= 59) {
      grid[5][x] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }
  for (let x = 52; x <= 60; x++) {
    grid[11][x] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[12][x] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  for (let cx = 53; cx <= 59; cx++) {
    coins.push({ x: cx * 16 + 8, y: 8 * 16 });
  }
  enemies.push({ type: 'cheep_cheep', x: 56 * 16, y: 9 * 16 });

  // Mid-sea floating coral platforms
  for (let x = 72; x <= 78; x++) {
    grid[9][x] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  enemies.push({ type: 'blooper', x: 74 * 16, y: 5 * 16 });
  enemies.push({ type: 'cheep_cheep', x: 80 * 16, y: 11 * 16 });

  // 3. Second half (after checkpoint at tile 84)
  enemies.push({ type: 'cheep_cheep', x: 96 * 16, y: 6 * 16 });
  enemies.push({ type: 'blooper', x: 103 * 16, y: 8 * 16 });
  enemies.push({ type: 'cheep_cheep', x: 110 * 16, y: 10 * 16 });

  // High coral reefs + coins
  for (let x = 98; x <= 102; x++) {
    grid[10][x] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[11][x] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[12][x] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  for (let x = 118; x <= 126; x++) {
    grid[5][x] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
    coins.push({ x: x * 16 + 8, y: 8 * 16 });
  }
  enemies.push({ type: 'blooper', x: 122 * 16, y: 9 * 16 });
  enemies.push({ type: 'cheep_cheep', x: 129 * 16, y: 7 * 16 });

  // Final gauntlet before exit pipe
  for (let x = 144; x <= 150; x++) {
    grid[9][x] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  enemies.push({ type: 'cheep_cheep', x: 146 * 16, y: 5 * 16 });
  enemies.push({ type: 'blooper', x: 155 * 16, y: 7 * 16 });
  enemies.push({ type: 'cheep_cheep', x: 160 * 16, y: 10 * 16 });

  // Underwater exit warp pipe (tile 167-168) + coin marker above it
  placePipe(grid, 167, 12, 3, true);
  coins.push({ x: 167 * 16 + 16, y: 8 * 16 });

  // Solid coral barrier wall dividing ocean from dry shore exit
  for (let x = 172; x <= 174; x++) {
    for (let y = 0; y <= 12; y++) {
      grid[y][x] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }

  // Dry outdoor surface finish zone (tiles 175-205)
  for (let x = 175; x < width; x++) {
    grid[13][x] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[14][x] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  // Surface emergence pipe (tile 180)
  placePipe(grid, 180, 12, 2);

  // Small staircase (tiles 185-188)
  for (let s = 1; s <= 4; s++) {
    const sx = 184 + s;
    for (let sy = 13 - s; sy <= 12; sy++) {
      grid[sy][sx] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }

  // Flagpole at tile 194
  grid[12][194] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
  for (let y = 3; y <= 11; y++) {
    grid[y][194] = { type: 'pole', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  grid[2][194] = { type: 'pole_top', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // Castle at tiles 198-203
  for (let cx = 198; cx <= 203; cx++) {
    for (let cy = 8; cy <= 12; cy++) {
      grid[cy][cx] = { type: 'castle_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    if (cx % 2 === 0) {
      grid[7][cx] = { type: 'castle_crenel', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }
  grid[11][200] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[12][200] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };

  return {
    id: 'world-2-2',
    name: 'WORLD 2-2',
    theme: 'underwater',
    width,
    height,
    tiles: grid,
    enemies,
    coins,
    marioStart: { x: 40, y: 144 },
    flagX: 194 * 16,
    castleX: 200 * 16,
    dryFinishStartX: 175 * 16,
    bgColor: '#1840b8',
    timeLimit: 400,
    checkpoints: [
      {
        x: 84 * 16,
        respawnPos: { x: 84 * 16, y: 160 },
      },
    ],
    pipeWarps: [
      {
        from: { x: 167 * 16, y: 9 * 16, width: 32, height: 16 },
        toLevel: 'world-2-2',
        toPos: { x: 180 * 16 + 8, y: 11 * 16 - 16 },
        type: 'down',
      },
    ],
  };
}

// Build World 1-4 Castle Stage with Lava, Podoboo, Bridge, Axe & Bowser Boss
export function createWorld1_4(): LevelData {
  const width = 162;
  const height = 15;
  const grid = createEmptyGrid(width, height);
  const enemies: { type: EnemyType; x: number; y: number }[] = [];
  const coins: Point[] = [];

  // Ceiling stone roof (rows 0..1)
  for (let x = 0; x < width; x++) {
    grid[0][x] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[1][x] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  const fillCastleFloor = (startX: number, span: number) => {
    for (let x = startX; x < startX + span && x < width; x++) {
      grid[13][x] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
      grid[14][x] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  };

  const fillLavaPit = (startX: number, span: number) => {
    for (let x = startX; x < startX + span && x < width; x++) {
      grid[13][x] = { type: 'lava', content: 'none', bumpOffset: 0, bumpVel: 0 };
      grid[14][x] = { type: 'lava', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  };

  // Entrance chamber (0..15)
  fillCastleFloor(0, 16);
  for (let y = 2; y <= 12; y++) {
    grid[y][0] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  // Low stone archway ceiling
  for (let x = 8; x <= 14; x++) {
    grid[2][x] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[3][x] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  // First lava pit (16..18) with Lava Bubble
  fillLavaPit(16, 3);
  enemies.push({ type: 'lava_bubble', x: 17 * 16, y: 13 * 16 });
  coins.push({ x: 16 * 16 + 8, y: 10 * 16 }, { x: 17 * 16 + 8, y: 9 * 16 }, { x: 18 * 16 + 8, y: 10 * 16 });

  // Corridor 1 (19..34)
  fillCastleFloor(19, 16);
  grid[9][23] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][24] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][25] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
  enemies.push({ type: 'goomba', x: 26 * 16, y: 12 * 16 });
  enemies.push({ type: 'koopa', x: 30 * 16, y: 11 * 16 + 8 });

  // Wide lava pool 2 with stepping stone platforms (35..46)
  fillLavaPit(35, 12);
  for (let px = 37; px <= 38; px++) {
    grid[11][px] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  for (let px = 41; px <= 43; px++) {
    grid[10][px] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  enemies.push({ type: 'lava_bubble', x: 39 * 16 + 8, y: 13 * 16 });
  enemies.push({ type: 'lava_bubble', x: 44 * 16 + 8, y: 13 * 16 });
  coins.push({ x: 37 * 16 + 8, y: 9 * 16 }, { x: 42 * 16 + 8, y: 8 * 16 });

  // Mid-castle hall (47..72)
  fillCastleFloor(47, 26);
  for (let x = 51; x <= 57; x++) {
    grid[9][x] = {
      type: 'castle_stone',
      content: 'none',
      bumpOffset: 0,
      bumpVel: 0,
    };
  }
  coins.push(
    { x: 52 * 16 + 8, y: 7 * 16 },
    { x: 54 * 16 + 8, y: 7 * 16 },
    { x: 56 * 16 + 8, y: 7 * 16 }
  );
  enemies.push({ type: 'goomba', x: 52 * 16, y: 12 * 16 });
  enemies.push({ type: 'goomba', x: 55 * 16, y: 12 * 16 });
  enemies.push({ type: 'koopa', x: 64 * 16, y: 11 * 16 + 8 });

  // Checkpoint area (68..72)
  grid[12][69] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[12][70] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // Twin lava chasm with suspended bridge stones (73..90)
  fillLavaPit(73, 18);
  for (let px = 75; px <= 77; px++) {
    grid[11][px] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  for (let px = 80; px <= 83; px++) {
    grid[9][px] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  for (let px = 86; px <= 88; px++) {
    grid[11][px] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  enemies.push({ type: 'lava_bubble', x: 78 * 16 + 8, y: 13 * 16 });
  enemies.push({ type: 'lava_bubble', x: 84 * 16 + 8, y: 13 * 16 });

  // Final guard corridor before Bowser (91..131)
  fillCastleFloor(91, 41);
  // Staircase / raised pillars
  for (let y = 11; y <= 12; y++) {
    grid[y][98] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  for (let y = 10; y <= 12; y++) {
    grid[y][108] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  enemies.push({ type: 'goomba', x: 95 * 16, y: 12 * 16 });
  enemies.push({ type: 'paratroopa', x: 99 * 16, y: 10 * 16 });
  enemies.push({ type: 'koopa', x: 102 * 16, y: 11 * 16 + 8 });
  enemies.push({ type: 'goomba', x: 113 * 16, y: 12 * 16 });
  enemies.push({ type: 'goomba', x: 116 * 16, y: 12 * 16 });
  enemies.push({ type: 'hammer_bro', x: 120 * 16, y: 13 * 16 - 24 });
  enemies.push({ type: 'koopa', x: 124 * 16, y: 11 * 16 + 8 });

  // Step up onto Bowser's bridge (129..131)
  grid[12][129] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[12][130] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[12][131] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // Bowser Boss Arena: Lava Pit (132..147) + Bridge (row 12) + Axe (147)
  fillLavaPit(132, 16);
  for (let bx = 132; bx <= 146; bx++) {
    grid[12][bx] = { type: 'bridge', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  // Overhead stone platform above Bowser for daring high jumps!
  for (let bx = 137; bx <= 142; bx++) {
    grid[7][bx] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  // Bridge anchor + Golden Axe at tile 147 (header wall above so player always hits axe)
  for (let wy = 2; wy <= 8; wy++) {
    grid[wy][147] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  grid[12][147] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[11][147] = { type: 'axe', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // Bowser Boss standing on the bridge (24x24 -> y = 12*16 - 24 = 168)
  enemies.push({ type: 'bowser', x: 141 * 16, y: 12 * 16 - 24 });

  // Victory chamber past the axe (148..161)
  fillCastleFloor(148, 14);
  for (let cx = 154; cx <= 159; cx++) {
    for (let cy = 8; cy <= 12; cy++) {
      grid[cy][cx] = { type: 'castle_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    if (cx % 2 === 0) {
      grid[7][cx] = { type: 'castle_crenel', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }
  grid[11][156] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[12][156] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
  for (let y = 2; y <= 12; y++) {
    grid[y][width - 1] = { type: 'castle_stone', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  return {
    id: 'world-1-4',
    name: '1-4',
    theme: 'castle',
    biomeLabel: 'CASTELO DO REI KOOPA',
    width,
    height,
    tiles: grid,
    enemies,
    coins,
    marioStart: { x: 40, y: 192 },
    flagX: 999999,
    castleX: 156 * 16,
    bgColor: '#140406',
    timeLimit: 350,
    checkpoints: [
      {
        x: 68 * 16,
        respawnPos: { x: 68 * 16, y: 160 },
      },
    ],
  };
}

// World 3-G: Haunted Ghost House (Mansão de Fantasmas)
export function createWorldGhostHouse(): LevelData {
  const width = 195;
  const height = 15;
  const grid = createEmptyGrid(width, height);
  const enemies: { type: EnemyType; x: number; y: number }[] = [];
  const coins: Point[] = [];

  const fillGhostFloor = (startX: number, len: number) => {
    for (let x = startX; x < startX + len && x < width; x++) {
      grid[13][x] = { type: 'ghost_floor', content: 'none', bumpOffset: 0, bumpVel: 0 };
      grid[14][x] = { type: 'ghost_floor', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  };

  // Haunted Mansion Roof / Upper Beams along the main interior (0..168)
  for (let x = 0; x <= 168; x++) {
    grid[0][x] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[1][x] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  // Entrance Pillar Framing
  for (let y = 2; y <= 12; y++) {
    grid[y][0] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  // 1. Entrance Foyer (0..20)
  fillGhostFloor(0, 21);
  grid[9][10] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][11] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][12] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[9][13] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0 };
  coins.push(
    { x: 10 * 16 + 8, y: 7 * 16 },
    { x: 11 * 16 + 8, y: 7 * 16 },
    { x: 12 * 16 + 8, y: 7 * 16 }
  );
  enemies.push({ type: 'dry_bones', x: 16 * 16, y: 13 * 16 - 24 });

  // 2. Chasm Gallery & Floating Platforms (21..46)
  // Static ? blocks high above the floating platforms
  grid[6][24] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0 };
  grid[6][25] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0 };
  enemies.push({ type: 'boo', x: 20 * 16, y: 7 * 16 });
  enemies.push({ type: 'boo', x: 28 * 16, y: 6 * 16 });

  coins.push(
    { x: 30 * 16 + 8, y: 6 * 16 },
    { x: 31 * 16 + 8, y: 6 * 16 },
    { x: 32 * 16 + 8, y: 6 * 16 }
  );

  fillGhostFloor(35, 11);
  enemies.push({ type: 'dry_bones', x: 40 * 16, y: 13 * 16 - 24 });
  enemies.push({ type: 'boo', x: 44 * 16, y: 7 * 16 });

  // 3. Haunted Library Dual-Path (46..86)
  fillGhostFloor(46, 40);
  // Decorative gothic pillars framing the hall
  for (let y = 2; y <= 5; y++) {
    grid[y][49] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[y][67] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  // Upper attic walkway
  for (let px = 52; px <= 64; px++) {
    grid[8][px] = {
      type: 'ghost_brick',
      content: 'none',
      bumpOffset: 0,
      bumpVel: 0,
    };
  }
  coins.push(
    { x: 54 * 16 + 8, y: 6 * 16 },
    { x: 56 * 16 + 8, y: 6 * 16 },
    { x: 60 * 16 + 8, y: 6 * 16 },
    { x: 62 * 16 + 8, y: 6 * 16 }
  );
  enemies.push({ type: 'boo', x: 56 * 16, y: 5 * 16 });
  enemies.push({ type: 'dry_bones', x: 57 * 16, y: 13 * 16 - 24 });
  enemies.push({ type: 'dry_bones', x: 63 * 16, y: 13 * 16 - 24 });

  // Raised brick steps
  for (let px = 71; px <= 76; px++) {
    grid[9][px] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  enemies.push({ type: 'boo', x: 75 * 16, y: 7 * 16 });
  enemies.push({ type: 'dry_bones', x: 78 * 16, y: 13 * 16 - 24 });

  // 4. Checkpoint Sanctuary (86..97)
  fillGhostFloor(86, 11);
  grid[12][89] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[12][90] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // 5. Abyss of Floating Platforms & Boos (97..137)
  coins.push(
    { x: 100 * 16 + 8, y: 8 * 16 },
    { x: 102 * 16 + 8, y: 7 * 16 },
    { x: 104 * 16 + 8, y: 8 * 16 }
  );
  enemies.push({ type: 'boo', x: 103 * 16, y: 6 * 16 });

  // Central haunted island
  fillGhostFloor(109, 10);
  for (let px = 112; px <= 116; px++) {
    grid[8][px] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  enemies.push({ type: 'dry_bones', x: 113 * 16, y: 13 * 16 - 24 });
  enemies.push({ type: 'boo', x: 117 * 16, y: 7 * 16 });

  // Second floating platform abyss & high coin ridge
  enemies.push({ type: 'boo', x: 126 * 16, y: 5 * 16 });
  coins.push(
    { x: 131 * 16 + 8, y: 7 * 16 },
    { x: 132 * 16 + 8, y: 7 * 16 },
    { x: 133 * 16 + 8, y: 7 * 16 }
  );
  enemies.push({ type: 'boo', x: 135 * 16, y: 8 * 16 });

  // 6. Grand Ballroom Gauntlet & Exit Courtyard (137..194)
  fillGhostFloor(137, 58);

  // Pillar obstacles & Bone Guards
  for (let y = 10; y <= 12; y++) {
    grid[y][143] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[y][144] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  enemies.push({ type: 'dry_bones', x: 147 * 16, y: 13 * 16 - 24 });
  enemies.push({ type: 'boo', x: 152 * 16, y: 6 * 16 });
  enemies.push({ type: 'dry_bones', x: 156 * 16, y: 13 * 16 - 24 });

  // Final Mansion Hallway Steps (161..164) leading to the Haunted Exit Door at 166
  for (let step = 0; step < 4; step++) {
    const sx = 161 + step;
    for (let y = 12 - step; y <= 12; y++) {
      grid[y][sx] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }
  // Ghost House Exit Door (triggers with UP -> warps outside the mansion to the finish courtyard)
  grid[11][166] = { type: 'ghost_door_top', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[12][166] = { type: 'ghost_door_bottom', content: 'none', bumpOffset: 0, bumpVel: 0 };
  // Haunted Mansion Exterior Wall sealing the interior at x=168
  for (let wy = 2; wy <= 12; wy++) {
    grid[wy][168] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  // Outside the Mansion Courtyard ("Fora da Mansão", x=169..194)
  for (let gx = 169; gx < width; gx++) {
    grid[13][gx] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[14][gx] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  // Decorative exterior porch frame & exit doorway where Mario emerges outside
  for (let py = 9; py <= 12; py++) {
    grid[py][169] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  grid[9][170] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[10][170] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[11][170] = { type: 'ghost_door_top', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[12][170] = { type: 'ghost_door_bottom', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // Flagpole at tile 175
  const flagTile = 175;
  grid[12][flagTile] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
  for (let y = 3; y <= 11; y++) {
    grid[y][flagTile] = { type: 'pole', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  grid[2][flagTile] = { type: 'pole_top', content: 'none', bumpOffset: 0, bumpVel: 0 };

  // Exit Mansion / Castle Gate (180..184)
  for (let cx = 180; cx <= 184; cx++) {
    for (let cy = 8; cy <= 12; cy++) {
      grid[cy][cx] = { type: 'castle_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    if (cx % 2 === 0) {
      grid[7][cx] = { type: 'castle_crenel', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }
  grid[11][182] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
  grid[12][182] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };

  const floatingPlatforms: FloatingPlatformSpec[] = [
    // Chasm Gallery floating elevator + horizontal glider
    { x: 23 * 16, y: 10 * 16, width: 48, axis: 'vertical', range: 26, speed: 0.035, phase: 0 },
    { x: 30 * 16, y: 9 * 16, width: 48, axis: 'horizontal', range: 28, speed: 0.032, phase: 1.4 },
    // Library floating lift near raised steps
    { x: 80 * 16, y: 8 * 16, width: 40, axis: 'vertical', range: 30, speed: 0.036, phase: 0.6 },
    // Abyss crossing: twin haunted floating ferries
    { x: 101 * 16, y: 11 * 16, width: 48, axis: 'horizontal', range: 38, speed: 0.032, phase: 0 },
    { x: 122 * 16, y: 10 * 16, width: 48, axis: 'vertical', range: 24, speed: 0.038, phase: 1.0 },
    { x: 130 * 16, y: 9 * 16, width: 48, axis: 'horizontal', range: 32, speed: 0.034, phase: 2.1 },
    // Ballroom hovering ghost dais
    { x: 150 * 16, y: 9 * 16, width: 48, axis: 'bob', range: 14, speed: 0.044, phase: 0 },
  ];

  return {
    id: 'world-ghost',
    name: 'MANSÃO',
    theme: 'ghost_house',
    biomeLabel: 'MANSÃO DE FANTASMAS',
    width,
    height,
    tiles: grid,
    enemies,
    coins,
    floatingPlatforms,
    marioStart: { x: 48, y: 192 },
    flagX: flagTile * 16,
    castleX: 182 * 16,
    dryFinishStartX: 169 * 16,
    pipeWarps: [
      {
        from: { x: 166 * 16, y: 11 * 16, width: 16, height: 32 },
        toLevel: 'world-ghost',
        toPos: { x: 170 * 16, y: 12 * 16 },
        type: 'door',
      },
    ],
    bgColor: '#120822',
    timeLimit: 380,
    checkpoints: [
      {
        x: 89 * 16,
        respawnPos: { x: 89 * 16, y: 160 },
      },
    ],
  };
}

// Endless Mode (R1.19.35S.7): 5-Biome Cyclic World Seed & On-Demand Chunk Streaming
// Cycle: 1 Overworld -> 2 Caverna -> 3 Água -> 4 Mansão dos Fantasmas -> 5 Castelo (+ Boss)
export const ENDLESS_BIOME_CYCLE = [
  'overworld',
  'underground',
  'underwater',
  'ghost_house',
  'castle',
] as const;

export const ENDLESS_CHUNK_WIDTH = 16; // 16 tiles = 256px (1 NES screen per chunk)
export const ENDLESS_INITIAL_CHUNKS = 3; // Only first 3 chunks (48 tiles) materialized upfront

export interface EndlessChunkPayload {
  chunkIndex: number;
  startCol: number;
  endCol: number;
  enemies: { type: EnemyType; x: number; y: number }[];
  coins: Point[];
  wCoins: { x: number; y: number; index: number }[];
  floatingPlatforms: FloatingPlatformSpec[];
  checkpoints: { x: number; respawnPos: Point; visible?: boolean }[];
  pipeWarps: NonNullable<LevelData['pipeWarps']>;
}

export interface CreateEndlessLevelOptions {
  eagerAllChunks?: boolean;
  initialChunks?: number;
}

export function normalizeEndlessSeed(seedInput?: number | string): number {
  if (typeof seedInput === 'number') {
    if (!Number.isFinite(seedInput)) {
      return (Math.abs(Math.floor(Date.now())) % 9999999) + 1;
    }
    const mod = Math.abs(Math.floor(seedInput)) % 10000000;
    return mod === 0 ? 1001 : mod;
  }
  if (typeof seedInput === 'string') {
    const trimmed = seedInput.trim();
    if (!trimmed) {
      return (Math.abs(Math.floor(Date.now())) % 9999999) + 1;
    }
    if (/^\d+$/.test(trimmed)) {
      const mod = Math.abs(parseInt(trimmed, 10)) % 10000000;
      return mod === 0 ? 1001 : mod;
    }
    // Deterministic FNV-1a 32-bit hash for alphanumeric seeds (e.g. "MARIO-77")
    let h = 0x811c9dc5;
    const upper = trimmed.toUpperCase();
    for (let i = 0; i < upper.length; i++) {
      h ^= upper.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    const mod = (h >>> 0) % 10000000;
    return mod === 0 ? 1001 : mod;
  }
  return (Math.abs(Math.floor(Date.now())) % 9999999) + 1;
}

export function formatEndlessSeed(seed: number): string {
  return String(normalizeEndlessSeed(seed)).padStart(7, '0');
}

let __proceduralSeedCounter = 0;
let __lastUniqueRunSeed = 0;

export function generateUniqueRunSeed(): number {
  __proceduralSeedCounter = (__proceduralSeedCounter + 1) >>> 0;
  const timeMix = Math.imul(Date.now() ^ __proceduralSeedCounter, 0x9e3779b1) >>> 0;
  const randMix = Math.floor(Math.random() * 0xffffffff) >>> 0;
  const combined = (timeMix ^ randMix ^ Math.imul(__proceduralSeedCounter, 0x85ebca6b)) >>> 0;
  let candidate = normalizeEndlessSeed(combined);
  if (candidate === __lastUniqueRunSeed) {
    candidate = normalizeEndlessSeed(candidate + 1 + (__proceduralSeedCounter % 97));
  }
  __lastUniqueRunSeed = candidate;
  return candidate;
}

export function hashEndlessChunkSeed(
  seed: number | string,
  endlessStage: number,
  chunkIndex: number
): number {
  const normSeed = normalizeEndlessSeed(seed);
  const stage = Math.max(1, Math.floor(endlessStage));
  const chunk = Math.max(0, Math.floor(chunkIndex));
  let h = (normSeed ^ Math.imul(stage, 0x9e3779b1) ^ Math.imul(chunk + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function createEndlessPrng(seed32: number): () => number {
  let s = seed32 >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface EndlessLayoutSpec {
  stage: number;
  normalizedSeed: number;
  seedCode: string;
  cycleIndex: number;
  cycleNumber: number;
  theme: LevelData['theme'];
  biomeLabel: string;
  totalChunks: number;
  width: number;
  finishChunkCount: number;
  finishStartChunk: number;
  levelId: string;
  flagXTile: number;
  castleXTile: number;
  dryFinishStartX?: number;
  cpChunks: [number, number];
  wCoinChunks: number[];
}

interface EndlessLayoutOptions {
  themeOverride?: (typeof ENDLESS_BIOME_CYCLE)[number];
  levelIdOverride?: string;
  biomeLabelOverride?: string;
  chunkCountOverride?: number;
}

function getEndlessLayoutSpec(
  seedInput: number | string,
  endlessStage: number,
  options?: EndlessLayoutOptions
): EndlessLayoutSpec {
  const stage = Math.max(1, Math.floor(endlessStage));
  const normalizedSeed = normalizeEndlessSeed(seedInput);
  const seedCode = formatEndlessSeed(normalizedSeed);
  const cycleIndex = (stage - 1) % ENDLESS_BIOME_CYCLE.length;
  const cycleNumber = Math.floor((stage - 1) / ENDLESS_BIOME_CYCLE.length) + 1;
  const theme = options?.themeOverride ?? ENDLESS_BIOME_CYCLE[cycleIndex];

  const biomeLabelMap: Record<(typeof ENDLESS_BIOME_CYCLE)[number], string> = {
    overworld: 'OVERWORLD',
    underground: 'CAVERNA',
    underwater: 'ÁGUA',
    ghost_house: 'MANSÃO FANTASMA',
    castle: 'CASTELO',
  };

  const totalChunks = options?.chunkCountOverride ?? Math.min(22, 13 + Math.floor((stage - 1) * 0.65));
  const width = totalChunks * ENDLESS_CHUNK_WIDTH;
  const finishChunkCount = theme === 'underwater' || theme === 'ghost_house' ? 3 : 2;
  const finishStartChunk = totalChunks - finishChunkCount;
  const levelId = options?.levelIdOverride ?? `endless-${stage}-${normalizedSeed}`;

  let flagXTile = (finishStartChunk + 1) * ENDLESS_CHUNK_WIDTH - 2;
  let castleXTile = (finishStartChunk + 1) * ENDLESS_CHUNK_WIDTH + 5;
  let dryFinishStartX: number | undefined = undefined;

  if (theme === 'castle') {
    flagXTile = 99999;
    castleXTile = width - 7;
  } else if (theme === 'underwater') {
    const dryShoreStartTile = (finishStartChunk + 1) * ENDLESS_CHUNK_WIDTH;
    flagXTile = dryShoreStartTile + 13;
    castleXTile = (finishStartChunk + 2) * ENDLESS_CHUNK_WIDTH + 4;
    dryFinishStartX = dryShoreStartTile * 16;
  } else if (theme === 'ghost_house') {
    const dryCourtyardStartTile = (finishStartChunk + 1) * ENDLESS_CHUNK_WIDTH;
    flagXTile = dryCourtyardStartTile + 8;
    castleXTile = (finishStartChunk + 2) * ENDLESS_CHUNK_WIDTH + 4;
    dryFinishStartX = dryCourtyardStartTile * 16;
  }

  const cp1Chunk = Math.max(2, Math.floor(finishStartChunk * 0.38));
  const cp2Chunk = Math.max(cp1Chunk + 1, Math.min(finishStartChunk - 1, Math.floor(finishStartChunk * 0.72)));

  const rawWChunks = [
    1,
    Math.max(3, Math.floor(finishStartChunk * 0.34)),
    Math.max(5, Math.floor(finishStartChunk * 0.66)),
    Math.max(7, finishStartChunk - 1),
  ];
  const wCoinChunks: number[] = [];
  for (const c of rawWChunks) {
    let clamped = Math.max(1, Math.min(finishStartChunk - 1, c));
    while (wCoinChunks.includes(clamped) && clamped < finishStartChunk - 1) {
      clamped++;
    }
    if (!wCoinChunks.includes(clamped)) {
      wCoinChunks.push(clamped);
    }
  }

  return {
    stage,
    normalizedSeed,
    seedCode,
    cycleIndex,
    cycleNumber,
    theme,
    biomeLabel: options?.biomeLabelOverride ?? `CICLO ${cycleNumber} - ${biomeLabelMap[theme]}`,
    totalChunks,
    width,
    finishChunkCount,
    finishStartChunk,
    levelId,
    flagXTile,
    castleXTile,
    dryFinishStartX,
    cpChunks: [cp1Chunk, cp2Chunk],
    wCoinChunks,
  };
}

export function materializeEndlessChunk(
  level: LevelData,
  chunkIndex: number
): EndlessChunkPayload | null {
  const isSingleplayer =
    level.singleplayerWorld !== undefined && level.singleplayerStage !== undefined;
  const stage = isSingleplayer
    ? (level.singleplayerWorld! - 1) * SINGLEPLAYER_STAGES_PER_WORLD + level.singleplayerStage!
    : level.endlessStage ?? 1;
  const seed = level.seed ?? 1001;
  const chunkWidth = level.chunkWidth ?? ENDLESS_CHUNK_WIDTH;
  const layout = getEndlessLayoutSpec(
    seed,
    stage,
    isSingleplayer
      ? {
          themeOverride: level.theme as (typeof ENDLESS_BIOME_CYCLE)[number],
          levelIdOverride: level.id,
          biomeLabelOverride: level.biomeLabel,
          chunkCountOverride: level.totalChunks,
        }
      : undefined
  );

  if (chunkIndex < 0 || chunkIndex >= layout.totalChunks) {
    return null;
  }

  const generatedSet = new Set(level.generatedChunkIndices ?? []);
  if (generatedSet.has(chunkIndex)) {
    return null;
  }

  const grid = level.tiles;
  const width = level.width;
  const startCol = chunkIndex * chunkWidth;
  const endCol = Math.min(width, startCol + chunkWidth);
  const span = endCol - startCol;
  const theme = layout.theme;

  const rand = createEndlessPrng(hashEndlessChunkSeed(layout.normalizedSeed, stage, chunkIndex));
  const stageDiff = isSingleplayer
    ? Math.min(1, (stage - 1) / 34)
    : Math.min(1, (stage - 1) / 14);
  const chunkProgress =
    layout.finishStartChunk > 2
      ? Math.max(0, Math.min(1, (chunkIndex - 1) / (layout.finishStartChunk - 2)))
      : 0;
  const localDiff = Math.min(1, stageDiff * 0.65 + chunkProgress * 0.35);

  const groundTileType: TileType =
    theme === 'underground'
      ? 'underground_ground'
      : theme === 'castle'
      ? 'castle_stone'
      : theme === 'underwater'
      ? 'sea_ground'
      : theme === 'ghost_house'
      ? 'ghost_floor'
      : 'ground';

  const brickTileType: TileType =
    theme === 'underground'
      ? 'underground_brick'
      : theme === 'castle'
      ? 'hard_block'
      : theme === 'underwater'
      ? 'coral'
      : theme === 'ghost_house'
      ? 'ghost_brick'
      : 'brick';

  const ceilingTileType: TileType | null =
    theme === 'underground'
      ? 'underground_brick'
      : theme === 'castle'
      ? 'castle_stone'
      : theme === 'ghost_house'
      ? 'ghost_brick'
      : null;

  const setTile = (row: number, col: number, type: TileType, content: ItemContent = 'none', invisible = false) => {
    if (row < 0 || row >= level.height || col < 0 || col >= width) return;
    grid[row][col] = {
      type,
      content,
      bumpOffset: 0,
      bumpVel: 0,
      ...(invisible ? { invisible: true } : {}),
    };
  };

  const fillCeiling = (fromCol: number, count: number) => {
    if (!ceilingTileType) return;
    for (let c = 0; c < count; c++) {
      const col = fromCol + c;
      if (col < 0 || col >= width) continue;
      setTile(0, col, ceilingTileType);
      setTile(1, col, ceilingTileType);
    }
  };

  const placeGroundSpan = (fromCol: number, count: number) => {
    for (let c = 0; c < count; c++) {
      const col = fromCol + c;
      if (col < 0 || col >= width) continue;
      setTile(13, col, groundTileType);
      setTile(14, col, groundTileType);
    }
    fillCeiling(fromCol, count);
  };

  const placePit = (fromCol: number, gapLen: number) => {
    fillCeiling(fromCol, gapLen);
    if (theme === 'castle') {
      for (let c = 0; c < gapLen; c++) {
        const col = fromCol + c;
        if (col < 0 || col >= width) continue;
        setTile(13, col, 'lava');
        setTile(14, col, 'lava');
      }
      if (gapLen >= 2 && rand() < 0.58 + localDiff * 0.36) {
        const bubbleCol = fromCol + Math.floor(gapLen / 2);
        enemies.push({ type: 'lava_bubble', x: bubbleCol * 16 + 8, y: 13 * 16 });
      }
    }
  };

  const enemies: { type: EnemyType; x: number; y: number }[] = [];
  const coins: Point[] = [];
  const wCoins: { x: number; y: number; index: number }[] = [];
  const floatingPlatforms: FloatingPlatformSpec[] = [];
  const checkpoints: { x: number; respawnPos: Point; visible?: boolean }[] = [];
  const pipeWarps: NonNullable<LevelData['pipeWarps']> = [];

  const spawnProfile = EnemySpawnManager.getProfile(stage, theme);

  const spawnEnemy = (tx: number, tyTile: number, forceType?: EnemyType) => {
    const type =
      forceType ??
      EnemySpawnManager.pickEnemyType(stage, theme, rand, { allowAerial: true });
    enemies.push(EnemySpawnManager.createSpawnSpec(type, tx, tyTile, rand));
  };

  const spawnEnemyPack = (txSlots: number[], tyTile: number) => {
    const specs = EnemySpawnManager.generateChunkSpawns(
      stage,
      theme,
      rand,
      txSlots,
      tyTile,
      localDiff * 0.85
    );
    enemies.push(...specs);
  };

  // Clear this chunk slice before writing
  for (let ty = 0; ty < level.height; ty++) {
    for (let tx = startCol; tx < endCol; tx++) {
      grid[ty][tx] = null;
    }
  }

  if (chunkIndex === 0) {
    // Safe starting zone
    placeGroundSpan(startCol, span);
    if (theme === 'ghost_house') {
      for (let y = 2; y <= 12; y++) {
        setTile(y, startCol, 'ghost_brick');
      }
    }
    setTile(9, startCol + 9, brickTileType);
    setTile(9, startCol + 10, 'question', 'coin');
    setTile(9, startCol + 11, brickTileType);
    coins.push(
      { x: (startCol + 9) * 16 + 8, y: 7 * 16 },
      { x: (startCol + 10) * 16 + 8, y: 7 * 16 },
      { x: (startCol + 11) * 16 + 8, y: 7 * 16 }
    );
  } else if (chunkIndex < layout.finishStartChunk) {
    // Interior procedural chunk: always guarantee 2-tile entry & exit anchor floor (seamless boundary continuity)
    placeGroundSpan(startCol, 2);
    placeGroundSpan(endCol - 2, 2);

    const r = rand();
    let chunkType: number;
    if (theme === 'ghost_house') {
      if (r < 0.22 - localDiff * 0.08) chunkType = 0; // Haunted library + ? coin + ghosts
      else if (r < 0.42) chunkType = 1; // Gothic pillars & attic shelf
      else if (r < 0.62) chunkType = 5; // Floating ferry platforms over haunted chasm
      else if (r < 0.78) chunkType = 3; // Stepping stone pedestals over chasm
      else if (r < 0.90) chunkType = 6; // Dual-tier balcony hall
      else chunkType = 4; // Split stairs + chasm
    } else if (theme === 'underwater') {
      if (r < 0.24 - localDiff * 0.08) chunkType = 0; // Seabed coral canopy + fish patrol
      else if (r < 0.48 + localDiff * 0.1) chunkType = 1; // Coral reef gates & narrow swim tunnels
      else if (r < 0.68) chunkType = 2; // Deep ocean trench + coin treasure
      else if (r < 0.85) chunkType = 3; // Coral spires
      else chunkType = 6; // Suspended coral arches
    } else {
      if (r < 0.22 - localDiff * 0.1) chunkType = 0; // Flat patrol + block canopy
      else if (r < 0.39) chunkType = 1; // Pipes + Piranha / Castle pillars
      else if (r < 0.56 + localDiff * 0.07) chunkType = 2; // Abyss / Lava pit jump
      else if (r < 0.70 + localDiff * 0.09) chunkType = 3; // Stepping stone pillars
      else if (r < 0.82) chunkType = 4; // Staircase / Split canyon
      else if (r < 0.92) chunkType = 5; // Moving ferry bridge over chasm/lava
      else chunkType = 6; // Two-tier sky bridge
    }

    if (chunkType === 0) {
      // Flat terrain + blocks + optional ceiling stalactites in cave/castle/ghost + patrols
      placeGroundSpan(startCol + 2, span - 4);
      const mid = startCol + 8;
      setTile(9, mid - 2, brickTileType);
      setTile(9, mid - 1, 'question', 'coin');
      setTile(9, mid, brickTileType);
      setTile(9, mid + 1, 'question', 'coin');
      setTile(9, mid + 2, brickTileType);
      if (rand() > 0.65) {
        setTile(5, mid, 'question', 'coin', true);
      }
      if (ceilingTileType && localDiff > 0.32 && rand() < 0.55) {
        setTile(2, startCol + 4, ceilingTileType);
        setTile(2, startCol + 11, ceilingTileType);
        if (localDiff > 0.68) {
          setTile(3, startCol + 4, ceilingTileType);
        }
      }
      coins.push(
        { x: (mid - 1) * 16 + 8, y: 7 * 16 },
        { x: (mid + 1) * 16 + 8, y: 7 * 16 }
      );
      const slots =
        localDiff >= 0.4 ? [startCol + 4, mid, startCol + 12] : [startCol + 4, startCol + 11];
      spawnEnemyPack(slots, 12);
    } else if (chunkType === 1) {
      // Biome signature obstacle: Pipes / Coral Reef Gates / Gothic Pillars / Castle Columns
      placeGroundSpan(startCol + 2, span - 4);
      if (theme === 'underwater') {
        // Upper and lower coral reefs forming a swim gate that tightens with difficulty
        const topDepth = localDiff > 0.55 ? 4 : 3;
        const botHeight = localDiff > 0.45 ? 3 : 2;
        for (let bx = startCol + 4; bx <= startCol + 5; bx++) {
          for (let py = 0; py <= topDepth; py++) setTile(py, bx, 'coral');
          for (let py = 13 - botHeight; py <= 12; py++) setTile(py, bx, 'coral');
        }
        for (let bx = startCol + 10; bx <= startCol + 11; bx++) {
          for (let py = 0; py <= 2 + Math.floor(localDiff * 2); py++) setTile(py, bx, 'coral');
          for (let py = 11; py <= 12; py++) setTile(py, bx, 'coral');
        }
        coins.push(
          { x: (startCol + 7) * 16 + 8, y: 7 * 16 },
          { x: (startCol + 8) * 16 + 8, y: 7 * 16 }
        );
        spawnEnemyPack([startCol + 7, startCol + 13], 8);
      } else if (theme === 'castle') {
        const h1 = 2 + Math.floor(rand() * 2);
        const h2 = 2 + Math.floor(rand() * 2);
        for (let py = 13 - h1; py <= 12; py++) {
          setTile(py, startCol + 4, 'hard_block');
          setTile(py, startCol + 5, 'hard_block');
        }
        for (let py = 13 - h2; py <= 12; py++) {
          setTile(py, startCol + 10, 'hard_block');
          setTile(py, startCol + 11, 'hard_block');
        }
        if (localDiff >= 0.35) {
          for (let oy = 2; oy <= 3; oy++) {
            setTile(oy, startCol + 7, 'castle_stone');
            setTile(oy, startCol + 8, 'castle_stone');
          }
        }
        spawnEnemyPack([startCol + 7, startCol + 13], 12);
      } else if (theme === 'ghost_house') {
        for (let py = 2; py <= 4; py++) {
          setTile(py, startCol + 4, 'ghost_brick');
          setTile(py, startCol + 11, 'ghost_brick');
        }
        for (let px = startCol + 6; px <= startCol + 9; px++) {
          setTile(8, px, 'ghost_brick');
        }
        setTile(12, startCol + 5, 'ghost_brick');
        setTile(11, startCol + 5, 'ghost_brick');
        coins.push(
          { x: (startCol + 7) * 16 + 8, y: 6 * 16 },
          { x: (startCol + 8) * 16 + 8, y: 6 * 16 }
        );
        spawnEnemyPack([startCol + 7, startCol + 12], 12);
        if (rand() < 0.7 + localDiff * 0.25) {
          spawnEnemy(startCol + 8, 6, 'boo');
        }
      } else {
        // Overworld / Underground pipes + piranha
        const pipeH1 = 2 + Math.floor(rand() * 2 + localDiff * 0.8);
        placePipe(grid, startCol + 4, 12, Math.min(4, pipeH1));
        const piranhaChance = Math.min(0.96, spawnProfile.piranhaChance + localDiff * 0.2);
        if (rand() < piranhaChance) {
          enemies.push({
            type: 'piranha',
            x: (startCol + 4) * 16 + 8,
            y: (13 - Math.min(4, pipeH1)) * 16,
          });
        }
        if (rand() < 0.35 + localDiff * 0.5) {
          const pipeH2 = 2 + Math.floor(rand() * 2);
          placePipe(grid, startCol + 10, 12, pipeH2);
          if (rand() < piranhaChance) {
            enemies.push({
              type: 'piranha',
              x: (startCol + 10) * 16 + 8,
              y: (13 - pipeH2) * 16,
            });
          }
        }
        spawnEnemyPack([startCol + 7, startCol + 13], 12);
      }
    } else if (chunkType === 2) {
      // Abyss / Lava / Deep Sea Trench jumps (always safe jump width <= 4, or 5 on high diff with safety coin arc)
      const gap1 = localDiff >= 0.55 ? 4 : stage >= 2 ? 3 : 2;
      placeGroundSpan(startCol + 2, 2);
      placePit(startCol + 4, gap1);
      for (let c = 0; c < gap1; c++) {
        coins.push({ x: (startCol + 4 + c) * 16 + 8, y: 9 * 16 });
      }
      const midStart = startCol + 4 + gap1;
      const afterMid = endCol - 2;
      const midWidth = Math.max(2, afterMid - midStart);

      if (midWidth >= 6 && localDiff >= 0.35 && rand() < 0.65) {
        const landLen = 3;
        placeGroundSpan(midStart, landLen);
        spawnEnemy(midStart + 1, 12);
        const gap2 = afterMid - (midStart + landLen);
        if (gap2 >= 2 && gap2 <= 4) {
          placePit(midStart + landLen, gap2);
          coins.push({ x: (midStart + landLen + 1) * 16 + 8, y: 9 * 16 });
        } else {
          placeGroundSpan(midStart + landLen, Math.max(0, gap2));
        }
      } else {
        placeGroundSpan(midStart, midWidth);
        if (midWidth >= 3) {
          spawnEnemyPack([midStart + 1, midStart + midWidth - 1], 12);
        }
      }
    } else if (chunkType === 3) {
      // Stepping Stone Pillars over Abyss / Lava / Trench
      placeGroundSpan(startCol + 2, 1);
      let cursor = startCol + 3;
      const pillars = localDiff >= 0.45 ? 3 : 2;
      for (let p = 0; p < pillars; p++) {
        const gap = p === 0 ? 2 : localDiff >= 0.5 && rand() > 0.4 ? 3 : 2;
        if (cursor + gap + 2 > endCol - 2) break;
        placePit(cursor, gap);
        cursor += gap;
        const pW = localDiff >= 0.55 && rand() > 0.45 ? 1 : 2;
        const pY = 10 + Math.floor(rand() * 3);
        placePit(cursor, pW);
        for (let px = 0; px < pW; px++) {
          for (let py = pY; py <= 14; py++) {
            setTile(py, cursor + px, theme === 'underwater' ? 'coral' : 'hard_block');
          }
        }
        coins.push({ x: cursor * 16 + 8, y: (pY - 2) * 16 });
        cursor += pW;
      }
      if (cursor < endCol - 2) {
        placePit(cursor, endCol - 2 - cursor);
      }
      if (localDiff >= 0.3) {
        spawnEnemy(startCol + 8, theme === 'ghost_house' ? 7 : 8);
      }
    } else if (chunkType === 4) {
      // Staircase / Split Canyon
      const stSize = localDiff >= 0.5 ? 3 : 2;
      const pitW = localDiff >= 0.35 ? 3 : 2;
      placeGroundSpan(startCol + 2, stSize);
      for (let sIdx = 1; sIdx <= stSize; sIdx++) {
        for (let sy = 13 - sIdx; sy <= 12; sy++) {
          setTile(sy, startCol + 1 + sIdx, 'hard_block');
        }
      }
      const pitStart = startCol + 2 + stSize;
      placePit(pitStart, pitW);
      for (let c = 0; c < pitW; c++) {
        coins.push({ x: (pitStart + c) * 16 + 8, y: (11 - stSize) * 16 });
      }
      const descStart = pitStart + pitW;
      const descSpan = Math.max(0, endCol - 2 - descStart);
      placeGroundSpan(descStart, descSpan);
      for (let sIdx = stSize; sIdx >= 1; sIdx--) {
        const col = descStart + (stSize - sIdx);
        if (col < endCol - 2) {
          for (let sy = 13 - sIdx; sy <= 12; sy++) {
            setTile(sy, col, 'hard_block');
          }
        }
      }
      if (descStart + stSize < endCol - 1) {
        spawnEnemy(descStart + stSize, 12);
      }
    } else if (chunkType === 5) {
      // Moving Ferry Platforms over Wide Abyss / Lava Chasm (especially awesome in Ghost House & Castle!)
      placeGroundSpan(startCol + 2, 1);
      placeGroundSpan(endCol - 3, 1);
      const chasmStart = startCol + 3;
      const chasmLen = 10;
      placePit(chasmStart, chasmLen);

      const speedBase = 0.032 + localDiff * 0.022;
      floatingPlatforms.push(
        {
          x: (startCol + 5) * 16,
          y: 10 * 16,
          width: 44,
          axis: rand() > 0.45 ? 'horizontal' : 'vertical',
          range: 24,
          speed: speedBase,
          phase: 0,
        },
        {
          x: (startCol + 10) * 16,
          y: 9 * 16,
          width: 44,
          axis: theme === 'ghost_house' ? 'bob' : 'horizontal',
          range: 22,
          speed: speedBase * 1.08,
          phase: 1.6,
        }
      );
      coins.push(
        { x: (startCol + 6) * 16 + 8, y: 7 * 16 },
        { x: (startCol + 8) * 16 + 8, y: 6 * 16 },
        { x: (startCol + 10) * 16 + 8, y: 7 * 16 }
      );
      if (theme === 'ghost_house') {
        spawnEnemy(startCol + 8, 6, 'boo');
      } else if (localDiff >= 0.25) {
        spawnEnemy(startCol + 8, 7, 'paratroopa');
      }
    } else {
      // Two-tier sky bridge / Haunted attic gallery
      placeGroundSpan(startCol + 2, span - 4);
      for (let i = 3; i <= 12; i++) {
        const isQ = i === 6 || i === 9;
        setTile(8, startCol + i, isQ ? 'question' : brickTileType, isQ ? 'coin' : 'none');
        if (i % 2 === 0) {
          coins.push({ x: (startCol + i) * 16 + 8, y: 6 * 16 });
        }
      }
      spawnEnemyPack([startCol + 5, startCol + 11], 12);
      if (localDiff >= 0.25 || layout.cycleNumber >= 2) {
        spawnEnemy(startCol + 8, 7);
      }
    }

    // Checkpoints guaranteed on solid anchor floor (startCol + 1)
    if (chunkIndex === layout.cpChunks[0] || chunkIndex === layout.cpChunks[1]) {
      const cpX = (startCol + 1) * 16;
      checkpoints.push({
        x: cpX,
        respawnPos: { x: cpX, y: theme === 'underwater' ? 160 : 192 },
      });
    }

    // Deterministic W-Coin placement on designated interior chunks
    const wCoinIdx = layout.wCoinChunks.indexOf(chunkIndex);
    if (wCoinIdx !== -1) {
      const wxCol = startCol + 8;
      // Pick first clear 2x2 row around sky/swim altitude
      let chosenRow = 5;
      for (const candidateRow of [5, 6, 4, 7, 10]) {
        const clear2x2 =
          !grid[candidateRow]?.[wxCol] &&
          !grid[candidateRow]?.[wxCol + 1] &&
          !grid[candidateRow + 1]?.[wxCol] &&
          !grid[candidateRow + 1]?.[wxCol + 1];
        if (clear2x2) {
          chosenRow = candidateRow;
          break;
        }
      }
      wCoins.push({
        x: wxCol * 16 - 2,
        y: chosenRow * 16 - 2,
        index: wCoinIdx,
      });
    }
  } else {
    // Finish Region Chunks (chunkIndex >= layout.finishStartChunk)
    const offsetChunk = chunkIndex - layout.finishStartChunk;

    if (theme === 'castle') {
      if (offsetChunk === 0) {
        // Approach step + Bowser Boss Bridge start + Bowser!
        placeGroundSpan(startCol, 4);
        for (let sx = startCol + 1; sx <= startCol + 3; sx++) {
          setTile(12, sx, 'castle_stone');
        }
        const bridgeStart = startCol + 4;
        fillCeiling(bridgeStart, endCol - bridgeStart);
        for (let bx = bridgeStart; bx < endCol; bx++) {
          setTile(12, bx, 'bridge');
          setTile(13, bx, 'lava');
          setTile(14, bx, 'lava');
        }
        // Overhead stone platform above bridge
        for (let ox = startCol + 8; ox <= startCol + 12; ox++) {
          setTile(7, ox, 'castle_stone');
        }
        // Spawn Bowser on the bridge
        enemies.push({ type: 'bowser', x: (startCol + 12) * 16, y: 12 * 16 - 24 });
      } else {
        // Bridge continuation + Axe + Victory Chamber + Castle
        const axeTile = startCol + 5;
        fillCeiling(startCol, axeTile - startCol);
        for (let bx = startCol; bx < axeTile; bx++) {
          setTile(12, bx, 'bridge');
          setTile(13, bx, 'lava');
          setTile(14, bx, 'lava');
        }
        for (let wy = 0; wy <= 8; wy++) {
          setTile(wy, axeTile, 'castle_stone');
        }
        setTile(12, axeTile, 'hard_block');
        setTile(11, axeTile, 'axe');
        setTile(13, axeTile, 'lava');
        setTile(14, axeTile, 'lava');

        placeGroundSpan(axeTile + 1, endCol - (axeTile + 1));
        const cxTile = layout.castleXTile;
        for (let cx = cxTile; cx <= Math.min(endCol - 2, cxTile + 4); cx++) {
          for (let cy = 8; cy <= 12; cy++) {
            setTile(cy, cx, 'castle_brick');
          }
          if (cx % 2 === 0) {
            setTile(7, cx, 'castle_crenel');
          }
        }
        setTile(11, cxTile + 2, 'castle_door');
        setTile(12, cxTile + 2, 'castle_door');
        for (let y = 2; y <= 12; y++) {
          setTile(y, endCol - 1, 'castle_stone');
        }
      }
    } else if (theme === 'underwater') {
      const warpPipeTile = layout.finishStartChunk * chunkWidth + 6;
      const barrierStartTile = layout.finishStartChunk * chunkWidth + 11;
      const dryShoreStartTile = (layout.finishStartChunk + 1) * chunkWidth;
      const emergePipeTile = dryShoreStartTile + 3;

      if (offsetChunk === 0) {
        // Underwater exit warp pipe -> solid coral barrier dividing ocean from dry shore
        for (let sx = startCol; sx < endCol; sx++) {
          setTile(13, sx, 'sea_ground');
          setTile(14, sx, 'sea_ground');
        }
        placePipe(grid, warpPipeTile, 12, 3, true);
        coins.push({ x: warpPipeTile * 16 + 16, y: 8 * 16 });
        for (let bx = barrierStartTile; bx < endCol; bx++) {
          for (let by = 0; by <= 12; by++) {
            setTile(by, bx, 'coral');
          }
        }
        pipeWarps.push({
          from: { x: warpPipeTile * 16, y: 9 * 16, width: 32, height: 16 },
          toLevel: layout.levelId,
          toPos: { x: emergePipeTile * 16 + 8, y: 11 * 16 - 16 },
          type: 'down',
        });
      } else if (offsetChunk === 1) {
        // Dry outdoor surface shore: emergence pipe -> staircase -> flagpole
        for (let gx = startCol; gx < endCol; gx++) {
          setTile(13, gx, 'ground');
          setTile(14, gx, 'ground');
        }
        placePipe(grid, emergePipeTile, 12, 2);
        const stairsStart = emergePipeTile + 4;
        for (let s = 1; s <= 4; s++) {
          const sx = stairsStart + (s - 1);
          for (let sy = 13 - s; sy <= 12; sy++) {
            setTile(sy, sx, 'hard_block');
          }
        }
        const fTile = layout.flagXTile;
        setTile(12, fTile, 'hard_block');
        for (let y = 3; y <= 11; y++) {
          setTile(y, fTile, 'pole');
        }
        setTile(2, fTile, 'pole_top');
      } else {
        // Dry shore castle courtyard
        for (let gx = startCol; gx < endCol; gx++) {
          setTile(13, gx, 'ground');
          setTile(14, gx, 'ground');
        }
        const cxTile = layout.castleXTile;
        for (let cx = cxTile; cx <= Math.min(endCol - 2, cxTile + 5); cx++) {
          for (let cy = 8; cy <= 12; cy++) {
            setTile(cy, cx, 'castle_brick');
          }
          if (cx % 2 === 0) {
            setTile(7, cx, 'castle_crenel');
          }
        }
        setTile(11, cxTile + 2, 'castle_door');
        setTile(12, cxTile + 2, 'castle_door');
      }
    } else if (theme === 'ghost_house') {
      const ghostDoorTile = layout.finishStartChunk * chunkWidth + 11;
      const mansionWallTile = (layout.finishStartChunk + 1) * chunkWidth - 1;
      const dryCourtyardStartTile = (layout.finishStartChunk + 1) * chunkWidth;
      const emergeDoorTile = dryCourtyardStartTile + 2;

      if (offsetChunk === 0) {
        // Haunted Mansion Finale Hall + Steps + Exit Door leading outside!
        placeGroundSpan(startCol, span);
        for (let step = 0; step < 4; step++) {
          const sx = startCol + 4 + step;
          for (let y = 12 - step; y <= 12; y++) {
            setTile(y, sx, 'hard_block');
          }
        }
        setTile(11, ghostDoorTile, 'ghost_door_top');
        setTile(12, ghostDoorTile, 'ghost_door_bottom');
        for (let wy = 2; wy <= 12; wy++) {
          setTile(wy, mansionWallTile, 'ghost_brick');
        }
        pipeWarps.push({
          from: { x: ghostDoorTile * 16, y: 11 * 16, width: 16, height: 32 },
          toLevel: layout.levelId,
          toPos: { x: emergeDoorTile * 16, y: 12 * 16 },
          type: 'door',
        });
      } else if (offsetChunk === 1) {
        // Outside the Mansion Courtyard ("Fora da Mansão") -> Emergence Door + Flagpole
        for (let gx = startCol; gx < endCol; gx++) {
          setTile(13, gx, 'ground');
          setTile(14, gx, 'ground');
        }
        for (let py = 9; py <= 12; py++) {
          setTile(py, dryCourtyardStartTile, 'ghost_brick');
        }
        setTile(9, emergeDoorTile, 'ghost_brick');
        setTile(10, emergeDoorTile, 'ghost_brick');
        setTile(11, emergeDoorTile, 'ghost_door_top');
        setTile(12, emergeDoorTile, 'ghost_door_bottom');

        const fTile = layout.flagXTile;
        setTile(12, fTile, 'hard_block');
        for (let y = 3; y <= 11; y++) {
          setTile(y, fTile, 'pole');
        }
        setTile(2, fTile, 'pole_top');
      } else {
        // Exterior Courtyard Castle
        for (let gx = startCol; gx < endCol; gx++) {
          setTile(13, gx, 'ground');
          setTile(14, gx, 'ground');
        }
        const cxTile = layout.castleXTile;
        for (let cx = cxTile; cx <= Math.min(endCol - 2, cxTile + 5); cx++) {
          for (let cy = 8; cy <= 12; cy++) {
            setTile(cy, cx, 'castle_brick');
          }
          if (cx % 2 === 0) {
            setTile(7, cx, 'castle_crenel');
          }
        }
        setTile(11, cxTile + 2, 'castle_door');
        setTile(12, cxTile + 2, 'castle_door');
      }
    } else {
      // Overworld & Underground standard finish (stairs + flagpole + castle)
      if (offsetChunk === 0) {
        placeGroundSpan(startCol, span);
        const stairsStart = startCol + 4;
        for (let s = 1; s <= 4; s++) {
          for (let sy = 13 - s; sy <= 12; sy++) {
            setTile(sy, stairsStart + (s - 1), 'hard_block');
          }
        }
        const fTile = layout.flagXTile;
        setTile(12, fTile, 'hard_block');
        for (let y = 3; y <= 11; y++) {
          setTile(y, fTile, 'pole');
        }
        setTile(2, fTile, 'pole_top');
      } else {
        for (let gx = startCol; gx < endCol; gx++) {
          setTile(13, gx, groundTileType);
          setTile(14, gx, groundTileType);
        }
        const cxTile = layout.castleXTile;
        for (let cx = cxTile; cx <= Math.min(endCol - 2, cxTile + 5); cx++) {
          for (let cy = 8; cy <= 12; cy++) {
            setTile(cy, cx, 'castle_brick');
          }
          if (cx % 2 === 0) {
            setTile(7, cx, 'castle_crenel');
          }
        }
        setTile(11, cxTile + 2, 'castle_door');
        setTile(12, cxTile + 2, 'castle_door');
      }
    }
  }

  // Persist generated chunk content onto the LevelData containers
  if (!level.generatedChunkIndices) {
    level.generatedChunkIndices = [];
  }
  level.generatedChunkIndices.push(chunkIndex);

  level.enemies.push(...enemies);
  level.coins.push(...coins);
  if (wCoins.length > 0) {
    if (!level.wCoins) level.wCoins = [];
    for (const wc of wCoins) {
      level.wCoins.push({ x: wc.x, y: wc.y });
    }
  }
  if (floatingPlatforms.length > 0) {
    if (!level.floatingPlatforms) level.floatingPlatforms = [];
    level.floatingPlatforms.push(...floatingPlatforms);
  }
  if (checkpoints.length > 0) {
    if (!level.checkpoints) level.checkpoints = [];
    level.checkpoints.push(...checkpoints);
  }
  if (pipeWarps.length > 0) {
    if (!level.pipeWarps) level.pipeWarps = [];
    level.pipeWarps.push(...pipeWarps);
  }

  return {
    chunkIndex,
    startCol,
    endCol,
    enemies,
    coins,
    wCoins,
    floatingPlatforms,
    checkpoints,
    pipeWarps,
  };
}

export function materializeAllEndlessChunks(level: LevelData): EndlessChunkPayload[] {
  const totalChunks = level.totalChunks ?? Math.ceil(level.width / (level.chunkWidth ?? ENDLESS_CHUNK_WIDTH));
  const payloads: EndlessChunkPayload[] = [];
  for (let ci = 0; ci < totalChunks; ci++) {
    const p = materializeEndlessChunk(level, ci);
    if (p) payloads.push(p);
  }
  return payloads;
}

// Procedural Endless Level Generator with 5 Cyclic Biomes + World Seed + On-Demand Chunk Streaming
export function createEndlessLevel(
  seed: number | string = generateUniqueRunSeed(),
  endlessStage: number = 1,
  options: CreateEndlessLevelOptions = {}
): LevelData {
  const layout = getEndlessLayoutSpec(seed, endlessStage);
  const { stage, normalizedSeed, seedCode, cycleIndex, cycleNumber, theme, biomeLabel, totalChunks, width } =
    layout;
  const height = 15;
  const grid = createEmptyGrid(width, height);

  const bgColor =
    theme === 'overworld'
      ? '#5c94fc'
      : theme === 'underground'
      ? '#000000'
      : theme === 'underwater'
      ? '#1840b8'
      : theme === 'ghost_house'
      ? '#120822'
      : '#140406';

  const spawnProfile = EnemySpawnManager.getProfile(stage, theme);
  const timeLimit = Math.max(180, 420 - (cycleNumber - 1) * 30 - cycleIndex * 10);

  const level: LevelData = {
    id: layout.levelId,
    name: `INF-${stage}`,
    theme,
    biomeLabel,
    width,
    height,
    tiles: grid,
    enemies: [],
    coins: [],
    wCoins: [],
    floatingPlatforms: [],
    checkpoints: [],
    marioStart: { x: 40, y: theme === 'underwater' ? 144 : 192 },
    flagX: layout.flagXTile * 16,
    castleX: (layout.castleXTile + 2) * 16,
    dryFinishStartX: layout.dryFinishStartX,
    bgColor,
    timeLimit,
    endlessStage: stage,
    cycleNumber,
    seed: normalizedSeed,
    seedCode,
    isChunkStreamed: true,
    chunkWidth: ENDLESS_CHUNK_WIDTH,
    totalChunks,
    generatedChunkIndices: [],
    endlessDifficultyLevel: Number((1 + (stage - 1) * 0.25).toFixed(2)),
    enemySpeedMultiplier: spawnProfile.speedMultiplier,
  };

  // Materialize only the initial chunks around Mario's start (unless eagerAllChunks is requested);
  // remaining chunks are calculated on-demand by the engine as the player approaches!
  const initialCount = options.eagerAllChunks
    ? totalChunks
    : Math.max(1, Math.min(totalChunks, options.initialChunks ?? ENDLESS_INITIAL_CHUNKS));

  for (let ci = 0; ci < initialCount; ci++) {
    materializeEndlessChunk(level, ci);
  }

  return level;
}


export const SINGLEPLAYER_WORLD_COUNT = 7;
export const SINGLEPLAYER_STAGES_PER_WORLD = 5;

const SINGLEPLAYER_WORLD_THEMES: Record<number, [LevelData['theme'], LevelData['theme'], LevelData['theme'], LevelData['theme'], LevelData['theme']]> = {
  1: ['overworld', 'underground', 'overworld', 'ghost_house', 'castle'],
  2: ['overworld', 'underwater', 'underground', 'overworld', 'castle'],
  3: ['overworld', 'underwater', 'ghost_house', 'underground', 'castle'],
  4: ['underground', 'overworld', 'underwater', 'ghost_house', 'castle'],
  5: ['overworld', 'ghost_house', 'underground', 'underwater', 'castle'],
  6: ['ghost_house', 'underwater', 'underground', 'overworld', 'castle'],
  7: ['overworld', 'underground', 'underwater', 'ghost_house', 'castle'],
};

const SINGLEPLAYER_WORLD_NAMES: Record<number, string> = {
  1: 'PLANÍCIES INICIAIS',
  2: 'ARQUIPÉLAGO & GRUTAS',
  3: 'VALE ASSOMBRADO',
  4: 'CAVERNAS PROFUNDAS',
  5: 'TERRAS SOMBRIAS',
  6: 'ABISMO ESPECTRAL',
  7: 'REINO FINAL',
};

export interface SingleplayerLevelOverrides {
  seedOverride?: number | string;
  id?: string;
  name?: string;
  biomeLabel?: string;
  smwNodeId?: string;
  smwWorldName?: string;
  isFinalCastle?: boolean;
}

// Build a procedural stage for Singleplayer 7-World x 5-Stage Campaign using the R1.19.35S.7 Seed + PRNG engine
export function createSingleplayerLevel(
  world: number = 1,
  stage: number = 1,
  overrides?: SingleplayerLevelOverrides
): LevelData {
  const w = Math.max(1, Math.min(SINGLEPLAYER_WORLD_COUNT, Math.floor(world)));
  const st = Math.max(1, Math.min(SINGLEPLAYER_STAGES_PER_WORLD, Math.floor(stage)));
  const overallIndex = (w - 1) * SINGLEPLAYER_STAGES_PER_WORLD + st; // 1..35

  const worldThemes = SINGLEPLAYER_WORLD_THEMES[w] || SINGLEPLAYER_WORLD_THEMES[1];
  const theme = (worldThemes[st - 1] || 'overworld') as (typeof ENDLESS_BIOME_CYCLE)[number];
  const isFinalCastle =
    overrides?.isFinalCastle ?? (w === SINGLEPLAYER_WORLD_COUNT && st === SINGLEPLAYER_STAGES_PER_WORLD);

  // Use explicit seedOverride when provided, or generate a brand-new unique seed every time a map is entered
  const normalizedSeed =
    overrides?.seedOverride !== undefined
      ? normalizeEndlessSeed(overrides.seedOverride)
      : generateUniqueRunSeed();

  const biomeLabelMap: Record<(typeof ENDLESS_BIOME_CYCLE)[number], string> = {
    overworld: 'SUPERFÍCIE',
    underground: 'CAVERNA',
    underwater: 'OCEANO',
    ghost_house: 'MANSÃO FANTASMA',
    castle: isFinalCastle ? 'CASTELO FINAL' : `CASTELO ${w}`,
  };

  const bgColor =
    theme === 'overworld'
      ? '#5c94fc'
      : theme === 'underground'
      ? '#000000'
      : theme === 'underwater'
      ? '#1840b8'
      : theme === 'ghost_house'
      ? '#120822'
      : '#140406';

  const seedChunkJitter = hashEndlessChunkSeed(normalizedSeed, overallIndex, 999) % 3;
  const totalChunks = Math.min(20, 11 + Math.floor((overallIndex - 1) * 0.25) + seedChunkJitter);
  const defaultId = `sp-${w}-${st}-${normalizedSeed}`;
  const defaultName = `${w}-${st}`;
  const defaultBiomeLabel = `MUNDO ${w} (${SINGLEPLAYER_WORLD_NAMES[w]}) · ${biomeLabelMap[theme]}`;

  const layout = getEndlessLayoutSpec(normalizedSeed, overallIndex, {
    themeOverride: theme,
    levelIdOverride: overrides?.id ?? defaultId,
    biomeLabelOverride: overrides?.biomeLabel ?? defaultBiomeLabel,
    chunkCountOverride: totalChunks,
  });

  const spawnProfile = EnemySpawnManager.getProfile(overallIndex, theme);
  const timeLimit = Math.max(240, 420 - w * 15);
  const grid = createEmptyGrid(layout.width, 15);

  const level: LevelData = {
    id: layout.levelId,
    name: overrides?.name ?? defaultName,
    theme,
    biomeLabel: layout.biomeLabel,
    width: layout.width,
    height: 15,
    tiles: grid,
    enemies: [],
    coins: [],
    wCoins: [],
    floatingPlatforms: [],
    checkpoints: [],
    marioStart: { x: 40, y: theme === 'underwater' ? 144 : 192 },
    flagX: layout.flagXTile * 16,
    castleX: (layout.castleXTile + 2) * 16,
    dryFinishStartX: layout.dryFinishStartX,
    bgColor,
    timeLimit,
    seed: normalizedSeed,
    seedCode: layout.seedCode,
    chunkWidth: ENDLESS_CHUNK_WIDTH,
    totalChunks: layout.totalChunks,
    generatedChunkIndices: [],
    isChunkStreamed: false,
    enemySpeedMultiplier: spawnProfile.speedMultiplier,
    singleplayerWorld: w,
    singleplayerStage: st,
    isFinalCastle,
    smwNodeId: overrides?.smwNodeId,
    smwWorldName: overrides?.smwWorldName,
  };

  materializeAllEndlessChunks(level);
  return level;
}

export const EDITOR_MAX_ENEMIES = 60;
export const EDITOR_MAX_COINS = 120;
export const EDITOR_MAX_FLOATING_PLATFORMS = 16;
export const EDITOR_MAX_YOSHIS = 4;
export const EDITOR_MAX_CARRYABLES = 16;
export const EDITOR_MAX_KEYHOLES = 4;
export const EDITOR_MAX_SECONDARY_ENTRANCES = 32;
export const EDITOR_MAX_TOTAL_ENTITIES = 180;
export const EDITOR_MAX_CUSTOM_LEVELS = 10;

export function normalizeSecondaryEntrances(
  raw: unknown,
  widthTiles: number = EDITOR_MAX_LEVEL_WIDTH,
  heightTiles: number = 15
): SecondaryEntrance[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const maxPx = Math.max(16, widthTiles * 16 - 16);
  const maxPy = Math.max(16, heightTiles * 16 - 16);
  const seenIds = new Set<number>();
  const out: SecondaryEntrance[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawId = typeof obj.id === 'number' && Number.isFinite(obj.id) ? Math.floor(obj.id) : out.length + 1;
    const id = Math.max(1, Math.min(EDITOR_MAX_SECONDARY_ENTRANCES, rawId));
    if (seenIds.has(id)) continue;
    if (typeof obj.x !== 'number' || typeof obj.y !== 'number') continue;
    if (!Number.isFinite(obj.x) || !Number.isFinite(obj.y)) continue;
    seenIds.add(id);
    const entryMode: 'normal' | 'pipe' = obj.entryMode === 'pipe' ? 'pipe' : 'normal';
    const pipeDir: SecondaryEntrance['pipeDir'] =
      obj.pipeDir === 'down' || obj.pipeDir === 'left' || obj.pipeDir === 'right' || obj.pipeDir === 'up'
        ? obj.pipeDir
        : entryMode === 'pipe'
        ? 'up'
        : undefined;
    const cleanName =
      typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim().slice(0, 28)
        : `Entrada #${String(id).padStart(2, '0')}`;
    out.push({
      id,
      name: cleanName,
      x: Math.max(0, Math.min(maxPx, Math.round(obj.x))),
      y: Math.max(0, Math.min(maxPy, Math.round(obj.y))),
      entryMode,
      ...(pipeDir ? { pipeDir } : {}),
    });
    if (out.length >= EDITOR_MAX_SECONDARY_ENTRANCES) break;
  }
  out.sort((a, b) => a.id - b.id);
  return out.length > 0 ? out : undefined;
}

export function placeSecondaryEntranceInLevel(
  level: LevelData,
  tx: number,
  ty: number,
  options?: { entryMode?: 'normal' | 'pipe'; pipeDir?: 'up' | 'down' | 'left' | 'right'; name?: string }
): SecondaryEntrance | null {
  if (tx < 0 || tx >= level.width || ty < 0 || ty >= level.height) return null;
  const px = tx * 16;
  const py = ty * 16;
  const current = level.secondaryEntrances ? level.secondaryEntrances.map(e => ({ ...e })) : [];
  const existingIdx = current.findIndex(e => Math.abs(e.x - px) < 12 && Math.abs(e.y - py) < 12);
  if (existingIdx >= 0) {
    const prev = current[existingIdx];
    const updated: SecondaryEntrance = {
      ...prev,
      x: px,
      y: py,
      entryMode: options?.entryMode ?? prev.entryMode,
      ...(options?.pipeDir
        ? { pipeDir: options.pipeDir }
        : (options?.entryMode ?? prev.entryMode) === 'pipe'
        ? { pipeDir: prev.pipeDir ?? 'up' }
        : {}),
      ...(options?.name ? { name: options.name.trim().slice(0, 28) } : {}),
    };
    current[existingIdx] = updated;
    level.secondaryEntrances = current;
    return updated;
  }
  if (current.length >= EDITOR_MAX_SECONDARY_ENTRANCES) return null;
  const usedIds = new Set(current.map(e => e.id));
  let nextId = 1;
  while (usedIds.has(nextId) && nextId <= EDITOR_MAX_SECONDARY_ENTRANCES) nextId++;
  if (nextId > EDITOR_MAX_SECONDARY_ENTRANCES) return null;
  const entryMode: 'normal' | 'pipe' = options?.entryMode === 'pipe' ? 'pipe' : 'normal';
  const created: SecondaryEntrance = {
    id: nextId,
    name: options?.name?.trim().slice(0, 28) || `Entrada #${String(nextId).padStart(2, '0')}`,
    x: px,
    y: py,
    entryMode,
    ...(entryMode === 'pipe' ? { pipeDir: options?.pipeDir ?? 'up' } : {}),
  };
  current.push(created);
  current.sort((a, b) => a.id - b.id);
  level.secondaryEntrances = current;
  return created;
}

export function isCastleStageForYoshi(
  level: Pick<LevelData, 'theme' | 'isFinalCastle'> | null | undefined
): boolean {
  if (!level) return false;
  return level.theme === 'castle' || Boolean(level.isFinalCastle);
}

export interface CustomLevelEntityCounts {
  enemies: number;
  coins: number;
  floatingPlatforms: number;
  yoshis: number;
  carryables: number;
  keyholes: number;
  total: number;
}

export function getCustomLevelEntityCounts(level: LevelData): CustomLevelEntityCounts {
  const enemies = Array.isArray(level.enemies) ? level.enemies.length : 0;
  const coins = Array.isArray(level.coins) ? level.coins.length : 0;
  const floatingPlatforms = Array.isArray(level.floatingPlatforms) ? level.floatingPlatforms.length : 0;
  const yoshis = Array.isArray(level.yoshis) ? level.yoshis.length : 0;
  const carryables = Array.isArray(level.carryables) ? level.carryables.length : 0;
  const keyholes = Array.isArray(level.keyholes) ? level.keyholes.length : 0;
  return {
    enemies,
    coins,
    floatingPlatforms,
    yoshis,
    carryables,
    keyholes,
    total: enemies + coins + floatingPlatforms + yoshis + carryables + keyholes,
  };
}

export const STAGE_W_COINS_COUNT = 4;

function isSolidOrHazardForWCoin(tile: BlockTile | null | undefined): boolean {
  if (!tile) return false;
  return tile.type !== 'pole' && tile.type !== 'pole_top';
}

/**
 * Computes 4 well-spaced giant floating "W" Coin positions across playable stage terrain
 * (R1.16.OV.4), safely clear of spawn, solid blocks, hazards, and stage exits.
 */
export function computeStageWCoins(level: LevelData): { x: number; y: number }[] {
  if (level.wCoins && level.wCoins.length > 0) {
    return level.wCoins.slice(0, STAGE_W_COINS_COUNT).map(c => ({ ...c }));
  }

  const width = level.width;
  const height = level.height;
  if (width < 28 || height < 12) return [];

  let endTile = width - 10;
  if (level.flagX > 0 && level.flagX < 99000) {
    endTile = Math.min(endTile, Math.floor(level.flagX / 16) - 8);
  }
  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      const t = level.tiles[ty]?.[tx]?.type;
      if (t === 'axe' || t === 'yellow_switch' || t === 'yellow_switch_pressed') {
        endTile = Math.min(endTile, tx - 6);
      }
    }
  }

  const startTile = Math.max(15, Math.floor((level.marioStart?.x || 40) / 16) + 12);
  const span = Math.max(16, endTile - startTile);
  const ratios = [0.15, 0.4, 0.65, 0.88];
  const rowCandidates = level.theme === 'underwater' ? [6, 7, 5, 8, 9, 4] : [8, 7, 9, 6, 10, 5];

  const placed: { x: number; y: number }[] = [];

  for (const ratio of ratios) {
    const baseTx = Math.max(startTile, Math.min(endTile, Math.round(startTile + span * ratio)));
    let chosen: { x: number; y: number } | null = null;

    for (let radius = 0; radius <= 12 && !chosen; radius++) {
      const colOffsets = radius === 0 ? [0] : [radius, -radius];
      for (const dx of colOffsets) {
        if (chosen) break;
        const tx = baseTx + dx;
        if (tx < startTile - 2 || tx > endTile + 1 || tx + 1 >= width) continue;
        if (placed.some(p => Math.abs(p.x - tx * 16) < 48)) continue;

        const hasLavaAtCol =
          level.tiles[13]?.[tx]?.type === 'lava' ||
          level.tiles[14]?.[tx]?.type === 'lava' ||
          level.tiles[13]?.[tx + 1]?.type === 'lava';
        const hasFloorSupport =
          level.theme === 'underwater' ||
          Boolean(
            level.tiles[13]?.[tx] ||
              level.tiles[14]?.[tx] ||
              level.tiles[12]?.[tx] ||
              level.tiles[11]?.[tx]
          );
        if (hasLavaAtCol || !hasFloorSupport) continue;

        for (const ty of rowCandidates) {
          if (ty < 2 || ty + 1 >= height) continue;
          const clear2x2 =
            !isSolidOrHazardForWCoin(level.tiles[ty]?.[tx]) &&
            !isSolidOrHazardForWCoin(level.tiles[ty]?.[tx + 1]) &&
            !isSolidOrHazardForWCoin(level.tiles[ty + 1]?.[tx]) &&
            !isSolidOrHazardForWCoin(level.tiles[ty + 1]?.[tx + 1]);
          if (clear2x2) {
            chosen = { x: tx * 16 - 2, y: ty * 16 - 2 };
            break;
          }
        }
      }
    }

    if (!chosen) {
      chosen = { x: baseTx * 16 - 2, y: 7 * 16 - 2 };
    }
    placed.push(chosen);
  }

  return placed;
}

/**
 * Enforces safe entity caps on custom levels so browser volatile memory
 * and 60 FPS canvas/physics loops never overflow during editing or testing.
 */
export function sanitizeCustomLevelEntities(level: LevelData): {
  level: LevelData;
  truncated: boolean;
} {
  const cloned = cloneLevelData(level);
  const rawEnemies = Array.isArray(cloned.enemies) ? cloned.enemies : [];
  const rawCoins = Array.isArray(cloned.coins) ? cloned.coins : [];
  const rawPlatforms = Array.isArray(cloned.floatingPlatforms) ? cloned.floatingPlatforms : [];
  const rawYoshis = isCastleStageForYoshi(cloned)
    ? []
    : Array.isArray(cloned.yoshis)
    ? cloned.yoshis
    : [];
  const rawCarryables = Array.isArray(cloned.carryables) ? cloned.carryables : [];
  const rawKeyholes = Array.isArray(cloned.keyholes) ? cloned.keyholes : [];

  let truncated = false;
  if (isCastleStageForYoshi(cloned) && Array.isArray(level.yoshis) && level.yoshis.length > 0) {
    truncated = true;
  }

  let floatingPlatforms = rawPlatforms.slice(0, EDITOR_MAX_FLOATING_PLATFORMS);
  if (rawPlatforms.length > floatingPlatforms.length) truncated = true;

  let yoshis = rawYoshis.slice(0, EDITOR_MAX_YOSHIS);
  if (rawYoshis.length > yoshis.length) truncated = true;

  let carryables = rawCarryables.slice(0, EDITOR_MAX_CARRYABLES);
  if (rawCarryables.length > carryables.length) truncated = true;

  let keyholes = rawKeyholes.slice(0, EDITOR_MAX_KEYHOLES);
  if (rawKeyholes.length > keyholes.length) truncated = true;

  let enemies = rawEnemies.slice(0, EDITOR_MAX_ENEMIES);
  if (rawEnemies.length > enemies.length) truncated = true;

  let coins = rawCoins.slice(0, EDITOR_MAX_COINS);
  if (rawCoins.length > coins.length) truncated = true;

  // Enforce combined entity budget cleanly
  let remainingTotal = EDITOR_MAX_TOTAL_ENTITIES;
  if (floatingPlatforms.length > remainingTotal) {
    floatingPlatforms = floatingPlatforms.slice(0, remainingTotal);
    truncated = true;
  }
  remainingTotal -= floatingPlatforms.length;

  if (yoshis.length > remainingTotal) {
    yoshis = yoshis.slice(0, remainingTotal);
    truncated = true;
  }
  remainingTotal -= yoshis.length;

  if (carryables.length > remainingTotal) {
    carryables = carryables.slice(0, remainingTotal);
    truncated = true;
  }
  remainingTotal -= carryables.length;

  if (keyholes.length > remainingTotal) {
    keyholes = keyholes.slice(0, remainingTotal);
    truncated = true;
  }
  remainingTotal -= keyholes.length;

  if (enemies.length > remainingTotal) {
    enemies = enemies.slice(0, remainingTotal);
    truncated = true;
  }
  remainingTotal -= enemies.length;

  if (coins.length > remainingTotal) {
    coins = coins.slice(0, remainingTotal);
    truncated = true;
  }

  cloned.enemies = enemies;
  cloned.coins = coins;
  cloned.yoshis = yoshis.length > 0 ? yoshis : undefined;
  cloned.carryables = carryables.length > 0 ? carryables : undefined;
  cloned.keyholes = keyholes.length > 0 ? keyholes : undefined;
  if (Array.isArray(cloned.wCoins)) {
    cloned.wCoins = cloned.wCoins.slice(0, STAGE_W_COINS_COUNT);
  }
  cloned.floatingPlatforms = floatingPlatforms.length > 0 ? floatingPlatforms : undefined;
  if (Array.isArray(cloned.pipeWarps)) {
    cloned.pipeWarps = cloned.pipeWarps.filter(
      pw =>
        pw &&
        typeof pw.toLevel === 'string' &&
        pw.from.x >= 0 &&
        pw.from.x + pw.from.width <= cloned.width * 16 &&
        pw.from.y >= 0 &&
        pw.from.y + pw.from.height <= cloned.height * 16
    );
    pruneKeyCavePipeWarps(cloned);
    if (cloned.pipeWarps && cloned.pipeWarps.length === 0) {
      cloned.pipeWarps = undefined;
    }
  } else {
    pruneGhostDoorWarps(cloned);
  }
  const rawSecondaryEntrances = Array.isArray(cloned.secondaryEntrances)
    ? cloned.secondaryEntrances
    : [];
  const normalizedSecondary = normalizeSecondaryEntrances(
    rawSecondaryEntrances,
    cloned.width,
    cloned.height
  );
  if (rawSecondaryEntrances.length > (normalizedSecondary?.length ?? 0)) {
    truncated = true;
  }
  cloned.secondaryEntrances = normalizedSecondary;
  cloned.bgColorTop =
    typeof cloned.bgColorTop === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(cloned.bgColorTop.trim())
      ? cloned.bgColorTop.trim()
      : undefined;
  cloned.autoScroll =
    cloned.autoScroll === 'slow' || cloned.autoScroll === 'medium' || cloned.autoScroll === 'fast'
      ? cloned.autoScroll
      : undefined;
  cloned.windMode =
    cloned.windMode === 'left' || cloned.windMode === 'right' ? cloned.windMode : undefined;
  cloned.slipperyFloor = cloned.slipperyFloor === true ? true : undefined;
  cloned.darknessMode = cloned.darknessMode === true ? true : undefined;

  return { level: cloned, truncated };
}

export const KEY_CAVE_PIPE_TARGET = 'smw-wiki-1-secret' as const;

export function isGhostDoorTile(type?: TileType | null): boolean {
  return type === 'ghost_door_top' || type === 'ghost_door_bottom';
}

export function isGhostOutsideExitDoorWarp(
  level: Pick<LevelData, 'id'>,
  pw: NonNullable<LevelData['pipeWarps']>[number]
): boolean {
  return pw.type === 'door' && (pw.toLevel === level.id || pw.toLevel === '__GHOST_OUTSIDE_EXIT__');
}

export function pruneGhostDoorWarps(level: LevelData): void {
  if (level.theme !== 'ghost_house') {
    for (let y = 0; y < level.height; y++) {
      for (let x = 0; x < level.width; x++) {
        if (isGhostDoorTile(level.tiles[y]?.[x]?.type)) {
          level.tiles[y][x] = null;
        }
      }
    }
    if (level.pipeWarps && level.pipeWarps.length > 0) {
      level.pipeWarps = level.pipeWarps.filter(pw => pw.type !== 'door');
      if (level.pipeWarps.length === 0) {
        level.pipeWarps = undefined;
      }
    }
    return;
  }

  if (!level.pipeWarps || level.pipeWarps.length === 0) return;
  level.pipeWarps = level.pipeWarps.filter(pw => {
    if (pw.type !== 'door') return true;
    const doorTx = Math.floor(pw.from.x / 16);
    const doorTopTy = Math.floor(pw.from.y / 16);
    const topTile = level.tiles[doorTopTy]?.[doorTx];
    const bottomTile = level.tiles[doorTopTy + 1]?.[doorTx];
    return topTile?.type === 'ghost_door_top' && bottomTile?.type === 'ghost_door_bottom';
  });
  if (level.pipeWarps.length === 0) {
    level.pipeWarps = undefined;
  }
}

export function isSurfaceExitPipeWarp(
  level: Pick<LevelData, 'id'>,
  pw: NonNullable<LevelData['pipeWarps']>[number]
): boolean {
  return pw.type === 'down' && (pw.toLevel === level.id || pw.toLevel === '__SURFACE_EXIT__');
}

export function pruneSurfaceExitPipeWarps(level: LevelData): void {
  if (!level.pipeWarps || level.pipeWarps.length === 0) return;
  level.pipeWarps = level.pipeWarps.filter(pw => {
    if (!isSurfaceExitPipeWarp(level, pw) || pw.type !== 'down') return true;
    const lipTx = Math.floor(pw.from.x / 16);
    const lipTy = Math.floor((pw.from.y + pw.from.height) / 16);
    const leftTile = level.tiles[lipTy]?.[lipTx];
    const rightTile = level.tiles[lipTy]?.[lipTx + 1];
    return (
      leftTile?.type === 'pipe_warp_top_left' &&
      rightTile?.type === 'pipe_warp_top_right'
    );
  });
  if (level.pipeWarps.length === 0) {
    level.pipeWarps = undefined;
  }
}

export function pruneKeyCavePipeWarps(level: LevelData): void {
  if (level.pipeWarps && level.pipeWarps.length > 0) {
    level.pipeWarps = level.pipeWarps.filter(pw => {
      if (pw.toLevel !== KEY_CAVE_PIPE_TARGET || pw.type !== 'down') return true;
      const lipTx = Math.floor(pw.from.x / 16);
      const lipTy = Math.floor((pw.from.y + pw.from.height) / 16);
      const leftTile = level.tiles[lipTy]?.[lipTx];
      const rightTile = level.tiles[lipTy]?.[lipTx + 1];
      return (
        leftTile?.type === 'pipe_warp_top_left' &&
        rightTile?.type === 'pipe_warp_top_right'
      );
    });
    if (level.isCustom) {
      const maxPxX = level.width * 16;
      const maxPxY = level.height * 16;
      level.pipeWarps = level.pipeWarps
        .map(pw => {
          if (pw.type === 'down') {
            const lipTx = Math.floor(pw.from.x / 16);
            const lipTyBelow = Math.floor((pw.from.y + pw.from.height) / 16);
            const belowL = level.tiles[lipTyBelow]?.[lipTx];
            const belowR = level.tiles[lipTyBelow]?.[lipTx + 1];
            const okBelow =
              (belowL?.type === 'pipe_warp_top_left' || belowL?.type === 'pipe_top_left') &&
              (belowR?.type === 'pipe_warp_top_right' || belowR?.type === 'pipe_top_right');
            if (!okBelow) {
              const insideTy = Math.floor(pw.from.y / 16);
              const inL = level.tiles[insideTy]?.[lipTx];
              const inR = level.tiles[insideTy]?.[lipTx + 1];
              const okInside =
                (inL?.type === 'pipe_warp_top_left' || inL?.type === 'pipe_top_left') &&
                (inR?.type === 'pipe_warp_top_right' || inR?.type === 'pipe_top_right');
              if (okInside) {
                return {
                  ...pw,
                  from: {
                    ...pw.from,
                    y: Math.max(0, Math.min(maxPxY - pw.from.height, insideTy * 16 - pw.from.height)),
                  },
                };
              }
            }
          } else if (pw.type === 'right') {
            const mouthTx = Math.floor((pw.from.x + pw.from.width) / 16);
            const topTy = Math.floor(pw.from.y / 16);
            const okAhead =
              level.tiles[topTy]?.[mouthTx]?.type === 'pipe_horiz_top' &&
              level.tiles[topTy + 1]?.[mouthTx]?.type === 'pipe_horiz_bottom';
            if (!okAhead) {
              const insideTx = Math.floor(pw.from.x / 16);
              const okInside =
                level.tiles[topTy]?.[insideTx]?.type === 'pipe_horiz_top' &&
                level.tiles[topTy + 1]?.[insideTx]?.type === 'pipe_horiz_bottom';
              if (okInside && insideTx * 16 - pw.from.width >= 0) {
                return {
                  ...pw,
                  from: { ...pw.from, x: insideTx * 16 - pw.from.width },
                };
              }
            }
          } else if (pw.type === 'left') {
            const mouthTx = Math.floor(pw.from.x / 16) - 1;
            const topTy = Math.floor(pw.from.y / 16);
            const okBehind =
              level.tiles[topTy]?.[mouthTx]?.type === 'pipe_horiz_right_top' &&
              level.tiles[topTy + 1]?.[mouthTx]?.type === 'pipe_horiz_right_bottom';
            if (!okBehind) {
              const insideTx = Math.floor(pw.from.x / 16);
              const okInside =
                level.tiles[topTy]?.[insideTx]?.type === 'pipe_horiz_right_top' &&
                level.tiles[topTy + 1]?.[insideTx]?.type === 'pipe_horiz_right_bottom';
              if (okInside && (insideTx + 1) * 16 + pw.from.width <= maxPxX) {
                return {
                  ...pw,
                  from: { ...pw.from, x: (insideTx + 1) * 16 },
                };
              }
            }
          }
          return pw;
        })
        .filter(pw => {
          if (pw.type === 'door') return true;
          if (pw.toLevel === KEY_CAVE_PIPE_TARGET || isSurfaceExitPipeWarp(level, pw)) return true;
          if (pw.type === 'down') {
            const lipTx = Math.floor(pw.from.x / 16);
            const lipTy = Math.floor((pw.from.y + pw.from.height) / 16);
            const leftTile = level.tiles[lipTy]?.[lipTx];
            const rightTile = level.tiles[lipTy]?.[lipTx + 1];
            return (
              (leftTile?.type === 'pipe_warp_top_left' || leftTile?.type === 'pipe_top_left') &&
              (rightTile?.type === 'pipe_warp_top_right' || rightTile?.type === 'pipe_top_right')
            );
          }
          if (pw.type === 'right') {
            const mouthTx = Math.floor((pw.from.x + pw.from.width) / 16);
            const topTy = Math.floor(pw.from.y / 16);
            const topTile = level.tiles[topTy]?.[mouthTx];
            const botTile = level.tiles[topTy + 1]?.[mouthTx];
            return topTile?.type === 'pipe_horiz_top' && botTile?.type === 'pipe_horiz_bottom';
          }
          if (pw.type === 'left') {
            const mouthTx = Math.floor(pw.from.x / 16) - 1;
            const topTy = Math.floor(pw.from.y / 16);
            const topTile = level.tiles[topTy]?.[mouthTx];
            const botTile = level.tiles[topTy + 1]?.[mouthTx];
            return topTile?.type === 'pipe_horiz_right_top' && botTile?.type === 'pipe_horiz_right_bottom';
          }
          return true;
        });
    }
  }
  pruneSurfaceExitPipeWarps(level);
  pruneGhostDoorWarps(level);
  if (level.pipeWarps && level.pipeWarps.length === 0) {
    level.pipeWarps = undefined;
  }
}

export function normalizeHexLevelCode(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().replace(/\.json$/i, '').trim();
  if (cleaned.startsWith('0x') || cleaned.startsWith('0X')) {
    cleaned = cleaned.slice(2);
  } else if (cleaned.startsWith('$') || cleaned.startsWith('#')) {
    cleaned = cleaned.slice(1);
  }
  cleaned = cleaned.trim().toUpperCase();
  if (!/^[0-9A-F]{1,4}$/.test(cleaned)) return null;
  return cleaned.padStart(4, '0');
}

export function formatHexCoord(val: number): string {
  const clamped = Math.max(0, Math.min(EDITOR_MAX_LEVEL_WIDTH, Math.floor(val)));
  const minDigits = clamped > 255 ? 3 : 2;
  return clamped.toString(16).toUpperCase().padStart(minDigits, '0');
}

export function parseHexCoord(raw: string, max: number): number | null {
  const cleaned = raw.trim().replace(/^0x/i, '').replace(/^[$#]/, '').toUpperCase();
  if (!/^[0-9A-F]{1,4}$/.test(cleaned)) return null;
  const num = parseInt(cleaned, 16);
  if (!Number.isFinite(num) || num < 0 || num > max) return null;
  return num;
}

export function placeKeyCavePipeInLevel(
  level: LevelData,
  tx: number,
  ty: number,
  pipeHeight: 2 | 3 | 4 = 2
): boolean {
  if (tx < 0 || tx + 1 >= level.width || ty < 0 || ty >= level.height) {
    return false;
  }
  const bottomY = Math.min(12, Math.max(3, ty));
  const topY = Math.max(2, bottomY - pipeHeight + 1);

  level.tiles[topY][tx] = { type: 'pipe_warp_top_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
  level.tiles[topY][tx + 1] = { type: 'pipe_warp_top_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
  for (let py = topY + 1; py <= bottomY; py++) {
    level.tiles[py][tx] = { type: 'pipe_body_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[py][tx + 1] = { type: 'pipe_body_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  // Keep mouth unobstructed by Piranha Plants
  level.enemies = level.enemies.filter(
    e => !(e.type === 'piranha' && Math.abs(e.x - (tx * 16 + 8)) < 16)
  );

  const pipeLeftPx = tx * 16;
  const pipeRightPx = (tx + 2) * 16;
  const nextWarps = (level.pipeWarps || []).filter(
    pw => !(pw.type === 'down' && pw.from.x < pipeRightPx && pw.from.x + pw.from.width > pipeLeftPx)
  );
  nextWarps.push({
    from: { x: pipeLeftPx, y: (topY - 1) * 16, width: 32, height: 16 },
    toLevel: KEY_CAVE_PIPE_TARGET,
    toPos: { x: 2 * 16 + 8, y: 4 * 16 },
    type: 'down',
  });
  level.pipeWarps = nextWarps;
  pruneKeyCavePipeWarps(level);
  return true;
}

export function placeSurfaceExitPipeInLevel(
  level: LevelData,
  tx: number,
  ty: number,
  pipeHeight: 2 | 3 | 4 = 2
): boolean {
  if (tx < 0 || tx + 1 >= level.width || ty < 0 || ty >= level.height) {
    return false;
  }
  const bottomY = Math.min(12, Math.max(3, ty));
  const topY = Math.max(2, bottomY - pipeHeight + 1);

  level.tiles[topY][tx] = { type: 'pipe_warp_top_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
  level.tiles[topY][tx + 1] = { type: 'pipe_warp_top_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
  for (let py = topY + 1; py <= bottomY; py++) {
    level.tiles[py][tx] = { type: 'pipe_body_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[py][tx + 1] = { type: 'pipe_body_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }

  // Keep mouth unobstructed by Piranha Plants
  level.enemies = level.enemies.filter(
    e => !(e.type === 'piranha' && Math.abs(e.x - (tx * 16 + 8)) < 16)
  );

  // Locate or construct the surface finish zone & emergence pipe near the stage goal
  let flagTx = Math.floor(level.flagX / 16);
  const hasExistingFlagpole =
    level.flagX > 0 &&
    flagTx >= 0 &&
    flagTx < level.width &&
    level.tiles.some(row => row[flagTx]?.type === 'pole' || row[flagTx]?.type === 'pole_top');

  if (!hasExistingFlagpole) {
    flagTx = Math.max(tx + 10, Math.min(level.width - 7, level.width - 14));
    if (flagTx < level.width - 2) {
      level.tiles[12][flagTx] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
      for (let py = 3; py <= 11; py++) {
        level.tiles[py][flagTx] = { type: 'pole', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
      level.tiles[2][flagTx] = { type: 'pole_top', content: 'none', bumpOffset: 0, bumpVel: 0 };
      level.flagX = flagTx * 16;

      const cStart = Math.min(level.width - 6, flagTx + 3);
      for (let cx = cStart; cx <= cStart + 4 && cx < level.width - 1; cx++) {
        for (let cy = 8; cy <= 12; cy++) {
          level.tiles[cy][cx] = { type: 'castle_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
        }
        if ((cx - cStart) % 2 === 0) {
          level.tiles[7][cx] = { type: 'castle_crenel', content: 'none', bumpOffset: 0, bumpVel: 0 };
        }
      }
      if (cStart + 2 < level.width - 1) {
        level.tiles[11][cStart + 2] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
        level.tiles[12][cStart + 2] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
        level.castleX = (cStart + 2) * 16;
      }
    }
  }

  let dryShoreTx =
    level.dryFinishStartX !== undefined && Math.floor(level.dryFinishStartX / 16) > tx + 2
      ? Math.floor(level.dryFinishStartX / 16)
      : undefined;

  if (
    level.theme !== 'overworld' &&
    dryShoreTx === undefined &&
    flagTx > tx + 6 &&
    flagTx < level.width
  ) {
    dryShoreTx = Math.max(tx + 4, Math.min(flagTx - 5, flagTx - 12));
    level.dryFinishStartX = dryShoreTx * 16;

    // Ensure open sky & surface ground across the dry finish screen
    for (let sx = dryShoreTx; sx < level.width; sx++) {
      for (let cy = 0; cy <= 1; cy++) {
        level.tiles[cy][sx] = null;
      }
      if (!level.tiles[13][sx]) {
        level.tiles[13][sx] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
      if (!level.tiles[14][sx]) {
        level.tiles[14][sx] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
    }

    // Add a clean separating barrier column immediately before dryShoreTx if unobstructed
    const wallTx = dryShoreTx - 1;
    if (wallTx > tx + 2 && !level.tiles[6]?.[wallTx]) {
      const barrierType: TileType =
        level.theme === 'underwater'
          ? 'coral'
          : level.theme === 'underground'
          ? 'underground_brick'
          : 'castle_stone';
      for (let wy = 0; wy <= 12; wy++) {
        if (!level.tiles[wy][wallTx]) {
          level.tiles[wy][wallTx] = { type: barrierType, content: 'none', bumpOffset: 0, bumpVel: 0 };
        }
      }
    }
  }

  // Search for an existing surface emergence pipe close to the stage goal
  const searchMinTx = Math.max(tx + 3, dryShoreTx ?? Math.max(tx + 3, flagTx - 18));
  const searchMaxTx = Math.max(searchMinTx, Math.min(level.width - 3, flagTx - 3));
  let emergeTx = -1;
  let emergeTopY = 11;

  for (let sx = searchMinTx; sx <= searchMaxTx; sx++) {
    for (let sy = 2; sy <= 11; sy++) {
      if (
        level.tiles[sy]?.[sx]?.type === 'pipe_top_left' &&
        level.tiles[sy]?.[sx + 1]?.type === 'pipe_top_right'
      ) {
        emergeTx = sx;
        emergeTopY = sy;
        break;
      }
    }
    if (emergeTx !== -1) break;
  }

  if (emergeTx === -1) {
    const preferredTx =
      dryShoreTx !== undefined
        ? Math.min(searchMaxTx, dryShoreTx + 4)
        : Math.max(searchMinTx, flagTx - 9);
    emergeTx = Math.max(0, Math.min(level.width - 3, preferredTx));
    emergeTopY = 11;

    // Clear emergence lane & ensure ground underneath
    for (let py = 9; py <= 12; py++) {
      level.tiles[py][emergeTx] = null;
      level.tiles[py][emergeTx + 1] = null;
    }
    const baseGroundType: TileType =
      level.theme === 'overworld' || dryShoreTx !== undefined
        ? 'ground'
        : level.theme === 'underground'
        ? 'underground_ground'
        : 'ground';
    level.tiles[13][emergeTx] = { type: baseGroundType, content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[13][emergeTx + 1] = { type: baseGroundType, content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[14][emergeTx] = { type: baseGroundType, content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[14][emergeTx + 1] = { type: baseGroundType, content: 'none', bumpOffset: 0, bumpVel: 0 };

    placePipe(level.tiles, emergeTx, 12, 2, false);
  }

  const pipeLeftPx = tx * 16;
  const pipeRightPx = (tx + 2) * 16;
  const nextWarps = (level.pipeWarps || []).filter(
    pw => !(pw.type === 'down' && pw.from.x < pipeRightPx && pw.from.x + pw.from.width > pipeLeftPx)
  );
  nextWarps.push({
    from: { x: pipeLeftPx, y: (topY - 1) * 16, width: 32, height: 16 },
    toLevel: level.id,
    toPos: { x: emergeTx * 16 + 8, y: (emergeTopY - 1) * 16 },
    type: 'down',
  });
  level.pipeWarps = nextWarps;
  pruneKeyCavePipeWarps(level);
  return true;
}

export function placeGhostDoorInLevel(
  level: LevelData,
  tx: number,
  ty: number,
  target: { mode: 'outside_exit' } | { mode: 'map'; toLevel: string; toPos?: Point }
): boolean {
  if (level.theme !== 'ghost_house') {
    return false;
  }
  if (tx < 0 || tx >= level.width || ty < 1 || ty >= level.height) {
    return false;
  }

  const bottomY = Math.min(12, Math.max(2, ty));
  const topY = bottomY - 1;
  level.tiles[topY][tx] = { type: 'ghost_door_top', content: 'none', bumpOffset: 0, bumpVel: 0 };
  level.tiles[bottomY][tx] = { type: 'ghost_door_bottom', content: 'none', bumpOffset: 0, bumpVel: 0 };

  const doorLeftPx = tx * 16;
  const doorRightPx = (tx + 1) * 16;
  const nextWarps = (level.pipeWarps || []).filter(
    pw => !(pw.type === 'door' && pw.from.x < doorRightPx && pw.from.x + pw.from.width > doorLeftPx)
  );

  if (target.mode === 'outside_exit') {
    let flagTx = Math.floor(level.flagX / 16);
    const hasExistingFlagpole =
      level.flagX > 0 &&
      flagTx >= 0 &&
      flagTx < level.width &&
      level.tiles.some(row => row[flagTx]?.type === 'pole' || row[flagTx]?.type === 'pole_top');

    if (!hasExistingFlagpole) {
      flagTx = Math.max(tx + 9, Math.min(level.width - 7, level.width - 14));
      if (flagTx < level.width - 2) {
        level.tiles[12][flagTx] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
        for (let py = 3; py <= 11; py++) {
          level.tiles[py][flagTx] = { type: 'pole', content: 'none', bumpOffset: 0, bumpVel: 0 };
        }
        level.tiles[2][flagTx] = { type: 'pole_top', content: 'none', bumpOffset: 0, bumpVel: 0 };
        level.flagX = flagTx * 16;

        const cStart = Math.min(level.width - 6, flagTx + 3);
        for (let cx = cStart; cx <= cStart + 4 && cx < level.width - 1; cx++) {
          for (let cy = 8; cy <= 12; cy++) {
            level.tiles[cy][cx] = { type: 'castle_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
          }
          if ((cx - cStart) % 2 === 0) {
            level.tiles[7][cx] = { type: 'castle_crenel', content: 'none', bumpOffset: 0, bumpVel: 0 };
          }
        }
        if (cStart + 2 < level.width - 1) {
          level.tiles[11][cStart + 2] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
          level.tiles[12][cStart + 2] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
          level.castleX = (cStart + 2) * 16;
        }
      }
    }

    let dryShoreTx =
      level.dryFinishStartX !== undefined && Math.floor(level.dryFinishStartX / 16) > tx + 1
        ? Math.floor(level.dryFinishStartX / 16)
        : undefined;

    if (dryShoreTx === undefined && flagTx > tx + 5 && flagTx < level.width) {
      dryShoreTx = Math.max(tx + 3, Math.min(flagTx - 5, flagTx - 12));
      level.dryFinishStartX = dryShoreTx * 16;

      // Clear ceiling & ensure open-air grass ground outside the mansion
      for (let sx = dryShoreTx; sx < level.width; sx++) {
        for (let cy = 0; cy <= 1; cy++) {
          level.tiles[cy][sx] = null;
        }
        level.tiles[13][sx] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
        level.tiles[14][sx] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }

      // Separate mansion interior from outdoor courtyard with haunted brick exterior wall
      const wallTx = dryShoreTx - 1;
      if (wallTx > tx + 1 && !level.tiles[6]?.[wallTx]) {
        for (let wy = 0; wy <= 12; wy++) {
          if (!level.tiles[wy][wallTx]) {
            level.tiles[wy][wallTx] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
          }
        }
      }
    }

    const minOutsideTx = dryShoreTx ?? Math.max(tx + 3, flagTx - 12);
    const maxOutsideTx = Math.max(minOutsideTx, Math.min(level.width - 3, flagTx - 3));
    let emergeTx = -1;
    let emergeBottomY = 12;

    // Look for an existing exterior doorway (without an entry warp) outside the mansion
    for (let sx = minOutsideTx; sx <= maxOutsideTx; sx++) {
      for (let sy = 2; sy <= 12; sy++) {
        if (
          level.tiles[sy - 1]?.[sx]?.type === 'ghost_door_top' &&
          level.tiles[sy]?.[sx]?.type === 'ghost_door_bottom'
        ) {
          emergeTx = sx;
          emergeBottomY = sy;
          break;
        }
      }
      if (emergeTx !== -1) break;
    }

    if (emergeTx === -1) {
      emergeTx = Math.max(minOutsideTx, Math.min(maxOutsideTx, minOutsideTx + 1));
      emergeBottomY = 12;
      for (let py = 9; py <= 12; py++) {
        level.tiles[py][emergeTx] = null;
      }
      if (emergeTx - 1 >= minOutsideTx && !level.tiles[12]?.[emergeTx - 1]) {
        for (let py = 9; py <= 12; py++) {
          level.tiles[py][emergeTx - 1] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
        }
      }
      level.tiles[9][emergeTx] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
      level.tiles[10][emergeTx] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
      level.tiles[11][emergeTx] = { type: 'ghost_door_top', content: 'none', bumpOffset: 0, bumpVel: 0 };
      level.tiles[12][emergeTx] = { type: 'ghost_door_bottom', content: 'none', bumpOffset: 0, bumpVel: 0 };
      level.tiles[13][emergeTx] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
      level.tiles[14][emergeTx] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }

    nextWarps.push({
      from: { x: doorLeftPx, y: topY * 16, width: 16, height: 32 },
      toLevel: level.id,
      toPos: { x: emergeTx * 16, y: emergeBottomY * 16 },
      type: 'door',
    });
  } else {
    const destId = target.toLevel.trim();
    const targetHex = (target as { targetHex?: string }).targetHex?.trim();
    if (!destId && !targetHex) return false;
    nextWarps.push({
      from: { x: doorLeftPx, y: topY * 16, width: 16, height: 32 },
      toLevel: destId || (targetHex ? `hex:${targetHex}` : ''),
      ...(targetHex ? { targetHex } : {}),
      toPos: target.toPos ? { ...target.toPos } : { x: 48, y: 192 },
      type: 'door',
      entryMode: 'normal',
    });
  }

  level.pipeWarps = nextWarps;
  pruneKeyCavePipeWarps(level);
  return true;
}

export function placeWarpPipeInLevel(
  level: LevelData,
  tx: number,
  ty: number,
  options: {
    dir: 'down' | 'right' | 'left';
    height?: 2 | 3 | 4;
    toLevel: string;
    targetHex?: string;
    toPos?: { x: number; y: number };
    entryMode?: 'normal' | 'pipe';
    destPipeDir?: 'up' | 'down' | 'left' | 'right';
  }
): boolean {
  const destId = options.toLevel.trim();
  const targetHex = options.targetHex?.trim();
  if (!destId && !targetHex) return false;
  const resolvedToLevel = destId || `hex:${targetHex}`;
  const pipeHeight = options.height ?? 2;

  if (options.dir === 'right') {
    if (tx < 1 || tx + 1 >= level.width || ty < 2 || ty + 1 >= level.height) {
      return false;
    }
    const topTy = Math.min(11, Math.max(2, ty - 1));
    level.tiles[topTy][tx] = { type: 'pipe_horiz_top', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[topTy + 1][tx] = { type: 'pipe_horiz_bottom', content: 'none', bumpOffset: 0, bumpVel: 0 };
    for (let py = Math.max(2, topTy - 1); py <= 12; py++) {
      if (!level.tiles[py][tx + 1]) {
        level.tiles[py][tx + 1] = { type: 'pipe_body_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
    }
    const triggerX = (tx - 1) * 16 + 4;
    const triggerY = topTy * 16;
    const nextWarps = (level.pipeWarps || []).filter(
      pw => !(pw.type === 'right' && Math.abs(pw.from.x - triggerX) < 20 && Math.abs(pw.from.y - triggerY) < 24)
    );
    nextWarps.push({
      from: { x: triggerX, y: triggerY, width: 12, height: 32 },
      toLevel: resolvedToLevel,
      ...(targetHex ? { targetHex } : {}),
      toPos: options.toPos ? { ...options.toPos } : { x: 48, y: 192 },
      type: 'right',
      ...(options.entryMode ? { entryMode: options.entryMode } : {}),
      ...(options.destPipeDir ? { destPipeDir: options.destPipeDir } : {}),
    });
    level.pipeWarps = nextWarps;
    pruneKeyCavePipeWarps(level);
    return true;
  }

  if (options.dir === 'left') {
    if (tx < 1 || tx + 1 >= level.width || ty < 2 || ty + 1 >= level.height) {
      return false;
    }
    const topTy = Math.min(11, Math.max(2, ty - 1));
    level.tiles[topTy][tx] = { type: 'pipe_horiz_right_top', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[topTy + 1][tx] = { type: 'pipe_horiz_right_bottom', content: 'none', bumpOffset: 0, bumpVel: 0 };
    for (let py = Math.max(2, topTy - 1); py <= 12; py++) {
      if (!level.tiles[py][tx - 1]) {
        level.tiles[py][tx - 1] = { type: 'pipe_body_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
    }
    const triggerX = (tx + 1) * 16;
    const triggerY = topTy * 16;
    const nextWarps = (level.pipeWarps || []).filter(
      pw => !(pw.type === 'left' && Math.abs(pw.from.x - triggerX) < 20 && Math.abs(pw.from.y - triggerY) < 24)
    );
    nextWarps.push({
      from: { x: triggerX, y: triggerY, width: 12, height: 32 },
      toLevel: resolvedToLevel,
      ...(targetHex ? { targetHex } : {}),
      toPos: options.toPos ? { ...options.toPos } : { x: 48, y: 192 },
      type: 'left',
      ...(options.entryMode ? { entryMode: options.entryMode } : {}),
      ...(options.destPipeDir ? { destPipeDir: options.destPipeDir } : {}),
    });
    level.pipeWarps = nextWarps;
    pruneKeyCavePipeWarps(level);
    return true;
  }

  if (tx < 0 || tx + 1 >= level.width || ty < 0 || ty >= level.height) {
    return false;
  }
  const bottomY = Math.min(12, Math.max(3, ty));
  const topY = Math.max(2, bottomY - pipeHeight + 1);
  level.tiles[topY][tx] = { type: 'pipe_warp_top_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
  level.tiles[topY][tx + 1] = { type: 'pipe_warp_top_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
  for (let py = topY + 1; py <= bottomY; py++) {
    level.tiles[py][tx] = { type: 'pipe_body_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[py][tx + 1] = { type: 'pipe_body_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
  }
  level.enemies = level.enemies.filter(
    e => !(e.type === 'piranha' && Math.abs(e.x - (tx * 16 + 8)) < 16)
  );
  const pipeLeftPx = tx * 16;
  const pipeRightPx = (tx + 2) * 16;
  const nextWarps = (level.pipeWarps || []).filter(
    pw => !(pw.type === 'down' && pw.from.x < pipeRightPx && pw.from.x + pw.from.width > pipeLeftPx)
  );
  nextWarps.push({
    from: { x: pipeLeftPx, y: (topY - 1) * 16, width: 32, height: 16 },
    toLevel: resolvedToLevel,
    ...(targetHex ? { targetHex } : {}),
    toPos: options.toPos ? { ...options.toPos } : { x: 48, y: 192 },
    type: 'down',
    ...(options.entryMode ? { entryMode: options.entryMode } : {}),
    ...(options.destPipeDir ? { destPipeDir: options.destPipeDir } : {}),
  });
  level.pipeWarps = nextWarps;
  pruneKeyCavePipeWarps(level);
  return true;
}

export function placeWCoinInLevel(level: LevelData, tx: number, ty: number): boolean {
  if (tx < 0 || tx >= level.width || ty < 0 || ty >= level.height) return false;
  const wx = tx * 16 - 2;
  const wy = ty * 16 - 2;
  const current = level.wCoins ? [...level.wCoins] : [];
  const filtered = current.filter(c => !(Math.abs(c.x - wx) < 16 && Math.abs(c.y - wy) < 16));
  if (filtered.length >= STAGE_W_COINS_COUNT) {
    return false;
  }
  filtered.push({ x: wx, y: wy });
  level.wCoins = filtered;
  return true;
}

export function placeMidwayCheckpointInLevel(level: LevelData, tx: number, ty: number): boolean {
  if (tx < 1 || tx >= level.width - 1 || ty < 2 || ty >= level.height - 1) return false;
  const cpx = tx * 16;
  const cpy = Math.max(16, Math.min((level.height - 3) * 16, ty * 16));
  const existing = (level.checkpoints || []).filter(cp => Math.abs(cp.x - cpx) >= 24);
  existing.push({
    x: cpx,
    respawnPos: { x: cpx, y: cpy },
    visible: true,
  });
  existing.sort((a, b) => a.x - b.x);
  level.checkpoints = existing;
  return true;
}

export function insertLevelColumnAt(level: LevelData, atTx: number): boolean {
  if (level.width >= EDITOR_MAX_LEVEL_WIDTH) return false;
  const tx = Math.max(0, Math.min(level.width, Math.floor(atTx)));
  const groundType: TileType =
    level.theme === 'underground'
      ? 'underground_ground'
      : level.theme === 'underwater'
      ? 'sea_ground'
      : level.theme === 'castle'
      ? 'castle_stone'
      : level.theme === 'ghost_house'
      ? 'ghost_floor'
      : 'ground';
  const ceilingType: TileType =
    level.theme === 'castle'
      ? 'castle_stone'
      : level.theme === 'ghost_house'
      ? 'ghost_brick'
      : 'underground_brick';

  for (let ty = 0; ty < level.height; ty++) {
    let insertedTile: BlockTile | null = null;
    if (ty >= 13) {
      insertedTile = { type: groundType, content: 'none', bumpOffset: 0, bumpVel: 0 };
    } else if (
      (level.theme === 'underground' || level.theme === 'castle' || level.theme === 'ghost_house') &&
      ty <= 1
    ) {
      insertedTile = { type: ceilingType, content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    level.tiles[ty].splice(tx, 0, insertedTile);
  }
  level.width += 1;

  const thresholdX = tx * 16;
  const shiftPoint = (p: { x: number; y: number }) => {
    if (p.x >= thresholdX) p.x += 16;
  };
  level.enemies.forEach(shiftPoint);
  level.coins.forEach(shiftPoint);
  level.wCoins?.forEach(shiftPoint);
  level.yoshis?.forEach(shiftPoint);
  level.carryables?.forEach(shiftPoint);
  level.keyholes?.forEach(shiftPoint);
  level.floatingPlatforms?.forEach(shiftPoint);
  if (level.marioStart.x >= thresholdX) level.marioStart.x += 16;
  if (level.flagX < 99000 && level.flagX >= thresholdX) level.flagX += 16;
  if (level.castleX < 99000 && level.castleX >= thresholdX) level.castleX += 16;
  if (level.dryFinishStartX !== undefined && level.dryFinishStartX >= thresholdX) {
    level.dryFinishStartX += 16;
  }
  level.checkpoints?.forEach(cp => {
    if (cp.x >= thresholdX) cp.x += 16;
    if (cp.respawnPos.x >= thresholdX) cp.respawnPos.x += 16;
  });
  level.pipeWarps?.forEach(pw => {
    if (pw.from.x >= thresholdX) pw.from.x += 16;
    if ((pw.toLevel === level.id || isSurfaceExitPipeWarp(level, pw) || isGhostOutsideExitDoorWarp(level, pw)) && pw.toPos.x >= thresholdX) {
      pw.toPos.x += 16;
    }
  });
  level.secondaryEntrances?.forEach(shiftPoint);
  return true;
}

export function deleteLevelColumnAt(level: LevelData, atTx: number): boolean {
  if (level.width <= 40) return false;
  const tx = Math.max(0, Math.min(level.width - 1, Math.floor(atTx)));
  for (let ty = 0; ty < level.height; ty++) {
    level.tiles[ty].splice(tx, 1);
  }
  level.width -= 1;

  const colStart = tx * 16;
  const colEnd = (tx + 1) * 16;
  const shiftAndFilter = <T extends { x: number }>(list: T[] | undefined): T[] | undefined => {
    if (!list) return undefined;
    const next = list
      .filter(item => !(item.x >= colStart && item.x < colEnd))
      .map(item => (item.x >= colEnd ? { ...item, x: item.x - 16 } : item));
    return next;
  };
  level.enemies = shiftAndFilter(level.enemies) || [];
  level.coins = shiftAndFilter(level.coins) || [];
  if (level.wCoins) {
    const nextW = shiftAndFilter(level.wCoins);
    level.wCoins = nextW && nextW.length > 0 ? nextW : undefined;
  }
  if (level.yoshis) {
    const nextY = shiftAndFilter(level.yoshis);
    level.yoshis = nextY && nextY.length > 0 ? nextY : undefined;
  }
  if (level.carryables) {
    const nextC = shiftAndFilter(level.carryables);
    level.carryables = nextC && nextC.length > 0 ? nextC : undefined;
  }
  if (level.keyholes) {
    const nextK = shiftAndFilter(level.keyholes);
    level.keyholes = nextK && nextK.length > 0 ? nextK : undefined;
  }
  if (level.floatingPlatforms) {
    const nextP = shiftAndFilter(level.floatingPlatforms);
    level.floatingPlatforms = nextP && nextP.length > 0 ? nextP : undefined;
  }
  if (level.marioStart.x >= colEnd) level.marioStart.x = Math.max(0, level.marioStart.x - 16);
  else if (level.marioStart.x >= colStart) level.marioStart.x = Math.max(0, colStart - 16);
  if (level.flagX < 99000 && level.flagX >= colEnd) level.flagX -= 16;
  if (level.castleX < 99000 && level.castleX >= colEnd) level.castleX -= 16;
  if (level.dryFinishStartX !== undefined && level.dryFinishStartX >= colEnd) {
    level.dryFinishStartX -= 16;
  }
  if (level.checkpoints) {
    const nextCP = level.checkpoints
      .filter(cp => !(cp.x >= colStart && cp.x < colEnd))
      .map(cp => ({
        ...cp,
        x: cp.x >= colEnd ? cp.x - 16 : cp.x,
        respawnPos: {
          x: cp.respawnPos.x >= colEnd ? cp.respawnPos.x - 16 : cp.respawnPos.x,
          y: cp.respawnPos.y,
        },
      }));
    level.checkpoints = nextCP.length > 0 ? nextCP : undefined;
  }
  if (level.pipeWarps) {
    level.pipeWarps = level.pipeWarps
      .filter(pw => !(pw.from.x < colEnd && pw.from.x + pw.from.width > colStart))
      .map(pw => ({
        ...pw,
        from: { ...pw.from, x: pw.from.x >= colEnd ? pw.from.x - 16 : pw.from.x },
        toPos: {
          ...pw.toPos,
          x:
            (pw.toLevel === level.id || isSurfaceExitPipeWarp(level, pw) || isGhostOutsideExitDoorWarp(level, pw)) &&
            pw.toPos.x >= colEnd
              ? pw.toPos.x - 16
              : pw.toPos.x,
        },
      }));
    pruneKeyCavePipeWarps(level);
  }
  if (level.secondaryEntrances) {
    const nextSE = shiftAndFilter(level.secondaryEntrances);
    level.secondaryEntrances = nextSE && nextSE.length > 0 ? nextSE : undefined;
  }
  return true;
}

/**
 * Lunar Magic batch tool: shifts all tiles and entities by (dx, dy) tiles.
 */
export function shiftLevelTiles(level: LevelData, dx: number, dy: number): void {
  const stepX = Math.trunc(dx);
  const stepY = Math.trunc(dy);
  if (stepX === 0 && stepY === 0) return;

  const w = level.width;
  const h = level.height;
  const nextGrid: (BlockTile | null)[][] = Array.from({ length: h }, () =>
    Array.from({ length: w }, () => null)
  );
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tile = level.tiles[y]?.[x];
      if (!tile) continue;
      const nx = x + stepX;
      const ny = y + stepY;
      if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
        nextGrid[ny][nx] = { ...tile };
      }
    }
  }
  level.tiles = nextGrid;

  const pxDx = stepX * 16;
  const pxDy = stepY * 16;
  const maxX = w * 16 - 8;
  const maxY = h * 16 - 8;

  level.enemies = level.enemies
    .map(e => ({ ...e, x: e.x + pxDx, y: e.y + pxDy }))
    .filter(e => e.x >= 0 && e.x <= maxX && e.y >= 0 && e.y <= maxY);
  level.coins = level.coins
    .map(c => ({ x: c.x + pxDx, y: c.y + pxDy }))
    .filter(c => c.x >= 0 && c.x <= maxX && c.y >= 0 && c.y <= maxY);
  if (level.wCoins) {
    const nextWC = level.wCoins
      .map(c => ({ x: c.x + pxDx, y: c.y + pxDy }))
      .filter(c => c.x >= 0 && c.x <= maxX && c.y >= 0 && c.y <= maxY);
    level.wCoins = nextWC.length > 0 ? nextWC : undefined;
  }
  if (level.yoshis) {
    const nextY = level.yoshis
      .map(y => ({ x: y.x + pxDx, y: y.y + pxDy }))
      .filter(y => y.x >= 0 && y.x <= maxX && y.y >= 0 && y.y <= maxY);
    level.yoshis = nextY.length > 0 ? nextY : undefined;
  }
  if (level.carryables) {
    const nextC = level.carryables
      .map(c => ({ ...c, x: c.x + pxDx, y: c.y + pxDy }))
      .filter(c => c.x >= 0 && c.x <= maxX && c.y >= 0 && c.y <= maxY);
    level.carryables = nextC.length > 0 ? nextC : undefined;
  }
  if (level.keyholes) {
    const nextK = level.keyholes
      .map(k => ({ x: k.x + pxDx, y: k.y + pxDy }))
      .filter(k => k.x >= 0 && k.x <= maxX && k.y >= 0 && k.y <= maxY);
    level.keyholes = nextK.length > 0 ? nextK : undefined;
  }
  if (level.floatingPlatforms) {
    const nextFP = level.floatingPlatforms
      .map(fp => ({ ...fp, x: fp.x + pxDx, y: fp.y + pxDy }))
      .filter(fp => fp.x >= 0 && fp.x <= maxX && fp.y >= 8 && fp.y <= maxY);
    level.floatingPlatforms = nextFP.length > 0 ? nextFP : undefined;
  }
  if (level.checkpoints) {
    const nextCP = level.checkpoints
      .map(cp => ({
        ...cp,
        x: cp.x + pxDx,
        respawnPos: {
          x: Math.max(0, Math.min(maxX, cp.respawnPos.x + pxDx)),
          y: Math.max(0, Math.min(maxY, cp.respawnPos.y + pxDy)),
        },
      }))
      .filter(cp => cp.x >= 0 && cp.x <= maxX);
    level.checkpoints = nextCP.length > 0 ? nextCP : undefined;
  }
  if (level.pipeWarps) {
    level.pipeWarps = level.pipeWarps
      .map(pw => ({
        ...pw,
        from: { ...pw.from, x: pw.from.x + pxDx, y: pw.from.y + pxDy },
        toPos:
          pw.toLevel === level.id
            ? {
                x: Math.max(0, Math.min(maxX, pw.toPos.x + pxDx)),
                y: Math.max(0, Math.min(maxY, pw.toPos.y + pxDy)),
              }
            : pw.toPos,
      }))
      .filter(pw => pw.from.x >= 0 && pw.from.x < w * 16 && pw.from.y >= 0 && pw.from.y < h * 16);
    pruneKeyCavePipeWarps(level);
  }
  level.marioStart.x = Math.max(0, Math.min((w - 2) * 16, level.marioStart.x + pxDx));
  level.marioStart.y = Math.max(0, Math.min((h - 2) * 16, level.marioStart.y + pxDy));
  if (level.flagX < 99000) {
    level.flagX = Math.max(16, Math.min((w - 2) * 16, level.flagX + pxDx));
  }
  if (level.castleX < 99000) {
    level.castleX = Math.max(16, Math.min((w - 2) * 16, level.castleX + pxDx));
  }
  if (level.dryFinishStartX !== undefined) {
    level.dryFinishStartX = Math.max(0, Math.min(w * 16, level.dryFinishStartX + pxDx));
  }
  if (level.secondaryEntrances) {
    const nextSE = level.secondaryEntrances
      .map(se => ({ ...se, x: se.x + pxDx, y: se.y + pxDy }))
      .filter(se => se.x >= 0 && se.x <= maxX && se.y >= 0 && se.y <= maxY);
    level.secondaryEntrances = nextSE.length > 0 ? nextSE : undefined;
  }
}

/**
 * Lunar Magic batch tool: replaces all tiles of `fromType` with `toType` (or clears when `empty`).
 */
export function replaceTileTypeInLevel(
  level: LevelData,
  fromType: TileType,
  toType: TileType
): number {
  let replaced = 0;
  for (let y = 0; y < level.height; y++) {
    const row = level.tiles[y];
    if (!row) continue;
    for (let x = 0; x < level.width; x++) {
      const tile = row[x];
      if (!tile || tile.type !== fromType) continue;
      if (toType === 'empty') {
        row[x] = null;
      } else {
        row[x] = {
          ...tile,
          type: toType,
          content: toType === 'question' && tile.content === 'none' ? 'coin' : tile.content,
        };
      }
      replaced++;
    }
  }
  return replaced;
}

/**
 * Lunar Magic batch tool: mirrors tiles, coins, and enemy positions horizontally.
 */
export function mirrorLevelHorizontally(level: LevelData): void {
  const w = level.width;
  const h = level.height;
  const mirrorTilePair = (type: TileType): TileType => {
    switch (type) {
      case 'pipe_top_left':
        return 'pipe_top_right';
      case 'pipe_top_right':
        return 'pipe_top_left';
      case 'pipe_body_left':
        return 'pipe_body_right';
      case 'pipe_body_right':
        return 'pipe_body_left';
      case 'pipe_warp_top_left':
        return 'pipe_warp_top_right';
      case 'pipe_warp_top_right':
        return 'pipe_warp_top_left';
      default:
        return type;
    }
  };
  for (let y = 0; y < h; y++) {
    const row = level.tiles[y];
    if (!row) continue;
    const mirroredRow: (BlockTile | null)[] = new Array(w).fill(null);
    for (let x = 0; x < w; x++) {
      const tile = row[x];
      if (!tile) continue;
      mirroredRow[w - 1 - x] = { ...tile, type: mirrorTilePair(tile.type) };
    }
    level.tiles[y] = mirroredRow;
  }

  const mirrorX = (x: number, itemW: number = 16) => Math.max(0, (w * 16 - itemW) - x);
  level.enemies = level.enemies.map(e => ({
    ...e,
    x: mirrorX(e.x, e.type === 'bowser' ? 24 : 16),
    facing: e.facing === 'right' ? 'left' : e.facing === 'left' ? 'right' : undefined,
  }));
  level.coins = level.coins.map(c => ({ ...c, x: mirrorX(c.x, 16) }));
  if (level.wCoins) level.wCoins = level.wCoins.map(c => ({ ...c, x: mirrorX(c.x, 16) }));
  if (level.yoshis) level.yoshis = level.yoshis.map(y => ({ ...y, x: mirrorX(y.x, 20) }));
  if (level.carryables) level.carryables = level.carryables.map(c => ({ ...c, x: mirrorX(c.x, 16) }));
  if (level.keyholes) level.keyholes = level.keyholes.map(k => ({ ...k, x: mirrorX(k.x, 16) }));
  if (level.floatingPlatforms) {
    level.floatingPlatforms = level.floatingPlatforms.map(fp => ({ ...fp, x: mirrorX(fp.x, fp.width) }));
  }
  if (level.checkpoints) {
    level.checkpoints = level.checkpoints.map(cp => ({
      ...cp,
      x: mirrorX(cp.x, 16),
      respawnPos: { ...cp.respawnPos, x: mirrorX(cp.respawnPos.x, 16) },
    }));
  }
  if (level.pipeWarps) {
    level.pipeWarps = level.pipeWarps.map(pw => ({
      ...pw,
      from: { ...pw.from, x: mirrorX(pw.from.x, pw.from.width) },
    }));
  }
  level.marioStart.x = mirrorX(level.marioStart.x, 16);
  if (level.flagX < 99000) level.flagX = mirrorX(level.flagX, 16);
  if (level.castleX < 99000) level.castleX = mirrorX(level.castleX, 16);
  if (level.secondaryEntrances) {
    level.secondaryEntrances = level.secondaryEntrances.map(se => ({
      ...se,
      x: mirrorX(se.x, 16),
      ...(se.pipeDir === 'left'
        ? { pipeDir: 'right' }
        : se.pipeDir === 'right'
        ? { pipeDir: 'left' }
        : {}),
    }));
  }
}

/**
 * Lunar Magic tool: clears one 16-column screen (Txx) while optionally preserving rows 13-14 ground.
 */
export function clearLevelScreenAt(
  level: LevelData,
  screenIndex: number,
  keepFloor: boolean = true
): void {
  const startTx = Math.max(0, Math.floor(screenIndex) * 16);
  const endTx = Math.min(level.width, startTx + 16);
  if (startTx >= endTx) return;
  for (let y = 0; y < level.height; y++) {
    if (keepFloor && y >= 13) continue;
    for (let x = startTx; x < endTx; x++) {
      level.tiles[y][x] = null;
    }
  }
  const minPx = startTx * 16;
  const maxPx = endTx * 16;
  const outside = (x: number) => x < minPx || x >= maxPx;
  level.enemies = level.enemies.filter(e => outside(e.x));
  level.coins = level.coins.filter(c => outside(c.x));
  if (level.wCoins) level.wCoins = level.wCoins.filter(c => outside(c.x));
  if (level.carryables) level.carryables = level.carryables.filter(c => outside(c.x));
  if (level.keyholes) level.keyholes = level.keyholes.filter(k => outside(k.x));
  if (level.floatingPlatforms) level.floatingPlatforms = level.floatingPlatforms.filter(fp => outside(fp.x));
  if (level.secondaryEntrances) {
    const nextSE = level.secondaryEntrances.filter(se => outside(se.x));
    level.secondaryEntrances = nextSE.length > 0 ? nextSE : undefined;
  }
  if (level.pipeWarps) {
    level.pipeWarps = level.pipeWarps.filter(pw => outside(pw.from.x));
    pruneKeyCavePipeWarps(level);
  }
}

/**
 * Lunar Magic tool: mirrors tiles and sprites within a single 16-column screen (Txx).
 */
export function mirrorLevelScreenAt(level: LevelData, screenIndex: number): void {
  const startTx = Math.max(0, Math.floor(screenIndex) * 16);
  const endTx = Math.min(level.width, startTx + 16);
  const spanCols = endTx - startTx;
  if (spanCols <= 1) return;

  const mirrorTilePair = (type: TileType): TileType => {
    switch (type) {
      case 'pipe_top_left':
        return 'pipe_top_right';
      case 'pipe_top_right':
        return 'pipe_top_left';
      case 'pipe_body_left':
        return 'pipe_body_right';
      case 'pipe_body_right':
        return 'pipe_body_left';
      case 'pipe_warp_top_left':
        return 'pipe_warp_top_right';
      case 'pipe_warp_top_right':
        return 'pipe_warp_top_left';
      default:
        return type;
    }
  };

  for (let y = 0; y < level.height; y++) {
    const row = level.tiles[y];
    if (!row) continue;
    const slice = row.slice(startTx, endTx);
    for (let i = 0; i < spanCols; i++) {
      const src = slice[spanCols - 1 - i];
      row[startTx + i] = src ? { ...src, type: mirrorTilePair(src.type) } : null;
    }
  }

  const minPx = startTx * 16;
  const maxPx = endTx * 16;
  const inside = (x: number) => x >= minPx && x < maxPx;
  const mirrorScreenX = (x: number, itemW: number = 16) =>
    Math.max(minPx, Math.min(maxPx - Math.min(itemW, maxPx - minPx), minPx + maxPx - itemW - x));

  level.enemies = level.enemies.map(e =>
    inside(e.x)
      ? {
          ...e,
          x: mirrorScreenX(e.x, e.type === 'bowser' || e.type === 'thwomp' ? 24 : 16),
          facing: e.facing === 'right' ? 'left' : e.facing === 'left' ? 'right' : undefined,
        }
      : e
  );
  level.coins = level.coins.map(c => (inside(c.x) ? { ...c, x: mirrorScreenX(c.x, 16) } : c));
  if (level.wCoins) {
    level.wCoins = level.wCoins.map(c => (inside(c.x) ? { ...c, x: mirrorScreenX(c.x, 16) } : c));
  }
  if (level.yoshis) {
    level.yoshis = level.yoshis.map(y => (inside(y.x) ? { ...y, x: mirrorScreenX(y.x, 20) } : y));
  }
  if (level.carryables) {
    level.carryables = level.carryables.map(c =>
      inside(c.x) ? { ...c, x: mirrorScreenX(c.x, 16) } : c
    );
  }
  if (level.keyholes) {
    level.keyholes = level.keyholes.map(k =>
      inside(k.x) ? { ...k, x: mirrorScreenX(k.x, 16) } : k
    );
  }
  if (level.floatingPlatforms) {
    level.floatingPlatforms = level.floatingPlatforms.map(fp =>
      inside(fp.x) ? { ...fp, x: mirrorScreenX(fp.x, fp.width) } : fp
    );
  }
  if (level.pipeWarps) {
    level.pipeWarps = level.pipeWarps.map(pw =>
      inside(pw.from.x)
        ? { ...pw, from: { ...pw.from, x: mirrorScreenX(pw.from.x, pw.from.width) } }
        : pw
    );
  }
  if (level.secondaryEntrances) {
    level.secondaryEntrances = level.secondaryEntrances.map(se =>
      inside(se.x)
        ? {
            ...se,
            x: mirrorScreenX(se.x, 16),
            ...(se.pipeDir === 'left'
              ? { pipeDir: 'right' }
              : se.pipeDir === 'right'
              ? { pipeDir: 'left' }
              : {}),
          }
        : se
    );
  }
}

function getThemedFloorAndCeilingTiles(theme: LevelData['theme']): {
  groundType: TileType;
  subGroundType: TileType;
  ceilingType: TileType;
  hasDefaultCeiling: boolean;
} {
  const groundType: TileType =
    theme === 'underground'
      ? 'underground_ground'
      : theme === 'underwater'
      ? 'sea_ground'
      : theme === 'castle'
      ? 'castle_stone'
      : theme === 'ghost_house'
      ? 'ghost_floor'
      : theme === 'desert'
      ? 'sand_ground'
      : theme === 'snow'
      ? 'snow_ground'
      : theme === 'sky' || theme === 'star_world'
      ? 'cloud_block'
      : theme === 'forest' || theme === 'night' || theme === 'sunset'
      ? 'grass_ground'
      : theme === 'volcano'
      ? 'obsidian_brick'
      : 'ground';
  const subGroundType: TileType =
    theme === 'forest' || theme === 'night' || theme === 'sunset'
      ? 'dirt'
      : theme === 'snow'
      ? 'ice_block'
      : groundType;
  const ceilingType: TileType =
    theme === 'castle'
      ? 'castle_stone'
      : theme === 'ghost_house'
      ? 'ghost_brick'
      : 'underground_brick';
  const hasDefaultCeiling = theme === 'underground' || theme === 'castle' || theme === 'ghost_house';
  return { groundType, subGroundType, ceilingType, hasDefaultCeiling };
}

/**
 * Lunar Magic Screen Insert: inserts a full 16-column screen (Txx) at `screenIndex`.
 */
export function insertLevelScreenAt(level: LevelData, screenIndex: number): boolean {
  if (level.width + 16 > EDITOR_MAX_LEVEL_WIDTH) return false;
  const maxScreens = Math.ceil(level.width / 16);
  const clampedScreen = Math.max(0, Math.min(maxScreens, Math.floor(screenIndex)));
  const insertTx = Math.min(level.width, clampedScreen * 16);
  const { groundType, subGroundType, ceilingType, hasDefaultCeiling } = getThemedFloorAndCeilingTiles(level.theme);

  for (let ty = 0; ty < level.height; ty++) {
    const newCols: (BlockTile | null)[] = [];
    for (let i = 0; i < 16; i++) {
      if (ty === 13) {
        newCols.push({ type: groundType, content: 'none', bumpOffset: 0, bumpVel: 0 });
      } else if (ty === 14) {
        newCols.push({ type: subGroundType, content: 'none', bumpOffset: 0, bumpVel: 0 });
      } else if (hasDefaultCeiling && ty <= 1) {
        newCols.push({ type: ceilingType, content: 'none', bumpOffset: 0, bumpVel: 0 });
      } else {
        newCols.push(null);
      }
    }
    level.tiles[ty].splice(insertTx, 0, ...newCols);
  }
  level.width += 16;

  const thresholdX = insertTx * 16;
  const shiftX = (p: { x: number }) => {
    if (p.x >= thresholdX) p.x += 256;
  };
  level.enemies.forEach(shiftX);
  level.coins.forEach(shiftX);
  level.wCoins?.forEach(shiftX);
  level.yoshis?.forEach(shiftX);
  level.carryables?.forEach(shiftX);
  level.keyholes?.forEach(shiftX);
  level.floatingPlatforms?.forEach(shiftX);
  level.secondaryEntrances?.forEach(shiftX);
  if (level.marioStart.x >= thresholdX) level.marioStart.x += 256;
  if (level.flagX < 99000 && level.flagX >= thresholdX) level.flagX += 256;
  if (level.castleX < 99000 && level.castleX >= thresholdX) level.castleX += 256;
  if (level.dryFinishStartX !== undefined && level.dryFinishStartX >= thresholdX) {
    level.dryFinishStartX += 256;
  }
  level.checkpoints?.forEach(cp => {
    if (cp.x >= thresholdX) cp.x += 256;
    if (cp.respawnPos.x >= thresholdX) cp.respawnPos.x += 256;
  });
  level.pipeWarps?.forEach(pw => {
    if (pw.from.x >= thresholdX) pw.from.x += 256;
    if (
      (pw.toLevel === level.id || isSurfaceExitPipeWarp(level, pw) || isGhostOutsideExitDoorWarp(level, pw)) &&
      pw.toPos.x >= thresholdX
    ) {
      pw.toPos.x += 256;
    }
  });
  return true;
}

/**
 * Lunar Magic Screen Delete: removes a 16-column screen (Txx) and shifts subsequent screens left.
 */
export function deleteLevelScreenAt(level: LevelData, screenIndex: number): boolean {
  const startTx = Math.max(0, Math.floor(screenIndex) * 16);
  const endTx = Math.min(level.width, startTx + 16);
  const removeCount = endTx - startTx;
  if (removeCount <= 0 || level.width - removeCount < 40) return false;

  for (let ty = 0; ty < level.height; ty++) {
    level.tiles[ty].splice(startTx, removeCount);
  }
  level.width -= removeCount;

  const spanStartPx = startTx * 16;
  const spanEndPx = endTx * 16;
  const deltaPx = removeCount * 16;
  const shiftFilter = <T extends { x: number }>(list: T[] | undefined): T[] | undefined => {
    if (!list) return undefined;
    return list
      .filter(item => !(item.x >= spanStartPx && item.x < spanEndPx))
      .map(item => (item.x >= spanEndPx ? { ...item, x: item.x - deltaPx } : item));
  };
  level.enemies = shiftFilter(level.enemies) || [];
  level.coins = shiftFilter(level.coins) || [];
  if (level.wCoins) {
    const nextW = shiftFilter(level.wCoins);
    level.wCoins = nextW && nextW.length > 0 ? nextW : undefined;
  }
  if (level.yoshis) {
    const nextY = shiftFilter(level.yoshis);
    level.yoshis = nextY && nextY.length > 0 ? nextY : undefined;
  }
  if (level.carryables) {
    const nextC = shiftFilter(level.carryables);
    level.carryables = nextC && nextC.length > 0 ? nextC : undefined;
  }
  if (level.keyholes) {
    const nextK = shiftFilter(level.keyholes);
    level.keyholes = nextK && nextK.length > 0 ? nextK : undefined;
  }
  if (level.floatingPlatforms) {
    const nextP = shiftFilter(level.floatingPlatforms);
    level.floatingPlatforms = nextP && nextP.length > 0 ? nextP : undefined;
  }
  if (level.secondaryEntrances) {
    const nextSE = shiftFilter(level.secondaryEntrances);
    level.secondaryEntrances = nextSE && nextSE.length > 0 ? nextSE : undefined;
  }
  const maxAllowedStartX = Math.max(0, (level.width - 2) * 16);
  if (level.marioStart.x >= spanEndPx) {
    level.marioStart.x = Math.max(0, level.marioStart.x - deltaPx);
  } else if (level.marioStart.x >= spanStartPx) {
    level.marioStart.x = Math.min(maxAllowedStartX, Math.max(0, spanStartPx - 16));
  }
  if (level.flagX < 99000 && level.flagX >= spanEndPx) {
    level.flagX = Math.max(16, level.flagX - deltaPx);
  }
  if (level.castleX < 99000 && level.castleX >= spanEndPx) {
    level.castleX = Math.max(16, level.castleX - deltaPx);
  }
  if (level.dryFinishStartX !== undefined && level.dryFinishStartX >= spanEndPx) {
    level.dryFinishStartX = Math.max(0, level.dryFinishStartX - deltaPx);
  }
  if (level.checkpoints) {
    const nextCP = level.checkpoints
      .filter(cp => !(cp.x >= spanStartPx && cp.x < spanEndPx))
      .map(cp => ({
        ...cp,
        x: cp.x >= spanEndPx ? cp.x - deltaPx : cp.x,
        respawnPos: {
          x: cp.respawnPos.x >= spanEndPx ? cp.respawnPos.x - deltaPx : cp.respawnPos.x,
          y: cp.respawnPos.y,
        },
      }));
    level.checkpoints = nextCP.length > 0 ? nextCP : undefined;
  }
  if (level.pipeWarps) {
    level.pipeWarps = level.pipeWarps
      .filter(pw => !(pw.from.x < spanEndPx && pw.from.x + pw.from.width > spanStartPx))
      .map(pw => ({
        ...pw,
        from: { ...pw.from, x: pw.from.x >= spanEndPx ? pw.from.x - deltaPx : pw.from.x },
        toPos: {
          ...pw.toPos,
          x:
            (pw.toLevel === level.id || isSurfaceExitPipeWarp(level, pw) || isGhostOutsideExitDoorWarp(level, pw)) &&
            pw.toPos.x >= spanEndPx
              ? Math.max(0, pw.toPos.x - deltaPx)
              : pw.toPos.x,
        },
      }));
    pruneKeyCavePipeWarps(level);
  }
  return true;
}

/**
 * Lunar Magic Screen Swap: exchanges all tiles and entities between two full 16-column screens (Txx <-> Tyy).
 */
export function swapLevelScreens(
  level: LevelData,
  screenA: number,
  screenB: number
): boolean {
  const idxA = Math.floor(screenA);
  const idxB = Math.floor(screenB);
  if (idxA === idxB || idxA < 0 || idxB < 0) return false;
  const startTxA = idxA * 16;
  const startTxB = idxB * 16;
  if (startTxA + 16 > level.width || startTxB + 16 > level.width) return false;

  for (let ty = 0; ty < level.height; ty++) {
    const row = level.tiles[ty];
    if (!row) continue;
    for (let col = 0; col < 16; col++) {
      const tmp = row[startTxA + col];
      row[startTxA + col] = row[startTxB + col];
      row[startTxB + col] = tmp;
    }
  }

  const aMin = startTxA * 16;
  const aMax = aMin + 256;
  const bMin = startTxB * 16;
  const bMax = bMin + 256;
  const diffAB = bMin - aMin;
  const remapX = (x: number): number => {
    if (x >= aMin && x < aMax) return x + diffAB;
    if (x >= bMin && x < bMax) return x - diffAB;
    return x;
  };
  const remapPointX = <T extends { x: number }>(list: T[] | undefined) => {
    list?.forEach(item => {
      item.x = remapX(item.x);
    });
  };
  remapPointX(level.enemies);
  remapPointX(level.coins);
  remapPointX(level.wCoins);
  remapPointX(level.yoshis);
  remapPointX(level.carryables);
  remapPointX(level.keyholes);
  remapPointX(level.floatingPlatforms);
  remapPointX(level.secondaryEntrances);
  level.marioStart.x = remapX(level.marioStart.x);
  if (level.flagX < 99000) level.flagX = remapX(level.flagX);
  if (level.castleX < 99000) level.castleX = remapX(level.castleX);
  level.checkpoints?.forEach(cp => {
    cp.x = remapX(cp.x);
    cp.respawnPos.x = remapX(cp.respawnPos.x);
  });
  level.pipeWarps?.forEach(pw => {
    pw.from.x = remapX(pw.from.x);
  });
  return true;
}

/**
 * Lunar Magic Screen Fill Helper: stamps floor, ceiling, or enclosing side walls on screen Txx.
 */
export function fillScreenStructure(
  level: LevelData,
  screenIndex: number,
  mode: 'floor' | 'ceiling' | 'walls'
): number {
  const startTx = Math.max(0, Math.floor(screenIndex) * 16);
  const endTx = Math.min(level.width, startTx + 16);
  if (startTx >= endTx) return 0;
  const { groundType, subGroundType, ceilingType } = getThemedFloorAndCeilingTiles(level.theme);
  let changed = 0;

  if (mode === 'floor') {
    for (let x = startTx; x < endTx; x++) {
      level.tiles[13][x] = { type: groundType, content: 'none', bumpOffset: 0, bumpVel: 0 };
      level.tiles[14][x] = { type: subGroundType, content: 'none', bumpOffset: 0, bumpVel: 0 };
      changed += 2;
    }
  } else if (mode === 'ceiling') {
    for (let x = startTx; x < endTx; x++) {
      level.tiles[0][x] = { type: ceilingType, content: 'none', bumpOffset: 0, bumpVel: 0 };
      level.tiles[1][x] = { type: ceilingType, content: 'none', bumpOffset: 0, bumpVel: 0 };
      changed += 2;
    }
  } else {
    const wallType: TileType =
      level.theme === 'castle'
        ? 'castle_stone'
        : level.theme === 'ghost_house'
        ? 'ghost_brick'
        : 'hard_block';
    for (let y = 2; y <= 12; y++) {
      level.tiles[y][startTx] = { type: wallType, content: 'none', bumpOffset: 0, bumpVel: 0 };
      changed++;
      if (endTx - 1 > startTx) {
        level.tiles[y][endTx - 1] = { type: wallType, content: 'none', bumpOffset: 0, bumpVel: 0 };
        changed++;
      }
    }
  }
  return changed;
}

/**
 * Lunar Magic Scoped Tile Swap: replaces tiles of `fromType` inside a single 16-col screen (Txx).
 */
export function replaceTileTypeInScreen(
  level: LevelData,
  screenIndex: number,
  fromType: TileType,
  toType: TileType
): number {
  const startTx = Math.max(0, Math.floor(screenIndex) * 16);
  const endTx = Math.min(level.width, startTx + 16);
  if (startTx >= endTx) return 0;
  let replaced = 0;
  for (let y = 0; y < level.height; y++) {
    const row = level.tiles[y];
    if (!row) continue;
    for (let x = startTx; x < endTx; x++) {
      const tile = row[x];
      if (!tile || tile.type !== fromType) continue;
      if (toType === 'empty') {
        row[x] = null;
      } else {
        row[x] = {
          ...tile,
          type: toType,
          content: toType === 'question' && tile.content === 'none' ? 'coin' : tile.content,
        };
      }
      replaced++;
    }
  }
  return replaced;
}

/**
 * Lunar Magic Screen Sprite Tool: flips the initial facing direction of every enemy inside a 16-col screen (Txx).
 */
export function flipScreenEnemiesFacing(level: LevelData, screenIndex: number): number {
  const startPx = Math.max(0, Math.floor(screenIndex) * 16) * 16;
  const endPx = Math.min(level.width * 16, startPx + 256);
  let flipped = 0;
  level.enemies = level.enemies.map(en => {
    if (en.x >= startPx && en.x < endPx) {
      flipped++;
      return {
        ...en,
        facing: en.facing === 'right' ? 'left' : 'right',
      };
    }
    return en;
  });
  return flipped;
}

/**
 * Lunar Magic Screen Converter: swaps loose coins inside screen Txx into bricks, or bricks/turn_blocks back into loose coins.
 */
export function convertScreenCoinsAndBlocks(
  level: LevelData,
  screenIndex: number,
  direction?: 'coins_to_blocks' | 'blocks_to_coins'
): { converted: number; direction: 'coins_to_blocks' | 'blocks_to_coins' } {
  const startTx = Math.max(0, Math.floor(screenIndex) * 16);
  const endTx = Math.min(level.width, startTx + 16);
  const startPx = startTx * 16;
  const endPx = endTx * 16;
  const coinsInScreen = level.coins.filter(c => c.x >= startPx && c.x < endPx);
  const chosenDir =
    direction ?? (coinsInScreen.length > 0 ? 'coins_to_blocks' : 'blocks_to_coins');

  let converted = 0;
  if (chosenDir === 'coins_to_blocks') {
    const remainingCoins: LevelData['coins'] = [];
    for (const c of level.coins) {
      if (c.x >= startPx && c.x < endPx) {
        const tx = Math.max(0, Math.min(level.width - 1, Math.floor(c.x / 16)));
        const ty = Math.max(0, Math.min(level.height - 1, Math.floor(c.y / 16)));
        if (!level.tiles[ty][tx]) {
          level.tiles[ty][tx] = {
            type: 'brick',
            content: 'none',
            bumpOffset: 0,
            bumpVel: 0,
          };
          converted++;
          continue;
        }
      }
      remainingCoins.push(c);
    }
    level.coins = remainingCoins;
    return { converted, direction: chosenDir };
  }

  for (let y = 0; y < level.height; y++) {
    const row = level.tiles[y];
    if (!row) continue;
    for (let x = startTx; x < endTx; x++) {
      const tile = row[x];
      if (!tile) continue;
      if (tile.type === 'brick' || tile.type === 'turn_block') {
        row[x] = null;
        if (level.coins.length < EDITOR_MAX_COINS) {
          level.coins.push({ x: x * 16 + 4, y: y * 16 });
        }
        converted++;
      }
    }
  }
  return { converted, direction: chosenDir };
}

export interface LevelValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  tx: number;
  ty: number;
}

const VALIDATOR_SOLID_TILES = new Set<TileType>([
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

/**
 * Lunar Magic Pre-Flight Playability Validator: catches common soft-locks, missing goals, buried spawns, and broken warps.
 */
export function validateLevelPlayability(
  level: LevelData,
  hexValidator?: (hexCode: string) => boolean
): LevelValidationIssue[] {
  const issues: LevelValidationIssue[] = [];
  const startTx = Math.max(0, Math.min(level.width - 1, Math.floor((level.marioStart?.x ?? 48) / 16)));
  const startTy = Math.max(0, Math.min(level.height - 1, Math.floor((level.marioStart?.y ?? 192) / 16)));

  const hasConnectorWarpExit = (level.pipeWarps ?? []).some(pw => {
    const hex = normalizeHexLevelCode(pw.targetHex || pw.toLevel?.replace(/^hex:/i, ''));
    if (hex && (!hexValidator || hexValidator(hex))) return true;
    return (
      pw.toLevel === KEY_CAVE_PIPE_TARGET ||
      pw.toLevel === '__SURFACE_EXIT__' ||
      pw.toLevel === '__GHOST_OUTSIDE_EXIT__' ||
      pw.toLevel === 'wiki-1-overworld'
    );
  });
  if (!hasValidStageGoal(level) && !hasConnectorWarpExit) {
    const goalHintTx = Math.max(0, level.width - 8);
    issues.push({
      severity: 'error',
      code: 'NO_GOAL',
      message: 'Fase sem objetivo final (Poste SMW, Machado de Castelo, Switch [!], Fechadura ou Warp de saída).',
      tx: goalHintTx,
      ty: 11,
    });
  }

  const startTile = level.tiles[startTy]?.[startTx];
  if (level.entryType !== 'pipe' && startTile && VALIDATOR_SOLID_TILES.has(startTile.type) && !startTile.invisible) {
    issues.push({
      severity: 'error',
      code: 'SPAWN_BLOCKED',
      message: `Início (Mário) está preso dentro de bloco sólido em (${startTx}, ${startTy}).`,
      tx: startTx,
      ty: startTy,
    });
  } else if (level.entryType !== 'pipe' && !level.isWaterLevel && level.theme !== 'underwater') {
    let hasFloorBelow = false;
    for (let y = startTy + 1; y < level.height; y++) {
      const t = level.tiles[y]?.[startTx];
      if (t && VALIDATOR_SOLID_TILES.has(t.type)) {
        hasFloorBelow = true;
        break;
      }
    }
    if (!hasFloorBelow) {
      issues.push({
        severity: 'warning',
        code: 'SPAWN_OVER_PIT',
        message: `Início (Mário) em (${startTx}, ${startTy}) sem chão sólido logo abaixo (risco de queda imediata).`,
        tx: startTx,
        ty: startTy,
      });
    }
  }

  const hasBowser = level.enemies.some(e => e.type === 'bowser');
  let axeTilePos: { tx: number; ty: number } | null = null;
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      if (level.tiles[y]?.[x]?.type === 'axe') {
        axeTilePos = { tx: x, ty: y };
        break;
      }
    }
    if (axeTilePos) break;
  }
  if (hasBowser && !axeTilePos) {
    const bowser = level.enemies.find(e => e.type === 'bowser')!;
    issues.push({
      severity: 'warning',
      code: 'BOWSER_NO_AXE',
      message: 'Bowser presente na fase sem um Machado de Castelo para derrotar a ponte.',
      tx: Math.max(0, Math.min(level.width - 1, Math.floor(bowser.x / 16))),
      ty: Math.max(0, Math.min(level.height - 1, Math.floor(bowser.y / 16))),
    });
  }

  const keyholes = level.keyholes ?? [];
  const keys = (level.carryables ?? []).filter(c => c.kind === 'key');
  const hasKeyCaveWarp = (level.pipeWarps ?? []).some(pw => pw.toLevel === KEY_CAVE_PIPE_TARGET);
  if (keyholes.length > 0 && keys.length === 0 && !hasKeyCaveWarp) {
    const kh = keyholes[0];
    issues.push({
      severity: 'warning',
      code: 'KEYHOLE_WITHOUT_KEY',
      message: 'Há Fechadura SMW no mapa, mas nenhuma Chave (ou Cano da Caverna da Chave) foi colocada.',
      tx: Math.floor(kh.x / 16),
      ty: Math.floor(kh.y / 16),
    });
  }
  if (keys.length > 0 && keyholes.length === 0) {
    const k = keys[0];
    issues.push({
      severity: 'warning',
      code: 'KEY_WITHOUT_KEYHOLE',
      message: 'Há Chave SMW no mapa, mas nenhuma Fechadura para destravar saída secreta.',
      tx: Math.floor(k.x / 16),
      ty: Math.floor(k.y / 16),
    });
  }

  for (const pw of level.pipeWarps ?? []) {
    const wTx = Math.max(0, Math.min(level.width - 1, Math.floor(pw.from.x / 16)));
    const wTy = Math.max(0, Math.min(level.height - 1, Math.floor(pw.from.y / 16)));
    const hasDest = Boolean(pw.toLevel?.trim() || pw.targetHex?.trim());
    if (!hasDest) {
      issues.push({
        severity: 'error',
        code: 'WARP_NO_DEST',
        message: `Cano/Porta Warp em (${wTx}, ${wTy}) sem destino definido.`,
        tx: wTx,
        ty: wTy,
      });
    } else if (pw.targetHex && hexValidator && !hexValidator(pw.targetHex)) {
      issues.push({
        severity: 'warning',
        code: 'WARP_UNKNOWN_HEX',
        message: `Warp em (${wTx}, ${wTy}) aponta para HEX "${pw.targetHex}" desconhecido (cairá no mapa padrão).`,
        tx: wTx,
        ty: wTy,
      });
    }
  }

  return issues;
}

export interface LevelScreenStats {
  screenIndex: number;
  code: string;
  startTx: number;
  endTx: number;
  blocks: number;
  enemies: number;
  coins: number;
  warps: number;
  entrances: number;
}

export interface LevelStatistics {
  width: number;
  height: number;
  totalScreens: number;
  totalTiles: number;
  solidTiles: number;
  questionTiles: number;
  brickTiles: number;
  hazardTiles: number;
  pipeTiles: number;
  exclamTiles: number;
  enemiesCount: number;
  coinsCount: number;
  wCoinsCount: number;
  floatingPlatformsCount: number;
  yoshisCount: number;
  carryablesCount: number;
  keyholesCount: number;
  checkpointsCount: number;
  pipeWarpsCount: number;
  secondaryEntrancesCount: number;
  brokenWarpsCount: number;
  hasGoal: boolean;
  screens: LevelScreenStats[];
}

export function computeLevelStatistics(level: LevelData): LevelStatistics {
  const totalScreens = Math.max(1, Math.ceil(level.width / 16));
  const screens: LevelScreenStats[] = Array.from({ length: totalScreens }, (_, idx) => {
    const startTx = idx * 16;
    const endTx = Math.min(level.width, startTx + 16);
    return {
      screenIndex: idx,
      code: `T${String(idx).padStart(2, '0')}`,
      startTx,
      endTx,
      blocks: 0,
      enemies: 0,
      coins: 0,
      warps: 0,
      entrances: 0,
    };
  });

  let totalTiles = 0;
  let solidTiles = 0;
  let questionTiles = 0;
  let brickTiles = 0;
  let hazardTiles = 0;
  let pipeTiles = 0;
  let exclamTiles = 0;

  for (let y = 0; y < level.height; y++) {
    const row = level.tiles[y];
    if (!row) continue;
    for (let x = 0; x < level.width; x++) {
      const tile = row[x];
      if (!tile || tile.type === 'empty') continue;
      totalTiles++;
      const sIdx = Math.min(totalScreens - 1, Math.floor(x / 16));
      screens[sIdx].blocks++;
      if (tile.type === 'question' || tile.type === 'question_empty' || tile.type === 'bonus_block') {
        questionTiles++;
      } else if (
        tile.type === 'brick' ||
        tile.type === 'underground_brick' ||
        tile.type === 'ghost_brick' ||
        tile.type === 'turn_block'
      ) {
        brickTiles++;
      } else if (tile.type === 'lava') {
        hazardTiles++;
      } else if (tile.type.startsWith('pipe_')) {
        pipeTiles++;
      } else if (isSmwExclamTileType(tile.type) || tile.type.endsWith('_switch')) {
        exclamTiles++;
      } else {
        solidTiles++;
      }
    }
  }

  for (const e of level.enemies) {
    const sIdx = Math.max(0, Math.min(totalScreens - 1, Math.floor(e.x / 256)));
    screens[sIdx].enemies++;
  }
  for (const c of level.coins) {
    const sIdx = Math.max(0, Math.min(totalScreens - 1, Math.floor(c.x / 256)));
    screens[sIdx].coins++;
  }
  let brokenWarpsCount = 0;
  for (const pw of level.pipeWarps ?? []) {
    const sIdx = Math.max(0, Math.min(totalScreens - 1, Math.floor(pw.from.x / 256)));
    screens[sIdx].warps++;
    if (!pw.toLevel?.trim() && !pw.targetHex?.trim()) {
      brokenWarpsCount++;
    }
  }
  for (const se of level.secondaryEntrances ?? []) {
    const sIdx = Math.max(0, Math.min(totalScreens - 1, Math.floor(se.x / 256)));
    screens[sIdx].entrances++;
  }

  return {
    width: level.width,
    height: level.height,
    totalScreens,
    totalTiles,
    solidTiles,
    questionTiles,
    brickTiles,
    hazardTiles,
    pipeTiles,
    exclamTiles,
    enemiesCount: level.enemies.length,
    coinsCount: level.coins.length,
    wCoinsCount: level.wCoins?.length ?? 0,
    floatingPlatformsCount: level.floatingPlatforms?.length ?? 0,
    yoshisCount: level.yoshis?.length ?? 0,
    carryablesCount: level.carryables?.length ?? 0,
    keyholesCount: level.keyholes?.length ?? 0,
    checkpointsCount: level.checkpoints?.length ?? 0,
    pipeWarpsCount: level.pipeWarps?.length ?? 0,
    secondaryEntrancesCount: level.secondaryEntrances?.length ?? 0,
    brokenWarpsCount,
    hasGoal: hasValidStageGoal(level),
    screens,
  };
}

/**
 * Lunar Magic Map16 Tileset Remapper: converts standard terrain/brick tiles to match the active biome theme.
 */
export function adaptLevelTilesToTheme(
  level: LevelData,
  targetTheme?: LevelData['theme']
): number {
  const theme = targetTheme ?? level.theme;
  level.theme = theme;
  level.bgColor = THEME_DEFAULT_BG[theme] ?? level.bgColor;

  const groundTarget: TileType =
    theme === 'underground'
      ? 'underground_ground'
      : theme === 'underwater'
      ? 'sea_ground'
      : theme === 'castle'
      ? 'castle_stone'
      : theme === 'ghost_house'
      ? 'ghost_floor'
      : theme === 'desert'
      ? 'sand_ground'
      : theme === 'snow'
      ? 'snow_ground'
      : theme === 'sky' || theme === 'star_world'
      ? 'cloud_block'
      : theme === 'forest' || theme === 'night' || theme === 'sunset'
      ? 'grass_ground'
      : theme === 'volcano'
      ? 'obsidian_brick'
      : 'ground';

  const brickTarget: TileType =
    theme === 'underground'
      ? 'underground_brick'
      : theme === 'castle'
      ? 'castle_brick'
      : theme === 'ghost_house'
      ? 'ghost_brick'
      : theme === 'desert'
      ? 'sandstone_brick'
      : theme === 'snow'
      ? 'ice_block'
      : theme === 'forest'
      ? 'wood_plank'
      : theme === 'underwater'
      ? 'coral'
      : theme === 'volcano'
      ? 'obsidian_brick'
      : 'brick';

  const groundSet = new Set<TileType>([
    'ground',
    'grass_ground',
    'dirt',
    'underground_ground',
    'sea_ground',
    'sand_ground',
    'snow_ground',
    'ghost_floor',
    'castle_stone',
    'obsidian_brick',
    'cloud_block',
  ]);
  const brickSet = new Set<TileType>([
    'brick',
    'underground_brick',
    'ghost_brick',
    'sandstone_brick',
    'ice_block',
    'wood_plank',
    'moss_stone',
    'castle_brick',
  ]);

  let converted = 0;
  for (let y = 0; y < level.height; y++) {
    const row = level.tiles[y];
    if (!row) continue;
    for (let x = 0; x < level.width; x++) {
      const tile = row[x];
      if (!tile) continue;
      if (groundSet.has(tile.type) && tile.type !== groundTarget) {
        row[x] = { ...tile, type: groundTarget };
        converted++;
      } else if (brickSet.has(tile.type) && tile.type !== brickTarget) {
        row[x] = { ...tile, type: brickTarget };
        converted++;
      }
    }
  }
  return converted;
}

/**
 * Lunar Magic Sprite Clear: removes all enemies, loose coins, platforms, carryables, keyholes, and Yoshis while preserving blocks.
 */
export function clearLevelSprites(level: LevelData): number {
  const removed =
    level.enemies.length +
    level.coins.length +
    (level.wCoins?.length ?? 0) +
    (level.floatingPlatforms?.length ?? 0) +
    (level.carryables?.length ?? 0) +
    (level.keyholes?.length ?? 0) +
    (level.yoshis?.length ?? 0);
  level.enemies = [];
  level.coins = [];
  level.wCoins = undefined;
  level.floatingPlatforms = undefined;
  level.carryables = undefined;
  level.keyholes = undefined;
  level.yoshis = undefined;
  return removed;
}


export type TerrainPresetId =
  | 'flat'
  | 'hills_pits'
  | 'ghost_maze'
  | 'underwater_tunnels'
  | 'castle_lava';

export function applyTerrainPresetToLevel(level: LevelData, preset: TerrainPresetId): void {
  const fresh = createBlankCustomLevel(level.name, level.theme, level.width, level.id);
  level.tiles = fresh.tiles;
  level.enemies = [];
  level.coins = [];
  level.wCoins = undefined;
  level.yoshis = undefined;
  level.carryables = undefined;
  level.keyholes = undefined;
  level.floatingPlatforms = undefined;
  level.pipeWarps = undefined;
  level.checkpoints = undefined;
  level.dryFinishStartX = undefined;
  level.marioStart = { x: 48, y: 192 };
  level.flagX = fresh.flagX;
  level.castleX = fresh.castleX;

  const groundType: TileType =
    level.theme === 'underground'
      ? 'underground_ground'
      : level.theme === 'underwater'
      ? 'sea_ground'
      : level.theme === 'castle'
      ? 'castle_stone'
      : level.theme === 'ghost_house'
      ? 'ghost_floor'
      : level.theme === 'desert'
      ? 'sand_ground'
      : level.theme === 'snow'
      ? 'snow_ground'
      : level.theme === 'sky'
      ? 'cloud_block'
      : level.theme === 'forest'
      ? 'grass_ground'
      : level.theme === 'volcano'
      ? 'obsidian_brick'
      : 'ground';
  const blockType: TileType =
    level.theme === 'underground'
      ? 'underground_brick'
      : level.theme === 'castle'
      ? 'castle_brick'
      : level.theme === 'ghost_house'
      ? 'ghost_brick'
      : level.theme === 'underwater'
      ? 'coral'
      : level.theme === 'desert'
      ? 'sandstone_brick'
      : level.theme === 'snow'
      ? 'ice_block'
      : level.theme === 'sky'
      ? 'note_block'
      : level.theme === 'forest'
      ? 'wood_plank'
      : level.theme === 'volcano'
      ? 'obsidian_brick'
      : 'brick';

  const w = level.width;
  if (preset === 'hills_pits') {
    for (let x = 14; x < w - 16; x++) {
      if (x % 22 >= 18 && x % 22 <= 20) {
        level.tiles[13][x] = null;
        level.tiles[14][x] = null;
      } else if (x % 16 >= 5 && x % 16 <= 10) {
        for (let y = 10; y <= 12; y++) {
          level.tiles[y][x] = { type: groundType, content: 'none', bumpOffset: 0, bumpVel: 0 };
        }
      }
      if (x % 18 === 12) {
        level.tiles[9][x] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0 };
        level.tiles[9][x + 1] = { type: blockType, content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
    }
  } else if (preset === 'castle_lava') {
    for (let x = 10; x < w - 14; x++) {
      if (x % 15 >= 11) {
        level.tiles[13][x] = { type: 'lava', content: 'none', bumpOffset: 0, bumpVel: 0 };
        level.tiles[14][x] = { type: 'lava', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
      if (x % 15 === 8) {
        level.tiles[9][x] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
        level.tiles[9][x + 1] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
    }
    const axeTx = Math.max(12, w - 12);
    for (let bx = axeTx - 6; bx < axeTx; bx++) {
      level.tiles[11][bx] = { type: 'bridge', content: 'none', bumpOffset: 0, bumpVel: 0 };
      level.tiles[13][bx] = { type: 'lava', content: 'none', bumpOffset: 0, bumpVel: 0 };
      level.tiles[14][bx] = { type: 'lava', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    level.tiles[12][axeTx] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[11][axeTx] = { type: 'axe', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.flagX = 999999;
    level.castleX = Math.min(w - 2, axeTx + 6) * 16;
  } else if (preset === 'ghost_maze') {
    for (let x = 12; x < w - 18; x += 14) {
      for (let y = 5; y <= 10; y++) {
        level.tiles[y][x] = { type: 'ghost_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
      level.tiles[8][x + 2] = { type: 'ghost_floor', content: 'none', bumpOffset: 0, bumpVel: 0 };
      level.tiles[8][x + 3] = { type: 'ghost_floor', content: 'none', bumpOffset: 0, bumpVel: 0 };
      level.tiles[8][x + 4] = { type: 'ghost_floor', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    if (level.theme === 'ghost_house') {
      placeGhostDoorInLevel(level, Math.max(20, w - 28), 12, { mode: 'outside_exit' });
    }
  } else if (preset === 'underwater_tunnels') {
    for (let x = 10; x < w - 18; x += 12) {
      for (let y = 3; y <= 6; y++) {
        level.tiles[y][x] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
        level.tiles[y][x + 1] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
      for (let y = 11; y <= 12; y++) {
        level.tiles[y][x + 6] = { type: 'coral', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
    }
    if (level.theme === 'underwater') {
      placeSurfaceExitPipeInLevel(level, Math.max(16, w - 28), 12, 2);
    }
  }
}

export function cloneLevelData(level: LevelData): LevelData {
  return {
    ...level,
    tiles: level.tiles.map(row =>
      row.map(tile =>
        tile
          ? {
              type: tile.type,
              content: tile.content,
              bumpOffset: 0,
              bumpVel: 0,
              ...(tile.coinsLeft !== undefined ? { coinsLeft: tile.coinsLeft } : {}),
              ...(tile.invisible ? { invisible: true } : {}),
              ...(typeof tile.message === 'string' && tile.message.length > 0
                ? { message: tile.message.slice(0, MESSAGE_BLOCK_MAX_LEN) }
                : {}),
            }
          : null
      )
    ),
    enemies: level.enemies.map(e => ({ ...e })),
    coins: level.coins.map(c => ({ ...c })),
    wCoins: level.wCoins ? level.wCoins.map(c => ({ ...c })) : undefined,
    marioStart: { ...level.marioStart },
    yoshis: level.yoshis ? level.yoshis.map(y => ({ ...y })) : undefined,
    carryables: level.carryables ? level.carryables.map(c => ({ ...c })) : undefined,
    keyholes: level.keyholes ? level.keyholes.map(k => ({ ...k })) : undefined,
    checkpoints: level.checkpoints
      ? level.checkpoints.map(cp => ({
          x: cp.x,
          respawnPos: { ...cp.respawnPos },
          ...(cp.visible ? { visible: true } : {}),
        }))
      : undefined,
    floatingPlatforms: level.floatingPlatforms
      ? level.floatingPlatforms.map(fp => ({ ...fp }))
      : undefined,
    pipeWarps: level.pipeWarps
      ? level.pipeWarps.map(pw => ({
          ...pw,
          from: { ...pw.from },
          toPos: { ...pw.toPos },
        }))
      : undefined,
    secondaryEntrances: level.secondaryEntrances
      ? level.secondaryEntrances.map(se => ({ ...se }))
      : undefined,
    bgColorTop:
      typeof level.bgColorTop === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(level.bgColorTop.trim())
        ? level.bgColorTop.trim()
        : undefined,
    bgParallaxMode:
      level.bgParallaxMode === 'fixed' || level.bgParallaxMode === 'fast'
        ? level.bgParallaxMode
        : undefined,
    isWaterLevel: level.isWaterLevel === true ? true : undefined,
    noTimeLimit: level.noTimeLimit === true ? true : undefined,
    entryFacing: level.entryFacing === 'left' || level.entryFacing === 'right' ? level.entryFacing : undefined,
    autoScroll:
      level.autoScroll === 'slow' || level.autoScroll === 'medium' || level.autoScroll === 'fast'
        ? level.autoScroll
        : undefined,
    windMode:
      level.windMode === 'left' || level.windMode === 'right' ? level.windMode : undefined,
    slipperyFloor: level.slipperyFloor === true ? true : undefined,
    darknessMode: level.darknessMode === true ? true : undefined,
    entryConditions: level.entryConditions
      ? level.entryConditions.map(rule => ({
          ...rule,
          effects: [...rule.effects],
        }))
      : undefined,
    customMidiBgm: level.customMidiBgm
      ? {
          ...level.customMidiBgm,
          notes: level.customMidiBgm.notes.map(n => ({ ...n })),
        }
      : undefined,
    cloudMidiTrackId:
      typeof level.cloudMidiTrackId === 'string' &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(level.cloudMidiTrackId.trim())
        ? level.cloudMidiTrackId.trim()
        : undefined,
    cloudMidiTrackName:
      typeof level.cloudMidiTrackName === 'string' && level.cloudMidiTrackName.trim()
        ? level.cloudMidiTrackName.trim().slice(0, 64)
        : undefined,
  };
}

export function createBlankCustomLevel(
  name: string = 'MINHA FASE 1',
  theme: LevelData['theme'] = 'overworld',
  widthTiles: number = 100,
  id?: string
): LevelData {
  const width = Math.max(40, Math.min(EDITOR_MAX_LEVEL_WIDTH, Math.floor(widthTiles)));
  const height = 15;
  const grid = createEmptyGrid(width, height);
  const groundType: TileType =
    theme === 'underground'
      ? 'underground_ground'
      : theme === 'underwater'
      ? 'sea_ground'
      : theme === 'castle'
      ? 'castle_stone'
      : theme === 'ghost_house'
      ? 'ghost_floor'
      : theme === 'desert'
      ? 'sand_ground'
      : theme === 'snow'
      ? 'snow_ground'
      : theme === 'sky'
      ? 'cloud_block'
      : theme === 'forest'
      ? 'grass_ground'
      : theme === 'volcano'
      ? 'obsidian_brick'
      : theme === 'night'
      ? 'grass_ground'
      : theme === 'sunset'
      ? 'grass_ground'
      : theme === 'star_world'
      ? 'cloud_block'
      : 'ground';

  const subGroundType: TileType =
    theme === 'forest' || theme === 'night' || theme === 'sunset'
      ? 'dirt'
      : theme === 'snow'
      ? 'ice_block'
      : groundType;

  const ceilingType: TileType =
    theme === 'castle' ? 'castle_stone' : theme === 'ghost_house' ? 'ghost_brick' : 'underground_brick';

  for (let x = 0; x < width; x++) {
    grid[13][x] = { type: groundType, content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[14][x] = { type: subGroundType, content: 'none', bumpOffset: 0, bumpVel: 0 };
    if (theme === 'underground' || theme === 'castle' || theme === 'ghost_house') {
      grid[0][x] = { type: ceilingType, content: 'none', bumpOffset: 0, bumpVel: 0 };
      grid[1][x] = { type: ceilingType, content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
  }

  const bgColor = THEME_DEFAULT_BG[theme] ?? '#5c94fc';

  let flagX = (width - 12) * 16;
  let castleX = (width - 7) * 16;

  if (theme === 'castle') {
    const axeTile = width - 12;
    for (let bx = Math.max(10, axeTile - 10); bx < axeTile; bx++) {
      grid[12][bx] = { type: 'bridge', content: 'none', bumpOffset: 0, bumpVel: 0 };
      grid[13][bx] = { type: 'lava', content: 'none', bumpOffset: 0, bumpVel: 0 };
      grid[14][bx] = { type: 'lava', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    grid[12][axeTile] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[11][axeTile] = { type: 'axe', content: 'none', bumpOffset: 0, bumpVel: 0 };
    flagX = 999999;
    castleX = (width - 4) * 16;
  } else {
    const flagTile = width - 12;
    grid[12][flagTile] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    for (let y = 3; y <= 11; y++) {
      grid[y][flagTile] = { type: 'pole', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    grid[2][flagTile] = { type: 'pole_top', content: 'none', bumpOffset: 0, bumpVel: 0 };

    const cStart = width - 9;
    for (let cx = cStart; cx <= Math.min(width - 2, cStart + 4); cx++) {
      for (let cy = 8; cy <= 12; cy++) {
        grid[cy][cx] = { type: 'castle_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
      if (cx % 2 === 0) {
        grid[7][cx] = { type: 'castle_crenel', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
    }
    grid[11][cStart + 2] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
    grid[12][cStart + 2] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
    flagX = flagTile * 16;
    castleX = (cStart + 2) * 16;
  }

  return {
    id: id || `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.toUpperCase().slice(0, 16) || 'CUSTOM',
    theme,
    biomeLabel: 'FASE DO JOGADOR',
    width,
    height,
    tiles: grid,
    enemies: [],
    coins: [],
    marioStart: { x: 48, y: theme === 'underwater' ? 144 : 192 },
    flagX,
    castleX,
    bgColor,
    timeLimit: 400,
    isCustom: true,
  };
}

const VALID_THEMES = new Set<LevelData['theme']>([
  'overworld',
  'underground',
  'castle',
  'underwater',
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

export const THEME_DEFAULT_BG: Record<LevelData['theme'], string> = {
  overworld: '#5c94fc',
  underground: '#000000',
  underwater: '#1840b8',
  castle: '#140406',
  ghost_house: '#120822',
  desert: '#f4a848',
  snow: '#74b8f8',
  sky: '#58b4fc',
  forest: '#1b5a38',
  volcano: '#280a0c',
  night: '#0c1438',
  sunset: '#c85840',
  star_world: '#141044',
};

const VALID_TILE_TYPES = new Set<TileType>([
  'empty',
  'ground',
  'brick',
  'question',
  'question_empty',
  'hard_block',
  'pipe_top_left',
  'pipe_top_right',
  'pipe_body_left',
  'pipe_body_right',
  'pipe_warp_top_left',
  'pipe_warp_top_right',
  'pipe_horiz_top',
  'pipe_horiz_bottom',
  'pipe_horiz_right_top',
  'pipe_horiz_right_bottom',
  'pole',
  'pole_top',
  'castle_brick',
  'castle_stone',
  'castle_crenel',
  'castle_door',
  'castle_window',
  'underground_ground',
  'underground_brick',
  'coral',
  'sea_ground',
  'lava',
  'bridge',
  'axe',
  'ghost_floor',
  'ghost_brick',
  'ghost_door_top',
  'ghost_door_bottom',
  'exclam_yellow',
  'exclam_green',
  'exclam_red',
  'exclam_pink',
  'exclam_blue',
  'yellow_switch',
  'yellow_switch_pressed',
  'green_switch',
  'green_switch_pressed',
  'red_switch',
  'red_switch_pressed',
  'pink_switch',
  'pink_switch_pressed',
  'blue_switch',
  'blue_switch_pressed',
  'bonus_block',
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
]);

export function sanitizeMessageBlockText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n]+/g, ' ').slice(0, MESSAGE_BLOCK_MAX_LEN);
}

const VALID_ITEM_CONTENTS = new Set<ItemContent>([
  'coin',
  'mushroom',
  'fireflower',
  'leaf',
  'feather',
  'femboy',
  'star',
  '1up',
  'none',
]);

export function isPowerUpBoxContent(content: ItemContent | undefined): boolean {
  return (
    content === 'mushroom' ||
    content === 'fireflower' ||
    content === 'leaf' ||
    content === 'feather' ||
    content === 'femboy' ||
    content === 'star' ||
    content === '1up'
  );
}

export function isSmwExclamTileType(type: TileType | undefined): boolean {
  return (
    type === 'exclam_yellow' ||
    type === 'exclam_green' ||
    type === 'exclam_red' ||
    type === 'exclam_pink' ||
    type === 'exclam_blue'
  );
}

/**
 * Remove todas as caixas de power-up (blocos com conteúdo de power-up),
 * preservando exclusivamente as caixas "[!]" do Modo Super Mario World (exclam_*).
 */
export function stripNonSmwPowerUpBoxes(level: LevelData): LevelData {
  for (let y = 0; y < level.tiles.length; y++) {
    const row = level.tiles[y];
    if (!row) continue;
    for (let x = 0; x < row.length; x++) {
      const tile = row[x];
      if (!tile) continue;
      if (!isSmwExclamTileType(tile.type) && isPowerUpBoxContent(tile.content)) {
        tile.content = tile.type === 'question' ? 'coin' : 'none';
      }
    }
  }
  return level;
}

const VALID_ENTRY_CONDITIONS = new Set<StageEntryConditionKind>([
  'with_yoshi',
  'without_yoshi',
  'power_is',
  'without_yellow_switch',
  'with_yellow_switch',
  'without_switch_color',
  'with_switch_color',
  'coins_at_least',
  'coins_at_most',
]);

const VALID_ENTRY_EFFECTS = new Set<StageEntryEffectKind>([
  'no_coins',
  'coins_to_blocks',
  'no_powerups',
  'blocks_to_coins',
  'remove_yoshis',
  'enemies_faster',
  'low_gravity',
  'time_halved',
]);

const VALID_MARIO_POWERS = new Set<MarioPower>([
  'small',
  'super',
  'fire',
  'tanooki',
  'femboy',
  'cape',
]);

const VALID_SWITCH_COLORS = new Set<SmwSwitchColor>([
  'yellow',
  'green',
  'red',
  'pink',
  'blue',
]);

export function normalizeEntryConditions(raw: unknown): StageEntryConditionRule[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const normalized: StageEntryConditionRule[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<StageEntryConditionRule>;
    if (!obj.condition || !VALID_ENTRY_CONDITIONS.has(obj.condition)) continue;
    const rawEffects = Array.isArray(obj.effects)
      ? obj.effects.filter((ef): ef is StageEntryEffectKind => VALID_ENTRY_EFFECTS.has(ef))
      : [];
    const effects = Array.from(new Set(rawEffects));
    if (effects.length === 0) continue;
    const rule: StageEntryConditionRule = {
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim()
          : `rule-${i + 1}`,
      condition: obj.condition,
      effects,
    };
    if (obj.condition === 'power_is') {
      rule.power = obj.power && VALID_MARIO_POWERS.has(obj.power) ? obj.power : 'super';
    }
    if (obj.condition === 'without_switch_color' || obj.condition === 'with_switch_color') {
      rule.switchColor =
        obj.switchColor && VALID_SWITCH_COLORS.has(obj.switchColor) ? obj.switchColor : 'yellow';
    }
    if (obj.condition === 'coins_at_least' || obj.condition === 'coins_at_most') {
      const thresh =
        typeof obj.coinThreshold === 'number' && Number.isFinite(obj.coinThreshold)
          ? Math.max(0, Math.min(999, Math.floor(obj.coinThreshold)))
          : 10;
      rule.coinThreshold = thresh;
    }
    if (
      obj.blockTypeForCoins === 'brick' ||
      obj.blockTypeForCoins === 'hard_block' ||
      obj.blockTypeForCoins === 'turn_block'
    ) {
      rule.blockTypeForCoins = obj.blockTypeForCoins;
    }
    if (typeof obj.label === 'string' && obj.label.trim()) {
      rule.label = obj.label.trim().slice(0, 64);
    }
    normalized.push(rule);
  }
  return normalized.length > 0 ? normalized : undefined;
}

function isSwitchUnlockedInContext(color: SmwSwitchColor, ctx: StageEntryContext): boolean {
  switch (color) {
    case 'yellow':
      return Boolean(ctx.yellowSwitchUnlocked);
    case 'green':
      return Boolean(ctx.greenSwitchUnlocked);
    case 'red':
      return Boolean(ctx.redSwitchUnlocked);
    case 'pink':
      return Boolean(ctx.pinkSwitchUnlocked);
    case 'blue':
      return Boolean(ctx.blueSwitchUnlocked);
  }
}

export function evaluateStageEntryCondition(
  rule: StageEntryConditionRule,
  ctx: StageEntryContext
): boolean {
  switch (rule.condition) {
    case 'with_yoshi':
      return ctx.onYoshi === true;
    case 'without_yoshi':
      return ctx.onYoshi === false;
    case 'power_is':
      return ctx.power === (rule.power ?? 'super');
    case 'without_yellow_switch':
      return !ctx.yellowSwitchUnlocked;
    case 'with_yellow_switch':
      return Boolean(ctx.yellowSwitchUnlocked);
    case 'without_switch_color':
      return !isSwitchUnlockedInContext(rule.switchColor ?? 'yellow', ctx);
    case 'with_switch_color':
      return isSwitchUnlockedInContext(rule.switchColor ?? 'yellow', ctx);
    case 'coins_at_least':
      return ctx.coins >= Math.max(0, Math.floor(rule.coinThreshold ?? 10));
    case 'coins_at_most':
      return ctx.coins <= Math.max(0, Math.floor(rule.coinThreshold ?? 0));
    default:
      return false;
  }
}

const POWER_LABEL_PT: Record<MarioPower, string> = {
  small: 'Pequeno',
  super: 'Super Cogumelo',
  fire: 'Flor de Fogo',
  tanooki: 'Folha Tanooki',
  cape: 'Capa / Pena',
  femboy: 'Laço Femboy',
};

const SWITCH_LABEL_PT: Record<SmwSwitchColor, string> = {
  yellow: 'Amarelo',
  green: 'Verde',
  red: 'Vermelho',
  pink: 'Rosa',
  blue: 'Azul',
};

export function describeStageEntryCondition(rule: StageEntryConditionRule): string {
  switch (rule.condition) {
    case 'with_yoshi':
      return 'Entrar com Yoshi';
    case 'without_yoshi':
      return 'Entrar sem Yoshi';
    case 'power_is':
      return `Power-Up = ${POWER_LABEL_PT[rule.power ?? 'super']}`;
    case 'without_yellow_switch':
      return 'Sem [!] Amarelo acionado';
    case 'with_yellow_switch':
      return 'Com [!] Amarelo acionado';
    case 'without_switch_color':
      return `Sem [!] ${SWITCH_LABEL_PT[rule.switchColor ?? 'yellow']} acionado`;
    case 'with_switch_color':
      return `Com [!] ${SWITCH_LABEL_PT[rule.switchColor ?? 'yellow']} acionado`;
    case 'coins_at_least':
      return `Moedas >= ${rule.coinThreshold ?? 10}`;
    case 'coins_at_most':
      return `Moedas <= ${rule.coinThreshold ?? 0}`;
  }
}

export function describeStageEntryEffect(effect: StageEntryEffectKind): string {
  switch (effect) {
    case 'no_coins':
      return 'SEM MOEDAS';
    case 'coins_to_blocks':
      return 'MOEDAS VIRAM BLOCOS';
    case 'no_powerups':
      return 'SEM POWER-UP';
    case 'blocks_to_coins':
      return 'BLOCOS VIRAM MOEDAS';
    case 'remove_yoshis':
      return 'SEM YOSHI NA FASE';
    case 'enemies_faster':
      return 'INIMIGOS ACELERADOS';
    case 'low_gravity':
      return 'GRAVIDADE LUNAR';
    case 'time_halved':
      return 'METADE DO TEMPO';
  }
}

export function describeStageEntryRule(rule: StageEntryConditionRule): string {
  if (rule.label && rule.label.trim()) return rule.label.trim();
  const condText = describeStageEntryCondition(rule);
  const effText = rule.effects.map(e => describeStageEntryEffect(e)).join(' + ');
  return `${condText} → ${effText}`;
}

export function applyStageEntryConditionsToLevel(
  level: LevelData,
  ctx: StageEntryContext
): {
  level: LevelData;
  matchedRules: StageEntryConditionRule[];
  appliedEffects: StageEntryEffectKind[];
  notices: string[];
} {
  const next = cloneLevelData(level);
  const rules = next.entryConditions ?? [];
  if (rules.length === 0) {
    return { level: next, matchedRules: [], appliedEffects: [], notices: [] };
  }

  const matchedRules = rules.filter(r => evaluateStageEntryCondition(r, ctx));
  if (matchedRules.length === 0) {
    return { level: next, matchedRules: [], appliedEffects: [], notices: [] };
  }

  const appliedSet = new Set<StageEntryEffectKind>();
  let coinBlockType: 'brick' | 'hard_block' | 'turn_block' = 'brick';
  for (const rule of matchedRules) {
    for (const eff of rule.effects) {
      appliedSet.add(eff);
    }
    if (rule.effects.includes('coins_to_blocks') && rule.blockTypeForCoins) {
      coinBlockType = rule.blockTypeForCoins;
    }
  }
  const appliedEffects = Array.from(appliedSet);

  // 1. Convert floating blocks into coins if requested (before coins_to_blocks / no_coins)
  if (appliedSet.has('blocks_to_coins')) {
    for (let ty = 2; ty < next.height - 2; ty++) {
      const row = next.tiles[ty];
      if (!row) continue;
      for (let tx = 0; tx < next.width; tx++) {
        const tile = row[tx];
        if (!tile) continue;
        if (
          (tile.type === 'brick' ||
            tile.type === 'underground_brick' ||
            tile.type === 'ghost_brick' ||
            tile.type === 'turn_block') &&
          tile.content === 'none' &&
          !tile.coinsLeft
        ) {
          row[tx] = null;
          next.coins.push({ x: tx * 16, y: ty * 16 });
        }
      }
    }
  }

  // 2. Turn all floating coins into solid blocks
  if (appliedSet.has('coins_to_blocks')) {
    for (const c of next.coins) {
      const tx = Math.max(0, Math.min(next.width - 1, Math.floor((c.x + 8) / 16)));
      const ty = Math.max(0, Math.min(next.height - 1, Math.floor((c.y + 8) / 16)));
      if (next.tiles[ty] && !next.tiles[ty][tx]) {
        next.tiles[ty][tx] = {
          type: coinBlockType,
          content: 'none',
          bumpOffset: 0,
          bumpVel: 0,
        };
      }
    }
    next.coins = [];
  }

  // 3. Remove all coins (including coin blocks / coinsLeft / W-coins)
  if (appliedSet.has('no_coins')) {
    next.coins = [];
    next.wCoins = [];
    for (let ty = 0; ty < next.height; ty++) {
      const row = next.tiles[ty];
      if (!row) continue;
      for (let tx = 0; tx < next.width; tx++) {
        const tile = row[tx];
        if (!tile) continue;
        if (tile.content === 'coin') {
          tile.content = 'none';
        }
        if (tile.coinsLeft !== undefined) {
          delete tile.coinsLeft;
        }
      }
    }
  }

  // 4. Remove all power-ups (including SMW [!] exclam blocks & block contents)
  if (appliedSet.has('no_powerups')) {
    next.disablePowerUps = true;
    const allowFallbackCoin = !appliedSet.has('no_coins');
    for (let ty = 0; ty < next.height; ty++) {
      const row = next.tiles[ty];
      if (!row) continue;
      for (let tx = 0; tx < next.width; tx++) {
        const tile = row[tx];
        if (!tile) continue;
        if (isSmwExclamTileType(tile.type)) {
          tile.type = 'question_empty';
          tile.content = 'none';
        } else if (isPowerUpBoxContent(tile.content)) {
          tile.content = tile.type === 'question' && allowFallbackCoin ? 'coin' : 'none';
        }
      }
    }
  }

  // 5. Remove Yoshis in the stage
  if (appliedSet.has('remove_yoshis')) {
    next.yoshis = [];
  }

  // 6. Accelerate enemies
  if (appliedSet.has('enemies_faster')) {
    next.enemySpeedMultiplier = Math.min(
      2.5,
      Number(((next.enemySpeedMultiplier ?? 1) * 1.45).toFixed(2))
    );
  }

  // 7. Enable low gravity
  if (appliedSet.has('low_gravity')) {
    next.lowGravity = true;
  }

  // 8. Halve stage time limit
  if (appliedSet.has('time_halved')) {
    next.timeLimit = Math.max(90, Math.round(next.timeLimit * 0.5));
  }

  const notices = appliedEffects.map(eff => describeStageEntryEffect(eff));
  return { level: next, matchedRules, appliedEffects, notices };
}

const VALID_ENEMY_TYPES = new Set<EnemyType>([
  'goomba',
  'koopa',
  'red_koopa',
  'paratroopa',
  'hammer_bro',
  'piranha',
  'blooper',
  'cheep_cheep',
  'fast_cheep',
  'bullet_bill',
  'bowser',
  'lava_bubble',
  'boo',
  'dry_bones',
  'spiny',
  'buzzy_beetle',
  'monty_mole',
  'chargin_chuck',
  'rex',
  'thwomp',
  'spike_top',
  'bob_omb',
  'para_goomba',
  'swoop',
  'pokey',
  'lakitu',
  'magikoopa',
  'wiggler',
  'torpedo_ted',
  'boom_boom',
  'galoomba',
  'chain_chomp',
  'shy_guy',
  'koopatrol',
  'fire_bro',
  'boomerang_bro',
  'fuzzy',
  'sumo_bro',
  'urchin',
  'bowser_jr',
]);

export interface ExportedLevelFile {
  format: 'smb-custom-level';
  version: 1;
  exportedAt: string;
  level: LevelData;
}

export function serializeLevelToFileJson(level: LevelData): string {
  const payload: ExportedLevelFile = {
    format: 'smb-custom-level',
    version: 1,
    exportedAt: new Date().toISOString(),
    level: {
      ...cloneLevelData(level),
      isCustom: true,
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function getExportLevelFilename(levelName: string): string {
  const slug = levelName
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'fase-mario'}.smb.json`;
}

export function parseImportedLevelFile(rawJson: string): LevelData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Arquivo JSON inválido ou corrompido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Estrutura do arquivo de fase inválida.');
  }

  const candidateObj =
    'level' in parsed && parsed.level && typeof parsed.level === 'object'
      ? (parsed.level as Record<string, unknown>)
      : (parsed as Record<string, unknown>);

  if (!Array.isArray(candidateObj.tiles) || candidateObj.tiles.length === 0) {
    throw new Error('Arquivo não contém grade de blocos ("tiles") válida.');
  }

  const rawTheme = String(candidateObj.theme || 'overworld') as LevelData['theme'];
  const theme: LevelData['theme'] = VALID_THEMES.has(rawTheme) ? rawTheme : 'overworld';

  const height = 15;
  const rawWidth =
    typeof candidateObj.width === 'number' && Number.isFinite(candidateObj.width)
      ? candidateObj.width
      : Array.isArray(candidateObj.tiles[0])
      ? candidateObj.tiles[0].length
      : 100;
  const width = Math.max(20, Math.min(EDITOR_MAX_LEVEL_WIDTH, Math.floor(rawWidth)));

  const tiles: (BlockTile | null)[][] = [];
  for (let y = 0; y < height; y++) {
    const rawRow = Array.isArray(candidateObj.tiles[y]) ? (candidateObj.tiles[y] as unknown[]) : [];
    const row: (BlockTile | null)[] = [];
    for (let x = 0; x < width; x++) {
      const cell = rawRow[x];
      if (!cell || typeof cell !== 'object') {
        row.push(null);
        continue;
      }
      const c = cell as Record<string, unknown>;
      const type = String(c.type || '') as TileType;
      if (!VALID_TILE_TYPES.has(type) || type === 'empty') {
        row.push(null);
        continue;
      }
      const rawContent = String(c.content || 'none') as ItemContent;
      const content: ItemContent = VALID_ITEM_CONTENTS.has(rawContent) ? rawContent : 'none';
      const tile: BlockTile = {
        type,
        content,
        bumpOffset: 0,
        bumpVel: 0,
      };
      if (typeof c.coinsLeft === 'number' && Number.isFinite(c.coinsLeft) && c.coinsLeft > 0) {
        tile.coinsLeft = Math.floor(c.coinsLeft);
      }
      if (c.invisible === true) {
        tile.invisible = true;
      }
      if (typeof c.message === 'string') {
        const cleanMsg = sanitizeMessageBlockText(c.message);
        if (cleanMsg.length > 0) {
          tile.message = cleanMsg;
        }
      }
      row.push(tile);
    }
    tiles.push(row);
  }

  const enemies: LevelData['enemies'] = [];
  if (Array.isArray(candidateObj.enemies)) {
    for (const item of candidateObj.enemies) {
      if (!item || typeof item !== 'object') continue;
      const e = item as Record<string, unknown>;
      const enemyType = String(e.type || '') as EnemyType;
      if (!VALID_ENEMY_TYPES.has(enemyType)) continue;
      if (typeof e.x !== 'number' || typeof e.y !== 'number') continue;
      if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) continue;
      enemies.push({
        type: enemyType,
        x: Math.max(0, Math.min(width * 16 - 8, e.x)),
        y: Math.max(0, Math.min(height * 16 - 8, e.y)),
        ...(e.facing === 'left' || e.facing === 'right' ? { facing: e.facing } : {}),
      });
    }
  }

  const coins: LevelData['coins'] = [];
  if (Array.isArray(candidateObj.coins)) {
    for (const item of candidateObj.coins) {
      if (!item || typeof item !== 'object') continue;
      const c = item as Record<string, unknown>;
      if (typeof c.x !== 'number' || typeof c.y !== 'number') continue;
      if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
      coins.push({
        x: Math.max(0, Math.min(width * 16 - 8, c.x)),
        y: Math.max(0, Math.min(height * 16 - 8, c.y)),
      });
    }
  }

  const rawStart =
    candidateObj.marioStart && typeof candidateObj.marioStart === 'object'
      ? (candidateObj.marioStart as Record<string, unknown>)
      : {};
  const marioStartX =
    typeof rawStart.x === 'number' && Number.isFinite(rawStart.x)
      ? Math.max(0, Math.min((width - 2) * 16, rawStart.x))
      : 48;
  const marioStartY =
    typeof rawStart.y === 'number' && Number.isFinite(rawStart.y)
      ? Math.max(0, Math.min((height - 2) * 16, rawStart.y))
      : 192;

  const flagX =
    typeof candidateObj.flagX === 'number' && Number.isFinite(candidateObj.flagX)
      ? candidateObj.flagX
      : 999999;

  const castleX =
    typeof candidateObj.castleX === 'number' && Number.isFinite(candidateObj.castleX)
      ? candidateObj.castleX
      : Math.max(64, (width - 6) * 16);

  const rawName = typeof candidateObj.name === 'string' ? candidateObj.name.trim() : '';
  const name = (rawName || 'FASE IMPORTADA').toUpperCase().slice(0, 16);

  const rawBg = typeof candidateObj.bgColor === 'string' && candidateObj.bgColor.trim() ? candidateObj.bgColor.trim() : THEME_DEFAULT_BG[theme];
  const rawTime =
    typeof candidateObj.timeLimit === 'number' && Number.isFinite(candidateObj.timeLimit)
      ? Math.max(60, Math.min(999, Math.floor(candidateObj.timeLimit)))
      : 400;

  const floatingPlatforms: FloatingPlatformSpec[] = [];
  if (Array.isArray(candidateObj.floatingPlatforms)) {
    for (const item of candidateObj.floatingPlatforms) {
      if (!item || typeof item !== 'object') continue;
      const fp = item as Record<string, unknown>;
      if (typeof fp.x !== 'number' || typeof fp.y !== 'number') continue;
      if (!Number.isFinite(fp.x) || !Number.isFinite(fp.y)) continue;
      const axis =
        fp.axis === 'horizontal' || fp.axis === 'vertical' || fp.axis === 'bob' ? fp.axis : 'bob';
      floatingPlatforms.push({
        x: Math.max(0, Math.min(width * 16 - 16, fp.x)),
        y: Math.max(16, Math.min(height * 16 - 16, fp.y)),
        width:
          typeof fp.width === 'number' && Number.isFinite(fp.width)
            ? Math.max(24, Math.min(96, fp.width))
            : 48,
        height:
          typeof fp.height === 'number' && Number.isFinite(fp.height)
            ? Math.max(6, Math.min(16, fp.height))
            : 10,
        axis,
        range:
          typeof fp.range === 'number' && Number.isFinite(fp.range)
            ? Math.max(0, Math.min(80, fp.range))
            : 24,
        speed:
          typeof fp.speed === 'number' && Number.isFinite(fp.speed)
            ? fp.speed >= 0.25
              ? Math.min(0.06, Math.max(0.025, fp.speed * 0.032))
              : Math.max(0.005, Math.min(0.12, fp.speed))
            : 0.035,
        phase: typeof fp.phase === 'number' && Number.isFinite(fp.phase) ? fp.phase : 0,
      });
    }
  }

  const yoshis: { x: number; y: number }[] = [];
  if (!isCastleStageForYoshi({ theme }) && Array.isArray(candidateObj.yoshis)) {
    for (const item of candidateObj.yoshis) {
      if (!item || typeof item !== 'object') continue;
      const yPos = item as Record<string, unknown>;
      if (typeof yPos.x !== 'number' || typeof yPos.y !== 'number') continue;
      if (!Number.isFinite(yPos.x) || !Number.isFinite(yPos.y)) continue;
      yoshis.push({
        x: Math.max(0, Math.min(width * 16 - 20, yPos.x)),
        y: Math.max(16, Math.min(height * 16 - 20, yPos.y)),
      });
    }
  }

  const carryables: CarryablePlacement[] = [];
  if (Array.isArray(candidateObj.carryables)) {
    for (const item of candidateObj.carryables) {
      if (!item || typeof item !== 'object') continue;
      const c = item as Record<string, unknown>;
      const kind = String(c.kind || '') as CarryableKind;
      if (kind !== 'key' && kind !== 'p_switch_blue' && kind !== 'p_switch_cyan') continue;
      if (typeof c.x !== 'number' || typeof c.y !== 'number') continue;
      if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
      carryables.push({
        kind,
        x: Math.max(0, Math.min(width * 16 - 16, c.x)),
        y: Math.max(16, Math.min(height * 16 - 16, c.y)),
      });
    }
  }

  const keyholes: KeyholePlacement[] = [];
  if (Array.isArray(candidateObj.keyholes)) {
    for (const item of candidateObj.keyholes) {
      if (!item || typeof item !== 'object') continue;
      const k = item as Record<string, unknown>;
      if (typeof k.x !== 'number' || typeof k.y !== 'number') continue;
      if (!Number.isFinite(k.x) || !Number.isFinite(k.y)) continue;
      keyholes.push({
        x: Math.max(0, Math.min(width * 16 - 16, k.x)),
        y: Math.max(16, Math.min(height * 16 - 24, k.y)),
      });
    }
  }

  const pipeWarps: NonNullable<LevelData['pipeWarps']> = [];
  if (Array.isArray(candidateObj.pipeWarps)) {
    for (const item of candidateObj.pipeWarps) {
      if (!item || typeof item !== 'object') continue;
      const pw = item as Record<string, unknown>;
      const fromObj = pw.from && typeof pw.from === 'object' ? (pw.from as Record<string, unknown>) : null;
      const toPosObj = pw.toPos && typeof pw.toPos === 'object' ? (pw.toPos as Record<string, unknown>) : null;
      const toLevel = typeof pw.toLevel === 'string' ? pw.toLevel.trim() : '';
      const targetHex = typeof pw.targetHex === 'string' && pw.targetHex.trim() ? pw.targetHex.trim().toUpperCase() : undefined;
      const warpType =
        pw.type === 'right'
          ? 'right'
          : pw.type === 'left'
          ? 'left'
          : pw.type === 'down'
          ? 'down'
          : pw.type === 'door'
          ? 'door'
          : null;
      if (!fromObj || !toPosObj || (!toLevel && !targetHex) || !warpType) continue;
      if (
        typeof fromObj.x !== 'number' ||
        typeof fromObj.y !== 'number' ||
        typeof fromObj.width !== 'number' ||
        typeof fromObj.height !== 'number' ||
        typeof toPosObj.x !== 'number' ||
        typeof toPosObj.y !== 'number'
      ) {
        continue;
      }
      if (
        !Number.isFinite(fromObj.x) ||
        !Number.isFinite(fromObj.y) ||
        !Number.isFinite(fromObj.width) ||
        !Number.isFinite(fromObj.height) ||
        !Number.isFinite(toPosObj.x) ||
        !Number.isFinite(toPosObj.y)
      ) {
        continue;
      }
      const w = Math.max(8, Math.min(48, fromObj.width));
      const h = Math.max(8, Math.min(80, fromObj.height));
      const entryMode =
        pw.entryMode === 'pipe' || pw.entryMode === 'normal' ? pw.entryMode : undefined;
      const destPipeDir =
        pw.destPipeDir === 'up' ||
        pw.destPipeDir === 'down' ||
        pw.destPipeDir === 'left' ||
        pw.destPipeDir === 'right'
          ? pw.destPipeDir
          : undefined;
      const toEntranceId =
        typeof pw.toEntranceId === 'number' && Number.isFinite(pw.toEntranceId) && pw.toEntranceId >= 1
          ? Math.max(1, Math.min(32, Math.floor(pw.toEntranceId)))
          : undefined;
      pipeWarps.push({
        from: {
          x: Math.max(0, Math.min(width * 16 - w, fromObj.x)),
          y: Math.max(0, Math.min(height * 16 - h, fromObj.y)),
          width: w,
          height: h,
        },
        toLevel: toLevel || `hex:${targetHex}`,
        ...(targetHex ? { targetHex } : {}),
        toPos: {
          x: Math.max(0, Math.min(EDITOR_MAX_LEVEL_WIDTH * 16, toPosObj.x)),
          y: Math.max(0, Math.min(height * 16 - 16, toPosObj.y)),
        },
        type: warpType,
        ...(entryMode ? { entryMode } : {}),
        ...(destPipeDir ? { destPipeDir } : {}),
        ...(toEntranceId ? { toEntranceId } : {}),
      });
    }
  }

  let wCoins: LevelData['wCoins'] = undefined;
  if (Array.isArray(candidateObj.wCoins)) {
    const parsedWC: { x: number; y: number }[] = [];
    for (const item of candidateObj.wCoins) {
      if (!item || typeof item !== 'object') continue;
      const wc = item as Record<string, unknown>;
      if (typeof wc.x !== 'number' || typeof wc.y !== 'number') continue;
      if (!Number.isFinite(wc.x) || !Number.isFinite(wc.y)) continue;
      parsedWC.push({
        x: Math.max(0, Math.min(width * 16 - 8, wc.x)),
        y: Math.max(0, Math.min(height * 16 - 8, wc.y)),
      });
    }
    wCoins = parsedWC.slice(0, STAGE_W_COINS_COUNT);
  }

  let checkpoints: LevelData['checkpoints'] = undefined;
  if (Array.isArray(candidateObj.checkpoints)) {
    const parsedCP: NonNullable<LevelData['checkpoints']> = [];
    for (const item of candidateObj.checkpoints) {
      if (!item || typeof item !== 'object') continue;
      const cp = item as Record<string, unknown>;
      const rp =
        cp.respawnPos && typeof cp.respawnPos === 'object'
          ? (cp.respawnPos as Record<string, unknown>)
          : null;
      if (
        typeof cp.x !== 'number' ||
        !Number.isFinite(cp.x) ||
        !rp ||
        typeof rp.x !== 'number' ||
        typeof rp.y !== 'number' ||
        !Number.isFinite(rp.x) ||
        !Number.isFinite(rp.y)
      ) {
        continue;
      }
      parsedCP.push({
        x: Math.max(0, Math.min(width * 16 - 16, cp.x)),
        respawnPos: {
          x: Math.max(0, Math.min((width - 2) * 16, rp.x)),
          y: Math.max(0, Math.min((height - 2) * 16, rp.y)),
        },
        ...(cp.visible === true ? { visible: true } : {}),
      });
    }
    if (parsedCP.length > 0) checkpoints = parsedCP;
  }

  const rawMusic = typeof candidateObj.musicTrack === 'string' ? candidateObj.musicTrack : '';
  const musicTrack: LevelData['musicTrack'] =
    rawMusic === 'overworld' ||
    rawMusic === 'underground' ||
    rawMusic === 'underwater' ||
    rawMusic === 'castle' ||
    rawMusic === 'ghost_house' ||
    rawMusic === 'desert' ||
    rawMusic === 'snow' ||
    rawMusic === 'sky' ||
    rawMusic === 'forest' ||
    rawMusic === 'volcano' ||
    rawMusic === 'night' ||
    rawMusic === 'sunset' ||
    rawMusic === 'star_world' ||
    rawMusic === 'bonus'
      ? rawMusic
      : undefined;

  const useBonusBackdrop = candidateObj.useBonusBackdrop === true ? true : undefined;
  const lowGravity = candidateObj.lowGravity === true ? true : undefined;
  const lockLeftScroll = candidateObj.lockLeftScroll === true ? true : undefined;
  const dryFinishStartX =
    typeof candidateObj.dryFinishStartX === 'number' && Number.isFinite(candidateObj.dryFinishStartX)
      ? Math.max(0, Math.min(width * 16, candidateObj.dryFinishStartX))
      : undefined;
  const bossName =
    typeof candidateObj.bossName === 'string' && candidateObj.bossName.trim()
      ? candidateObj.bossName.trim()
      : undefined;
  const smwNodeId =
    typeof candidateObj.smwNodeId === 'string' && candidateObj.smwNodeId.trim()
      ? candidateObj.smwNodeId.trim()
      : undefined;
  const smwWorldName =
    typeof candidateObj.smwWorldName === 'string' && candidateObj.smwWorldName.trim()
      ? candidateObj.smwWorldName.trim()
      : undefined;
  const isFinalCastle =
    typeof candidateObj.isFinalCastle === 'boolean' ? candidateObj.isFinalCastle : undefined;
  const biomeLabel =
    typeof candidateObj.biomeLabel === 'string' && candidateObj.biomeLabel.trim()
      ? candidateObj.biomeLabel.trim()
      : 'FASE DO JOGADOR';

  const sourceLevelId =
    typeof candidateObj.id === 'string' && candidateObj.id.trim() ? candidateObj.id.trim() : undefined;
  const generatedLevelId = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const remappedPipeWarps =
    pipeWarps.length > 0
      ? pipeWarps.map(pw =>
          sourceLevelId && pw.toLevel === sourceLevelId
            ? { ...pw, toLevel: generatedLevelId }
            : pw
        )
      : undefined;

  const hexId =
    typeof candidateObj.hexId === 'string'
      ? normalizeHexLevelCode(candidateObj.hexId) || undefined
      : undefined;
  const entryType: LevelData['entryType'] =
    candidateObj.entryType === 'pipe' || candidateObj.entryType === 'normal'
      ? candidateObj.entryType
      : undefined;
  const entryPipeDir: LevelData['entryPipeDir'] =
    candidateObj.entryPipeDir === 'up' ||
    candidateObj.entryPipeDir === 'down' ||
    candidateObj.entryPipeDir === 'left' ||
    candidateObj.entryPipeDir === 'right'
      ? candidateObj.entryPipeDir
      : undefined;

  const enemySpeedMultiplier =
    typeof candidateObj.enemySpeedMultiplier === 'number' &&
    Number.isFinite(candidateObj.enemySpeedMultiplier)
      ? Math.max(0.5, Math.min(2.5, Number(candidateObj.enemySpeedMultiplier.toFixed(2))))
      : undefined;

  const entryConditions = normalizeEntryConditions(candidateObj.entryConditions);
  const secondaryEntrances = normalizeSecondaryEntrances(
    candidateObj.secondaryEntrances,
    width,
    height
  );
  const bgColorTop =
    typeof candidateObj.bgColorTop === 'string' &&
    /^#[0-9a-fA-F]{3,8}$/.test(candidateObj.bgColorTop.trim())
      ? candidateObj.bgColorTop.trim()
      : undefined;
  const autoScroll: AutoScrollMode | undefined =
    candidateObj.autoScroll === 'slow' ||
    candidateObj.autoScroll === 'medium' ||
    candidateObj.autoScroll === 'fast'
      ? candidateObj.autoScroll
      : undefined;
  const windMode: WindMode | undefined =
    candidateObj.windMode === 'left' || candidateObj.windMode === 'right'
      ? candidateObj.windMode
      : undefined;
  const bgParallaxMode: BgParallaxMode | undefined =
    candidateObj.bgParallaxMode === 'fixed' || candidateObj.bgParallaxMode === 'fast'
      ? candidateObj.bgParallaxMode
      : undefined;
  const isWaterLevel = candidateObj.isWaterLevel === true ? true : undefined;
  const noTimeLimit = candidateObj.noTimeLimit === true ? true : undefined;
  const entryFacing: 'left' | 'right' | undefined =
    candidateObj.entryFacing === 'left' || candidateObj.entryFacing === 'right'
      ? candidateObj.entryFacing
      : undefined;
  const slipperyFloor = candidateObj.slipperyFloor === true ? true : undefined;
  const darknessMode = candidateObj.darknessMode === true ? true : undefined;
  const customMidiBgm = sanitizeCustomMidiBgm(candidateObj.customMidiBgm);
  const cloudMidiTrackId =
    typeof candidateObj.cloudMidiTrackId === 'string' &&
    /^[a-zA-Z0-9_-]{1,128}$/.test(candidateObj.cloudMidiTrackId.trim())
      ? candidateObj.cloudMidiTrackId.trim()
      : undefined;
  const cloudMidiTrackName =
    cloudMidiTrackId &&
    typeof candidateObj.cloudMidiTrackName === 'string' &&
    candidateObj.cloudMidiTrackName.trim()
      ? candidateObj.cloudMidiTrackName.trim().slice(0, 64)
      : undefined;

  return stripNonSmwPowerUpBoxes(
    sanitizeCustomLevelEntities({
      id: generatedLevelId,
      name,
      theme,
      biomeLabel,
      width,
      height,
      tiles,
      enemies,
      coins,
      wCoins,
      yoshis: yoshis.length > 0 ? yoshis : undefined,
      carryables: carryables.length > 0 ? carryables : undefined,
      keyholes: keyholes.length > 0 ? keyholes : undefined,
      floatingPlatforms: floatingPlatforms.length > 0 ? floatingPlatforms : undefined,
      pipeWarps: remappedPipeWarps,
      secondaryEntrances,
      checkpoints,
      musicTrack,
      customMidiBgm,
      cloudMidiTrackId,
      cloudMidiTrackName,
      useBonusBackdrop,
      lowGravity,
      isWaterLevel,
      noTimeLimit,
      lockLeftScroll,
      autoScroll,
      windMode,
      slipperyFloor,
      darknessMode,
      hexId,
      entryType,
      entryPipeDir,
      entryFacing,
      enemySpeedMultiplier,
      entryConditions,
      dryFinishStartX,
      bossName,
      smwNodeId,
      smwWorldName,
      isFinalCastle,
      marioStart: { x: marioStartX, y: marioStartY },
      flagX,
      castleX,
      bgColor: rawBg,
      bgColorTop,
      bgParallaxMode,
      timeLimit: rawTime,
      isCustom: true,
    }).level
  );
}

export function bindMidiToStageJsonText(
  rawLevelJson: string,
  midiBuffer: ArrayBuffer | Uint8Array,
  midiFilename: string
): {
  level: LevelData;
  updatedJsonText: string;
  midi: CustomMidiBgm;
} {
  const level = parseImportedLevelFile(rawLevelJson);
  const midi = parseMidiFileToCustomBgm(midiBuffer, midiFilename);
  level.customMidiBgm = {
    ...midi,
    notes: midi.notes.map(n => ({ ...n })),
  };
  const updatedJsonText = serializeLevelToFileJson(level);
  return {
    level,
    updatedJsonText,
    midi,
  };
}

export interface WorldStageJsonDefaults {
  id: string;
  name: string;
  hexId?: string;
  smwNodeId?: string;
  smwWorldName?: string;
  biomeLabel?: string;
  isFinalCastle?: boolean;
  bossName?: string;
}

export function parseWorldStageFromJson(
  rawJsonData: unknown,
  defaults: WorldStageJsonDefaults
): LevelData {
  const rawJsonString =
    typeof rawJsonData === 'string' ? rawJsonData : JSON.stringify(rawJsonData);
  const parsed = parseImportedLevelFile(rawJsonString);
  const rootObj =
    rawJsonData && typeof rawJsonData === 'object'
      ? (rawJsonData as Record<string, unknown>)
      : {};
  const levelObj =
    'level' in rootObj && rootObj.level && typeof rootObj.level === 'object'
      ? (rootObj.level as Record<string, unknown>)
      : rootObj;
  const rawName =
    typeof levelObj.name === 'string' && levelObj.name.trim()
      ? levelObj.name.trim().toUpperCase().slice(0, 16)
      : defaults.name;
  const rawBiome =
    typeof levelObj.biomeLabel === 'string' && levelObj.biomeLabel.trim()
      ? levelObj.biomeLabel.trim()
      : defaults.biomeLabel || parsed.biomeLabel;
  const remappedPipeWarps = parsed.pipeWarps?.map(pw =>
    pw.toLevel === parsed.id ? { ...pw, toLevel: defaults.id } : pw
  );

  return {
    ...parsed,
    id: defaults.id,
    name: rawName,
    biomeLabel: rawBiome,
    hexId: parsed.hexId ?? defaults.hexId,
    pipeWarps: remappedPipeWarps,
    smwNodeId: defaults.smwNodeId ?? parsed.smwNodeId,
    smwWorldName: defaults.smwWorldName ?? parsed.smwWorldName,
    isFinalCastle: defaults.isFinalCastle ?? parsed.isFinalCastle ?? false,
    bossName: parsed.bossName ?? defaults.bossName,
    isCustom: false,
  };
}

export function hasValidStageGoal(level: LevelData): boolean {
  const hasGoalTile = level.tiles.some(row =>
    row.some(
      t =>
        t?.type === 'axe' ||
        t?.type === 'yellow_switch' ||
        t?.type === 'green_switch' ||
        t?.type === 'red_switch' ||
        t?.type === 'pink_switch' ||
        t?.type === 'blue_switch'
    )
  );
  if (hasGoalTile) return true;
  if ((level.keyholes?.length ?? 0) > 0) return true;
  if (level.flagX > 0 && level.flagX < level.width * 16) {
    const flagTx = Math.floor(level.flagX / 16);
    if (flagTx >= 0 && flagTx < level.width) {
      const hasPole = level.tiles.some(row => {
        const t = row[flagTx];
        return t?.type === 'pole' || t?.type === 'pole_top';
      });
      if (hasPole) return true;
    }
  }
  if ((level.pipeWarps || []).some(pw => pw.toLevel === KEY_CAVE_PIPE_TARGET || pw.type === 'door')) {
    return true;
  }
  return false;
}

export interface WorldModeReadinessReport {
  hasGoal: boolean;
  hasHex: boolean;
  hasBiomeLabel: boolean;
  hasNoDisallowedPowerUps: boolean;
  hasNoCastleYoshi: boolean;
  isReady: boolean;
  issues: string[];
}

export function inspectLevelForWorldMode(level: LevelData): WorldModeReadinessReport {
  const hasGoal = hasValidStageGoal(level);
  const cleanHex = (level.hexId || '').trim().toUpperCase();
  const hasHex = /^[0-9A-F]{3,6}$/.test(cleanHex);
  const hasBiomeLabel = Boolean(level.biomeLabel && level.biomeLabel.trim().length > 0);
  let hasDisallowedPowerUp = false;
  for (const row of level.tiles) {
    for (const tile of row) {
      if (!tile) continue;
      if (!isSmwExclamTileType(tile.type) && isPowerUpBoxContent(tile.content)) {
        hasDisallowedPowerUp = true;
        break;
      }
    }
    if (hasDisallowedPowerUp) break;
  }
  const hasNoDisallowedPowerUps = !hasDisallowedPowerUp;
  const hasNoCastleYoshi = !(isCastleStageForYoshi(level) && (level.yoshis?.length ?? 0) > 0);
  const issues: string[] = [];
  if (!hasGoal) issues.push('Adicione um Poste SMW, Machado, Fechadura ou Interruptor [!] para concluir a fase.');
  if (!hasHex) issues.push('Defina um código HEX de fase (ex: 0105 ou 0250) para vinculação no Modo World.');
  if (!hasNoDisallowedPowerUps) issues.push('Power-Ups só são liberados por blocos [!] no Modo World (serão filtrados automaticamente).');
  if (!hasNoCastleYoshi) issues.push('Yoshis não podem entrar em fases de Castelo.');
  return {
    hasGoal,
    hasHex,
    hasBiomeLabel,
    hasNoDisallowedPowerUps,
    hasNoCastleYoshi,
    isReady: hasGoal && hasHex && hasNoCastleYoshi,
    issues,
  };
}

function getExclamBlockContent(type: TileType): ItemContent {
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

interface BiomeStageHelpers {
  setTile: (tx: number, ty: number, type: TileType, content?: ItemContent, extra?: Partial<BlockTile>) => void;
  clearGround: (x1: number, x2: number, lava?: boolean) => void;
  fillGroundSpan: (x1: number, x2: number, top: TileType, sub: TileType, topRow?: number) => void;
  addRow: (x1: number, x2: number, y: number, type: TileType, content?: ItemContent) => void;
  addTurnRow: (x1: number, x2: number, y: number) => void;
  addCoinArc: (xStart: number, yBase: number, count: number, peakOffset?: number) => void;
  addMessage: (tx: number, ty: number, message: string) => void;
  finishGoal: (platformTile: TileType, topTile: TileType, subTile: TileType) => void;
}

function createBiomeStageBuilder(opts: {
  id: string;
  hexId: string;
  name: string;
  theme: LevelData['theme'];
  biomeLabel: string;
  width: number;
  timeLimit?: number;
  lowGravity?: boolean;
}): { level: LevelData } & BiomeStageHelpers {
  const level = createBlankCustomLevel(opts.name, opts.theme, opts.width, opts.id);
  level.isCustom = false;
  level.hexId = opts.hexId;
  level.biomeLabel = opts.biomeLabel;
  level.musicTrack = opts.theme;
  level.timeLimit = opts.timeLimit ?? 400;
  if (opts.lowGravity) {
    level.lowGravity = true;
  }
  level.floatingPlatforms = [];
  level.coins = [];
  level.wCoins = [];
  level.enemies = [];

  const setTile = (
    tx: number,
    ty: number,
    type: TileType,
    content: ItemContent = 'none',
    extra?: Partial<BlockTile>
  ) => {
    if (ty < 0 || ty >= level.height || tx < 0 || tx >= level.width) return;
    level.tiles[ty][tx] = {
      type,
      content,
      bumpOffset: 0,
      bumpVel: 0,
      ...(extra || {}),
    };
  };

  const clearGround = (x1: number, x2: number, lava = false) => {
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

  const fillGroundSpan = (
    x1: number,
    x2: number,
    top: TileType,
    sub: TileType,
    topRow = 13
  ) => {
    for (let x = Math.max(0, x1); x <= Math.min(level.width - 1, x2); x++) {
      setTile(x, topRow, top);
      for (let y = topRow + 1; y < level.height; y++) {
        setTile(x, y, sub);
      }
    }
  };

  const addRow = (x1: number, x2: number, y: number, type: TileType, content: ItemContent = 'none') => {
    for (let x = Math.max(0, x1); x <= Math.min(level.width - 1, x2); x++) {
      setTile(x, y, type, content);
    }
  };

  const addTurnRow = (x1: number, x2: number, y: number) => {
    addRow(x1, x2, y, 'turn_block', 'none');
  };

  const addCoinArc = (xStart: number, yBase: number, count: number, peakOffset = 2) => {
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0.5;
      const arc = Math.round(Math.sin(t * Math.PI) * peakOffset);
      level.coins.push({ x: (xStart + i) * 16 + 4, y: (yBase - arc) * 16 });
    }
  };

  const addMessage = (tx: number, ty: number, message: string) => {
    const clean = sanitizeMessageBlockText(message);
    setTile(tx, ty, 'message_block', 'none', { message: clean });
  };

  const finishGoal = (platformTile: TileType, topTile: TileType, subTile: TileType) => {
    const endStart = level.width - 22;
    fillGroundSpan(endStart, level.width - 1, topTile, subTile, 13);
    // Staircase up to goal run-up
    for (let s = 1; s <= 4; s++) {
      const sx = level.width - 20 + s;
      for (let sy = 13 - s; sy <= 12; sy++) {
        setTile(sx, sy, platformTile);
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
    // Decorative mini-castle
    const cLeft = level.width - 8;
    for (let cx = cLeft; cx <= cLeft + 4; cx++) {
      for (let cy = 8; cy <= 12; cy++) {
        setTile(cx, cy, 'castle_brick');
      }
    }
    setTile(cLeft, 7, 'castle_crenel');
    setTile(cLeft + 2, 7, 'castle_crenel');
    setTile(cLeft + 4, 7, 'castle_crenel');
  };

  return {
    level,
    setTile,
    clearGround,
    fillGroundSpan,
    addRow,
    addTurnRow,
    addCoinArc,
    addMessage,
    finishGoal,
  };
}

function extendBiomeHorizon(
  b: { level: LevelData } & BiomeStageHelpers,
  cfg: {
    topTile: TileType;
    subTile: TileType;
    platTile: TileType;
    bridgeTile: TileType;
    accentTile: TileType;
    exclams: TileType[];
    enemies: EnemyType[];
    airEnemies: EnemyType[];
    lavaPits?: boolean;
    skyIslands?: boolean;
    phaseOffset: number;
    hasBoomBoom?: boolean;
    hasBowserJr?: boolean;
  }
) {
  const { level, setTile, clearGround, fillGroundSpan, addRow, addTurnRow, addCoinArc } = b;
  const startExt = 154;
  const endReserved = 24;
  const sectors = 18;
  const usable = level.width - startExt - endReserved;
  const span = Math.floor(usable / sectors);

  const enemyHeightOffset = (t: EnemyType): number => {
    if (t === 'pokey') return 32;
    if (
      t === 'rex' ||
      t === 'koopa' ||
      t === 'red_koopa' ||
      t === 'dry_bones' ||
      t === 'hammer_bro' ||
      t === 'chargin_chuck' ||
      t === 'lakitu' ||
      t === 'magikoopa' ||
      t === 'boom_boom' ||
      t === 'koopatrol' ||
      t === 'fire_bro' ||
      t === 'boomerang_bro' ||
      t === 'sumo_bro' ||
      t === 'bowser_jr'
    ) {
      return 24;
    }
    if (t === 'chain_chomp') return 20;
    return 16;
  };

  for (let i = 0; i < sectors; i++) {
    const sx = startExt + i * span;
    const ex = i === sectors - 1 ? level.width - endReserved - 1 : sx + span - 1;
    const mid = Math.floor((sx + ex) / 2);
    const kind = (i * 3 + cfg.phaseOffset) % 6;
    const exc = cfg.exclams[i % cfg.exclams.length];

    if (cfg.skyIslands) {
      clearGround(sx, ex, false);
      if (kind === 0) {
        addRow(sx + 2, sx + 9, 11, cfg.topTile);
        addRow(sx + 12, sx + 17, 8, 'note_block');
        addRow(sx + 20, ex - 2, 10, cfg.platTile);
      } else if (kind === 1) {
        addTurnRow(sx + 3, sx + 11, 9);
        addRow(sx + 14, sx + 22, 6, cfg.topTile);
        addRow(sx + 24, ex - 2, 11, cfg.platTile);
      } else if (kind === 2) {
        addRow(sx + 2, sx + 8, 10, cfg.topTile);
        if ((level.floatingPlatforms?.length ?? 0) < 30) {
          level.floatingPlatforms!.push({
            x: (sx + 11) * 16,
            y: 9 * 16,
            width: 48,
            axis: 'horizontal',
            range: 48,
            speed: 0.043,
          });
        }
        addRow(sx + 20, ex - 2, 9, cfg.topTile);
      } else if (kind === 3) {
        addRow(sx + 2, sx + 6, 12, 'note_block');
        addRow(sx + 9, sx + 18, 7, cfg.platTile);
        addRow(sx + 21, ex - 2, 11, cfg.topTile);
      } else if (kind === 4) {
        fillGroundSpan(sx + 3, sx + 13, cfg.topTile, cfg.subTile, 12);
        addTurnRow(sx + 16, sx + 23, 8);
        addRow(sx + 25, ex - 2, 10, cfg.topTile);
      } else {
        addRow(sx + 2, sx + 10, 9, cfg.topTile);
        addRow(sx + 13, sx + 16, 6, 'note_block');
        if ((level.floatingPlatforms?.length ?? 0) < 30) {
          level.floatingPlatforms!.push({
            x: (sx + 19) * 16,
            y: 10 * 16,
            width: 48,
            axis: 'vertical',
            range: 42,
            speed: 0.038,
          });
        }
        addRow(sx + 25, ex - 2, 11, cfg.topTile);
      }
      if (i % 2 === 0) setTile(mid, 4, exc, getExclamBlockContent(exc));
      if (i % 3 === 0) addCoinArc(sx + 4, 5, 5, 1);

      const gEnemy = cfg.enemies[(i + cfg.phaseOffset) % cfg.enemies.length];
      const topTarget = kind === 1 ? 6 : 10;
      level.enemies.push({
        type: gEnemy,
        x: (sx + 22) * 16,
        y: topTarget * 16 - enemyHeightOffset(gEnemy),
        facing: 'left',
      });
      if (i % 2 === 0) {
        const aEnemy = cfg.airEnemies[(i + cfg.phaseOffset) % cfg.airEnemies.length];
        level.enemies.push({ type: aEnemy, x: mid * 16, y: 5 * 16, facing: 'left' });
      }
      continue;
    }

    // Grounded biomes: keep base floor with varied gaps, pyramids, bridges, pipes, canopies, plateaus
    fillGroundSpan(sx, ex, cfg.topTile, cfg.subTile, 13);
    if (kind === 0) {
      // Stepped pyramid / high plateau
      fillGroundSpan(sx + 3, sx + 14, cfg.topTile, cfg.subTile, 11);
      addRow(sx + 6, sx + 11, 8, cfg.platTile);
      clearGround(sx + 16, sx + 20, cfg.lavaPits);
      addRow(sx + 17, sx + 19, 10, cfg.bridgeTile);
      addTurnRow(sx + 22, ex - 3, 9);
    } else if (kind === 1) {
      // Pipe garden & elevated catwalk
      placePipe(level.tiles, sx + 5, 12, 2 + (i % 2));
      addRow(sx + 9, sx + 18, 8, cfg.platTile);
      placePipe(level.tiles, sx + 21, 12, 3);
    } else if (kind === 2) {
      // Gorge with bridge + moving platform
      clearGround(sx + 4, ex - 4, cfg.lavaPits);
      addRow(sx + 4, sx + 11, 11, cfg.bridgeTile);
      if ((level.floatingPlatforms?.length ?? 0) < 30) {
        level.floatingPlatforms!.push({
          x: (sx + 14) * 16,
          y: 10 * 16,
          width: 48,
          axis: i % 2 === 0 ? 'horizontal' : 'vertical',
          range: 44,
          speed: 0.04,
        });
      }
      addRow(sx + 22, ex - 4, 10, cfg.bridgeTile);
    } else if (kind === 3) {
      // Dual route pillars / canopy
      for (let px = sx + 5; px <= ex - 5; px += 9) {
        for (let py = 8; py <= 12; py++) setTile(px, py, cfg.accentTile);
        addRow(px - 2, px + 2, 7, cfg.platTile);
      }
    } else if (kind === 4) {
      // Turn-block gauntlet with note block
      clearGround(sx + 7, sx + 14, cfg.lavaPits);
      addTurnRow(sx + 7, sx + 14, 10);
      addRow(sx + 16, sx + 19, 9, 'note_block');
      fillGroundSpan(sx + 21, ex - 2, cfg.topTile, cfg.subTile, 11);
    } else {
      // Citadel terrace
      addRow(sx + 4, sx + 12, 9, cfg.platTile);
      setTile(sx + 8, 9, 'question', 'coin');
      addRow(sx + 15, ex - 4, 7, cfg.accentTile);
    }

    if (i % 2 === 1) {
      setTile(mid, 4, exc, getExclamBlockContent(exc));
    }
    if (i % 3 === 1) {
      addCoinArc(sx + 6, 6, 5, 1);
    }

    const e1 = cfg.enemies[(i * 2 + cfg.phaseOffset) % cfg.enemies.length];
    const e2 = cfg.enemies[(i * 2 + 1 + cfg.phaseOffset) % cfg.enemies.length];
    if (kind !== 2) {
      const y1 = kind === 0 ? 11 : kind === 5 ? 9 : 13;
      level.enemies.push({ type: e1, x: (sx + 8) * 16, y: y1 * 16 - enemyHeightOffset(e1), facing: 'left' });
      const y2 = kind === 4 ? 11 : 13;
      level.enemies.push({ type: e2, x: (ex - 5) * 16, y: y2 * 16 - enemyHeightOffset(e2), facing: 'left' });
    } else {
      const a1 = cfg.airEnemies[(i + cfg.phaseOffset) % cfg.airEnemies.length];
      level.enemies.push({ type: a1, x: mid * 16, y: 6 * 16, facing: 'left' });
    }
  }

  // Optional elite guardians near the final gauntlet
  if (cfg.hasBoomBoom) {
    const bx = level.width - 54;
    if (cfg.skyIslands) addRow(bx - 5, bx + 5, 11, cfg.topTile);
    else fillGroundSpan(bx - 5, bx + 5, cfg.topTile, cfg.subTile, 13);
    const groundY = cfg.skyIslands ? 11 : 13;
    level.enemies.push({ type: 'boom_boom', x: bx * 16, y: groundY * 16 - 24, facing: 'left' });
  }
  if (cfg.hasBowserJr) {
    const jx = level.width - 36;
    if (cfg.skyIslands) addRow(jx - 5, jx + 5, 11, cfg.topTile);
    else fillGroundSpan(jx - 5, jx + 5, cfg.topTile, cfg.subTile, 13);
    const groundY = cfg.skyIslands ? 11 : 13;
    level.enemies.push({ type: 'bowser_jr', x: jx * 16, y: groundY * 16 - 24, facing: 'left' });
  }

  // 3 evenly spaced checkpoints + 4 W-Coins across 720 tiles
  const cpXs = [185, 385, 565];
  level.checkpoints = cpXs.map(cpTx => {
    if (cfg.skyIslands) addRow(cpTx - 3, cpTx + 3, 12, cfg.topTile);
    else fillGroundSpan(cpTx - 2, cpTx + 3, cfg.topTile, cfg.subTile, 13);
    const ry = cfg.skyIslands ? 11 : 12;
    return { x: cpTx * 16, respawnPos: { x: cpTx * 16, y: ry * 16 }, visible: true };
  });

  level.wCoins = [
    { x: 94 * 16 + 2, y: 3 * 16 },
    { x: 265 * 16 + 2, y: 4 * 16 },
    { x: 460 * 16 + 2, y: 4 * 16 },
    { x: 640 * 16 + 2, y: 4 * 16 },
  ];
}

export function createWorldDesertStage(): LevelData {
  // Hex 0115 · Mundo 2-1: Dunas de Chronus (720 colunas / 45 telas)
  const b = createBiomeStageBuilder({
    id: 'world-desert',
    hexId: '0115',
    name: 'DESERTO DOURADO',
    theme: 'desert',
    biomeLabel: 'DUNAS DE CHRONUS · PIRAMIDES & ARENITO (45 TELAS)',
    width: EDITOR_MAX_LEVEL_WIDTH,
    timeLimit: 840,
  });
  const { level, setTile, clearGround, fillGroundSpan, addRow, addTurnRow, addCoinArc, addMessage, finishGoal } = b;

  fillGroundSpan(0, 155, 'sand_ground', 'sandstone_brick', 13);
  addMessage(8, 9, 'Dunas de Chronus (45 telas)! Enfrete Pokeys, Chain Chomps e Fire Bros pelas piramides!');

  // Piramide 1 (16..28)
  fillGroundSpan(16, 28, 'sand_ground', 'sandstone_brick', 11);
  fillGroundSpan(19, 25, 'sand_ground', 'sandstone_brick', 9);
  fillGroundSpan(21, 23, 'sand_ground', 'sandstone_brick', 7);
  setTile(22, 4, 'exclam_yellow', getExclamBlockContent('exclam_yellow'));
  addCoinArc(19, 6, 7, 1);

  clearGround(32, 42);
  addTurnRow(34, 38, 10);
  level.floatingPlatforms!.push({ x: 39 * 16, y: 11 * 16, width: 48, axis: 'horizontal', range: 40, speed: 0.038 });

  placePipe(level.tiles, 48, 12, 2);
  placePipe(level.tiles, 58, 12, 3);
  addRow(51, 55, 8, 'sandstone_brick');
  setTile(53, 8, 'question', 'coin');
  placePipe(level.tiles, 68, 12, 4);
  addCoinArc(60, 7, 6, 2);

  fillGroundSpan(84, 104, 'sand_ground', 'sandstone_brick', 11);
  addRow(88, 100, 8, 'sandstone_brick');
  setTile(94, 5, 'exclam_green', getExclamBlockContent('exclam_green'));
  setTile(90, 8, 'question', 'coin');
  setTile(98, 8, 'question', 'coin');

  clearGround(112, 125);
  addRow(113, 114, 10, 'note_block', 'none');
  addRow(117, 120, 8, 'sandstone_brick');
  level.floatingPlatforms!.push({ x: 122 * 16, y: 9 * 16, width: 48, axis: 'vertical', range: 44, speed: 0.035 });

  fillGroundSpan(132, 146, 'sand_ground', 'sandstone_brick', 10);
  addTurnRow(135, 139, 7);

  level.enemies = [
    { type: 'pokey', x: 17 * 16, y: 11 * 16 - 32 },
    { type: 'shy_guy', x: 26 * 16, y: 11 * 16 - 16 },
    { type: 'galoomba', x: 52 * 16, y: 13 * 16 - 16 },
    { type: 'chain_chomp', x: 63 * 16, y: 13 * 16 - 20 },
    { type: 'fire_bro', x: 92 * 16, y: 11 * 16 - 24 },
    { type: 'pokey', x: 100 * 16, y: 11 * 16 - 32 },
    { type: 'bob_omb', x: 134 * 16, y: 10 * 16 - 16 },
    { type: 'spiny', x: 146 * 16, y: 13 * 16 - 16 },
  ];

  extendBiomeHorizon(b, {
    topTile: 'sand_ground',
    subTile: 'sandstone_brick',
    platTile: 'sandstone_brick',
    bridgeTile: 'wood_plank',
    accentTile: 'hard_block',
    exclams: ['exclam_yellow', 'exclam_green'],
    enemies: ['pokey', 'shy_guy', 'galoomba', 'chain_chomp', 'fire_bro', 'bob_omb', 'monty_mole', 'spiny'],
    airEnemies: ['lakitu', 'para_goomba', 'paratroopa'],
    phaseOffset: 0,
    hasBoomBoom: true,
  });

  finishGoal('sandstone_brick', 'sand_ground', 'sandstone_brick');
  return level;
}

export function createWorldSnowStage(): LevelData {
  // Hex 0116 · Submundo S5-1: Trilha Glacial (720 colunas / 45 telas)
  const b = createBiomeStageBuilder({
    id: 'world-snow',
    hexId: '0116',
    name: 'GELEIRA ALVA',
    theme: 'snow',
    biomeLabel: 'TRILHA GLACIAL · NEVE & GELO (45 TELAS)',
    width: EDITOR_MAX_LEVEL_WIDTH,
    timeLimit: 840,
  });
  const { level, setTile, clearGround, fillGroundSpan, addRow, addTurnRow, addCoinArc, addMessage, finishGoal } = b;

  fillGroundSpan(0, 155, 'snow_ground', 'ice_block', 13);
  addMessage(7, 9, 'Geleira Alva (45 telas)! Cuidado com Sumo Bros, Spike Tops e abismos de gelo!');

  addRow(16, 28, 13, 'ice_block');
  addRow(20, 24, 9, 'ice_block');
  setTile(22, 6, 'exclam_pink', getExclamBlockContent('exclam_pink'));
  addCoinArc(18, 7, 8, 1);

  clearGround(33, 51);
  fillGroundSpan(36, 39, 'ice_block', 'ice_block', 12);
  addRow(42, 45, 10, 'snow_ground');
  addTurnRow(47, 50, 9);

  fillGroundSpan(56, 74, 'snow_ground', 'ice_block', 10);
  fillGroundSpan(61, 69, 'snow_ground', 'ice_block', 8);
  setTile(65, 5, 'question', 'coin');
  addRow(63, 67, 5, 'ice_block');
  placePipe(level.tiles, 77, 12, 3);

  clearGround(90, 114);
  level.floatingPlatforms!.push(
    { x: 92 * 16, y: 11 * 16, width: 48, axis: 'vertical', range: 48, speed: 0.032 },
    { x: 99 * 16, y: 9 * 16, width: 48, axis: 'horizontal', range: 48, speed: 0.042 },
    { x: 108 * 16, y: 10 * 16, width: 48, axis: 'vertical', range: 44, speed: 0.037 }
  );
  setTile(102, 5, 'exclam_blue', getExclamBlockContent('exclam_blue'));

  addRow(120, 148, 13, 'ice_block');
  addTurnRow(126, 134, 9);
  addRow(140, 145, 9, 'snow_ground');

  level.enemies = [
    { type: 'galoomba', x: 19 * 16, y: 13 * 16 - 16 },
    { type: 'para_goomba', x: 43 * 16, y: 7 * 16 },
    { type: 'sumo_bro', x: 64 * 16, y: 8 * 16 - 24 },
    { type: 'spike_top', x: 72 * 16, y: 10 * 16 - 16 },
    { type: 'chargin_chuck', x: 126 * 16, y: 13 * 16 - 24 },
    { type: 'shy_guy', x: 136 * 16, y: 13 * 16 - 16 },
    { type: 'koopatrol', x: 149 * 16, y: 13 * 16 - 24 },
  ];

  extendBiomeHorizon(b, {
    topTile: 'snow_ground',
    subTile: 'ice_block',
    platTile: 'ice_block',
    bridgeTile: 'wood_plank',
    accentTile: 'snow_ground',
    exclams: ['exclam_pink', 'exclam_blue'],
    enemies: ['galoomba', 'spike_top', 'sumo_bro', 'shy_guy', 'boomerang_bro', 'koopatrol', 'chain_chomp', 'buzzy_beetle'],
    airEnemies: ['para_goomba', 'fuzzy', 'paratroopa'],
    phaseOffset: 1,
    hasBoomBoom: true,
  });

  finishGoal('ice_block', 'snow_ground', 'ice_block');
  return level;
}

export function createWorldSkyStage(): LevelData {
  // Hex 0117 · Mundo 5-1: Mirante das Nuvens (720 colunas / 45 telas)
  const b = createBiomeStageBuilder({
    id: 'world-sky',
    hexId: '0117',
    name: 'NUVENS NOTA',
    theme: 'sky',
    biomeLabel: 'MIRANTE DAS NUVENS · GRAVIDADE SUAVE (45 TELAS)',
    width: EDITOR_MAX_LEVEL_WIDTH,
    timeLimit: 840,
    lowGravity: true,
  });
  const { level, setTile, clearGround, fillGroundSpan, addRow, addTurnRow, addCoinArc, addMessage, finishGoal } = b;

  fillGroundSpan(0, 16, 'cloud_block', 'cloud_block', 13);
  addMessage(8, 9, 'Reino das Nuvens (45 telas)! Gravidade suave ativa com Para-Goombas e Lakitus!');

  clearGround(17, 158);
  addRow(19, 25, 11, 'cloud_block');
  setTile(22, 11, 'note_block', 'coin', { coinsLeft: 4 });
  addRow(28, 34, 8, 'cloud_block');
  setTile(31, 5, 'exclam_pink', getExclamBlockContent('exclam_pink'));
  addCoinArc(28, 5, 6, 2);

  addRow(38, 43, 10, 'note_block');
  addTurnRow(46, 53, 8);
  addRow(56, 62, 11, 'cloud_block');
  level.floatingPlatforms!.push(
    { x: 65 * 16, y: 10 * 16, width: 48, axis: 'horizontal', range: 52, speed: 0.04 },
    { x: 74 * 16, y: 8 * 16, width: 48, axis: 'vertical', range: 44, speed: 0.035 }
  );

  fillGroundSpan(80, 93, 'cloud_block', 'cloud_block', 12);
  addRow(84, 89, 8, 'note_block');
  addRow(96, 105, 11, 'cloud_block');
  addRow(99, 108, 6, 'note_block');
  setTile(103, 3, 'exclam_blue', getExclamBlockContent('exclam_blue'));

  addTurnRow(119, 128, 8);
  addRow(131, 140, 10, 'cloud_block');
  addRow(143, 148, 7, 'note_block');
  addRow(151, 157, 11, 'cloud_block');

  level.enemies = [
    { type: 'para_goomba', x: 24 * 16, y: 7 * 16 },
    { type: 'shy_guy', x: 40 * 16, y: 10 * 16 - 16 },
    { type: 'lakitu', x: 59 * 16, y: 4 * 16 },
    { type: 'boomerang_bro', x: 88 * 16, y: 12 * 16 - 24 },
    { type: 'fuzzy', x: 102 * 16, y: 5 * 16 },
    { type: 'sumo_bro', x: 135 * 16, y: 10 * 16 - 24 },
    { type: 'para_goomba', x: 154 * 16, y: 8 * 16 },
  ];

  extendBiomeHorizon(b, {
    topTile: 'cloud_block',
    subTile: 'cloud_block',
    platTile: 'note_block',
    bridgeTile: 'cloud_block',
    accentTile: 'cloud_block',
    exclams: ['exclam_pink', 'exclam_blue'],
    enemies: ['shy_guy', 'boomerang_bro', 'sumo_bro', 'magikoopa', 'fire_bro', 'galoomba'],
    airEnemies: ['para_goomba', 'lakitu', 'fuzzy', 'paratroopa'],
    skyIslands: true,
    phaseOffset: 2,
    hasBoomBoom: true,
  });

  finishGoal('cloud_block', 'cloud_block', 'cloud_block');
  return level;
}

export function createWorldForestStage(): LevelData {
  // Hex 0118 · Mundo 4-1: Vale Verdejante (720 colunas / 45 telas)
  const b = createBiomeStageBuilder({
    id: 'world-forest',
    hexId: '0118',
    name: 'BOSQUE VERDE',
    theme: 'forest',
    biomeLabel: 'VALE VERDEJANTE · COPAS & MUSGO (45 TELAS)',
    width: EDITOR_MAX_LEVEL_WIDTH,
    timeLimit: 840,
  });
  const { level, setTile, clearGround, fillGroundSpan, addRow, addTurnRow, addCoinArc, addMessage, finishGoal } = b;

  fillGroundSpan(0, 155, 'grass_ground', 'dirt', 13);
  addMessage(7, 9, 'Vale Verdejante (45 telas)! Wigglers, Galoombas e Boomerang Bros patrulham as copas!');

  for (let y = 8; y <= 12; y++) {
    setTile(18, y, 'moss_stone');
    setTile(19, y, 'moss_stone');
  }
  addRow(15, 25, 7, 'wood_plank');
  addRow(28, 36, 5, 'wood_plank');
  setTile(32, 2, 'exclam_red', getExclamBlockContent('exclam_red'));
  addCoinArc(29, 3, 7, 1);

  clearGround(43, 55);
  addRow(43, 47, 11, 'wood_plank');
  addTurnRow(49, 53, 10);
  level.floatingPlatforms!.push({ x: 54 * 16, y: 11 * 16, width: 48, axis: 'vertical', range: 36, speed: 0.032 });

  placePipe(level.tiles, 63, 12, 3);
  fillGroundSpan(68, 79, 'grass_ground', 'dirt', 11);
  placePipe(level.tiles, 73, 10, 2);

  for (let x = 92; x <= 128; x += 12) {
    for (let y = 7; y <= 12; y++) setTile(x, y, 'moss_stone');
    addRow(x - 4, x + 4, 6, 'wood_plank');
  }
  setTile(104, 3, 'exclam_pink', getExclamBlockContent('exclam_pink'));
  setTile(116, 9, 'question', 'coin');
  addTurnRow(124, 130, 9);
  clearGround(134, 144);
  addRow(136, 142, 10, 'bridge');

  level.enemies = [
    { type: 'galoomba', x: 22 * 16, y: 13 * 16 - 16 },
    { type: 'wiggler', x: 34 * 16, y: 13 * 16 - 16 },
    { type: 'shy_guy', x: 70 * 16, y: 11 * 16 - 16 },
    { type: 'boomerang_bro', x: 96 * 16, y: 13 * 16 - 24 },
    { type: 'chain_chomp', x: 110 * 16, y: 13 * 16 - 20 },
    { type: 'para_goomba', x: 120 * 16, y: 4 * 16 },
    { type: 'wiggler', x: 147 * 16, y: 13 * 16 - 16 },
  ];

  extendBiomeHorizon(b, {
    topTile: 'grass_ground',
    subTile: 'dirt',
    platTile: 'wood_plank',
    bridgeTile: 'bridge',
    accentTile: 'moss_stone',
    exclams: ['exclam_red', 'exclam_pink'],
    enemies: ['wiggler', 'galoomba', 'shy_guy', 'boomerang_bro', 'chain_chomp', 'rex', 'monty_mole'],
    airEnemies: ['para_goomba', 'lakitu', 'fuzzy'],
    phaseOffset: 3,
  });

  finishGoal('wood_plank', 'grass_ground', 'dirt');
  return level;
}

export function createWorldVolcanoStage(): LevelData {
  // Hex 0119 · Mundo 7-1: Muralha de Magma (720 colunas / 45 telas)
  const b = createBiomeStageBuilder({
    id: 'world-volcano',
    hexId: '0119',
    name: 'CRATERA VULCAO',
    theme: 'volcano',
    biomeLabel: 'MURALHA DE MAGMA · OBSIDIANA & LAVA (45 TELAS)',
    width: EDITOR_MAX_LEVEL_WIDTH,
    timeLimit: 900,
  });
  const { level, setTile, clearGround, fillGroundSpan, addRow, addTurnRow, addCoinArc, addMessage, finishGoal } = b;

  fillGroundSpan(0, 155, 'obsidian_brick', 'obsidian_brick', 13);
  addMessage(7, 9, 'Mundo 7: Império Vulcânico (45 telas)! Koopatrols, Fire Bros e Bowser Jr. guardam a cratera!');

  fillGroundSpan(14, 21, 'obsidian_brick', 'obsidian_brick', 11);
  clearGround(22, 40, true);
  addRow(24, 30, 11, 'bridge');
  addTurnRow(33, 38, 9);
  setTile(27, 7, 'exclam_red', getExclamBlockContent('exclam_red'));

  fillGroundSpan(42, 74, 'obsidian_brick', 'obsidian_brick', 12);
  addRow(48, 58, 7, 'obsidian_brick');
  setTile(54, 4, 'exclam_yellow', getExclamBlockContent('exclam_yellow'));
  clearGround(60, 68, true);
  addRow(61, 67, 10, 'bridge');

  clearGround(88, 130, true);
  addRow(90, 94, 11, 'obsidian_brick');
  setTile(95, 9, 'exclam_green', getExclamBlockContent('exclam_green'));
  setTile(97, 9, 'exclam_pink', getExclamBlockContent('exclam_pink'));
  level.floatingPlatforms!.push(
    { x: 99 * 16, y: 10 * 16, width: 48, axis: 'horizontal', range: 56, speed: 0.046 },
    { x: 110 * 16, y: 9 * 16, width: 48, axis: 'vertical', range: 44, speed: 0.04 },
    { x: 120 * 16, y: 10 * 16, width: 48, axis: 'horizontal', range: 52, speed: 0.048 }
  );
  addRow(114, 118, 7, 'bridge');
  addCoinArc(113, 5, 7, 1);

  fillGroundSpan(131, 149, 'obsidian_brick', 'obsidian_brick', 12);
  setTile(140, 8, 'exclam_blue', getExclamBlockContent('exclam_blue'));

  level.enemies = [
    { type: 'koopatrol', x: 18 * 16, y: 11 * 16 - 24 },
    { type: 'lava_bubble', x: 26 * 16, y: 12 * 16 },
    { type: 'spike_top', x: 46 * 16, y: 12 * 16 - 16 },
    { type: 'thwomp', x: 53 * 16, y: 5 * 16 },
    { type: 'lava_bubble', x: 64 * 16, y: 12 * 16 },
    { type: 'fire_bro', x: 92 * 16, y: 11 * 16 - 24 },
    { type: 'chain_chomp', x: 138 * 16, y: 12 * 16 - 20 },
    { type: 'sumo_bro', x: 145 * 16, y: 12 * 16 - 24 },
  ];

  extendBiomeHorizon(b, {
    topTile: 'obsidian_brick',
    subTile: 'obsidian_brick',
    platTile: 'moss_stone',
    bridgeTile: 'bridge',
    accentTile: 'hard_block',
    exclams: ['exclam_red', 'exclam_yellow', 'exclam_green', 'exclam_pink', 'exclam_blue'],
    enemies: ['koopatrol', 'fire_bro', 'sumo_bro', 'bob_omb', 'chain_chomp', 'spike_top', 'magikoopa', 'dry_bones'],
    airEnemies: ['lava_bubble', 'thwomp', 'fuzzy'],
    lavaPits: true,
    phaseOffset: 4,
    hasBoomBoom: true,
    hasBowserJr: true,
  });

  finishGoal('moss_stone', 'obsidian_brick', 'obsidian_brick');
  return level;
}

export function createWorldNightStage(): LevelData {
  // Hex 011A · Vale Noturno (720 colunas / 45 telas)
  const b = createBiomeStageBuilder({
    id: 'world-night',
    hexId: '011A',
    name: 'VALE NOTURNO',
    theme: 'night',
    biomeLabel: 'PLANICIE NOTURNA · AQUEDUTOS & LUAR (45 TELAS)',
    width: EDITOR_MAX_LEVEL_WIDTH,
    timeLimit: 840,
  });
  const { level, setTile, clearGround, fillGroundSpan, addRow, addTurnRow, addCoinArc, addMessage, finishGoal } = b;

  fillGroundSpan(0, 155, 'grass_ground', 'dirt', 13);
  addMessage(7, 9, 'Vale Noturno (45 telas)! Swoops, Magikoopas e Fuzzys dominam os aquedutos sob o luar.');

  addRow(18, 38, 8, 'hard_block');
  for (let px = 18; px <= 38; px += 10) {
    for (let py = 9; py <= 12; py++) setTile(px, py, 'hard_block');
  }
  setTile(28, 5, 'exclam_green', getExclamBlockContent('exclam_green'));
  addCoinArc(22, 6, 6, 1);

  clearGround(44, 58);
  addRow(46, 48, 10, 'note_block');
  addTurnRow(51, 56, 9);

  fillGroundSpan(80, 96, 'grass_ground', 'dirt', 11);
  addRow(84, 92, 7, 'note_block');
  setTile(88, 4, 'exclam_blue', getExclamBlockContent('exclam_blue'));

  clearGround(100, 118);
  level.floatingPlatforms!.push(
    { x: 102 * 16, y: 10 * 16, width: 48, axis: 'horizontal', range: 52, speed: 0.042 },
    { x: 112 * 16, y: 8 * 16, width: 48, axis: 'vertical', range: 40, speed: 0.038 }
  );

  addRow(124, 144, 9, 'hard_block');

  level.enemies = [
    { type: 'spike_top', x: 23 * 16, y: 13 * 16 - 16 },
    { type: 'magikoopa', x: 33 * 16, y: 8 * 16 - 24 },
    { type: 'swoop', x: 65 * 16, y: 4 * 16 },
    { type: 'boomerang_bro', x: 86 * 16, y: 11 * 16 - 24 },
    { type: 'shy_guy', x: 94 * 16, y: 11 * 16 - 16 },
    { type: 'chain_chomp', x: 128 * 16, y: 13 * 16 - 20 },
    { type: 'fuzzy', x: 140 * 16, y: 6 * 16 },
  ];

  extendBiomeHorizon(b, {
    topTile: 'grass_ground',
    subTile: 'dirt',
    platTile: 'hard_block',
    bridgeTile: 'wood_plank',
    accentTile: 'brick',
    exclams: ['exclam_green', 'exclam_blue'],
    enemies: ['spike_top', 'shy_guy', 'magikoopa', 'boomerang_bro', 'chain_chomp', 'bob_omb', 'buzzy_beetle'],
    airEnemies: ['fuzzy', 'swoop', 'thwomp'],
    phaseOffset: 5,
    hasBoomBoom: true,
  });

  finishGoal('hard_block', 'grass_ground', 'dirt');
  return level;
}

export function createWorldSunsetStage(): LevelData {
  // Hex 011B · Colina Crepúsculo (720 colunas / 45 telas)
  const b = createBiomeStageBuilder({
    id: 'world-sunset',
    hexId: '011B',
    name: 'COLINA CREPUSCULO',
    theme: 'sunset',
    biomeLabel: 'POR DO SOL · PONTES SUSPENSAS & MESAS (45 TELAS)',
    width: EDITOR_MAX_LEVEL_WIDTH,
    timeLimit: 840,
  });
  const { level, setTile, clearGround, fillGroundSpan, addRow, addTurnRow, addCoinArc, addMessage, finishGoal } = b;

  fillGroundSpan(0, 155, 'grass_ground', 'dirt', 13);
  addMessage(7, 9, 'Colina Crepúsculo (45 telas)! Pokeys, Fire Bros e Wigglers cruzam as grandes pontes!');

  clearGround(18, 35);
  addRow(18, 35, 11, 'bridge');
  addRow(24, 29, 7, 'wood_plank');
  setTile(26, 4, 'exclam_red', getExclamBlockContent('exclam_red'));

  fillGroundSpan(42, 54, 'grass_ground', 'dirt', 10);
  placePipe(level.tiles, 47, 9, 2);
  fillGroundSpan(58, 68, 'grass_ground', 'dirt', 8);
  addCoinArc(59, 5, 7, 1);

  clearGround(84, 112);
  addRow(84, 92, 10, 'bridge');
  addTurnRow(94, 99, 9);
  level.floatingPlatforms!.push({ x: 102 * 16, y: 9 * 16, width: 56, axis: 'horizontal', range: 52, speed: 0.043 });
  setTile(96, 5, 'exclam_pink', getExclamBlockContent('exclam_pink'));

  fillGroundSpan(120, 136, 'grass_ground', 'dirt', 11);
  addRow(124, 130, 7, 'brick', 'coin');
  addRow(138, 145, 9, 'wood_plank');

  level.enemies = [
    { type: 'galoomba', x: 22 * 16, y: 11 * 16 - 16 },
    { type: 'para_goomba', x: 31 * 16, y: 7 * 16 },
    { type: 'pokey', x: 50 * 16, y: 10 * 16 - 32 },
    { type: 'fire_bro', x: 88 * 16, y: 10 * 16 - 24 },
    { type: 'wiggler', x: 123 * 16, y: 11 * 16 - 16 },
    { type: 'boomerang_bro', x: 131 * 16, y: 11 * 16 - 24 },
    { type: 'lakitu', x: 142 * 16, y: 5 * 16 },
  ];

  extendBiomeHorizon(b, {
    topTile: 'grass_ground',
    subTile: 'dirt',
    platTile: 'wood_plank',
    bridgeTile: 'bridge',
    accentTile: 'brick',
    exclams: ['exclam_red', 'exclam_pink'],
    enemies: ['pokey', 'wiggler', 'fire_bro', 'boomerang_bro', 'galoomba', 'shy_guy', 'chargin_chuck'],
    airEnemies: ['para_goomba', 'lakitu', 'paratroopa'],
    phaseOffset: 2,
  });

  finishGoal('wood_plank', 'grass_ground', 'dirt');
  return level;
}

export function createWorldStarWorldStage(): LevelData {
  // Hex 011C · Mundo Estelar (720 colunas / 45 telas)
  const b = createBiomeStageBuilder({
    id: 'world-star-world',
    hexId: '011C',
    name: 'MUNDO ESTELAR',
    theme: 'star_world',
    biomeLabel: 'STAR WORLD · COSMOS & TODOS OS [!] (45 TELAS)',
    width: EDITOR_MAX_LEVEL_WIDTH,
    timeLimit: 900,
    lowGravity: true,
  });
  const { level, setTile, clearGround, fillGroundSpan, addRow, addTurnRow, addCoinArc, addMessage, finishGoal } = b;

  fillGroundSpan(0, 15, 'cloud_block', 'cloud_block', 13);
  addMessage(7, 9, 'Star World (45 telas)! Todos os interruptores [!] e a elite do reino aguardam no cosmos!');

  clearGround(16, 154);

  addRow(18, 26, 11, 'cloud_block');
  setTile(22, 7, 'exclam_yellow', getExclamBlockContent('exclam_yellow'));
  addRow(30, 36, 9, 'note_block');
  setTile(33, 5, 'exclam_green', getExclamBlockContent('exclam_green'));
  addTurnRow(40, 48, 8);
  addCoinArc(41, 5, 7, 2);

  level.floatingPlatforms!.push(
    { x: 52 * 16, y: 10 * 16, width: 48, axis: 'horizontal', range: 52, speed: 0.043 },
    { x: 63 * 16, y: 8 * 16, width: 48, axis: 'vertical', range: 48, speed: 0.038 }
  );
  addRow(70, 78, 10, 'cloud_block');
  setTile(74, 6, 'exclam_red', getExclamBlockContent('exclam_red'));

  fillGroundSpan(84, 96, 'cloud_block', 'cloud_block', 12);
  addRow(100, 107, 10, 'note_block');
  addRow(110, 118, 7, 'cloud_block');
  setTile(114, 4, 'exclam_pink', getExclamBlockContent('exclam_pink'));
  addTurnRow(122, 131, 9);
  addRow(140, 151, 11, 'cloud_block');
  setTile(146, 7, 'exclam_blue', getExclamBlockContent('exclam_blue'));

  level.enemies = [
    { type: 'magikoopa', x: 24 * 16, y: 11 * 16 - 24 },
    { type: 'fuzzy', x: 43 * 16, y: 5 * 16 },
    { type: 'koopatrol', x: 72 * 16, y: 10 * 16 - 24 },
    { type: 'sumo_bro', x: 93 * 16, y: 12 * 16 - 24 },
    { type: 'pokey', x: 112 * 16, y: 7 * 16 - 32 },
    { type: 'para_goomba', x: 126 * 16, y: 6 * 16 },
    { type: 'bob_omb', x: 147 * 16, y: 11 * 16 - 16 },
  ];

  extendBiomeHorizon(b, {
    topTile: 'cloud_block',
    subTile: 'cloud_block',
    platTile: 'note_block',
    bridgeTile: 'cloud_block',
    accentTile: 'bonus_block',
    exclams: ['exclam_yellow', 'exclam_green', 'exclam_red', 'exclam_pink', 'exclam_blue'],
    enemies: ['magikoopa', 'sumo_bro', 'koopatrol', 'pokey', 'bob_omb', 'chain_chomp', 'fire_bro', 'boomerang_bro'],
    airEnemies: ['fuzzy', 'para_goomba', 'lakitu'],
    skyIslands: true,
    phaseOffset: 3,
    hasBoomBoom: true,
    hasBowserJr: true,
  });

  finishGoal('bonus_block', 'cloud_block', 'cloud_block');
  return level;
}
