/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { CustomMidiBgm } from './midiBgm.ts';

export type MarioPower = 'small' | 'super' | 'fire' | 'tanooki' | 'femboy' | 'cape';

export type SmwSwitchColor = 'yellow' | 'green' | 'red' | 'pink' | 'blue';

export type MarioState = 
  | 'idle' 
  | 'running' 
  | 'skidding' 
  | 'jumping' 
  | 'falling' 
  | 'crouching'
  | 'pole_slide' 
  | 'castle_walk' 
  | 'castle_entered'
  | 'pipe_entering' 
  | 'pipe_exiting' 
  | 'tail_whip'
  | 'growing' 
  | 'shrinking' 
  | 'dead';

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Rect extends Point, Size {}

export type TileType = 
  | 'empty'
  | 'ground'
  | 'brick'
  | 'question'
  | 'question_empty'
  | 'hard_block'
  | 'pipe_top_left'
  | 'pipe_top_right'
  | 'pipe_body_left'
  | 'pipe_body_right'
  | 'pipe_warp_top_left'
  | 'pipe_warp_top_right'
  | 'pipe_horiz_top'
  | 'pipe_horiz_bottom'
  | 'pipe_horiz_right_top'
  | 'pipe_horiz_right_bottom'
  | 'pole'
  | 'pole_top'
  | 'castle_brick'
  | 'castle_stone'
  | 'castle_crenel'
  | 'castle_door'
  | 'castle_window'
  | 'underground_ground'
  | 'underground_brick'
  | 'coral'
  | 'sea_ground'
  | 'lava'
  | 'bridge'
  | 'axe'
  | 'ghost_floor'
  | 'ghost_brick'
  | 'ghost_door_top'
  | 'ghost_door_bottom'
  | 'exclam_yellow'
  | 'exclam_green'
  | 'exclam_red'
  | 'exclam_pink'
  | 'exclam_blue'
  | 'yellow_switch'
  | 'yellow_switch_pressed'
  | 'green_switch'
  | 'green_switch_pressed'
  | 'red_switch'
  | 'red_switch_pressed'
  | 'pink_switch'
  | 'pink_switch_pressed'
  | 'blue_switch'
  | 'blue_switch_pressed'
  | 'bonus_block'
  | 'grass_ground'
  | 'dirt'
  | 'sand_ground'
  | 'sandstone_brick'
  | 'snow_ground'
  | 'ice_block'
  | 'wood_plank'
  | 'moss_stone'
  | 'cloud_block'
  | 'obsidian_brick'
  | 'note_block'
  | 'turn_block'
  | 'message_block';

export const MESSAGE_BLOCK_MAX_LEN = 127;
export const EDITOR_MAX_LEVEL_WIDTH = 720;

export type ItemContent = 'coin' | 'mushroom' | 'fireflower' | 'leaf' | 'feather' | 'femboy' | 'star' | '1up' | 'none';

export interface BlockTile {
  type: TileType;
  content: ItemContent;
  bumpOffset: number; // for block hitting animation
  bumpVel: number;
  coinsLeft?: number;
  invisible?: boolean;
  spinTimer?: number; // frames remaining while turn_block spins in the air (non-solid)
  spinMaxTimer?: number;
  message?: string; // SMW message_block dialog text (max 127 chars)
}

export type EnemyType =
  | 'goomba'
  | 'koopa'
  | 'red_koopa'
  | 'paratroopa'
  | 'hammer_bro'
  | 'piranha'
  | 'blooper'
  | 'cheep_cheep'
  | 'fast_cheep'
  | 'bullet_bill'
  | 'bowser'
  | 'lava_bubble'
  | 'boo'
  | 'dry_bones'
  | 'spiny'
  | 'buzzy_beetle'
  | 'monty_mole'
  | 'chargin_chuck'
  | 'rex'
  | 'thwomp'
  | 'spike_top'
  | 'bob_omb'
  | 'para_goomba'
  | 'swoop'
  | 'pokey'
  | 'lakitu'
  | 'magikoopa'
  | 'wiggler'
  | 'torpedo_ted'
  | 'boom_boom'
  | 'galoomba'
  | 'chain_chomp'
  | 'shy_guy'
  | 'koopatrol'
  | 'fire_bro'
  | 'boomerang_bro'
  | 'fuzzy'
  | 'sumo_bro'
  | 'urchin'
  | 'bowser_jr';

