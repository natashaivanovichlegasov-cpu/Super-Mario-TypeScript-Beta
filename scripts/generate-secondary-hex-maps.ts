/**
 * R1.07.LD.00 — Generates 255 additional hexadecimal secondary maps (0300.json .. 03FE.json)
 * in src/game/worldLevels/. Compact, varied across all 13 biomes, R1.16.PX.4 compliant,
 * valid goals/warps, solid castle floors, and directly editable in LevelEditorModal.
 */
import { writeFileSync } from 'fs';
import { join, resolve } from 'path';
import type { BlockTile, EnemyType, LevelData, LevelTheme, TileType } from '../src/game/types.ts';

interface BiomeConfig {
  theme: LevelTheme;
  bgColor: string;
  topTile: TileType;
  subTile: TileType;
  bridgeTile: TileType;
  tag: string;
  enemies: EnemyType[];
}

const BIOMES: BiomeConfig[] = [
  {
    theme: 'overworld',
    bgColor: '#5c94fc',
    topTile: 'ground',
    subTile: 'ground',
    bridgeTile: 'hard_block',
    tag: 'CAMPOS',
    enemies: ['goomba', 'koopa', 'galoomba', 'para_goomba', 'rex'],
  },
  {
    theme: 'underground',
    bgColor: '#0b0e18',
    topTile: 'underground_ground',
    subTile: 'underground_brick',
    bridgeTile: 'underground_brick',
    tag: 'GRUTA',
    enemies: ['buzzy_beetle', 'swoop', 'spiny', 'spike_top', 'monty_mole'],
  },
  {
    theme: 'underwater',
    bgColor: '#124894',
    topTile: 'sea_ground',
    subTile: 'sea_ground',
    bridgeTile: 'coral',
    tag: 'ABISMO',
    enemies: ['cheep_cheep', 'blooper', 'fast_cheep', 'urchin', 'torpedo_ted'],
  },
  {
    theme: 'ghost_house',
    bgColor: '#1c102c',
    topTile: 'ghost_floor',
    subTile: 'ghost_brick',
    bridgeTile: 'wood_plank',
    tag: 'MANSAO',
    enemies: ['boo', 'dry_bones', 'bob_omb', 'shy_guy', 'magikoopa'],
  },
  {
    theme: 'castle',
    bgColor: '#140406',
    topTile: 'castle_stone',
    subTile: 'castle_stone',
    bridgeTile: 'castle_stone',
    tag: 'CIDADELA',
    enemies: ['dry_bones', 'koopatrol', 'thwomp', 'fire_bro', 'lava_bubble'],
  },
  {
    theme: 'desert',
    bgColor: '#e49238',
    topTile: 'sand_ground',
    subTile: 'sandstone_brick',
    bridgeTile: 'sandstone_brick',
    tag: 'DUNAS',
    enemies: ['pokey', 'spiny', 'shy_guy', 'boomerang_bro', 'chargin_chuck'],
  },
  {
    theme: 'snow',
    bgColor: '#7cb8f4',
    topTile: 'snow_ground',
    subTile: 'ice_block',
    bridgeTile: 'ice_block',
    tag: 'GELEIRA',
    enemies: ['koopa', 'red_koopa', 'buzzy_beetle', 'galoomba', 'bob_omb'],
  },
  {
    theme: 'sky',
    bgColor: '#4898f8',
    topTile: 'cloud_block',
    subTile: 'cloud_block',
    bridgeTile: 'note_block',
    tag: 'NUVENS',
    enemies: ['paratroopa', 'para_goomba', 'lakitu', 'swoop', 'fuzzy'],
  },
  {
    theme: 'forest',
    bgColor: '#1b4e2b',
    topTile: 'grass_ground',
    subTile: 'dirt',
    bridgeTile: 'wood_plank',
    tag: 'BOSQUE',
    enemies: ['wiggler', 'monty_mole', 'galoomba', 'shy_guy', 'sumo_bro'],
  },
  {
    theme: 'volcano',
    bgColor: '#2a0808',
    topTile: 'obsidian_brick',
    subTile: 'obsidian_brick',
    bridgeTile: 'bridge',
    tag: 'CRATERA',
    enemies: ['lava_bubble', 'fire_bro', 'koopatrol', 'spike_top', 'chain_chomp'],
  },
  {
    theme: 'night',
    bgColor: '#090e26',
    topTile: 'moss_stone',
    subTile: 'underground_brick',
    bridgeTile: 'wood_plank',
    tag: 'NOTURNO',
    enemies: ['boo', 'swoop', 'fuzzy', 'magikoopa', 'red_koopa'],
  },
  {
    theme: 'sunset',
    bgColor: '#7a2b52',
    topTile: 'sandstone_brick',
    subTile: 'dirt',
    bridgeTile: 'wood_plank',
    tag: 'OCASO',
    enemies: ['chargin_chuck', 'hammer_bro', 'boomerang_bro', 'rex', 'koopa'],
  },
  {
    theme: 'star_world',
    bgColor: '#181448',
    topTile: 'cloud_block',
    subTile: 'ice_block',
    bridgeTile: 'note_block',
    tag: 'ESTRELA',
    enemies: ['paratroopa', 'fuzzy', 'magikoopa', 'lakitu', 'sumo_bro'],
  },
];