export interface Enemy {
  id: number;
  type: EnemyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  alive: boolean;
  state: 'walk' | 'squashed' | 'shell_idle' | 'shell_moving' | 'flipped' | 'rising' | 'lowering';
  stateTimer: number;
  facing: 'left' | 'right';
  animFrame: number;
  animTimer: number;
  pipeOriginY?: number;
  homeY?: number;
  thwompPhase?: 'idle' | 'falling' | 'grounded' | 'rising';
  swoopPhase?: 'hanging' | 'diving' | 'gliding';
  enraged?: boolean;
  hp?: number;
  hitFlashTimer?: number;
  originX?: number;
  fireTimer?: number;
  shellKillStreak?: number;
  bossName?: string;
}

export interface YoshiEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  facing: 'left' | 'right';
  state: 'idle' | 'runaway';
  animFrame: number;
  animTimer: number;
  remountCooldown: number;
}

export type CarryableKind = 'key' | 'p_switch_blue' | 'p_switch_cyan';

export interface CarryablePlacement {
  kind: CarryableKind;
  x: number;
  y: number;
}

export interface CarryableObject {
  id: number;
  kind: CarryableKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  grounded: boolean;
  consumed: boolean;
  pressed: boolean;
  pressTimer: number;
  pickupCooldown: number;
  spawnX: number;
  spawnY: number;
}

export interface KeyholePlacement {
  x: number;
  y: number;
}

export interface KeyholeEntity {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  activated: boolean;
  animTimer: number;
}

export type ReservePowerItem = 'mushroom' | 'fireflower' | 'leaf' | 'feather' | 'femboy';

export interface Item {
  id: number;
  type: 'mushroom' | 'fireflower' | 'leaf' | 'feather' | 'femboy' | 'star' | '1up' | 'coin' | 'w_coin';
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  grounded: boolean;
  collected: boolean;
  emerging: boolean;
  emergeY: number;
  fromReserveBox?: boolean;
  reserveDropGrace?: number;
  wCoinIndex?: number;
}

export interface Fireball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
  exploding: boolean;
  explodeTimer: number;
  color?: 'fire' | 'white';
}

export interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  type:
    | 'brick_piece'
    | 'debris'
    | 'impact_ring'
    | 'score_text'
    | 'smoke'
    | 'dust'
    | 'sparkle'
    | 'coin_glint'
    | 'enemy_poof'
    | 'star_burst'
    | 'bubble'
    | 'heart';
  text?: string;
  life: number;
  maxLife: number;
  color?: string;
  secondaryColor?: string;
  shape?: 'chunk' | 'splinter' | 'shell';
  size?: number;
  gravity?: number;
  rotation?: number;
  rotSpeed?: number;
}

export interface FloatingPlatformSpec {
  x: number;
  y: number;
  width: number;
  height?: number;
  axis: 'horizontal' | 'vertical' | 'bob';
  range: number;
  speed: number;
  phase?: number;
}

export type LevelTheme =
  | 'overworld'
  | 'underground'
  | 'castle'
  | 'underwater'
  | 'ghost_house'
  | 'desert'
  | 'snow'
  | 'sky'
  | 'forest'
  | 'volcano'
  | 'night'
  | 'sunset'
  | 'star_world';

export type AutoScrollMode = 'none' | 'slow' | 'medium' | 'fast';
export type WindMode = 'none' | 'left' | 'right';
export type BgParallaxMode = 'normal' | 'fixed' | 'fast';

export interface SecondaryEntrance {
  id: number;
  name: string;
  x: number;
  y: number;
  entryMode: 'normal' | 'pipe';
  pipeDir?: 'up' | 'down' | 'left' | 'right';
}

export interface LevelData {
  id: string;
  name: string;
  theme: LevelTheme;
  width: number; // in tiles (16px per tile)
  height: number; // usually 15 tiles (240px)
  tiles: (BlockTile | null)[][]; // [y][x]
  enemies: { type: EnemyType; x: number; y: number; facing?: 'left' | 'right' }[];
  coins: Point[];
  wCoins?: Point[];
  marioStart: Point;
  yoshis?: Point[];
  carryables?: CarryablePlacement[];
  keyholes?: KeyholePlacement[];
  flagX: number;
  castleX: number;
  dryFinishStartX?: number;
  pipeWarps?: {
    from: Rect;
    toLevel: string;
    targetHex?: string;
    toPos: Point;
    type: 'down' | 'right' | 'left' | 'door';
    entryMode?: 'normal' | 'pipe';
    destPipeDir?: 'up' | 'down' | 'left' | 'right';
    toEntranceId?: number;
  }[];
  secondaryEntrances?: SecondaryEntrance[];
  bgColor: string;
  bgColorTop?: string;
  bgParallaxMode?: BgParallaxMode;
  musicTrack?: LevelTheme | 'bonus';
  customMidiBgm?: CustomMidiBgm;
  cloudMidiTrackId?: string;
  cloudMidiTrackName?: string;
  useBonusBackdrop?: boolean;
  lowGravity?: boolean;
  isWaterLevel?: boolean;
  noTimeLimit?: boolean;
  lockLeftScroll?: boolean;
  autoScroll?: AutoScrollMode;
  windMode?: WindMode;
  slipperyFloor?: boolean;
  darknessMode?: boolean;
  hexId?: string;
  entryType?: 'normal' | 'pipe';
  entryPipeDir?: 'up' | 'down' | 'left' | 'right';
  entryFacing?: 'left' | 'right';
  timeLimit: number;
  endlessStage?: number;
  cycleNumber?: number;
  seed?: number;
  seedCode?: string;
  isChunkStreamed?: boolean;
  chunkWidth?: number;
  totalChunks?: number;
  generatedChunkIndices?: number[];
  endlessDifficultyLevel?: number;
  enemySpeedMultiplier?: number;
  biomeLabel?: string;
  bossName?: string;
  checkpoints?: { x: number; respawnPos: Point; visible?: boolean }[];
  floatingPlatforms?: FloatingPlatformSpec[];
  isCustom?: boolean;
  singleplayerWorld?: number;
  singleplayerStage?: number;
  isFinalCastle?: boolean;
  smwNodeId?: string;
  smwWorldName?: string;
  entryConditions?: StageEntryConditionRule[];
  disablePowerUps?: boolean;
}

export type StageEntryConditionKind =
  | 'with_yoshi'
  | 'without_yoshi'
  | 'power_is'
  | 'without_yellow_switch'
  | 'with_yellow_switch'
  | 'without_switch_color'
  | 'with_switch_color'
  | 'coins_at_least'
  | 'coins_at_most';

export type StageEntryEffectKind =
  | 'no_coins'
  | 'coins_to_blocks'
  | 'no_powerups'
  | 'blocks_to_coins'
  | 'remove_yoshis'
  | 'enemies_faster'
  | 'low_gravity'
  | 'time_halved';

export interface StageEntryConditionRule {
  id: string;
  condition: StageEntryConditionKind;
  power?: MarioPower;
  switchColor?: SmwSwitchColor;
  coinThreshold?: number;
  effects: StageEntryEffectKind[];
  blockTypeForCoins?: 'brick' | 'hard_block' | 'turn_block';
  label?: string;
}

export interface StageEntryContext {
  onYoshi: boolean;
  power: MarioPower;
  coins: number;
  yellowSwitchUnlocked: boolean;
  greenSwitchUnlocked?: boolean;
  redSwitchUnlocked?: boolean;
  pinkSwitchUnlocked?: boolean;
  blueSwitchUnlocked?: boolean;
}

export type GameMode = 'classic' | 'singleplayer' | 'smw_world_map' | 'community';
export type GameDifficulty = 'easy' | 'normal' | 'hard';
export type ResolutionScale = '0.5x' | '0.75x' | '1x' | '1.25x' | '1.5x' | '2x' | 'fit';
export type GraphicsQuality = 'classic' | 'hd' | 'ultrahd';