function createEmptyGrid(width: number, height: number): (BlockTile | null)[][] {
  return Array.from({ length: height }, () => Array.from({ length: width }, () => null));
}

function setTile(
  grid: (BlockTile | null)[][],
  x: number,
  y: number,
  type: TileType,
  content: BlockTile['content'] = 'none',
  message?: string
) {
  if (y < 0 || y >= grid.length || x < 0 || x >= grid[0].length) return;
  const tile: BlockTile = { type, content, bumpOffset: 0, bumpVel: 0 };
  if (message) tile.message = message;
  grid[y][x] = tile;
}

function buildSecondaryMap(index: number) {
  const hexNum = 0x0300 + index;
  const hexCode = hexNum.toString(16).toUpperCase().padStart(4, '0');
  const biome = BIOMES[index % BIOMES.length];
  const archVariant = index % 4;
  const width = archVariant === 0 ? 48 : archVariant === 1 ? 52 : archVariant === 2 ? 56 : 44;
  const height = 15;
  const tiles = createEmptyGrid(width, height);

  // Underground/castle ceiling on variants with enclosed caves/castles
  if (biome.theme === 'underground' || biome.theme === 'castle') {
    for (let x = 0; x < width; x++) {
      setTile(tiles, x, 0, biome.subTile);
      if (x < width - 10) {
        setTile(tiles, x, 1, biome.subTile);
      }
    }
  }

  // Floor with deterministic hazard gap
  const gapStart = 18 + (index % 7);
  const gapLen = biome.theme === 'underwater' ? 0 : 2 + (index % 2);
  for (let x = 0; x < width; x++) {
    const inGap = gapLen > 0 && x >= gapStart && x < gapStart + gapLen;
    if (inGap) {
      if (biome.theme === 'castle' || biome.theme === 'volcano') {
        setTile(tiles, x, 13, 'lava');
        setTile(tiles, x, 14, 'lava');
      }
    } else {
      setTile(tiles, x, 13, biome.topTile);
      setTile(tiles, x, 14, biome.subTile);
    }
  }

  // Midground stepped platforming + R1.16.PX.4-safe ?/brick + [!] powerup
  const platY = 9 + (index % 2);
  for (let x = 10; x < 16; x++) {
    const t: TileType = x === 12 ? 'question' : x === 14 ? 'exclam_yellow' : biome.bridgeTile;
    const content = x === 12 ? 'coin' : x === 14 ? 'mushroom' : 'none';
    setTile(tiles, x, platY, t, content);
  }

  // Second elevated deck across middle/gap
  const deckStart = gapStart - 1;
  for (let x = deckStart; x < Math.min(width - 14, deckStart + 6); x++) {
    const isQ = x === deckStart + 2;
    setTile(tiles, x, 8, isQ ? 'question' : 'turn_block', isQ ? 'coin' : 'none');
  }

  // Secondary entry / return warp pipe around tile column (width - 17)
  const pipeX = width - 17;
  setTile(tiles, pipeX, 11, 'pipe_top_left');
  setTile(tiles, pipeX + 1, 11, 'pipe_top_right');
  setTile(tiles, pipeX, 12, 'pipe_body_left');
  setTile(tiles, pipeX + 1, 12, 'pipe_body_right');

  // Message block explaining the editable secondary hex slot
  setTile(
    tiles,
    6,
    10,
    'message_block',
    'none',
    `Mapa Secundario HEX ${hexCode} (${biome.tag}) - Slot editavel R1.07.LD.00!`
  );

  // Goal pole + castle (inside last 10 columns so castle_brick check in regression passes)
  const flagTileX = width - 9;
  for (let y = 2; y <= 11; y++) {
    setTile(tiles, flagTileX, y, y === 2 ? 'pole_top' : 'pole');
  }
  setTile(tiles, flagTileX, 12, 'hard_block');

  const castleStart = width - 6;
  for (let cx = 0; cx < 5; cx++) {
    const x = castleStart + cx;
    if (cx === 0 || cx === 2 || cx === 4) {
      setTile(tiles, x, 7, 'castle_crenel');
    }
    for (let y = 8; y <= 12; y++) {
      const isDoor = cx === 2 && (y === 11 || y === 12);
      setTile(tiles, x, y, isDoor ? 'castle_door' : 'castle_brick');
    }
  }

  // Pick 2-3 theme enemies cleanly positioned on solid ground/sky
  const enemies: LevelData['enemies'] = [
    {
      type: biome.enemies[index % biome.enemies.length],
      x: 13 * 16,
      y: 12 * 16,
      facing: 'left',
    },
    {
      type: biome.enemies[(index + 1) % biome.enemies.length],
      x: (pipeX - 4) * 16,
      y: 12 * 16,
      facing: 'left',
    },
  ];
  if (archVariant >= 2) {
    enemies.push({
      type: biome.enemies[(index + 2) % biome.enemies.length],
      x: 12 * 16,
      y: (platY - 1) * 16,
      facing: index % 2 === 0 ? 'left' : 'right',
    });
  }

  const coins = [
    { x: 11 * 16 + 4, y: (platY - 2) * 16 },
    { x: 12 * 16 + 4, y: (platY - 2) * 16 },
    { x: (gapStart + 1) * 16 + 4, y: 6 * 16 },
    { x: (gapStart + 2) * 16 + 4, y: 6 * 16 },
  ];

  // Valid return/next secondary warp target within core or secondary hex catalog
  const nextSecondaryHex =
    index < 254 ? (0x0300 + index + 1).toString(16).toUpperCase().padStart(4, '0') : '0105';

  const level: LevelData = {
    id: `hex-${hexCode}`,
    hexId: hexCode,
    name: `SEC ${hexCode} ${biome.tag}`.slice(0, 16),
    theme: biome.theme,
    biomeLabel: `SECUNDARIO HEX ${hexCode} · ${biome.tag}`,
    width,
    height,
    entryType: 'normal',
    marioStart: { x: 48, y: 12 * 16 },
    flagX: flagTileX * 16,
    castleX: (castleStart + 2) * 16,
    bgColor: biome.bgColor,
    musicTrack: biome.theme,
    timeLimit: 300,
    isCustom: false,
    enemies,
    coins,
    wCoins: [
      { x: 14 * 16 + 4, y: (platY - 2) * 16 },
      { x: (pipeX - 2) * 16 + 4, y: 9 * 16 },
    ],
    checkpoints: [
      {
        x: (pipeX - 6) * 16,
        respawnPos: { x: (pipeX - 6) * 16, y: 11 * 16 },
      },
    ],
    pipeWarps: [
      {
        from: { x: pipeX * 16, y: 11 * 16, width: 32, height: 16 },
        toLevel: `hex:${nextSecondaryHex}`,
        targetHex: nextSecondaryHex,
        toPos: { x: 48, y: 12 * 16 },
        type: 'down',
        entryMode: 'normal',
      },
    ],
    tiles,
  };

  if (archVariant === 1) {
    level.floatingPlatforms = [
      {
        x: (gapStart - 1) * 16,
        y: 11 * 16,
        width: 48,
        axis: 'horizontal',
        range: 32,
        speed: 0.028,
      },
    ];
  }

  return {
    format: 'smb-custom-level',
    version: 1,
    level,
  };
}

function main() {
  const dir = resolve(process.cwd(), 'src/game/worldLevels');
  let totalBytes = 0;
  for (let i = 0; i < 255; i++) {
    const hexCode = (0x0300 + i).toString(16).toUpperCase().padStart(4, '0');
    const payload = buildSecondaryMap(i);
    const jsonText = JSON.stringify(payload);
    totalBytes += Buffer.byteLength(jsonText, 'utf8');
    writeFileSync(join(dir, `${hexCode}.json`), jsonText, 'utf8');
  }
  console.log(`Generated 255 secondary hex maps (0300..03FE): ${(totalBytes / 1024).toFixed(1)} KB total`);
}

main();