export type DebugPlaceableId =
  | 'coin'
  | 'w_coin'
  | 'mushroom'
  | 'fireflower'
  | 'leaf'
  | 'feather'
  | 'femboy'
  | 'star'
  | '1up'
  | 'question_coin'
  | 'question_mushroom'
  | 'question_fireflower'
  | 'question_leaf'
  | 'question_feather'
  | 'question_star'
  | 'question_1up'
  | 'question_empty'
  | 'bonus_block'
  | 'exclam_yellow'
  | 'exclam_green'
  | 'exclam_red'
  | 'exclam_pink'
  | 'exclam_blue'
  | 'ground'
  | 'grass_ground'
  | 'dirt'
  | 'sand_ground'
  | 'sandstone_brick'
  | 'snow_ground'
  | 'ice_block'
  | 'wood_plank'
  | 'moss_stone'
  | 'cloud_block'
  | 'obsidian_brick'
  | 'note_block'
  | 'brick'
  | 'turn_block'
  | 'message_block'
  | 'hard_block'
  | 'underground_ground'
  | 'underground_brick'
  | 'sea_ground'
  | 'coral'
  | 'castle_stone'
  | 'castle_crenel'
  | 'castle_window'
  | 'bridge'
  | 'lava'
  | 'ghost_floor'
  | 'ghost_brick'
  | 'pipe_horiz_top'
  | 'pipe_horiz_bottom'
  | 'pipe_horiz_right_top'
  | 'pipe_horiz_right_bottom'
  | 'floating_plat_horiz'
  | 'floating_plat_vert'
  | 'floating_plat_bob'
  | 'pipe_2'
  | 'pipe_3'
  | 'pipe_4_piranha'
  | 'pipe_warp_down'
  | 'pipe_warp_right'
  | 'pipe_warp_left'
  | 'pipe_key_cave'
  | 'pipe_surface_exit'
  | 'ghost_door_outside'
  | 'ghost_door_map'
  | 'goomba'
  | 'koopa'
  | 'red_koopa'
  | 'paratroopa'
  | 'hammer_bro'
  | 'piranha'
  | 'cheep_cheep'
  | 'fast_cheep'
  | 'blooper'
  | 'bullet_bill'
  | 'lava_bubble'
  | 'boo'
  | 'dry_bones'
  | 'bowser'
  | 'spiny'
  | 'buzzy_beetle'
  | 'monty_mole'
  | 'chargin_chuck'
  | 'rex'
  | 'thwomp'
  | 'spike_top'
  | 'bob_omb'
  | 'para_goomba'
  | 'swoop'
  | 'pokey'
  | 'lakitu'
  | 'magikoopa'
  | 'wiggler'
  | 'torpedo_ted'
  | 'boom_boom'
  | 'galoomba'
  | 'chain_chomp'
  | 'shy_guy'
  | 'koopatrol'
  | 'fire_bro'
  | 'boomerang_bro'
  | 'fuzzy'
  | 'sumo_bro'
  | 'urchin'
  | 'bowser_jr'
  | 'yoshi'
  | 'key'
  | 'keyhole'
  | 'p_switch_blue'
  | 'p_switch_cyan'
  | 'mario_start'
  | 'secondary_entrance'
  | 'checkpoint'
  | 'flagpole_goal'
  | 'axe'
  | 'yellow_switch'
  | 'green_switch'
  | 'red_switch'
  | 'pink_switch'
  | 'blue_switch'
  | 'erase';

export interface DebugPlaceableSpec {
  id: DebugPlaceableId;
  label: string;
  category: 'item' | 'tile' | 'enemy' | 'special';
}

export interface GameStats {
  score: number;
  coins: number;
  world: string;
  time: number;
  lives: number;
  highScore: number;
  difficulty?: GameDifficulty;
  isNewHighScore?: boolean;
  isDebugMode?: boolean;
  isDebugPlacementActive?: boolean;
  debugX?: number;
  debugY?: number;
  debugSelectedItemId?: DebugPlaceableId;
  debugSelectedItemLabel?: string;
  isIllegalInstructionBug?: boolean;
  goalPointsWallet?: number;
  isBonusStage?: boolean;
  bonusBlocksRemaining?: number;
  bonusLivesWon?: number;
  reservePowerUp?: ReservePowerItem | null;
  wCoinsCollected?: number;
  wCoinsTotal?: number;
  onYoshi?: boolean;
  endlessSeed?: number;
  endlessSeedCode?: string;
  endlessBiome?: string;
  endlessChunksGenerated?: number;
  endlessTotalChunks?: number;
  stageDeaths?: number;
  suggestEasyMode?: boolean;
}

export type BonusBlockFace = '1up' | 'mushroom' | 'flower' | 'feather' | 'leaf' | 'femboy';

export interface BonusStageBlock {
  tx: number;
  ty: number;
  x: number;
  y: number;
  timer: number;
  faceIndex: number;
  resolved: boolean;
  result: BonusBlockFace | null;
}

export interface GamepadControls {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  run: boolean;
  spinJump?: boolean;
  select?: boolean;
  pause: boolean;
}

export type PlayerCharacter = 'mario' | 'wazzima';

export type MultiplayerTransport = 'firebase' | 'websocket';

export interface FirebaseUserSummary {
  uid: string;
  displayName: string;
  email: string;
  photoUrl: string;
}

export interface FirebaseRoomSummary {
  roomId: string;
  hostUid: string;
  hostName: string;
  levelId: string;
  endlessStage: number;
  seed: number;
  status: 'open' | 'playing' | 'closed';
  updatedAtMs?: number;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  photoUrl?: string;
  character: PlayerCharacter;
  x: number;
  y: number;
  targetX?: number;
  targetY?: number;
  renderX?: number;
  renderY?: number;
  vx: number;
  vy: number;
  facing: 'left' | 'right';
  power: MarioPower;
  state: MarioState;
  animFrame: number;
  isStatue?: boolean;
  tailWhipTimer?: number;
  isFluttering?: boolean;
  invulnerable?: boolean;
  score: number;
  lives: number;
  coins: number;
  stageCleared?: boolean;
  levelId?: string;
  seq?: number;
  lastUpdated: number;
}

export interface MultiplayerMatchPlayerStanding {
  id: string;
  name: string;
  photoUrl?: string;
  character: PlayerCharacter;
  score: number;
  coins: number;
  lives: number;
  isLocal: boolean;
}

export interface MultiplayerMatchResult {
  loserNames: string[];
  isTie: boolean;
  winner: MultiplayerMatchPlayerStanding;
  standings: MultiplayerMatchPlayerStanding[];
}

export interface MultiplayerLogoffEvent {
  type: 'remote_logoff' | 'local_logoff' | 'network_offline' | 'room_inactive';
  message: string;
  playerName?: string;
  timestamp: number;
}

export interface MultiplayerMessage {
  type:
    | 'join'
    | 'room_joined'
    | 'room_full'
    | 'player_joined'
    | 'player_left'
    | 'player_update'
    | 'world_event'
    | 'world_events_batch'
    | 'chat'
    | 'room_expired'
    | 'ping_probe'
    | 'pong_probe';
  roomId: string;
  senderId: string;
  seq?: number;
  payload?: any;
}

export interface MultiplayerSyncStats {
  updatesSent: number;
  updatesSkipped: number;
  eventsBatched: number;
  packetsRejected: number;
}

export interface MultiplayerStatus {
  transport: MultiplayerTransport;
  connected: boolean;
  connecting: boolean;
  reconnecting: boolean;
  reconnectAttempt: number;
  error: string | null;
  serverAddress: string;
  roomId: string;
  playerId: string;
  playerName: string;
  character: PlayerCharacter;
  playerCount: number;
  maxRoomPlayers: number;
  ping: number;
  syncRateHz: number;
  effectiveSyncRateHz: number;
  adaptiveScaling: boolean;
  syncStats: MultiplayerSyncStats;
  authUser: FirebaseUserSummary | null;
  isHost: boolean;
  availableRooms: FirebaseRoomSummary[];
  networkOnline: boolean;
  inactivityRemainingSec: number | null;
}
