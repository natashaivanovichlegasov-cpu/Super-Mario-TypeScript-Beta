/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  beginHdSpriteDrawScope,
  resolveHdUpscaleTier,
} from './hdSpriteUpscaler.ts';
import {
  createDefaultLocalCoopControls,
  createInitialLocalCoopPlayer,
  enterLocalCoopBubble,
  getLocalCoopP2Height,
  getLuigiTintedSprite,
  stepLocalCoopPlayer,
  type LocalCoopControls,
  type LocalCoopPlayerState,
} from './localCoop.ts';
import {
  MarioPower,
  MarioState,
  Rect,
  Point,
  BlockTile,
  Enemy,
  EnemyType,
  Item,
  Fireball,
  Particle,
  LevelData,
  GameStats,
  GamepadControls,
  TileType,
  GameMode,
  GameDifficulty,
  GraphicsQuality,
  SmwSwitchColor,
  PlayerCharacter,
  RemotePlayerState,
  MultiplayerMatchPlayerStanding,
  MultiplayerMatchResult,
  DebugPlaceableId,
  DebugPlaceableSpec,
  BonusBlockFace,
  BonusStageBlock,
  ReservePowerItem,
  YoshiEntity,
  CarryableKind,
  CarryableObject,
  KeyholeEntity,
  SecondaryEntrance,
  StageEntryContext,
  MESSAGE_BLOCK_MAX_LEN,
} from './types.ts';
import { SpriteAtlas, NES_COLORS } from './sprites.ts';
import { SoundEngine, type CreditsPlaybackState } from './audio.ts';
import { CustomMidiBgm } from './midiBgm.ts';
import { ParticleSystem, type EnemyDefeatKind } from './particles.ts';
import { EnemySpawnManager } from './enemySpawnManager.ts';
import { tGame } from './translator.ts';
import { CameraSystem } from './camera.ts';
import {
  createWorld1_1,
  createSecretVault,
  createWorld1_2,
  createWorld2_2,
  createWorldGhostHouse,
  createWorld1_4,
  createEndlessLevel,
  materializeEndlessChunk,
  normalizeEndlessSeed,
  formatEndlessSeed,
  generateUniqueRunSeed,
  ENDLESS_CHUNK_WIDTH,
  createSingleplayerLevel,
  SINGLEPLAYER_WORLD_COUNT,
  SINGLEPLAYER_STAGES_PER_WORLD,
  cloneLevelData,
  sanitizeCustomLevelEntities,
  computeStageWCoins,
  stripNonSmwPowerUpBoxes,
  isCastleStageForYoshi,
  normalizeHexLevelCode,
  applyStageEntryConditionsToLevel,
  sanitizeMessageBlockText,
  placeWarpPipeInLevel,
  placeKeyCavePipeInLevel,
  placeSurfaceExitPipeInLevel,
  placeGhostDoorInLevel,
  placeSecondaryEntranceInLevel,
  placeMidwayCheckpointInLevel,
} from './levels.ts';
import {
  createSmwWikiWorldStage,
  createSmwWiki1OverworldStage,
  createSmwWiki1SecretRoom,
  resolveHexLevelTarget,
  WORLD_STAGE_JSON_REGISTRY,
} from './smwWorldMap.ts';
import { getTopScore, updateTopScore, saveNewScore, getLastPlayerName } from './scoreboard.ts';
import {
  AchievementManager,
  AchievementMetric,
  AchievementProgressView,
  AchievementUnlockEvent,
} from './achievements.ts';
import {
  getPrincessSpeakerLabel,
  isFamilySafeModeEnabled,
  sanitizeItemContentForAgeRating,
  sanitizeItemTypeForAgeRating,
  sanitizeMarioPowerForAgeRating,
} from './ageRating.ts';

export interface StageClearTelemetryEvent {
  stageId: string;
  stageTitle: string;
  stageWidthTiles: number;
  stageTimeLimitSec: number;
  remainingTimeSec: number;
  clearDurationSec: number;
  scoreBefore: number;
  scoreAfter: number;
  usedDebugMode: boolean;
  isBonusOrCustom: boolean;
}

export class GameEngine {
  // Screen Dimensions (NES native 256x240)
  public static readonly NES_WIDTH = 256;
  public static readonly NES_HEIGHT = 240;
  public static readonly TILE_SIZE = 16;

  public graphicsQuality: GraphicsQuality = 'hd';
  public sharpHdContours: boolean = true;

  public static getGraphicsQualityScale(quality: GraphicsQuality): number {
    if (quality === 'ultrahd') return 8;
    if (quality === 'hd') return 4;
    return 1;
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
  }

  public setSharpHdContours(enabled: boolean): void {
    this.sharpHdContours = enabled;
  }

  // Level State
  public level!: LevelData;
  public camera: CameraSystem = new CameraSystem({
    viewportWidth: GameEngine.NES_WIDTH,
    characterWidth: 16,
  });
  public cameraX: number = 0;
  public isPaused: boolean = false;
  public isGameOver: boolean = false;
  public isStageClear: boolean = false;
  public isGameStarted: boolean = false;

  // Character & Multiplayer State
  public playerCharacter: PlayerCharacter = 'mario';
  public localPlayerId: string = 'local';
  public localPlayerName: string = 'Jogador';
  public localPlayerPhotoUrl: string = '';
  public isMultiplayerConnected: boolean = false;
  public isMultiplayerHost: boolean = true;
  public isMultiplayerFirebase: boolean = false;
  public localStageCleared: boolean = false;
  public waitingForPlayersFinish: boolean = false;
  public waitingPlayersNames: string[] = [];
  public stageArrivalNotice: string = '';
  public allPlayersClearedReady: boolean = false;
  public allPlayersClearedCountdown: number = 0;
  private notifiedArrivedPlayerIds: Set<string> = new Set();
  public isMultiplayerMatchOver: boolean = false;
  public multiplayerMatchResult: MultiplayerMatchResult | null = null;
  public onMultiplayerSyncNeeded?: () => void;
  public onMultiplayerWorldEvent?: (
    eventType: 'enemy_defeat' | 'coin_collect' | 'brick_break',
    x: number,
    y: number
  ) => void;
  public remotePlayers: Map<string, RemotePlayerState> = new Map();
  private remoteBadgeWidthCache: Map<string, number> = new Map();

  // Local 2-Player Co-op State (Same keyboard & screen)
  public localCoopEnabled: boolean = false;
  public p2: LocalCoopPlayerState | null = null;
  public p2Controls: LocalCoopControls = createDefaultLocalCoopControls();
  private p2PrevControls: LocalCoopControls = createDefaultLocalCoopControls();

  public setLocalCoopEnabled(enabled: boolean): void {
    this.localCoopEnabled = enabled;
    if (enabled) {
      if (!this.p2) {
        const spawnX = Math.max(8, Math.min(this.level.width * GameEngine.TILE_SIZE - 24, this.marioX + 18));
        const spawnY = this.marioY;
        this.p2 = createInitialLocalCoopPlayer(spawnX, spawnY, 'small');
      }
      this.p2Controls = createDefaultLocalCoopControls();
      this.p2PrevControls = createDefaultLocalCoopControls();
    } else {
      this.p2 = null;
      this.p2Controls = createDefaultLocalCoopControls();
      this.p2PrevControls = createDefaultLocalCoopControls();
    }
  }

  public clearLocalCoopControls(): void {
    this.p2Controls = createDefaultLocalCoopControls();
    this.p2PrevControls = createDefaultLocalCoopControls();
  }

  private isNearCamera(worldX: number): boolean {
    const camCenter = this.camera.renderX + GameEngine.NES_WIDTH * 0.5;
    return Math.abs(worldX - camCenter) <= GameEngine.NES_WIDTH * 0.85;
  }

  // Mario State
  public marioX: number = 40;
  public marioY: number = 192;
  public marioVx: number = 0;
  public marioVy: number = 0;
  public marioPower: MarioPower = 'small';
  public marioState: MarioState = 'idle';
  public marioFacing: 'left' | 'right' = 'right';
  public marioGrounded: boolean = false;
  public marioInvulnerableTimer: number = 0;
  public marioAnimFrame: number = 0;
  public marioAnimTimer: number = 0;
  public marioStarTimer: number = 0;
  public marioGrowthTimer: number = 0;
  public marioShrinkTimer: number = 0;
  public marioDeathTimer: number = 0;
  private marioTransitionFrom: MarioPower = 'small';
  private marioTransitionKind: 'grow' | 'power_flash' | 'shrink' = 'grow';
  private marioFireThrowTimer: number = 0;
  private starComboCount: number = 0;
  private stompComboCount: number = 0;
  private static readonly STOMP_COMBO_SCORES = [100, 200, 400, 500, 800, 1000, 2000, 4000, 5000, 8000] as const;
  private static readonly SHELL_STREAK_SCORES = [500, 800, 1000, 2000, 4000, 5000, 8000] as const;

  // Tanooki Suit State & SMW Spin Jump (R1.19.1CU.5)
  public tailWhipTimer: number = 0;
  public isFluttering: boolean = false;
  public isStatue: boolean = false;
  public isSpinJumping: boolean = false;
  public spinJumpTimer: number = 0;

  // Screen-Shake Effect (Heavy Landings, Large Enemy Stomps, Pipe Entry, Boss Impacts)
  public screenShakeTimer: number = 0;
  public screenShakeIntensity: number = 0;
  private screenShakeMaxDuration: number = 12;
  public screenShakeOffsetX: number = 0;
  public screenShakeOffsetY: number = 0;

  // Pipe Warp State & Authentic In-Pipe Visual Clipping
  public warpTimer: number = 0;
  public warpTarget: {
    toLevel: string;
    targetHex?: string;
    toPos: Point;
    returnPos?: Point;
    entryMode?: 'normal' | 'pipe';
    destPipeDir?: 'up' | 'down' | 'left' | 'right';
    toEntranceId?: number;
  } | null = null;
  public warpDir: 'down' | 'right' | 'left' | 'door' = 'down';
  public pipeExitDir: 'up' | 'down' | 'right' | 'left' = 'up';
  public pipeClipLipY: number | null = null;
  public pipeClipLipX: number | null = null;
  public warpScreenFadeTimer: number = 0;
  private doorWarpCooldown: number = 0;

  // Flagpole / SMW Points Goal Gate & Stage Clear State
  public poleSlideY: number = 0;
  public flagY: number = 0;
  public castleWalkTargetX: number = 0;
  public stageClearTallyDelay: number = 0;
  public stageClearDelayTimer: number = 0;
  public timeCountTickCounter: number = 0;
  public goalTapeY: number = 44;
  public goalTapeDir: 1 | -1 = 1;
  public goalTapeCut: boolean = false;
  public goalPointsWallet: number = 0;
  public lastGoalGatePoints: number = 0;
  public pendingBonusStage: boolean = false;
  public isBonusStageActive: boolean = false;
  public bonusStageBlocks: BonusStageBlock[] = [];
  public bonusStageLivesWon: number = 0;
  public bonusStageFinishDelay: number = 0;
  public bonusStageIrisProgress: number = 0;
  public bonusStageTimeFrames: number = 0;
  public static readonly BONUS_BLOCK_FACES: readonly BonusBlockFace[] = [
    '1up',
    'mushroom',
    'flower',
    'feather',
    'leaf',
    'femboy',
  ];

  private getActiveBonusFaces(): readonly BonusBlockFace[] {
    return this.isFamilySafeMode
      ? GameEngine.BONUS_BLOCK_FACES.filter(f => f !== 'femboy')
      : GameEngine.BONUS_BLOCK_FACES;
  }
  public onSmwGoalWalletChanged?: (wallet: number) => void;
  // R1.16.13U.4: Carteira de Power-UPs (SMW Reserve Item Box)
  public reservePowerUp: ReservePowerItem | null = null;
  // R1.16.OV.4: 4 Giant Floating W-Coins per stage
  public wCoinsCollected: number = 0;
  public wCoinsTotal: number = 0;
  private collectedWCoinIndices: Set<number> = new Set();
  private wCoinLifeAwardedThisStage: boolean = false;
  // R02.16.PG.4: SMW Castle Entrance Animation state
  public smwCastleEntryActive: boolean = false;
  public smwCastleEntryTimer: number = 0;
  public smwCastleBannerProgress: number = 0;
  public smwCastleIrisProgress: number = 0;
  private smwCastleTargetX: number = 0;
  private bonusReturnLevelMeta: {
    id: string;
    name: string;
    singleplayerWorld?: number;
    singleplayerStage?: number;
    isFinalCastle?: boolean;
    smwNodeId?: string;
    smwWorldName?: string;
    endlessStage?: number;
    seed?: number;
    isCustom?: boolean;
    onYoshi?: boolean;
  } | null = null;

  // Intermission & Endless Stage Tracking
  public intermissionTimer: number = 0;
  public endlessStage: number = 0;
  public endlessSeed: number = 0;
  public singleplayerSeed: number = 0;
  public onLevelChanged?: (level: LevelData) => void;
  public onCloudMidiResolveNeeded?: (
    trackId: string,
    onResolved: (bgm: CustomMidiBgm | null) => void
  ) => void;
  private cloudMidiLoadSeq: number = 0;

  // Checkpoint State
  public activeCheckpoint: Point | null = null;
  public activatedCheckpointIndices: Set<number> = new Set();
  private savedStageCheckpoint: {
    stageKey: string;
    point: Point;
    activatedIndices: number[];
  } | null = null;

  // Entities
  public enemies: Enemy[] = [];
  public items: Item[] = [];
  public yoshis: YoshiEntity[] = [];
  public carryables: CarryableObject[] = [];
  public keyholes: KeyholeEntity[] = [];
  public heldCarryableId: number | null = null;
  public heldShellEnemyId: number | null = null;
  public pSwitchBlueTimer: number = 0;
  private pSwitchTransformedBlocks: { tx: number; ty: number; origX: number; origY: number }[] = [];
  public usedPSwitchKindsBeforeDeath: Set<'p_switch_blue' | 'p_switch_cyan'> = new Set();
  public keyholeClearTimer: number = 0;
  public keyholeTransitionActive: boolean = false;
  public keyholeTotalTimer: number = 0;
  public activeKeyholeId: number | null = null;
  private keyholeKeyStartX: number = 0;
  private keyholeKeyStartY: number = 0;
  private keyholeKeyX: number = 0;
  private keyholeKeyY: number = 0;
  private keyholeHintCooldown: number = 0;
  public marioOnYoshi: boolean = false;
  public yoshiTongueTimer: number = 0;
  public yoshiTongueCooldown: number = 0;
  public yoshiRemountGraceTimer: number = 0;
  public fireballs: Fireball[] = [];
  public bossFireballs: { id: number; x: number; y: number; vx: number; animTimer: number }[] = [];
  public hammerProjectiles: { id: number; x: number; y: number; vx: number; vy: number; animTimer: number }[] = [];
  public magicProjectiles: {
    id: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    animTimer: number;
    kind?: 'magic' | 'fire' | 'boomerang' | 'flame';
    originX?: number;
    dir?: -1 | 1;
  }[] = [];
  public floatingPlatforms: {
    id: number;
    originX: number;
    originY: number;
    x: number;
    y: number;
    prevX: number;
    prevY: number;
    dx: number;
    dy: number;
    width: number;
    height: number;
    axis: 'horizontal' | 'vertical' | 'bob';
    range: number;
    speed: number;
    timer: number;
  }[] = [];
  private ridingPlatformId: number | null = null;
  public particleSystem: ParticleSystem = new ParticleSystem();
  public enemySpawnManager: EnemySpawnManager = new EnemySpawnManager();
  private skidDustTimer: number = 0;
  private windEffectTick: number = 0;
  private darknessCanvas: HTMLCanvasElement | null = null;

  public get particles(): Particle[] {
    return this.particleSystem.particles;
  }

  // Castle Axe, Bridge Collapse, Toodle & Final Princesa Femboy Cutscene State
  public bridgeCollapseQueue: { tx: number; ty: number }[] = [];
  public bridgeCollapseTimer: number = 0;
  public castleToodleActive: boolean = false;
  public castleToodleX: number = 0;
  public castleToodleY: number = 0;
  public castleToodleDialogueTimer: number = 0;
  public castlePrincessActive: boolean = false;
  public castlePrincessX: number = 0;
  public castlePrincessY: number = 0;
  public castlePrincessDialogueTimer: number = 0;

  // Game Mode & Singleplayer 7-World Campaign + SMW Beta V0.9 World Map State
  public gameMode: GameMode = 'classic';
  public singleplayerWorld: number = 1;
  public singleplayerStage: number = 1;
  public isCampaignVictory: boolean = false;
  public isEndingCreditsActive: boolean = false;
  public endingCreditsSource: 'singleplayer' | 'smw_world_map' | 'dev_preview' | null = null;
  public lastClearWasSecretExit: boolean = false;
  public onSmwStageCompleted?: (nodeId: string, meta?: { secretExit?: boolean }) => void;
  public onSmwReturnToWorldOnDeath?: (info: {
    livesRemaining: number;
    isGameOver: boolean;
    nodeId: string | null;
  }) => void;
  public onSmwGameOverRestartToSavedWorld?: () => void;
  public isWorldOnlineMode: boolean = false;
  public onRequestWorldOnlineWarp?: (req: {
    targetLevelId: string;
    targetHex?: string;
    destPos: Point;
    originSmwNodeId: string | null;
    originSmwWorldName?: string;
    isDoorWarp: boolean;
    entryMode?: 'normal' | 'pipe';
    destPipeDir?: 'up' | 'down' | 'left' | 'right';
    isSmwSubAreaShortcut: boolean;
  }) => void;
  public onRequestWorldOnlineRestart?: () => void;
  public yellowSwitchUnlocked: boolean = false;
  public greenSwitchUnlocked: boolean = false;
  public redSwitchUnlocked: boolean = false;
  public pinkSwitchUnlocked: boolean = false;
  public blueSwitchUnlocked: boolean = false;
  public switchPalaceActivated: boolean = false;
  public onSmwYellowSwitchActivated?: () => void;
  public onSmwSwitchActivated?: (color: SmwSwitchColor) => void;
  public communityLevelId: string | null = null;
  public communityLevelAuthor: string | null = null;
  public onCommunityStageCompleted?: (levelDocId: string) => void;

  // Scenery Elements (Bushes, Clouds, Hills)
  public sceneries: { type: string; x: number; y: number }[] = [];

  // Difficulty Setting: Easy (5 lives, start Super, more time), Normal (3 lives), Hard (1 life, aggressive timer)
  public difficulty: GameDifficulty = 'normal';
  public stageDeaths: number = 0;
  private stageDeathsKey: string = '';
  private easyModeSuggestionDismissedForKey: string = '';
  public isEasyModeSuggestionActive: boolean = false;

  // Stats & Scoring
  public stats: GameStats = {
    score: 0,
    coins: 0,
    world: '1-1',
    time: 400,
    lives: 3,
    highScore: getTopScore(),
    difficulty: 'normal',
    isNewHighScore: false,
    goalPointsWallet: 0,
    isBonusStage: false,
    bonusBlocksRemaining: 0,
    bonusLivesWon: 0,
    reservePowerUp: null,
    wCoinsCollected: 0,
    wCoinsTotal: 0,
    stageDeaths: 0,
    suggestEasyMode: false,
  };

  // Local High Score & Ranking Run Tracking
  public currentRunId: string = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  private runInitialHighScore: number = getTopScore();
  public isNewHighScore: boolean = false;
  private hasTriggeredNewRecordBanner: boolean = false;
  public lastSavedRank: number | null = null;

  // Cheat Mode & Editor Immortality State
  public isCheatActive: boolean = false;
  public infiniteLives: boolean = false;
  public isEditorImmortality: boolean = false;
  private customLevelTemplate: LevelData | null = null;
  private smwStageTemplate: LevelData | null = null;
  private customSubAreaOrigin: { levelTemplate: LevelData; returnPos: Point } | null = null;
  private customLevelRegistry: Map<string, LevelData> = new Map();
  private isWarpMapSwapActive: boolean = false;
  private smwActiveNodeId: string | null = null;
  private smwActiveWorldName: string | null = null;
  private preserveUsedPSwitchesOnLoad: boolean = false;
  public hasExitedToDryFinish: boolean = false;
  public customCampaignLevels: LevelData[] = [];
  public customCampaignIndex: number = 0;
  private keyCavePipeLipKeys: Set<string> = new Set();
  private ceilingTileColumns: boolean[] = [];
  private spinningTiles: Set<string> = new Set();
  private stageEntrySnapshot: StageEntryContext | null = null;
  public activeEntryConditionNotices: string[] = [];
  private entryConditionBannerTimer: number = 0;
  public activeMessageBoxText: string | null = null;
  public activeMessageBoxTimer: number = 0;
  private messageBoxDismissCooldown: number = 0;

  public registerCustomLevels(levels: LevelData[]) {
    this.customLevelRegistry.clear();
    for (const lvl of levels) {
      if (lvl && typeof lvl.id === 'string' && lvl.id) {
        this.customLevelRegistry.set(lvl.id, cloneLevelData(lvl));
      }
    }
  }

  // Achievement Tracking System & Anti-Cheat Telemetry Hook
  public achievementManager: AchievementManager = new AchievementManager();
  public stageElapsedMs: number = 0;
  private stageStartScore: number = 0;
  private stageStartTimeLimitSec: number = 400;
  public recentAchievementUnlock: AchievementUnlockEvent | null = null;
  public onAchievementUnlocked?: (event: AchievementUnlockEvent) => void;
  public onAchievementsChanged?: (views: AchievementProgressView[]) => void;
  public onStageClearTelemetry?: (event: StageClearTelemetryEvent) => void;

  // Age rating / family-safe filter (<18 replaces "Princesa Femboy" with "Princesa Peach" and disables femboy power-up)
  public isFamilySafeMode: boolean = isFamilySafeModeEnabled();

  // Sonic-style Debug Mode & Item Placement Cursor (R1.08.H1.02: all editor items supported)
  public static readonly DEBUG_PLACEABLES: readonly DebugPlaceableSpec[] = [
    // Items & Collectibles
    { id: 'coin', label: 'MOEDA', category: 'item' },
    { id: 'w_coin', label: 'MOEDA W GIGANTE', category: 'item' },
    { id: 'mushroom', label: 'COGUMELO', category: 'item' },
    { id: 'fireflower', label: 'FLOR DE FOGO', category: 'item' },
    { id: 'leaf', label: 'FOLHA TANOOKI', category: 'item' },
    { id: 'feather', label: 'PENA (CAPE)', category: 'item' },
    { id: 'femboy', label: 'LAÇO FEMBOY', category: 'item' },
    { id: 'star', label: 'ESTRELA', category: 'item' },
    { id: '1up', label: '1-UP', category: 'item' },
    { id: 'yoshi', label: 'YOSHI', category: 'item' },
    { id: 'key', label: 'CHAVE SMW', category: 'item' },
    { id: 'keyhole', label: 'BURACO CHAVE', category: 'item' },
    { id: 'p_switch_blue', label: 'BOTÃO AZUL', category: 'item' },
    { id: 'p_switch_cyan', label: 'BOTÃO CIANO', category: 'item' },

    // Question & Special Blocks
    { id: 'question_coin', label: 'BLOCO ? MOEDA', category: 'tile' },
    { id: 'question_mushroom', label: 'BLOCO ? COGUMELO', category: 'tile' },
    { id: 'question_fireflower', label: 'BLOCO ? FLOR FOGO', category: 'tile' },
    { id: 'question_leaf', label: 'BLOCO ? FOLHA', category: 'tile' },
    { id: 'question_feather', label: 'BLOCO ? PENA', category: 'tile' },
    { id: 'question_star', label: 'BLOCO ? ESTRELA', category: 'tile' },
    { id: 'question_1up', label: 'BLOCO ? 1-UP', category: 'tile' },
    { id: 'question_empty', label: 'BLOCO ? VAZIO', category: 'tile' },
    { id: 'bonus_block', label: 'BLOCO BÔNUS SMW', category: 'tile' },
    { id: 'exclam_yellow', label: 'BLOCO [!] SMW', category: 'tile' },
    { id: 'exclam_green', label: 'BLOCO [!] VERDE', category: 'tile' },
    { id: 'exclam_red', label: 'BLOCO [!] VERMELHO', category: 'tile' },
    { id: 'exclam_pink', label: 'BLOCO [!] ROSA', category: 'tile' },
    { id: 'exclam_blue', label: 'BLOCO [!] AZUL', category: 'tile' },

    // Terrain, Bricks & Biome Tiles
    { id: 'brick', label: 'TIJOLO', category: 'tile' },
    { id: 'turn_block', label: 'BLOCO GIRATÓRIO', category: 'tile' },
    { id: 'message_block', label: 'CAIXA MENSAGEM', category: 'tile' },
    { id: 'note_block', label: 'BLOCO NOTA MUSICAL', category: 'tile' },
    { id: 'hard_block', label: 'BLOCO DURO', category: 'tile' },
    { id: 'ground', label: 'CHÃO OVERWORLD', category: 'tile' },
    { id: 'grass_ground', label: 'CHÃO GRAMADO', category: 'tile' },
    { id: 'dirt', label: 'TERRA SUBSOLO', category: 'tile' },
    { id: 'sand_ground', label: 'AREIA DESERTO', category: 'tile' },
    { id: 'sandstone_brick', label: 'TIJOLO ARENITO', category: 'tile' },
    { id: 'snow_ground', label: 'CHÃO NEVE', category: 'tile' },
    { id: 'ice_block', label: 'BLOCO GELO', category: 'tile' },
    { id: 'wood_plank', label: 'MADEIRA', category: 'tile' },
    { id: 'moss_stone', label: 'PEDRA MUSGO', category: 'tile' },
    { id: 'cloud_block', label: 'BLOCO NUVEM', category: 'tile' },
    { id: 'obsidian_brick', label: 'OBSIDIANA', category: 'tile' },
    { id: 'underground_ground', label: 'CHÃO CAVERNA', category: 'tile' },
    { id: 'underground_brick', label: 'TIJOLO CAVERNA', category: 'tile' },
    { id: 'sea_ground', label: 'FUNDO MARINHO', category: 'tile' },
    { id: 'coral', label: 'CORAL MARINHO', category: 'tile' },
    { id: 'castle_stone', label: 'PEDRA CASTELO', category: 'tile' },
    { id: 'castle_crenel', label: 'AMEIA CASTELO', category: 'tile' },
    { id: 'castle_window', label: 'JANELA CASTELO', category: 'tile' },
    { id: 'bridge', label: 'PONTE CASTELO', category: 'tile' },
    { id: 'lava', label: 'LAVA', category: 'tile' },
    { id: 'ghost_floor', label: 'CHÃO MANSÃO', category: 'tile' },
    { id: 'ghost_brick', label: 'TIJOLO MANSÃO', category: 'tile' },

    // Horizontal Pipe Segments & Floating Platforms
    { id: 'pipe_horiz_top', label: 'CANO HORIZ ESQ TOPO', category: 'tile' },
    { id: 'pipe_horiz_bottom', label: 'CANO HORIZ ESQ BASE', category: 'tile' },
    { id: 'pipe_horiz_right_top', label: 'CANO HORIZ DIR TOPO', category: 'tile' },
    { id: 'pipe_horiz_right_bottom', label: 'CANO HORIZ DIR BASE', category: 'tile' },
    { id: 'floating_plat_horiz', label: 'PLATAFORMA HORIZ', category: 'special' },
    { id: 'floating_plat_vert', label: 'PLATAFORMA VERT', category: 'special' },
    { id: 'floating_plat_bob', label: 'PLATAFORMA FLUT.', category: 'special' },

    // Vertical Pipes, Warp Pipes & Doors
    { id: 'pipe_2', label: 'CANO 2 BLOCOS', category: 'special' },
    { id: 'pipe_3', label: 'CANO 3 BLOCOS', category: 'special' },
    { id: 'pipe_4_piranha', label: 'CANO C/ PIRANHA', category: 'special' },
    { id: 'pipe_warp_down', label: 'CANO WARP BAIXO', category: 'special' },
    { id: 'pipe_warp_right', label: 'CANO WARP DIREITA', category: 'special' },
    { id: 'pipe_warp_left', label: 'CANO WARP ESQUERDA', category: 'special' },
    { id: 'pipe_key_cave', label: 'CANO CAVERNA CHAVE', category: 'special' },
    { id: 'pipe_surface_exit', label: 'CANO SAÍDA SUPERF.', category: 'special' },
    { id: 'ghost_door_outside', label: 'PORTA SAÍDA MANSÃO', category: 'special' },
    { id: 'ghost_door_map', label: 'PORTA SUBMUNDO', category: 'special' },

    // All 40 Enemies
    { id: 'goomba', label: 'GOOMBA', category: 'enemy' },
    { id: 'koopa', label: 'KOOPA VERDE', category: 'enemy' },
    { id: 'red_koopa', label: 'KOOPA VERMELHO', category: 'enemy' },
    { id: 'paratroopa', label: 'PARATROOPA', category: 'enemy' },
    { id: 'hammer_bro', label: 'HAMMER BRO', category: 'enemy' },
    { id: 'piranha', label: 'PLANTA PIRANHA', category: 'enemy' },
    { id: 'cheep_cheep', label: 'CHEEP-CHEEP', category: 'enemy' },
    { id: 'fast_cheep', label: 'CHEEP RÁPIDO', category: 'enemy' },
    { id: 'blooper', label: 'BLOOPER', category: 'enemy' },
    { id: 'bullet_bill', label: 'BULLET BILL', category: 'enemy' },
    { id: 'lava_bubble', label: 'BOLA DE LAVA', category: 'enemy' },
    { id: 'boo', label: 'FANTASMA BOO', category: 'enemy' },
    { id: 'dry_bones', label: 'DRY BONES', category: 'enemy' },
    { id: 'bowser', label: 'BOWSER (REI KOOPA)', category: 'enemy' },
    { id: 'spiny', label: 'SPINY (ESPINHOSO)', category: 'enemy' },
    { id: 'buzzy_beetle', label: 'BUZZY BEETLE', category: 'enemy' },
    { id: 'monty_mole', label: 'MONTY MOLE', category: 'enemy' },
    { id: 'chargin_chuck', label: 'CHARGIN CHUCK', category: 'enemy' },
    { id: 'rex', label: 'REX', category: 'enemy' },
    { id: 'thwomp', label: 'THWOMP', category: 'enemy' },
    { id: 'spike_top', label: 'SPIKE TOP', category: 'enemy' },
    { id: 'bob_omb', label: 'BOB-OMB', category: 'enemy' },
    { id: 'para_goomba', label: 'PARA-GOOMBA', category: 'enemy' },
    { id: 'swoop', label: 'SWOOP (MORCEGO)', category: 'enemy' },
    { id: 'pokey', label: 'POKEY (CACTO)', category: 'enemy' },
    { id: 'lakitu', label: 'LAKITU', category: 'enemy' },
    { id: 'magikoopa', label: 'MAGIKOOPA', category: 'enemy' },
    { id: 'wiggler', label: 'WIGGLER', category: 'enemy' },
    { id: 'torpedo_ted', label: 'TORPEDO TED', category: 'enemy' },
    { id: 'boom_boom', label: 'BOOM BOOM (CHEFE)', category: 'enemy' },
    { id: 'galoomba', label: 'GALOOMBA', category: 'enemy' },
    { id: 'chain_chomp', label: 'CHAIN CHOMP', category: 'enemy' },
    { id: 'shy_guy', label: 'SHY GUY', category: 'enemy' },
    { id: 'koopatrol', label: 'KOOPATROL', category: 'enemy' },
    { id: 'fire_bro', label: 'FIRE BRO', category: 'enemy' },
    { id: 'boomerang_bro', label: 'BOOMERANG BRO', category: 'enemy' },
    { id: 'fuzzy', label: 'FUZZY', category: 'enemy' },
    { id: 'sumo_bro', label: 'SUMO BRO', category: 'enemy' },
    { id: 'urchin', label: 'URCHIN (MARINHO)', category: 'enemy' },
    { id: 'bowser_jr', label: 'BOWSER JR. (CHEFE)', category: 'enemy' },

    // Special Goals, Entrances & Switches
    { id: 'mario_start', label: 'INÍCIO DO MARIO', category: 'special' },
    { id: 'secondary_entrance', label: 'ENTRADA SECUNDÁRIA', category: 'special' },
    { id: 'checkpoint', label: 'CHECKPOINT SMW', category: 'special' },
    { id: 'flagpole_goal', label: 'BANDEIRA + CASTELO', category: 'special' },
    { id: 'axe', label: 'MACHADO CASTELO', category: 'special' },
    { id: 'yellow_switch', label: 'SWITCH AMARELO', category: 'special' },
    { id: 'green_switch', label: 'SWITCH VERDE', category: 'special' },
    { id: 'red_switch', label: 'SWITCH VERMELHO', category: 'special' },
    { id: 'pink_switch', label: 'SWITCH ROSA', category: 'special' },
    { id: 'blue_switch', label: 'SWITCH AZUL', category: 'special' },
    { id: 'erase', label: 'BORRACHA (APAGAR)', category: 'special' },
  ];
  public isDebugMode: boolean = false;
  public isDebugPlacementActive: boolean = false;
  public debugPlaceIndex: number = 0;

  // Easter Egg: Abyss + Run -> "ILLEGAL INSTRUCTION" Glitched Screen
  public isIllegalInstructionBug: boolean = false;
  public illegalInstructionTimer: number = 0;
  private lastSafeGroundPos: Point = { x: 40, y: 192 };

  private timeAccumulator: number = 0;
  private nextEntityId: number = 1;
  private sound: SoundEngine;
  private atlas: SpriteAtlas;

  // Input states
  public controls: GamepadControls = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    run: false,
    spinJump: false,
    pause: false,
  };

  private prevControls: GamepadControls = { ...this.controls };
  private jumpBufferFrames: number = 0;
  private spinJumpBufferFrames: number = 0;
  private coyoteFrames: number = 0;
  private smartTvHoldBoostFrames: number = 0;

  public queueBufferedJump(type: 'jump' | 'spin' = 'jump', minHoldFrames: number = 0): void {
    if (type === 'spin') {
      this.spinJumpBufferFrames = Math.max(this.spinJumpBufferFrames, 7);
    } else {
      this.jumpBufferFrames = Math.max(this.jumpBufferFrames, 7);
    }
    if (minHoldFrames > 0) {
      this.smartTvHoldBoostFrames = Math.max(this.smartTvHoldBoostFrames, minHoldFrames);
    }
  }

  constructor() {
    this.sound = SoundEngine.get();
    this.atlas = SpriteAtlas.get();
    this.loadLevel(createWorld1_1(), true, false);
  }

  private getInitialDifficultyLives(): number {
    return this.difficulty === 'easy' ? 5 : this.difficulty === 'hard' ? 1 : 3;
  }

  public isFiniteLivesEnforcedMode(targetLevel?: LevelData | null): boolean {
    const lvl = targetLevel ?? this.level;
    if (
      this.gameMode === 'singleplayer' ||
      lvl?.singleplayerWorld !== undefined ||
      this.bonusReturnLevelMeta?.singleplayerWorld !== undefined
    ) {
      return true;
    }
    if (
      (lvl?.endlessStage !== undefined && lvl.endlessStage > 0) ||
      this.endlessStage > 0 ||
      (this.bonusReturnLevelMeta?.endlessStage !== undefined &&
        this.bonusReturnLevelMeta.endlessStage > 0)
    ) {
      return true;
    }
    return false;
  }

  private awardLives(delta: number) {
    const maxLives = this.isFiniteLivesEnforcedMode() ? 98 : 99;
    this.stats.lives = Math.min(maxLives, Math.max(1, this.stats.lives + delta));
  }

  public loadLevel(newLevel: LevelData, showIntermission: boolean = false, isRespawn: boolean = false, notifyNetwork: boolean = true) {
    if (this.pSwitchTransformedBlocks.length > 0 || this.pSwitchBlueTimer > 0) {
      this.revertBluePSwitchBlocks(false);
    }
    let resolvedLevel = newLevel;
    const isSubAreaLevel =
      resolvedLevel.id === 'secret-vault' || resolvedLevel.id === 'smw-wiki-1-secret';
    if (isRespawn && isSubAreaLevel && this.customSubAreaOrigin) {
      resolvedLevel = cloneLevelData(this.customSubAreaOrigin.levelTemplate);
      this.customSubAreaOrigin = null;
    }
    if (this.gameMode === 'smw_world_map') {
      const preparedSmwLevel = resolvedLevel.isCustom
        ? sanitizeCustomLevelEntities(resolvedLevel).level
        : cloneLevelData(resolvedLevel);
      preparedSmwLevel.isCustom = false;
      if (!this.isWarpMapSwapActive && preparedSmwLevel.smwNodeId) {
        this.smwActiveNodeId = preparedSmwLevel.smwNodeId;
        this.smwActiveWorldName = preparedSmwLevel.smwWorldName ?? this.smwActiveWorldName;
      }
      if (!preparedSmwLevel.smwNodeId && this.smwActiveNodeId) {
        preparedSmwLevel.smwNodeId = this.smwActiveNodeId;
        preparedSmwLevel.smwWorldName =
          preparedSmwLevel.smwWorldName ?? this.smwActiveWorldName ?? undefined;
      }
      resolvedLevel = preparedSmwLevel;
      this.customLevelTemplate = null;
      this.customSubAreaOrigin = null;
      this.customCampaignLevels = [];
      this.customCampaignIndex = 0;
    } else {
      this.smwActiveNodeId = null;
      this.smwActiveWorldName = null;
      if (resolvedLevel.isCustom) {
        if (!isRespawn) {
          const sanitized = sanitizeCustomLevelEntities(resolvedLevel).level;
          if (!this.isWarpMapSwapActive) {
            this.customLevelTemplate = cloneLevelData(sanitized);
          }
          resolvedLevel = cloneLevelData(sanitized);
        } else if (this.customLevelTemplate) {
          resolvedLevel = cloneLevelData(this.customLevelTemplate);
        }
      } else if (!isRespawn && !isSubAreaLevel && !this.isWarpMapSwapActive) {
        this.customLevelTemplate = null;
        this.customSubAreaOrigin = null;
        this.customCampaignLevels = [];
        this.customCampaignIndex = 0;
        this.isEditorImmortality = false;
        this.infiniteLives = this.isFiniteLivesEnforcedMode(resolvedLevel) ? false : this.isCheatActive;
      }
    }
    if (resolvedLevel.isCustom && this.customCampaignLevels.length > 0 && !resolvedLevel.biomeLabel) {
      resolvedLevel.biomeLabel = resolvedLevel.name || 'CAMPANHA PERSONALIZADA';
    }
    resolvedLevel = stripNonSmwPowerUpBoxes(resolvedLevel);
    this.spinningTiles.clear();
    this.activeMessageBoxText = null;
    this.activeMessageBoxTimer = 0;
    this.messageBoxDismissCooldown = 0;
    if (!isRespawn && !this.isWarpMapSwapActive && !this.customSubAreaOrigin && !this.isBonusStageActive) {
      const nextDeathKey = this.computeStageDeathKey(resolvedLevel);
      if (nextDeathKey !== this.stageDeathsKey) {
        this.resetStageDeathTracker(nextDeathKey);
      }
      if (this.savedStageCheckpoint && this.savedStageCheckpoint.stageKey !== nextDeathKey) {
        this.clearSavedStageCheckpoint();
      }
    }
    this.stats.stageDeaths = this.stageDeaths;
    this.stats.suggestEasyMode = this.isEasyModeSuggestionActive;
    if (!isRespawn) {
      this.stageElapsedMs = 0;
      this.stageStartScore = Math.max(0, this.stats.score || 0);
      this.stageEntrySnapshot = {
        onYoshi: this.marioOnYoshi,
        power: this.marioPower,
        coins: this.stats.coins,
        yellowSwitchUnlocked: this.yellowSwitchUnlocked,
        greenSwitchUnlocked: this.greenSwitchUnlocked,
        redSwitchUnlocked: this.redSwitchUnlocked,
        pinkSwitchUnlocked: this.pinkSwitchUnlocked,
        blueSwitchUnlocked: this.blueSwitchUnlocked,
      };
    }
    const entryCtx: StageEntryContext = this.stageEntrySnapshot ?? {
      onYoshi: this.marioOnYoshi,
      power: this.marioPower,
      coins: this.stats.coins,
      yellowSwitchUnlocked: this.yellowSwitchUnlocked,
      greenSwitchUnlocked: this.greenSwitchUnlocked,
      redSwitchUnlocked: this.redSwitchUnlocked,
      pinkSwitchUnlocked: this.pinkSwitchUnlocked,
      blueSwitchUnlocked: this.blueSwitchUnlocked,
    };
    const entryCondResult = applyStageEntryConditionsToLevel(resolvedLevel, entryCtx);
    resolvedLevel = entryCondResult.level;
    if (!isRespawn) {
      this.activeEntryConditionNotices = entryCondResult.notices;
      this.entryConditionBannerTimer = entryCondResult.notices.length > 0 ? 240 : 0;
    }
    if (entryCondResult.appliedEffects.includes('remove_yoshis')) {
      this.marioOnYoshi = false;
    }
    this.level = resolvedLevel;
    this.keyCavePipeLipKeys = new Set();
    if (Array.isArray(resolvedLevel.pipeWarps)) {
      resolvedLevel.pipeWarps.forEach(pw => {
        if (pw.toLevel === 'smw-wiki-1-secret' && pw.type === 'down') {
          const lipTx = Math.floor(pw.from.x / GameEngine.TILE_SIZE);
          const lipTy = Math.floor((pw.from.y + pw.from.height) / GameEngine.TILE_SIZE);
          this.keyCavePipeLipKeys.add(`${lipTx},${lipTy}`);
        }
      });
    }
    this.ceilingTileColumns = new Array(resolvedLevel.width).fill(false);
    if (
      resolvedLevel.theme === 'underground' ||
      resolvedLevel.theme === 'ghost_house' ||
      resolvedLevel.theme === 'castle'
    ) {
      const row0 = resolvedLevel.tiles[0];
      const row1 = resolvedLevel.tiles[1];
      for (let tx = 0; tx < resolvedLevel.width; tx++) {
        const hasRow0 = Boolean(row0?.[tx] && this.isSolidTile(row0[tx]!.type));
        const hasRow1 = Boolean(row1?.[tx] && this.isSolidTile(row1[tx]!.type));
        this.ceilingTileColumns[tx] = hasRow0 || hasRow1;
      }
    }
    this.isStageClear = false;
    this.lastClearWasSecretExit = false;
    this.isSpinJumping = false;
    this.spinJumpTimer = 0;
    this.isGameOver = false;
    this.isIllegalInstructionBug = false;
    this.illegalInstructionTimer = 0;
    this.isDebugPlacementActive = false;
    this.localStageCleared = false;
    this.waitingForPlayersFinish = false;
    this.waitingPlayersNames = [];
    this.stageArrivalNotice = '';
    this.allPlayersClearedReady = false;
    this.allPlayersClearedCountdown = 0;
    this.notifiedArrivedPlayerIds.clear();
    this.intermissionTimer = showIntermission ? 85 : 0;
    this.stageClearTallyDelay = 0;
    this.stageClearDelayTimer = 0;
    this.timeCountTickCounter = 0;
    this.goalTapeY = 44;
    this.goalTapeDir = 1;
    this.goalTapeCut = false;
    this.lastGoalGatePoints = 0;
    this.pendingBonusStage = false;
    this.isBonusStageActive = false;
    this.bonusStageBlocks = [];
    this.bonusStageLivesWon = 0;
    this.bonusStageFinishDelay = 0;
    this.bonusStageIrisProgress = 0;
    this.bonusStageTimeFrames = 0;
    this.bonusReturnLevelMeta = null;
    this.stats.goalPointsWallet = this.goalPointsWallet;
    this.stats.isBonusStage = false;
    this.stats.bonusBlocksRemaining = 0;
    this.stats.bonusLivesWon = 0;
    this.warpTimer = 0;
    this.warpTarget = null;
    this.warpDir = 'down';
    this.pipeExitDir = 'up';
    this.pipeClipLipY = null;
    this.pipeClipLipX = null;
    this.warpScreenFadeTimer = 0;
    this.doorWarpCooldown = 0;
    this.bridgeCollapseQueue = [];
    this.bridgeCollapseTimer = 0;
    this.castleToodleActive = false;
    this.castleToodleX = 0;
    this.castleToodleY = 0;
    this.castleToodleDialogueTimer = 0;
    this.castlePrincessActive = false;
    this.castlePrincessX = 0;
    this.castlePrincessY = 0;
    this.castlePrincessDialogueTimer = 0;
    this.switchPalaceActivated = false;
    this.smwCastleEntryActive = false;
    this.smwCastleEntryTimer = 0;
    this.smwCastleBannerProgress = 0;
    this.smwCastleIrisProgress = 0;
    this.smwCastleTargetX = 0;
    if (!isRespawn) {
      this.isCampaignVictory = false;
      this.isEndingCreditsActive = false;
      this.endingCreditsSource = null;
      this.collectedWCoinIndices.clear();
      this.wCoinLifeAwardedThisStage = false;
    }
    if (!isRespawn && !this.preserveUsedPSwitchesOnLoad) {
      this.usedPSwitchKindsBeforeDeath.clear();
    } else if (isRespawn) {
      this.usedPSwitchKindsBeforeDeath.delete('p_switch_cyan');
    }
    if (this.isFamilySafeMode) {
      this.marioPower = sanitizeMarioPowerForAgeRating(this.marioPower, true);
      if (this.marioTransitionFrom === 'femboy') {
        this.marioTransitionFrom = 'cape';
      }
      if (this.reservePowerUp === 'femboy') {
        this.reservePowerUp = 'feather';
      }
    }
    this.stats.reservePowerUp = this.reservePowerUp;
    this.bossFireballs = [];
    this.hammerProjectiles = [];
    this.magicProjectiles = [];
    if (this.gameMode === 'smw_world_map' || resolvedLevel.smwNodeId !== undefined) {
      this.endlessStage = 0;
    } else if (resolvedLevel.singleplayerWorld !== undefined && resolvedLevel.singleplayerStage !== undefined) {
      this.singleplayerWorld = resolvedLevel.singleplayerWorld;
      this.singleplayerStage = resolvedLevel.singleplayerStage;
      this.endlessStage = 0;
      if (resolvedLevel.seed !== undefined) {
        this.singleplayerSeed = normalizeEndlessSeed(resolvedLevel.seed);
      }
    } else if (resolvedLevel.endlessStage !== undefined) {
      this.endlessStage = resolvedLevel.endlessStage;
      this.endlessSeed = normalizeEndlessSeed(resolvedLevel.seed ?? (this.endlessSeed || generateUniqueRunSeed()));
    } else if (
      resolvedLevel.id === 'world-1-1' ||
      resolvedLevel.id === 'world-1-2' ||
      resolvedLevel.id === 'world-2-2' ||
      resolvedLevel.id === 'world-1-4' ||
      resolvedLevel.isCustom
    ) {
      this.endlessStage = 0;
    }

    if (resolvedLevel.endlessStage !== undefined && resolvedLevel.endlessStage > 0) {
      this.stats.endlessSeed = this.endlessSeed;
      this.stats.endlessSeedCode = formatEndlessSeed(this.endlessSeed);
      this.stats.endlessBiome = resolvedLevel.biomeLabel;
      this.stats.endlessChunksGenerated = resolvedLevel.generatedChunkIndices?.length ?? 0;
      this.stats.endlessTotalChunks = resolvedLevel.totalChunks;
    } else if (
      resolvedLevel.singleplayerWorld !== undefined &&
      resolvedLevel.seed !== undefined
    ) {
      const spSeed = normalizeEndlessSeed(resolvedLevel.seed);
      this.stats.endlessSeed = spSeed;
      this.stats.endlessSeedCode = formatEndlessSeed(spSeed);
      this.stats.endlessBiome = resolvedLevel.biomeLabel;
      this.stats.endlessChunksGenerated = resolvedLevel.generatedChunkIndices?.length ?? 0;
      this.stats.endlessTotalChunks = resolvedLevel.totalChunks;
    } else {
      this.stats.endlessSeed = undefined;
      this.stats.endlessSeedCode = undefined;
      this.stats.endlessBiome = undefined;
      this.stats.endlessChunksGenerated = undefined;
      this.stats.endlessTotalChunks = undefined;
    }

    // R1.03.I0.5: Modo Infinito e Modo 7 Fases nunca permitem vidas infinitas nem vazamento de 99 vidas
    if (this.isFiniteLivesEnforcedMode(resolvedLevel)) {
      this.isEditorImmortality = false;
      this.infiniteLives = false;
      if (
        !isRespawn &&
        !isSubAreaLevel &&
        !this.isWarpMapSwapActive &&
        resolvedLevel.endlessStage === 1 &&
        resolvedLevel.singleplayerWorld === undefined
      ) {
        const initialLives = this.getInitialDifficultyLives();
        const topScore = getTopScore();
        this.currentRunId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        this.runInitialHighScore = topScore;
        this.isNewHighScore = false;
        this.hasTriggeredNewRecordBanner = false;
        this.lastSavedRank = null;
        this.goalPointsWallet = 0;
        this.stats.goalPointsWallet = 0;
        this.reservePowerUp = null;
        this.stats.reservePowerUp = null;
        this.pendingBonusStage = false;
        this.isBonusStageActive = false;
        this.stats.score = 0;
        this.stats.coins = 0;
        this.stats.lives = initialLives;
        this.stats.highScore = topScore;
        this.stats.isNewHighScore = false;
        this.marioPower = this.difficulty === 'easy' ? 'super' : 'small';
        this.marioStarTimer = 0;
        this.isGameOver = false;
      } else if (this.stats.lives >= 99) {
        this.stats.lives = this.getInitialDifficultyLives();
      }
    }

    // If respawning at an advanced checkpoint in a chunk-streamed endless level, materialize up to checkpoint before spawning entities
    if (isRespawn && this.activeCheckpoint && resolvedLevel.isChunkStreamed) {
      const cpChunkWidthPx = (resolvedLevel.chunkWidth ?? ENDLESS_CHUNK_WIDTH) * GameEngine.TILE_SIZE;
      const cpTotalChunks =
        resolvedLevel.totalChunks ?? Math.ceil(resolvedLevel.width / (resolvedLevel.chunkWidth ?? ENDLESS_CHUNK_WIDTH));
      const maxCpChunk = Math.min(cpTotalChunks - 1, Math.floor((this.activeCheckpoint.x + 256) / cpChunkWidthPx));
      for (let ci = 0; ci <= maxCpChunk; ci++) {
        materializeEndlessChunk(resolvedLevel, ci);
      }
      if (
        resolvedLevel.theme === 'underground' ||
        resolvedLevel.theme === 'ghost_house' ||
        resolvedLevel.theme === 'castle'
      ) {
        const row0 = resolvedLevel.tiles[0];
        const row1 = resolvedLevel.tiles[1];
        for (let tx = 0; tx < resolvedLevel.width; tx++) {
          const hasRow0 = Boolean(row0?.[tx] && this.isSolidTile(row0[tx]!.type));
          const hasRow1 = Boolean(row1?.[tx] && this.isSolidTile(row1[tx]!.type));
          this.ceilingTileColumns[tx] = hasRow0 || hasRow1;
        }
      }
      this.stats.endlessChunksGenerated = resolvedLevel.generatedChunkIndices?.length ?? 0;
    }

    const levelWidthPx = this.level.width * GameEngine.TILE_SIZE;

    if (!isRespawn) {
      // Fresh stage entry: clear checkpoints and start at initial position
      this.activeCheckpoint = null;
      this.activatedCheckpointIndices.clear();
      this.marioX = resolvedLevel.marioStart.x;
      this.marioY = resolvedLevel.marioStart.y - (this.getMarioHeight() - 16);
      this.hasExitedToDryFinish = Boolean(
        resolvedLevel.dryFinishStartX !== undefined &&
          this.marioX >= resolvedLevel.dryFinishStartX
      );
      const bounds = this.getActiveCameraBounds();
      if (resolvedLevel.isCustom && resolvedLevel.marioStart.x > 160) {
        this.camera.centerOn(resolvedLevel.marioStart.x, levelWidthPx, bounds);
      } else {
        this.camera.snapTo(0, levelWidthPx, bounds);
      }
    } else {
      // Respawn after death: strip power-ups (always return as Small Mario)
      this.marioPower = 'small';
      this.marioStarTimer = 0;
      this.starComboCount = 0;
      if (this.activeCheckpoint) {
        this.marioX = this.activeCheckpoint.x;
        this.marioY = this.activeCheckpoint.y;
        this.hasExitedToDryFinish = Boolean(
          resolvedLevel.dryFinishStartX !== undefined &&
            this.marioX >= resolvedLevel.dryFinishStartX
        );
        this.camera.centerOn(this.activeCheckpoint.x, levelWidthPx, this.getActiveCameraBounds());
      } else {
        this.marioX = newLevel.marioStart.x;
        this.marioY = newLevel.marioStart.y;
        this.hasExitedToDryFinish = Boolean(
          resolvedLevel.dryFinishStartX !== undefined &&
            this.marioX >= resolvedLevel.dryFinishStartX
        );
        this.camera.snapTo(0, levelWidthPx, this.getActiveCameraBounds());
      }
    }

    this.cameraX = this.camera.x;

    this.marioVx = 0;
    this.marioVy = 0;
    this.marioGrounded = false;
    this.jumpBufferFrames = 0;
    this.spinJumpBufferFrames = 0;
    this.coyoteFrames = 0;
    this.smartTvHoldBoostFrames = 0;
    this.lastSafeGroundPos = { x: this.marioX, y: Math.min(this.marioY, GameEngine.NES_HEIGHT - 48) };
    this.stompComboCount = 0;
    this.marioGrowthTimer = 0;
    this.marioShrinkTimer = 0;
    this.marioFireThrowTimer = 0;
    this.marioState = 'idle';
    this.marioFacing = resolvedLevel.entryFacing === 'left' ? 'left' : 'right';
    if (!isRespawn && !this.isWarpMapSwapActive && resolvedLevel.entryType === 'pipe') {
      const entryDir = resolvedLevel.entryPipeDir || 'up';
      this.marioState = 'pipe_exiting';
      this.pipeExitDir = entryDir;
      this.warpTimer = 0;
      if (entryDir === 'up') {
        const lipY = resolvedLevel.marioStart.y + 16;
        this.pipeClipLipY = lipY;
        this.pipeClipLipX = null;
        this.marioY = lipY;
      } else if (entryDir === 'down') {
        const lipY = resolvedLevel.marioStart.y;
        this.pipeClipLipY = lipY;
        this.pipeClipLipX = null;
        this.marioY = lipY - this.getMarioHeight();
      } else if (entryDir === 'right') {
        const lipX = resolvedLevel.marioStart.x;
        this.pipeClipLipX = lipX;
        this.pipeClipLipY = null;
        this.marioX = Math.max(0, lipX - 16);
        this.marioFacing = 'right';
      } else {
        const lipX = resolvedLevel.marioStart.x + 16;
        this.pipeClipLipX = lipX;
        this.pipeClipLipY = null;
        this.marioX = lipX;
        this.marioFacing = 'left';
      }
      if (this.isGameStarted) {
        this.sound.playPipe();
      }
    }
    this.marioInvulnerableTimer = isRespawn ? 40 : 0;
    if (this.localCoopEnabled) {
      const p2SpawnX = Math.max(8, Math.min(levelWidthPx - 24, this.marioX + 18));
      const p2SpawnY = this.marioY + Math.max(0, this.getMarioHeight() - 16);
      this.p2 = createInitialLocalCoopPlayer(p2SpawnX, p2SpawnY, 'small');
      this.p2Controls = createDefaultLocalCoopControls();
      this.p2PrevControls = createDefaultLocalCoopControls();
    } else {
      this.p2 = null;
    }
    this.stats.world =
      newLevel.isCustom && this.customCampaignLevels.length > 0
        ? `${this.customCampaignIndex + 1}/${this.customCampaignLevels.length}`
        : newLevel.id === 'world-1-1'
        ? '1-1'
        : newLevel.id === 'world-1-2'
        ? '1-2'
        : newLevel.id === 'world-2-2'
        ? '2-2'
        : newLevel.id === 'world-ghost'
        ? 'MANSÃO'
        : newLevel.id === 'world-1-4'
        ? '1-4'
        : newLevel.name;
    const timeBonus = this.difficulty === 'easy' ? 80 : this.difficulty === 'hard' ? -80 : 0;
    this.stats.time = Math.max(150, resolvedLevel.timeLimit + timeBonus);
    if (!isRespawn) {
      this.stageStartTimeLimitSec = this.stats.time;
    }
    this.stats.difficulty = this.difficulty;
    this.flagY = 3 * GameEngine.TILE_SIZE;

    const speedMult = resolvedLevel.enemySpeedMultiplier ?? 1;
    const bowserHp =
      resolvedLevel.smwNodeId === 'wiki-5-castelo'
        ? 6
        : resolvedLevel.singleplayerWorld !== undefined
        ? 3 + resolvedLevel.singleplayerWorld
        : 5 + Math.floor(((resolvedLevel.endlessStage || 1) - 1) / 5) * 2;
    this.enemySpawnManager.reset(resolvedLevel.endlessStage ?? 0, resolvedLevel.theme);

    // Load enemies (avoid spawning enemies directly on top of Mario's respawn position)
    this.enemies = resolvedLevel.enemies
      .filter(e => {
        if (!isRespawn || !this.activeCheckpoint) return true;
        return Math.abs(e.x - this.activeCheckpoint.x) > 20;
      })
      .map(e => this.buildEnemyFromPlacement(e, speedMult, bowserHp, resolvedLevel.bossName));

    // R1.16.1RZ.4: Yoshi (only from custom editor/debug; NEVER spawns inside castles)
    this.yoshis = [];
    this.yoshiTongueTimer = 0;
    this.yoshiTongueCooldown = 0;
    this.yoshiRemountGraceTimer = 0;
    if (isCastleStageForYoshi(resolvedLevel) || isRespawn) {
      this.marioOnYoshi = false;
    }
    this.stats.onYoshi = this.marioOnYoshi;
    if (!isCastleStageForYoshi(resolvedLevel) && Array.isArray(resolvedLevel.yoshis)) {
      resolvedLevel.yoshis.forEach(yPos => {
        this.spawnYoshiAt(yPos.x, yPos.y);
      });
    }

    // R1.19.1GX.5: Keys, Keyholes, and Portable Blue/Cyan P-Switches
    this.carryables = [];
    this.keyholes = [];
    this.heldCarryableId = null;
    this.heldShellEnemyId = null;
    this.pSwitchBlueTimer = 0;
    this.pSwitchTransformedBlocks = [];
    this.keyholeClearTimer = 0;
    this.keyholeTransitionActive = false;
    this.keyholeTotalTimer = 0;
    this.activeKeyholeId = null;
    this.keyholeKeyStartX = 0;
    this.keyholeKeyStartY = 0;
    this.keyholeKeyX = 0;
    this.keyholeKeyY = 0;
    this.keyholeHintCooldown = 0;
    if (Array.isArray(resolvedLevel.carryables)) {
      resolvedLevel.carryables.forEach(c => {
        this.spawnCarryableObject(c.kind, c.x, c.y);
      });
    }
    if (Array.isArray(resolvedLevel.keyholes)) {
      resolvedLevel.keyholes.forEach(k => {
        this.spawnKeyhole(k.x, k.y);
      });
    }

    // Place standalone coins as items
    this.items = [];
    resolvedLevel.coins.forEach(c => {
      this.items.push({
        id: this.nextEntityId++,
        type: 'coin',
        x: c.x,
        y: c.y,
        vx: 0,
        vy: 0,
        width: 16,
        height: 16,
        grounded: true,
        collected: false,
        emerging: false,
        emergeY: c.y,
      });
    });

    // R1.16.OV.4: Place 4 giant floating "W" Coins across playable stages
    const skipDefaultWCoins =
      resolvedLevel.id === 'smw-bonus-stage' ||
      resolvedLevel.id === 'secret-vault' ||
      resolvedLevel.id === 'smw-wiki-1-secret' ||
      Boolean(resolvedLevel.isCustom);
    const stageWCoins = resolvedLevel.isChunkStreamed
      ? (resolvedLevel.wCoins ?? []).slice(0, 4)
      : resolvedLevel.wCoins !== undefined
      ? resolvedLevel.wCoins.slice(0, 4)
      : skipDefaultWCoins
      ? []
      : computeStageWCoins(resolvedLevel);
    this.wCoinsTotal = resolvedLevel.isChunkStreamed && !skipDefaultWCoins ? 4 : stageWCoins.length;
    this.wCoinsCollected = this.collectedWCoinIndices.size;
    this.stats.wCoinsTotal = this.wCoinsTotal;
    this.stats.wCoinsCollected = this.wCoinsCollected;
    stageWCoins.forEach((wc, idx) => {
      if (this.collectedWCoinIndices.has(idx)) return;
      this.items.push({
        id: this.nextEntityId++,
        type: 'w_coin',
        x: wc.x,
        y: wc.y,
        vx: 0,
        vy: 0,
        width: 20,
        height: 26,
        grounded: false,
        collected: false,
        emerging: false,
        emergeY: wc.y,
        wCoinIndex: idx,
      });
    });

    this.fireballs = [];
    this.ridingPlatformId = null;
    this.floatingPlatforms = (resolvedLevel.floatingPlatforms ?? []).map(fp => {
      const phase = fp.phase ?? 0;
      const offset = Math.sin(phase) * fp.range;
      const initX = fp.axis === 'horizontal' ? fp.x + offset : fp.x;
      const initY = fp.axis === 'vertical' || fp.axis === 'bob' ? fp.y + offset : fp.y;
      const rawSpeed = Number.isFinite(fp.speed) ? Math.abs(fp.speed) : 0.035;
      const normalizedSpeed =
        rawSpeed >= 0.25
          ? Math.min(0.06, Math.max(0.025, rawSpeed * 0.032))
          : Math.max(0.005, Math.min(0.12, rawSpeed));
      return {
        id: this.nextEntityId++,
        originX: fp.x,
        originY: fp.y,
        x: initX,
        y: initY,
        prevX: initX,
        prevY: initY,
        dx: 0,
        dy: 0,
        width: fp.width,
        height: fp.height ?? 10,
        axis: fp.axis,
        range: fp.range,
        speed: normalizedSpeed,
        timer: phase,
      };
    });
    this.particleSystem.clear();
    this.generateBackgroundScenery();

    // Start background music only when gameplay has actually started
    if (this.isGameStarted) {
      this.startLevelMusic(resolvedLevel.theme);
    } else {
      this.sound.stopMusic();
    }

    if (
      !isRespawn &&
      notifyNetwork &&
      newLevel.id !== 'secret-vault' &&
      newLevel.id !== 'smw-wiki-1-secret' &&
      this.onLevelChanged
    ) {
      this.onLevelChanged(newLevel);
    }
  }

  public setEndlessSeed(seedInput: number | string) {
    this.endlessSeed = normalizeEndlessSeed(seedInput);
  }

  public setSingleplayerSeed(seedInput: number | string) {
    this.singleplayerSeed = normalizeEndlessSeed(seedInput);
  }

  private buildEnemyFromPlacement(
    e: { type: EnemyType; x: number; y: number; facing?: 'left' | 'right' },
    speedMult: number,
    bowserHp: number,
    bossName?: string
  ): Enemy {
    const facing: 'left' | 'right' = e.facing === 'right' ? 'right' : 'left';
    const dir = facing === 'right' ? 1 : -1;
    const { width, height } = EnemySpawnManager.getEnemyDimensions(e.type);
    return {
      id: this.nextEntityId++,
      type: e.type,
      x: e.x,
      y: e.y,
      vx: EnemySpawnManager.getInitialVelocity(e.type, speedMult, dir),
      vy: e.type === 'paratroopa' ? -2.8 : e.type === 'para_goomba' ? -2.2 : 0,
      width,
      height,
      alive: true,
      state: 'walk' as const,
      stateTimer: 0,
      facing,
      animFrame: 0,
      animTimer: 0,
      pipeOriginY: e.type === 'piranha' || e.type === 'lava_bubble' ? e.y : undefined,
      hp:
        e.type === 'bowser'
          ? bowserHp
          : e.type === 'bowser_jr'
          ? 4
          : e.type === 'chargin_chuck' || e.type === 'boom_boom'
          ? 3
          : e.type === 'rex' || e.type === 'wiggler' || e.type === 'sumo_bro'
          ? 2
          : undefined,
      hitFlashTimer: 0,
      homeY:
        e.type === 'thwomp' ||
        e.type === 'swoop' ||
        e.type === 'lakitu' ||
        e.type === 'chain_chomp' ||
        e.type === 'fuzzy' ||
        e.type === 'urchin'
          ? e.y
          : undefined,
      thwompPhase: e.type === 'thwomp' ? 'idle' : undefined,
      swoopPhase: e.type === 'swoop' ? 'hanging' : undefined,
      originX: e.x,
      fireTimer:
        e.type === 'bowser'
          ? 50
          : e.type === 'hammer_bro' || e.type === 'fire_bro' || e.type === 'boomerang_bro'
          ? 42
          : e.type === 'magikoopa' || e.type === 'sumo_bro' || e.type === 'bowser_jr'
          ? 68
          : e.type === 'lakitu'
          ? 95
          : undefined,
      bossName: e.type === 'bowser' ? bossName : undefined,
    };
  }

  public streamEndlessChunksIfNeeded(): number {
    return this.streamEndlessChunksAround(this.marioX);
  }

  public streamEndlessChunksAround(targetX: number): number {
    if (!this.level || !this.level.isChunkStreamed || this.isBonusStageActive) {
      return 0;
    }

    const chunkWidthTiles = this.level.chunkWidth ?? ENDLESS_CHUNK_WIDTH;
    const chunkWidthPx = chunkWidthTiles * GameEngine.TILE_SIZE;
    const totalChunks = this.level.totalChunks ?? Math.ceil(this.level.width / chunkWidthTiles);
    const lookAheadX = Math.max(targetX + 256, this.camera.x + GameEngine.NES_WIDTH + 192);
    let maxNeededChunk = Math.min(totalChunks - 1, Math.floor(lookAheadX / chunkWidthPx));

    const finishChunkCount =
      this.level.theme === 'underwater' || this.level.theme === 'ghost_house' ? 3 : 2;
    const finishStartChunk = totalChunks - finishChunkCount;
    if (maxNeededChunk >= finishStartChunk) {
      // Materialize all finish chunks together so warps/doors/flagpole/axe/castle are immediately ready
      maxNeededChunk = totalChunks - 1;
    }

    const speedMult = this.level.enemySpeedMultiplier ?? 1;
    const bowserHp = 5 + Math.floor(((this.level.endlessStage || 1) - 1) / 5) * 2;
    let streamedCount = 0;

    for (let ci = 0; ci <= maxNeededChunk; ci++) {
      const payload = materializeEndlessChunk(this.level, ci);
      if (!payload) continue;
      streamedCount++;

      // Update ceiling tile lookup columns for newly materialized slice
      if (
        this.level.theme === 'underground' ||
        this.level.theme === 'ghost_house' ||
        this.level.theme === 'castle'
      ) {
        const row0 = this.level.tiles[0];
        const row1 = this.level.tiles[1];
        for (let tx = payload.startCol; tx < payload.endCol; tx++) {
          const hasRow0 = Boolean(row0?.[tx] && this.isSolidTile(row0[tx]!.type));
          const hasRow1 = Boolean(row1?.[tx] && this.isSolidTile(row1[tx]!.type));
          this.ceilingTileColumns[tx] = hasRow0 || hasRow1;
        }
      }

      // Inject newly materialized enemies
      for (const e of payload.enemies) {
        this.enemies.push(this.buildEnemyFromPlacement(e, speedMult, bowserHp, this.level.bossName));
      }

      // Inject newly materialized coins
      for (const c of payload.coins) {
        this.items.push({
          id: this.nextEntityId++,
          type: 'coin',
          x: c.x,
          y: c.y,
          vx: 0,
          vy: 0,
          width: 16,
          height: 16,
          grounded: true,
          collected: false,
          emerging: false,
          emergeY: c.y,
        });
      }

      // Inject newly materialized W-Coins
      for (const wc of payload.wCoins) {
        if (this.collectedWCoinIndices.has(wc.index)) continue;
        this.items.push({
          id: this.nextEntityId++,
          type: 'w_coin',
          x: wc.x,
          y: wc.y,
          vx: 0,
          vy: 0,
          width: 20,
          height: 26,
          grounded: false,
          collected: false,
          emerging: false,
          emergeY: wc.y,
          wCoinIndex: wc.index,
        });
      }

      // Inject newly materialized floating platforms
      for (const fp of payload.floatingPlatforms) {
        const phase = fp.phase ?? 0;
        const offset = Math.sin(phase) * fp.range;
        const initX = fp.axis === 'horizontal' ? fp.x + offset : fp.x;
        const initY = fp.axis === 'vertical' || fp.axis === 'bob' ? fp.y + offset : fp.y;
        this.floatingPlatforms.push({
          id: this.nextEntityId++,
          originX: fp.x,
          originY: fp.y,
          x: initX,
          y: initY,
          prevX: initX,
          prevY: initY,
          dx: 0,
          dy: 0,
          width: fp.width,
          height: fp.height ?? 10,
          axis: fp.axis,
          range: fp.range,
          speed: fp.speed,
          timer: phase,
        });
      }

      // Generate deterministic scenery for this chunk slice
      this.appendBackgroundSceneryForRange(payload.startCol * GameEngine.TILE_SIZE, payload.endCol * GameEngine.TILE_SIZE);
    }

    if (streamedCount > 0) {
      this.stats.endlessChunksGenerated = this.level.generatedChunkIndices?.length ?? 0;
    }

    return streamedCount;
  }

  private appendBackgroundSceneryForRange(minX: number, maxX: number) {
    if (this.level.useBonusBackdrop || this.level.smwNodeId?.startsWith('wiki-switch-')) {
      return;
    }
    const seedBase = Math.abs(Math.floor((this.level.seed ?? 1001) + minX * 31)) >>> 0;
    const pseudo = (offset: number) => {
      const v = Math.sin(seedBase + offset * 12.9898) * 43758.5453;
      return v - Math.floor(v);
    };

    if (this.level.theme === 'underwater') {
      const waterEnd = this.level.dryFinishStartX ?? this.level.width * 16;
      if (minX < waterEnd) {
        const spanEnd = Math.min(maxX, waterEnd - 16);
        for (let x = minX + 24; x < spanEnd; x += 128) {
          this.sceneries.push({
            type: pseudo(x) > 0.5 ? 'seaweed_tall' : 'seaweed_short',
            x: x + pseudo(x + 1) * 20,
            y: 13 * 16,
          });
        }
      }
      if (
        this.level.dryFinishStartX !== undefined &&
        this.level.dryFinishStartX >= minX &&
        this.level.dryFinishStartX < maxX
      ) {
        this.sceneries.push(
          { type: 'cloud_med', x: this.level.dryFinishStartX + 48, y: 36 },
          { type: 'bush_small', x: this.level.dryFinishStartX + 24, y: 13 * 16 }
        );
      }
      return;
    }

    if (this.level.theme === 'ghost_house') {
      const mansionEnd = Math.min(
        this.level.dryFinishStartX ?? this.level.width * 16,
        Math.max(200, this.level.width * 16 - 240)
      );
      if (minX < mansionEnd) {
        for (let x = Math.max(48, minX + 16); x < Math.min(maxX, mansionEnd); x += 140) {
          this.sceneries.push({ type: 'ghost_window', x, y: 44 });
          this.sceneries.push({ type: 'ghost_chandelier', x: x + 68, y: 32 });
          if (Math.floor(x / 140) % 2 === 0) {
            this.sceneries.push({ type: 'ghost_portrait', x: x + 104, y: 74 });
          }
          this.sceneries.push({ type: 'ghost_mist', x: x + 16, y: 196 });
        }
      }
      if (
        this.level.dryFinishStartX !== undefined &&
        this.level.dryFinishStartX >= minX &&
        this.level.dryFinishStartX < maxX
      ) {
        this.sceneries.push(
          { type: 'cloud_med', x: this.level.dryFinishStartX + 48, y: 36 },
          { type: 'bush_small', x: this.level.dryFinishStartX + 24, y: 13 * 16 }
        );
      }
      return;
    }

    if (this.level.theme === 'overworld') {
      for (let x = minX; x < maxX; x += 220) {
        this.sceneries.push(
          {
            type: pseudo(x + 2) > 0.5 ? 'cloud_med' : 'cloud_large',
            x: x + pseudo(x + 3) * 32,
            y: 24 + pseudo(x + 4) * 32,
          },
          {
            type: pseudo(x + 5) > 0.5 ? 'hill_large' : 'hill_small',
            x: x + 60,
            y: 13 * 16,
          },
          {
            type: pseudo(x + 6) > 0.4 ? 'bush_large' : 'bush_small',
            x: x + 110,
            y: 13 * 16,
          }
        );
      }
    }
  }

  private generateBackgroundScenery() {
    this.sceneries = [];
    if (this.level.useBonusBackdrop || this.level.smwNodeId?.startsWith('wiki-switch-')) {
      return;
    }
    if (this.level.isChunkStreamed) {
      const chunkWidthPx = (this.level.chunkWidth ?? ENDLESS_CHUNK_WIDTH) * GameEngine.TILE_SIZE;
      const generated = this.level.generatedChunkIndices ?? [];
      for (const ci of generated) {
        this.appendBackgroundSceneryForRange(ci * chunkWidthPx, (ci + 1) * chunkWidthPx);
      }
      return;
    }
    if (this.level.theme === 'underwater') {
      const waterEnd = this.level.dryFinishStartX ?? this.level.width * 16;
      for (let x = 24; x < waterEnd - 32; x += 96 + Math.random() * 64) {
        this.sceneries.push({
          type: Math.random() > 0.5 ? 'seaweed_tall' : 'seaweed_short',
          x: x + Math.random() * 24,
          y: 13 * 16,
        });
      }
      if (this.level.dryFinishStartX !== undefined) {
        this.sceneries.push({
          type: 'cloud_med',
          x: this.level.dryFinishStartX + 48,
          y: 36,
        });
        this.sceneries.push({
          type: 'bush_small',
          x: this.level.dryFinishStartX + 24,
          y: 13 * 16,
        });
      }
      return;
    }

    if (this.level.theme === 'ghost_house') {
      const mansionEnd = Math.min(
        this.level.dryFinishStartX ?? this.level.width * 16,
        Math.max(200, this.level.width * 16 - 240)
      );
      for (let x = 48; x < mansionEnd; x += 140) {
        this.sceneries.push({ type: 'ghost_window', x, y: 44 });
        this.sceneries.push({ type: 'ghost_chandelier', x: x + 68, y: 32 });
        if ((Math.floor(x / 140) % 2) === 0) {
          this.sceneries.push({ type: 'ghost_portrait', x: x + 104, y: 74 });
        }
        this.sceneries.push({ type: 'ghost_mist', x: x + 16, y: 196 });
      }
    }

    if (this.level.theme !== 'overworld') {
      if (this.level.dryFinishStartX !== undefined) {
        this.sceneries.push({
          type: 'cloud_med',
          x: this.level.dryFinishStartX + 48,
          y: 36,
        });
        this.sceneries.push({
          type: 'bush_small',
          x: this.level.dryFinishStartX + 24,
          y: 13 * 16,
        });
      }
      return;
    }

    for (let x = 0; x < this.level.width * 16; x += 180 + Math.random() * 80) {
      // Cloud
      this.sceneries.push({
        type: Math.random() > 0.5 ? 'cloud_med' : 'cloud_large',
        x: x + Math.random() * 40,
        y: 24 + Math.random() * 32,
      });
      // Hill
      this.sceneries.push({
        type: Math.random() > 0.5 ? 'hill_large' : 'hill_small',
        x: x + 60,
        y: 13 * 16,
      });
      // Bush
      this.sceneries.push({
        type: Math.random() > 0.4 ? 'bush_large' : 'bush_small',
        x: x + 110,
        y: 13 * 16,
      });
    }
  }

  private getActiveCameraBounds(): { minX?: number; maxX?: number } | undefined {
    const levelWidthPx = this.level.width * GameEngine.TILE_SIZE;
    const isAutoScroll = Boolean(this.level.autoScroll && this.level.autoScroll !== 'none');
    const lockMinX = this.level.lockLeftScroll || isAutoScroll ? Math.max(0, this.cameraX) : 0;
    if (this.level.dryFinishStartX === undefined) {
      return this.level.lockLeftScroll || isAutoScroll ? { minX: lockMinX, maxX: levelWidthPx } : undefined;
    }
    if (this.hasExitedToDryFinish || this.marioX >= this.level.dryFinishStartX) {
      return { minX: Math.max(this.level.dryFinishStartX, lockMinX), maxX: levelWidthPx };
    }
    return {
      minX: lockMinX,
      maxX: Math.max(GameEngine.NES_WIDTH, this.level.dryFinishStartX),
    };
  }

  private isMarioUnderwater(): boolean {
    return (
      (this.level.theme === 'underwater' || Boolean(this.level.isWaterLevel)) &&
      (this.level.dryFinishStartX === undefined || this.marioX < this.level.dryFinishStartX)
    );
  }

  // --- GAME UPDATE LOOP ---
  public update(deltaMs: number) {
    if (this.isPaused) return;
    if (this.warpScreenFadeTimer > 0) {
      this.warpScreenFadeTimer--;
    }
    if (this.doorWarpCooldown > 0) {
      this.doorWarpCooldown--;
    }

    // R1.16.UF.4: Ignore any interactive/buffered controls until gameplay actually starts
    if (!this.isGameStarted) {
      this.controls = {
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        run: false,
        spinJump: false,
        select: false,
        pause: false,
      };
      this.prevControls = { ...this.controls };
      this.marioVx = 0;
      return;
    }

    // Easter Egg: Game screen is locked in "ILLEGAL INSTRUCTION" glitched state until Dev Button is pressed
    if (this.isIllegalInstructionBug) {
      this.illegalInstructionTimer++;
      this.updateCamera();
      this.prevControls = { ...this.controls };
      return;
    }

    // Check multiplayer game-over condition (someone ran out of lives)
    this.evaluateMultiplayerMatchEnd();
    if (this.isMultiplayerMatchOver) return;
    if (this.isGameOver) return;
    if (this.isEndingCreditsActive || this.isCampaignVictory) return;

    // Check pause button pressed (edge-triggered)
    if (this.controls.pause && !this.prevControls.pause) {
      this.togglePause();
      this.prevControls = { ...this.controls };
      return;
    }

    // Active SMW Message Box dialog pauses world/timer until player confirms (Jump/Run/Spin/Select/Click/Enter)
    if (this.activeMessageBoxText !== null) {
      this.activeMessageBoxTimer++;
      if (this.messageBoxDismissCooldown > 0) {
        this.messageBoxDismissCooldown--;
      } else {
        const jumpPressed =
          (Boolean(this.controls.jump) && !Boolean(this.prevControls.jump)) ||
          this.jumpBufferFrames > 0;
        const runPressed = Boolean(this.controls.run) && !Boolean(this.prevControls.run);
        const spinPressed =
          (Boolean(this.controls.spinJump) && !Boolean(this.prevControls.spinJump)) ||
          this.spinJumpBufferFrames > 0;
        const selectPressed = Boolean(this.controls.select) && !Boolean(this.prevControls.select);
        if (jumpPressed || runPressed || spinPressed || selectPressed) {
          this.dismissMessageBox();
        }
        if (this.jumpBufferFrames > 0) this.jumpBufferFrames--;
        if (this.spinJumpBufferFrames > 0) this.spinJumpBufferFrames--;
        if (this.smartTvHoldBoostFrames > 0) this.smartTvHoldBoostFrames--;
      }
      this.updateBlocks();
      this.particleSystem.update();
      this.prevControls = { ...this.controls };
      return;
    }

    // Intermission screen active (shows World and Lives counter)
    if (this.intermissionTimer > 0) {
      this.intermissionTimer--;
      if (this.controls.jump || this.controls.run) {
        this.intermissionTimer = 0;
      }
      this.prevControls = { ...this.controls };
      return;
    }

    // R1.16.OY.4: Impede uso do modo debug se alcançar o final da fase (mesmo que ativado)
    if (
      this.isGameStarted &&
      !this.isGameOver &&
      this.marioState !== 'dead' &&
      (this.isDebugMode || this.isDebugPlacementActive) &&
      this.enforceStageEndDebugLock(true)
    ) {
      // Debug mode forced off upon reaching stage end; continue normal update
    }

    // Sonic-Style Debug Mode Object Placement Cursor (free flying + manual item placement)
    if (
      this.isDebugMode &&
      this.isDebugPlacementActive &&
      this.isGameStarted &&
      !this.isStageClear &&
      !this.isGameOver &&
      this.marioState !== 'dead' &&
      !this.isDebugLockedAtStageEnd()
    ) {
      this.updateDebugPlacementCursor();
      this.enforceStageEndDebugLock(true);
      this.particleSystem.update();
      this.updateCamera();
      this.prevControls = { ...this.controls };
      return;
    }

    // Bonus Stage (SMW 9-block 1-UP roulette room)
    if (this.isBonusStageActive) {
      if (this.bonusStageFinishDelay > 0) {
        this.bonusStageFinishDelay--;
        if (this.marioGrowthTimer > 0) {
          this.marioGrowthTimer--;
        }

        // Let Mario settle cleanly onto the Bonus Room floor/blocks instead of freezing mid-air
        const settleHeight = this.getMarioHeight();
        this.marioVx = 0;
        this.isSpinJumping = false;
        this.spinJumpTimer = 0;
        this.marioVy = Math.min(5.5, this.marioVy + 0.42);
        this.marioY += this.marioVy;

        const settleBox: Rect = {
          x: this.marioX + 1,
          y: this.marioY,
          width: 14,
          height: settleHeight,
        };
        let landed = false;
        for (const t of this.getTilesIntersecting(settleBox)) {
          if (this.isBlockTileSolid(t.tile) && this.marioVy >= 0) {
            this.marioY = t.tileY * GameEngine.TILE_SIZE - settleHeight;
            this.marioVy = 0;
            this.marioGrounded = true;
            this.marioState = 'idle';
            landed = true;
            break;
          }
        }
        const maxFloorY = 13 * GameEngine.TILE_SIZE - settleHeight;
        if (!landed && this.marioY >= maxFloorY) {
          this.marioY = maxFloorY;
          this.marioVy = 0;
          this.marioGrounded = true;
          this.marioState = 'idle';
          landed = true;
        }
        if (!landed) {
          this.marioGrounded = false;
          this.marioState = this.marioVy < 0 ? 'jumping' : 'falling';
        }

        if (this.bonusStageFinishDelay <= 26) {
          this.bonusStageIrisProgress = Math.max(
            this.bonusStageIrisProgress,
            Math.min(1, (26 - Math.max(0, this.bonusStageFinishDelay)) / 24)
          );
        }

        this.particleSystem.update();
        this.updateBlocks();
        this.updateCamera();
        if (this.bonusStageFinishDelay <= 0) {
          this.finishSmwBonusStage();
        }
        this.prevControls = { ...this.controls };
        return;
      }

      const activeFaces = this.getActiveBonusFaces();
      for (const b of this.bonusStageBlocks) {
        if (!b.resolved) {
          b.timer++;
          if (b.timer >= 20) {
            b.timer = 0;
            b.faceIndex = (b.faceIndex + 1) % activeFaces.length;
          }
        }
      }

      if (this.bonusStageTimeFrames > 0) {
        this.bonusStageTimeFrames--;
        this.stats.time = Math.max(0, Math.ceil(this.bonusStageTimeFrames / 60));
        if (this.bonusStageTimeFrames <= 0) {
          this.bonusStageFinishDelay = 85;
          this.sound.playStageClear();
          const timeoutLabel =
            this.bonusStageLivesWon > 0
              ? `TEMPO! +${this.bonusStageLivesWon} VIDAS`
              : 'TEMPO! BONUS FIM!';
          this.particleSystem.emitScoreText(timeoutLabel, 24, 36, {
            maxLife: 85,
            vy: -0.25,
            color: '#fce078',
          });
          this.particleSystem.update();
          this.updateBlocks();
          this.updateCamera();
          this.prevControls = { ...this.controls };
          return;
        }
      }

      this.updateMario(deltaMs);
      this.particleSystem.update();
      this.updateBlocks();
      this.updateCamera();
      this.prevControls = { ...this.controls };
      return;
    }

    // SMW Goal Gate moving crossbar tape oscillator
    if (
      this.hasGoalPointsPost() &&
      !this.goalTapeCut &&
      !this.isStageClear &&
      this.marioState !== 'castle_walk' &&
      this.marioState !== 'castle_entered'
    ) {
      this.goalTapeY += this.goalTapeDir * 1.45;
      if (this.goalTapeY >= 184) {
        this.goalTapeY = 184;
        this.goalTapeDir = -1;
      } else if (this.goalTapeY <= 44) {
        this.goalTapeY = 44;
        this.goalTapeDir = 1;
      }
    }

    // Timer countdown & stage elapsed tracker (only when the player has actually started the game!)
    if (this.isGameStarted && !this.isStageClear && this.marioState !== 'dead') {
      if (
        !this.isBonusStageActive &&
        this.marioState !== 'castle_walk' &&
        this.marioState !== 'castle_entered' &&
        this.bridgeCollapseQueue.length === 0
      ) {
        this.stageElapsedMs += deltaMs;
      }
      if (!this.level.noTimeLimit) {
        this.timeAccumulator += deltaMs;
        if (this.timeAccumulator >= 600) {
          this.timeAccumulator = 0;
          if (this.stats.time > 0) {
            this.stats.time--;
            if (this.stats.time === 0) {
              if (this.isEditorImmortality && !this.isFiniteLivesEnforcedMode()) {
                this.stats.time = this.level.timeLimit || 400;
              } else {
                this.killMario();
              }
            }
          }
        }
      }
    }

    // Castle Axe bridge collapse animation
    if (this.bridgeCollapseQueue.length > 0) {
      this.bridgeCollapseTimer++;
      if (this.bridgeCollapseTimer % 2 === 0) {
        const nextTile = this.bridgeCollapseQueue.shift();
        if (nextTile) {
          this.level.tiles[nextTile.ty][nextTile.tx] = null;
          this.particleSystem.add({
            type: 'smoke',
            x: nextTile.tx * GameEngine.TILE_SIZE + 4,
            y: nextTile.ty * GameEngine.TILE_SIZE,
            vx: 0,
            vy: -0.6,
            life: 0,
            maxLife: 16,
          });
        }
        if (this.bridgeCollapseQueue.length === 0) {
          this.marioState = 'castle_walk';
          this.marioFacing = 'right';
          this.sound.playStageClear();
        }
      }
      this.updateEnemies();
      this.particleSystem.update();
      this.prevControls = { ...this.controls };
      return;
    }

    // SMW Keyhole Secret Exit transition sequence (authentic key lock-in + expanding keyhole + keyhole iris)
    if (this.keyholeClearTimer > 0) {
      this.keyholeClearTimer++;
      this.keyholeTotalTimer++;
      const activeKh = this.keyholes.find(k => k.id === this.activeKeyholeId);
      if (activeKh) {
        activeKh.animTimer++;
        const slideT = Math.min(1, this.keyholeTotalTimer / 11);
        const easedSlide = 1 - Math.pow(1 - slideT, 2);
        this.keyholeKeyX =
          this.keyholeKeyStartX + (activeKh.x - this.keyholeKeyStartX) * easedSlide;
        this.keyholeKeyY =
          this.keyholeKeyStartY + (activeKh.y + 4 - this.keyholeKeyStartY) * easedSlide;
        if (this.keyholeTotalTimer === 11) {
          this.spawnPowerUpSparkles(activeKh.x, activeKh.y + 4);
        }
      }
      this.marioVx = 0;
      this.marioVy = 0;
      this.particleSystem.update();
      this.updateCamera();
      if (this.keyholeClearTimer >= 45) {
        this.keyholeClearTimer = 0;
        this.finishStage();
      }
      this.prevControls = { ...this.controls };
      return;
    }

    // Update Blue P-Switch temporary coin->block timer (R1.19.1GX.5)
    if (this.pSwitchBlueTimer > 0 && !this.isStageClear && this.marioState !== 'dead') {
      this.pSwitchBlueTimer--;
      if (this.pSwitchBlueTimer <= 0) {
        this.revertBluePSwitchBlocks();
      }
    }
    if (this.keyholeHintCooldown > 0) {
      this.keyholeHintCooldown--;
    }
    if (this.entryConditionBannerTimer > 0) {
      this.entryConditionBannerTimer--;
    }

    // SMW SELECT button during active gameplay: release stored Reserve Box power-up ("Carteira")
    const selectPressed = Boolean(this.controls.select) && !Boolean(this.prevControls.select);
    if (
      selectPressed &&
      this.isGameStarted &&
      !this.isStageClear &&
      !this.isGameOver &&
      this.marioState !== 'dead'
    ) {
      this.dropReservePowerUp(true);
    }

    // Stream upcoming Endless Mode chunks on-demand as Mario/camera approaches
    this.streamEndlessChunksIfNeeded();

    // Update Floating Platforms (and carry Mario smoothly if riding one)
    this.updateFloatingPlatforms();

    // Update Mario
    this.updateMario(deltaMs);

    // R1.16.OY.4: Bloqueia imediatamente o Modo Debug se o personagem alcançar o final da fase
    if (this.isDebugMode || this.isDebugPlacementActive) {
      this.enforceStageEndDebugLock(true);
    }

    // Dynamic progressive enemy wave spawning (increases spawn frequency & adds faster enemies per cycle)
    if (
      this.isGameStarted &&
      !this.isStageClear &&
      this.marioState !== 'dead' &&
      this.marioState !== 'castle_walk' &&
      this.marioState !== 'castle_entered'
    ) {
      const dynamicSpawns = this.enemySpawnManager.update({
        level: this.level,
        cameraX: this.cameraX,
        nesWidth: GameEngine.NES_WIDTH,
        tileSize: GameEngine.TILE_SIZE,
        marioX: this.marioX,
        marioY: this.marioY,
        enemies: this.enemies,
        isSolidTile: type => this.isSolidTile(type),
        nextId: () => this.nextEntityId++,
      });
      if (dynamicSpawns.length > 0) {
        this.enemies.push(...dynamicSpawns);
      }
    }

    // Update Enemies
    this.updateEnemies();

    // Update Yoshis (R1.16.1RZ.4)
    this.updateYoshis();

    // Update Items
    this.updateItems();

    // Update Carryables (Keys, Blue/Cyan P-Switches) & Keyholes (R1.19.1GX.5)
    this.updateCarryablesAndKeyholes();

    // Update Fireballs & Enemy Projectiles
    this.updateFireballs();
    this.updateBossFireballs();
    this.updateHammerProjectiles();
    this.updateMagicProjectiles();

    // Ambient Wind Streaks when Lunar Magic Wind Mode is active
    if (
      this.isGameStarted &&
      (this.level.windMode === 'left' || this.level.windMode === 'right') &&
      !this.isBonusStageActive
    ) {
      this.windEffectTick++;
      if (this.windEffectTick % 7 === 0) {
        const dir = this.level.windMode === 'right' ? 1 : -1;
        this.particleSystem.add({
          type: 'dust',
          x: this.cameraX + (dir > 0 ? -8 : GameEngine.NES_WIDTH + 8),
          y: 28 + Math.random() * (GameEngine.NES_HEIGHT - 64),
          vx: dir * (2.6 + Math.random() * 1.4),
          vy: (Math.random() - 0.5) * 0.25,
          life: 0,
          maxLife: 48,
          color: 'rgba(255, 255, 255, 0.55)',
          size: 2,
          gravity: 0,
        });
      }
    }

    // Update Particles
    this.particleSystem.update();

    // Update Block Bumps
    this.updateBlocks();

    // Update Camera
    this.updateCamera();

    // Update Local 2-Player Co-op (P2 / Luigi)
    if (
      this.localCoopEnabled &&
      this.p2 &&
      this.isGameStarted &&
      !this.isPaused &&
      !this.isGameOver &&
      !this.isStageClear
    ) {
      this.updateLocalCoopPlayer();
    }

    this.prevControls = { ...this.controls };
    this.p2PrevControls = { ...this.p2Controls };
  }

  // --- MARIO UPDATE ---
  private updateMario(deltaMs: number) {
    // 1. Starman invincibility timer & trailing sparkle aura
    if (this.marioStarTimer > 0) {
      this.marioStarTimer--;
      if (
        this.marioStarTimer % 4 === 0 &&
        this.marioState !== 'dead' &&
        this.marioState !== 'castle_entered'
      ) {
        const starColors = ['#fce078', '#58f8f8', '#78f858', '#ff70b8'];
        this.particleSystem.add({
          type: 'sparkle',
          x: this.marioX + 2 + Math.random() * 12,
          y: this.marioY + 2 + Math.random() * Math.max(10, this.getMarioHeight() - 4),
          vx: (Math.random() - 0.5) * 0.9,
          vy: -0.5 - Math.random() * 0.6,
          life: 0,
          maxLife: 16,
          color: starColors[Math.floor((this.marioStarTimer / 4) % starColors.length)],
          size: 2,
        });
      }
      if (this.marioStarTimer === 0) {
        this.starComboCount = 0;
        if (
          !this.isStageClear &&
          this.marioState !== 'dead' &&
          this.marioState !== 'pole_slide' &&
          this.marioState !== 'castle_walk' &&
          this.marioState !== 'castle_entered' &&
          !this.isIllegalInstructionBug
        ) {
          this.startLevelMusic(this.level.theme);
        }
      }
    }

    if (this.marioFireThrowTimer > 0) {
      this.marioFireThrowTimer--;
    }
    if (this.yoshiRemountGraceTimer > 0) {
      this.yoshiRemountGraceTimer--;
    }
    if (this.yoshiTongueCooldown > 0) {
      this.yoshiTongueCooldown--;
    }
    if (this.isCastleLevel() && this.marioOnYoshi) {
      this.marioOnYoshi = false;
      this.yoshiTongueTimer = 0;
      this.stats.onYoshi = false;
    }

    // 2. Growth / Shrink freeze animations (pause post-damage invulnerability countdown until control resumes)
    if (this.marioGrowthTimer > 0) {
      this.marioGrowthTimer--;
      return;
    }
    if (this.marioShrinkTimer > 0) {
      this.marioShrinkTimer--;
      return;
    }

    // 3. Temporary post-damage invulnerability timer
    if (this.marioInvulnerableTimer > 0) {
      this.marioInvulnerableTimer--;
    }

    // 3. Death sequence (Authentic NES arc)
    if (this.marioState === 'dead') {
      this.marioDeathTimer++;
      // Frames 0-14: Mario freezes in place with dead sprite
      if (this.marioDeathTimer === 14) {
        this.marioVy = -7.5; // Upward hop
      } else if (this.marioDeathTimer > 14) {
        // Gravity pulls Mario down off screen (ignoring tiles and enemies)
        this.marioVy += 0.36;
        this.marioY += this.marioVy;
      }
      // After death jingle ends (~135 frames)
      if (this.marioDeathTimer > 135) {
        this.handleLifeLost();
      }
      return;
    }

    // 4. Pipe / Door entering animation
    if (this.marioState === 'pipe_entering') {
      this.warpTimer++;
      if (this.warpDir === 'door') {
        this.marioVx = 0;
        this.marioVy = 0;
        if (this.warpTimer >= 22) {
          this.finishPipeWarp();
        }
      } else if (this.warpDir === 'down') {
        this.marioVx = 0;
        this.marioY += 0.8;
        const sinkDoneY = (this.pipeClipLipY ?? this.marioY) + 2;
        if (this.marioY >= sinkDoneY || this.warpTimer >= 52) {
          this.finishPipeWarp();
        }
      } else if (this.warpDir === 'left') {
        this.marioVx = -0.75;
        this.marioX -= 0.75;
        this.marioFacing = 'left';
        this.marioAnimTimer++;
        if (this.marioAnimTimer >= 6) {
          this.marioAnimTimer = 0;
          this.marioAnimFrame = (this.marioAnimFrame + 1) % 3;
        }
        const enterDoneX = (this.pipeClipLipX ?? this.marioX) - 18;
        if (this.marioX <= enterDoneX || this.warpTimer >= 44) {
          this.finishPipeWarp();
        }
      } else {
        this.marioVx = 0.75;
        this.marioX += 0.75;
        this.marioFacing = 'right';
        this.marioAnimTimer++;
        if (this.marioAnimTimer >= 6) {
          this.marioAnimTimer = 0;
          this.marioAnimFrame = (this.marioAnimFrame + 1) % 3;
        }
        const enterDoneX = (this.pipeClipLipX ?? this.marioX) + 2;
        if (this.marioX >= enterDoneX || this.warpTimer >= 44) {
          this.finishPipeWarp();
        }
      }
      return;
    }

    // 4b. Pipe exiting animation (rising or sliding smoothly out of vertical/horizontal pipe)
    if (this.marioState === 'pipe_exiting') {
      this.warpTimer++;
      this.marioVx = 0;
      if (this.pipeExitDir === 'up') {
        this.marioY -= 0.75;
        const targetTopY = (this.pipeClipLipY ?? this.marioY) - this.getMarioHeight();
        if (this.marioY <= targetTopY || this.warpTimer >= 60) {
          this.marioY = targetTopY;
          this.marioVy = 0;
          this.marioGrounded = true;
          this.marioState = 'idle';
          this.pipeClipLipY = null;
          this.pipeClipLipX = null;
        }
      } else if (this.pipeExitDir === 'down') {
        this.marioY += 0.75;
        const targetTopY = this.pipeClipLipY ?? this.marioY;
        if (this.marioY >= targetTopY || this.warpTimer >= 48) {
          this.marioY = targetTopY;
          this.marioVy = 0;
          this.marioGrounded = false;
          this.marioState = 'falling';
          this.pipeClipLipY = null;
          this.pipeClipLipX = null;
        }
      } else if (this.pipeExitDir === 'left') {
        this.marioX -= 0.75;
        this.marioFacing = 'left';
        this.marioAnimTimer++;
        if (this.marioAnimTimer >= 6) {
          this.marioAnimTimer = 0;
          this.marioAnimFrame = (this.marioAnimFrame + 1) % 3;
        }
        const targetX = (this.pipeClipLipX ?? this.marioX) - 16;
        if (this.marioX <= targetX || this.warpTimer >= 48) {
          const minExitX =
            this.hasExitedToDryFinish && this.level.dryFinishStartX !== undefined
              ? this.level.dryFinishStartX
              : 0;
          this.marioX = Math.max(minExitX, targetX);
          const feetTy = Math.floor((this.marioY + this.getMarioHeight() + 1) / GameEngine.TILE_SIZE);
          const centerTx = Math.max(0, Math.min(this.level.width - 1, Math.floor((this.marioX + 8) / GameEngine.TILE_SIZE)));
          const belowTile = this.level.tiles[feetTy]?.[centerTx];
          const hasFloor = this.isBlockTileSolid(belowTile);
          this.marioGrounded = hasFloor;
          this.marioState = hasFloor ? 'idle' : 'falling';
          this.pipeClipLipY = null;
          this.pipeClipLipX = null;
        }
      } else {
        this.marioX += 0.75;
        this.marioFacing = 'right';
        this.marioAnimTimer++;
        if (this.marioAnimTimer >= 6) {
          this.marioAnimTimer = 0;
          this.marioAnimFrame = (this.marioAnimFrame + 1) % 3;
        }
        const targetX = this.pipeClipLipX ?? this.marioX;
        if (this.marioX >= targetX || this.warpTimer >= 48) {
          this.marioX = Math.min(this.level.width * GameEngine.TILE_SIZE - 16, targetX);
          const feetTy = Math.floor((this.marioY + this.getMarioHeight() + 1) / GameEngine.TILE_SIZE);
          const centerTx = Math.max(0, Math.min(this.level.width - 1, Math.floor((this.marioX + 8) / GameEngine.TILE_SIZE)));
          const belowTile = this.level.tiles[feetTy]?.[centerTx];
          const hasFloor = this.isBlockTileSolid(belowTile);
          this.marioGrounded = hasFloor;
          this.marioState = hasFloor ? 'idle' : 'falling';
          this.pipeClipLipY = null;
          this.pipeClipLipX = null;
        }
      }
      return;
    }

    // 5. Flagpole sliding animation
    if (this.marioState === 'pole_slide') {
      const bottomY = 12 * GameEngine.TILE_SIZE - this.getMarioHeight();
      if (this.marioY < bottomY) {
        this.marioY += 2.5;
        this.flagY = Math.min(bottomY + 8, this.flagY + 2.5);
      } else {
        // Drop off pole base block firmly down onto the real ground level (row 13)
        this.marioState = 'castle_walk';
        this.marioFacing = 'right';
        this.marioX = (Math.floor(this.level.flagX / GameEngine.TILE_SIZE) + 1) * GameEngine.TILE_SIZE;
        this.marioY = 13 * GameEngine.TILE_SIZE - this.getMarioHeight();
        this.sound.playStageClear();
      }
      return;
    }

    // 6. Castle walk & SMW Castle Door Entry animation
    if (this.marioState === 'castle_walk') {
      if (this.smwCastleEntryActive) {
        this.smwCastleEntryTimer++;
        const targetFloorY = 13 * GameEngine.TILE_SIZE - this.getMarioHeight();
        this.marioY = targetFloorY;
        if (this.smwCastleEntryTimer <= 14) {
          // Pause in victory pose directly in front of castle archway
          this.marioAnimFrame = 0;
        } else {
          // Step cleanly inside the dark arched doorway
          this.marioX = Math.min(this.smwCastleTargetX + 5, this.marioX + 0.16);
          this.marioAnimTimer++;
          if (this.marioAnimTimer >= 5) {
            this.marioAnimTimer = 0;
            this.marioAnimFrame = (this.marioAnimFrame + 1) % 3;
          }
          if (this.smwCastleEntryTimer >= 30) {
            this.smwCastleBannerProgress = Math.min(1, (this.smwCastleEntryTimer - 30) / 24);
          }
        }
        if (this.smwCastleEntryTimer >= 44) {
          this.marioVx = 0;
          this.finishStage();
        }
        return;
      }

      const targetFloorY = 13 * GameEngine.TILE_SIZE - this.getMarioHeight();
      if (this.marioY < targetFloorY) {
        this.marioY = Math.min(targetFloorY, this.marioY + 2.8);
      } else {
        this.marioY = targetFloorY;
      }
      this.marioX += 1.2;
      this.marioAnimTimer++;
      if (this.marioAnimTimer >= 6) {
        this.marioAnimTimer = 0;
        this.marioAnimFrame = (this.marioAnimFrame + 1) % 3;
      }

      // Enter castle door (or stop face-to-face in front of Toodle / Princesa Femboy on castle stages)
      const hasCastleGreeter = (this.castleToodleActive || this.castlePrincessActive) && this.level.theme === 'castle';
      const defaultCastleStopX =
        this.level.castleX > 0 && this.level.castleX < 99000
          ? this.level.castleX
          : Math.min((this.level.width - 2) * GameEngine.TILE_SIZE, this.level.flagX + 64);
      const targetStopX = this.castlePrincessActive && this.level.theme === 'castle'
        ? this.castlePrincessX - 24
        : this.castleToodleActive && this.level.theme === 'castle'
        ? this.castleToodleX - 24
        : defaultCastleStopX;
      if (this.marioX >= targetStopX) {
        if (hasCastleGreeter) {
          this.marioX = targetStopX;
        }
        if (this.gameMode === 'smw_world_map') {
          // R02.16.PG.4: Trigger authentic Super Mario World castle entry animation
          this.marioX = targetStopX;
          this.marioVx = 0;
          this.smwCastleTargetX = targetStopX;
          this.smwCastleEntryActive = true;
          this.smwCastleEntryTimer = 1;
          this.smwCastleBannerProgress = 0;
          this.sound.playPowerUpAppear();
          return;
        }
        this.marioVx = 0;
        this.finishStage();
      }
      return;
    }

    // 7. Castle entered & stage clear time tally countdown sequence
    if (this.marioState === 'castle_entered') {
      if (this.keyholeTransitionActive) {
        this.keyholeTotalTimer++;
        const activeKh = this.keyholes.find(k => k.id === this.activeKeyholeId);
        if (activeKh) {
          activeKh.animTimer++;
        }
      } else if (this.gameMode === 'smw_world_map') {
        this.smwCastleBannerProgress = Math.min(1, this.smwCastleBannerProgress + 0.045);
      }
      if (this.castleToodleActive) {
        this.castleToodleDialogueTimer++;
      }
      if (this.castlePrincessActive) {
        this.castlePrincessDialogueTimer++;
        if (this.castlePrincessDialogueTimer % 18 === 4) {
          this.spawnFemboyHeartParticle(
            this.castlePrincessX + 4 + (Math.random() * 14 - 7),
            this.castlePrincessY - 4
          );
        }
      }

      if (this.localStageCleared) {
        this.handleStageClearReadyToAdvance();
        return;
      }

      if (this.stageClearTallyDelay > 0) {
        this.stageClearTallyDelay--;
        return;
      }

      if (this.stats.time > 0) {
        // Tally remaining time into score points (+50 points per second)
        const step = this.stats.time > 200 ? 3 : this.stats.time > 60 ? 2 : 1;
        const dec = Math.min(this.stats.time, step);
        this.stats.time -= dec;
        this.stats.score += dec * 50;
        this.syncHighScore(this.stats.time === 0 || this.stats.time % 10 === 0);

        this.timeCountTickCounter++;
        if (this.timeCountTickCounter % 2 === 0 || dec > 1) {
          this.sound.playCountTick();
        }

        // Establish post-countdown delay once time points reach 0
        if (this.stats.time === 0) {
          this.stageClearDelayTimer = this.keyholeTransitionActive
            ? 36
            : this.castlePrincessActive
            ? 260
            : this.castleToodleActive
            ? 210
            : 90;
        }
        return;
      }

      // If time was already 0 before entering castle, wait once
      if (this.stageClearDelayTimer === 0) {
        this.stageClearDelayTimer = this.keyholeTransitionActive
          ? 36
          : this.castlePrincessActive
          ? 260
          : this.castleToodleActive
          ? 210
          : 60;
        return;
      }

      const activeDialogueTimer = this.castlePrincessActive
        ? this.castlePrincessDialogueTimer
        : this.castleToodleDialogueTimer;
      const skipPressed =
        (this.castleToodleActive || this.castlePrincessActive) &&
        activeDialogueTimer > 75 &&
        ((this.controls.jump && !this.prevControls.jump) || (this.controls.run && !this.prevControls.run));
      if (skipPressed) {
        this.stageClearDelayTimer = 0;
      } else {
        this.stageClearDelayTimer--;
      }

      if (this.gameMode === 'smw_world_map' && !this.pendingBonusStage && !this.keyholeTransitionActive) {
        if (this.stageClearDelayTimer <= 28) {
          this.smwCastleIrisProgress = Math.max(
            this.smwCastleIrisProgress,
            Math.min(1, (28 - Math.max(0, this.stageClearDelayTimer)) / 26)
          );
        }
      }

      if (this.stageClearDelayTimer <= 0) {
        if (this.pendingBonusStage && !this.isBonusStageActive) {
          this.startSmwBonusStage();
        } else {
          this.handleStageClearReadyToAdvance();
        }
      }
      return;
    }

    // --- Normal Player Control ---

    // Tanooki Tail Whip update
    if (this.tailWhipTimer > 0) {
      this.tailWhipTimer--;
      this.marioState = 'tail_whip';
      this.checkTailWhipCollisions();
      if (this.tailWhipTimer === 0) {
        this.marioState = this.marioGrounded ? 'idle' : 'falling';
      }
    }

    const isUnderwater = this.isMarioUnderwater();
    const isRunning = this.controls.run;
    const starBoost = this.marioStarTimer > 0 ? 1.15 : 1;
    const maxSpeed = (isUnderwater ? (isRunning ? 2.2 : 1.55) : (isRunning ? 3.4 : 2.0)) * starBoost;
    const accel = isUnderwater ? 0.13 : (isRunning ? 0.22 : 0.16);
    const groundCenterTx = Math.floor((this.marioX + 8) / GameEngine.TILE_SIZE);
    const groundUnderTy = Math.floor((this.marioY + this.getMarioHeight() + 2) / GameEngine.TILE_SIZE);
    const groundUnderTile =
      groundUnderTy >= 0 && groundUnderTy < this.level.height && groundCenterTx >= 0 && groundCenterTx < this.level.width
        ? this.level.tiles[groundUnderTy]?.[groundCenterTx]
        : null;
    const isOnIce =
      this.marioGrounded &&
      (groundUnderTile?.type === 'ice_block' || Boolean(this.level.slipperyFloor));
    const friction = isUnderwater
      ? this.marioGrounded
        ? 0.78
        : 0.92
      : this.marioGrounded
      ? isOnIce
        ? 0.96
        : 0.72
      : 0.90;

    // Tanooki Statue Mode: Holding Down in Tanooki suit turns into invulnerable statue
    this.isStatue = this.marioPower === 'tanooki' && this.controls.down && this.marioGrounded;

    const windDir =
      !this.isStatue && (this.level.windMode === 'left' || this.level.windMode === 'right')
        ? this.level.windMode === 'right'
          ? 1
          : -1
        : 0;

    // Horizontal Movement (cannot walk while statue)
    if (!this.isStatue && this.controls.left && !this.controls.right) {
      this.marioFacing = 'left';
      if (this.marioVx > 0.3) {
        // Skidding / Quick turn-around brake
        this.marioVx -= isUnderwater ? 0.25 : 0.45;
        this.marioState = 'skidding';
      } else {
        this.marioVx -= accel;
        if (this.marioVx < -maxSpeed) this.marioVx = -maxSpeed;
        if (this.tailWhipTimer <= 0) this.marioState = 'running';
      }
    } else if (!this.isStatue && this.controls.right && !this.controls.left) {
      this.marioFacing = 'right';
      if (this.marioVx < -0.3) {
        // Skidding / Quick turn-around brake
        this.marioVx += isUnderwater ? 0.25 : 0.45;
        this.marioState = 'skidding';
      } else {
        this.marioVx += accel;
        if (this.marioVx > maxSpeed) this.marioVx = maxSpeed;
        if (this.tailWhipTimer <= 0) this.marioState = 'running';
      }
    } else {
      // Natural Deceleration & Crisp Stop (skip snap-to-zero when wind pushes)
      this.marioVx *= friction;
      if (windDir === 0 && Math.abs(this.marioVx) < 0.25) {
        this.marioVx = 0;
        if (this.marioGrounded && this.tailWhipTimer <= 0) this.marioState = 'idle';
      } else if (windDir !== 0 && this.marioGrounded && this.tailWhipTimer <= 0) {
        this.marioState = 'idle';
      }
    }

    // Lunar Magic Wind Mode: continuous horizontal wind drift
    if (windDir !== 0) {
      const hasHorizInput = this.controls.left !== this.controls.right;
      const windPush = windDir * (hasHorizInput ? 0.05 : this.marioGrounded ? 0.12 : 0.16);
      const windCap = hasHorizInput ? maxSpeed * 1.15 : isOnIce ? 1.35 : 0.85;
      this.marioVx = Math.max(-windCap, Math.min(windCap, this.marioVx + windPush));
    }

      if (this.marioState === 'skidding' && this.marioGrounded && !isUnderwater && Math.abs(this.marioVx) > 0.9) {
        this.skidDustTimer++;
        if (this.skidDustTimer % 4 === 1) {
          this.particleSystem.emitSkidDust(this.marioX + 8, this.marioY + this.getMarioHeight(), this.marioVx);
        }
      } else {
        this.skidDustTimer = 0;
      }

      // Crouch (Super/Fire/Tanooki/Femboy/Cape)
    const wasCrouching = this.marioState === 'crouching';
    let isCrouching = this.controls.down && this.marioGrounded && this.marioPower !== 'small';
    let hasLowCeilingAbove = false;
    if (wasCrouching && this.marioPower !== 'small') {
      const standBox: Rect = {
        x: this.marioX + 1,
        y: this.marioY - 12,
        width: 14,
        height: 12,
      };
      hasLowCeilingAbove = this.getTilesIntersecting(standBox).some(t => this.isBlockTileSolid(t.tile));
    }
    if (!isCrouching && wasCrouching && this.marioPower !== 'small') {
      if (hasLowCeilingAbove) {
        isCrouching = true;
      } else {
        this.marioY -= 12;
      }
    } else if (isCrouching && !wasCrouching && this.marioPower !== 'small') {
      this.marioY += 12;
    }
    if (isCrouching) {
      this.marioState = 'crouching';
      this.marioVx *= 0.5; // firm brake while ducking
      if (Math.abs(this.marioVx) < 0.2) this.marioVx = 0;
    }

    // Jumping / Spin Jumping / Swimming (with jump buffer + coyote time + Smart TV short-pulse hold boost)
    const rawJumpPressed = Boolean(this.controls.jump) && !Boolean(this.prevControls.jump);
    const isSpinHeld = Boolean(this.controls.spinJump);
    const rawSpinPressed = isSpinHeld && !Boolean(this.prevControls.spinJump);

    if (rawJumpPressed) {
      this.jumpBufferFrames = Math.max(this.jumpBufferFrames, 7);
    }
    if (rawSpinPressed) {
      this.spinJumpBufferFrames = Math.max(this.spinJumpBufferFrames, 7);
    }
    if (this.marioGrounded) {
      this.coyoteFrames = 4;
    } else if (this.marioVy < 0 || this.marioVy >= 1.8) {
      this.coyoteFrames = 0;
    } else if (this.coyoteFrames > 0) {
      this.coyoteFrames--;
    }

    const canGroundJump = this.marioGrounded || (this.coyoteFrames > 0 && this.marioVy >= 0 && this.marioVy < 1.8);
    const jumpPressed = rawJumpPressed || this.jumpBufferFrames > 0;
    const spinPressed = rawSpinPressed || this.spinJumpBufferFrames > 0;
    const effectiveJumpHeld = Boolean(this.controls.jump) || this.smartTvHoldBoostFrames > 0;
    const effectiveSpinHeld = isSpinHeld || (this.isSpinJumping && this.smartTvHoldBoostFrames > 0);
    const jumpMult = this.marioPower === 'femboy' ? Math.SQRT2 : 1;

    if (
      this.marioOnYoshi &&
      !this.isStatue &&
      (spinPressed || (this.controls.down && jumpPressed && canGroundJump))
    ) {
      // Spin Jump key dismounts Yoshi anytime (even mid-air) with an authentic SMW Spin Jump; Crouch+Jump also dismounts
      if (isCrouching && this.marioPower !== 'small' && !hasLowCeilingAbove) {
        this.marioY -= 12;
      }
      this.dismountYoshi(false);
      this.marioVy = (spinPressed ? -7.2 : -6.8) * jumpMult;
      this.marioGrounded = false;
      this.coyoteFrames = 0;
      if (spinPressed) {
        this.spinJumpBufferFrames = 0;
      } else {
        this.jumpBufferFrames = 0;
      }
      this.marioState = 'jumping';
      if (spinPressed) {
        this.isSpinJumping = true;
        this.spinJumpTimer = 0;
        this.sound.playSpinJump();
        this.spawnPowerUpSparkles(this.marioX + 4, this.marioY + this.getMarioHeight() - 8);
      } else {
        this.isSpinJumping = false;
        this.spinJumpTimer = 0;
        this.sound.playJumpSuper();
      }
      this.onMultiplayerSyncNeeded?.();
    } else {
      if (isUnderwater) {
        this.isSpinJumping = false;
        this.spinJumpTimer = 0;
        if ((jumpPressed || spinPressed) && !this.isStatue) {
          if (isCrouching && this.marioPower !== 'small' && !hasLowCeilingAbove) {
            this.marioY -= 12;
          }
          if (!(isCrouching && hasLowCeilingAbove)) {
            this.marioVy = (isRunning ? -2.9 : -2.55) * jumpMult;
            this.marioGrounded = false;
            this.coyoteFrames = 0;
            this.jumpBufferFrames = 0;
            this.spinJumpBufferFrames = 0;
            this.marioState = 'jumping';
            this.sound.playSwim();
            this.particleSystem.emitBubble(
              this.marioX + (this.marioFacing === 'right' ? 12 : 2),
              this.marioY + 4,
              3,
              -0.65
            );
          }
        }

        // Gentle ambient bubbles while swimming
        if (Math.random() < 0.03) {
          this.particleSystem.emitBubble(
            this.marioX + (this.marioFacing === 'right' ? 12 : 2),
            this.marioY + 4,
            2,
            -0.5
          );
        }

        // Buoyant underwater gravity
        this.isFluttering = false;
        this.marioVy += 0.085;
        const maxUnderwaterFall = effectiveJumpHeld || isSpinHeld ? 1.1 : 1.65;
        if (this.marioVy > maxUnderwaterFall) this.marioVy = maxUnderwaterFall;
      } else {
        if (spinPressed && canGroundJump && !this.isStatue && !(isCrouching && hasLowCeilingAbove)) {
          if (isCrouching && this.marioPower !== 'small') {
            this.marioY -= 12;
          }
          const capeLaunchMult =
            this.marioPower === 'cape' && Math.abs(this.marioVx) >= 2.5 ? 1.08 : 1;
          const spinImpulse = (isRunning ? -7.6 : -6.8) * jumpMult * capeLaunchMult;
          this.particleSystem.emitJumpDust(this.marioX + 8, this.marioY + this.getMarioHeight(), this.marioVx);
          if (capeLaunchMult > 1) {
            this.spawnPowerUpSparkles(this.marioX, this.marioY + this.getMarioHeight() - 8);
          }
          this.marioVy = spinImpulse;
          this.marioGrounded = false;
          this.coyoteFrames = 0;
          this.spinJumpBufferFrames = 0;
          this.marioState = 'jumping';
          this.isSpinJumping = true;
          this.spinJumpTimer = 0;
          this.sound.playSpinJump();
        } else if (jumpPressed && canGroundJump && !this.isStatue && !(isCrouching && hasLowCeilingAbove)) {
          if (isCrouching && this.marioPower !== 'small') {
            this.marioY -= 12;
          }
          const capeLaunchMult =
            this.marioPower === 'cape' && Math.abs(this.marioVx) >= 2.5 ? 1.12 : 1;
          const jumpImpulse = (isRunning ? -8.4 : -7.4) * jumpMult * capeLaunchMult;
          this.particleSystem.emitJumpDust(this.marioX + 8, this.marioY + this.getMarioHeight(), this.marioVx);
          if (capeLaunchMult > 1) {
            this.spawnPowerUpSparkles(this.marioX, this.marioY + this.getMarioHeight() - 8);
          }
          this.marioVy = jumpImpulse;
          this.marioGrounded = false;
          this.coyoteFrames = 0;
          this.jumpBufferFrames = 0;
          this.marioState = 'jumping';
          this.isSpinJumping = false;
          this.spinJumpTimer = 0;

          if (this.marioPower === 'small') {
            this.sound.playJumpSmall();
          } else {
            this.sound.playJumpSuper();
          }
        }

        if (!this.marioGrounded && this.isSpinJumping) {
          this.spinJumpTimer++;
        }

        // Tanooki Flutter & Cape Glide: holding jump while descending slows fall speed cleanly (disabled during Spin Jump)
        this.isFluttering = false;
        if (!this.isSpinJumping && this.marioPower === 'cape' && !this.marioGrounded && this.controls.jump && this.marioVy > 0.25) {
          this.isFluttering = true;
          this.marioVy = Math.min(this.marioVy, 0.85); // wide buoyant cape glide
        } else if (!this.isSpinJumping && this.marioPower === 'tanooki' && !this.marioGrounded && this.controls.jump && this.marioVy > 0.5) {
          this.isFluttering = true;
          this.marioVy = Math.min(this.marioVy, 1.15); // gentle glide / flutter fall
        } else if (this.marioPower === 'cape' && !this.marioGrounded && this.controls.down) {
          // Cape Dive: pressing Down in midair accelerates descent
          this.marioVy = Math.min(7.0, this.marioVy + 0.22);
        }

        // Variable jump height: cut ascent when releasing jump / spin button (guarded by Smart TV short-pulse hold boost)
        if (!effectiveJumpHeld && !effectiveSpinHeld && this.marioVy < -2.5) {
          this.marioVy = -2.5;
        }

        // Gravity (Lunar Magic lowGravity scales vertical gravity to moon physics)
        const gravScale = this.level.lowGravity ? 0.62 : 1;
        const glideGravity = (this.marioPower === 'cape' ? 0.05 : 0.08) * gravScale;
        const gravity = this.isFluttering ? glideGravity : (this.marioVy < 0 ? 0.38 : 0.62) * gravScale;
        this.marioVy += gravity;
        const maxFall = this.level.lowGravity ? 5.0 : 7.0;
        if (this.marioVy > maxFall) this.marioVy = maxFall; // Terminal velocity
      }
    }

    if (this.jumpBufferFrames > 0) this.jumpBufferFrames--;
    if (this.spinJumpBufferFrames > 0) this.spinJumpBufferFrames--;
    if (this.smartTvHoldBoostFrames > 0) this.smartTvHoldBoostFrames--;

    // Check Pipe / Ghost House Door Warp: Down on vertical pipe, Right/Left on horizontal pipe, or Up on Ghost House door
    if (
      (this.marioGrounded && (this.controls.down || this.controls.right || this.controls.left || this.controls.up)) ||
      (isUnderwater && (this.controls.down || this.controls.right || this.controls.left))
    ) {
      if (this.checkPipeWarp()) {
        return;
      }
    }

    // R1.19.1GX.5: Release carried object/shell when Run button is released (or forced drop on Yoshi/Statue)
    if (this.isCarryingAnything()) {
      if (this.marioOnYoshi || this.isStatue) {
        this.releaseHeldObject(true);
      } else if (!this.controls.run) {
        this.releaseHeldObject(false);
      }
    }

    // Action button pressed (Run button):
    const runPressed = this.controls.run && !this.prevControls.run;
    if (this.marioOnYoshi && runPressed && this.yoshiTongueCooldown <= 0 && !this.isStatue) {
      this.yoshiTongueTimer = 14;
      this.yoshiTongueCooldown = 18;
      this.sound.playKick();
    } else if (runPressed && !this.isCarryingAnything()) {
      const activePlayerFireballs = this.fireballs.filter(
        fb => fb.alive && !fb.exploding && fb.color !== 'white'
      ).length;
      if (this.marioPower === 'fire' && activePlayerFireballs < 2) {
        this.shootFireball();
      } else if ((this.marioPower === 'tanooki' || this.marioPower === 'cape') && this.tailWhipTimer <= 0) {
        // Tanooki Tail Whip / Cape Spin 360 Sweep!
        this.tailWhipTimer = 18;
        this.sound.playKick();
      }
    }

    if (this.yoshiTongueTimer > 0) {
      this.yoshiTongueTimer--;
      this.checkYoshiTongueCollisions();
    }

    // Apply Velocity with AABB Collision
    this.moveMarioWithCollision();

    // Keep Mario beneath the water surface so he doesn't swim into the HUD
    if (isUnderwater && this.marioY < 24) {
      this.marioY = 24;
      if (this.marioVy < 0) this.marioVy = 0;
    }

    // Prevent passing Cave / Ghost House / Castle stages on top of the ceiling or jumping excessively high
    // (Exempt when Developer Mode / Cheat Mode is active)
    if (!this.isCheatActive && !this.isStageClear) {
      const minTX = Math.max(0, Math.min(this.level.width - 1, Math.floor((this.marioX + 1) / GameEngine.TILE_SIZE)));
      const maxTX = Math.max(0, Math.min(this.level.width - 1, Math.floor((this.marioX + 14) / GameEngine.TILE_SIZE)));
      const inCeilingTheme =
        this.level.theme === 'underground' ||
        this.level.theme === 'ghost_house' ||
        this.level.theme === 'castle';
      const overlapsCeilingSpan =
        inCeilingTheme && (Boolean(this.ceilingTileColumns[minTX]) || Boolean(this.ceilingTileColumns[maxTX]));
      const jumpedTooHigh =
        (overlapsCeilingSpan && this.marioY < -2) ||
        ((this.level.theme === 'underground' || this.level.theme === 'ghost_house') && this.marioY < -56) ||
        this.marioY < -80;

      if (jumpedTooHigh) {
        if (this.isEditorImmortality && !this.isFiniteLivesEnforcedMode()) {
          this.marioY = overlapsCeilingSpan ? 34 : 2;
          this.marioVy = 2.5;
          this.marioInvulnerableTimer = Math.max(this.marioInvulnerableTimer, 45);
          this.sound.playPipe();
          this.particleSystem.emitScoreText('IMORTAL', this.marioX, Math.max(20, this.marioY), {
            maxLife: 30,
            vy: -0.9,
          });
          return;
        }
        this.marioY = Math.max(0, this.marioY);
        this.particleSystem.emitScoreText('ALTO DEMAIS!', this.marioX - 18, Math.max(20, this.marioY + 12), {
          maxLife: 50,
          vy: -0.8,
        });
        this.killMario(false);
        return;
      }
    }

    // Animation frames update
    if (this.marioGrounded) {
      if (Math.abs(this.marioVx) > 0.1) {
        const frameInterval = isRunning ? 4 : 7;
        this.marioAnimTimer++;
        if (this.marioAnimTimer >= frameInterval) {
          this.marioAnimTimer = 0;
          this.marioAnimFrame = (this.marioAnimFrame + 1) % 3;
        }
      } else {
        this.marioAnimFrame = 0;
      }
    } else {
      this.marioState = this.marioVy < 0 ? 'jumping' : 'falling';
    }

    // Flagpole Collision Check
    this.checkFlagpoleCollision();

    // Castle Lava & Axe Tile Collision Checks
    const hazardCheckBox = this.getMarioHitbox();
    const overlappingTiles = this.getTilesIntersecting(hazardCheckBox);
    for (const t of overlappingTiles) {
      if (t.tile.type === 'axe' && !this.isStageClear && this.bridgeCollapseQueue.length === 0) {
        this.triggerCastleAxeClear(t.tileX, t.tileY);
        return;
      }
      if (t.tile.type === 'lava') {
        if (this.isEditorImmortality && !this.isFiniteLivesEnforcedMode()) {
          this.marioVy = -6.5;
          this.marioInvulnerableTimer = Math.max(this.marioInvulnerableTimer, 45);
          this.sound.playPipe();
          return;
        }
        this.killMario(true);
        return;
      }
      if ((t.tile.type as string) === 'spike') {
        if (this.isSpinJumping && this.marioVy >= 0) {
          this.marioY = Math.min(this.marioY, t.tileY * GameEngine.TILE_SIZE - this.getMarioHeight());
          this.triggerSpinBounce(t.tileX * GameEngine.TILE_SIZE + 8, t.tileY * GameEngine.TILE_SIZE);
          break;
        }
        this.damageMario();
        return;
      }
    }

    // Checkpoint Activation Check
    if (this.level.checkpoints && this.level.checkpoints.length > 0) {
      this.level.checkpoints.forEach((cp, idx) => {
        if (!this.activatedCheckpointIndices.has(idx) && this.marioX >= cp.x) {
          this.activatedCheckpointIndices.add(idx);
          this.activeCheckpoint = { ...cp.respawnPos };
          this.persistActiveCheckpointForStage(this.level);
          this.sound.playPowerUpEat();
          this.particleSystem.emitScoreText('CHECKPOINT!', this.marioX - 24, this.marioY - 20, {
            maxLife: 60,
            vy: -1.0,
          });
        }
      });
    }

    // Record safe grounded coordinates for developer recovery
    if (
      this.marioGrounded &&
      this.marioY > 0 &&
      this.marioY < GameEngine.NES_HEIGHT - 24
    ) {
      this.lastSafeGroundPos = { x: this.marioX, y: this.marioY };
    }

    // Check Pit Fall Death (Abyss)
    if (this.marioY > GameEngine.NES_HEIGHT + 16) {
      const isDeveloperModeActive = this.isCheatActive || this.isDebugMode;
      if (isDeveloperModeActive && !this.isEditorImmortality && this.controls.run && !this.isStageClear) {
        // Easter Egg (Developer Mode only): Falling into the abyss while holding Run triggers "ILLEGAL INSTRUCTION" glitched screen
        this.triggerIllegalInstructionBug();
        return;
      }
      if (this.isEditorImmortality && !this.isFiniteLivesEnforcedMode()) {
        this.marioY = GameEngine.NES_HEIGHT - 18;
        this.marioVy = -9.5;
        this.marioInvulnerableTimer = Math.max(this.marioInvulnerableTimer, 60);
        if (this.marioPower === 'small') {
          this.sound.playJumpSmall();
        } else {
          this.sound.playJumpSuper();
        }
      } else {
        this.killMario(true);
      }
    }
  }

  // --- COLLISION RESOLUTION ---
  private moveMarioWithCollision() {
    const width = 14;
    const height = this.getMarioHeight();

    // Horizontal Movement
    this.marioX += this.marioVx;

    // Clamp within level horizontal bounds (and prevent returning past dryFinishStartX after exiting water/mansion)
    if (
      !this.hasExitedToDryFinish &&
      this.level.dryFinishStartX !== undefined &&
      this.marioX >= this.level.dryFinishStartX
    ) {
      this.hasExitedToDryFinish = true;
    }
    const dryMinX =
      this.hasExitedToDryFinish && this.level.dryFinishStartX !== undefined
        ? this.level.dryFinishStartX
        : 0;
    const isAutoScroll = Boolean(this.level.autoScroll && this.level.autoScroll !== 'none');
    const minMarioX =
      this.level.lockLeftScroll || isAutoScroll ? Math.max(dryMinX, this.cameraX) : dryMinX;
    if (this.marioX < minMarioX) {
      this.marioX = minMarioX;
      if (this.marioVx < 0) this.marioVx = 0;
    }
    const maxMarioX = isAutoScroll
      ? Math.min(this.level.width * GameEngine.TILE_SIZE - 16, this.cameraX + GameEngine.NES_WIDTH - 16)
      : this.level.width * GameEngine.TILE_SIZE - 16;
    if (this.marioX > maxMarioX) {
      this.marioX = maxMarioX;
      if (this.marioVx > 0) this.marioVx = 0;
    }

    // Check horizontal tile collisions
    const marioBoxH: Rect = {
      x: this.marioX + 1,
      y: this.marioY,
      width: width,
      height: height - 2,
    };

    const tilesH = this.getTilesIntersecting(marioBoxH);
    for (const t of tilesH) {
      if (this.isBlockTileSolid(t.tile)) {
        if (this.marioVx > 0) {
          this.marioX = t.tileX * GameEngine.TILE_SIZE - (width + 1);
        } else if (this.marioVx < 0) {
          this.marioX = (t.tileX + 1) * GameEngine.TILE_SIZE - 1;
        }
        this.marioVx = 0;
        break;
      }
    }

    // Vertical Movement
    const prevMarioY = this.marioY;
    const wasGrounded = this.marioGrounded;
    this.marioY += this.marioVy;
    this.marioGrounded = false;

    // Detect and reveal 'hidden' mystery blocks that only appear when Mario jumps into them from below
    if (this.marioVy < 0) {
      const currHeadTY = Math.floor(this.marioY / GameEngine.TILE_SIZE);
      const prevHeadTY = Math.floor(prevMarioY / GameEngine.TILE_SIZE);
      const minTX = Math.floor((this.marioX + 2) / GameEngine.TILE_SIZE);
      const maxTX = Math.floor((this.marioX + width - 2) / GameEngine.TILE_SIZE);

      let foundHidden = false;
      // Search from bottom-most tile upwards to find the ceiling block Mario jumped into
      for (let ty = prevHeadTY; ty >= currHeadTY && !foundHidden; ty--) {
        if (ty < 0 || ty >= this.level.height) continue;
        for (let tx = minTX; tx <= maxTX; tx++) {
          if (tx < 0 || tx >= this.level.width) continue;
          const block = this.level.tiles[ty][tx];
          if (block && block.invisible) {
            const blockBottomY = (ty + 1) * GameEngine.TILE_SIZE;
            if (prevMarioY >= blockBottomY - 4) {
              // Reveal the hidden mystery block!
              block.invisible = false;
              this.marioY = blockBottomY;
              this.marioVy = 0;
              this.hitBlock(tx, ty, block);
              foundHidden = true;
              break;
            }
          }
        }
      }
    }

    const marioBoxV: Rect = {
      x: this.marioX + 1,
      y: this.marioY,
      width: width,
      height: height,
    };

    const tilesV = this.getTilesIntersecting(marioBoxV);
    for (const t of tilesV) {
      if (this.isBlockTileSolid(t.tile)) {
        if (this.marioVy > 0) {
          // Landing on floor
          const impactVy = this.marioVy;
          if ((t.tile.type as string) === 'spike' && this.isSpinJumping) {
            this.marioY = t.tileY * GameEngine.TILE_SIZE - height;
            this.triggerSpinBounce(t.tileX * GameEngine.TILE_SIZE + 8, t.tileY * GameEngine.TILE_SIZE);
            break;
          }
          if (t.tile.type === 'turn_block' && this.isSpinJumping) {
            const tilePxX = t.tileX * GameEngine.TILE_SIZE;
            const tilePxY = t.tileY * GameEngine.TILE_SIZE;
            if (t.tile.content === 'coin' || (t.tile.coinsLeft ?? 0) > 0) {
              this.spawnCoin(tilePxX, tilePxY - 16);
            }
            this.level.tiles[t.tileY][t.tileX] = null;
            this.spinningTiles.delete(`${t.tileX},${t.tileY}`);
            this.sound.playBrickBreak();
            this.createBrickDebris(tilePxX, tilePxY);
            this.addScore(50, tilePxX, tilePxY);
            this.triggerScreenShake(2.8, 7);
            this.recordAchievementProgress('bricks_broken', 1);
            this.marioY = tilePxY - height;
            const holdBoost = Boolean(this.controls.spinJump || this.controls.jump);
            this.marioVy = holdBoost ? -4.8 : -3.6;
            this.marioGrounded = false;
            this.isSpinJumping = true;
            this.marioState = 'jumping';
            this.stompComboCount = 0;
            break;
          }
          if (t.tile.type === 'note_block') {
            this.marioY = t.tileY * GameEngine.TILE_SIZE - height;
            const highJump = Boolean(this.controls.jump || this.controls.spinJump);
            this.marioVy = highJump ? -8.8 : -5.6;
            this.marioGrounded = false;
            this.isSpinJumping = false;
            this.spinJumpTimer = 0;
            this.stompComboCount = 0;
            t.tile.bumpOffset = 4;
            t.tile.bumpVel = 1.6;
            this.sound.playNoteBlockBounce();
            this.particleSystem.emitNoteBlockNotes(
              t.tileX * GameEngine.TILE_SIZE + 8,
              t.tileY * GameEngine.TILE_SIZE
            );
            this.marioState = 'jumping';
            break;
          }
          this.marioY = t.tileY * GameEngine.TILE_SIZE - height;
          this.marioVy = 0;
          this.marioGrounded = true;
          this.isSpinJumping = false;
          this.spinJumpTimer = 0;
          this.stompComboCount = 0;

          // Heavy Landing Screen-Shake: triggers when falling from high drops (impactVy >= 5.5) or slamming down as Tanooki Statue
          if (impactVy >= 5.5 || this.isStatue) {
            const intensity = this.isStatue ? 4.5 : Math.min(5.0, (impactVy - 4.5) * 2.2);
            this.triggerScreenShake(intensity, 12);
            this.sound.playBump();
            this.particleSystem.emitLandingDust(this.marioX + 8, this.marioY + height, true);
          } else if (!wasGrounded && impactVy >= 1.5 && this.level.theme !== 'underwater') {
            this.particleSystem.emitLandingDust(this.marioX + 8, this.marioY + height, false);
          }

          // Femboy Extra Ability: landing on the ground unleashes 2 pure white fireballs from both sides
          const minLandingVy = this.level.theme === 'underwater' ? 0.5 : 0.9;
          if (
            this.marioPower === 'femboy' &&
            !wasGrounded &&
            impactVy >= minLandingVy &&
            !this.isStageClear &&
            this.marioState !== 'dead'
          ) {
            this.spawnFemboyGroundFireballs();
          }

          if (this.marioState === 'jumping' || this.marioState === 'falling') {
            this.marioState = Math.abs(this.marioVx) > 0.1 ? 'running' : 'idle';
          }

          const switchTile = tilesV.find(x => this.getSwitchTileColor(x.tile.type) !== null);
          if (switchTile && !this.isStageClear) {
            this.activateSmwSwitch(
              switchTile.tileX,
              switchTile.tileY,
              switchTile.tile
            );
          }
        } else if (this.marioVy < 0) {
          // Bumping head on ceiling / block
          this.marioY = (t.tileY + 1) * GameEngine.TILE_SIZE;
          this.marioVy = 0;
          this.hitBlock(t.tileX, t.tileY, t.tile);
        }
        break;
      }
    }

    // One-way top landing check on floating platforms
    this.ridingPlatformId = null;
    if (!this.marioGrounded && this.marioVy >= 0 && this.floatingPlatforms.length > 0) {
      const mLeft = this.marioX + 1;
      const mRight = mLeft + width;
      for (const plat of this.floatingPlatforms) {
        if (mRight > plat.x + 1 && mLeft < plat.x + plat.width - 1) {
          if (prevMarioY + height <= plat.prevY + 6 && this.marioY + height >= plat.y) {
            const impactVy = this.marioVy;
            this.marioY = plat.y - height;
            this.marioVy = 0;
            this.marioGrounded = true;
            this.isSpinJumping = false;
            this.spinJumpTimer = 0;
            this.ridingPlatformId = plat.id;
            this.stompComboCount = 0;

            if (!wasGrounded && impactVy >= 1.5 && this.level.theme !== 'underwater') {
              this.particleSystem.emitLandingDust(this.marioX + 8, this.marioY + height, false);
            }
            if (
              this.marioPower === 'femboy' &&
              !wasGrounded &&
              impactVy >= 0.9 &&
              !this.isStageClear &&
              this.marioState !== 'dead'
            ) {
              this.spawnFemboyGroundFireballs();
            }
            if (this.marioState === 'jumping' || this.marioState === 'falling') {
              this.marioState = Math.abs(this.marioVx) > 0.1 ? 'running' : 'idle';
            }
            break;
          }
        }
      }
    }
  }

  private updateFloatingPlatforms() {
    if (this.floatingPlatforms.length === 0) {
      this.ridingPlatformId = null;
      return;
    }

    let carriedPlat: (typeof this.floatingPlatforms)[number] | null = null;
    for (const plat of this.floatingPlatforms) {
      plat.prevX = plat.x;
      plat.prevY = plat.y;
      plat.timer += plat.speed;
      const offset = Math.sin(plat.timer) * plat.range;
      plat.x = plat.axis === 'horizontal' ? plat.originX + offset : plat.originX;
      plat.y = plat.axis === 'vertical' || plat.axis === 'bob' ? plat.originY + offset : plat.originY;
      plat.dx = plat.x - plat.prevX;
      plat.dy = plat.y - plat.prevY;
      if (this.ridingPlatformId === plat.id) {
        carriedPlat = plat;
      }
    }

    if (
      carriedPlat &&
      this.marioState !== 'dead' &&
      this.marioState !== 'pole_slide' &&
      this.marioState !== 'castle_walk' &&
      this.marioState !== 'castle_entered'
    ) {
      this.marioX += carriedPlat.dx;
      this.marioY += carriedPlat.dy;
      const minMarioX =
        this.hasExitedToDryFinish && this.level.dryFinishStartX !== undefined
          ? this.level.dryFinishStartX
          : 0;
      const maxMarioX = this.level.width * GameEngine.TILE_SIZE - 16;
      if (this.marioX < minMarioX) this.marioX = minMarioX;
      if (this.marioX > maxMarioX) this.marioX = maxMarioX;
    }
  }

  private hitBlock(tx: number, ty: number, block: BlockTile) {
    if (block.bumpOffset !== 0) return;

    const wasInvisible = !!block.invisible;
    // Permanently reveal hidden block
    block.invisible = false;

    // Trigger bump animation
    block.bumpOffset = 0;
    block.bumpVel = -4;

    // Defeat any enemy standing on this block
    const blockTopY = ty * GameEngine.TILE_SIZE;
    const blockCenterX = (tx + 0.5) * GameEngine.TILE_SIZE;
    this.enemies.forEach(e => {
      if (
        e.alive &&
        e.y + e.height >= blockTopY - 4 &&
        e.y + e.height <= blockTopY + 4 &&
        e.x + e.width > tx * GameEngine.TILE_SIZE &&
        e.x < (tx + 1) * GameEngine.TILE_SIZE
      ) {
        e.alive = false;
        e.state = 'flipped';
        e.vy = -5;
        this.sound.playKick();
        this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
        this.addScore(100, e.x, e.y);
        this.recordEnemyDefeat(e.type);
      }
    });

    // Bounce any active Mushroom / 1-UP / Starman resting on top of the bumped block
    this.items.forEach(item => {
      if (
        !item.collected &&
        !item.emerging &&
        (item.type === 'mushroom' || item.type === '1up' || item.type === 'star') &&
        item.y + item.height >= blockTopY - 4 &&
        item.y + item.height <= blockTopY + 4 &&
        item.x + item.width > tx * GameEngine.TILE_SIZE &&
        item.x < (tx + 1) * GameEngine.TILE_SIZE
      ) {
        item.vy = -3.8;
        const itemCenterX = item.x + item.width / 2;
        if (Math.abs(itemCenterX - blockCenterX) > 2) {
          item.vx = itemCenterX < blockCenterX ? -Math.abs(item.vx || 1.2) : Math.abs(item.vx || 1.2);
        }
      }
    });

    // Hidden mystery blocks & question blocks reveal as question_empty and dispense contents
    if (wasInvisible || block.type === 'question') {
      block.type = 'question_empty';
      this.spawnBlockContent(tx, ty, block.content);
      block.content = 'none';

      if (wasInvisible) {
        // Secret discovery sparkles
        this.particleSystem.add({
          type: 'sparkle',
          x: tx * GameEngine.TILE_SIZE + 4,
          y: ty * GameEngine.TILE_SIZE + 4,
          vx: 0,
          vy: -1.5,
          life: 0,
          maxLife: 30,
        });
      }
      return;
    }

    const exclamColor = this.getExclamBlockColor(block.type);
    if (exclamColor) {
      if (!this.isSwitchUnlocked(exclamColor)) return;
      block.type = 'question_empty';
      block.content = 'none';
      if (exclamColor === 'yellow') {
        this.spawnDirectMushroom(tx, ty);
      } else {
        const rewardItem = this.getExclamRewardItem(exclamColor);
        this.spawnBlockContent(tx, ty, rewardItem);
      }
      this.particleSystem.add({
        type: 'sparkle',
        x: tx * GameEngine.TILE_SIZE + 4,
        y: ty * GameEngine.TILE_SIZE + 4,
        vx: 0,
        vy: -1.4,
        life: 0,
        maxLife: 24,
      });
      return;
    }

    if (block.type === 'message_block') {
      this.openMessageBox(block.message);
      this.particleSystem.add({
        type: 'sparkle',
        x: tx * GameEngine.TILE_SIZE + 4,
        y: ty * GameEngine.TILE_SIZE + 4,
        vx: 0,
        vy: -1.2,
        life: 0,
        maxLife: 20,
      });
      return;
    }

    if (block.type === 'bonus_block') {
      this.resolveBonusStageBlock(tx, ty, block);
      return;
    }

    if (block.type === 'note_block') {
      this.sound.playNoteBlockBounce();
      this.particleSystem.emitNoteBlockNotes(tx * GameEngine.TILE_SIZE + 8, ty * GameEngine.TILE_SIZE);
      if (block.coinsLeft && block.coinsLeft > 0) {
        block.coinsLeft--;
        this.spawnCoin(tx * GameEngine.TILE_SIZE, (ty - 1) * GameEngine.TILE_SIZE);
      } else if (block.content && block.content !== 'none') {
        this.spawnBlockContent(tx, ty, block.content);
        block.content = 'none';
      }
      return;
    }

    if (block.type === 'turn_block') {
      if ((block.spinTimer ?? 0) > 0) return;
      if (block.coinsLeft && block.coinsLeft > 0) {
        block.coinsLeft--;
        this.spawnCoin(tx * GameEngine.TILE_SIZE, (ty - 1) * GameEngine.TILE_SIZE);
        this.particleSystem.emitBrickBumpDust(tx * GameEngine.TILE_SIZE, ty * GameEngine.TILE_SIZE, this.level.theme);
        if (block.coinsLeft > 0) {
          return;
        }
      } else if (block.content === 'coin') {
        this.spawnCoin(tx * GameEngine.TILE_SIZE, (ty - 1) * GameEngine.TILE_SIZE);
        block.content = 'none';
      } else if (block.content && block.content !== 'none') {
        this.spawnBlockContent(tx, ty, block.content);
        block.content = 'none';
        block.type = 'question_empty';
        return;
      } else {
        this.sound.playBump();
        this.particleSystem.emitBrickBumpDust(tx * GameEngine.TILE_SIZE, ty * GameEngine.TILE_SIZE, this.level.theme);
      }
      block.spinTimer = 240;
      block.spinMaxTimer = 240;
      this.spinningTiles.add(`${tx},${ty}`);
      return;
    }

    if (block.type === 'brick' || block.type === 'underground_brick' || block.type === 'ghost_brick') {
      if (block.coinsLeft && block.coinsLeft > 0) {
        block.coinsLeft--;
        this.spawnCoin(tx * GameEngine.TILE_SIZE, (ty - 1) * GameEngine.TILE_SIZE);
        this.particleSystem.emitBrickBumpDust(tx * GameEngine.TILE_SIZE, ty * GameEngine.TILE_SIZE, this.level.theme);
        this.triggerScreenShake(2.4, 7);
        if (block.coinsLeft === 0) {
          block.type = 'question_empty';
        }
      } else if (this.marioPower !== 'small') {
        // Big Mario breaks brick!
        this.level.tiles[ty][tx] = null;
        this.sound.playBrickBreak();
        this.createBrickDebris(tx * GameEngine.TILE_SIZE, ty * GameEngine.TILE_SIZE);
        this.addScore(50, tx * GameEngine.TILE_SIZE, ty * GameEngine.TILE_SIZE);
        this.triggerScreenShake(3.4, 9);
        this.recordAchievementProgress('bricks_broken', 1);
      } else {
        // Small Mario bumps brick
        this.sound.playBump();
        this.particleSystem.emitBrickBumpDust(tx * GameEngine.TILE_SIZE, ty * GameEngine.TILE_SIZE, this.level.theme);
        this.triggerScreenShake(2.4, 7);
      }
    }
  }

  public isSwitchUnlocked(color: SmwSwitchColor): boolean {
    switch (color) {
      case 'yellow':
        return this.yellowSwitchUnlocked;
      case 'green':
        return this.greenSwitchUnlocked;
      case 'red':
        return this.redSwitchUnlocked;
      case 'pink':
        return this.pinkSwitchUnlocked;
      case 'blue':
        return this.blueSwitchUnlocked;
    }
  }

  public setSwitchUnlocked(color: SmwSwitchColor, unlocked: boolean): void {
    switch (color) {
      case 'yellow':
        this.yellowSwitchUnlocked = unlocked;
        break;
      case 'green':
        this.greenSwitchUnlocked = unlocked;
        break;
      case 'red':
        this.redSwitchUnlocked = unlocked;
        break;
      case 'pink':
        this.pinkSwitchUnlocked = unlocked;
        break;
      case 'blue':
        this.blueSwitchUnlocked = unlocked;
        break;
    }
  }

  private getExclamBlockColor(type: TileType): SmwSwitchColor | null {
    switch (type) {
      case 'exclam_yellow':
        return 'yellow';
      case 'exclam_green':
        return 'green';
      case 'exclam_red':
        return 'red';
      case 'exclam_pink':
        return 'pink';
      case 'exclam_blue':
        return 'blue';
      default:
        return null;
    }
  }

  private getSwitchTileColor(type: TileType): SmwSwitchColor | null {
    switch (type) {
      case 'yellow_switch':
        return 'yellow';
      case 'green_switch':
        return 'green';
      case 'red_switch':
        return 'red';
      case 'pink_switch':
        return 'pink';
      case 'blue_switch':
        return 'blue';
      default:
        return null;
    }
  }

  private isAnySwitchTile(type: TileType | undefined): boolean {
    return (
      type === 'yellow_switch' ||
      type === 'yellow_switch_pressed' ||
      type === 'green_switch' ||
      type === 'green_switch_pressed' ||
      type === 'red_switch' ||
      type === 'red_switch_pressed' ||
      type === 'pink_switch' ||
      type === 'pink_switch_pressed' ||
      type === 'blue_switch' ||
      type === 'blue_switch_pressed'
    );
  }

  private getExclamRewardItem(color: SmwSwitchColor): 'mushroom' | 'feather' | 'fireflower' | 'femboy' | 'leaf' {
    switch (color) {
      case 'green':
        return 'feather';
      case 'red':
        return 'fireflower';
      case 'pink':
        return this.isFamilySafeMode ? 'feather' : 'femboy';
      case 'blue':
        return 'leaf';
      case 'yellow':
      default:
        return 'mushroom';
    }
  }

  private spawnDirectMushroom(tx: number, ty: number) {
    const x = tx * GameEngine.TILE_SIZE;
    const y = ty * GameEngine.TILE_SIZE;
    this.sound.playPowerUpAppear();
    this.items.push({
      id: this.nextEntityId++,
      type: 'mushroom',
      x,
      y,
      vx: 1.2,
      vy: 0,
      width: 16,
      height: 16,
      grounded: false,
      collected: false,
      emerging: true,
      emergeY: y - 16,
    });
  }

  private activateSmwSwitch(tx: number, ty: number, tile: BlockTile) {
    const color = this.getSwitchTileColor(tile.type);
    if (this.isStageClear || !color) return;

    const pressedMap: Record<SmwSwitchColor, TileType> = {
      yellow: 'yellow_switch_pressed',
      green: 'green_switch_pressed',
      red: 'red_switch_pressed',
      pink: 'pink_switch_pressed',
      blue: 'blue_switch_pressed',
    };
    const bannerMap: Record<SmwSwitchColor, { title: string; detail: string }> = {
      yellow: { title: 'SWITCH AMARELO!', detail: 'BLOCOS [!] LIBERADOS!' },
      green: { title: 'SWITCH VERDE!', detail: 'BLOCOS [!] PENA LIBERADOS!' },
      red: { title: 'SWITCH VERMELHO!', detail: 'BLOCOS [!] FOGO LIBERADOS!' },
      pink: {
        title: 'SWITCH ROSA!',
        detail: this.isFamilySafeMode ? 'BLOCOS [!] PENA ROSA LIBERADOS!' : 'BLOCOS [!] FEMBOY LIBERADOS!',
      },
      blue: { title: 'SWITCH AZUL!', detail: 'BLOCOS [!] TANOOKI LIBERADOS!' },
    };

    tile.type = pressedMap[color];
    this.setSwitchUnlocked(color, true);
    this.switchPalaceActivated = true;
    this.marioVx = 0;
    this.marioVy = 0;
    this.marioGrounded = true;

    const px = tx * GameEngine.TILE_SIZE;
    const py = ty * GameEngine.TILE_SIZE;
    this.sound.stopMusic();
    this.sound.playPowerUpEat();
    this.sound.playStageClear();
    this.triggerScreenShake(4.2, 16);

    for (let i = 0; i < 6; i++) {
      this.particleSystem.add({
        type: 'sparkle',
        x: px + (i - 2.5) * 8,
        y: py - 4 - (i % 2) * 8,
        vx: (i - 2.5) * 0.45,
        vy: -1.6 - (i % 3) * 0.35,
        life: 0,
        maxLife: 45,
      });
    }

    const banner = bannerMap[color];
    this.addScore(1000, px, py, banner.title);
    this.particleSystem.emitScoreText(banner.detail, px - 36, py - 24, {
      maxLife: 95,
      vy: -0.45,
    });
    this.transformStageEndEnemiesToPoints();
    this.enforceStageEndDebugLock(false);
    if (color === 'yellow') {
      this.onSmwYellowSwitchActivated?.();
    }
    this.onSmwSwitchActivated?.(color);
    this.finishStage();
  }

  private spawnBlockContent(tx: number, ty: number, content: string) {
    const x = tx * GameEngine.TILE_SIZE;
    const y = ty * GameEngine.TILE_SIZE;

    if (this.level?.disablePowerUps && content !== 'coin') {
      this.sound.playBump();
      return;
    }

    if (content === 'coin') {
      this.spawnCoin(x, y - 16);
    } else if (content === 'leaf') {
      this.sound.playPowerUpAppear();
      this.items.push({
        id: this.nextEntityId++,
        type: 'leaf',
        x,
        y: y - 8,
        vx: 0,
        vy: -2.0,
        width: 16,
        height: 16,
        grounded: false,
        collected: false,
        emerging: true,
        emergeY: y - 24,
      });
    } else if (content === 'feather') {
      this.sound.playPowerUpAppear();
      this.items.push({
        id: this.nextEntityId++,
        type: 'feather',
        x,
        y: y - 8,
        vx: 0,
        vy: -2.0,
        width: 16,
        height: 16,
        grounded: false,
        collected: false,
        emerging: true,
        emergeY: y - 24,
      });
    } else if (content === 'femboy') {
      const safeType = sanitizeItemTypeForAgeRating('femboy', this.isFamilySafeMode);
      this.sound.playPowerUpAppear();
      this.items.push({
        id: this.nextEntityId++,
        type: safeType,
        x,
        y: safeType === 'feather' ? y - 8 : y,
        vx: safeType === 'feather' ? 0 : 1.15,
        vy: safeType === 'feather' ? -2.0 : 0,
        width: 16,
        height: 16,
        grounded: false,
        collected: false,
        emerging: true,
        emergeY: safeType === 'feather' ? y - 24 : y - 16,
      });
    } else if (content === 'fireflower') {
      // Explicit Fire Flower block: emerges and remains stationary on the block
      this.sound.playPowerUpAppear();
      this.items.push({
        id: this.nextEntityId++,
        type: 'fireflower',
        x,
        y,
        vx: 0,
        vy: 0,
        width: 16,
        height: 16,
        grounded: false,
        collected: false,
        emerging: true,
        emergeY: y - 16,
      });
    } else if (content === 'mushroom') {
      // Classic SMB power-up progression: Small Mario gets Super Mushroom, Big Mario gets Fire Flower
      const itemType: 'mushroom' | 'fireflower' = this.marioPower === 'small' ? 'mushroom' : 'fireflower';

      this.sound.playPowerUpAppear();
      this.items.push({
        id: this.nextEntityId++,
        type: itemType,
        x,
        y: y,
        vx: itemType === 'fireflower' ? 0 : 1.2,
        vy: 0,
        width: 16,
        height: 16,
        grounded: false,
        collected: false,
        emerging: true,
        emergeY: y - 16,
      });
    } else if (content === 'star') {
      this.sound.playPowerUpAppear();
      this.items.push({
        id: this.nextEntityId++,
        type: 'star',
        x,
        y: y,
        vx: 1.4,
        vy: -3.5,
        width: 16,
        height: 16,
        grounded: false,
        collected: false,
        emerging: true,
        emergeY: y - 16,
      });
    } else if (content === '1up') {
      this.sound.playPowerUpAppear();
      this.items.push({
        id: this.nextEntityId++,
        type: '1up',
        x,
        y: y,
        vx: 1.2,
        vy: 0,
        width: 16,
        height: 16,
        grounded: false,
        collected: false,
        emerging: true,
        emergeY: y - 16,
      });
    } else {
      this.sound.playBump();
    }
  }

  private spawnCoin(x: number, y: number) {
    this.sound.playCoin();
    this.stats.coins++;
    if (this.stats.coins >= 100) {
      this.stats.coins = 0;
      this.awardLives(1);
      this.sound.playPowerUpEat();
    }
    this.addScore(200, x, y);
    this.spawnCoinParticles(x, y);
    this.recordAchievementProgress('coins_collected', 1);

    // Bouncing coin particle
    this.particleSystem.add({
      type: 'sparkle',
      x: x + 4,
      y: y,
      vx: 0,
      vy: -6,
      life: 0,
      maxLife: 25,
    });
  }

  public createBrickDebris(x: number, y: number, fromRemote: boolean = false) {
    if (!fromRemote || this.isNearCamera(x)) {
      this.particleSystem.emitBrickBreak(x, y, this.level.theme);
    }
    if (!fromRemote && this.isMultiplayerConnected) {
      this.onMultiplayerWorldEvent?.('brick_break', x, y);
    }
  }

  // --- ENEMIES UPDATE ---
  private updateEnemies() {
    const marioBox = this.getMarioHitbox();

    this.enemies.forEach(e => {
      if (!e.alive && e.state !== 'flipped' && e.state !== 'squashed') return;

      // R1.19.1GX.5: Carried Koopa / Buzzy / Koopatrol / Galoomba / Bob-omb follows Mario's hands and shields against contact enemies
      if (this.heldShellEnemyId === e.id) {
        if (
          !e.alive ||
          (e.type !== 'koopa' &&
            e.type !== 'red_koopa' &&
            e.type !== 'buzzy_beetle' &&
            e.type !== 'bob_omb' &&
            e.type !== 'galoomba' &&
            e.type !== 'koopatrol') ||
          e.state !== 'shell_idle'
        ) {
          this.heldShellEnemyId = null;
        } else {
          const dir = this.marioFacing === 'right' ? 1 : -1;
          e.x = this.marioX + dir * 10;
          e.y = this.marioY + Math.max(2, this.getMarioHeight() - 16);
          e.vx = 0;
          e.vy = 0;
          if (e.type === 'bob_omb') {
            e.stateTimer--;
            e.animTimer++;
            if (e.stateTimer <= 0) {
              this.detonateBobOmb(e);
              return;
            }
          } else {
            e.stateTimer = Math.max(e.stateTimer, 180);
          }
          const shellBox: Rect = { x: e.x, y: e.y, width: e.width, height: e.height };
          for (const other of this.enemies) {
            if (
              other.id !== e.id &&
              other.alive &&
              other.type !== 'bowser' &&
              other.type !== 'lava_bubble' &&
              this.rectsIntersect(shellBox, { x: other.x, y: other.y, width: other.width, height: other.height })
            ) {
              if (e.type === 'bob_omb') {
                this.detonateBobOmb(e);
                return;
              }
              other.alive = false;
              other.state = 'flipped';
              other.vy = -5;
              e.alive = false;
              e.state = 'flipped';
              e.vy = -5;
              this.heldShellEnemyId = null;
              this.sound.playKick();
              this.triggerScreenShake(2.8, 6);
              this.spawnEnemyDefeatParticles(other.x, other.y, other.type, false, 'shell');
              this.spawnEnemyDefeatParticles(e.x, e.y, e.type, false, 'shell');
              this.addScore(400, other.x, other.y);
              this.recordEnemyDefeat(other.type);
              break;
            }
          }
          return;
        }
      }

      // Squashed Goomba timer
      if (e.state === 'squashed') {
        e.stateTimer++;
        return;
      }

      // Flipped dead enemy falling off screen
      if (e.state === 'flipped') {
        e.vy += 0.35;
        e.y += e.vy;
        e.x += e.vx;
        return;
      }

      // Piranha plant animation and logic
      if (e.type === 'piranha') {
        e.animTimer++;
        if (e.animTimer % 8 === 0) {
          e.animFrame = (e.animFrame + 1) % 2;
        }

        // Check if Mario is near or on top of the pipe (Mario's center vs pipe center)
        const marioCenter = this.marioX + 7;
        const marioNearPipe = Math.abs(marioCenter - e.x) < 28;

        // Piranha rises and lowers periodically
        e.stateTimer++;
        const cycle = e.stateTimer % 180;
        if (cycle < 60 && e.pipeOriginY && !marioNearPipe) {
          // Rise outside pipe
          e.y = Math.max(e.pipeOriginY - 24, e.y - 0.5);
        } else if (e.pipeOriginY) {
          // Lower back into pipe
          e.y = Math.min(e.pipeOriginY, e.y + 0.5);
        }

        // CRITICAL BUG FIX: Only damage Mario when protruding OUTSIDE the pipe!
        // When inside the pipe (e.y >= e.pipeOriginY - 6), it cannot hurt Mario.
        if (e.pipeOriginY !== undefined && e.y < e.pipeOriginY - 6) {
          const protrudingHeight = Math.max(4, e.pipeOriginY - e.y);
          const piranhaHitbox: Rect = {
            x: e.x - 7,
            y: e.y,
            width: 14,
            height: protrudingHeight,
          };
          if (this.rectsIntersect(marioBox, piranhaHitbox)) {
            const prevMarioBottom = marioBox.y + marioBox.height - this.marioVy;
            const isSpinBounce =
              this.isSpinJumping &&
              this.marioVy >= -0.6 &&
              prevMarioBottom <= e.y + 13;
            this.marioHitEnemy(e, isSpinBounce);
          }
        }
        return;
      }

      // Only activate enemy when camera is near (within 40px outside viewport)
      if (e.x > this.cameraX + GameEngine.NES_WIDTH + 40 || e.x < this.cameraX - 40) {
        if (
          e.type === 'bullet_bill' &&
          (e.x < this.cameraX - 40 || e.vx > 0 || e.stateTimer > 0)
        ) {
          e.alive = false;
        }
        return;
      }

      // Boo (Haunted Ghost AI: freezes & blushes when Mario looks at it; floats toward Mario when facing away)
      if (e.type === 'boo') {
        if (
          this.marioState === 'dead' ||
          this.isGameOver ||
          this.marioState === 'castle_entered' ||
          this.marioState === 'castle_walk' ||
          this.marioState === 'pole_slide' ||
          this.marioState === 'pipe_entering' ||
          this.marioState === 'pipe_exiting'
        ) {
          e.vx = 0;
          e.vy = 0;
          e.animFrame = 0;
          return;
        }
        e.stateTimer++;
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        const marioCenterX = this.marioX + 8;
        const marioCenterY = this.marioY + this.getMarioHeight() / 2 - 4;
        const booCenterX = e.x + 8;
        const booCenterY = e.y + 8;
        const dx = marioCenterX - booCenterX;
        const dy = marioCenterY - booCenterY;

        const marioLookingAtBoo =
          (dx > 1 && this.marioFacing === 'left') ||
          (dx < -1 && this.marioFacing === 'right');

        e.facing = dx >= 0 ? 'right' : 'left';

        if (marioLookingAtBoo) {
          e.vx = 0;
          e.vy = 0;
          e.animFrame = 1; // Shy blush covering eyes
        } else {
          e.animFrame = 0; // Menacing chase
          const dist = Math.hypot(dx, dy) || 1;
          const speed = 0.78 * speedMult;
          e.vx = (dx / dist) * speed;
          e.vy = (dy / dist) * speed + Math.sin(e.stateTimer * 0.1) * 0.16;
          e.x += e.vx;
          e.y += e.vy;
        }

        const booHitbox: Rect = { x: e.x + 2, y: e.y + 2, width: 12, height: 12 };
        if (this.rectsIntersect(marioBox, booHitbox)) {
          const prevMarioBottom = marioBox.y + marioBox.height - this.marioVy;
          const isSpinBounce =
            this.isSpinJumping &&
            this.marioVy >= -0.6 &&
            prevMarioBottom <= e.y + 13;
          this.marioHitEnemy(e, isSpinBounce);
        }
        return;
      }

      // Koopa / Red Koopa / Buzzy Beetle / Koopatrol / Galoomba stationary shell or flipped stun: wakes back up if left untouched
      if (
        (e.type === 'koopa' ||
          e.type === 'red_koopa' ||
          e.type === 'buzzy_beetle' ||
          e.type === 'koopatrol' ||
          e.type === 'galoomba') &&
        e.state === 'shell_idle'
      ) {
        if (e.stateTimer > 0) {
          e.stateTimer--;
          if (e.stateTimer <= 0) {
            const speedMult = this.level.enemySpeedMultiplier ?? 1;
            const dir: -1 | 1 = this.marioX >= e.x ? 1 : -1;
            e.state = 'walk';
            if (e.type !== 'buzzy_beetle' && e.type !== 'galoomba') {
              e.height = 24;
              e.y -= 8;
            }
            e.facing = dir > 0 ? 'right' : 'left';
            e.vx = EnemySpawnManager.getInitialVelocity(e.type, speedMult, dir);
          }
        }
      }

      // Post-kick grace period for moving shells so kicking doesn't self-hit immediately
      if (
        (e.type === 'koopa' ||
          e.type === 'red_koopa' ||
          e.type === 'buzzy_beetle' ||
          e.type === 'koopatrol' ||
          e.type === 'galoomba') &&
        e.state === 'shell_moving' &&
        e.stateTimer > 0
      ) {
        e.stateTimer--;
      }

      // Lit Bob-omb fuse timer counts down in both idle and moving/kicked states until explosion
      if (e.type === 'bob_omb' && (e.state === 'shell_idle' || e.state === 'shell_moving')) {
        e.stateTimer--;
        e.animTimer++;
        const flashRate = e.stateTimer < 45 ? 3 : 6;
        if (e.animTimer % flashRate === 0) {
          e.animFrame = (e.animFrame + 1) % 2;
        }
        if (e.stateTimer <= 0) {
          this.detonateBobOmb(e);
          return;
        }
      }

      // Dry Bones crumbled bone-pile state: rests harmlessly then shakes & revives
      if (e.type === 'dry_bones' && e.state === 'shell_idle') {
        e.stateTimer--;
        if (e.stateTimer <= 0) {
          const speedMult = this.level.enemySpeedMultiplier ?? 1;
          const dir: -1 | 1 = this.marioX >= e.x ? 1 : -1;
          e.state = 'walk';
          e.height = 24;
          e.y -= 8;
          e.facing = dir > 0 ? 'right' : 'left';
          e.vx = EnemySpawnManager.getInitialVelocity('dry_bones', speedMult, dir);
          this.sound.playBump();
          this.spawnEnemyDefeatParticles(e.x, e.y + 8, 'dry_bones');
        }
        return;
      }

      // Bullet Bill & Torpedo Ted (High-speed straight horizontal enemies, ignore gravity/walls)
      if (e.type === 'bullet_bill' || e.type === 'torpedo_ted') {
        e.x += e.vx;
        e.animTimer++;
        if (e.animTimer % 5 === 0) {
          e.animFrame = (e.animFrame + 1) % 2;
          if (e.type === 'torpedo_ted') {
            this.particleSystem.add({
              type: 'bubble',
              x: e.vx <= 0 ? e.x + 15 : e.x + 1,
              y: e.y + 7,
              vx: (e.vx <= 0 ? 0.25 : -0.25),
              vy: -0.35,
              life: 0,
              maxLife: 18,
              size: 2,
              color: '#b8f0ff',
            });
          }
        }
        const onScreenNow =
          e.x + e.width > this.cameraX &&
          e.x < this.cameraX + GameEngine.NES_WIDTH;
        if (onScreenNow) {
          e.stateTimer++;
        }
        const exitedLeft = e.vx <= 0 && e.x + e.width < this.cameraX - 8;
        const exitedRight = (e.vx > 0 || e.stateTimer > 0) && e.x > this.cameraX + GameEngine.NES_WIDTH + 8;
        if (exitedLeft || exitedRight) {
          e.alive = false;
          return;
        }
        const canCollide =
          this.marioState !== 'dead' &&
          this.marioState !== 'pipe_entering' &&
          this.marioState !== 'pipe_exiting' &&
          this.marioState !== 'pole_slide' &&
          this.marioState !== 'castle_walk' &&
          this.marioState !== 'castle_entered';
        if (canCollide) {
          const bulletBox: Rect = { x: e.x + 1, y: e.y + 2, width: e.width - 2, height: e.height - 4 };
          if (this.rectsIntersect(marioBox, bulletBox)) {
            const prevMarioBottom = marioBox.y + marioBox.height - this.marioVy;
            const isStomp = this.marioVy > 0 && prevMarioBottom <= e.y + (this.isSpinJumping ? 13 : 8);
            this.marioHitEnemy(e, isStomp);
          }
        }
        return;
      }

      // Swoop (Ceiling cave bat: hangs until Mario approaches, then swoops down and glides)
      if (e.type === 'swoop') {
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        const phase = e.swoopPhase ?? 'hanging';
        if (phase === 'hanging') {
          e.animFrame = 0;
          const dx = this.marioX - e.x;
          if (Math.abs(dx) < 96 && this.marioY >= e.y - 12 && this.marioState !== 'dead') {
            const dir: -1 | 1 = dx >= 0 ? 1 : -1;
            e.swoopPhase = 'diving';
            e.facing = dir > 0 ? 'right' : 'left';
            e.vx = dir * 1.38 * speedMult;
            e.vy = 1.65;
            e.stateTimer = 0;
          }
        } else if (phase === 'diving') {
          e.animTimer++;
          if (e.animTimer % 5 === 0) e.animFrame = (e.animFrame + 1) % 2;
          e.stateTimer++;
          e.x += e.vx;
          e.y += e.vy;
          if (e.y >= Math.min(11 * GameEngine.TILE_SIZE, this.marioY + 2) || e.stateTimer >= 36) {
            e.swoopPhase = 'gliding';
            e.vy = 0;
          }
        } else {
          e.animTimer++;
          if (e.animTimer % 5 === 0) e.animFrame = (e.animFrame + 1) % 2;
          e.stateTimer++;
          e.x += e.vx;
          e.y += Math.sin(e.stateTimer * 0.14) * 0.38;
        }
        if (e.x < this.cameraX - 48 || e.x > this.cameraX + GameEngine.NES_WIDTH + 48) {
          if (phase !== 'hanging') {
            e.alive = false;
            return;
          }
        }
        const canCollide =
          this.marioState !== 'dead' &&
          this.marioState !== 'pipe_entering' &&
          this.marioState !== 'pipe_exiting' &&
          this.marioState !== 'pole_slide' &&
          this.marioState !== 'castle_walk' &&
          this.marioState !== 'castle_entered';
        if (canCollide) {
          const swoopBox: Rect = { x: e.x + 2, y: e.y + 2, width: 12, height: 12 };
          if (this.rectsIntersect(marioBox, swoopBox)) {
            const prevMarioBottom = marioBox.y + marioBox.height - this.marioVy;
            const isStomp = this.marioVy > 0 && prevMarioBottom <= e.y + (this.isSpinJumping ? 13 : 9);
            this.marioHitEnemy(e, isStomp);
          }
        }
        return;
      }

      // Lakitu (Cloud flyer that stalks Mario overhead and drops Spinys)
      if (e.type === 'lakitu') {
        e.stateTimer++;
        e.animTimer++;
        if (e.animTimer % 10 === 0) {
          e.animFrame = (e.animFrame + 1) % 2;
        }
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        const homeY = e.homeY ?? 36;
        const targetX = this.marioX + (this.marioFacing === 'right' ? 24 : -24);
        const dx = targetX - e.x;
        const maxSpeed = 1.45 * speedMult;
        e.vx += Math.sign(dx) * 0.06 * speedMult;
        if (e.vx > maxSpeed) e.vx = maxSpeed;
        if (e.vx < -maxSpeed) e.vx = -maxSpeed;
        e.x = Math.max(8, Math.min(this.level.width * GameEngine.TILE_SIZE - 24, e.x + e.vx));
        e.y = Math.max(24, Math.min(92, homeY + Math.sin(e.stateTimer * 0.06) * 3.5));
        e.facing = this.marioX >= e.x ? 'right' : 'left';

        if (e.fireTimer === undefined) e.fireTimer = 95;
        e.fireTimer--;
        if (e.fireTimer <= 0) {
          e.fireTimer = Math.max(95, Math.round((155 + Math.random() * 45) / Math.sqrt(speedMult)));
          const activeSpinys = this.enemies.filter(
            other => other.alive && other.type === 'spiny' && other.x >= this.cameraX - 32 && other.x <= this.cameraX + GameEngine.NES_WIDTH + 32
          ).length;
          if (activeSpinys < 3 && Math.abs(this.marioX - e.x) < 200 && this.marioState !== 'dead') {
            const throwDir: -1 | 1 = this.marioX >= e.x ? 1 : -1;
            this.sound.playKick();
            this.enemies.push({
              id: this.nextEntityId++,
              type: 'spiny',
              x: e.x,
              y: e.y + 10,
              vx: EnemySpawnManager.getInitialVelocity('spiny', speedMult, throwDir),
              vy: -2.0,
              width: 16,
              height: 16,
              alive: true,
              state: 'walk',
              stateTimer: 0,
              facing: throwDir > 0 ? 'right' : 'left',
              animFrame: 0,
              animTimer: 0,
            });
          }
        }

        const canCollide =
          this.marioState !== 'dead' &&
          this.marioState !== 'pipe_entering' &&
          this.marioState !== 'pipe_exiting' &&
          this.marioState !== 'pole_slide' &&
          this.marioState !== 'castle_walk' &&
          this.marioState !== 'castle_entered';
        if (canCollide) {
          const lakituBox: Rect = { x: e.x + 2, y: e.y + 2, width: 12, height: 20 };
          if (this.rectsIntersect(marioBox, lakituBox)) {
            const prevMarioBottom = marioBox.y + marioBox.height - this.marioVy;
            const isStomp = this.marioVy > 0 && prevMarioBottom <= e.y + (this.isSpinJumping ? 13 : 10);
            this.marioHitEnemy(e, isStomp);
          }
        }
        return;
      }

      // Chain Chomp (Tethered iron ball-and-chain chomper lunging toward Mario then pulling back)
      if (e.type === 'chain_chomp') {
        const anchorX = e.originX ?? e.x;
        const anchorY = e.homeY ?? e.y;
        if (e.originX === undefined) e.originX = anchorX;
        if (e.homeY === undefined) e.homeY = anchorY;
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        e.stateTimer++;
        e.animTimer++;
        if (e.animTimer % 6 === 0) e.animFrame = (e.animFrame + 1) % 2;

        const cycle = e.stateTimer % Math.max(72, Math.round(108 / Math.sqrt(speedMult)));
        const dirToMario: -1 | 1 = this.marioX + 8 >= anchorX + 10 ? 1 : -1;
        e.facing = dirToMario > 0 ? 'right' : 'left';
        const maxReach = 38;
        if (cycle < 18) {
          // Lunge rapidly toward Mario along chain leash
          e.x += dirToMario * 2.4 * speedMult;
          e.y = anchorY - Math.sin((cycle / 18) * Math.PI) * 14;
        } else if (cycle < 34) {
          // Hold at extended lunge snapping jaws
          e.y = anchorY - 2;
        } else {
          // Pull cleanly back toward anchor post
          const dxAnchor = anchorX - e.x;
          e.x += Math.sign(dxAnchor) * Math.min(Math.abs(dxAnchor), 1.4);
          e.y = anchorY;
        }
        e.x = Math.max(anchorX - maxReach, Math.min(anchorX + maxReach, e.x));

        const canCollide =
          this.marioState !== 'dead' &&
          this.marioState !== 'pipe_entering' &&
          this.marioState !== 'pipe_exiting' &&
          this.marioState !== 'pole_slide' &&
          this.marioState !== 'castle_walk' &&
          this.marioState !== 'castle_entered';
        if (canCollide) {
          const chompBox: Rect = { x: e.x + 2, y: e.y + 2, width: 16, height: 16 };
          if (this.rectsIntersect(marioBox, chompBox)) {
            const prevMarioBottom = marioBox.y + marioBox.height - this.marioVy;
            const isStomp = this.marioVy > 0 && prevMarioBottom <= e.y + (this.isSpinJumping ? 14 : 9);
            this.marioHitEnemy(e, isStomp);
          }
        }
        return;
      }

      // Fuzzy (Spiky black void sprite orbiting sinuously through air/blocks around anchor)
      if (e.type === 'fuzzy') {
        const anchorX = e.originX ?? e.x;
        const anchorY = e.homeY ?? e.y;
        if (e.originX === undefined) e.originX = anchorX;
        if (e.homeY === undefined) e.homeY = anchorY;
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        e.stateTimer++;
        e.animTimer++;
        if (e.animTimer % 5 === 0) e.animFrame = (e.animFrame + 1) % 2;
        const t = e.stateTimer * 0.052 * Math.sqrt(speedMult);
        e.x = anchorX + Math.sin(t) * 28;
        e.y = Math.max(24, Math.min(12 * GameEngine.TILE_SIZE, anchorY + Math.cos(t * 1.35) * 18));
        const canCollide =
          this.marioState !== 'dead' &&
          this.marioState !== 'pipe_entering' &&
          this.marioState !== 'pipe_exiting' &&
          this.marioState !== 'pole_slide' &&
          this.marioState !== 'castle_walk' &&
          this.marioState !== 'castle_entered';
        if (canCollide) {
          const fuzzyBox: Rect = { x: e.x + 2, y: e.y + 2, width: 12, height: 12 };
          if (this.rectsIntersect(marioBox, fuzzyBox)) {
            const prevMarioBottom = marioBox.y + marioBox.height - this.marioVy;
            const isStomp = this.marioVy > 0 && prevMarioBottom <= e.y + (this.isSpinJumping ? 13 : 9);
            this.marioHitEnemy(e, isStomp);
          }
        }
        return;
      }

      // Urchin (Floating spiky sea urchin bobbing vertically underwater)
      if (e.type === 'urchin') {
        const homeY = e.homeY ?? e.y;
        if (e.homeY === undefined) e.homeY = homeY;
        e.stateTimer++;
        e.animTimer++;
        if (e.animTimer % 9 === 0) e.animFrame = (e.animFrame + 1) % 2;
        e.y = Math.max(28, Math.min(11 * GameEngine.TILE_SIZE, homeY + Math.sin(e.stateTimer * 0.045) * 18));
        const canCollide =
          this.marioState !== 'dead' &&
          this.marioState !== 'pipe_entering' &&
          this.marioState !== 'pipe_exiting' &&
          this.marioState !== 'pole_slide' &&
          this.marioState !== 'castle_walk' &&
          this.marioState !== 'castle_entered';
        if (canCollide) {
          const urchinBox: Rect = { x: e.x + 2, y: e.y + 2, width: 12, height: 12 };
          if (this.rectsIntersect(marioBox, urchinBox)) {
            const prevMarioBottom = marioBox.y + marioBox.height - this.marioVy;
            const isStomp = this.marioVy > 0 && prevMarioBottom <= e.y + (this.isSpinJumping ? 13 : 9);
            this.marioHitEnemy(e, isStomp);
          }
        }
        return;
      }

      // Cheep-Cheep & Fast Turbo Cheep-Cheep (Swimming fish AI)
      if (e.type === 'cheep_cheep' || e.type === 'fast_cheep') {
        e.stateTimer++;
        e.animTimer++;
        const animStep = e.type === 'fast_cheep' ? 6 : 10;
        if (e.animTimer % animStep === 0) {
          e.animFrame = (e.animFrame + 1) % 2;
        }
        e.x += e.vx;
        const waveFreq = e.type === 'fast_cheep' ? 0.12 : 0.06;
        const waveAmp = e.type === 'fast_cheep' ? 0.65 : 0.35;
        e.y += Math.sin(e.stateTimer * waveFreq) * waveAmp;
        if (this.level.dryFinishStartX !== undefined && e.x > this.level.dryFinishStartX - 24) {
          e.vx = -Math.abs(e.vx);
          e.facing = 'left';
        }
        const cheepHitbox: Rect = { x: e.x + 2, y: e.y + 2, width: 12, height: 12 };
        if (this.rectsIntersect(marioBox, cheepHitbox)) {
          this.marioHitEnemy(e, false);
        }
        return;
      }

      // Blooper (Underwater squid AI: lunges diagonally toward Mario, then drifts downward)
      if (e.type === 'blooper') {
        e.stateTimer++;
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        const cycle = e.stateTimer % 72;
        if (cycle === 1 && e.y > 38) {
          const dirToMario = this.marioX >= e.x ? 1 : -1;
          e.vx = dirToMario * 0.85 * speedMult;
          e.vy = -1.65;
          e.facing = dirToMario >= 0 ? 'right' : 'left';
          e.animFrame = 0;
        } else if (cycle < 22) {
          e.vy += 0.07;
          e.animFrame = 0;
        } else {
          e.vx *= 0.92;
          e.vy = 0.45;
          e.animFrame = 1;
        }

        e.x += e.vx;
        e.y += e.vy;

        // Keep Blooper below water surface and above sea floor
        if (e.y < 28) {
          e.y = 28;
          e.vy = 0.4;
        }
        if (e.y > 11 * GameEngine.TILE_SIZE) {
          e.y = 11 * GameEngine.TILE_SIZE;
          e.vy = 0;
        }
        if (this.level.dryFinishStartX !== undefined && e.x > this.level.dryFinishStartX - 24) {
          e.x = this.level.dryFinishStartX - 24;
          e.vx = -Math.abs(e.vx);
        }

        const blooperHitbox: Rect = { x: e.x + 2, y: e.y + 2, width: 12, height: 12 };
        if (this.rectsIntersect(marioBox, blooperHitbox)) {
          this.marioHitEnemy(e, false);
        }
        return;
      }

      // Lava Bubble / Podoboo (Leaps vertically from lava pools)
      if (e.type === 'lava_bubble') {
        e.stateTimer++;
        e.animTimer++;
        if (e.animTimer % 6 === 0) {
          e.animFrame = (e.animFrame + 1) % 2;
        }
        const originY = e.pipeOriginY ?? 13 * GameEngine.TILE_SIZE;
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        const cycleLen = Math.max(70, Math.round(125 / Math.sqrt(speedMult)));
        const cycle = e.stateTimer % cycleLen;
        if (cycle === 1) {
          e.y = originY;
          e.vy = -5.4 - Math.min(1.0, (speedMult - 1) * 0.6);
        } else if (cycle < cycleLen - 25) {
          e.vy += 0.16;
          e.y += e.vy;
          if (e.y > originY) {
            e.y = originY;
            e.vy = 0;
          }
        } else {
          e.y = originY + 8;
          e.vy = 0;
        }

        if (e.y < originY - 4) {
          const bubbleHitbox: Rect = { x: e.x + 2, y: e.y + 2, width: 12, height: 12 };
          if (this.rectsIntersect(marioBox, bubbleHitbox)) {
            this.marioHitEnemy(e, false);
          }
        }
        return;
      }

      // Bowser (Castle Boss AI: patrols bridge, jumps, breathes fireballs)
      if (e.type === 'bowser') {
        if (e.hitFlashTimer && e.hitFlashTimer > 0) {
          e.hitFlashTimer--;
        }
        e.stateTimer++;
        e.animTimer++;
        if (e.animTimer % 12 === 0) {
          e.animFrame = (e.animFrame + 1) % 2;
        }
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        e.facing = this.marioX < e.x ? 'left' : 'right';

        const arenaCenter = e.originX ?? e.x;
        const minX = arenaCenter - 52;
        const maxX = arenaCenter + 40;
        e.x += e.vx;
        if (e.x <= minX) {
          e.x = minX;
          e.vx = Math.abs(e.vx);
        } else if (e.x >= maxX) {
          e.x = maxX;
          e.vx = -Math.abs(e.vx);
        }

        // Periodic jump on bridge
        const jumpInterval = Math.max(65, Math.round(115 / Math.sqrt(speedMult)));
        if (e.stateTimer % jumpInterval === 0 && Math.abs(e.vy) < 0.05) {
          e.vy = -4.9;
        }

        e.vy += 0.28;
        if (e.vy > 5.5) e.vy = 5.5;
        e.y += e.vy;

        const bowserBoxV: Rect = { x: e.x + 2, y: e.y, width: e.width - 4, height: e.height };
        const tilesV = this.getTilesIntersecting(bowserBoxV);
        for (const t of tilesV) {
          if (this.isBlockTileSolid(t.tile) && e.vy > 0) {
            const impactVy = e.vy;
            e.y = t.tileY * GameEngine.TILE_SIZE - e.height;
            e.vy = 0;
            if (impactVy >= 1.2) {
              this.triggerScreenShake(Math.min(5.2, 2.8 + impactVy * 0.38), 14);
              this.particleSystem.emitLandingDust(e.x + e.width / 2, e.y + e.height, true);
              if (Math.abs(this.marioX - e.x) < 260) {
                this.sound.playBump();
              }
            }
            break;
          }
        }

        // Breathe horizontal fireball toward Mario when Mario is within range
        if (e.fireTimer !== undefined) {
          e.fireTimer--;
          if (e.fireTimer <= 0) {
            const cycleCount = Math.floor(((this.level.endlessStage || 1) - 1) / 5);
            e.fireTimer = Math.max(48, 108 - cycleCount * 14);
            if (Math.abs(this.marioX - e.x) < 230 && this.bridgeCollapseQueue.length === 0) {
              const dir = e.facing === 'left' ? -1 : 1;
              this.sound.playBowserFire();
              this.bossFireballs.push({
                id: this.nextEntityId++,
                x: dir < 0 ? e.x - 10 : e.x + e.width,
                y: e.y + 6 + (e.stateTimer % 2 === 0 ? 0 : 8),
                vx: dir * (2.0 + Math.min(1.4, (speedMult - 1) * 0.9)),
                animTimer: 0,
              });
            }
          }
        }

        const bowserHitbox: Rect = { x: e.x + 2, y: e.y + 2, width: e.width - 4, height: e.height - 2 };
        if (this.rectsIntersect(marioBox, bowserHitbox)) {
          // Bowser cannot be normal-stomped, but Spin Jump bounces safely off his spiky shell
          const prevMarioBottom = marioBox.y + marioBox.height - this.marioVy;
          const isSpinBounce =
            this.isSpinJumping &&
            this.marioVy >= -0.6 &&
            prevMarioBottom <= e.y + 14;
          this.marioHitEnemy(e, isSpinBounce);
        }
        return;
      }

      // Thwomp (SMW Stone Crusher: hovers at homeY, drops violently when Mario nears below, then rises back up)
      if (e.type === 'thwomp') {
        const homeY = e.homeY ?? e.y;
        if (e.homeY === undefined) e.homeY = homeY;
        const phase = e.thwompPhase ?? 'idle';
        const dxToMario = Math.abs((this.marioX + 8) - (e.x + e.width / 2));

        if (phase === 'idle') {
          e.animFrame = dxToMario <= 56 ? 1 : 0;
          if (dxToMario <= 36 && this.marioY >= e.y - 8) {
            e.thwompPhase = 'falling';
            e.vy = 0.8;
            e.animFrame = 1;
          }
        } else if (phase === 'falling') {
          e.animFrame = 1;
          e.vy = Math.min(6.4, e.vy + 0.45);
          e.y += e.vy;
          const thwompBoxV: Rect = { x: e.x + 2, y: e.y, width: e.width - 4, height: e.height };
          const tilesV = this.getTilesIntersecting(thwompBoxV);
          for (const t of tilesV) {
            if (this.isBlockTileSolid(t.tile) && e.vy > 0) {
              e.y = t.tileY * GameEngine.TILE_SIZE - e.height;
              e.vy = 0;
              e.thwompPhase = 'grounded';
              e.stateTimer = 36;
              this.sound.playBump();
              this.triggerScreenShake(2.8, 7);
              break;
            }
          }
          if (e.y > GameEngine.NES_HEIGHT + 32) {
            e.alive = false;
            return;
          }
        } else if (phase === 'grounded') {
          e.animFrame = 1;
          e.stateTimer--;
          if (e.stateTimer <= 0) {
            e.thwompPhase = 'rising';
          }
        } else if (phase === 'rising') {
          e.animFrame = 0;
          e.y -= 1.05;
          if (e.y <= homeY) {
            e.y = homeY;
            e.thwompPhase = 'idle';
          }
        }

        const canCollideThwomp =
          this.marioState !== 'dead' &&
          this.marioState !== 'pipe_entering' &&
          this.marioState !== 'pipe_exiting' &&
          this.marioState !== 'pole_slide' &&
          this.marioState !== 'castle_walk' &&
          this.marioState !== 'castle_entered';

        if (canCollideThwomp) {
          const thwompHitbox: Rect = { x: e.x + 2, y: e.y + 2, width: e.width - 4, height: e.height - 3 };
          if (this.rectsIntersect(marioBox, thwompHitbox)) {
            const prevMarioBottom = marioBox.y + marioBox.height - this.marioVy;
            const isSpinBounce =
              this.isSpinJumping &&
              this.marioVy >= -0.6 &&
              prevMarioBottom <= e.y + 13;
            this.marioHitEnemy(e, isSpinBounce);
          }
        }
        return;
      }

      if (e.hitFlashTimer && e.hitFlashTimer > 0) {
        e.hitFlashTimer--;
      }

      // Walking & hopping enemy animation
      e.animTimer++;
      const animRate =
        e.type === 'wiggler' && e.enraged
          ? 4
          : e.type === 'paratroopa' || e.type === 'para_goomba' || e.type === 'boom_boom' || e.type === 'bowser_jr'
          ? 6
          : e.type === 'red_koopa' || e.type === 'monty_mole' || e.type === 'chargin_chuck' || e.type === 'shy_guy' || e.type === 'koopatrol'
          ? 7
          : e.type === 'hammer_bro' || e.type === 'fire_bro' || e.type === 'boomerang_bro' || e.type === 'sumo_bro' || e.type === 'rex' || e.type === 'magikoopa'
          ? 8
          : 10;
      if (e.animTimer % animRate === 0) {
        e.animFrame = (e.animFrame + 1) % 2;
      }

      if (e.type === 'hammer_bro' || e.type === 'fire_bro' || e.type === 'boomerang_bro' || e.type === 'sumo_bro' || e.type === 'magikoopa') {
        e.stateTimer++;
        e.facing = this.marioX + 7 >= e.x + 8 ? 'right' : 'left';
        const patrolCenter = e.originX ?? e.x;
        const patrolSpan = e.type === 'magikoopa' ? 42 : e.type === 'sumo_bro' ? 18 : 22;
        if (e.x <= patrolCenter - patrolSpan && e.vx < 0) {
          e.vx = Math.abs(e.vx);
        } else if (e.x >= patrolCenter + patrolSpan && e.vx > 0) {
          e.vx = -Math.abs(e.vx);
        }
      } else if (e.type === 'monty_mole' && e.state === 'walk') {
        e.stateTimer++;
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        if (Math.abs(this.marioX - e.x) < 180 && e.stateTimer % 75 === 0 && Math.abs(e.vy) < 0.05) {
          const dir: -1 | 1 = this.marioX >= e.x ? 1 : -1;
          e.facing = dir > 0 ? 'right' : 'left';
          e.vx = dir * 1.25 * speedMult;
          e.vy = -3.4;
        }
      } else if (e.type === 'chargin_chuck' && e.state === 'walk') {
        e.stateTimer++;
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        if (Math.abs(this.marioX - e.x) < 176) {
          const dir: -1 | 1 = this.marioX >= e.x ? 1 : -1;
          e.facing = dir > 0 ? 'right' : 'left';
          e.vx = dir * 1.55 * speedMult;
        }
      } else if (e.type === 'wiggler' && e.state === 'walk' && e.enraged) {
        e.stateTimer++;
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        if (Math.abs(this.marioX - e.x) < 184 && e.stateTimer % 18 === 0) {
          const dir: -1 | 1 = this.marioX >= e.x ? 1 : -1;
          e.facing = dir > 0 ? 'right' : 'left';
          e.vx = dir * 1.85 * speedMult;
        }
      } else if ((e.type === 'boom_boom' || e.type === 'bowser_jr') && e.state === 'walk') {
        e.stateTimer++;
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        const spinning = Boolean(e.hitFlashTimer && e.hitFlashTimer > 0);
        if (Math.abs(this.marioX - e.x) < 195 && e.stateTimer % 20 === 0) {
          const dir: -1 | 1 = this.marioX >= e.x ? 1 : -1;
          e.facing = dir > 0 ? 'right' : 'left';
          e.vx = dir * (spinning ? 2.35 : e.type === 'bowser_jr' ? 1.32 : 1.38) * speedMult;
        }
      } else if (e.type === 'para_goomba' && e.state === 'walk') {
        e.stateTimer++;
      }

      // Apply horizontal speed
      e.x += e.vx;

      // World boundary collision check (keeps Goombas/enemies inside level horizontally)
      const levelPixelWidth = this.level.width * GameEngine.TILE_SIZE;
      if (e.x < 0) {
        e.x = 0;
        e.vx = Math.abs(e.vx);
        e.facing = 'right';
      } else if (e.x + e.width > levelPixelWidth) {
        e.x = levelPixelWidth - e.width;
        e.vx = -Math.abs(e.vx);
        e.facing = 'left';
      }

      // Horizontal wall & pipe collision check with exact boundary snapping
      const enemyBoxH: Rect = { x: e.x, y: e.y + 1, width: e.width, height: e.height - 3 };
      const tilesH = this.getTilesIntersecting(enemyBoxH);
      for (const t of tilesH) {
        if (this.isBlockTileSolid(t.tile)) {
          if (e.vx > 0) {
            e.x = t.tileX * GameEngine.TILE_SIZE - e.width;
          } else if (e.vx < 0) {
            e.x = (t.tileX + 1) * GameEngine.TILE_SIZE;
          }
          e.vx = -e.vx;
          if (e.type !== 'hammer_bro' && e.type !== 'fire_bro' && e.type !== 'boomerang_bro' && e.type !== 'sumo_bro' && e.type !== 'magikoopa') {
            e.facing = e.vx > 0 ? 'right' : 'left';
          }
          if (e.state === 'shell_moving') {
            this.sound.playBump();
          }
          break;
        }
      }

      // Apply Gravity (Paratroopas glide in high bouncing arcs; Para-Goombas flutter gently; Bros hop cleanly)
      const prevEnemyY = e.y;
      const enemyGravity =
        e.type === 'paratroopa'
          ? 0.21
          : e.type === 'para_goomba'
          ? 0.24
          : e.type === 'hammer_bro' || e.type === 'fire_bro' || e.type === 'boomerang_bro' || e.type === 'magikoopa'
          ? 0.30
          : 0.35;
      e.vy += enemyGravity;
      if (e.vy > 6.0) e.vy = 6.0;
      e.y += e.vy;

      // Vertical floor/pipe-top/ceiling collision check
      const enemyBoxV: Rect = { x: e.x + 1, y: e.y, width: e.width - 2, height: e.height };
      const tilesV = this.getTilesIntersecting(enemyBoxV);
      let enemyGrounded = false;
      let groundedFloatingPlatform: (typeof this.floatingPlatforms)[number] | null = null;
      for (const t of tilesV) {
        if (this.isBlockTileSolid(t.tile)) {
          if (e.vy > 0) {
            e.y = t.tileY * GameEngine.TILE_SIZE - e.height;
            if (e.type === 'paratroopa') {
              e.vy = -4.6;
            } else {
              e.vy = 0;
              enemyGrounded = true;
            }
            break;
          } else if (e.vy < 0) {
            e.y = (t.tileY + 1) * GameEngine.TILE_SIZE;
            e.vy = 0;
            break;
          }
        }
      }

      // Land & ride floating platforms
      if (!enemyGrounded && e.vy >= 0 && this.floatingPlatforms.length > 0) {
        const prevBottom = prevEnemyY + e.height;
        const nextBottom = e.y + e.height;
        for (const plat of this.floatingPlatforms) {
          const horizOverlap = e.x + e.width - 2 > plat.x && e.x + 2 < plat.x + plat.width;
          if (horizOverlap && prevBottom <= plat.y + 5 && nextBottom >= plat.y) {
            e.y = plat.y - e.height;
            e.x += plat.dx;
            if (e.type === 'paratroopa') {
              e.vy = -4.6;
            } else {
              e.vy = 0;
              enemyGrounded = true;
              groundedFloatingPlatform = plat;
            }
            break;
          }
        }
      }

      // Para-Goomba hops periodically in flutter arcs
      if (e.type === 'para_goomba' && e.state === 'walk' && enemyGrounded && e.stateTimer % 58 === 0) {
        e.vy = -3.9;
      }

      // Boom Boom & Bowser Jr. periodically leap toward Mario during arena battle
      if ((e.type === 'boom_boom' || e.type === 'bowser_jr') && e.state === 'walk' && enemyGrounded) {
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        const jumpEvery = Math.max(52, Math.round(88 / Math.sqrt(speedMult)));
        if (e.stateTimer % jumpEvery === 0 && Math.abs(this.marioX - e.x) < 175) {
          e.vy = -4.8;
        }
      }

      // Bowser Jr. breathes ranged fireballs when standing
      if (e.type === 'bowser_jr' && e.state === 'walk' && (!e.hitFlashTimer || e.hitFlashTimer <= 0)) {
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        if (e.fireTimer === undefined) e.fireTimer = 64;
        e.fireTimer--;
        if (e.fireTimer <= 0) {
          e.fireTimer = Math.max(58, Math.round((95 + Math.random() * 25) / Math.sqrt(speedMult)));
          if (Math.abs(this.marioX - e.x) < 200 && e.y < GameEngine.NES_HEIGHT - 16) {
            const throwDir: -1 | 1 = this.marioX + 8 >= e.x + 10 ? 1 : -1;
            this.sound.playBowserFire();
            this.magicProjectiles.push({
              id: this.nextEntityId++,
              x: throwDir > 0 ? e.x + 16 : e.x - 4,
              y: e.y + 8,
              vx: throwDir * 2.0 * Math.min(1.3, Math.sqrt(speedMult)),
              vy: -0.9,
              animTimer: 0,
              kind: 'fire',
              originX: e.x,
              dir: throwDir,
            });
          }
        }
      }

      // Hammer Bro, Fire Bro, Boomerang Bro, Sumo Bro & Magikoopa ranged attacks
      if (e.type === 'hammer_bro' && e.state === 'walk') {
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        const hopInterval = Math.max(75, Math.round(135 / Math.sqrt(speedMult)));
        if (enemyGrounded && e.stateTimer % hopInterval === 0) {
          e.vy = -5.2;
        }

        if (e.fireTimer === undefined) {
          e.fireTimer = 42;
        }
        e.fireTimer--;
        if (e.fireTimer <= 0) {
          e.fireTimer = Math.max(46, Math.round((76 + Math.random() * 28) / Math.sqrt(speedMult)));
          if (Math.abs(this.marioX - e.x) < 220 && e.y < GameEngine.NES_HEIGHT - 16) {
            const throwDir = this.marioX + 7 >= e.x + 8 ? 1 : -1;
            const distFactor = Math.min(1.0, Math.abs(this.marioX - e.x) / 140);
            this.sound.playKick();
            this.hammerProjectiles.push({
              id: this.nextEntityId++,
              x: throwDir > 0 ? e.x + 10 : e.x - 6,
              y: e.y - 4,
              vx: throwDir * (1.15 + distFactor * 0.85 + Math.random() * 0.25),
              vy: -4.8 - Math.random() * 0.8,
              animTimer: 0,
            });
          }
        }
      } else if (e.type === 'fire_bro' && e.state === 'walk') {
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        if (enemyGrounded && e.stateTimer % 105 === 0) {
          e.vy = -4.8;
        }
        if (e.fireTimer === undefined) e.fireTimer = 42;
        e.fireTimer--;
        if (e.fireTimer <= 0) {
          e.fireTimer = Math.max(48, Math.round((78 + Math.random() * 24) / Math.sqrt(speedMult)));
          if (Math.abs(this.marioX - e.x) < 210 && e.y < GameEngine.NES_HEIGHT - 16) {
            const throwDir: -1 | 1 = this.marioX + 7 >= e.x + 8 ? 1 : -1;
            this.sound.playFireball();
            this.magicProjectiles.push({
              id: this.nextEntityId++,
              x: throwDir > 0 ? e.x + 12 : e.x - 4,
              y: e.y + 8,
              vx: throwDir * 2.15 * Math.min(1.3, Math.sqrt(speedMult)),
              vy: -1.4,
              animTimer: 0,
              kind: 'fire',
              originX: e.x,
              dir: throwDir,
            });
          }
        }
      } else if (e.type === 'boomerang_bro' && e.state === 'walk') {
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        if (enemyGrounded && e.stateTimer % 110 === 0) {
          e.vy = -4.9;
        }
        if (e.fireTimer === undefined) e.fireTimer = 48;
        e.fireTimer--;
        if (e.fireTimer <= 0) {
          e.fireTimer = Math.max(64, Math.round((96 + Math.random() * 24) / Math.sqrt(speedMult)));
          if (Math.abs(this.marioX - e.x) < 215 && e.y < GameEngine.NES_HEIGHT - 16) {
            const throwDir: -1 | 1 = this.marioX + 7 >= e.x + 8 ? 1 : -1;
            this.sound.playKick();
            this.magicProjectiles.push({
              id: this.nextEntityId++,
              x: throwDir > 0 ? e.x + 12 : e.x - 4,
              y: e.y + 4,
              vx: throwDir * 2.55 * Math.min(1.25, Math.sqrt(speedMult)),
              vy: -0.45,
              animTimer: 0,
              kind: 'boomerang',
              originX: e.x,
              dir: throwDir,
            });
          }
        }
      } else if (e.type === 'sumo_bro' && e.state === 'walk') {
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        if (e.fireTimer === undefined) e.fireTimer = 75;
        e.fireTimer--;
        if (e.fireTimer <= 0 && enemyGrounded) {
          e.fireTimer = Math.max(76, Math.round(115 / Math.sqrt(speedMult)));
          e.vy = -2.4;
          if (Math.abs(this.marioX - e.x) < 220) {
            this.triggerScreenShake(2.2, 6);
            this.sound.playBridgeCollapse();
            for (const fDir of [-1, 1] as const) {
              this.magicProjectiles.push({
                id: this.nextEntityId++,
                x: e.x + (fDir > 0 ? 14 : -4),
                y: e.y + e.height - 10,
                vx: fDir * 1.85 * Math.min(1.25, Math.sqrt(speedMult)),
                vy: 0,
                animTimer: 0,
                kind: 'flame',
                originX: e.x,
                dir: fDir,
              });
            }
          }
        }
      } else if (e.type === 'magikoopa' && e.state === 'walk') {
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        if (enemyGrounded && e.stateTimer % 120 === 0) {
          e.vy = -3.8;
        }
        if (e.fireTimer === undefined) {
          e.fireTimer = 68;
        }
        e.fireTimer--;
        if (e.fireTimer <= 0) {
          e.fireTimer = Math.max(66, Math.round((105 + Math.random() * 30) / Math.sqrt(speedMult)));
          if (Math.abs(this.marioX - e.x) < 210 && e.y < GameEngine.NES_HEIGHT - 16) {
            const dx = this.marioX + 8 - (e.x + 8);
            const dy = this.marioY + this.getMarioHeight() / 2 - (e.y + 10);
            const dist = Math.hypot(dx, dy) || 1;
            const boltSpeed = 1.9 * Math.min(1.35, Math.sqrt(speedMult));
            this.sound.playBowserFire();
            this.magicProjectiles.push({
              id: this.nextEntityId++,
              x: e.x + (dx >= 0 ? 12 : -4),
              y: e.y + 8,
              vx: (dx / dist) * boltSpeed,
              vy: (dy / dist) * boltSpeed,
              animTimer: 0,
              kind: 'magic',
            });
          }
        }
      }

      // Red Koopa, Dry Bones, Spike Top, Shy Guy, Koopatrol & calm Wiggler smart ledge-turn AI
      if (
        (e.type === 'red_koopa' ||
          e.type === 'dry_bones' ||
          e.type === 'spike_top' ||
          e.type === 'shy_guy' ||
          e.type === 'koopatrol' ||
          (e.type === 'wiggler' && !e.enraged)) &&
        e.state === 'walk' &&
        enemyGrounded
      ) {
        const probeX = e.vx > 0 ? e.x + e.width + 2 : e.x - 2;
        if (groundedFloatingPlatform) {
          const staysOnPlat =
            probeX >= groundedFloatingPlatform.x + 2 &&
            probeX <= groundedFloatingPlatform.x + groundedFloatingPlatform.width - 2;
          if (!staysOnPlat) {
            e.vx = -e.vx;
            e.facing = e.vx > 0 ? 'right' : 'left';
          }
        } else {
          const probeTX = Math.floor(probeX / GameEngine.TILE_SIZE);
          const footTY = Math.floor((e.y + e.height + 2) / GameEngine.TILE_SIZE);
          if (probeTX >= 0 && probeTX < this.level.width && footTY >= 0 && footTY < this.level.height) {
            const groundAhead = this.level.tiles[footTY]?.[probeTX];
            if (!this.isBlockTileSolid(groundAhead)) {
              e.vx = -e.vx;
              e.facing = e.vx > 0 ? 'right' : 'left';
            }
          }
        }
      }

      // Clean up enemies that fall into pits
      if (e.y > GameEngine.NES_HEIGHT + 32) {
        e.alive = false;
        e.state = 'flipped';
        return;
      }

      // Ground enemy-to-enemy interactions
      if (e.state === 'shell_moving') {
        // Moving shell kills other enemies with impact screen-shake & classic escalating combo
        const shellBox: Rect = { x: e.x, y: e.y, width: e.width, height: e.height };
        this.enemies.forEach(other => {
          if (other.id !== e.id && other.alive && other.type !== 'thwomp' && this.rectsIntersect(shellBox, { x: other.x, y: other.y, width: other.width, height: other.height })) {
            const otherWasMovingShell = other.state === 'shell_moving';
            other.alive = false;
            other.state = 'flipped';
            other.vy = -5;
            if (otherWasMovingShell) {
              e.alive = false;
              e.state = 'flipped';
              e.vy = -5;
            }
            this.sound.playKick();
            this.triggerScreenShake(3.0, 7);
            this.spawnEnemyDefeatParticles(other.x, other.y, other.type, false, 'shell');
            if (otherWasMovingShell) {
              this.spawnEnemyDefeatParticles(e.x, e.y, e.type, false, 'shell');
            }
            const streak = e.shellKillStreak ?? 0;
            e.shellKillStreak = streak + 1;
            if (streak < GameEngine.SHELL_STREAK_SCORES.length) {
              this.addScore(GameEngine.SHELL_STREAK_SCORES[streak], other.x, other.y);
            } else {
              this.awardExtraLife(other.x, other.y);
            }
            this.recordEnemyDefeat(other.type);
            if (otherWasMovingShell) {
              this.recordEnemyDefeat(e.type);
            }
          }
        });
      } else if (
        e.state === 'walk' &&
        e.type !== 'paratroopa' &&
        e.type !== 'para_goomba' &&
        e.type !== 'hammer_bro' &&
        e.type !== 'fire_bro' &&
        e.type !== 'boomerang_bro' &&
        e.type !== 'sumo_bro' &&
        e.type !== 'magikoopa'
      ) {
        // Walking ground enemies bump and reverse direction on contact with each other or idle shells
        for (const other of this.enemies) {
          if (
            other.id === e.id ||
            !other.alive ||
            (other.state !== 'walk' && other.state !== 'shell_idle') ||
            other.type === 'piranha' ||
            other.type === 'blooper' ||
            other.type === 'cheep_cheep' ||
            other.type === 'fast_cheep' ||
            other.type === 'bullet_bill' ||
            other.type === 'torpedo_ted' ||
            other.type === 'urchin' ||
            other.type === 'paratroopa' ||
            other.type === 'para_goomba' ||
            other.type === 'hammer_bro' ||
            other.type === 'fire_bro' ||
            other.type === 'boomerang_bro' ||
            other.type === 'sumo_bro' ||
            other.type === 'magikoopa' ||
            other.type === 'lakitu' ||
            other.type === 'swoop' ||
            other.type === 'chain_chomp' ||
            other.type === 'fuzzy' ||
            other.type === 'boo' ||
            other.type === 'thwomp'
          ) {
            continue;
          }

          const overlapX = Math.min(e.x + e.width, other.x + other.width) - Math.max(e.x, other.x);
          const overlapY = Math.min(e.y + e.height, other.y + other.height) - Math.max(e.y, other.y);
          if (overlapX > 0 && overlapY > 2) {
            const eCenter = e.x + e.width / 2;
            const otherCenter = other.x + other.width / 2;
            const eLeft = eCenter <= otherCenter;
            const prevEX = e.x;
            const prevOtherX = other.x;

            if (other.state === 'walk') {
              const halfPush = overlapX / 2;
              e.x += eLeft ? -halfPush : halfPush;
              other.x += eLeft ? halfPush : -halfPush;
              e.vx = eLeft ? -Math.abs(e.vx) : Math.abs(e.vx);
              e.facing = e.vx > 0 ? 'right' : 'left';
              other.vx = eLeft ? Math.abs(other.vx) : -Math.abs(other.vx);
              other.facing = other.vx > 0 ? 'right' : 'left';
            } else {
              e.x = eLeft ? other.x - e.width : other.x + other.width;
              e.vx = eLeft ? -Math.abs(e.vx) : Math.abs(e.vx);
              e.facing = e.vx > 0 ? 'right' : 'left';
            }

            // Ensure separation doesn't push either enemy into a solid pipe/wall
            const eHitsWall = this.getTilesIntersecting({ x: e.x, y: e.y + 1, width: e.width, height: e.height - 3 }).some(t => this.isBlockTileSolid(t.tile));
            if (eHitsWall) {
              e.x = prevEX;
            }
            if (other.state === 'walk') {
              const otherHitsWall = this.getTilesIntersecting({ x: other.x, y: other.y + 1, width: other.width, height: other.height - 3 }).some(t => this.isBlockTileSolid(t.tile));
              if (otherHitsWall) {
                other.x = prevOtherX;
              }
            }
          }
        }
      }

      // Check collision with Mario (only during active playable states)
      const canCollideWithMario =
        this.marioState !== 'dead' &&
        this.marioState !== 'pipe_entering' &&
        this.marioState !== 'pipe_exiting' &&
        this.marioState !== 'pole_slide' &&
        this.marioState !== 'castle_walk' &&
        this.marioState !== 'castle_entered';

      if (canCollideWithMario && !(e.type === 'dry_bones' && e.state === 'shell_idle')) {
        const currentMarioBox = this.getMarioHitbox();
        const enemyHitbox: Rect = { x: e.x + 1, y: e.y + 1, width: e.width - 2, height: e.height - 1 };
        if (this.rectsIntersect(currentMarioBox, enemyHitbox)) {
          // Is Mario jumping/falling down on top of enemy?
          const prevMarioBottom = currentMarioBox.y + currentMarioBox.height - this.marioVy;
          const isShell =
            (e.type === 'koopa' ||
              e.type === 'red_koopa' ||
              e.type === 'buzzy_beetle' ||
              e.type === 'bob_omb' ||
              e.type === 'galoomba' ||
              e.type === 'koopatrol') &&
            (e.state === 'shell_idle' || e.state === 'shell_moving');
          const isStomp =
            this.marioVy > 0 &&
            prevMarioBottom <= e.y + (isShell ? 12 : this.isSpinJumping ? 13 : 9);
          if (
            (e.type === 'koopa' ||
              e.type === 'red_koopa' ||
              e.type === 'buzzy_beetle' ||
              e.type === 'galoomba' ||
              e.type === 'koopatrol') &&
            e.state === 'shell_moving' &&
            e.stateTimer > 0 &&
            !isStomp
          ) {
            return;
          }
          if (e.type === 'bob_omb' && e.state === 'shell_moving' && e.stateTimer > 112 && !isStomp) {
            return;
          }
          this.marioHitEnemy(e, isStomp);
        }
      }
    });

    // Cleanup dead, squashed, and fallen offscreen dead enemies
    this.enemies = this.enemies.filter(
      e =>
        (e.alive || e.state === 'flipped' || e.state === 'squashed') &&
        (e.state !== 'squashed' || e.stateTimer < 30) &&
        (e.state !== 'flipped' || e.y <= GameEngine.NES_HEIGHT + 48)
    );
  }

  public isSpinBounceProtectedEnemy(type: EnemyType | string): boolean {
    return (
      type === 'boo' ||
      type === 'piranha' ||
      type === 'dry_bones' ||
      type === 'bowser' ||
      type === 'spiny' ||
      type === 'spike_top' ||
      type === 'pokey' ||
      type === 'torpedo_ted' ||
      type === 'thwomp' ||
      type === 'chain_chomp' ||
      type === 'koopatrol' ||
      type === 'fuzzy' ||
      type === 'urchin'
    );
  }

  private detonateBobOmb(e: Enemy) {
    if (!e.alive) return;
    const blastCenterX = e.x + e.width / 2;
    const blastCenterY = e.y + e.height / 2;
    e.alive = false;
    e.state = 'flipped';
    e.vx = 0;
    e.vy = 0;
    e.y = GameEngine.NES_HEIGHT + 96;
    if (this.heldShellEnemyId === e.id) {
      this.heldShellEnemyId = null;
    }

    this.sound.playBridgeCollapse();
    this.triggerScreenShake(4.2, 12);
    this.spawnEnemyDefeatParticles(blastCenterX - 8, blastCenterY - 8, 'bob_omb', false, 'fire');
    this.particleSystem.emitSmokePuff(blastCenterX - 6, blastCenterY - 6);
    this.particleSystem.emitSmokePuff(blastCenterX + 4, blastCenterY - 4);
    this.particleSystem.emitScoreText('BOOM!', blastCenterX - 12, blastCenterY - 16, {
      maxLife: 34,
      vy: -0.9,
      color: '#ff9030',
    });

    // Break nearby breakable blocks in 36px blast radius
    const minTX = Math.max(0, Math.floor((blastCenterX - 36) / GameEngine.TILE_SIZE));
    const maxTX = Math.min(this.level.width - 1, Math.floor((blastCenterX + 36) / GameEngine.TILE_SIZE));
    const minTY = Math.max(0, Math.floor((blastCenterY - 36) / GameEngine.TILE_SIZE));
    const maxTY = Math.min(this.level.height - 1, Math.floor((blastCenterY + 36) / GameEngine.TILE_SIZE));
    for (let ty = minTY; ty <= maxTY; ty++) {
      for (let tx = minTX; tx <= maxTX; tx++) {
        const block = this.level.tiles[ty]?.[tx];
        if (!block) continue;
        if (
          block.type === 'brick' ||
          block.type === 'underground_brick' ||
          block.type === 'ghost_brick' ||
          block.type === 'turn_block'
        ) {
          const cx = tx * GameEngine.TILE_SIZE + 8;
          const cy = ty * GameEngine.TILE_SIZE + 8;
          if (Math.hypot(cx - blastCenterX, cy - blastCenterY) <= 38) {
            this.level.tiles[ty][tx] = null;
            this.particleSystem.emitBrickBreak(tx * GameEngine.TILE_SIZE, ty * GameEngine.TILE_SIZE, this.level.theme);
          }
        }
      }
    }

    // Blast nearby enemies in 44px radius
    for (const other of this.enemies) {
      if (other.id === e.id || !other.alive || other.type === 'lava_bubble' || other.type === 'thwomp') {
        continue;
      }
      const ox = other.x + other.width / 2;
      const oy = other.y + other.height / 2;
      if (Math.hypot(ox - blastCenterX, oy - blastCenterY) <= 44) {
        if (other.type === 'bob_omb') {
          other.state = 'shell_idle';
          other.stateTimer = Math.min(other.stateTimer || 8, 8);
          continue;
        }
        other.alive = false;
        other.state = 'flipped';
        other.vy = -5.2;
        other.vx = ox >= blastCenterX ? 2.2 : -2.2;
        this.spawnEnemyDefeatParticles(other.x, other.y, other.type, false, 'fire');
        this.addScore(other.type === 'bowser' ? 2000 : other.type === 'boom_boom' ? 1500 : 200, other.x, other.y);
        this.recordEnemyDefeat(other.type);
      }
    }

    // Hurt Mario if caught close to the explosion
    const marioCenterX = this.marioX + 8;
    const marioCenterY = this.marioY + this.getMarioHeight() / 2;
    if (Math.hypot(marioCenterX - blastCenterX, marioCenterY - blastCenterY) <= 26) {
      this.damageMario();
    }
  }

  private triggerSpinBounce(impactX: number, impactY: number, soundKind: 'bounce' | 'stomp' = 'bounce') {
    const holdBoost = Boolean(this.controls.spinJump || this.controls.jump);
    this.isSpinJumping = true;
    this.marioGrounded = false;
    this.marioState = 'jumping';
    this.marioVy = holdBoost ? -6.8 : -5.4;
    this.spawnPowerUpSparkles(impactX - 4, impactY - 4);
    if (soundKind === 'stomp') {
      this.sound.playStomp();
    } else {
      this.sound.playSpinBounce();
    }
    this.triggerScreenShake(1.6, 4);
  }

  private awardExtraLife(x: number, y: number) {
    this.awardLives(1);
    this.sound.play1Up();
    const isFemboy = !this.isFamilySafeMode && this.marioPower === 'femboy';
    const message = isFemboy ? 'Cumming' : 'Life UP';
    this.particleSystem.emitScoreText(message, x - 8, y - 10, {
      maxLife: 45,
      vy: -1.0,
      color: isFemboy ? '#ff70c8' : '#78f858',
    });
    if (isFemboy) {
      this.spawnFemboyHeartParticle(x + 8, y - 4);
    }
  }

  private awardStompCombo(x: number, y: number, minStep: number = 0) {
    const step = Math.max(this.stompComboCount, minStep);
    this.stompComboCount = step + 1;
    if (step < GameEngine.STOMP_COMBO_SCORES.length) {
      this.addScore(GameEngine.STOMP_COMBO_SCORES[step], x, y);
    } else {
      this.awardExtraLife(x, y);
    }
  }

  private marioHitEnemy(e: Enemy, isStomp: boolean) {
    // Starman kills everything except lava sparks with classic combo escalation
    if (this.marioStarTimer > 0) {
      if (e.type === 'lava_bubble') return;
      e.alive = false;
      e.state = 'flipped';
      e.vy = -5;
      this.sound.playKick();
      this.triggerLargeEnemyImpactShake(e);
      this.spawnEnemyDefeatParticles(
        e.x,
        e.y,
        e.type,
        false,
        e.type === 'bowser' ? 'boss' : 'star'
      );
      if (e.type === 'bowser') {
        this.addScore(5000, e.x, e.y, `${this.getBossDisplayName(e).toUpperCase()}!`);
      } else {
        const step = this.starComboCount;
        this.starComboCount++;
        if (step < GameEngine.STOMP_COMBO_SCORES.length) {
          this.addScore(GameEngine.STOMP_COMBO_SCORES[step], e.x, e.y);
        } else {
          this.awardExtraLife(e.x, e.y);
        }
      }
      this.recordEnemyDefeat(e.type);
      return;
    }

    if (isStomp) {
      // R1.19.1CU.5: SMW Spin Jump bounces safely off Boos, Piranha Plants, Bowser, Dry Bones, and spiky/armored enemies
      if (this.isSpinJumping) {
        if ((this.isSpinBounceProtectedEnemy(e.type) && e.type !== 'dry_bones') || (e.type === 'bowser_jr' && Boolean(e.hitFlashTimer && e.hitFlashTimer > 0))) {
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.triggerSpinBounce(e.x + e.width / 2, e.y, 'bounce');
          return;
        }
        if (e.type === 'dry_bones') {
          if (e.state === 'walk') {
            this.triggerLargeEnemyImpactShake(e);
            e.state = 'shell_idle';
            e.stateTimer = 210;
            e.vx = 0;
            e.y += 8;
            e.height = 16;
            this.spawnEnemyDefeatParticles(e.x, e.y, e.type, false, 'squash');
            this.awardStompCombo(e.x, e.y);
          }
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.triggerSpinBounce(e.x + e.width / 2, e.y, 'stomp');
          return;
        }
        if (
          e.type === 'goomba' ||
          e.type === 'galoomba' ||
          e.type === 'shy_guy' ||
          e.type === 'para_goomba' ||
          e.type === 'koopa' ||
          e.type === 'red_koopa' ||
          e.type === 'paratroopa' ||
          e.type === 'hammer_bro' ||
          e.type === 'fire_bro' ||
          e.type === 'boomerang_bro' ||
          e.type === 'bullet_bill' ||
          e.type === 'buzzy_beetle' ||
          e.type === 'monty_mole' ||
          e.type === 'rex' ||
          e.type === 'swoop' ||
          e.type === 'lakitu' ||
          e.type === 'magikoopa'
        ) {
          e.alive = false;
          e.state =
            e.type === 'goomba' ||
            e.type === 'galoomba' ||
            e.type === 'shy_guy' ||
            e.type === 'para_goomba' ||
            e.type === 'monty_mole' ||
            e.type === 'rex'
              ? 'squashed'
              : 'flipped';
          e.vx = 0;
          e.vy = e.state === 'squashed' ? 0 : -4.2;
          this.spawnEnemyDefeatParticles(e.x, e.y, e.type, false, e.state === 'squashed' ? 'squash' : 'default');
          const minStep =
            e.type === 'hammer_bro' || e.type === 'fire_bro' || e.type === 'boomerang_bro' || e.type === 'magikoopa'
              ? 5
              : e.type === 'lakitu'
              ? 4
              : e.type === 'bullet_bill'
              ? 1
              : 0;
          this.awardStompCombo(e.x, e.y, minStep);
          this.recordEnemyDefeat(e.type);
          this.triggerSpinBounce(e.x + e.width / 2, e.y, 'stomp');
          return;
        }
        if (e.type === 'bob_omb') {
          if (e.state === 'walk') {
            e.state = 'shell_idle';
            e.stateTimer = 120;
            e.vx = 0;
            this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
            this.awardStompCombo(e.x, e.y);
          } else {
            e.state = 'shell_moving';
            e.vx = this.marioX + 7 < e.x + 8 ? 4.0 : -4.0;
            this.sound.playKick();
          }
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.triggerSpinBounce(e.x + e.width / 2, e.y, 'stomp');
          return;
        }
        if (e.type === 'wiggler') {
          if (!e.enraged) {
            const speedMult = this.level.enemySpeedMultiplier ?? 1;
            const dir: -1 | 1 = this.marioX >= e.x ? 1 : -1;
            e.enraged = true;
            e.hp = 1;
            e.hitFlashTimer = 12;
            e.facing = dir > 0 ? 'right' : 'left';
            e.vx = dir * 1.85 * speedMult;
            this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
            this.addScore(200, e.x, e.y, 'FURIOSA!');
          }
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.triggerSpinBounce(e.x + e.width / 2, e.y, 'stomp');
          return;
        }
        if (e.type === 'chargin_chuck' || e.type === 'boom_boom' || e.type === 'sumo_bro' || e.type === 'bowser_jr') {
          const defaultHp = e.type === 'bowser_jr' ? 4 : e.type === 'sumo_bro' ? 2 : 3;
          e.hp = (e.hp ?? defaultHp) - 1;
          e.hitFlashTimer = e.type === 'boom_boom' || e.type === 'bowser_jr' ? 26 : 14;
          if (e.hp <= 0) {
            e.alive = false;
            e.state = 'flipped';
            e.vx = 0;
            e.vy = -4.5;
            this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
            if (e.type === 'bowser_jr') {
              this.addScore(3500, e.x, e.y, 'BOWSER JR.!');
            } else if (e.type === 'boom_boom') {
              this.addScore(2500, e.x, e.y, 'BOOM BOOM!');
            } else {
              this.awardStompCombo(e.x, e.y, 5);
            }
            this.recordEnemyDefeat(e.type);
          } else {
            this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
            this.addScore(e.type === 'bowser_jr' ? 400 : e.type === 'boom_boom' ? 300 : 200, e.x, e.y);
          }
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.triggerSpinBounce(e.x + e.width / 2, e.y, 'stomp');
          return;
        }
      }

      if (e.type === 'bowser_jr' && e.hitFlashTimer && e.hitFlashTimer > 0) {
        // Bowser Jr. spinning in his spiked shell repels normal stomps
        this.damageMario();
        return;
      }

      if (e.type === 'goomba' || e.type === 'shy_guy' || e.type === 'monty_mole' || e.type === 'swoop') {
        e.alive = false;
        e.state = e.type === 'swoop' ? 'flipped' : 'squashed';
        if (e.type === 'swoop') {
          e.vx = 0;
          e.vy = -3.8;
        }
        this.sound.playStomp();
        this.marioVy = -6.0; // Stomp bounce
        this.triggerScreenShake(1.5, 4);
        this.spawnEnemyDefeatParticles(e.x, e.y, e.type, false, e.state === 'squashed' ? 'squash' : 'default');
        this.awardStompCombo(e.x, e.y, e.type === 'monty_mole' ? 1 : 0);
        this.recordEnemyDefeat(e.type);
      } else if (e.type === 'galoomba') {
        if (e.state === 'walk') {
          e.state = 'shell_idle';
          e.stateTimer = 240;
          e.vx = 0;
          e.shellKillStreak = 0;
          this.sound.playStomp();
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.marioVy = -5.8;
          this.spawnEnemyDefeatParticles(e.x, e.y, 'galoomba');
          this.awardStompCombo(e.x, e.y);
        } else if (e.state === 'shell_moving') {
          e.state = 'shell_idle';
          e.stateTimer = 240;
          e.vx = 0;
          this.sound.playStomp();
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.marioVy = -5.5;
        } else {
          e.state = 'shell_moving';
          e.stateTimer = 8;
          e.shellKillStreak = 0;
          e.vx = this.marioX + 7 < e.x + 8 ? 4.0 : -4.0;
          this.sound.playKick();
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.marioVy = -5.2;
        }
      } else if (e.type === 'para_goomba') {
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        this.triggerLargeEnemyImpactShake(e);
        e.type = 'goomba';
        e.state = 'walk';
        e.vy = 0;
        e.vx = EnemySpawnManager.getInitialVelocity('goomba', speedMult, e.vx >= 0 ? 1 : -1);
        this.sound.playStomp();
        this.marioVy = -6.0;
        this.spawnEnemyDefeatParticles(e.x, e.y, 'para_goomba');
        this.awardStompCombo(e.x, e.y);
      } else if (e.type === 'wiggler') {
        if (!e.enraged) {
          const speedMult = this.level.enemySpeedMultiplier ?? 1;
          const dir: -1 | 1 = this.marioX >= e.x ? 1 : -1;
          e.enraged = true;
          e.hp = 1;
          e.hitFlashTimer = 14;
          e.facing = dir > 0 ? 'right' : 'left';
          e.vx = dir * 1.85 * speedMult;
          this.triggerLargeEnemyImpactShake(e);
          this.spawnEnemyDefeatParticles(e.x, e.y, 'wiggler');
          this.addScore(200, e.x, e.y, 'FURIOSA!');
        }
        this.sound.playStomp();
        this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
        this.marioVy = -5.8;
      } else if (e.type === 'lakitu' || e.type === 'magikoopa') {
        e.alive = false;
        e.state = 'flipped';
        e.vy = -4.6;
        e.vx = 0;
        this.sound.playStomp();
        this.marioVy = -6.2;
        this.triggerLargeEnemyImpactShake(e);
        this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
        this.awardStompCombo(e.x, e.y, e.type === 'magikoopa' ? 5 : 4);
        this.recordEnemyDefeat(e.type);
      } else if (e.type === 'rex') {
        const currentHp = e.hp ?? 2;
        if (currentHp >= 2) {
          const speedMult = this.level.enemySpeedMultiplier ?? 1;
          e.hp = 1;
          e.y += 8;
          e.height = 16;
          e.vx = (e.vx >= 0 ? 1 : -1) * 1.45 * speedMult;
          this.sound.playStomp();
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.marioVy = -6.0;
          this.triggerLargeEnemyImpactShake(e);
          this.spawnEnemyDefeatParticles(e.x, e.y, e.type, false, 'squash');
          this.awardStompCombo(e.x, e.y);
        } else {
          e.alive = false;
          e.state = 'squashed';
          this.sound.playStomp();
          this.marioVy = -6.0;
          this.triggerScreenShake(1.8, 5);
          this.spawnEnemyDefeatParticles(e.x, e.y, e.type, false, 'squash');
          this.awardStompCombo(e.x, e.y, 1);
          this.recordEnemyDefeat(e.type);
        }
      } else if (e.type === 'chargin_chuck' || e.type === 'boom_boom' || e.type === 'sumo_bro' || e.type === 'bowser_jr') {
        const defaultHp = e.type === 'bowser_jr' ? 4 : e.type === 'sumo_bro' ? 2 : 3;
        e.hp = (e.hp ?? defaultHp) - 1;
        e.hitFlashTimer = e.type === 'bowser_jr' ? 32 : e.type === 'boom_boom' ? 28 : 14;
        this.sound.playStomp();
        this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
        this.marioVy = -6.2;
        this.triggerLargeEnemyImpactShake(e);
        this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
        if (e.hp <= 0) {
          e.alive = false;
          e.state = 'flipped';
          e.vy = -4.5;
          e.vx = 0;
          if (e.type === 'bowser_jr') {
            this.addScore(3500, e.x, e.y, 'BOWSER JR.!');
          } else if (e.type === 'boom_boom') {
            this.addScore(2500, e.x, e.y, 'BOOM BOOM!');
          } else {
            this.awardStompCombo(e.x, e.y, 5);
          }
          this.recordEnemyDefeat(e.type);
        } else {
          this.addScore(e.type === 'bowser_jr' ? 400 : e.type === 'boom_boom' ? 300 : 200, e.x, e.y);
        }
      } else if (e.type === 'bullet_bill') {
        e.alive = false;
        e.state = 'flipped';
        e.vx = 0;
        e.vy = 2.5;
        this.sound.playStomp();
        this.marioVy = -6.2;
        this.triggerScreenShake(2.5, 7);
        this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
        this.awardStompCombo(e.x, e.y, 1);
        this.recordEnemyDefeat(e.type);
      } else if (e.type === 'paratroopa') {
        // Stomping a Paratroopa knocks off its wings and turns it into a fast Red Koopa
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        this.triggerLargeEnemyImpactShake(e);
        e.type = 'red_koopa';
        e.state = 'walk';
        e.vy = 0;
        e.vx = EnemySpawnManager.getInitialVelocity('red_koopa', speedMult, e.vx >= 0 ? 1 : -1);
        this.sound.playStomp();
        this.marioVy = -6.0;
        this.spawnEnemyDefeatParticles(e.x, e.y, 'paratroopa');
        this.awardStompCombo(e.x, e.y);
      } else if (e.type === 'hammer_bro' || e.type === 'fire_bro' || e.type === 'boomerang_bro') {
        // Stomping any Bro defeats it for high points (1000+ pts)
        e.alive = false;
        e.state = 'flipped';
        e.vy = -5.0;
        e.vx = 0;
        this.sound.playStomp();
        this.marioVy = -6.0;
        this.triggerLargeEnemyImpactShake(e);
        this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
        this.awardStompCombo(e.x, e.y, 5);
        this.recordEnemyDefeat(e.type);
      } else if (e.type === 'bob_omb') {
        if (e.state === 'walk') {
          e.state = 'shell_idle';
          e.stateTimer = 120;
          e.vx = 0;
          this.sound.playStomp();
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.marioVy = -5.8;
          this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
          this.awardStompCombo(e.x, e.y);
        } else if (e.state === 'shell_moving') {
          e.state = 'shell_idle';
          e.vx = 0;
          this.sound.playStomp();
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.marioVy = -5.4;
        } else {
          e.state = 'shell_moving';
          e.vx = this.marioX + 7 < e.x + 8 ? 4.0 : -4.0;
          this.sound.playKick();
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.marioVy = -5.2;
        }
      } else if (e.type === 'koopa' || e.type === 'red_koopa' || e.type === 'buzzy_beetle' || (e.type === 'koopatrol' && (e.state === 'shell_idle' || e.state === 'shell_moving'))) {
        if (e.state === 'walk') {
          // Retreat into shell
          this.triggerLargeEnemyImpactShake(e);
          e.state = 'shell_idle';
          e.stateTimer = 330; // ~5.5s before waking back up
          e.vx = 0;
          if (e.type !== 'buzzy_beetle') {
            e.y += 8;
            e.height = 16;
          }
          e.shellKillStreak = 0;
          this.sound.playStomp();
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.marioVy = -6.0;
          this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
          this.awardStompCombo(e.x, e.y);
        } else if (e.state === 'shell_moving') {
          // Stop moving shell & continue airborne bounce combo
          e.state = 'shell_idle';
          e.stateTimer = 330;
          e.vx = 0;
          e.shellKillStreak = 0;
          this.sound.playStomp();
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.marioVy = -5.5;
          this.triggerScreenShake(2.8, 7);
          this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
          this.awardStompCombo(e.x, e.y);
        } else if (e.state === 'shell_idle') {
          // Kick stationary shell from above & continue airborne bounce combo
          e.state = 'shell_moving';
          e.stateTimer = 8; // Post-kick self-hit grace window
          e.shellKillStreak = 0;
          e.vx = this.marioX + 7 < e.x + 8 ? 4.2 : -4.2;
          this.sound.playKick();
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.marioVy = -5.0;
          this.triggerScreenShake(3.0, 7);
          this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
          this.awardStompCombo(e.x, e.y);
        }
      } else if (e.type === 'dry_bones') {
        if (e.state === 'walk') {
          this.triggerLargeEnemyImpactShake(e);
          e.state = 'shell_idle';
          e.stateTimer = 210; // ~3.5s before bones reassemble
          e.vx = 0;
          e.y += 8;
          e.height = 16;
          this.sound.playStomp();
          this.marioY = Math.min(this.marioY, e.y - this.getMarioHeight());
          this.marioVy = -6.0;
          this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
          this.awardStompCombo(e.x, e.y);
        }
      } else {
        // Non-stompable enemies damage Mario
        this.damageMario();
      }
    } else {
      // Hit from side
      if (e.type === 'dry_bones' && e.state === 'shell_idle') {
        return;
      }
      if (
        (e.type === 'koopa' ||
          e.type === 'red_koopa' ||
          e.type === 'buzzy_beetle' ||
          e.type === 'bob_omb' ||
          e.type === 'galoomba' ||
          e.type === 'koopatrol') &&
        e.state === 'shell_idle'
      ) {
        // Hold Run to pick up and carry shell / lit Bob-omb / flipped Galoomba!
        if (
          this.controls.run &&
          !this.isCarryingAnything() &&
          !this.marioOnYoshi &&
          !this.isStatue
        ) {
          this.heldShellEnemyId = e.id;
          e.vx = 0;
          e.vy = 0;
          if (e.type !== 'bob_omb') {
            e.stateTimer = Math.max(e.stateTimer, 240);
          }
          return;
        }
        // Kick shell / lit Bob-omb / flipped Galoomba horizontally
        e.state = 'shell_moving';
        if (e.type !== 'bob_omb') {
          e.stateTimer = 8; // Post-kick self-hit grace window
          e.shellKillStreak = 0;
        } else {
          e.stateTimer = Math.max(12, e.stateTimer);
        }
        e.vx = this.marioX < e.x ? (e.type === 'bob_omb' ? 4.0 : 4.8) : (e.type === 'bob_omb' ? -4.0 : -4.8);
        this.sound.playKick();
        this.triggerScreenShake(3.0, 7);
        this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
        this.addScore(e.type === 'bob_omb' ? 100 : 400, e.x, e.y);
        return;
      }

      // Mario takes damage
      this.damageMario();
    }
  }

  private damageMario() {
    if (
      this.marioStarTimer > 0 ||
      this.marioInvulnerableTimer > 0 ||
      this.marioState === 'dead' ||
      this.marioState === 'pipe_entering' ||
      this.marioState === 'pipe_exiting' ||
      this.isStageClear ||
      this.marioState === 'pole_slide' ||
      this.marioState === 'castle_walk' ||
      this.marioState === 'castle_entered'
    ) {
      return;
    }

    // Tanooki statue is completely immune to normal enemy damage
    if (this.isStatue) return;

    // Editor immortality absorbs all enemy hits without shrinking or losing life
    if (this.isEditorImmortality && !this.isFiniteLivesEnforcedMode()) {
      this.marioInvulnerableTimer = 90;
      this.sound.playPipe();
      this.particleSystem.emitScoreText('IMORTAL', this.marioX, this.marioY - 12, {
        maxLife: 30,
        vy: -0.9,
      });
      return;
    }

    // R1.16.1RZ.4: Riding Yoshi absorbs the hit and Yoshi bolts away cleanly
    if (this.marioOnYoshi) {
      this.dismountYoshi(true);
      this.marioInvulnerableTimer = 100;
      this.sound.playPipe();
      this.triggerScreenShake(2.2, 6);
      this.particleSystem.emitScoreText('YOSHI!', this.marioX, Math.max(20, this.marioY - 12), {
        maxLife: 36,
        vy: -0.9,
        color: '#58f898',
      });
      this.onMultiplayerSyncNeeded?.();
      return;
    }

    this.releaseHeldObject(true);
    this.isSpinJumping = false;
    this.spinJumpTimer = 0;
    if (this.marioPower === 'tanooki' || this.marioPower === 'femboy' || this.marioPower === 'cape') {
      // Tanooki, Femboy, and Cape power-ups downgrade to Super Mario on damage
      this.marioTransitionFrom = this.marioPower;
      this.marioTransitionKind = 'shrink';
      this.marioPower = 'super';
      this.marioInvulnerableTimer = 120;
      this.marioShrinkTimer = 24;
      this.sound.playPipe();
      this.triggerScreenShake(2.0, 6);
      this.dropReservePowerUp(false);
      this.onMultiplayerSyncNeeded?.();
    } else if (this.marioPower === 'fire' || this.marioPower === 'super') {
      // Fire / Super Mario absorbs the hit, retains player life, and reverts to Small Mario with temporary invincibility
      this.marioTransitionFrom = this.marioPower;
      this.marioTransitionKind = 'shrink';
      this.marioPower = 'small';
      this.marioY += 16; // Anchors feet on ground so Mario does not hover
      this.marioInvulnerableTimer = 120; // 2 seconds flashing temporary invincibility after shrink
      this.marioShrinkTimer = 32; // Freeze frames for shrink animation
      this.sound.playPipe();
      this.triggerScreenShake(2.5, 7);
      this.dropReservePowerUp(false);
      this.onMultiplayerSyncNeeded?.();
    } else {
      // Small Mario dies (unless infinite lives is active in allowed modes)
      if (this.infiniteLives && !this.isFiniteLivesEnforcedMode()) {
        this.marioInvulnerableTimer = 180;
        this.sound.playPipe();
        return;
      }
      this.killMario();
    }
  }

  public killMario(isPitFall: boolean = false) {
    if (this.marioState === 'dead') return;
    const wasTall = this.getMarioHeight() > 16;
    this.releaseHeldObject(true);
    this.isSpinJumping = false;
    this.spinJumpTimer = 0;
    this.marioState = 'dead';
    if (this.pSwitchTransformedBlocks.length > 0 || this.pSwitchBlueTimer > 0) {
      this.revertBluePSwitchBlocks(false);
    }
    this.usedPSwitchKindsBeforeDeath.delete('p_switch_cyan');
    this.marioPower = 'small'; // Abyss or damage always removes power-ups
    if (wasTall && !isPitFall) {
      this.marioY += 12; // Keep 16x16 death sprite centered on Mario's body instead of snapping upward
    }
    this.marioOnYoshi = false;
    this.yoshiTongueTimer = 0;
    this.yoshiTongueCooldown = 0;
    this.stats.onYoshi = false;
    this.marioStarTimer = 0;
    this.marioInvulnerableTimer = 0;
    this.marioGrowthTimer = 0;
    this.marioShrinkTimer = 0;
    this.tailWhipTimer = 0;
    this.marioFireThrowTimer = 0;
    this.isStatue = false;
    this.isFluttering = false;
    this.marioVx = 0;
    this.sound.stopMusic();
    this.sound.playDeath();

    if (isPitFall) {
      this.marioVy = 0;
      this.marioDeathTimer = 50; // Pause below the screen while death tune plays
    } else {
      this.marioVy = 0; // Brief freeze before launching upward
      this.marioDeathTimer = 0;
    }
    if (!this.isBonusStageActive) {
      if (!this.stageDeathsKey && this.level) {
        this.stageDeathsKey = this.computeStageDeathKey(this.level);
      }
      this.stageDeaths++;
      this.stats.stageDeaths = this.stageDeaths;
      if (this.shouldSuggestEasyMode()) {
        this.isEasyModeSuggestionActive = true;
        this.stats.suggestEasyMode = true;
      }
    }
    this.onMultiplayerSyncNeeded?.();
  }

  private handleLifeLost() {
    if (this.isGameOver) return;
    this.marioPower = 'small';
    this.marioStarTimer = 0;
    this.stats.stageDeaths = this.stageDeaths;
    this.stats.suggestEasyMode = this.isEasyModeSuggestionActive || this.shouldSuggestEasyMode();

    const activeSmwNodeId =
      this.gameMode === 'smw_world_map' ? this.getActiveSmwNodeId() : null;

    if (this.isFiniteLivesEnforcedMode()) {
      this.infiniteLives = false;
      this.isEditorImmortality = false;
    } else if (this.infiniteLives) {
      this.stats.lives = 99;
      if (this.gameMode === 'smw_world_map') {
        this.returnToSmwOverworldState({
          preserveStageDeathTracker: true,
          preserveCheckpoint: true,
        });
        this.sound.stopMusic();
        this.onSmwReturnToWorldOnDeath?.({
          livesRemaining: 99,
          isGameOver: false,
          nodeId: activeSmwNodeId,
        });
        return;
      }
      // Respawn at checkpoint with classic NES intermission
      this.loadLevel(this.level, true, true);
      return;
    }

    this.stats.lives = Math.max(0, this.stats.lives - 1);
    if (this.stats.lives <= 0) {
      this.syncHighScore(true);
      this.onMultiplayerSyncNeeded?.();
      this.evaluateMultiplayerMatchEnd();
      if (!this.isMultiplayerMatchOver) {
        this.persistRunScoreToRanking();
        this.isGameOver = true;
        this.clearSavedStageCheckpoint();
        this.activeCheckpoint = null;
        this.activatedCheckpointIndices.clear();
        this.sound.playGameOver();
        if (this.gameMode === 'smw_world_map') {
          this.onSmwReturnToWorldOnDeath?.({
            livesRemaining: 0,
            isGameOver: true,
            nodeId: activeSmwNodeId,
          });
        }
      }
    } else if (this.gameMode === 'smw_world_map') {
      // No Modo World, morrer em uma fase com vidas restantes volta para o Mapa do World
      this.returnToSmwOverworldState({
        preserveStageDeathTracker: true,
        preserveCheckpoint: true,
      });
      this.sound.stopMusic();
      this.onSmwReturnToWorldOnDeath?.({
        livesRemaining: this.stats.lives,
        isGameOver: false,
        nodeId: activeSmwNodeId,
      });
    } else {
      // Respawn at checkpoint or stage start with classic NES lives screen
      this.loadLevel(this.level, true, true);
    }
  }

  // --- ITEMS UPDATE ---
  private updateItems() {
    const marioBox = this.getMarioHitbox();
    const canCollectItems =
      this.marioState !== 'dead' &&
      this.marioState !== 'pipe_entering' &&
      this.marioState !== 'pipe_exiting';

    this.items.forEach(item => {
      if (item.collected) return;

      // Emerging from block animation
      if (item.emerging) {
        item.y -= 0.6;
        if (item.y <= item.emergeY) {
          item.emerging = false;
        }
        return;
      }

      if (item.reserveDropGrace && item.reserveDropGrace > 0) {
        item.reserveDropGrace--;
      }

      // Coin collected in air
      if (item.type === 'coin') {
        if (canCollectItems && this.rectsIntersect(marioBox, { x: item.x, y: item.y, width: 16, height: 16 })) {
          this.collectFloatingCoinItem(item);
        }
        return;
      }

      // R1.16.OV.4: Giant Floating "W" Coin (collect 4 in a stage -> +1 Extra Life)
      if (item.type === 'w_coin') {
        const floatOffsetY = Math.sin(Date.now() / 220 + (item.wCoinIndex ?? 0) * 1.4) * 3;
        if (
          canCollectItems &&
          this.rectsIntersect(marioBox, {
            x: item.x - 1,
            y: item.y + floatOffsetY - 1,
            width: item.width + 2,
            height: item.height + 2,
          })
        ) {
          this.collectWCoinItem(item);
        }
        return;
      }

      // R1.16.13U.4: Items released from the Power-Up Reserve Box fall smoothly straight down for Mario to catch
      if (item.fromReserveBox) {
        item.y += 1.45;
        if (item.y > GameEngine.NES_HEIGHT + 24) {
          item.collected = true;
          return;
        }
      } else if (item.type === 'leaf' || item.type === 'feather') {
        // Super Leaf & Cape Feather floating physics: gentle side-to-side oscillation and slow fall
        const swayFreq = item.type === 'feather' ? 175 : 200;
        const swayAmp = item.type === 'feather' ? 1.35 : 1.2;
        const fallSpeed = item.type === 'feather' ? 0.65 : 0.75;
        item.x += Math.sin(Date.now() / swayFreq) * swayAmp;
        item.y += fallSpeed;
      } else {
        // Grounded / Moving items (Super Mushroom, Fire Flower, Starman, 1-UP)
        if (item.type === 'fireflower') {
          item.vx = 0; // Fire Flower remains stationary atop its block
        } else {
          item.x += item.vx;

          // Horizontal collision
          const itemBoxH: Rect = { x: item.x, y: item.y, width: item.width, height: item.height - 2 };
          const tilesH = this.getTilesIntersecting(itemBoxH);
          for (const t of tilesH) {
            if (this.isBlockTileSolid(t.tile)) {
              item.vx = -item.vx;
              item.x += item.vx;
              break;
            }
          }
        }

        // Gravity
        item.vy += 0.35;
        if (item.vy > 5.0) item.vy = 5.0;
        item.y += item.vy;

        // Floor collision
        const itemBoxV: Rect = { x: item.x, y: item.y, width: item.width, height: item.height };
        const tilesV = this.getTilesIntersecting(itemBoxV);
        for (const t of tilesV) {
          if (this.isBlockTileSolid(t.tile)) {
            if (item.vy > 0) {
              item.y = t.tileY * GameEngine.TILE_SIZE - item.height;
              if (item.type === 'star') {
                item.vy = -5.2; // Starman bounces energetically
              } else {
                item.vy = 0;
              }
              break;
            }
          }
        }
      }

      // Mario touches item (respect brief drop grace for Reserve Box items so they descend visibly first)
      if (
        canCollectItems &&
        !(item.reserveDropGrace && item.reserveDropGrace > 0) &&
        this.rectsIntersect(marioBox, { x: item.x, y: item.y, width: 16, height: 16 })
      ) {
        item.collected = true;
        this.collectItem(item);
      }
    });

    this.items = this.items.filter(i => !i.collected);
  }

  private powerToReserveItem(power: MarioPower): ReservePowerItem | null {
    switch (power) {
      case 'super':
        return 'mushroom';
      case 'fire':
        return 'fireflower';
      case 'tanooki':
        return 'leaf';
      case 'cape':
        return 'feather';
      case 'femboy':
        return this.isFamilySafeMode ? 'feather' : 'femboy';
      default:
        return null;
    }
  }

  public dropReservePowerUp(manual: boolean = false): boolean {
    if (!this.reservePowerUp) return false;
    if (
      this.marioState === 'dead' ||
      this.marioState === 'pole_slide' ||
      this.marioState === 'castle_walk' ||
      this.marioState === 'castle_entered' ||
      this.isStageClear ||
      this.isBonusStageActive
    ) {
      return false;
    }

    const itemType = this.reservePowerUp;
    this.reservePowerUp = null;
    this.stats.reservePowerUp = null;

    const spawnX = Math.max(
      this.cameraX + 12,
      Math.min(this.cameraX + GameEngine.NES_WIDTH - 28, Math.round(this.marioX))
    );
    const spawnY = 26;

    this.items.push({
      id: this.nextEntityId++,
      type: itemType,
      x: spawnX,
      y: spawnY,
      vx: 0,
      vy: 0,
      width: 16,
      height: 16,
      grounded: false,
      collected: false,
      emerging: false,
      emergeY: spawnY,
      fromReserveBox: true,
      reserveDropGrace: manual ? 8 : 20,
    });

    this.sound.playPowerUpAppear();
    this.spawnPowerUpSparkles(spawnX, spawnY);
    this.onMultiplayerSyncNeeded?.();
    return true;
  }

  private transitionMarioPower(targetPower: MarioPower, itemX: number, itemY: number, label: string) {
    const safeTarget = sanitizeMarioPowerForAgeRating(targetPower, this.isFamilySafeMode);
    const safeLabel = this.isFamilySafeMode && targetPower === 'femboy' ? 'PENA!' : label;
    this.sound.playPowerUpEat();
    const prevPower = this.marioPower;

    // Super Mushroom never downgrades an already powered-up Big/Fire/Suit Mario (R0.15.6J.3 + R1.16.13U.4)
    if (safeTarget === 'super' && prevPower !== 'small') {
      if (!this.reservePowerUp) {
        this.reservePowerUp = 'mushroom';
        this.stats.reservePowerUp = 'mushroom';
      }
      this.addScore(1000, itemX, itemY);
      this.spawnPowerUpSparkles(this.marioX, this.marioY);
      return;
    }

    // R1.16.13U.4: Store displaced or duplicate power-up in the SMW Reserve Box
    if (prevPower !== 'small') {
      if (prevPower === safeTarget) {
        const dupReserve = this.powerToReserveItem(safeTarget);
        if (dupReserve) {
          this.reservePowerUp = dupReserve;
          this.stats.reservePowerUp = dupReserve;
        }
      } else {
        const prevReserve = this.powerToReserveItem(prevPower);
        if (prevReserve && !(prevPower === 'super' && this.reservePowerUp && this.reservePowerUp !== 'mushroom')) {
          this.reservePowerUp = prevReserve;
          this.stats.reservePowerUp = prevReserve;
        }
      }
    }

    this.marioTransitionFrom = prevPower;
    this.marioPower = safeTarget;

    if (prevPower === 'small' && safeTarget !== 'small') {
      // Shift up 16px so feet remain anchored on ground, while protecting against tight ceiling clipping
      const targetY = this.marioY - 16;
      const headTiles = this.getTilesIntersecting({ x: this.marioX + 1, y: targetY, width: 14, height: 14 }).filter(t =>
        this.isBlockTileSolid(t.tile)
      );
      if (headTiles.length === 0) {
        this.marioY = targetY;
      } else {
        const ceilingBottom = Math.max(...headTiles.map(t => (t.tileY + 1) * GameEngine.TILE_SIZE));
        const spaceBelowClear = !this.getTilesIntersecting({
          x: this.marioX + 1,
          y: ceilingBottom,
          width: 14,
          height: 30,
        }).some(t => this.isBlockTileSolid(t.tile));
        if (spaceBelowClear) {
          this.marioY = ceilingBottom;
        } else {
          this.marioY = targetY;
          this.marioState = 'crouching';
        }
      }
      this.marioTransitionKind = 'grow';
      this.marioGrowthTimer = 36;
    } else if (prevPower !== safeTarget) {
      // Already Big -> switching/upgrading suit (e.g. Super -> Fire Flower) flashes palette without shrinking
      this.marioTransitionKind = 'power_flash';
      this.marioGrowthTimer = 28;
    }

    this.addScore(1000, itemX, itemY, safeLabel);
    this.spawnPowerUpSparkles(this.marioX, this.marioY);
    this.onMultiplayerSyncNeeded?.();
  }

  private collectFloatingCoinItem(item: Item) {
    item.collected = true;
    this.sound.playCoin();
    this.stats.coins++;
    if (this.stats.coins >= 100) {
      this.stats.coins = 0;
      this.awardLives(1);
      this.sound.playPowerUpEat();
    }
    this.spawnCoinParticles(item.x, item.y);
    this.addScore(200, item.x, item.y);
    this.recordAchievementProgress('coins_collected', 1);
  }

  private collectWCoinItem(item: Item) {
    item.collected = true;
    const wIdx = item.wCoinIndex ?? this.collectedWCoinIndices.size;
    if (!this.collectedWCoinIndices.has(wIdx)) {
      this.collectedWCoinIndices.add(wIdx);
    }
    this.wCoinsCollected = this.collectedWCoinIndices.size;
    this.stats.wCoinsCollected = this.wCoinsCollected;
    this.stats.wCoinsTotal = this.wCoinsTotal;
    this.sound.playPowerUpEat();
    this.spawnCoinParticles(item.x + 2, item.y + 4);
    this.spawnItemCollectParticles(item.x + 2, item.y + 4, 'w_coin');
    this.addScore(500, item.x, item.y - 4, `W ${this.wCoinsCollected}/${this.wCoinsTotal}`);
    if (this.wCoinsTotal >= 4 && this.wCoinsCollected >= 4 && !this.wCoinLifeAwardedThisStage) {
      this.wCoinLifeAwardedThisStage = true;
      this.awardExtraLife(this.marioX, Math.max(24, this.marioY - 12));
      this.particleSystem.emitScoreText('4x W! +1 VIDA!', this.marioX, Math.max(20, this.marioY - 22), {
        maxLife: 48,
        vy: -0.9,
      });
      this.recordAchievementProgress('w_coin_sets', 1);
    }
    this.onMultiplayerSyncNeeded?.();
  }

  private collectItem(item: Item) {
    this.spawnItemCollectParticles(
      item.x,
      item.y,
      sanitizeItemTypeForAgeRating(item.type, this.isFamilySafeMode)
    );
    if (item.type === 'leaf') {
      this.transitionMarioPower('tanooki', item.x, item.y, 'TANOOKI!');
    } else if (item.type === 'feather') {
      this.transitionMarioPower('cape', item.x, item.y, 'PENA!');
    } else if (item.type === 'femboy') {
      if (this.isFamilySafeMode) {
        this.transitionMarioPower('cape', item.x, item.y, 'PENA!');
      } else {
        this.transitionMarioPower('femboy', item.x, item.y, 'FEMBOY!');
      }
    } else if (item.type === 'mushroom') {
      this.transitionMarioPower('super', item.x, item.y, 'SUPER!');
    } else if (item.type === 'fireflower') {
      this.transitionMarioPower('fire', item.x, item.y, 'FIRE!');
    } else if (item.type === 'star') {
      this.sound.playPowerUpEat();
      this.marioStarTimer = 600; // 10 seconds of temporary Starman invincibility
      this.starComboCount = 0;
      this.sound.playMusic('starman');
      this.addScore(1000, item.x, item.y, 'STAR!');
      this.spawnPowerUpSparkles(this.marioX, this.marioY);
      this.onMultiplayerSyncNeeded?.();
    } else if (item.type === '1up') {
      this.awardExtraLife(item.x, item.y);
      this.onMultiplayerSyncNeeded?.();
    }
  }

  public spawnItemCollectParticles(x: number, y: number, itemType: Item['type']) {
    this.particleSystem.emitItemCollect(x, y, itemType);
  }

  public spawnPowerUpSparkles(x: number, y: number) {
    this.particleSystem.emitPowerUpSparkles(x, y);
  }

  // --- FIREBALLS UPDATE ---
  private shootFireball() {
    this.sound.playFireball();
    this.marioFireThrowTimer = 8;
    const isCrouching = this.marioPower !== 'small' && this.marioState === 'crouching';
    const dir = this.marioFacing === 'right' ? 1 : -1;
    this.fireballs.push({
      id: this.nextEntityId++,
      x: this.marioFacing === 'right' ? this.marioX + 14 : this.marioX - 4,
      y: isCrouching ? this.marioY + 14 : this.marioY + 8,
      vx: dir * 5.0,
      vy: 1.5,
      alive: true,
      exploding: false,
      explodeTimer: 0,
    });
  }

  private spawnFemboyGroundFireballs() {
    // Allow up to 6 active white fireballs on screen so repeated landings always fire cleanly
    const activeWhite = this.fireballs.filter(fb => fb.color === 'white' && fb.alive && !fb.exploding);
    if (activeWhite.length >= 6) return;

    const height = this.getMarioHeight();
    const spawnY = this.marioY + height - 10;
    this.sound.playFireball();

    this.fireballs.push(
      {
        id: this.nextEntityId++,
        x: this.marioX - 6,
        y: spawnY,
        vx: -4.4,
        vy: -2.0,
        alive: true,
        exploding: false,
        explodeTimer: 0,
        color: 'white',
      },
      {
        id: this.nextEntityId++,
        x: this.marioX + 14,
        y: spawnY,
        vx: 4.4,
        vy: -2.0,
        alive: true,
        exploding: false,
        explodeTimer: 0,
        color: 'white',
      }
    );
  }

  private updateFireballs() {
    this.fireballs.forEach(fb => {
      if (fb.exploding) {
        fb.explodeTimer++;
        return;
      }

      // Horizontal movement & wall collision
      fb.x += fb.vx;
      const fbBoxH: Rect = { x: fb.x, y: fb.y, width: 8, height: 8 };
      const tilesH = this.getTilesIntersecting(fbBoxH);
      for (const t of tilesH) {
        if (this.isBlockTileSolid(t.tile)) {
          fb.exploding = true;
          break;
        }
      }
      if (fb.exploding) return;

      // Vertical movement & ground bounce
      fb.y += fb.vy;
      fb.vy += 0.4;
      const fbBox: Rect = { x: fb.x, y: fb.y, width: 8, height: 8 };
      const tilesV = this.getTilesIntersecting(fbBox);
      for (const t of tilesV) {
        if (this.isBlockTileSolid(t.tile)) {
          if (fb.vy > 0) {
            fb.y = t.tileY * GameEngine.TILE_SIZE - 8;
            fb.vy = -3.8; // Bounce up
          } else {
            fb.exploding = true;
          }
          break;
        }
      }
      if (fb.exploding) return;
      fbBox.y = fb.y;

      // Check enemy hit
      this.enemies.forEach(e => {
        if (e.alive && !fb.exploding && this.rectsIntersect(fbBox, { x: e.x, y: e.y, width: e.width, height: e.height })) {
          fb.exploding = true;
          if (
            e.type === 'boo' ||
            e.type === 'lava_bubble' ||
            e.type === 'buzzy_beetle' ||
            e.type === 'spike_top' ||
            e.type === 'torpedo_ted' ||
            e.type === 'thwomp' ||
            e.type === 'chain_chomp' ||
            e.type === 'koopatrol' ||
            e.type === 'urchin'
          ) {
            this.sound.playBump();
            return;
          }
          if (e.type === 'bob_omb') {
            this.detonateBobOmb(e);
            this.recordEnemyDefeat('bob_omb');
            return;
          }
          if (
            e.type === 'chargin_chuck' ||
            e.type === 'rex' ||
            e.type === 'boom_boom' ||
            e.type === 'sumo_bro' ||
            e.type === 'bowser_jr'
          ) {
            const defaultHp =
              e.type === 'bowser_jr'
                ? 4
                : e.type === 'chargin_chuck' || e.type === 'boom_boom'
                ? 3
                : 2;
            e.hp = (e.hp ?? defaultHp) - 1;
            e.hitFlashTimer = e.type === 'boom_boom' || e.type === 'bowser_jr' ? 18 : 10;
            this.sound.playKick();
            this.spawnEnemyDefeatParticles(fb.x, fb.y, e.type);
            if (e.hp > 0) {
              if (e.type === 'rex') {
                e.y += 8;
                e.height = 16;
              }
              this.addScore(100, e.x, e.y);
              return;
            }
          }
          if (e.type === 'dry_bones') {
            if (e.state === 'walk') {
              e.state = 'shell_idle';
              e.stateTimer = 210;
              e.vx = 0;
              e.y += 8;
              e.height = 16;
              this.sound.playKick();
              this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
              this.addScore(200, e.x, e.y);
            } else {
              e.stateTimer = 210;
            }
            return;
          }
          if (e.type === 'bowser') {
            e.hp = (e.hp ?? 5) - 1;
            e.hitFlashTimer = 10;
            this.sound.playKick();
            this.spawnEnemyDefeatParticles(fb.x, fb.y, 'bowser');
            if (e.hp <= 0) {
              e.alive = false;
              e.state = 'flipped';
              e.vy = -5.5;
              this.triggerScreenShake(4.0, 12);
              this.addScore(5000, e.x, e.y, `${this.getBossDisplayName(e).toUpperCase()}!`);
              this.recordEnemyDefeat('bowser');
              if (fb.color === 'white') {
                this.spawnFemboyHeartParticle(e.x + e.width / 2, e.y + 4);
              }
            } else {
              this.addScore(100, e.x, e.y);
            }
            return;
          }
          // Fireball-defeatable enemies turn into coins!
          const defeatY = e.y;
          e.alive = false;
          e.state = 'flipped';
          e.vy = 0;
          const coinX = Math.round(e.x);
          const coinY = Math.max(
            24,
            Math.min(12 * GameEngine.TILE_SIZE, Math.round(defeatY + Math.max(0, e.height - 16)))
          );
          e.y = GameEngine.NES_HEIGHT + 96;
          this.items.push({
            id: this.nextEntityId++,
            type: 'coin',
            x: coinX,
            y: coinY,
            vx: 0,
            vy: 0,
            width: 16,
            height: 16,
            grounded: true,
            collected: false,
            emerging: false,
            emergeY: coinY,
          });
          this.sound.playCoin();
          this.spawnEnemyDefeatParticles(e.x, defeatY, e.type, false, 'fire');
          this.spawnCoinParticles(coinX, coinY);
          if (fb.color === 'white') {
            this.spawnFemboyHeartParticle(e.x + e.width / 2, coinY);
          }
          const defeatScore = e.type === 'bowser_jr' ? 3500 : e.type === 'boom_boom' ? 2500 : 200;
          const defeatLabel =
            e.type === 'bowser_jr' ? 'BOWSER JR.!' : e.type === 'boom_boom' ? 'BOOM BOOM!' : 'MOEDA!';
          this.addScore(defeatScore, coinX, coinY, defeatLabel);
          this.recordEnemyDefeat(e.type);
        }
      });

      // Offscreen
      if (fb.x > this.cameraX + GameEngine.NES_WIDTH || fb.x < this.cameraX - 20 || fb.y > GameEngine.NES_HEIGHT) {
        fb.alive = false;
      }
    });

    this.fireballs = this.fireballs.filter(fb => fb.alive && fb.explodeTimer < 10);
  }

  private updateBossFireballs() {
    if (this.bossFireballs.length === 0) return;
    const canHitMario =
      this.marioState !== 'dead' &&
      this.marioState !== 'pipe_entering' &&
      this.marioState !== 'pipe_exiting' &&
      this.marioState !== 'pole_slide' &&
      this.marioState !== 'castle_walk' &&
      this.marioState !== 'castle_entered';
    const marioBox = this.getMarioHitbox();

    this.bossFireballs.forEach(bf => {
      bf.x += bf.vx;
      bf.animTimer++;
      if (canHitMario) {
        const bfBox: Rect = { x: bf.x + 1, y: bf.y + 1, width: 14, height: 6 };
        if (this.rectsIntersect(marioBox, bfBox)) {
          if (this.marioStarTimer <= 0) {
            this.damageMario();
          }
        }
      }
    });

    this.bossFireballs = this.bossFireballs.filter(
      bf => bf.x > this.cameraX - 64 && bf.x < this.cameraX + GameEngine.NES_WIDTH + 64
    );
  }

  private updateHammerProjectiles() {
    if (this.hammerProjectiles.length === 0) return;
    const canHitMario =
      this.marioState !== 'dead' &&
      this.marioState !== 'pipe_entering' &&
      this.marioState !== 'pipe_exiting' &&
      this.marioState !== 'pole_slide' &&
      this.marioState !== 'castle_walk' &&
      this.marioState !== 'castle_entered';
    const marioBox = this.getMarioHitbox();

    this.hammerProjectiles.forEach(h => {
      h.x += h.vx;
      h.vy += 0.21;
      if (h.vy > 5.8) h.vy = 5.8;
      h.y += h.vy;
      h.animTimer++;

      if (canHitMario) {
        const hammerBox: Rect = { x: h.x + 2, y: h.y + 2, width: 8, height: 8 };
        if (this.rectsIntersect(marioBox, hammerBox)) {
          if (this.marioStarTimer <= 0) {
            this.damageMario();
          } else {
            this.spawnEnemyDefeatParticles(h.x, h.y);
            h.y = GameEngine.NES_HEIGHT + 64;
          }
        }
      }
    });

    this.hammerProjectiles = this.hammerProjectiles.filter(
      h =>
        h.y <= GameEngine.NES_HEIGHT + 24 &&
        h.x > this.cameraX - 64 &&
        h.x < this.cameraX + GameEngine.NES_WIDTH + 64
    );
  }

  private updateMagicProjectiles() {
    if (this.magicProjectiles.length === 0) return;
    const canHitMario =
      this.marioState !== 'dead' &&
      this.marioState !== 'pipe_entering' &&
      this.marioState !== 'pipe_exiting' &&
      this.marioState !== 'pole_slide' &&
      this.marioState !== 'castle_walk' &&
      this.marioState !== 'castle_entered';
    const marioBox = this.getMarioHitbox();

    this.magicProjectiles.forEach(m => {
      if (m.kind === 'fire') {
        m.x += m.vx;
        const hitWall = this.getTilesIntersecting({ x: m.x + 1, y: m.y + 1, width: 7, height: 7 }).some(t =>
          this.isBlockTileSolid(t.tile)
        );
        if (hitWall) {
          m.y = GameEngine.NES_HEIGHT + 64;
          return;
        }
        m.vy += 0.24;
        if (m.vy > 4.2) m.vy = 4.2;
        m.y += m.vy;
        const tilesV = this.getTilesIntersecting({ x: m.x + 1, y: m.y + 1, width: 7, height: 7 });
        for (const t of tilesV) {
          if (this.isBlockTileSolid(t.tile)) {
            if (m.vy > 0) {
              m.y = t.tileY * GameEngine.TILE_SIZE - 8;
              m.vy = -2.8;
            } else {
              m.y = GameEngine.NES_HEIGHT + 64;
            }
            break;
          }
        }
      } else if (m.kind === 'boomerang') {
        const bDir = m.dir ?? (m.vx >= 0 ? 1 : -1);
        m.vx -= bDir * 0.055;
        m.vy = Math.sin(m.animTimer * 0.14) * 0.75;
        m.x += m.vx;
        m.y += m.vy;
        if (m.animTimer > 150) {
          m.y = GameEngine.NES_HEIGHT + 64;
          return;
        }
      } else if (m.kind === 'flame') {
        m.x += m.vx;
        if (m.animTimer > 75) {
          m.y = GameEngine.NES_HEIGHT + 64;
          return;
        }
      } else {
        m.x += m.vx;
        m.y += m.vy;
      }

      m.animTimer++;
      if (canHitMario) {
        const magicBox: Rect = { x: m.x + 1, y: m.y + 1, width: 8, height: 8 };
        if (this.rectsIntersect(marioBox, magicBox)) {
          if (this.marioStarTimer <= 0) {
            this.damageMario();
          } else {
            this.spawnEnemyDefeatParticles(m.x, m.y, m.kind === 'flame' ? 'sumo_bro' : 'magikoopa');
            m.y = GameEngine.NES_HEIGHT + 64;
          }
        }
      }
    });

    this.magicProjectiles = this.magicProjectiles.filter(
      m =>
        m.y >= -24 &&
        m.y <= GameEngine.NES_HEIGHT + 24 &&
        m.x > this.cameraX - 64 &&
        m.x < this.cameraX + GameEngine.NES_WIDTH + 64
    );
  }

  private triggerCastleAxeClear(axeTX: number, axeTY: number) {
    this.level.tiles[axeTY][axeTX] = null;
    this.bossFireballs = [];
    this.hammerProjectiles = [];
    this.magicProjectiles = [];
    this.marioStarTimer = 0;
    this.starComboCount = 0;
    this.marioVx = 0;
    this.marioVy = 0;
    this.sound.stopMusic();
    this.sound.playBridgeCollapse();
    this.triggerScreenShake(3.5, 14);

    // Collect bridge tiles left-to-right to collapse sequentially
    const bridgeTiles: { tx: number; ty: number }[] = [];
    for (let tx = 0; tx < this.level.width; tx++) {
      for (let ty = 0; ty < this.level.height; ty++) {
        if (this.level.tiles[ty][tx]?.type === 'bridge') {
          bridgeTiles.push({ tx, ty });
        }
      }
    }
    this.bridgeCollapseQueue = bridgeTiles;
    this.bridgeCollapseTimer = 0;

    // Reveal Princesa Femboy on Final Castle (7-5) or Toodle on Worlds 1-6 castles
    const greeterX = Math.max(axeTX * GameEngine.TILE_SIZE + 44, this.level.castleX - 20);
    if (this.level.isFinalCastle) {
      this.castlePrincessActive = true;
      this.castlePrincessX = greeterX;
      this.castlePrincessY = 13 * GameEngine.TILE_SIZE - 28;
      this.castlePrincessDialogueTimer = 0;
      this.particleSystem.emitPowerUpSparkles(this.castlePrincessX, this.castlePrincessY - 8);
      this.spawnFemboyHeartParticle(this.castlePrincessX + 8, this.castlePrincessY - 10);
    } else {
      this.castleToodleActive = true;
      this.castleToodleX = greeterX;
      this.castleToodleY = 13 * GameEngine.TILE_SIZE - 24;
      this.castleToodleDialogueTimer = 0;
      this.particleSystem.emitPowerUpSparkles(this.castleToodleX, this.castleToodleY - 8);
    }

    // Drop Bowser into the lava
    this.enemies.forEach(e => {
      if (e.type === 'bowser' && e.alive) {
        e.alive = false;
        e.state = 'flipped';
        e.vy = -1.5;
        e.vx = 0;
        this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
        this.addScore(5000, e.x, e.y, `${this.getBossDisplayName(e).toUpperCase()}!`);
        this.recordEnemyDefeat('bowser');
      }
    });

    // R1.16.P4.4: Transforma outros inimigos próximos ao final do castelo em pontos multiplicados
    this.transformStageEndEnemiesToPoints();
    this.enforceStageEndDebugLock(false);

    if (bridgeTiles.length === 0) {
      this.marioState = 'castle_walk';
      this.marioFacing = 'right';
      this.sound.playStageClear();
    }
  }

  // --- PARTICLES & SCORE POPUPS ---
  private spawnFemboyHeartParticle(x: number, y: number) {
    this.particleSystem.emitHeart(x, y);
  }

  // Helper to spawn glittering sparkles on coin collection
  public spawnCoinParticles(x: number, y: number, fromRemote: boolean = false) {
    if (!fromRemote || this.isNearCamera(x)) {
      this.particleSystem.emitCoinSparkles(x, y);
    }
    if (!fromRemote && this.isMultiplayerConnected) {
      this.onMultiplayerWorldEvent?.('coin_collect', x, y);
    }
  }

  // Helper to spawn impact stars, debris fragments, and poof clouds when defeating an enemy
  public spawnEnemyDefeatParticles(
    x: number,
    y: number,
    enemyType?: EnemyType,
    fromRemote: boolean = false,
    defeatKind: EnemyDefeatKind = 'default'
  ) {
    if (!fromRemote || this.isNearCamera(x)) {
      this.particleSystem.emitEnemyDefeat(x, y, enemyType, defeatKind);
    }
    if (!fromRemote && this.isMultiplayerConnected) {
      this.onMultiplayerWorldEvent?.('enemy_defeat', x, y);
    }
  }

  private syncHighScore(persist: boolean = true) {
    if (this.isCheatActive || this.level?.isCustom || this.customLevelTemplate) return;
    if (this.stats.score > this.stats.highScore) {
      this.stats.highScore = this.stats.score;
    }
    if (this.stats.score > 0 && this.stats.score > this.runInitialHighScore) {
      this.isNewHighScore = true;
      this.stats.isNewHighScore = true;
      if (!this.hasTriggeredNewRecordBanner && this.runInitialHighScore > 0) {
        this.hasTriggeredNewRecordBanner = true;
        this.particleSystem.emitScoreText('NOVO RECORDE!', this.marioX, this.marioY - 22, {
          maxLife: 55,
          vy: -0.9,
        });
        this.particleSystem.emitCoinSparkles(this.marioX + 8, this.marioY);
      }
    }
    if (persist && this.stats.score > 0) {
      updateTopScore(this.stats.score);
    }
  }

  public persistRunScoreToRanking(customName?: string): number | null {
    if (this.isCheatActive || this.level?.isCustom || this.customLevelTemplate || this.stats.score <= 0) return null;
    this.syncHighScore(true);
    const defaultName =
      customName?.trim() ||
      getLastPlayerName() ||
      (this.localPlayerName && this.localPlayerName !== 'Jogador' ? this.localPlayerName : '') ||
      (this.playerCharacter === 'wazzima' ? 'WAZZIMA' : 'MARIO');
    const result = saveNewScore(this.stats.score, this.stats.coins, this.stats.world, defaultName, {
      id: this.currentRunId,
      character: this.playerCharacter,
      difficulty: this.difficulty,
    });
    this.lastSavedRank = result.rank;
    return result.rank;
  }

  public resetLocalHighScore() {
    this.stats.highScore = 0;
    this.runInitialHighScore = 0;
    this.isNewHighScore = false;
    this.hasTriggeredNewRecordBanner = false;
    this.stats.isNewHighScore = false;
    this.lastSavedRank = null;
  }

  private addScore(points: number, x: number, y: number, customText?: string) {
    this.stats.score += points;
    // Cheaters cannot update high score!
    this.syncHighScore(true);

    this.particleSystem.emitScoreText(customText || `${points}`, x, y - 8);
  }

  // --- ACHIEVEMENT TRACKING & REWARDS ---
  public getStageElapsedSeconds(): number {
    return this.stageElapsedMs / 1000;
  }

  public getAchievements(): AchievementProgressView[] {
    return this.achievementManager.getViews();
  }

  public getAchievementSummary() {
    return this.achievementManager.getSummary();
  }

  public resetAchievements(): AchievementProgressView[] {
    this.achievementManager.reset();
    this.recentAchievementUnlock = null;
    const views = this.achievementManager.getViews();
    this.onAchievementsChanged?.(views);
    return views;
  }

  public recordAchievementProgress(
    metric: AchievementMetric,
    amount: number = 1
  ): AchievementUnlockEvent[] {
    const unlocked = this.achievementManager.recordMetric(metric, amount);
    if (unlocked.length === 0) return unlocked;

    for (const evt of unlocked) {
      if (evt.rewardPoints > 0) {
        this.stats.score += evt.rewardPoints;
        this.syncHighScore(true);
      }
      if (evt.rewardLives > 0) {
        this.awardLives(evt.rewardLives);
      }
      if (evt.rewardLives > 0) {
        this.sound.play1Up();
      } else {
        this.sound.playPowerUpEat();
      }
      this.particleSystem.emitPowerUpSparkles(this.marioX, Math.max(24, this.marioY - 8));
      this.particleSystem.emitScoreText(
        `CONQUISTA: ${evt.achievement.title.toUpperCase()}!`,
        Math.max(8, this.marioX - 36),
        Math.max(20, this.marioY - 22),
        {
          maxLife: 65,
          vy: -0.75,
          color: '#fce078',
        }
      );
      this.recentAchievementUnlock = evt;
      this.onAchievementUnlocked?.(evt);
    }

    this.onAchievementsChanged?.(this.achievementManager.getViews());
    return unlocked;
  }

  private recordEnemyDefeat(enemyType: EnemyType) {
    this.recordAchievementProgress('enemies_defeated', 1);
    if (enemyType === 'goomba') {
      this.recordAchievementProgress('goombas_defeated', 1);
    } else if (enemyType === 'bowser') {
      this.recordAchievementProgress('bowsers_defeated', 1);
    }
  }

  // --- CHEAT ENGINE METHODS ("lula132026") ---
  public activateCheatMode() {
    this.isCheatActive = true;
    if (this.isFiniteLivesEnforcedMode()) {
      this.infiniteLives = false;
      this.isEditorImmortality = false;
      if (this.stats.lives >= 99) {
        this.stats.lives = this.getInitialDifficultyLives();
      }
    } else {
      this.infiniteLives = true;
      this.stats.lives = 99;
    }
    this.sound.playPowerUpEat();
    this.particleSystem.emitScoreText('CHEAT ON!', this.marioX, this.marioY - 16, {
      maxLife: 45,
      vy: -1.2,
    });
  }

  public deactivateCheatMode() {
    this.isCheatActive = false;
    this.infiniteLives = false;
    if (!this.isEditorImmortality && this.stats.lives >= 99) {
      this.stats.lives = this.getInitialDifficultyLives();
    }
    if (this.isDebugMode || this.isDebugPlacementActive) {
      this.toggleDebugMode(false);
    }
    this.isIllegalInstructionBug = false;
    this.stats.isIllegalInstructionBug = false;
  }

  public setPowerUp(power: MarioPower | 'star') {
    if (power === 'star') {
      this.marioStarTimer = 999999;
      this.starComboCount = 0;
      this.sound.playPowerUpEat();
      this.sound.playMusic('starman');
    } else {
      const safePower = sanitizeMarioPowerForAgeRating(power, this.isFamilySafeMode);
      const prevPower = this.marioPower;
      this.marioTransitionFrom = prevPower;
      this.marioPower = safePower;
      if (prevPower === 'small' && safePower !== 'small') {
        this.marioY -= 16;
        this.marioTransitionKind = 'grow';
      } else if (prevPower !== 'small' && safePower === 'small') {
        this.marioY += 16;
        this.marioTransitionKind = 'shrink';
      } else {
        this.marioTransitionKind = 'power_flash';
      }
      this.marioGrowthTimer = 25;
      this.sound.playPowerUpEat();
      this.spawnPowerUpSparkles(this.marioX, this.marioY);
    }
  }

  public toggleInfiniteLives(): boolean {
    if (this.isFiniteLivesEnforcedMode()) {
      this.infiniteLives = false;
      this.isEditorImmortality = false;
      if (this.stats.lives >= 99) {
        this.stats.lives = this.getInitialDifficultyLives();
      }
      this.sound.playBump();
      return false;
    }
    this.infiniteLives = !this.infiniteLives;
    if (this.infiniteLives) {
      this.stats.lives = 99;
      this.sound.playPowerUpEat();
    } else {
      this.stats.lives = this.getInitialDifficultyLives();
    }
    return this.infiniteLives;
  }

  public addCheatScore(points: number) {
    this.stats.score += points;
    this.sound.playCoin();
    this.particleSystem.emitScoreText(`+${points}`, this.marioX, this.marioY - 14, {
      maxLife: 35,
      vy: -1.2,
    });
  }

  public teleportToStageEnd(): boolean {
    if (
      this.isStageClear ||
      this.marioState === 'dead' ||
      this.marioState === 'pole_slide' ||
      this.marioState === 'castle_walk' ||
      this.marioState === 'castle_entered'
    ) {
      return false;
    }

    const marioHeight = this.getMarioHeight();
    const findSafeFloorY = (tx: number): number | null => {
      if (tx < 0 || tx >= this.level.width) return null;
      for (let ty = 2; ty < this.level.height; ty++) {
        const tile = this.level.tiles[ty]?.[tx];
        if (!tile || tile.type === 'lava' || tile.type === 'axe' || !this.isSolidTile(tile.type)) {
          continue;
        }
        const above1 = this.level.tiles[ty - 1]?.[tx];
        const above2 = this.level.tiles[ty - 2]?.[tx];
        const clearAbove =
          (!above1 || !this.isSolidTile(above1.type)) &&
          (!above2 || !this.isSolidTile(above2.type));
        if (clearAbove) {
          return ty * GameEngine.TILE_SIZE - marioHeight;
        }
      }
      return null;
    };

    let targetTX = Math.max(2, this.level.width - 20);
    if (this.level.id === 'secret-vault') {
      targetTX = 17;
    } else if (this.level.theme === 'castle') {
      let axeTX = this.level.width - 12;
      for (let tx = 0; tx < this.level.width; tx++) {
        for (let ty = 0; ty < this.level.height; ty++) {
          if (this.level.tiles[ty]?.[tx]?.type === 'axe') {
            axeTX = tx;
            break;
          }
        }
      }
      targetTX = Math.max(2, axeTX - 2);
    } else if (this.level.flagX > 0 && this.level.flagX < 99000) {
      const flagTX = Math.floor(this.level.flagX / GameEngine.TILE_SIZE);
      targetTX = Math.max(2, flagTX - 3);
    } else if (this.level.pipeWarps && this.level.pipeWarps.length > 0) {
      targetTX = Math.max(2, Math.floor(this.level.pipeWarps[0].from.x / GameEngine.TILE_SIZE) - 2);
    }

    let safeY = findSafeFloorY(targetTX);
    if (safeY === null) {
      for (let delta = 1; delta <= 8; delta++) {
        const leftTry = findSafeFloorY(targetTX - delta);
        if (leftTry !== null) {
          targetTX -= delta;
          safeY = leftTry;
          break;
        }
        const rightTry = findSafeFloorY(targetTX + delta);
        if (rightTry !== null) {
          targetTX += delta;
          safeY = rightTry;
          break;
        }
      }
    }

    this.warpTimer = 0;
    this.warpTarget = null;
    this.pipeClipLipY = null;
    this.pipeClipLipX = null;
    this.isStatue = false;
    this.tailWhipTimer = 0;
    this.bossFireballs = [];
    this.hammerProjectiles = [];
    this.magicProjectiles = [];
    this.marioVx = 0;
    this.marioVy = 0;
    this.marioGrounded = true;
    this.marioState = 'idle';
    this.marioFacing = 'right';
    this.marioInvulnerableTimer = Math.max(this.marioInvulnerableTimer, 60);
    this.marioX = targetTX * GameEngine.TILE_SIZE;
    this.marioY = safeY ?? (13 * GameEngine.TILE_SIZE - marioHeight);

    const levelWidthPx = this.level.width * GameEngine.TILE_SIZE;
    this.camera.centerOn(this.marioX, levelWidthPx, this.getActiveCameraBounds());
    this.cameraX = this.camera.x;

    this.sound.playPowerUpEat();
    this.spawnPowerUpSparkles(this.marioX, this.marioY);
    this.particleSystem.emitScoreText('FINAL DA FASE!', this.marioX - 24, this.marioY - 18, {
      maxLife: 50,
      vy: -1.0,
      color: '#fce078',
    });
    return true;
  }

  public setFamilySafeMode(enabled: boolean): void {
    this.isFamilySafeMode = Boolean(enabled);
    if (this.isFamilySafeMode) {
      if (this.marioPower === 'femboy') {
        this.marioPower = 'cape';
      }
      if (this.marioTransitionFrom === 'femboy') {
        this.marioTransitionFrom = 'cape';
      }
      if (this.reservePowerUp === 'femboy') {
        this.reservePowerUp = 'feather';
        this.stats.reservePowerUp = 'feather';
      }
      for (const item of this.items) {
        if (item.type === 'femboy') {
          item.type = 'feather';
        }
      }
      const list = this.getAvailableDebugPlaceables();
      const curr = GameEngine.DEBUG_PLACEABLES[this.debugPlaceIndex];
      if (!curr || (curr.id === 'femboy' && list.length > 0)) {
        const featherIdx = GameEngine.DEBUG_PLACEABLES.findIndex(p => p.id === 'feather');
        this.debugPlaceIndex = featherIdx >= 0 ? featherIdx : 0;
      }
    }
  }

  public getAvailableDebugPlaceables(): DebugPlaceableSpec[] {
    if (!this.isFamilySafeMode) {
      return GameEngine.DEBUG_PLACEABLES.map(spec => ({ ...spec }));
    }
    return GameEngine.DEBUG_PLACEABLES
      .filter(spec => spec.id !== 'femboy')
      .map(spec =>
        spec.id === 'exclam_pink'
          ? { ...spec, label: 'BLOCO [!] ROSA (PENA)' }
          : { ...spec }
      );
  }

  // --- SONIC-STYLE DEBUG MODE & ITEM PLACEMENT ---
  public getCurrentDebugPlaceable(): DebugPlaceableSpec {
    const rawTotal = GameEngine.DEBUG_PLACEABLES.length;
    const idx = ((this.debugPlaceIndex % rawTotal) + rawTotal) % rawTotal;
    const raw = GameEngine.DEBUG_PLACEABLES[idx];
    if (this.isFamilySafeMode && raw.id === 'femboy') {
      const fallback = this.getAvailableDebugPlaceables().find(p => p.id === 'feather');
      if (fallback) return fallback;
    }
    if (this.isFamilySafeMode && raw.id === 'exclam_pink') {
      return { ...raw, label: 'BLOCO [!] ROSA (PENA)' };
    }
    return raw;
  }

  public setDebugPlaceableById(id: DebugPlaceableId): DebugPlaceableSpec {
    const safeId = this.isFamilySafeMode && id === 'femboy' ? 'feather' : id;
    const foundIdx = GameEngine.DEBUG_PLACEABLES.findIndex(p => p.id === safeId);
    if (foundIdx >= 0) {
      this.debugPlaceIndex = foundIdx;
      this.sound.playDebugCycle();
    }
    return this.getCurrentDebugPlaceable();
  }

  public isDebugLockedAtStageEnd(): boolean {
    if (!this.level) return false;
    return (
      this.isStageClear ||
      this.isBonusStageActive ||
      this.bridgeCollapseQueue.length > 0 ||
      this.marioState === 'pole_slide' ||
      this.marioState === 'castle_walk' ||
      this.marioState === 'castle_entered' ||
      this.isDebugPlacementBlockedAt(this.marioX)
    );
  }

  private enforceStageEndDebugLock(notify: boolean = true): boolean {
    if (!this.isDebugLockedAtStageEnd()) return false;
    if (this.isDebugMode || this.isDebugPlacementActive) {
      this.isDebugPlacementActive = false;
      this.isDebugMode = false;
      this.stats.isDebugMode = false;
      this.stats.isDebugPlacementActive = false;
      this.marioVx = 0;
      this.marioVy = 0;
      if (notify) {
        this.sound.playBump();
        this.particleSystem.emitScoreText(
          'DEBUG BLOQUEADO!',
          Math.max(8, this.marioX - 28),
          Math.max(24, this.marioY - 18),
          {
            maxLife: 45,
            vy: -0.9,
            color: '#ff6868',
          }
        );
      }
    }
    return true;
  }

  public toggleDebugMode(force?: boolean): boolean {
    const next = force !== undefined ? force : !this.isDebugMode;
    if (next && this.isDebugLockedAtStageEnd()) {
      this.isDebugMode = false;
      this.isDebugPlacementActive = false;
      this.sound.playBump();
      this.particleSystem.emitScoreText(
        'DEBUG BLOQUEADO!',
        Math.max(8, this.marioX - 28),
        Math.max(24, this.marioY - 18),
        {
          maxLife: 45,
          vy: -0.9,
          color: '#ff6868',
        }
      );
      return false;
    }
    this.isDebugMode = next;
    if (next) {
      this.isCheatActive = true;
      this.sound.playPowerUpEat();
      this.particleSystem.emitScoreText('DEBUG ON!', this.marioX, Math.max(24, this.marioY - 16), {
        maxLife: 45,
        vy: -1.0,
        color: '#58f8f8',
      });
    } else {
      this.isDebugPlacementActive = false;
      this.marioVx = 0;
      this.marioVy = 0;
      this.marioGrounded = false;
    }
    return this.isDebugMode;
  }

  public toggleDebugPlacementCursor(force?: boolean): boolean {
    if (
      this.marioState === 'dead' ||
      this.isStageClear ||
      this.isGameOver ||
      this.isIllegalInstructionBug ||
      this.isDebugLockedAtStageEnd()
    ) {
      this.isDebugPlacementActive = false;
      if (this.isDebugLockedAtStageEnd()) {
        this.isDebugMode = false;
      }
      return false;
    }
    if (!this.isDebugMode) {
      this.toggleDebugMode(true);
    }
    const next = force !== undefined ? force : !this.isDebugPlacementActive;
    this.isDebugPlacementActive = next;
    this.marioVx = 0;
    this.marioVy = 0;
    if (!next) {
      this.marioGrounded = false;
      this.marioInvulnerableTimer = Math.max(this.marioInvulnerableTimer, 30);
    }
    this.sound.playDebugCycle();
    return this.isDebugPlacementActive;
  }

  public cycleDebugPlaceable(delta: 1 | -1 = 1): DebugPlaceableSpec {
    if (!this.isDebugMode || this.isDebugLockedAtStageEnd()) {
      return this.getCurrentDebugPlaceable();
    }
    const available = this.getAvailableDebugPlaceables();
    const current = this.getCurrentDebugPlaceable();
    const currAvailIdx = Math.max(
      0,
      available.findIndex(p => p.id === current.id)
    );
    const nextAvail = available[(currAvailIdx + delta + available.length) % available.length];
    const nextRawIdx = GameEngine.DEBUG_PLACEABLES.findIndex(p => p.id === nextAvail.id);
    if (nextRawIdx >= 0) {
      this.debugPlaceIndex = nextRawIdx;
    }
    this.sound.playDebugCycle();
    return this.getCurrentDebugPlaceable();
  }

  public isDebugPlacementBlockedAt(worldX: number): boolean {
    const T = GameEngine.TILE_SIZE;
    const proximityPx = 3 * T; // 3 blocos (48px)
    const maxPxX = Math.max(0, this.level.width * T - T);
    const px = Math.max(0, Math.min(maxPxX, Math.round(worldX)));
    const tileX = Math.max(0, Math.min(this.level.width - 1, Math.floor((px + 8) / T)));
    let hasExplicitEnd = false;

    // 1. Bandeira final (flagX) e região do castelo de saída
    if (this.level.flagX > 0 && this.level.flagX < 99000) {
      hasExplicitEnd = true;
      const flagTile = Math.floor(this.level.flagX / T);
      const zoneMinX = this.level.flagX - proximityPx;
      const zoneMaxX = Math.max(
        this.level.flagX + proximityPx,
        this.level.castleX > 0 && this.level.castleX < 99000
          ? this.level.castleX + proximityPx
          : this.level.flagX + proximityPx
      );
      if (px >= zoneMinX && px <= zoneMaxX) return true;
      if (Math.abs(tileX - flagTile) <= 3) return true;
    }

    // 2. Machado do Castelo (axe) ou Interruptor Amarelo (yellow_switch / yellow_switch_pressed)
    for (let ty = 0; ty < this.level.height; ty++) {
      const row = this.level.tiles[ty];
      if (!row) continue;
      for (let tx = 0; tx < this.level.width; tx++) {
        const type = row[tx]?.type;
        if (type === 'axe' || this.isAnySwitchTile(type)) {
          hasExplicitEnd = true;
          const endPx = tx * T;
          if (px >= endPx - proximityPx && px <= endPx + proximityPx) return true;
          if (Math.abs(tileX - tx) <= 3) return true;
        }
      }
    }

    // 3. Castelo de saída quando não há bandeira explícita
    if (this.level.castleX > 0 && this.level.castleX < 99000) {
      hasExplicitEnd = true;
      const castleTile = Math.floor(this.level.castleX / T);
      if (px >= this.level.castleX - proximityPx && px <= this.level.castleX + proximityPx) {
        return true;
      }
      if (Math.abs(tileX - castleTile) <= 3) return true;
    }

    // 4. Fallback caso uma fase customizada não possua marcador explícito de final
    if (!hasExplicitEnd) {
      const endTile = Math.max(0, this.level.width - 1);
      if (px >= endTile * T - proximityPx || Math.abs(tileX - endTile) <= 3) {
        return true;
      }
    }

    return false;
  }

  public placeDebugItemAt(worldX?: number, worldY?: number): boolean {
    if (!this.isDebugMode || this.enforceStageEndDebugLock(true)) return false;
    const spec = this.getCurrentDebugPlaceable();
    const T = GameEngine.TILE_SIZE;
    const maxPxX = Math.max(0, this.level.width * T - T);
    const px = Math.max(0, Math.min(maxPxX, Math.round(worldX ?? this.marioX)));
    const py = Math.max(16, Math.min(GameEngine.NES_HEIGHT - T, Math.round(worldY ?? this.marioY)));
    const tx = Math.max(0, Math.min(this.level.width - 1, Math.floor((px + 8) / T)));
    const ty = Math.max(0, Math.min(this.level.height - 1, Math.floor((py + 8) / T)));

    // R1.16.QO.4: Bloqueia inserção de objetos no modo debug em cima ou a até 3 blocos do final da fase
    if (spec.id !== 'erase' && this.isDebugPlacementBlockedAt(px)) {
      this.sound.playBump();
      this.particleSystem.emitScoreText('PERTO DO FINAL!', Math.max(8, px - 24), Math.max(20, py - 14), {
        maxLife: 40,
        vy: -1.0,
        color: '#ff6868',
      });
      return false;
    }

    if (spec.id === 'erase') {
      if (this.level.tiles[ty]) {
        this.level.tiles[ty][tx] = null;
      }
      const cellMinX = tx * T;
      const cellMaxX = cellMinX + T;
      const cellMinY = ty * T;
      const cellMaxY = cellMinY + T;
      for (const it of this.items) {
        if (it.x + it.width > cellMinX && it.x < cellMaxX && it.y + it.height > cellMinY && it.y < cellMaxY) {
          it.collected = true;
        }
      }
      this.items = this.items.filter(it => !it.collected);
      for (const en of this.enemies) {
        if (en.x + en.width > cellMinX - 4 && en.x < cellMaxX + 4 && en.y + en.height > cellMinY - 4 && en.y < cellMaxY + 4) {
          en.alive = false;
        }
      }
      this.enemies = this.enemies.filter(en => en.alive);
      this.floatingPlatforms = this.floatingPlatforms.filter(
        fp => !(cellMaxX > fp.x && cellMinX < fp.x + fp.width && cellMaxY > fp.y && cellMinY < fp.y + fp.height)
      );
      if (this.level.floatingPlatforms) {
        this.level.floatingPlatforms = this.level.floatingPlatforms.filter(
          fp => !(cellMaxX > fp.x && cellMinX < fp.x + fp.width && cellMaxY > fp.y && cellMinY < fp.y + 16)
        );
      }
      this.yoshis = this.yoshis.filter(
        y => !(cellMaxX > y.x && cellMinX < y.x + y.width && cellMaxY > y.y && cellMinY < y.y + y.height)
      );
      this.carryables = this.carryables.filter(
        c => !(cellMaxX > c.x && cellMinX < c.x + c.width && cellMaxY > c.y && cellMinY < c.y + c.height)
      );
      this.keyholes = this.keyholes.filter(
        k => !(cellMaxX > k.x && cellMinX < k.x + k.width && cellMaxY > k.y && cellMinY < k.y + k.height)
      );
      if (this.level.checkpoints) {
        this.level.checkpoints = this.level.checkpoints.filter(
          cp => !(cellMaxX > cp.x - 4 && cellMinX < cp.x + 20 && cellMaxY > cp.respawnPos.y - 16 && cellMinY < cp.respawnPos.y + 16)
        );
      }
      if (this.level.secondaryEntrances) {
        this.level.secondaryEntrances = this.level.secondaryEntrances.filter(
          se => !(cellMaxX > se.x && cellMinX < se.x + 16 && cellMaxY > se.y && cellMinY < se.y + 16)
        );
      }
      this.sound.playBump();
      return true;
    }

    // R1.16.1RZ.4: Yoshi cannot be inserted or spawned inside castle stages
    if (spec.id === 'yoshi') {
      if (this.isCastleLevel()) {
        this.sound.playBump();
        this.particleSystem.emitScoreText('PROIBIDO NO CASTELO!', Math.max(8, px - 34), Math.max(20, py - 14), {
          maxLife: 45,
          vy: -1.0,
          color: '#ff6868',
        });
        return false;
      }
      const spawnY = Math.max(16, Math.min(GameEngine.NES_HEIGHT - 20, py));
      this.spawnYoshiAt(px, spawnY);
      this.sound.playPowerUpAppear();
      this.spawnPowerUpSparkles(px, spawnY);
      return true;
    }

    if (spec.id === 'key' || spec.id === 'p_switch_blue' || spec.id === 'p_switch_cyan') {
      const spawned = this.spawnCarryableObject(spec.id, px, py);
      if (!spawned) {
        this.sound.playBump();
        this.particleSystem.emitScoreText('BOTÃO JÁ USADO!', Math.max(8, px - 28), Math.max(20, py - 14), {
          maxLife: 45,
          vy: -1.0,
          color: '#ff6868',
        });
        return false;
      }
      this.sound.playPowerUpAppear();
      this.spawnPowerUpSparkles(px, py);
      return true;
    }

    if (spec.id === 'keyhole') {
      this.spawnKeyhole(px, py);
      this.sound.playPowerUpAppear();
      this.spawnPowerUpSparkles(px, py);
      return true;
    }

    if (spec.id === 'w_coin') {
      const wx = tx * T - 2;
      const wy = ty * T - 2;
      const nextIdx = this.wCoinsTotal;
      this.wCoinsTotal++;
      this.stats.wCoinsTotal = this.wCoinsTotal;
      this.items.push({
        id: this.nextEntityId++,
        type: 'w_coin',
        x: wx,
        y: wy,
        vx: 0,
        vy: 0,
        width: 20,
        height: 26,
        grounded: false,
        collected: false,
        emerging: false,
        emergeY: wy,
        wCoinIndex: nextIdx,
      });
      this.sound.playPowerUpAppear();
      this.spawnPowerUpSparkles(wx + 2, wy + 4);
      return true;
    }

    if (spec.category === 'item') {
      const rawType = spec.id as Item['type'];
      const itemType = sanitizeItemTypeForAgeRating(rawType, this.isFamilySafeMode);
      const dir = this.marioFacing === 'left' ? -1 : 1;
      const vx =
        itemType === 'mushroom' || itemType === '1up' || itemType === 'star'
          ? dir * 1.4
          : 0;
      this.items.push({
        id: this.nextEntityId++,
        type: itemType,
        x: px,
        y: py,
        vx,
        vy: itemType === 'star' ? -3.2 : 0,
        width: 16,
        height: 16,
        grounded: itemType === 'coin',
        collected: false,
        emerging: false,
        emergeY: py,
      });
      if (itemType === 'coin') {
        this.sound.playCoin();
        this.spawnCoinParticles(px, py);
      } else {
        this.sound.playPowerUpAppear();
        this.spawnPowerUpSparkles(px, py);
      }
      return true;
    }

    if (
      spec.id === 'floating_plat_horiz' ||
      spec.id === 'floating_plat_vert' ||
      spec.id === 'floating_plat_bob'
    ) {
      const axis: 'horizontal' | 'vertical' | 'bob' =
        spec.id === 'floating_plat_horiz'
          ? 'horizontal'
          : spec.id === 'floating_plat_vert'
          ? 'vertical'
          : 'bob';
      const range = axis === 'bob' ? 12 : 48;
      const platX = Math.max(0, Math.min((this.level.width - 3) * T, px));
      const platY = Math.max(24, Math.min(GameEngine.NES_HEIGHT - 24, py));
      this.level.floatingPlatforms = [
        ...(this.level.floatingPlatforms ?? []),
        { x: platX, y: platY, width: 48, axis, range, speed: 0.035 },
      ];
      this.floatingPlatforms.push({
        id: this.nextEntityId++,
        originX: platX,
        originY: platY,
        x: platX,
        y: platY,
        prevX: platX,
        prevY: platY,
        dx: 0,
        dy: 0,
        width: 48,
        height: 10,
        axis,
        range,
        speed: 0.035,
        timer: 0,
      });
      this.sound.playBump();
      this.spawnPowerUpSparkles(platX + 16, platY);
      return true;
    }

    if (spec.id === 'mario_start') {
      this.level.marioStart = { x: tx * T, y: ty * T };
      this.sound.playPowerUpAppear();
      this.particleSystem.emitScoreText('INÍCIO DEFINIDO!', tx * T - 12, Math.max(20, ty * T - 12), {
        maxLife: 45,
        vy: -0.9,
        color: '#58f898',
      });
      return true;
    }

    if (spec.id === 'secondary_entrance') {
      const placed = placeSecondaryEntranceInLevel(this.level, tx, ty);
      this.sound.playPowerUpAppear();
      this.particleSystem.emitScoreText(
        placed ? `ENTRADA #${String(placed.id).padStart(2, '0')}` : 'LIMITE ENTRADAS',
        tx * T - 12,
        Math.max(20, ty * T - 12),
        { maxLife: 45, vy: -0.9, color: placed ? '#58f8f8' : '#ff6868' }
      );
      return Boolean(placed);
    }

    if (spec.id === 'checkpoint') {
      const safeTx = Math.max(1, Math.min(this.level.width - 2, tx));
      const safeTy = Math.max(2, Math.min(this.level.height - 2, ty));
      const ok = placeMidwayCheckpointInLevel(this.level, safeTx, safeTy);
      if (ok) {
        this.sound.playPowerUpAppear();
        this.spawnPowerUpSparkles(safeTx * T, safeTy * T);
      } else {
        this.sound.playBump();
      }
      return ok;
    }

    if (spec.id === 'flagpole_goal') {
      for (let ry = 0; ry < this.level.height; ry++) {
        for (let rx = 0; rx < this.level.width; rx++) {
          const t = this.level.tiles[ry]?.[rx];
          if (t && (t.type === 'pole' || t.type === 'pole_top')) {
            this.level.tiles[ry][rx] = null;
          }
        }
      }
      const flagTile = Math.max(4, Math.min(this.level.width - 8, tx));
      if (this.level.tiles[12]) {
        this.level.tiles[12][flagTile] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
      for (let y = 3; y <= 11; y++) {
        if (this.level.tiles[y]) {
          this.level.tiles[y][flagTile] = { type: 'pole', content: 'none', bumpOffset: 0, bumpVel: 0 };
        }
      }
      if (this.level.tiles[2]) {
        this.level.tiles[2][flagTile] = { type: 'pole_top', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
      this.level.flagX = flagTile * T;
      const cStart = Math.min(this.level.width - 6, flagTile + 3);
      for (let cx = cStart; cx <= cStart + 4 && cx < this.level.width - 1; cx++) {
        for (let cy = 8; cy <= 12; cy++) {
          if (this.level.tiles[cy]) {
            this.level.tiles[cy][cx] = { type: 'castle_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
          }
        }
        if ((cx - cStart) % 2 === 0 && this.level.tiles[7]) {
          this.level.tiles[7][cx] = { type: 'castle_crenel', content: 'none', bumpOffset: 0, bumpVel: 0 };
        }
      }
      if (cStart + 2 < this.level.width - 1) {
        if (this.level.tiles[11]) {
          this.level.tiles[11][cStart + 2] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
        }
        if (this.level.tiles[12]) {
          this.level.tiles[12][cStart + 2] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
        }
        this.level.castleX = (cStart + 2) * T;
      }
      this.sound.playPowerUpAppear();
      this.spawnPowerUpSparkles(flagTile * T, 10 * T);
      return true;
    }

    if (spec.id === 'pipe_2' || spec.id === 'pipe_3' || spec.id === 'pipe_4_piranha') {
      const pipeTx = Math.max(0, Math.min(this.level.width - 2, tx));
      const height = spec.id === 'pipe_2' ? 2 : spec.id === 'pipe_3' ? 3 : 4;
      const bottomY = Math.min(12, Math.max(3, ty));
      const topY = Math.max(2, bottomY - height + 1);
      this.level.tiles[topY][pipeTx] = { type: 'pipe_top_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
      this.level.tiles[topY][pipeTx + 1] = { type: 'pipe_top_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
      for (let ry = topY + 1; ry <= bottomY; ry++) {
        this.level.tiles[ry][pipeTx] = { type: 'pipe_body_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
        this.level.tiles[ry][pipeTx + 1] = { type: 'pipe_body_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
      }
      if (spec.id === 'pipe_4_piranha') {
        const speedMult = this.level.enemySpeedMultiplier ?? 1;
        this.enemies.push(
          this.buildEnemyFromPlacement({ type: 'piranha', x: pipeTx * T + 8, y: topY * T }, speedMult, 10)
        );
      }
      this.sound.playBump();
      this.spawnCoinParticles(pipeTx * T + 8, topY * T);
      return true;
    }

    if (spec.id === 'pipe_key_cave') {
      const pipeTx = Math.max(0, Math.min(this.level.width - 2, tx));
      const ok = placeKeyCavePipeInLevel(this.level, pipeTx, ty, 2);
      if (ok) {
        this.sound.playPowerUpAppear();
        this.spawnCoinParticles(pipeTx * T + 8, ty * T);
      }
      return ok;
    }

    if (spec.id === 'pipe_surface_exit') {
      const pipeTx = Math.max(0, Math.min(this.level.width - 2, tx));
      const ok = placeSurfaceExitPipeInLevel(this.level, pipeTx, ty, 2);
      if (ok) {
        this.sound.playPowerUpAppear();
        this.spawnCoinParticles(pipeTx * T + 8, ty * T);
      }
      return ok;
    }

    if (spec.id === 'pipe_warp_down' || spec.id === 'pipe_warp_right' || spec.id === 'pipe_warp_left') {
      const dir = spec.id === 'pipe_warp_right' ? 'right' : spec.id === 'pipe_warp_left' ? 'left' : 'down';
      const pipeTx = Math.max(1, Math.min(this.level.width - 2, tx));
      const ok = placeWarpPipeInLevel(this.level, pipeTx, Math.max(3, Math.min(12, ty)), {
        dir,
        height: 2,
        toLevel: 'secret-vault',
        toPos: { x: 48, y: 192 },
      });
      if (ok) {
        this.sound.playPowerUpAppear();
        this.spawnCoinParticles(pipeTx * T + 8, ty * T);
      }
      return ok;
    }

    if (spec.id === 'ghost_door_outside' || spec.id === 'ghost_door_map') {
      const mode = spec.id === 'ghost_door_outside' ? 'outside_exit' : 'map';
      if (this.level.theme === 'ghost_house') {
        const ok = placeGhostDoorInLevel(
          this.level,
          tx,
          ty,
          mode === 'outside_exit'
            ? { mode: 'outside_exit' }
            : { mode: 'map', toLevel: 'secret-vault', toPos: { x: 48, y: 192 } }
        );
        if (ok) {
          this.sound.playPowerUpAppear();
          this.spawnCoinParticles(tx * T, ty * T);
        }
        return ok;
      }
      const bottomY = Math.min(12, Math.max(2, ty));
      const topY = bottomY - 1;
      this.level.tiles[topY][tx] = { type: 'ghost_door_top', content: 'none', bumpOffset: 0, bumpVel: 0 };
      this.level.tiles[bottomY][tx] = { type: 'ghost_door_bottom', content: 'none', bumpOffset: 0, bumpVel: 0 };
      this.level.pipeWarps = [
        ...(this.level.pipeWarps ?? []),
        {
          from: { x: tx * T, y: topY * T, width: T, height: T * 2 },
          toLevel: mode === 'outside_exit' ? this.level.id : 'secret-vault',
          toPos: mode === 'outside_exit' ? { x: Math.max(48, this.level.flagX - 64), y: 192 } : { x: 48, y: 192 },
          type: 'door',
          entryMode: 'normal',
        },
      ];
      this.sound.playPowerUpAppear();
      this.spawnCoinParticles(tx * T, topY * T);
      return true;
    }

    if (
      spec.category === 'tile' ||
      spec.id === 'axe' ||
      spec.id === 'yellow_switch' ||
      spec.id === 'green_switch' ||
      spec.id === 'red_switch' ||
      spec.id === 'pink_switch' ||
      spec.id === 'blue_switch'
    ) {
      if (!this.level.tiles[ty]) return false;

      let newTile: BlockTile;
      switch (spec.id) {
        case 'question_coin':
          newTile = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0, coinsLeft: 1 };
          break;
        case 'question_mushroom':
          newTile = { type: 'question', content: 'mushroom', bumpOffset: 0, bumpVel: 0 };
          break;
        case 'question_fireflower':
          newTile = { type: 'question', content: 'fireflower', bumpOffset: 0, bumpVel: 0 };
          break;
        case 'question_leaf':
          newTile = { type: 'question', content: 'leaf', bumpOffset: 0, bumpVel: 0 };
          break;
        case 'question_feather':
          newTile = { type: 'question', content: 'feather', bumpOffset: 0, bumpVel: 0 };
          break;
        case 'question_star':
          newTile = { type: 'question', content: 'star', bumpOffset: 0, bumpVel: 0 };
          break;
        case 'question_1up':
          newTile = { type: 'question', content: '1up', bumpOffset: 0, bumpVel: 0 };
          break;
        case 'question_empty':
          newTile = { type: 'question_empty', content: 'none', bumpOffset: 0, bumpVel: 0 };
          break;
        case 'bonus_block':
          newTile = { type: 'bonus_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
          break;
        case 'exclam_yellow':
          newTile = { type: 'exclam_yellow', content: 'mushroom', bumpOffset: 0, bumpVel: 0 };
          break;
        case 'exclam_green':
          newTile = { type: 'exclam_green', content: 'feather', bumpOffset: 0, bumpVel: 0 };
          break;
        case 'exclam_red':
          newTile = { type: 'exclam_red', content: 'fireflower', bumpOffset: 0, bumpVel: 0 };
          break;
        case 'exclam_pink':
          newTile = {
            type: 'exclam_pink',
            content: sanitizeItemContentForAgeRating('femboy', this.isFamilySafeMode),
            bumpOffset: 0,
            bumpVel: 0,
          };
          break;
        case 'exclam_blue':
          newTile = { type: 'exclam_blue', content: 'leaf', bumpOffset: 0, bumpVel: 0 };
          break;
        case 'note_block':
          newTile = { type: 'note_block', content: 'coin', bumpOffset: 0, bumpVel: 0 };
          break;
        case 'message_block':
          newTile = {
            type: 'message_block',
            content: 'none',
            bumpOffset: 0,
            bumpVel: 0,
            message: 'CAIXA DE MENSAGENS SMW! EDITE NO MODO EDITOR (ATE 127 CARACTERES).',
          };
          break;
        case 'axe':
          newTile = { type: 'axe', content: 'none', bumpOffset: 0, bumpVel: 0 };
          this.level.flagX = 999999;
          this.level.castleX = Math.min(this.level.width - 2, tx + 6) * T;
          break;
        default:
          newTile = { type: spec.id as TileType, content: 'none', bumpOffset: 0, bumpVel: 0 };
          break;
      }

      this.level.tiles[ty][tx] = newTile;
      this.sound.playBump();
      this.spawnCoinParticles(tx * T, ty * T);
      return true;
    }

    // Enemy placement (all 40 editor enemies)
    const enemyType = spec.id as EnemyType;
    const speedMult = this.level.enemySpeedMultiplier ?? 1;
    const { height: enemyHeight } = EnemySpawnManager.getEnemyDimensions(enemyType);
    const spawnY = Math.max(16, Math.min(GameEngine.NES_HEIGHT - enemyHeight, py - (enemyHeight - 16)));
    const bowserHp =
      this.level.smwNodeId === 'wiki-5-castelo'
        ? 6
        : this.level.singleplayerWorld !== undefined
        ? 3 + this.level.singleplayerWorld
        : 5 + Math.floor(((this.level.endlessStage || 1) - 1) / 5) * 2;
    const placedEnemy = this.buildEnemyFromPlacement(
      { type: enemyType, x: px, y: spawnY, facing: 'left' },
      speedMult,
      bowserHp,
      enemyType === 'bowser' ? this.level.bossName : undefined
    );
    this.enemies.push(placedEnemy);
    this.sound.playStomp();
    this.spawnPowerUpSparkles(px, spawnY);
    return true;
  }

  private updateDebugPlacementCursor() {
    const fast = this.controls.run;
    const speed = fast ? 4.4 : 2.3;
    let dx = 0;
    let dy = 0;

    if (this.controls.left && !this.controls.right) {
      dx = -speed;
      this.marioFacing = 'left';
    } else if (this.controls.right && !this.controls.left) {
      dx = speed;
      this.marioFacing = 'right';
    }
    if (this.controls.up && !this.controls.down) {
      dy = -speed;
    } else if (this.controls.down && !this.controls.up) {
      dy = speed;
    }

    const minX =
      this.hasExitedToDryFinish && this.level.dryFinishStartX !== undefined
        ? this.level.dryFinishStartX
        : 0;
    const maxX = Math.max(minX, this.level.width * GameEngine.TILE_SIZE - 16);
    this.marioX = Math.max(minX, Math.min(maxX, this.marioX + dx));
    this.marioY = Math.max(16, Math.min(GameEngine.NES_HEIGHT - 16, this.marioY + dy));
    this.marioVx = dx;
    this.marioVy = 0;

    // Sonic Debug Controls:
    // - Run button tap (Shift / X / K): cycle item
    // - Jump button tap (Space / Z): insert selected item manually at cursor
    if (this.controls.run && !this.prevControls.run) {
      this.cycleDebugPlaceable(1);
    }
    if (this.controls.jump && !this.prevControls.jump) {
      this.placeDebugItemAt();
    }
  }

  // --- ABYSS + RUN EASTER EGG ("ILLEGAL INSTRUCTION") ---
  private triggerIllegalInstructionBug() {
    this.isIllegalInstructionBug = true;
    this.illegalInstructionTimer = 0;
    this.isDebugPlacementActive = false;
    this.marioVx = 0;
    this.marioVy = 0;
    this.sound.stopMusic();
    this.sound.playIllegalInstructionGlitch();
    this.triggerScreenShake(5.0, 18);
  }

  public recoverFromIllegalInstruction(): boolean {
    if (!this.isIllegalInstructionBug) return false;
    this.isIllegalInstructionBug = false;
    this.illegalInstructionTimer = 0;

    // Restore Mario safely back onto solid ground before the abyss
    const maxX = Math.max(16, this.level.width * GameEngine.TILE_SIZE - 32);
    let safeX = Math.max(16, Math.min(maxX, this.lastSafeGroundPos.x));
    let safeY = Math.max(24, Math.min(GameEngine.NES_HEIGHT - 48, this.lastSafeGroundPos.y));

    const checkStandingOnSolid = (px: number): number | null => {
      const tx = Math.max(0, Math.min(this.level.width - 1, Math.floor((px + 8) / GameEngine.TILE_SIZE)));
      for (let ty = 2; ty < this.level.height; ty++) {
        const t = this.level.tiles[ty]?.[tx];
        if (t && t.type !== 'lava' && this.isSolidTile(t.type)) {
          const above = this.level.tiles[ty - 1]?.[tx];
          if (!above || !this.isSolidTile(above.type)) {
            return ty * GameEngine.TILE_SIZE - this.getMarioHeight();
          }
        }
      }
      return null;
    };

    const verifiedY = checkStandingOnSolid(safeX);
    if (verifiedY !== null) {
      safeY = verifiedY;
    } else {
      // Fallback: scan nearby columns for solid ground
      for (let offset = 1; offset <= 10; offset++) {
        const leftX = Math.max(16, safeX - offset * GameEngine.TILE_SIZE);
        const ly = checkStandingOnSolid(leftX);
        if (ly !== null) {
          safeX = leftX;
          safeY = ly;
          break;
        }
      }
    }

    this.marioX = safeX;
    this.marioY = safeY;
    this.marioVx = 0;
    this.marioVy = 0;
    this.marioGrounded = false;
    this.marioState = 'idle';
    this.marioInvulnerableTimer = 90;

    const levelWidthPx = this.level.width * GameEngine.TILE_SIZE;
    this.camera.centerOn(this.marioX, levelWidthPx, this.getActiveCameraBounds());
    this.cameraX = this.camera.x;

    this.startLevelMusic(this.level.theme);
    this.sound.playDebugRecover();
    this.spawnPowerUpSparkles(this.marioX, this.marioY);
    this.particleSystem.emitScoreText('TELA RESTAURADA!', this.marioX - 28, Math.max(24, this.marioY - 18), {
      maxLife: 55,
      vy: -0.9,
      color: '#58f898',
    });
    return true;
  }

  private playFallbackTrackForLevel(theme: LevelData['theme']) {
    if (
      this.level?.musicTrack === 'bonus' ||
      this.level?.smwNodeId?.startsWith('wiki-switch-')
    ) {
      this.sound.playMusic('bonus');
      return;
    }
    if (this.level?.musicTrack) {
      this.sound.playMusic(this.level.musicTrack);
      return;
    }
    if (
      theme === 'underground' ||
      theme === 'castle' ||
      theme === 'underwater' ||
      theme === 'ghost_house' ||
      theme === 'desert' ||
      theme === 'snow' ||
      theme === 'sky' ||
      theme === 'forest' ||
      theme === 'volcano'
    ) {
      this.sound.playMusic(theme);
    } else {
      this.sound.playMusic('overworld');
    }
  }

  private startLevelMusic(theme: LevelData['theme']) {
    const seq = ++this.cloudMidiLoadSeq;
    if (this.isBonusStageActive) {
      this.sound.playMusic('bonus');
      return;
    }

    const cloudTrackId =
      typeof this.level?.cloudMidiTrackId === 'string' && this.level.cloudMidiTrackId.trim()
        ? this.level.cloudMidiTrackId.trim()
        : undefined;

    if (cloudTrackId && this.onCloudMidiResolveNeeded) {
      if (
        this.level?.customMidiBgm &&
        this.level.customMidiBgm.notes &&
        this.level.customMidiBgm.notes.length > 0
      ) {
        this.sound.playCustomMidi(this.level.customMidiBgm);
      } else {
        this.playFallbackTrackForLevel(theme);
      }
      const expectedLevelId = this.level.id;
      this.onCloudMidiResolveNeeded(cloudTrackId, resolvedBgm => {
        if (
          seq !== this.cloudMidiLoadSeq ||
          !this.isGameStarted ||
          this.isBonusStageActive ||
          this.level?.id !== expectedLevelId
        ) {
          return;
        }
        if (resolvedBgm && resolvedBgm.notes && resolvedBgm.notes.length > 0) {
          this.level.customMidiBgm = {
            ...resolvedBgm,
            notes: resolvedBgm.notes.map(n => ({ ...n })),
          };
          this.sound.playCustomMidi(this.level.customMidiBgm);
        } else {
          this.level.customMidiBgm = undefined;
          this.playFallbackTrackForLevel(this.level.theme);
        }
      });
      return;
    }

    if (
      this.level?.customMidiBgm &&
      this.level.customMidiBgm.notes &&
      this.level.customMidiBgm.notes.length > 0
    ) {
      this.sound.playCustomMidi(this.level.customMidiBgm);
      return;
    }

    this.playFallbackTrackForLevel(theme);
  }

  // --- BLOCK BUMP & SPINNING BLOCK ANIMATION ---
  private updateBlocks() {
    for (let y = 0; y < this.level.height; y++) {
      for (let x = 0; x < this.level.width; x++) {
        const block = this.level.tiles[y][x];
        if (block && block.bumpOffset !== 0) {
          block.bumpOffset += block.bumpVel;
          block.bumpVel += 0.8;
          if (block.bumpOffset >= 0) {
            block.bumpOffset = 0;
            block.bumpVel = 0;
          }
        }
      }
    }

    if (this.spinningTiles.size > 0) {
      const marioBox = this.getMarioHitbox();
      for (const key of Array.from(this.spinningTiles)) {
        const [txStr, tyStr] = key.split(',');
        const tx = Number(txStr);
        const ty = Number(tyStr);
        const block = this.level.tiles[ty]?.[tx];
        if (!block || block.type !== 'turn_block' || !block.spinTimer || block.spinTimer <= 0) {
          this.spinningTiles.delete(key);
          continue;
        }
        block.spinTimer--;
        if (block.spinTimer <= 0) {
          const tileRect: Rect = {
            x: tx * GameEngine.TILE_SIZE,
            y: ty * GameEngine.TILE_SIZE,
            width: GameEngine.TILE_SIZE,
            height: GameEngine.TILE_SIZE,
          };
          if (this.rectsIntersect(marioBox, tileRect)) {
            // Keep spinning briefly until Mario exits the tile cell to avoid getting stuck inside
            block.spinTimer = 4;
          } else {
            block.spinTimer = 0;
            delete block.spinMaxTimer;
            this.spinningTiles.delete(key);
          }
        }
      }
    }
  }

  // --- SCREEN-SHAKE SYSTEM ---
  public triggerScreenShake(intensity: number = 4.0, durationFrames: number = 12) {
    this.screenShakeIntensity = Math.max(this.screenShakeIntensity, intensity);
    if (durationFrames >= this.screenShakeTimer) {
      this.screenShakeMaxDuration = Math.max(1, durationFrames);
      this.screenShakeTimer = durationFrames;
    }
  }

  private triggerLargeEnemyImpactShake(e: Enemy) {
    const isWazzima = this.playerCharacter === 'wazzima';
    if (e.type === 'bowser') {
      this.triggerScreenShake(isWazzima ? 6.5 : 5.5, 20);
    } else if (e.height >= 24 || e.width >= 24) {
      this.triggerScreenShake(isWazzima ? 5.2 : 4.2, isWazzima ? 16 : 13);
    } else {
      this.triggerScreenShake(isWazzima ? 3.5 : 2.8, 9);
    }
  }

  // --- CAMERA & SCREEN SHAKE UPDATE ---
  private updateCamera() {
    if (this.marioState !== 'dead') {
      const levelWidthPx = this.level.width * GameEngine.TILE_SIZE;
      const autoScrollSpeed =
        this.level.autoScroll === 'fast'
          ? 1.35
          : this.level.autoScroll === 'medium'
          ? 0.85
          : this.level.autoScroll === 'slow'
          ? 0.45
          : 0;
      const isActiveAutoScroll =
        autoScrollSpeed > 0 &&
        this.isGameStarted &&
        !this.isStageClear &&
        !this.isBonusStageActive &&
        this.marioState !== 'castle_walk' &&
        this.marioState !== 'castle_entered' &&
        this.marioState !== 'pole_slide' &&
        this.marioState !== 'pipe_entering';
      if (isActiveAutoScroll) {
        const goalCap =
          this.level.flagX > 0 && this.level.flagX < 99000
            ? Math.max(0, this.level.flagX - GameEngine.NES_WIDTH + 64)
            : levelWidthPx - GameEngine.NES_WIDTH;
        const maxAutoCamX = Math.max(0, Math.min(levelWidthPx - GameEngine.NES_WIDTH, goalCap));
        const nextCamX = Math.min(maxAutoCamX, this.cameraX + autoScrollSpeed);
        this.camera.snapTo(nextCamX, levelWidthPx, this.getActiveCameraBounds());
        this.cameraX = this.camera.x;
        if (this.marioX < this.cameraX) {
          this.marioX = this.cameraX;
        } else if (this.marioX > this.cameraX + GameEngine.NES_WIDTH - 16) {
          this.marioX = this.cameraX + GameEngine.NES_WIDTH - 16;
        }
      } else {
        const useCoopFraming =
          this.localCoopEnabled &&
          this.p2 &&
          this.p2.alive &&
          !this.p2.inBubble &&
          Math.abs(this.p2.x - this.marioX) < 228;
        if (useCoopFraming && this.p2) {
          const midX = (this.marioX + this.p2.x) * 0.5;
          const midVx = (this.marioVx + this.p2.vx) * 0.5;
          this.camera.follow(midX, midVx, levelWidthPx, this.getActiveCameraBounds());
        } else {
          this.camera.follow(this.marioX, this.marioVx, levelWidthPx, this.getActiveCameraBounds());
        }
        this.cameraX = this.camera.x;
      }
    }

    // Process screen-shake decay and pseudo-random displacement
    if (this.screenShakeTimer > 0) {
      this.screenShakeTimer--;
      const progress = this.screenShakeTimer / Math.max(1, this.screenShakeMaxDuration);
      const currentIntensity = this.screenShakeIntensity * progress;
      this.screenShakeOffsetX = (Math.random() * 2 - 1) * currentIntensity;
      this.screenShakeOffsetY = (Math.random() * 2 - 1) * currentIntensity;
      if (this.screenShakeTimer <= 0) {
        this.screenShakeIntensity = 0;
        this.screenShakeOffsetX = 0;
        this.screenShakeOffsetY = 0;
      }
    } else {
      this.screenShakeOffsetX = 0;
      this.screenShakeOffsetY = 0;
    }
  }

  private resolveWarpDestinationLevel(
    levelId: string,
    targetHex?: string
  ): { level: LevelData; redirectedToOverworld: boolean } | null {
    const trimmedHex = targetHex?.trim();
    if (trimmedHex) {
      const normHex = normalizeHexLevelCode(trimmedHex);
      if (normHex) {
        for (const lvl of this.customLevelRegistry.values()) {
          if (normalizeHexLevelCode(lvl.hexId) === normHex) {
            return { level: cloneLevelData(lvl), redirectedToOverworld: false };
          }
        }
      }
      const hexRes = resolveHexLevelTarget(trimmedHex);
      return { level: hexRes.level, redirectedToOverworld: hexRes.redirectedToOverworld };
    }
    if (levelId.startsWith('hex:')) {
      const rawHex = levelId.slice(4);
      const normHex = normalizeHexLevelCode(rawHex);
      if (normHex) {
        for (const lvl of this.customLevelRegistry.values()) {
          if (normalizeHexLevelCode(lvl.hexId) === normHex) {
            return { level: cloneLevelData(lvl), redirectedToOverworld: false };
          }
        }
      }
      const hexRes = resolveHexLevelTarget(rawHex);
      return { level: hexRes.level, redirectedToOverworld: hexRes.redirectedToOverworld };
    }
    if (!levelId) return null;
    if (levelId === 'secret-vault') return { level: createSecretVault(), redirectedToOverworld: false };
    if (levelId === 'smw-wiki-1-secret') return { level: createSmwWiki1SecretRoom(), redirectedToOverworld: false };
    if (levelId === 'world-1-1') return { level: createWorld1_1(), redirectedToOverworld: false };
    if (levelId === 'world-1-2') return { level: createWorld1_2(), redirectedToOverworld: false };
    if (levelId === 'world-2-2') return { level: createWorld2_2(), redirectedToOverworld: false };
    if (levelId === 'world-ghost') return { level: createWorldGhostHouse(), redirectedToOverworld: false };
    if (levelId === 'world-1-4') return { level: createWorld1_4(), redirectedToOverworld: false };

    const worldEntry = WORLD_STAGE_JSON_REGISTRY.find(
      entry => entry.key === levelId || entry.defaults.id === levelId
    );
    if (worldEntry) {
      return { level: createSmwWikiWorldStage(worldEntry.key), redirectedToOverworld: false };
    }

    const campaignMatch = this.customCampaignLevels.find(l => l.id === levelId);
    if (campaignMatch) {
      return { level: cloneLevelData(campaignMatch), redirectedToOverworld: false };
    }

    const customMatch = this.customLevelRegistry.get(levelId);
    if (customMatch) {
      return { level: cloneLevelData(customMatch), redirectedToOverworld: false };
    }

    // Fallback seguro: destino desconhecido redireciona para a 1ª fase do Overworld (W-1)
    return { level: createSmwWiki1OverworldStage(), redirectedToOverworld: true };
  }

  // --- PIPE & GHOST DOOR WARP ---
  private checkPipeWarp(): boolean {
    if (!this.level.pipeWarps) return false;
    const marioBox = this.getMarioHitbox();
    const isUnderwater = this.isMarioUnderwater();

    for (const pw of this.level.pipeWarps) {
      // Ghost House Doors are exclusive to Ghost Houses and activate with UP while grounded
      if (pw.type === 'door') {
        if (this.level.theme !== 'ghost_house') continue;
        if (!this.marioGrounded || !this.controls.up || this.controls.down) continue;
        if (this.doorWarpCooldown > 0) continue;
      } else {
        // Must press down for down pipe, right for right pipe, or left for left pipe
        if (pw.type === 'down' && !this.controls.down) continue;
        if (pw.type === 'right' && !this.controls.right) continue;
        if (pw.type === 'left' && !this.controls.left) continue;
      }

      // Underwater pipes allow a 4px vertical tolerance so swimming down onto the rim triggers reliably
      const triggerRect: Rect =
        pw.type === 'down' && isUnderwater
          ? { x: pw.from.x, y: pw.from.y - 2, width: pw.from.width, height: pw.from.height + 6 }
          : pw.from;

      if (this.rectsIntersect(marioBox, triggerRect)) {
        // For downward pipes, ensure Mario's feet are near/above the rim (not standing on the floor beside a tall pipe)
        if (pw.type === 'down') {
          const rimY = pw.from.y + pw.from.height;
          const marioBottom = this.marioY + this.getMarioHeight();
          if (marioBottom > rimY + 6) continue;
        }

        this.releaseHeldObject(true);
        this.marioState = 'pipe_entering';
        this.isStatue = false;
        this.isSpinJumping = false;
        this.spinJumpTimer = 0;
        this.stompComboCount = 0;
        this.marioVx = 0;
        this.marioVy = 0;
        this.warpTimer = 0;
        this.warpTarget = {
          toLevel: pw.toLevel,
          targetHex: pw.targetHex,
          toPos: pw.toPos,
          returnPos: { x: pw.from.x + (pw.type === 'door' ? 0 : 8), y: pw.from.y },
          entryMode: pw.entryMode,
          destPipeDir: pw.destPipeDir,
          toEntranceId: pw.toEntranceId,
        };
        this.warpDir = pw.type;
        this.pipeExitDir = 'up';

        if (pw.type === 'door') {
          this.pipeClipLipY = null;
          this.pipeClipLipX = null;
          this.marioX = pw.from.x;
          this.marioY = pw.from.y + pw.from.height - this.getMarioHeight();
          this.doorWarpCooldown = 28;
          this.sound.playDoor();
        } else if (pw.type === 'down') {
          const rimY = pw.from.y + pw.from.height;
          this.pipeClipLipY = rimY;
          this.pipeClipLipX = null;
          // Center Mario cleanly inside the 32px pipe and align feet flush with rim
          this.marioX = pw.from.x + (pw.from.width - 16) / 2;
          this.marioY = rimY - this.getMarioHeight();
          const isWazzima = this.playerCharacter === 'wazzima';
          this.triggerScreenShake(isWazzima ? 4.4 : 3.5, isWazzima ? 16 : 12);
          this.sound.playPipe();
        } else if (pw.type === 'left') {
          const rimX = pw.from.x;
          this.pipeClipLipX = rimX;
          this.pipeClipLipY = null;
          this.marioFacing = 'left';
          const isWazzima = this.playerCharacter === 'wazzima';
          this.triggerScreenShake(isWazzima ? 4.4 : 3.5, isWazzima ? 16 : 12);
          this.sound.playPipe();
        } else {
          const rimX = pw.from.x + pw.from.width;
          this.pipeClipLipX = rimX;
          this.pipeClipLipY = null;
          this.marioFacing = 'right';
          const isWazzima = this.playerCharacter === 'wazzima';
          this.triggerScreenShake(isWazzima ? 4.4 : 3.5, isWazzima ? 16 : 12);
          this.sound.playPipe();
        }

        return true;
      }
    }
    return false;
  }

  private applyWarpArrivalState(
    destPos: Point,
    options: {
      isDoorWarp: boolean;
      entryMode?: 'normal' | 'pipe';
      destPipeDir?: 'up' | 'down' | 'left' | 'right';
      detectPipeAtDest?: boolean;
      defaultPipeExitOnSameMap?: boolean;
    }
  ) {
    const clampedX = Math.max(0, Math.min(this.level.width * GameEngine.TILE_SIZE - 16, destPos.x));
    const destTx = Math.max(
      0,
      Math.min(this.level.width - 1, Math.floor((clampedX + 8) / GameEngine.TILE_SIZE))
    );
    const destTy = Math.max(0, Math.min(this.level.height - 1, Math.floor(destPos.y / GameEngine.TILE_SIZE)));
    const destRimTy = Math.floor((destPos.y + 16) / GameEngine.TILE_SIZE);
    const rimTile = this.level.tiles[destRimTy]?.[destTx]?.type;
    const atTile = this.level.tiles[destTy]?.[destTx]?.type;
    const isVertPipeArrival =
      rimTile === 'pipe_top_left' ||
      rimTile === 'pipe_top_right' ||
      rimTile === 'pipe_warp_top_left' ||
      rimTile === 'pipe_warp_top_right';
    const isRightFacingPipeArrival =
      atTile === 'pipe_horiz_right_top' || atTile === 'pipe_horiz_right_bottom';
    const isLeftFacingPipeArrival =
      atTile === 'pipe_horiz_top' || atTile === 'pipe_horiz_bottom';

    const shouldExitPipe =
      options.entryMode === 'pipe'
        ? true
        : options.entryMode === 'normal'
        ? false
        : !options.isDoorWarp &&
          (Boolean(options.defaultPipeExitOnSameMap) ||
            (Boolean(options.detectPipeAtDest) &&
              (isVertPipeArrival || isRightFacingPipeArrival || isLeftFacingPipeArrival)));

    this.marioVx = 0;
    this.marioVy = 0;
    this.warpTimer = 0;

    if (shouldExitPipe) {
      const dir: 'up' | 'down' | 'left' | 'right' =
        options.destPipeDir ||
        (isRightFacingPipeArrival ? 'right' : isLeftFacingPipeArrival ? 'left' : 'up');
      this.marioGrounded = false;
      this.marioState = 'pipe_exiting';
      this.pipeExitDir = dir;

      if (dir === 'up') {
        const rimY = destPos.y + 16;
        this.marioX = clampedX;
        this.marioY = rimY;
        this.pipeClipLipY = rimY;
        this.pipeClipLipX = null;
      } else if (dir === 'down') {
        const rimY = destPos.y;
        this.marioX = clampedX;
        this.marioY = rimY - this.getMarioHeight();
        this.pipeClipLipY = rimY;
        this.pipeClipLipX = null;
      } else if (dir === 'right') {
        const lipX = clampedX + (isRightFacingPipeArrival ? 16 : 0);
        this.marioX = Math.max(0, lipX - 16);
        this.marioY = destPos.y + 16 - this.getMarioHeight();
        this.marioFacing = 'right';
        this.pipeClipLipX = lipX;
        this.pipeClipLipY = null;
      } else {
        const lipX = clampedX + 16;
        this.marioX = lipX;
        this.marioY = destPos.y + 16 - this.getMarioHeight();
        this.marioFacing = 'left';
        this.pipeClipLipX = lipX;
        this.pipeClipLipY = null;
      }
      return;
    }

    this.marioX = clampedX;
    const bottomFeetY = destPos.y + 16;
    const clampedTopY = bottomFeetY - this.getMarioHeight();
    const belowTy = Math.floor(bottomFeetY / GameEngine.TILE_SIZE);
    const belowTile = this.level.tiles[belowTy]?.[destTx];
    const hasFloorBelow = Boolean(belowTile && this.isSolidTile(belowTile.type));
    this.marioY = hasFloorBelow ? clampedTopY : destPos.y;
    this.marioGrounded = hasFloorBelow;
    this.marioState = hasFloorBelow ? 'idle' : 'falling';
    this.pipeClipLipY = null;
    this.pipeClipLipX = null;
    if (options.isDoorWarp) {
      this.doorWarpCooldown = 28;
    }
  }

  private finishPipeWarp() {
    if (!this.warpTarget) return;

    const targetLevelId = this.warpTarget.toLevel;
    const targetHex = this.warpTarget.targetHex;
    const destPos = { ...this.warpTarget.toPos };
    const entryMode = this.warpTarget.entryMode;
    const destPipeDir = this.warpTarget.destPipeDir;
    const targetEntranceId = this.warpTarget.toEntranceId;
    const isDoorWarp = this.warpDir === 'door';
    const isSmwWorldMode = this.gameMode === 'smw_world_map';
    const originSmwNodeId = isSmwWorldMode ? this.getActiveSmwNodeId() : null;
    const originSmwWorldName = isSmwWorldMode
      ? (this.level.smwWorldName ?? this.smwActiveWorldName ?? undefined)
      : undefined;
    const returningFromSubArea =
      this.level.id === 'secret-vault' || this.level.id === 'smw-wiki-1-secret';
    const normalizedTargetHex = targetHex?.trim() ? normalizeHexLevelCode(targetHex) : null;
    const currentLevelHex = normalizeHexLevelCode(this.level.hexId);
    const isHexTargetingAnotherMap =
      Boolean(targetHex?.trim()) &&
      (!normalizedTargetHex || !currentLevelHex || normalizedTargetHex !== currentLevelHex);
    const isSameLevelWarp =
      !isHexTargetingAnotherMap &&
      (targetLevelId === this.level.id ||
        targetLevelId === '__SURFACE_EXIT__' ||
        targetLevelId === '__GHOST_OUTSIDE_EXIT__');

    const isSmwSubAreaShortcut =
      !targetHex?.trim() &&
      (targetLevelId === 'secret-vault' || targetLevelId === 'smw-wiki-1-secret');

    if (
      this.isWorldOnlineMode &&
      this.onRequestWorldOnlineWarp &&
      !isSameLevelWarp &&
      targetLevelId !== 'custom-subarea-return'
    ) {
      this.warpTimer = 0;
      this.marioState = 'idle';
      this.marioVx = 0;
      this.marioVy = 0;
      this.pipeClipLipY = null;
      this.pipeClipLipX = null;
      this.warpTarget = null;
      this.onRequestWorldOnlineWarp({
        targetLevelId,
        targetHex,
        destPos,
        originSmwNodeId,
        originSmwWorldName,
        isDoorWarp,
        entryMode,
        destPipeDir,
        isSmwSubAreaShortcut,
      });
      return;
    }

    if (isSmwSubAreaShortcut) {
      const originIsCustom = Boolean(this.level.isCustom) && !isSmwWorldMode;
      if (originIsCustom && (targetLevelId === 'smw-wiki-1-secret' || isDoorWarp)) {
        const savedReturnPos = this.warpTarget.returnPos
          ? { ...this.warpTarget.returnPos }
          : { ...this.level.marioStart };
        this.customSubAreaOrigin = {
          levelTemplate: cloneLevelData(this.customLevelTemplate || this.level),
          returnPos: savedReturnPos,
        };
      }
      const subAreaLevel =
        targetLevelId === 'smw-wiki-1-secret'
          ? createSmwWiki1SecretRoom()
          : createSecretVault();
      if (isSmwWorldMode && originSmwNodeId) {
        subAreaLevel.smwNodeId = originSmwNodeId;
        subAreaLevel.smwWorldName = originSmwWorldName ?? subAreaLevel.smwWorldName;
      }
      if (this.customSubAreaOrigin) {
        subAreaLevel.smwNodeId = undefined;
        subAreaLevel.pipeWarps = (subAreaLevel.pipeWarps || []).map(pw => ({
          ...pw,
          from: { ...pw.from },
          toLevel: 'custom-subarea-return',
          toPos: { ...this.customSubAreaOrigin!.returnPos },
        }));
      }
      this.isWarpMapSwapActive = true;
      this.preserveUsedPSwitchesOnLoad = true;
      this.loadLevel(subAreaLevel, false, false, false);
      this.preserveUsedPSwitchesOnLoad = false;
      this.isWarpMapSwapActive = false;
      this.marioX = destPos.x;
      this.marioY = destPos.y;
      this.marioVx = 0;
      this.marioVy = 0;
      this.marioGrounded = false;
      this.camera.snapTo(0, this.level.width * GameEngine.TILE_SIZE, this.getActiveCameraBounds());
      this.cameraX = this.camera.x;
      this.marioState = 'falling';
      this.pipeClipLipY = null;
      this.pipeClipLipX = null;
      if (isDoorWarp) {
        this.warpScreenFadeTimer = 18;
        this.doorWarpCooldown = 28;
      }
    } else if (
      isSameLevelWarp ||
      (targetLevelId === 'custom-subarea-return' && Boolean(this.customSubAreaOrigin))
    ) {
      if (targetLevelId === 'custom-subarea-return' && this.customSubAreaOrigin) {
        const returnLevel = cloneLevelData(this.customSubAreaOrigin.levelTemplate);
        this.customSubAreaOrigin = null;
        this.isWarpMapSwapActive = true;
        this.preserveUsedPSwitchesOnLoad = true;
        this.loadLevel(returnLevel, false, false, false);
        this.preserveUsedPSwitchesOnLoad = false;
        this.isWarpMapSwapActive = false;
      }

      const entranceMatch =
        typeof targetEntranceId === 'number'
          ? (this.level.secondaryEntrances || []).find(se => se.id === targetEntranceId)
          : undefined;

      this.applyWarpArrivalState(entranceMatch ? { x: entranceMatch.x, y: entranceMatch.y } : destPos, {
        isDoorWarp,
        entryMode: entranceMatch?.entryMode ?? entryMode,
        destPipeDir: entranceMatch?.pipeDir ?? destPipeDir,
        defaultPipeExitOnSameMap: !isDoorWarp,
      });

      if (
        this.level.dryFinishStartX !== undefined &&
        (this.marioX >= this.level.dryFinishStartX ||
          (entranceMatch ? entranceMatch.x : destPos.x) >= this.level.dryFinishStartX)
      ) {
        this.hasExitedToDryFinish = true;
        if (this.marioState !== 'pipe_exiting' && this.marioX < this.level.dryFinishStartX) {
          this.marioX = this.level.dryFinishStartX;
        }
      }

      this.camera.centerOn(
        this.marioX,
        this.level.width * GameEngine.TILE_SIZE,
        this.getActiveCameraBounds()
      );
      this.cameraX = this.camera.x;

      // Emulate exiting into a separate surface screen ("fora da mansão" / "em outra tela" da superfície)
      this.warpScreenFadeTimer = 18;
      if (
        this.level.dryFinishStartX !== undefined &&
        this.marioX >= this.level.dryFinishStartX &&
        this.level.theme !== 'overworld' &&
        this.marioStarTimer <= 0
      ) {
        this.sound.playMusic('overworld');
      } else if (
        isDoorWarp &&
        this.level.theme === 'ghost_house' &&
        (this.level.dryFinishStartX === undefined || this.marioX < this.level.dryFinishStartX) &&
        this.marioStarTimer <= 0
      ) {
        this.sound.playMusic('ghost_house');
      }
    } else {
      const resolved = this.resolveWarpDestinationLevel(targetLevelId, targetHex);
      if (resolved) {
        const { level: nextMap, redirectedToOverworld } = resolved;
        if (isSmwWorldMode && originSmwNodeId) {
          if (redirectedToOverworld) {
            this.smwActiveNodeId = nextMap.smwNodeId ?? 'wiki-1-overworld';
            this.smwActiveWorldName = nextMap.smwWorldName ?? originSmwWorldName ?? null;
          } else {
            nextMap.smwNodeId = originSmwNodeId;
            nextMap.smwWorldName = originSmwWorldName ?? nextMap.smwWorldName;
            nextMap.isCustom = false;
          }
        } else if (
          !isSmwWorldMode &&
          this.customLevelTemplate &&
          !redirectedToOverworld &&
          !nextMap.isCustom
        ) {
          nextMap.isCustom = true;
        }
        if (
          !isDoorWarp &&
          targetLevelId === 'world-1-1' &&
          !redirectedToOverworld &&
          !isSmwWorldMode &&
          !this.customLevelTemplate
        ) {
          this.preserveUsedPSwitchesOnLoad = true;
          this.loadLevel(nextMap, false, false, !returningFromSubArea);
          this.preserveUsedPSwitchesOnLoad = false;
        } else {
          this.isWarpMapSwapActive = true;
          this.preserveUsedPSwitchesOnLoad = !redirectedToOverworld;
          this.loadLevel(
            nextMap,
            false,
            false,
            !isDoorWarp && !returningFromSubArea && !nextMap.isCustom && !redirectedToOverworld
          );
          this.preserveUsedPSwitchesOnLoad = false;
          this.isWarpMapSwapActive = false;
        }

        if (redirectedToOverworld) {
          this.applyWarpArrivalState(nextMap.marioStart, {
            isDoorWarp: false,
            entryMode: 'normal',
          });
        } else {
          const entranceMatch =
            typeof targetEntranceId === 'number'
              ? (nextMap.secondaryEntrances || []).find(se => se.id === targetEntranceId)
              : undefined;
          const useDefaultStart =
            isDoorWarp &&
            Math.abs(destPos.x - 48) < 1 &&
            Math.abs(destPos.y - 192) < 1;
          const resolvedArrivalPos = entranceMatch
            ? { x: entranceMatch.x, y: entranceMatch.y }
            : useDefaultStart
            ? nextMap.marioStart
            : destPos;
          const resolvedEntryMode =
            entranceMatch?.entryMode ?? entryMode ?? nextMap.entryType;
          const resolvedPipeDir =
            entranceMatch?.pipeDir ?? destPipeDir ?? nextMap.entryPipeDir;

          this.applyWarpArrivalState(resolvedArrivalPos, {
            isDoorWarp,
            entryMode: resolvedEntryMode,
            destPipeDir: resolvedPipeDir,
            detectPipeAtDest: true,
          });
        }

        if (
          this.level.dryFinishStartX !== undefined &&
          this.marioX >= this.level.dryFinishStartX
        ) {
          this.hasExitedToDryFinish = true;
        }

        this.camera.centerOn(
          this.marioX,
          this.level.width * GameEngine.TILE_SIZE,
          this.getActiveCameraBounds()
        );
        this.cameraX = this.camera.x;
        this.warpScreenFadeTimer = 18;
      }
    }

    const isWazzima = this.playerCharacter === 'wazzima';
    if (!isDoorWarp) {
      this.triggerScreenShake(isWazzima ? 3.2 : 2.4, 11);
      this.sound.playPipe();
    } else {
      this.sound.playDoor();
    }
    this.warpTarget = null;
  }

  public cancelPendingWorldOnlineWarp() {
    this.warpTimer = 0;
    this.warpTarget = null;
    this.pipeClipLipY = null;
    this.pipeClipLipX = null;
    this.marioState = 'idle';
    this.marioVx = 0;
    this.marioVy = -2.2;
    this.doorWarpCooldown = 28;
    this.sound.playBump();
  }

  public completeWorldOnlineWarp(
    nextMapInput: LevelData,
    req: {
      destPos: Point;
      originSmwNodeId: string | null;
      originSmwWorldName?: string;
      isDoorWarp: boolean;
      entryMode?: 'normal' | 'pipe';
      destPipeDir?: 'up' | 'down' | 'left' | 'right';
      isSmwSubAreaShortcut: boolean;
    }
  ) {
    const nextMap = cloneLevelData(nextMapInput);
    if (req.originSmwNodeId) {
      nextMap.smwNodeId = req.originSmwNodeId;
      nextMap.smwWorldName = req.originSmwWorldName ?? nextMap.smwWorldName;
      nextMap.isCustom = false;
    }
    this.isWarpMapSwapActive = true;
    this.preserveUsedPSwitchesOnLoad = true;
    this.loadLevel(nextMap, false, false, false);
    this.preserveUsedPSwitchesOnLoad = false;
    this.isWarpMapSwapActive = false;

    if (req.isSmwSubAreaShortcut) {
      this.marioX = req.destPos.x;
      this.marioY = req.destPos.y;
      this.marioVx = 0;
      this.marioVy = 0;
      this.marioGrounded = false;
      this.camera.snapTo(0, this.level.width * GameEngine.TILE_SIZE, this.getActiveCameraBounds());
      this.cameraX = this.camera.x;
      this.marioState = 'falling';
      this.pipeClipLipY = null;
      this.pipeClipLipX = null;
      if (req.isDoorWarp) {
        this.warpScreenFadeTimer = 18;
        this.doorWarpCooldown = 28;
      }
    } else {
      const useDefaultStart =
        req.isDoorWarp &&
        Math.abs(req.destPos.x - 48) < 1 &&
        Math.abs(req.destPos.y - 192) < 1;
      const resolvedArrivalPos = useDefaultStart ? nextMap.marioStart : req.destPos;
      this.applyWarpArrivalState(resolvedArrivalPos, {
        isDoorWarp: req.isDoorWarp,
        entryMode: req.entryMode ?? nextMap.entryType,
        destPipeDir: req.destPipeDir ?? nextMap.entryPipeDir,
        detectPipeAtDest: true,
      });
      if (
        this.level.dryFinishStartX !== undefined &&
        this.marioX >= this.level.dryFinishStartX
      ) {
        this.hasExitedToDryFinish = true;
      }
      this.camera.centerOn(
        this.marioX,
        this.level.width * GameEngine.TILE_SIZE,
        this.getActiveCameraBounds()
      );
      this.cameraX = this.camera.x;
      this.warpScreenFadeTimer = 18;
    }

    const isWazzima = this.playerCharacter === 'wazzima';
    if (!req.isDoorWarp) {
      this.triggerScreenShake(isWazzima ? 3.2 : 2.4, 11);
      this.sound.playPipe();
    } else {
      this.sound.playDoor();
    }
  }

  // Tanooki 360-degree Tail Whip & Cape Spin: hits enemies, deflects boss fireballs (Cape), and bumps blocks
  private checkTailWhipCollisions() {
    const isCape = this.marioPower === 'cape';
    const whipBox: Rect = {
      x: this.marioX - (isCape ? 12 : 10),
      y: this.marioY + 4,
      width: isCape ? 40 : 36,
      height: 24,
    };

    if (isCape && (this.bossFireballs.length > 0 || this.hammerProjectiles.length > 0 || this.magicProjectiles.length > 0)) {
      this.bossFireballs = this.bossFireballs.filter(bf => {
        const bfBox: Rect = { x: bf.x, y: bf.y, width: 12, height: 8 };
        if (this.rectsIntersect(whipBox, bfBox)) {
          this.spawnEnemyDefeatParticles(bf.x, bf.y);
          this.sound.playKick();
          return false;
        }
        return true;
      });
      this.hammerProjectiles = this.hammerProjectiles.filter(h => {
        const hBox: Rect = { x: h.x, y: h.y, width: 12, height: 12 };
        if (this.rectsIntersect(whipBox, hBox)) {
          this.spawnEnemyDefeatParticles(h.x, h.y);
          this.sound.playKick();
          return false;
        }
        return true;
      });
      this.magicProjectiles = this.magicProjectiles.filter(m => {
        const mBox: Rect = { x: m.x, y: m.y, width: 10, height: 10 };
        if (this.rectsIntersect(whipBox, mBox)) {
          this.spawnEnemyDefeatParticles(m.x, m.y, 'magikoopa');
          this.sound.playKick();
          return false;
        }
        return true;
      });
    }

    // Defeat enemies struck by tail whip
    this.enemies.forEach(e => {
      if (!e.alive || e.state === 'flipped' || e.state === 'squashed' || e.type === 'lava_bubble') return;
      const eBox: Rect = { x: e.x, y: e.y, width: e.width, height: e.height };
      if (this.rectsIntersect(whipBox, eBox)) {
        if (e.type === 'thwomp') {
          this.sound.playBump();
          return;
        }
        if (e.type === 'koopatrol' && e.state === 'walk') {
          e.state = 'shell_idle';
          e.stateTimer = 300;
          e.vx = 0;
          e.y += 8;
          e.height = 16;
          this.sound.playKick();
          this.triggerScreenShake(2.2, 5);
          this.spawnEnemyDefeatParticles(e.x, e.y, e.type, false, 'tail');
          this.addScore(200, e.x, e.y);
          return;
        }
        if (e.type === 'bowser' || e.type === 'chargin_chuck' || e.type === 'rex' || e.type === 'boom_boom' || e.type === 'sumo_bro' || e.type === 'bowser_jr') {
          if (e.hitFlashTimer && e.hitFlashTimer > 0) return;
          const defaultHp = e.type === 'bowser' ? 5 : e.type === 'bowser_jr' ? 4 : e.type === 'chargin_chuck' || e.type === 'boom_boom' ? 3 : 2;
          e.hp = (e.hp ?? defaultHp) - 1;
          e.hitFlashTimer = e.type === 'boom_boom' || e.type === 'bowser_jr' ? 22 : 14;
          this.sound.playKick();
          this.triggerScreenShake(2.5, 6);
          this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
          if (e.hp <= 0) {
            e.alive = false;
            e.state = 'flipped';
            e.vy = -5.5;
            if (e.type === 'bowser') {
              this.addScore(5000, e.x, e.y, `${this.getBossDisplayName(e).toUpperCase()}!`);
            } else if (e.type === 'bowser_jr') {
              this.addScore(3500, e.x, e.y, 'BOWSER JR.!');
            } else if (e.type === 'boom_boom') {
              this.addScore(2500, e.x, e.y, 'BOOM BOOM!');
            } else {
              this.addScore(400, e.x, e.y);
            }
            this.recordEnemyDefeat(e.type);
          } else {
            if (e.type === 'rex') {
              e.y += 8;
              e.height = 16;
            }
            this.addScore(100, e.x, e.y);
          }
          return;
        }
        e.alive = false;
        e.state = 'flipped';
        e.vy = -5.5;
        e.vx = this.marioFacing === 'right' ? 2.5 : -2.5;
        this.sound.playKick();
        this.triggerScreenShake(2.5, 6);
        this.spawnEnemyDefeatParticles(e.x, e.y, e.type, false, 'tail');
        this.addScore(200, e.x, e.y);
        this.recordEnemyDefeat(e.type);
      }
    });

    // Bump or break adjacent blocks with tail
    const hitTileX = Math.floor((this.marioFacing === 'right' ? this.marioX + 18 : this.marioX - 6) / GameEngine.TILE_SIZE);
    const hitTileY = Math.floor((this.marioY + 12) / GameEngine.TILE_SIZE);
    if (hitTileX >= 0 && hitTileX < this.level.width && hitTileY >= 0 && hitTileY < this.level.height) {
      const block = this.level.tiles[hitTileY][hitTileX];
      const exclamCol = block ? this.getExclamBlockColor(block.type) : null;
      if (
        block &&
        (block.type === 'brick' ||
          block.type === 'underground_brick' ||
          block.type === 'ghost_brick' ||
          block.type === 'question' ||
          block.type === 'note_block' ||
          block.type === 'turn_block' ||
          (exclamCol !== null && this.isSwitchUnlocked(exclamCol)))
      ) {
        this.hitBlock(hitTileX, hitTileY, block);
        this.triggerScreenShake(2.0, 5);
      }
    }
  }

  public isCastleLevel(): boolean {
    return isCastleStageForYoshi(this.level);
  }

  private getBossDisplayName(enemy?: Enemy): string {
    return enemy?.bossName || this.level?.bossName || 'BOWSER';
  }

  public spawnYoshiAt(x: number, y: number): YoshiEntity | null {
    if (this.isCastleLevel()) {
      return null;
    }
    const maxPxX = Math.max(0, this.level.width * GameEngine.TILE_SIZE - 20);
    const yoshi: YoshiEntity = {
      id: this.nextEntityId++,
      x: Math.max(0, Math.min(maxPxX, x)),
      y: Math.max(16, Math.min(GameEngine.NES_HEIGHT - 20, y)),
      vx: 0,
      vy: 0,
      width: 20,
      height: 20,
      facing: this.marioFacing,
      state: 'idle',
      animFrame: 0,
      animTimer: 0,
      remountCooldown: 0,
    };
    this.yoshis.push(yoshi);
    return yoshi;
  }

  private dismountYoshi(panicked: boolean) {
    if (!this.marioOnYoshi) return;
    this.marioOnYoshi = false;
    this.yoshiTongueTimer = 0;
    this.yoshiRemountGraceTimer = panicked ? 32 : 22;
    this.stats.onYoshi = false;
    if (this.isCastleLevel()) return;

    const footY = this.marioY + this.getMarioHeight();
    const spawnY = Math.max(16, Math.min(GameEngine.NES_HEIGHT - 20, footY - 20));
    const dir = this.marioFacing === 'left' ? -1 : 1;
    const spawned = this.spawnYoshiAt(this.marioX - 2, spawnY);
    if (spawned) {
      spawned.state = panicked ? 'runaway' : 'idle';
      spawned.vx = panicked ? dir * 2.2 : 0;
      spawned.vy = panicked ? -2.4 : 0;
      spawned.facing = this.marioFacing;
      spawned.remountCooldown = panicked ? 26 : 18;
    }
  }

  private updateYoshis() {
    if (this.isCastleLevel()) {
      if (this.yoshis.length > 0) this.yoshis = [];
      if (this.marioOnYoshi) {
        this.marioOnYoshi = false;
        this.stats.onYoshi = false;
      }
      return;
    }

    if (this.yoshis.length === 0) return;

    const marioBox = this.getMarioHitbox();
    const canMount =
      !this.marioOnYoshi &&
      this.yoshiRemountGraceTimer <= 0 &&
      this.marioState !== 'dead' &&
      this.marioState !== 'pipe_entering' &&
      this.marioState !== 'pipe_exiting' &&
      !this.isStageClear &&
      !(this.isDebugMode && this.isDebugPlacementActive);

    const levelPixelWidth = this.level.width * GameEngine.TILE_SIZE;

    for (let i = this.yoshis.length - 1; i >= 0; i--) {
      const yoshi = this.yoshis[i];
      if (yoshi.remountCooldown > 0) yoshi.remountCooldown--;

      if (yoshi.state === 'runaway') {
        yoshi.animTimer++;
        if (yoshi.animTimer % 8 === 0) {
          yoshi.animFrame = (yoshi.animFrame + 1) % 2;
        }
        yoshi.x += yoshi.vx;
        if (yoshi.x < 0) {
          yoshi.x = 0;
          yoshi.vx = Math.abs(yoshi.vx);
          yoshi.facing = 'right';
        } else if (yoshi.x + yoshi.width > levelPixelWidth) {
          yoshi.x = levelPixelWidth - yoshi.width;
          yoshi.vx = -Math.abs(yoshi.vx);
          yoshi.facing = 'left';
        }
        const hBox: Rect = { x: yoshi.x, y: yoshi.y, width: yoshi.width, height: yoshi.height - 2 };
        const hTiles = this.getTilesIntersecting(hBox);
        for (const t of hTiles) {
          if (this.isBlockTileSolid(t.tile)) {
            if (yoshi.vx > 0) {
              yoshi.x = t.tileX * GameEngine.TILE_SIZE - yoshi.width;
              yoshi.vx = -Math.abs(yoshi.vx);
              yoshi.facing = 'left';
            } else if (yoshi.vx < 0) {
              yoshi.x = (t.tileX + 1) * GameEngine.TILE_SIZE;
              yoshi.vx = Math.abs(yoshi.vx);
              yoshi.facing = 'right';
            }
            break;
          }
        }
      }

      // Gravity & vertical floor collision
      yoshi.vy = Math.min(5.5, yoshi.vy + 0.35);
      yoshi.y += yoshi.vy;
      const vBox: Rect = { x: yoshi.x + 2, y: yoshi.y, width: yoshi.width - 4, height: yoshi.height };
      const vTiles = this.getTilesIntersecting(vBox);
      for (const t of vTiles) {
        if (this.isBlockTileSolid(t.tile) && yoshi.vy >= 0) {
          yoshi.y = t.tileY * GameEngine.TILE_SIZE - yoshi.height;
          yoshi.vy = 0;
          break;
        }
      }

      if (yoshi.y > GameEngine.NES_HEIGHT + 32) {
        this.yoshis.splice(i, 1);
        continue;
      }

      if (canMount && yoshi.remountCooldown <= 0) {
        const yBox: Rect = { x: yoshi.x, y: yoshi.y, width: yoshi.width, height: yoshi.height };
        if (this.rectsIntersect(marioBox, yBox)) {
          this.yoshis.splice(i, 1);
          this.marioOnYoshi = true;
          this.stats.onYoshi = true;
          this.marioVy = Math.min(this.marioVy, -2.0);
          this.sound.playPowerUpEat();
          this.spawnPowerUpSparkles(yoshi.x + 4, yoshi.y);
          this.particleSystem.emitScoreText('YOSHI!', yoshi.x, Math.max(20, yoshi.y - 10), {
            maxLife: 38,
            vy: -0.9,
            color: '#58f898',
          });
          this.onMultiplayerSyncNeeded?.();
          break;
        }
      }
    }
  }

  public isCarryingAnything(): boolean {
    return this.heldCarryableId !== null || this.heldShellEnemyId !== null;
  }

  public isSwitchPalaceLevel(level: LevelData | null | undefined = this.level): boolean {
    if (!level) return false;
    if (level.smwNodeId?.startsWith('wiki-switch-')) return true;
    if (level.id?.startsWith('smw-wiki-switch-') || level.id?.startsWith('wiki-switch-')) return true;
    if (
      level.hexId &&
      ['0110', '0111', '0112', '0113', '0114'].includes(level.hexId.trim().toUpperCase())
    ) {
      return true;
    }
    if (Array.isArray(level.tiles)) {
      for (const row of level.tiles) {
        if (!Array.isArray(row)) continue;
        for (const tile of row) {
          if (tile && this.isAnySwitchTile(tile.type)) {
            return true;
          }
        }
      }
    }
    return false;
  }

  public isPSwitchBlockedBeforeDeath(kind: CarryableKind): boolean {
    if (kind !== 'p_switch_blue' && kind !== 'p_switch_cyan') {
      return false;
    }
    if (this.isSwitchPalaceLevel(this.level)) {
      return false;
    }
    return this.usedPSwitchKindsBeforeDeath.has(kind);
  }

  public spawnCarryableObject(kind: CarryableKind, x: number, y: number): CarryableObject | null {
    if (this.isPSwitchBlockedBeforeDeath(kind)) {
      return null;
    }
    const maxPxX = Math.max(0, this.level.width * GameEngine.TILE_SIZE - 16);
    const clampedX = Math.max(0, Math.min(maxPxX, Math.round(x)));
    const clampedY = Math.max(16, Math.min(GameEngine.NES_HEIGHT - 16, Math.round(y)));
    const obj: CarryableObject = {
      id: this.nextEntityId++,
      kind,
      x: clampedX,
      y: clampedY,
      vx: 0,
      vy: 0,
      width: 16,
      height: 16,
      grounded: false,
      consumed: false,
      pressed: false,
      pressTimer: 0,
      pickupCooldown: 0,
      spawnX: clampedX,
      spawnY: clampedY,
    };
    this.carryables.push(obj);
    return obj;
  }

  public spawnKeyhole(x: number, y: number): KeyholeEntity {
    const maxPxX = Math.max(0, this.level.width * GameEngine.TILE_SIZE - 16);
    const clampedX = Math.max(0, Math.min(maxPxX, Math.round(x)));
    const clampedY = Math.max(16, Math.min(GameEngine.NES_HEIGHT - 16, Math.round(y)));
    const kh: KeyholeEntity = {
      id: this.nextEntityId++,
      x: clampedX,
      y: clampedY,
      width: 16,
      height: 16,
      activated: false,
      animTimer: 0,
    };
    this.keyholes.push(kh);
    return kh;
  }

  public releaseHeldObject(forceDrop: boolean = false) {
    const dir = this.marioFacing === 'right' ? 1 : -1;
    const maxPxX = Math.max(0, this.level.width * GameEngine.TILE_SIZE - 16);

    if (this.heldShellEnemyId !== null) {
      const shellId = this.heldShellEnemyId;
      this.heldShellEnemyId = null;
      const shell = this.enemies.find(e => e.id === shellId && e.alive);
      if (
        shell &&
        (shell.type === 'koopa' ||
          shell.type === 'red_koopa' ||
          shell.type === 'buzzy_beetle' ||
          shell.type === 'bob_omb' ||
          shell.type === 'galoomba' ||
          shell.type === 'koopatrol') &&
        shell.state === 'shell_idle'
      ) {
        if (forceDrop || this.controls.down) {
          shell.x = Math.max(0, Math.min(maxPxX, this.marioX + dir * 14));
          shell.vx = 0;
          shell.vy = 0;
          shell.state = 'shell_idle';
          if (shell.type !== 'bob_omb') {
            shell.stateTimer = Math.max(shell.stateTimer, 240);
          }
        } else {
          shell.state = 'shell_moving';
          if (shell.type !== 'bob_omb') {
            shell.stateTimer = 8;
            shell.shellKillStreak = 0;
          } else {
            shell.stateTimer = Math.max(12, shell.stateTimer);
          }
          shell.vx = dir * (shell.type === 'bob_omb' ? 4.0 : 4.8);
          shell.vy = 0;
          this.sound.playKick();
          this.triggerScreenShake(2.6, 6);
          this.spawnEnemyDefeatParticles(shell.x, shell.y, shell.type);
        }
      }
    }

    if (this.heldCarryableId !== null) {
      const objId = this.heldCarryableId;
      this.heldCarryableId = null;
      const obj = this.carryables.find(c => c.id === objId && !c.consumed);
      if (obj) {
        obj.pickupCooldown = 14;
        if (forceDrop || this.controls.down) {
          obj.x = Math.max(0, Math.min(maxPxX, this.marioX + dir * 12));
          obj.vx = dir * 0.4;
          obj.vy = 0;
        } else if (this.controls.up) {
          obj.vx = dir * 1.4 + this.marioVx * 0.45;
          obj.vy = -4.8;
          this.sound.playKick();
        } else {
          obj.vx = dir * 3.4 + this.marioVx * 0.4;
          obj.vy = -1.8;
          this.sound.playKick();
        }
      }
    }
  }

  private updateCarryablesAndKeyholes() {
    if (this.heldCarryableId !== null) {
      const heldExists = this.carryables.some(
        c => c.id === this.heldCarryableId && !c.consumed && !c.pressed
      );
      if (!heldExists) {
        this.heldCarryableId = null;
      }
    }

    const canInteractMario =
      this.marioState !== 'dead' &&
      this.marioState !== 'pipe_entering' &&
      this.marioState !== 'pipe_exiting' &&
      this.marioState !== 'pole_slide' &&
      this.marioState !== 'castle_walk' &&
      this.marioState !== 'castle_entered';
    const marioBox = this.getMarioHitbox();
    const maxPxX = Math.max(0, this.level.width * GameEngine.TILE_SIZE - 16);

    for (const obj of this.carryables) {
      if (obj.consumed) continue;
      if (obj.pressed) {
        obj.pressTimer++;
        const consumeThreshold = obj.kind === 'p_switch_blue' ? 16 : 32;
        if (obj.pressTimer >= consumeThreshold) {
          obj.consumed = true;
        }
        continue;
      }
      if (obj.pickupCooldown > 0) {
        obj.pickupCooldown--;
      }

      if (this.heldCarryableId === obj.id) {
        const dir = this.marioFacing === 'right' ? 1 : -1;
        obj.x = Math.max(0, Math.min(maxPxX, this.marioX + dir * 10));
        obj.y = this.marioY + Math.max(2, this.getMarioHeight() - 16);
        obj.vx = 0;
        obj.vy = 0;
        obj.grounded = false;
      } else {
        // Physics for unheld carryable objects (Keys & Portable P-Switches)
        obj.vy = Math.min(5.8, obj.vy + 0.32);
        if (obj.grounded) {
          obj.vx *= 0.82;
          if (Math.abs(obj.vx) < 0.08) obj.vx = 0;
        }

        // Horizontal movement & collision
        obj.x += obj.vx;
        if (obj.x < 0) {
          obj.x = 0;
          obj.vx = -obj.vx * 0.45;
        } else if (obj.x > maxPxX) {
          obj.x = maxPxX;
          obj.vx = -obj.vx * 0.45;
        }
        const hTiles = this.getTilesIntersecting({
          x: obj.x,
          y: obj.y + 2,
          width: obj.width,
          height: obj.height - 4,
        });
        for (const t of hTiles) {
          if (this.isBlockTileSolid(t.tile)) {
            if (obj.vx > 0) {
              obj.x = t.tileX * GameEngine.TILE_SIZE - obj.width;
            } else if (obj.vx < 0) {
              obj.x = (t.tileX + 1) * GameEngine.TILE_SIZE;
            }
            obj.vx = -obj.vx * 0.45;
            break;
          }
        }

        // Vertical movement & collision
        const prevObjY = obj.y;
        obj.y += obj.vy;
        obj.grounded = false;
        const vTiles = this.getTilesIntersecting({
          x: obj.x + 2,
          y: obj.y,
          width: obj.width - 4,
          height: obj.height,
        });
        for (const t of vTiles) {
          if (this.isBlockTileSolid(t.tile)) {
            if (obj.vy >= 0) {
              obj.y = t.tileY * GameEngine.TILE_SIZE - obj.height;
              obj.vy = 0;
              obj.grounded = true;
              break;
            } else {
              obj.y = (t.tileY + 1) * GameEngine.TILE_SIZE;
              obj.vy = 0;
              break;
            }
          }
        }

        // Ride floating platforms
        if (!obj.grounded && obj.vy >= 0 && this.floatingPlatforms.length > 0) {
          const prevBottom = prevObjY + obj.height;
          const nextBottom = obj.y + obj.height;
          for (const plat of this.floatingPlatforms) {
            const horizOverlap = obj.x + obj.width - 2 > plat.x && obj.x + 2 < plat.x + plat.width;
            if (horizOverlap && prevBottom <= plat.y + 5 && nextBottom >= plat.y) {
              obj.y = plat.y - obj.height;
              obj.x += plat.dx;
              obj.vy = 0;
              obj.grounded = true;
              break;
            }
          }
        }

        // Respawn at original spawn point if dropped into an abyss (unless it's a P-Switch already locked until death)
        if (obj.y > GameEngine.NES_HEIGHT + 32) {
          if (this.isPSwitchBlockedBeforeDeath(obj.kind)) {
            obj.consumed = true;
          } else {
            obj.x = obj.spawnX;
            obj.y = obj.spawnY;
            obj.vx = 0;
            obj.vy = 0;
            obj.grounded = false;
          }
        }

        // Mario interaction: stomp P-Switch OR pick up while holding Run
        if (canInteractMario && obj.pickupCooldown <= 0) {
          const objBox: Rect = { x: obj.x, y: obj.y, width: obj.width, height: obj.height };
          if (this.rectsIntersect(marioBox, objBox)) {
            const prevMarioBottom = marioBox.y + marioBox.height - this.marioVy;
            const isPSwitch = obj.kind === 'p_switch_blue' || obj.kind === 'p_switch_cyan';
            const isStomp =
              isPSwitch &&
              ((this.marioVy > 0 && prevMarioBottom <= obj.y + 10) ||
                (!this.controls.run && this.marioVy >= 0 && prevMarioBottom <= obj.y + 10));

            if (isStomp) {
              this.activatePSwitch(obj);
            } else if (
              this.controls.run &&
              !this.isCarryingAnything() &&
              !this.marioOnYoshi &&
              !this.isStatue
            ) {
              this.heldCarryableId = obj.id;
              obj.vx = 0;
              obj.vy = 0;
              obj.grounded = false;
            } else if (!this.controls.run) {
              // Gentle nudge when walking into unheld carryable without Run
              obj.vx = this.marioX + 7 < obj.x + 8 ? 1.1 : -1.1;
            }
          }
        }
      }
    }

    // Keyhole unlock check (key can be carried OR thrown directly into the keyhole!)
    for (const kh of this.keyholes) {
      if (kh.activated || this.keyholeClearTimer > 0) continue;
      const khBox: Rect = {
        x: kh.x - 3,
        y: kh.y - 3,
        width: kh.width + 6,
        height: kh.height + 6,
      };

      const matchingKey = this.carryables.find(c => {
        if (c.consumed || c.kind !== 'key') return false;
        const keyBox: Rect = { x: c.x, y: c.y, width: c.width, height: c.height };
        return this.rectsIntersect(khBox, keyBox);
      });

      if (matchingKey) {
        this.triggerKeyholeUnlock(matchingKey, kh);
        break;
      }

      if (canInteractMario && this.keyholeHintCooldown <= 0 && this.rectsIntersect(marioBox, khBox)) {
        this.keyholeHintCooldown = 90;
        this.particleSystem.emitScoreText('PRECISA CHAVE!', Math.max(8, kh.x - 16), Math.max(20, kh.y - 12), {
          maxLife: 45,
          vy: -0.7,
          color: '#fce078',
        });
      }
    }

    this.carryables = this.carryables.filter(c => !c.consumed);
  }

  private activatePSwitch(obj: CarryableObject) {
    obj.pressed = true;
    obj.pressTimer = 0;
    obj.vx = 0;
    obj.vy = 0;
    if (this.heldCarryableId === obj.id) {
      this.heldCarryableId = null;
    }
    if (
      (obj.kind === 'p_switch_blue' || obj.kind === 'p_switch_cyan') &&
      !this.isSwitchPalaceLevel(this.level)
    ) {
      this.usedPSwitchKindsBeforeDeath.add(obj.kind);
    }
    this.marioVy = Math.min(this.marioVy, -3.5);
    this.sound.playBump();
    this.triggerScreenShake(2.8, 8);

    if (obj.kind === 'p_switch_blue') {
      this.activateBluePSwitch(obj.x, obj.y);
    } else if (obj.kind === 'p_switch_cyan') {
      this.activateCyanPSwitch(obj.x, obj.y);
    }
  }

  private activateBluePSwitch(originX: number, originY: number) {
    let converted = 0;
    for (const item of this.items) {
      if (item.collected || item.type !== 'coin') continue;
      if (Math.abs(item.x - originX) > 360) continue;

      const tx = Math.floor((item.x + 4) / GameEngine.TILE_SIZE);
      const ty = Math.floor((item.y + 4) / GameEngine.TILE_SIZE);
      if (
        ty >= 0 &&
        ty < this.level.height &&
        tx >= 0 &&
        tx < this.level.width &&
        !this.level.tiles[ty][tx]
      ) {
        this.level.tiles[ty][tx] = {
          type: 'brick',
          content: 'none',
          bumpOffset: 0,
          bumpVel: 0,
        };
        this.pSwitchTransformedBlocks.push({
          tx,
          ty,
          origX: item.x,
          origY: item.y,
        });
        item.collected = true;
        this.spawnCoinParticles(item.x, item.y);
        converted++;
      }
    }
    this.items = this.items.filter(i => !i.collected);
    this.pSwitchBlueTimer = 600;
    this.sound.playPowerUpAppear();
    this.particleSystem.emitScoreText(
      converted > 0 ? `BLOCO P! x${converted}` : 'BLOCO P!',
      Math.max(8, originX - 12),
      Math.max(20, originY - 12),
      { maxLife: 45, vy: -0.9, color: '#58a8f8' }
    );
  }

  private revertBluePSwitchBlocks(emitParticles: boolean = true) {
    this.pSwitchBlueTimer = 0;
    for (const entry of this.pSwitchTransformedBlocks) {
      const tile = this.level.tiles[entry.ty]?.[entry.tx];
      if (tile && tile.type === 'brick') {
        this.level.tiles[entry.ty][entry.tx] = null;
        this.items.push({
          id: this.nextEntityId++,
          type: 'coin',
          x: entry.origX,
          y: entry.origY,
          vx: 0,
          vy: 0,
          width: 16,
          height: 16,
          grounded: true,
          collected: false,
          emerging: false,
          emergeY: entry.origY,
        });
        if (emitParticles) {
          this.spawnCoinParticles(entry.origX, entry.origY);
        }
      }
    }
    this.pSwitchTransformedBlocks = [];
  }

  private activateCyanPSwitch(originX: number, originY: number) {
    let converted = 0;
    for (const e of this.enemies) {
      if (!e.alive || e.type === 'bowser' || e.id === this.heldShellEnemyId) {
        continue;
      }
      const inRange =
        Math.abs(e.x - originX) <= 320 ||
        (e.x >= this.cameraX - 48 && e.x <= this.cameraX + GameEngine.NES_WIDTH + 48);
      if (!inRange) continue;

      const coinX = Math.max(0, Math.min(this.level.width * GameEngine.TILE_SIZE - 16, Math.round(e.x)));
      const coinY = Math.max(16, Math.min(GameEngine.NES_HEIGHT - 32, Math.round(e.y)));
      e.alive = false;
      e.state = 'flipped';
      e.y = GameEngine.NES_HEIGHT + 96;
      this.items.push({
        id: this.nextEntityId++,
        type: 'coin',
        x: coinX,
        y: coinY,
        vx: 0,
        vy: 0,
        width: 16,
        height: 16,
        grounded: true,
        collected: false,
        emerging: false,
        emergeY: coinY,
      });
      this.spawnCoinParticles(coinX, coinY);
      this.recordEnemyDefeat(e.type);
      converted++;
    }
    this.sound.playCoin();
    this.particleSystem.emitScoreText(
      converted > 0 ? `MOEDA P! x${converted}` : 'MOEDA P!',
      Math.max(8, originX - 12),
      Math.max(20, originY - 12),
      { maxLife: 45, vy: -0.9, color: '#58f8f8' }
    );
  }

  private triggerKeyholeUnlock(keyObj: CarryableObject, kh: KeyholeEntity) {
    this.keyholeKeyStartX = keyObj.x;
    this.keyholeKeyStartY = keyObj.y;
    this.keyholeKeyX = keyObj.x;
    this.keyholeKeyY = keyObj.y;
    keyObj.consumed = true;
    if (this.heldCarryableId === keyObj.id) {
      this.heldCarryableId = null;
    }
    this.releaseHeldObject(true);
    kh.activated = true;
    kh.animTimer = 0;
    this.activeKeyholeId = kh.id;
    this.keyholeClearTimer = 1;
    this.keyholeTransitionActive = true;
    this.keyholeTotalTimer = 1;
    this.lastClearWasSecretExit = true;
    this.marioFacing = kh.x + 8 >= this.marioX + 8 ? 'right' : 'left';
    this.marioVx = 0;
    this.marioVy = 0;
    this.sound.stopMusic();
    this.sound.playKeyholeClear();
    this.addScore(1000, kh.x, kh.y, 'CHAVE!');
    this.spawnPowerUpSparkles(kh.x, kh.y);
    this.enforceStageEndDebugLock(false);
  }

  private getYoshiTongueRect(): Rect | null {
    if (!this.marioOnYoshi || this.yoshiTongueTimer <= 0) return null;
    const progress = Math.sin(((14 - this.yoshiTongueTimer) / 14) * Math.PI);
    const reach = Math.max(8, Math.round(28 * progress));
    const mouthY = this.marioY + this.getMarioHeight() - 14;
    if (this.marioFacing === 'right') {
      return { x: this.marioX + 14, y: mouthY, width: reach, height: 8 };
    }
    return { x: this.marioX + 2 - reach, y: mouthY, width: reach, height: 8 };
  }

  private checkYoshiTongueCollisions() {
    const tongueBox = this.getYoshiTongueRect();
    if (!tongueBox) return;

    // 1. Eat coins, W-coins & items
    this.items.forEach(item => {
      if (item.collected || item.emerging) return;
      const itemBox: Rect = { x: item.x, y: item.y, width: item.width, height: item.height };
      if (this.rectsIntersect(tongueBox, itemBox)) {
        if (item.type === 'coin') {
          this.collectFloatingCoinItem(item);
        } else if (item.type === 'w_coin') {
          this.collectWCoinItem(item);
        } else {
          item.collected = true;
          this.collectItem(item);
        }
      }
    });
    this.items = this.items.filter(i => !i.collected);

    // 2. Eat regular enemies (not Bowser, Boom Boom, Bowser Jr., Chain Chomp, ghosts, skeletons, or lava sparks)
    this.enemies.forEach(e => {
      if (
        !e.alive ||
        e.type === 'bowser' ||
        e.type === 'boom_boom' ||
        e.type === 'bowser_jr' ||
        e.type === 'chain_chomp' ||
        e.type === 'lava_bubble' ||
        e.type === 'boo' ||
        e.type === 'dry_bones'
      ) {
        return;
      }
      const eBox: Rect = { x: e.x, y: e.y, width: e.width, height: e.height };
      if (this.rectsIntersect(tongueBox, eBox)) {
        const defeatY = e.y;
        e.alive = false;
        e.state = 'flipped';
        e.y = GameEngine.NES_HEIGHT + 96;
        this.sound.playPowerUpEat();
        this.spawnEnemyDefeatParticles(e.x, defeatY, e.type, false, 'yoshi');
        this.addScore(200, e.x, defeatY);
        this.recordEnemyDefeat(e.type);
      }
    });
  }

  private levelHasAxeTile(): boolean {
    if (!this.level?.tiles) return false;
    for (let ty = 0; ty < this.level.height; ty++) {
      const row = this.level.tiles[ty];
      if (!row) continue;
      for (let tx = 0; tx < this.level.width; tx++) {
        if (row[tx]?.type === 'axe') return true;
      }
    }
    return false;
  }

  public hasGoalPointsPost(): boolean {
    return Boolean(
      this.level &&
        !this.levelHasAxeTile() &&
        !this.level.isFinalCastle &&
        this.level.flagX > 0 &&
        this.level.flagX < 99000 &&
        !this.isBonusStageActive
    );
  }

  public computeGoalGatePoints(
    marioCenterY: number,
    tapeY: number = this.goalTapeY,
    marioHeight: number = this.getMarioHeight()
  ): number {
    // Player only earns Goal Gate points when Mario reaches the moving tape cursor position
    const tapeHalfThickness = 4;
    const maxReach = Math.max(14, marioHeight * 0.5 + tapeHalfThickness);
    if (Math.abs(marioCenterY - (tapeY + 2)) > maxReach && Math.abs(marioCenterY - tapeY) > maxReach) {
      return 0;
    }

    // Score depends on the cursor's height when touched (50 at top -> 1 at bottom)
    const ratio = Math.max(0, Math.min(1, (178 - tapeY) / (178 - 44)));

    if (ratio >= 0.86) return 50;
    if (ratio >= 0.68) return 40;
    if (ratio >= 0.50) return 30;
    if (ratio >= 0.34) return 20;
    if (ratio >= 0.18) return 10;
    if (ratio >= 0.08) return 5;
    return 1;
  }

  public applyGoalPointsReward(points: number, x: number, y: number) {
    const cleanPoints = Math.max(0, Math.floor(points));
    if (cleanPoints <= 0) {
      this.pendingBonusStage = false;
      this.stats.goalPointsWallet = this.goalPointsWallet;
      this.particleSystem.emitScoreText('SEM FITA! +0', x - 16, Math.max(40, y), {
        maxLife: 65,
        vy: -0.6,
        color: '#d8e0ec',
      });
      return;
    }

    const prevWallet = Math.max(0, Math.min(99, this.goalPointsWallet));
    const total = prevWallet + cleanPoints;

    // Score bonus proportional to goal gate points (authentic SMW scoring feel)
    this.addScore(cleanPoints * 100, x, Math.max(40, y), `+${cleanPoints} PTS POSTE!`);

    // 50 points milestone -> +3 lives (3-UP!)
    const earnedThreeUp = cleanPoints >= 50 || (prevWallet < 50 && total >= 50);
    if (earnedThreeUp) {
      if (this.isFiniteLivesEnforcedMode() || (!this.infiniteLives && !this.isEditorImmortality)) {
        this.awardLives(3);
      }
      this.sound.play1Up();
      this.particleSystem.emitScoreText('3-UP! +3 VIDAS', x - 20, Math.max(32, y - 22), {
        maxLife: 75,
        vy: -0.7,
        color: '#58f898',
      });
    }

    // 100+ accumulated points -> reset wallet to 0 and queue Bonus Stage (chance for 9 lives)
    if (total >= 100) {
      this.goalPointsWallet = 0;
      this.pendingBonusStage = true;
      this.particleSystem.emitScoreText('100 PTS! BONUS STAGE!', x - 28, Math.max(46, y - 36), {
        maxLife: 85,
        vy: -0.55,
        color: '#fce078',
      });
    } else {
      this.goalPointsWallet = total;
      this.pendingBonusStage = false;
    }

    this.stats.goalPointsWallet = this.goalPointsWallet;
    this.onSmwGoalWalletChanged?.(this.goalPointsWallet);
  }

  public startSmwBonusStage() {
    if (this.isBonusStageActive) return;

    this.bonusReturnLevelMeta = {
      id: this.level.id,
      name: this.level.name,
      singleplayerWorld: this.level.singleplayerWorld,
      singleplayerStage: this.level.singleplayerStage,
      isFinalCastle: this.level.isFinalCastle,
      smwNodeId: this.level.smwNodeId,
      smwWorldName: this.level.smwWorldName,
      endlessStage: this.level.endlessStage,
      seed: this.level.seed,
      isCustom: this.level.isCustom,
      onYoshi: this.marioOnYoshi,
    };

    const width = 16;
    const height = 15;
    const tiles: (BlockTile | null)[][] = Array.from({ length: height }, () =>
      Array<BlockTile | null>(width).fill(null)
    );

    // Solid floor across rows 13..14
    for (let tx = 0; tx < width; tx++) {
      tiles[13][tx] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
      tiles[14][tx] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }

    // 3x3 rotating SMW Bonus Stage blocks (9 opportunities for 1-UP lives)
    const cols = [4, 7, 10];
    const rows = [4, 7, 10];
    const bonusBlocks: BonusStageBlock[] = [];
    let idx = 0;
    for (const ty of rows) {
      for (const tx of cols) {
        tiles[ty][tx] = { type: 'bonus_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
        bonusBlocks.push({
          tx,
          ty,
          x: tx * GameEngine.TILE_SIZE,
          y: ty * GameEngine.TILE_SIZE,
          timer: (idx * 7) % 20,
          faceIndex: idx % GameEngine.BONUS_BLOCK_FACES.length,
          resolved: false,
          result: null,
        });
        idx++;
      }
    }

    const bonusLevel: LevelData = {
      id: 'smw-bonus-stage',
      name: 'BONUS STAGE',
      theme: 'overworld',
      width,
      height,
      tiles,
      enemies: [],
      coins: [],
      marioStart: { x: 24, y: 12 * GameEngine.TILE_SIZE },
      flagX: 999999,
      castleX: 999999,
      bgColor: '#0c1230',
      musicTrack: 'bonus',
      useBonusBackdrop: true,
      timeLimit: 60,
      biomeLabel: 'BONUS STAGE · VIDAS & POWER-UPS',
    };

    this.level = bonusLevel;
    this.ceilingTileColumns = new Array(width).fill(false);
    this.enemies = [];
    this.items = [];
    this.yoshis = [];
    this.carryables = [];
    this.keyholes = [];
    this.heldCarryableId = null;
    this.heldShellEnemyId = null;
    this.pSwitchBlueTimer = 0;
    this.pSwitchTransformedBlocks = [];
    this.fireballs = [];
    this.bossFireballs = [];
    this.hammerProjectiles = [];
    this.magicProjectiles = [];
    this.floatingPlatforms = [];
    this.sceneries = [];
    this.particleSystem.clear();

    this.isStageClear = false;
    this.localStageCleared = false;
    this.waitingForPlayersFinish = false;
    this.waitingPlayersNames = [];
    this.allPlayersClearedReady = false;
    this.allPlayersClearedCountdown = 0;
    this.stageClearTallyDelay = 0;
    this.stageClearDelayTimer = 0;
    this.smwCastleEntryActive = false;
    this.smwCastleEntryTimer = 0;
    this.smwCastleBannerProgress = 0;
    this.smwCastleIrisProgress = 0;
    this.keyholeClearTimer = 0;
    this.keyholeTransitionActive = false;
    this.keyholeTotalTimer = 0;
    this.pendingBonusStage = false;
    this.isBonusStageActive = true;
    this.bonusStageBlocks = bonusBlocks;
    this.bonusStageLivesWon = 0;
    this.bonusStageFinishDelay = 0;
    this.bonusStageIrisProgress = 0;
    this.bonusStageTimeFrames = 60 * 60;

    this.marioOnYoshi = false;
    this.yoshiTongueTimer = 0;
    this.yoshiTongueCooldown = 0;
    this.stats.onYoshi = false;
    this.marioGrowthTimer = 0;
    this.marioShrinkTimer = 0;
    this.marioInvulnerableTimer = 0;
    this.isSpinJumping = false;
    this.spinJumpTimer = 0;
    this.screenShakeTimer = 0;
    this.screenShakeIntensity = 0;
    this.screenShakeOffsetX = 0;
    this.screenShakeOffsetY = 0;

    this.marioX = 24;
    this.marioY = 13 * GameEngine.TILE_SIZE - this.getMarioHeight();
    this.marioVx = 0;
    this.marioVy = 0;
    this.marioGrounded = true;
    this.marioState = 'idle';
    this.marioFacing = 'right';
    this.marioStarTimer = 0;
    this.camera.snapTo(0, width * GameEngine.TILE_SIZE);
    this.cameraX = 0;

    this.stats.world = 'BONUS';
    this.stats.time = 60;
    this.stats.isBonusStage = true;
    this.stats.bonusBlocksRemaining = bonusBlocks.length;
    this.stats.bonusLivesWon = 0;
    this.stats.goalPointsWallet = this.goalPointsWallet;

    this.sound.playPowerUpEat();
    this.startLevelMusic(bonusLevel.theme);
    this.particleSystem.emitScoreText('BONUS! BATA OS 9 BLOCOS!', 16, 48, {
      maxLife: 80,
      vy: -0.35,
      color: '#fce078',
    });
  }

  public resolveBonusStageBlock(tx: number, ty: number, block?: BlockTile): boolean {
    if (!this.isBonusStageActive || this.bonusStageFinishDelay > 0) {
      return false;
    }
    const targetBlock = block ?? this.level.tiles[ty]?.[tx];
    const entry = this.bonusStageBlocks.find(b => b.tx === tx && b.ty === ty);
    if (!targetBlock || !entry || entry.resolved) {
      return false;
    }

    const activeFaces = this.getActiveBonusFaces();
    const chosen = activeFaces[entry.faceIndex % activeFaces.length];
    entry.resolved = true;
    entry.result = chosen;

    targetBlock.type = 'question_empty';
    targetBlock.content = 'none';

    if (chosen === '1up') {
      this.bonusStageLivesWon++;
      if (this.isFiniteLivesEnforcedMode() || (!this.infiniteLives && !this.isEditorImmortality)) {
        this.awardLives(1);
      }
      this.sound.play1Up();
      this.addScore(1000, entry.x, entry.y, '+1 VIDA!');
      this.spawnPowerUpSparkles(entry.x, entry.y - 8);
    } else if (chosen === 'mushroom') {
      this.transitionMarioPower('super', entry.x, entry.y, 'SUPER!');
      this.spawnPowerUpSparkles(entry.x, entry.y - 8);
    } else if (chosen === 'flower') {
      this.transitionMarioPower('fire', entry.x, entry.y, 'FIRE!');
      this.spawnPowerUpSparkles(entry.x, entry.y - 8);
    } else if (chosen === 'feather') {
      this.transitionMarioPower('cape', entry.x, entry.y, 'PENA!');
      this.spawnPowerUpSparkles(entry.x, entry.y - 8);
    } else if (chosen === 'leaf') {
      this.transitionMarioPower('tanooki', entry.x, entry.y, 'TANOOKI!');
      this.spawnPowerUpSparkles(entry.x, entry.y - 8);
    } else if (chosen === 'femboy') {
      if (this.isFamilySafeMode) {
        this.transitionMarioPower('cape', entry.x, entry.y, 'PENA!');
      } else {
        this.transitionMarioPower('femboy', entry.x, entry.y, 'FEMBOY!');
      }
      this.spawnPowerUpSparkles(entry.x, entry.y - 8);
    }

    const remaining = this.bonusStageBlocks.filter(b => !b.resolved).length;
    this.stats.bonusBlocksRemaining = remaining;
    this.stats.bonusLivesWon = this.bonusStageLivesWon;

    if (remaining === 0) {
      this.bonusStageFinishDelay = 85;
      this.sound.playStageClear();
      const summaryLabel =
        this.bonusStageLivesWon > 0
          ? `BONUS FIM! +${this.bonusStageLivesWon} VIDAS`
          : 'BONUS FIM! POWER-UP!';
      this.particleSystem.emitScoreText(
        summaryLabel,
        24,
        36,
        { maxLife: 85, vy: -0.25, color: '#58f898' }
      );
    }

    return true;
  }

  public finishSmwBonusStage() {
    this.isBonusStageActive = false;
    this.pendingBonusStage = false;
    this.bonusStageFinishDelay = 0;
    this.bonusStageTimeFrames = 0;
    this.bonusStageIrisProgress = 1;
    this.stats.isBonusStage = false;
    this.stats.bonusBlocksRemaining = 0;
    this.marioGrowthTimer = 0;
    this.marioShrinkTimer = 0;
    this.isSpinJumping = false;
    this.spinJumpTimer = 0;
    this.marioVx = 0;
    this.marioVy = 0;
    this.isStageClear = true;
    this.marioState = 'castle_entered';
    this.resetStageDeathTracker();

    if (this.bonusReturnLevelMeta) {
      this.level.id = this.bonusReturnLevelMeta.id;
      this.level.name = this.bonusReturnLevelMeta.name;
      this.level.singleplayerWorld = this.bonusReturnLevelMeta.singleplayerWorld;
      this.level.singleplayerStage = this.bonusReturnLevelMeta.singleplayerStage;
      this.level.isFinalCastle = this.bonusReturnLevelMeta.isFinalCastle;
      this.level.smwNodeId = this.bonusReturnLevelMeta.smwNodeId;
      this.level.smwWorldName = this.bonusReturnLevelMeta.smwWorldName;
      this.level.endlessStage = this.bonusReturnLevelMeta.endlessStage;
      this.level.seed = this.bonusReturnLevelMeta.seed;
      this.level.isCustom = this.bonusReturnLevelMeta.isCustom;
      if (this.bonusReturnLevelMeta.onYoshi) {
        this.marioOnYoshi = true;
        this.stats.onYoshi = true;
      }
      this.bonusReturnLevelMeta = null;
    }

    this.handleStageClearReadyToAdvance();
  }

  public isEnemyNearStageEnd(enemyX: number, rangePx: number = 192): boolean {
    if (!this.level) return false;
    const T = GameEngine.TILE_SIZE;
    let hasMarker = false;

    if (this.level.flagX > 0 && this.level.flagX < 99000) {
      hasMarker = true;
      if (enemyX >= this.level.flagX - rangePx) return true;
    }

    if (this.level.castleX > 0 && this.level.castleX < 99000) {
      hasMarker = true;
      if (Math.abs(enemyX - this.level.castleX) <= rangePx) return true;
    }

    for (let ty = 0; ty < this.level.height; ty++) {
      const row = this.level.tiles[ty];
      if (!row) continue;
      for (let tx = 0; tx < this.level.width; tx++) {
        const type = row[tx]?.type;
        if (type === 'axe' || this.isAnySwitchTile(type)) {
          hasMarker = true;
          const markerX = tx * T;
          if (Math.abs(enemyX - markerX) <= rangePx) return true;
        }
      }
    }

    if (!hasMarker) {
      return enemyX >= this.level.width * T - rangePx;
    }
    return false;
  }

  public transformStageEndEnemiesToPoints(): { count: number; totalPoints: number } {
    const candidates = this.enemies
      .filter(
        e =>
          e.alive &&
          e.state !== 'flipped' &&
          e.state !== 'squashed' &&
          e.type !== 'bowser' &&
          this.isEnemyNearStageEnd(e.x)
      )
      .sort((a, b) => a.x - b.x);

    let totalPoints = 0;
    candidates.forEach((e, idx) => {
      const basePoints =
        e.type === 'hammer_bro' || e.type === 'dry_bones' || e.type === 'boo'
          ? 400
          : e.type === 'red_koopa' ||
            e.type === 'paratroopa' ||
            e.type === 'blooper' ||
            e.type === 'fast_cheep'
          ? 300
          : 200;
      const multiplier = Math.min(8, idx + 2);
      const pts = basePoints * multiplier;

      e.alive = false;
      e.state = 'flipped';
      e.vx = 0;
      e.vy = -4.5;
      this.spawnEnemyDefeatParticles(e.x, e.y, e.type);
      this.spawnCoinParticles(e.x, e.y);
      this.addScore(pts, e.x, Math.max(36, e.y - 6), `${pts} (x${multiplier})`);
      totalPoints += pts;
    });

    if (candidates.length > 0) {
      this.hammerProjectiles = [];
      this.bossFireballs = [];
      this.magicProjectiles = [];
      this.sound.playCoin();
    }

    return { count: candidates.length, totalPoints };
  }

  private checkFlagpoleCollision() {
    if (
      this.isBonusStageActive ||
      this.isStageClear ||
      this.marioState === 'pole_slide' ||
      this.marioState === 'castle_walk' ||
      this.marioState === 'castle_entered' ||
      !this.hasGoalPointsPost()
    ) {
      return;
    }

    if (this.marioX >= this.level.flagX - 6 && this.marioX <= this.level.flagX + 24) {
      // Cross the SMW Points Goal Gate!
      this.marioStarTimer = 0;
      this.starComboCount = 0;
      this.isSpinJumping = false;
      this.spinJumpTimer = 0;
      this.marioVx = 0;
      this.marioVy = 0;
      this.marioState = 'castle_walk';
      this.marioFacing = 'right';

      const marioHeight = this.getMarioHeight();
      const marioCenterY = this.marioY + marioHeight * 0.5;
      const earnedGoalPts = this.computeGoalGatePoints(marioCenterY, this.goalTapeY, marioHeight);
      this.goalTapeCut = earnedGoalPts > 0;
      if (this.goalTapeCut) {
        this.particleSystem.emitCoinSparkles(this.level.flagX + 16, this.goalTapeY);
      }
      this.lastGoalGatePoints = earnedGoalPts;
      this.applyGoalPointsReward(earnedGoalPts, this.level.flagX, Math.max(40, this.marioY));
      this.transformStageEndEnemiesToPoints();
      this.enforceStageEndDebugLock(false);
      this.sound.playStageClear();
      this.onMultiplayerSyncNeeded?.();
    }
  }

  private finishStage() {
    if (this.marioState === 'castle_entered') return;
    this.releaseHeldObject(true);
    this.isStageClear = true;
    this.marioState = 'castle_entered';
    this.resetStageDeathTracker();
    this.stageClearTallyDelay = this.keyholeTransitionActive ? 34 : 40;
    this.stageClearDelayTimer = 0;
    this.timeCountTickCounter = 0;
    this.transformStageEndEnemiesToPoints();
    this.enforceStageEndDebugLock(false);
    if (!this.isBonusStageActive) {
      this.recordAchievementProgress('levels_completed', 1);
      if (this.stageElapsedMs < 60000) {
        this.recordAchievementProgress('level_clear_under_60s', 1);
      }
    }
    this.syncHighScore(true);
    if (!this.isBonusStageActive) {
      this.onStageClearTelemetry?.({
        stageId: this.level?.id || 'unknown',
        stageTitle: this.level?.name || this.stats.world || 'Fase',
        stageWidthTiles: Math.max(20, this.level?.width || 120),
        stageTimeLimitSec: this.stageStartTimeLimitSec || this.level?.timeLimit || 400,
        remainingTimeSec: Math.max(0, this.stats.time || 0),
        clearDurationSec: Math.max(0, Math.round((this.stageElapsedMs / 1000) * 100) / 100),
        scoreBefore: this.stageStartScore,
        scoreAfter: Math.max(0, this.stats.score || 0),
        usedDebugMode: Boolean(this.isCheatActive),
        isBonusOrCustom: Boolean(this.level?.isCustom || this.customLevelTemplate),
      });
    }
    this.onMultiplayerSyncNeeded?.();
  }

  private handleStageClearReadyToAdvance() {
    if (!this.localStageCleared) {
      this.localStageCleared = true;
      this.onMultiplayerSyncNeeded?.();
    }

    const now = Date.now();
    const activeRemotes = Array.from(this.remotePlayers.values()).filter(
      rp => now - rp.lastUpdated < 45000 && rp.lives > 0
    );

    if (!this.isMultiplayerConnected || activeRemotes.length === 0) {
      this.waitingForPlayersFinish = false;
      this.waitingPlayersNames = [];
      this.allPlayersClearedReady = false;
      this.advanceToNextLevel();
      return;
    }

    const isRemoteClearedThisLevel = (rp: RemotePlayerState) =>
      Boolean(rp.stageCleared) && (!rp.levelId || rp.levelId === this.level.id);

    const clearedRemotes = activeRemotes.filter(isRemoteClearedThisLevel);
    const pending = activeRemotes.filter(rp => !isRemoteClearedThisLevel(rp));

    // Notify local player immediately whenever a remote teammate arrives/finishes!
    const newlyArrivedNames: string[] = [];
    clearedRemotes.forEach(rp => {
      if (!this.notifiedArrivedPlayerIds.has(rp.id)) {
        this.notifiedArrivedPlayerIds.add(rp.id);
        newlyArrivedNames.push(rp.name || (rp.character === 'wazzima' ? 'WazzimaGiygg' : 'Mario'));
      }
    });
    if (newlyArrivedNames.length > 0) {
      this.stageArrivalNotice = `${newlyArrivedNames.join(', ')} chegou ao final da fase!`;
      this.sound.playPowerUpEat();
    }

    if (pending.length > 0) {
      this.waitingForPlayersFinish = true;
      this.allPlayersClearedReady = false;
      this.waitingPlayersNames = pending.map(rp => {
        const name = rp.name || (rp.character === 'wazzima' ? 'WazzimaGiygg' : 'Mario');
        if (rp.state === 'pole_slide' || rp.state === 'castle_walk' || rp.state === 'castle_entered') {
          return `${name} (entrando no castelo)`;
        }
        return name;
      });
      this.allPlayersClearedCountdown = 0;
      return;
    }

    // All active teammates have finished this exact stage!
    this.waitingForPlayersFinish = false;
    this.waitingPlayersNames = [];
    this.allPlayersClearedReady = true;

    // In Firebase mode, only the host drives the room level transition so everyone receives the exact same seed.
    if (this.isMultiplayerFirebase && !this.isMultiplayerHost) {
      return;
    }

    // In WebSocket mode, designate the player with lexicographically smallest ID as level coordinator.
    if (!this.isMultiplayerFirebase) {
      const isWsCoordinator = activeRemotes.every(rp => this.localPlayerId <= rp.id);
      if (!isWsCoordinator) {
        return;
      }
    }

    if (this.allPlayersClearedCountdown <= 0) {
      this.allPlayersClearedCountdown = 110; // ~1.8s so both players clearly see the arrival notice
      return;
    }

    this.allPlayersClearedCountdown--;
    if (this.allPlayersClearedCountdown <= 0) {
      this.advanceToNextLevel();
    }
  }

  public evaluateMultiplayerMatchEnd() {
    if (!this.isMultiplayerConnected || this.remotePlayers.size === 0 || this.isMultiplayerMatchOver) {
      return;
    }

    const now = Date.now();
    const recentRemotes = Array.from(this.remotePlayers.values()).filter(
      rp => now - rp.lastUpdated < 25000
    );
    if (recentRemotes.length === 0) return;

    const localDisplayName =
      this.localPlayerName || (this.playerCharacter === 'wazzima' ? 'WazzimaGiygg' : 'Mario');

    const localZero = this.stats.lives <= 0;
    const zeroRemotes = recentRemotes.filter(rp => rp.lives <= 0);
    if (!localZero && zeroRemotes.length === 0) {
      return;
    }

    const loserNames: string[] = [];
    if (localZero) loserNames.push(localDisplayName);
    zeroRemotes.forEach(rp => {
      loserNames.push(rp.name || (rp.character === 'wazzima' ? 'WazzimaGiygg' : 'Mario'));
    });

    const standings: MultiplayerMatchPlayerStanding[] = [
      {
        id: this.localPlayerId,
        name: localDisplayName,
        photoUrl: this.localPlayerPhotoUrl,
        character: this.playerCharacter,
        score: this.stats.score,
        coins: this.stats.coins,
        lives: Math.max(0, this.stats.lives),
        isLocal: true,
      },
      ...recentRemotes.map(rp => ({
        id: rp.id,
        name: rp.name || (rp.character === 'wazzima' ? 'WazzimaGiygg' : 'Mario'),
        photoUrl: rp.photoUrl,
        character: rp.character,
        score: rp.score,
        coins: rp.coins,
        lives: Math.max(0, rp.lives),
        isLocal: false,
      })),
    ];

    standings.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.lives !== a.lives) return b.lives - a.lives;
      return b.coins - a.coins;
    });

    const isTie = standings.length >= 2 && standings[0].score === standings[1].score;
    const winner = standings[0];

    this.multiplayerMatchResult = {
      loserNames,
      isTie,
      winner,
      standings,
    };
    this.syncHighScore(true);
    this.persistRunScoreToRanking();
    this.isMultiplayerMatchOver = true;
    this.waitingForPlayersFinish = false;
    this.sound.stopMusic();
    if (winner.isLocal) {
      this.sound.playStageClear();
    } else {
      this.sound.playGameOver();
    }
  }

  public startEndingCredits(source: 'singleplayer' | 'smw_world_map' | 'dev_preview') {
    if (source !== 'dev_preview') {
      this.isStageClear = false;
      this.isCampaignVictory = false;
    }
    this.bonusStageIrisProgress = 0;
    this.isEndingCreditsActive = true;
    this.endingCreditsSource = source;
    if (source !== 'dev_preview') {
      this.syncHighScore(true);
      this.persistRunScoreToRanking();
    }
    this.sound.setMusicPaused(false);
    this.sound.stopMusic();
    this.sound.playMusic('credits');
  }

  public getCreditsPlaybackState(): CreditsPlaybackState {
    return this.sound.getCreditsPlaybackState();
  }

  public finishEndingCredits() {
    if (!this.isEndingCreditsActive) return;
    const source = this.endingCreditsSource;
    this.isEndingCreditsActive = false;
    this.endingCreditsSource = null;
    this.sound.stopMusic();
    if (source === 'singleplayer') {
      this.isCampaignVictory = true;
      this.sound.playStageClear();
    } else if (source === 'smw_world_map') {
      this.returnToSmwOverworldState();
    } else if (source === 'dev_preview') {
      if (this.isGameStarted && !this.isGameOver && !this.isStageClear && !this.isCampaignVictory) {
        if (this.marioStarTimer > 0) {
          this.sound.playMusic('starman');
        } else {
          this.startLevelMusic(this.level.theme);
        }
        if (this.isPaused) {
          this.sound.setMusicPaused(true);
        }
      }
    }
  }

  public advanceToNextLevel() {
    if (this.gameMode === 'smw_world_map') {
      const clearedNodeId = this.getActiveSmwNodeId();
      if (clearedNodeId) {
        const wasSecretExit = this.lastClearWasSecretExit;
        const isFinalPrincessCastle = Boolean(
          this.level.isFinalCastle || clearedNodeId === 'w7-5-castelo'
        );
        this.lastClearWasSecretExit = false;
        this.isStageClear = false;
        this.localStageCleared = false;
        this.waitingForPlayersFinish = false;
        this.waitingPlayersNames = [];
        this.allPlayersClearedReady = false;
        this.allPlayersClearedCountdown = 0;
        this.stageClearDelayTimer = 0;
        this.stageClearTallyDelay = 0;
        this.smwCastleEntryActive = false;
        this.smwCastleEntryTimer = 0;
        this.bonusStageIrisProgress = 0;
        this.keyholeClearTimer = 0;
        this.keyholeTransitionActive = false;
        this.keyholeTotalTimer = 0;
        this.marioState = 'idle';
        this.marioVx = 0;
        this.marioVy = 0;
        this.isGameStarted = false;
        this.resetStageDeathTracker();
        this.resetControls();
        this.syncHighScore(true);
        this.persistRunScoreToRanking();
        this.sound.stopMusic();
        if (isFinalPrincessCastle) {
          this.isEndingCreditsActive = true;
          this.endingCreditsSource = 'smw_world_map';
          this.sound.playMusic('credits');
        }
        this.onSmwStageCompleted?.(clearedNodeId, { secretExit: wasSecretExit });
        return;
      }
    }
    const isCustomStageOrSubArea = Boolean(
      this.level.isCustom || this.customSubAreaOrigin || this.customLevelTemplate
    );
    if (isCustomStageOrSubArea && this.customCampaignLevels.length > 0) {
      this.customSubAreaOrigin = null;
      const nextIndex = this.customCampaignIndex + 1;
      if (nextIndex < this.customCampaignLevels.length) {
        this.customCampaignIndex = nextIndex;
        const nextStage = cloneLevelData(this.customCampaignLevels[nextIndex]);
        nextStage.isCustom = true;
        if (!nextStage.biomeLabel || nextStage.biomeLabel === 'FASE DO JOGADOR') {
          nextStage.biomeLabel = nextStage.name || `FASE ${nextIndex + 1}`;
        }
        this.customLevelTemplate = cloneLevelData(nextStage);
        this.loadLevel(nextStage, true, false);
        return;
      }
      this.isCampaignVictory = true;
      this.isStageClear = false;
      this.bonusStageIrisProgress = 0;
      this.sound.stopMusic();
      this.sound.playStageClear();
      return;
    }
    if (isCustomStageOrSubArea && this.gameMode === 'community') {
      this.customSubAreaOrigin = null;
      const completedId = this.communityLevelId;
      this.isCampaignVictory = true;
      this.isStageClear = false;
      this.bonusStageIrisProgress = 0;
      this.syncHighScore(true);
      this.sound.stopMusic();
      this.sound.playStageClear();
      if (completedId) {
        this.onCommunityStageCompleted?.(completedId);
      }
      return;
    }
    if (isCustomStageOrSubArea && this.customLevelTemplate) {
      this.customSubAreaOrigin = null;
      this.loadLevel(cloneLevelData(this.customLevelTemplate), true, false);
      return;
    }
    if (this.level.isFinalCastle) {
      this.startEndingCredits('singleplayer');
      return;
    }
    if (
      this.gameMode === 'singleplayer' &&
      this.level.singleplayerWorld !== undefined &&
      this.level.singleplayerStage !== undefined
    ) {
      const currW = this.level.singleplayerWorld;
      const currS = this.level.singleplayerStage;
      const campaignSeed =
        this.singleplayerSeed > 0 ? this.singleplayerSeed : generateUniqueRunSeed();
      this.singleplayerSeed = campaignSeed;
      if (currS < SINGLEPLAYER_STAGES_PER_WORLD) {
        this.loadLevel(
          createSingleplayerLevel(currW, currS + 1, { seedOverride: campaignSeed }),
          true,
          false
        );
      } else if (currW < SINGLEPLAYER_WORLD_COUNT) {
        this.loadLevel(
          createSingleplayerLevel(currW + 1, 1, { seedOverride: campaignSeed }),
          true,
          false
        );
      } else {
        this.startEndingCredits('singleplayer');
      }
      return;
    }
    if (this.level.id === 'world-1-1') {
      this.loadLevel(createWorld1_2(), true, false);
    } else if (this.level.id === 'world-1-2') {
      this.loadLevel(createWorld2_2(), true, false);
    } else if (this.level.id === 'world-2-2') {
      this.loadLevel(createWorldGhostHouse(), true, false);
    } else if (this.level.id === 'world-ghost') {
      this.loadLevel(createWorld1_4(), true, false);
    } else if (this.level.id === 'world-1-4') {
      // After beating Castle 1-4, continue infinitely through Cycle 2+ (5-biome seeded cycle)
      const seed = this.endlessSeed > 0 ? this.endlessSeed : generateUniqueRunSeed();
      this.endlessSeed = seed;
      this.loadLevel(createEndlessLevel(seed, 6), true, false);
    } else {
      const nextStage = (this.endlessStage || 0) + 1;
      const seed =
        this.endlessSeed > 0
          ? this.endlessSeed
          : normalizeEndlessSeed(this.level.seed ?? generateUniqueRunSeed());
      this.endlessSeed = seed;
      this.loadLevel(createEndlessLevel(seed, nextStage), true, false);
    }
  }

  private computeStageDeathKey(level: LevelData): string {
    const baseId = level.smwNodeId || level.hexId || level.id || level.name || 'stage';
    const endlessPart = level.endlessStage ? `:endless_${level.endlessStage}` : '';
    return `${this.gameMode}:${baseId}${endlessPart}`;
  }

  public shouldSuggestEasyMode(): boolean {
    if (this.difficulty !== 'normal' && this.difficulty !== 'hard') return false;
    if (this.stageDeaths <= 6) return false;
    if (this.isMultiplayerMatchOver || this.isEndingCreditsActive || this.isCampaignVictory) return false;
    if (
      this.easyModeSuggestionDismissedForKey &&
      this.easyModeSuggestionDismissedForKey === this.stageDeathsKey
    ) {
      return false;
    }
    return true;
  }

  public acceptEasyModeSuggestion(): void {
    this.setDifficulty('easy');
    this.isEasyModeSuggestionActive = false;
    this.stats.suggestEasyMode = false;
    this.stats.time = Math.max(this.stats.time, (this.level?.timeLimit || 400) + 80);
  }

  public dismissEasyModeSuggestion(): void {
    if (this.stageDeathsKey) {
      this.easyModeSuggestionDismissedForKey = this.stageDeathsKey;
    }
    this.isEasyModeSuggestionActive = false;
    this.stats.suggestEasyMode = false;
  }

  public resetStageDeathTracker(nextKey?: string): void {
    this.stageDeaths = 0;
    this.stageDeathsKey = nextKey ?? '';
    this.easyModeSuggestionDismissedForKey = '';
    this.isEasyModeSuggestionActive = false;
    this.stats.stageDeaths = 0;
    this.stats.suggestEasyMode = false;
  }

  private clearSavedStageCheckpoint(): void {
    this.savedStageCheckpoint = null;
  }

  private persistActiveCheckpointForStage(level: LevelData | null = this.level): void {
    if (!level || !this.activeCheckpoint) return;
    if (this.gameMode === 'smw_world_map' && this.smwStageTemplate) {
      const sameMapId =
        Boolean(level.hexId && this.smwStageTemplate.hexId)
          ? level.hexId === this.smwStageTemplate.hexId
          : level.id === this.smwStageTemplate.id;
      if (!sameMapId) return;
    }
    const stageKey = this.computeStageDeathKey(level);
    this.savedStageCheckpoint = {
      stageKey,
      point: { ...this.activeCheckpoint },
      activatedIndices: Array.from(this.activatedCheckpointIndices),
    };
  }

  public setDifficulty(diff: GameDifficulty) {
    this.difficulty = diff;
    this.stats.difficulty = diff;
    if (diff === 'easy') {
      this.isEasyModeSuggestionActive = false;
      this.stats.suggestEasyMode = false;
      this.stats.lives = Math.max(this.stats.lives, 5);
      if (this.marioPower === 'small') {
        this.marioPower = 'super';
      }
    } else if (diff === 'hard') {
      this.stats.lives = Math.min(this.stats.lives, 1);
    }
  }

  public restartMultiplayerMatch(targetLevel?: LevelData, notifyNetwork: boolean = true) {
    this.customCampaignLevels = [];
    this.customCampaignIndex = 0;
    this.smwActiveNodeId = null;
    this.smwActiveWorldName = null;
    this.isMultiplayerMatchOver = false;
    this.multiplayerMatchResult = null;
    this.localStageCleared = false;
    this.waitingForPlayersFinish = false;
    this.waitingPlayersNames = [];
    this.stageArrivalNotice = '';
    this.allPlayersClearedReady = false;
    this.allPlayersClearedCountdown = 0;
    this.notifiedArrivedPlayerIds.clear();

    this.clearSavedStageCheckpoint();
    this.activeCheckpoint = null;
    this.activatedCheckpointIndices.clear();

    const initialLives = this.difficulty === 'easy' ? 5 : this.difficulty === 'hard' ? 1 : 3;
    const initialTime = this.difficulty === 'easy' ? 500 : this.difficulty === 'hard' ? 300 : 400;
    const topScore = getTopScore();
    this.currentRunId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.runInitialHighScore = topScore;
    this.isNewHighScore = false;
    this.hasTriggeredNewRecordBanner = false;
    this.lastSavedRank = null;

    this.goalPointsWallet = 0;
    this.pendingBonusStage = false;
    this.isBonusStageActive = false;
    this.stats = {
      score: 0,
      coins: 0,
      world: '1-1',
      time: initialTime,
      lives:
        this.infiniteLives && !this.isFiniteLivesEnforcedMode(targetLevel)
          ? 99
          : initialLives,
      highScore: topScore,
      difficulty: this.difficulty,
      isNewHighScore: false,
      goalPointsWallet: 0,
      isBonusStage: false,
      bonusBlocksRemaining: 0,
      bonusLivesWon: 0,
    };

    this.isGameStarted = true;
    this.endlessStage = targetLevel?.endlessStage || 0;
    this.marioPower = this.difficulty === 'easy' ? 'super' : 'small';
    this.marioStarTimer = 0;
    this.loadLevel(targetLevel || createWorld1_1(), true, false, notifyNetwork);
    this.onMultiplayerSyncNeeded?.();
  }

  public setEditorImmortality(enabled: boolean) {
    if (this.isFiniteLivesEnforcedMode()) {
      this.isEditorImmortality = false;
      this.infiniteLives = false;
      if (this.stats.lives >= 99) {
        this.stats.lives = this.getInitialDifficultyLives();
      }
      return;
    }
    this.isEditorImmortality = enabled;
    this.infiniteLives = this.isCheatActive || enabled;
    if (enabled) {
      this.stats.lives = 99;
    } else if (!this.isCheatActive) {
      this.stats.lives = this.getInitialDifficultyLives();
    }
  }

  public playCustomLevel(
    customLevel: LevelData,
    immortality: boolean = false,
    entryOverrides?: Partial<StageEntryContext>
  ) {
    this.customSubAreaOrigin = null;
    this.customCampaignLevels = [];
    this.customCampaignIndex = 0;
    this.communityLevelId = null;
    this.communityLevelAuthor = null;
    this.smwActiveNodeId = null;
    this.smwActiveWorldName = null;
    this.gameMode = 'classic';
    this.smwCastleEntryActive = false;
    this.smwCastleEntryTimer = 0;
    this.smwCastleBannerProgress = 0;
    this.smwCastleIrisProgress = 0;
    this.keyholeClearTimer = 0;
    this.keyholeTransitionActive = false;
    this.keyholeTotalTimer = 0;
    this.isIllegalInstructionBug = false;
    this.illegalInstructionTimer = 0;
    this.marioGrowthTimer = 0;
    this.marioShrinkTimer = 0;
    this.marioFireThrowTimer = 0;

    this.isMultiplayerMatchOver = false;
    this.multiplayerMatchResult = null;
    this.localStageCleared = false;
    this.waitingForPlayersFinish = false;
    this.waitingPlayersNames = [];
    this.stageArrivalNotice = '';
    this.allPlayersClearedReady = false;
    this.allPlayersClearedCountdown = 0;
    this.notifiedArrivedPlayerIds.clear();
    this.clearSavedStageCheckpoint();
    this.activeCheckpoint = null;
    this.activatedCheckpointIndices.clear();

    this.isEditorImmortality = immortality;
    this.infiniteLives = this.isCheatActive || immortality;

    const initialLives = this.difficulty === 'easy' ? 5 : this.difficulty === 'hard' ? 1 : 3;
    const topScore = getTopScore();
    this.currentRunId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.runInitialHighScore = topScore;
    this.isNewHighScore = false;
    this.hasTriggeredNewRecordBanner = false;
    this.lastSavedRank = null;

    this.goalPointsWallet = 0;
    this.pendingBonusStage = false;
    this.isBonusStageActive = false;
    this.reservePowerUp = null;
    this.stats = {
      score: 0,
      coins: entryOverrides?.coins ?? 0,
      world: customLevel.name || 'CUSTOM',
      time: customLevel.timeLimit || 400,
      lives: this.infiniteLives ? 99 : initialLives,
      highScore: topScore,
      difficulty: this.difficulty,
      isNewHighScore: false,
      goalPointsWallet: 0,
      isBonusStage: false,
      bonusBlocksRemaining: 0,
      bonusLivesWon: 0,
      reservePowerUp: null,
      wCoinsCollected: 0,
      wCoinsTotal: 0,
    };

    this.isCampaignVictory = false;
    this.isEndingCreditsActive = false;
    this.endingCreditsSource = null;
    this.isGameOver = false;
    this.isStageClear = false;
    this.isPaused = false;
    this.isGameStarted = true;
    this.endlessStage = 0;
    this.marioPower = entryOverrides?.power ?? (this.difficulty === 'easy' ? 'super' : 'small');
    this.marioOnYoshi = entryOverrides?.onYoshi ?? false;
    if (entryOverrides?.yellowSwitchUnlocked !== undefined) {
      this.yellowSwitchUnlocked = entryOverrides.yellowSwitchUnlocked;
    }
    this.marioStarTimer = 0;
    const sanitized = sanitizeCustomLevelEntities(customLevel).level;
    const prepared: LevelData = { ...sanitized, isCustom: true };
    this.loadLevel(prepared, true, false);
  }

  public playCommunityLevel(
    customLevel: LevelData,
    meta: { docId: string; authorName: string }
  ) {
    this.playCustomLevel(customLevel, false);
    this.gameMode = 'community';
    this.communityLevelId = meta.docId;
    this.communityLevelAuthor = meta.authorName;
  }

  public startCustomCampaign(levels: LevelData[], immortality: boolean = false) {
    if (!levels || levels.length === 0) return;

    const preparedLevels: LevelData[] = levels.map((lvl, idx) => {
      const sanitized = sanitizeCustomLevelEntities(lvl).level;
      return {
        ...cloneLevelData(sanitized),
        isCustom: true,
        biomeLabel: sanitized.name || `FASE ${idx + 1}`,
      };
    });

    this.customSubAreaOrigin = null;
    this.customCampaignLevels = preparedLevels;
    this.customCampaignIndex = 0;
    this.smwActiveNodeId = null;
    this.smwActiveWorldName = null;
    this.gameMode = 'classic';
    this.smwCastleEntryActive = false;
    this.smwCastleEntryTimer = 0;
    this.smwCastleBannerProgress = 0;
    this.smwCastleIrisProgress = 0;
    this.keyholeClearTimer = 0;
    this.keyholeTransitionActive = false;
    this.keyholeTotalTimer = 0;
    this.isIllegalInstructionBug = false;
    this.illegalInstructionTimer = 0;
    this.marioGrowthTimer = 0;
    this.marioShrinkTimer = 0;
    this.marioFireThrowTimer = 0;

    this.isMultiplayerMatchOver = false;
    this.multiplayerMatchResult = null;
    this.localStageCleared = false;
    this.waitingForPlayersFinish = false;
    this.waitingPlayersNames = [];
    this.stageArrivalNotice = '';
    this.allPlayersClearedReady = false;
    this.allPlayersClearedCountdown = 0;
    this.notifiedArrivedPlayerIds.clear();
    this.clearSavedStageCheckpoint();
    this.activeCheckpoint = null;
    this.activatedCheckpointIndices.clear();

    this.isEditorImmortality = immortality;
    this.infiniteLives = this.isCheatActive || immortality;

    const initialLives = this.difficulty === 'easy' ? 5 : this.difficulty === 'hard' ? 1 : 3;
    const topScore = getTopScore();
    this.currentRunId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.runInitialHighScore = topScore;
    this.isNewHighScore = false;
    this.hasTriggeredNewRecordBanner = false;
    this.lastSavedRank = null;

    this.goalPointsWallet = 0;
    this.pendingBonusStage = false;
    this.isBonusStageActive = false;
    this.reservePowerUp = null;
    const firstLevel = cloneLevelData(preparedLevels[0]);
    this.stats = {
      score: 0,
      coins: 0,
      world: `1/${preparedLevels.length}`,
      time: firstLevel.timeLimit || 400,
      lives: this.infiniteLives ? 99 : initialLives,
      highScore: topScore,
      difficulty: this.difficulty,
      isNewHighScore: false,
      goalPointsWallet: 0,
      isBonusStage: false,
      bonusBlocksRemaining: 0,
      bonusLivesWon: 0,
      reservePowerUp: null,
      wCoinsCollected: 0,
      wCoinsTotal: 0,
    };

    this.isCampaignVictory = false;
    this.isEndingCreditsActive = false;
    this.endingCreditsSource = null;
    this.isGameOver = false;
    this.isStageClear = false;
    this.isPaused = false;
    this.isGameStarted = true;
    this.endlessStage = 0;
    this.marioPower = this.difficulty === 'easy' ? 'super' : 'small';
    this.marioStarTimer = 0;
    this.loadLevel(firstLevel, true, false);
  }

  public isPlayingCustomCampaign(): boolean {
    return this.customCampaignLevels.length > 0;
  }

  public getCustomCampaignProgress(): { index: number; total: number } | null {
    if (this.customCampaignLevels.length === 0) return null;
    return {
      index: this.customCampaignIndex,
      total: this.customCampaignLevels.length,
    };
  }

  public startSingleplayerCampaign(
    world: number = 1,
    stage: number = 1,
    seedInput?: number | string
  ) {
    this.customCampaignLevels = [];
    this.customCampaignIndex = 0;
    this.communityLevelId = null;
    this.communityLevelAuthor = null;
    this.smwActiveNodeId = null;
    this.smwActiveWorldName = null;
    this.gameMode = 'singleplayer';
    this.singleplayerWorld = Math.max(1, Math.min(SINGLEPLAYER_WORLD_COUNT, Math.floor(world)));
    this.singleplayerStage = Math.max(1, Math.min(SINGLEPLAYER_STAGES_PER_WORLD, Math.floor(stage)));
    this.singleplayerSeed =
      seedInput !== undefined ? normalizeEndlessSeed(seedInput) : generateUniqueRunSeed();
    this.isCampaignVictory = false;
    this.isEndingCreditsActive = false;
    this.endingCreditsSource = null;

    this.isEditorImmortality = false;
    this.infiniteLives = false;

    this.isMultiplayerMatchOver = false;
    this.multiplayerMatchResult = null;
    this.localStageCleared = false;
    this.waitingForPlayersFinish = false;
    this.waitingPlayersNames = [];
    this.stageArrivalNotice = '';
    this.allPlayersClearedReady = false;
    this.allPlayersClearedCountdown = 0;
    this.notifiedArrivedPlayerIds.clear();

    this.clearSavedStageCheckpoint();
    this.activeCheckpoint = null;
    this.activatedCheckpointIndices.clear();

    const initialLives = this.getInitialDifficultyLives();
    const topScore = getTopScore();
    this.currentRunId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.runInitialHighScore = topScore;
    this.isNewHighScore = false;
    this.hasTriggeredNewRecordBanner = false;
    this.lastSavedRank = null;

    this.goalPointsWallet = 0;
    this.pendingBonusStage = false;
    this.isBonusStageActive = false;
    this.reservePowerUp = null;
    const firstLevel = createSingleplayerLevel(this.singleplayerWorld, this.singleplayerStage, {
      seedOverride: this.singleplayerSeed,
    });
    this.stats = {
      score: 0,
      coins: 0,
      world: firstLevel.name,
      time: firstLevel.timeLimit,
      lives: initialLives,
      highScore: topScore,
      difficulty: this.difficulty,
      isNewHighScore: false,
      goalPointsWallet: 0,
      isBonusStage: false,
      bonusBlocksRemaining: 0,
      bonusLivesWon: 0,
      reservePowerUp: null,
      wCoinsCollected: 0,
      wCoinsTotal: 0,
      endlessSeed: this.singleplayerSeed,
      endlessSeedCode: formatEndlessSeed(this.singleplayerSeed),
      endlessBiome: firstLevel.biomeLabel,
    };

    this.isPaused = false;
    this.isGameStarted = true;
    this.endlessStage = 0;
    this.marioPower = this.difficulty === 'easy' ? 'super' : 'small';
    this.marioStarTimer = 0;
    this.loadLevel(firstLevel, true, false);
  }

  public startSmwStage(level: LevelData, resetSession: boolean = false) {
    this.customCampaignLevels = [];
    this.customCampaignIndex = 0;
    this.gameMode = 'smw_world_map';
    this.smwStageTemplate = cloneLevelData(level);
    this.smwActiveNodeId = level.smwNodeId ?? null;
    this.smwActiveWorldName = level.smwWorldName ?? null;
    this.isCampaignVictory = false;
    this.isEndingCreditsActive = false;
    this.endingCreditsSource = null;
    this.isEditorImmortality = false;
    this.infiniteLives = this.isCheatActive;

    this.isMultiplayerMatchOver = false;
    this.multiplayerMatchResult = null;
    this.localStageCleared = false;
    this.waitingForPlayersFinish = false;
    this.waitingPlayersNames = [];
    this.stageArrivalNotice = '';
    this.allPlayersClearedReady = false;
    this.allPlayersClearedCountdown = 0;
    this.notifiedArrivedPlayerIds.clear();

    const nextStageKey = this.computeStageDeathKey(level);
    const shouldRestoreCheckpoint =
      !resetSession &&
      !this.isGameOver &&
      this.stats.lives > 0 &&
      this.savedStageCheckpoint !== null &&
      this.savedStageCheckpoint.stageKey === nextStageKey;

    if (shouldRestoreCheckpoint && this.savedStageCheckpoint) {
      this.activeCheckpoint = { ...this.savedStageCheckpoint.point };
      this.activatedCheckpointIndices = new Set(this.savedStageCheckpoint.activatedIndices);
    } else {
      this.clearSavedStageCheckpoint();
      this.activeCheckpoint = null;
      this.activatedCheckpointIndices.clear();
    }

    const initialLives = this.difficulty === 'easy' ? 5 : this.difficulty === 'hard' ? 1 : 3;
    const topScore = getTopScore();
    if (resetSession || !this.currentRunId || this.isGameOver || this.stats.lives <= 0) {
      this.currentRunId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      this.runInitialHighScore = topScore;
      this.isNewHighScore = false;
      this.hasTriggeredNewRecordBanner = false;
      this.lastSavedRank = null;
      if (resetSession) {
        this.goalPointsWallet = 0;
        this.onSmwGoalWalletChanged?.(0);
        this.reservePowerUp = null;
      }
      this.pendingBonusStage = false;
      this.isBonusStageActive = false;
      this.stats = {
        score: 0,
        coins: 0,
        world: level.name,
        time: level.timeLimit,
        lives: this.infiniteLives ? 99 : initialLives,
        highScore: topScore,
        difficulty: this.difficulty,
        isNewHighScore: false,
        goalPointsWallet: this.goalPointsWallet,
        isBonusStage: false,
        bonusBlocksRemaining: 0,
        bonusLivesWon: 0,
        reservePowerUp: this.reservePowerUp,
        wCoinsCollected: 0,
        wCoinsTotal: 0,
      };
      this.marioPower = this.difficulty === 'easy' ? 'super' : 'small';
    }

    this.isPaused = false;
    this.isGameStarted = true;
    this.isGameOver = false;
    this.endlessStage = 0;
    this.marioStarTimer = 0;
    this.resetControls();
    this.loadLevel(level, true, shouldRestoreCheckpoint);
  }

  public getActiveSmwNodeId(): string | null {
    if (this.gameMode === 'smw_world_map' && !this.isGameStarted) {
      return null;
    }
    return (
      this.level?.smwNodeId ??
      this.bonusReturnLevelMeta?.smwNodeId ??
      (this.gameMode === 'smw_world_map' ? this.smwActiveNodeId : null)
    );
  }

  public resetControls() {
    this.controls = {
      left: false,
      right: false,
      up: false,
      down: false,
      jump: false,
      run: false,
      spinJump: false,
      select: false,
      pause: false,
    };
    this.prevControls = { ...this.controls };
    this.jumpBufferFrames = 0;
    this.spinJumpBufferFrames = 0;
    this.coyoteFrames = 0;
    this.smartTvHoldBoostFrames = 0;
  }

  public returnToSmwOverworldState(options?: {
    preserveStageDeathTracker?: boolean;
    preserveCheckpoint?: boolean;
    resetRunTracking?: boolean;
  }) {
    if (options?.preserveCheckpoint) {
      this.persistActiveCheckpointForStage(this.level);
    } else {
      this.clearSavedStageCheckpoint();
    }
    this.gameMode = 'smw_world_map';
    this.smwStageTemplate = null;
    this.smwActiveNodeId = null;
    this.smwActiveWorldName = null;
    this.customSubAreaOrigin = null;
    this.activeCheckpoint = null;
    this.activatedCheckpointIndices.clear();
    this.warpTimer = 0;
    this.warpTarget = null;
    this.warpScreenFadeTimer = 0;
    this.pipeClipLipX = null;
    this.pipeClipLipY = null;
    this.heldCarryableId = null;
    this.heldShellEnemyId = null;
    this.isGameStarted = false;
    this.isPaused = false;
    this.isGameOver = false;
    this.isStageClear = false;
    if (!options?.preserveStageDeathTracker) {
      this.resetStageDeathTracker();
    }
    if (options?.resetRunTracking) {
      this.currentRunId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      this.runInitialHighScore = getTopScore();
      this.isNewHighScore = false;
      this.hasTriggeredNewRecordBanner = false;
      this.lastSavedRank = null;
    }
    this.localStageCleared = false;
    this.waitingForPlayersFinish = false;
    this.waitingPlayersNames = [];
    this.allPlayersClearedReady = false;
    this.allPlayersClearedCountdown = 0;
    this.stageClearDelayTimer = 0;
    this.stageClearTallyDelay = 0;
    this.smwCastleEntryActive = false;
    this.smwCastleEntryTimer = 0;
    this.smwCastleBannerProgress = 0;
    this.smwCastleIrisProgress = 0;
    this.keyholeClearTimer = 0;
    this.keyholeTransitionActive = false;
    this.keyholeTotalTimer = 0;
    this.pendingBonusStage = false;
    this.isBonusStageActive = false;
    this.bonusStageBlocks = [];
    this.bonusStageLivesWon = 0;
    this.bonusStageFinishDelay = 0;
    this.bonusStageIrisProgress = 0;
    this.bonusStageTimeFrames = 0;
    this.bonusReturnLevelMeta = null;
    this.stats.isBonusStage = false;
    this.stats.bonusBlocksRemaining = 0;
    this.stats.bonusLivesWon = 0;
    this.marioDeathTimer = 0;
    this.marioInvulnerableTimer = 0;
    this.marioStarTimer = 0;
    this.marioGrowthTimer = 0;
    this.marioShrinkTimer = 0;
    this.marioState = 'idle';
    this.marioVx = 0;
    this.marioVy = 0;
    this.resetControls();
  }

  public restartGame() {
    const activeSmwNodeId = this.getActiveSmwNodeId();
    if (this.gameMode === 'smw_world_map' && (this.isGameOver || this.stats.lives <= 0)) {
      this.customSubAreaOrigin = null;
      this.returnToSmwOverworldState({ resetRunTracking: true });
      if (this.onSmwGameOverRestartToSavedWorld) {
        this.onSmwGameOverRestartToSavedWorld();
      } else {
        const initialLives = this.getInitialDifficultyLives();
        this.stats.lives = this.infiniteLives ? 99 : initialLives;
        this.stats.score = 0;
        this.stats.coins = 0;
        this.marioPower = this.difficulty === 'easy' ? 'super' : 'small';
      }
      return;
    }
    if (this.gameMode === 'smw_world_map' && activeSmwNodeId) {
      this.customSubAreaOrigin = null;
      if (this.isWorldOnlineMode && this.onRequestWorldOnlineRestart) {
        this.onRequestWorldOnlineRestart();
        return;
      }
      const fallbackStage = this.smwStageTemplate
        ? cloneLevelData(this.smwStageTemplate)
        : createSmwWikiWorldStage(activeSmwNodeId);
      this.startSmwStage(fallbackStage, true);
      return;
    }

    const isCustomRestart = Boolean(
      this.level?.isCustom ||
        this.bonusReturnLevelMeta?.isCustom ||
        this.customSubAreaOrigin ||
        this.customLevelTemplate
    );
    this.customSubAreaOrigin = null;
    if (isCustomRestart && this.customCampaignLevels.length > 0) {
      this.startCustomCampaign(this.customCampaignLevels, this.isEditorImmortality);
      return;
    }
    if (isCustomRestart && this.gameMode === 'community' && this.customLevelTemplate && this.communityLevelId) {
      this.playCommunityLevel(this.customLevelTemplate, {
        docId: this.communityLevelId,
        authorName: this.communityLevelAuthor || 'Jogador',
      });
      return;
    }
    if (isCustomRestart && this.customLevelTemplate) {
      this.playCustomLevel(this.customLevelTemplate, this.isEditorImmortality);
      return;
    }

    if (this.gameMode === 'singleplayer') {
      this.startSingleplayerCampaign(1, 1);
      return;
    }
    this.endlessSeed = 0;

    this.isCampaignVictory = false;
    this.isEndingCreditsActive = false;
    this.endingCreditsSource = null;
    this.isEditorImmortality = false;
    this.infiniteLives = this.isCheatActive;

    this.isMultiplayerMatchOver = false;
    this.multiplayerMatchResult = null;
    this.localStageCleared = false;
    this.waitingForPlayersFinish = false;
    this.waitingPlayersNames = [];
    this.stageArrivalNotice = '';
    this.allPlayersClearedReady = false;
    this.allPlayersClearedCountdown = 0;
    this.notifiedArrivedPlayerIds.clear();

    this.clearSavedStageCheckpoint();
    this.activeCheckpoint = null;
    this.activatedCheckpointIndices.clear();

    const initialLives = this.difficulty === 'easy' ? 5 : this.difficulty === 'hard' ? 1 : 3;
    const initialTime = this.difficulty === 'easy' ? 500 : this.difficulty === 'hard' ? 300 : 400;
    const topScore = getTopScore();
    this.currentRunId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.runInitialHighScore = topScore;
    this.isNewHighScore = false;
    this.hasTriggeredNewRecordBanner = false;
    this.lastSavedRank = null;

    this.goalPointsWallet = 0;
    this.pendingBonusStage = false;
    this.isBonusStageActive = false;
    this.bonusStageBlocks = [];
    this.bonusStageLivesWon = 0;
    this.bonusStageFinishDelay = 0;
    this.bonusStageIrisProgress = 0;
    this.bonusStageTimeFrames = 0;
    this.bonusReturnLevelMeta = null;
    this.reservePowerUp = null;
    this.stats = {
      score: 0,
      coins: 0,
      world: '1-1',
      time: initialTime,
      lives: this.infiniteLives ? 99 : initialLives,
      highScore: topScore,
      difficulty: this.difficulty,
      isNewHighScore: false,
      goalPointsWallet: 0,
      isBonusStage: false,
      bonusBlocksRemaining: 0,
      bonusLivesWon: 0,
      reservePowerUp: null,
      wCoinsCollected: 0,
      wCoinsTotal: 0,
    };

    this.isPaused = false;
    this.isGameStarted = true;
    this.endlessStage = 0;
    this.marioPower = this.difficulty === 'easy' ? 'super' : 'small';
    this.marioStarTimer = 0;
    this.loadLevel(createWorld1_1(), true, false);
  }

  public exitToMainMenu() {
    this.customLevelTemplate = null;
    this.customSubAreaOrigin = null;
    this.customCampaignLevels = [];
    this.customCampaignIndex = 0;
    this.communityLevelId = null;
    this.communityLevelAuthor = null;
    this.smwActiveNodeId = null;
    this.smwActiveWorldName = null;
    this.gameMode = 'classic';
    this.goalPointsWallet = 0;
    this.pendingBonusStage = false;
    this.isBonusStageActive = false;
    this.bonusStageBlocks = [];
    this.bonusStageLivesWon = 0;
    this.bonusStageFinishDelay = 0;
    this.bonusStageIrisProgress = 0;
    this.bonusStageTimeFrames = 0;
    this.bonusReturnLevelMeta = null;
    this.stats.isBonusStage = false;
    this.stats.bonusBlocksRemaining = 0;
    this.stats.bonusLivesWon = 0;
    this.reservePowerUp = null;
    this.stats.reservePowerUp = null;
    this.isCampaignVictory = false;
    this.isEndingCreditsActive = false;
    this.endingCreditsSource = null;
    this.castleToodleActive = false;
    this.castlePrincessActive = false;
    this.isEditorImmortality = false;
    this.infiniteLives = this.isCheatActive;
    this.stats.lives = this.infiniteLives ? 99 : this.getInitialDifficultyLives();
    this.isIllegalInstructionBug = false;
    this.illegalInstructionTimer = 0;
    this.isDebugPlacementActive = false;
    this.isPaused = false;
    this.isGameStarted = false;
    this.isGameOver = false;
    this.isStageClear = false;
    this.resetStageDeathTracker();
    this.clearSavedStageCheckpoint();
    this.activeCheckpoint = null;
    this.activatedCheckpointIndices.clear();
    this.endlessStage = 0;
    this.marioPower = 'small';
    this.marioStarTimer = 0;
    this.marioState = 'idle';
    this.controls = {
      left: false,
      right: false,
      up: false,
      down: false,
      jump: false,
      run: false,
      pause: false,
    };
    this.loadLevel(createWorld1_1(), false, false, false);
    this.sound.stopMusic();
  }

  public togglePause() {
    this.isPaused = !this.isPaused;
    this.sound.playPause();
    this.sound.setMusicPaused(this.isPaused);
    if (this.isPaused) {
      this.controls = {
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        run: false,
        pause: false,
      };
    }
  }

  public restoreLevelMusicAfterSoundTest() {
    this.sound.stopSoundTest();
    if (
      !this.isGameStarted ||
      this.marioState === 'dead' ||
      this.isGameOver ||
      this.isStageClear
    ) {
      return;
    }
    if (this.isEndingCreditsActive) {
      this.sound.playMusic('credits');
    } else if (this.marioStarTimer > 0) {
      this.sound.playMusic('starman');
    } else {
      this.startLevelMusic(this.level.theme);
    }
    if (this.isPaused) {
      this.sound.setMusicPaused(true);
    }
  }

  // --- COLLISION UTILS ---
  private getMarioHeight(): number {
    if (this.marioPower === 'small') return 16;
    if (this.marioState === 'crouching') return 18;
    return 30;
  }

  public getMarioHitbox(): Rect {
    const isCrouching = this.marioPower !== 'small' && this.marioState === 'crouching';
    return {
      x: this.marioX + 2,
      y: isCrouching ? this.marioY + 12 : this.marioY,
      width: 12,
      height: isCrouching ? 18 : this.getMarioHeight(),
    };
  }

  private rectsIntersect(a: Rect, b: Rect): boolean {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  private isSolidTile(type: TileType): boolean {
    return (
      type === 'ground' ||
      type === 'brick' ||
      type === 'question' ||
      type === 'question_empty' ||
      type === 'hard_block' ||
      type === 'pipe_top_left' ||
      type === 'pipe_top_right' ||
      type === 'pipe_body_left' ||
      type === 'pipe_body_right' ||
      type === 'pipe_warp_top_left' ||
      type === 'pipe_warp_top_right' ||
      type === 'pipe_horiz_top' ||
      type === 'pipe_horiz_bottom' ||
      type === 'pipe_horiz_right_top' ||
      type === 'pipe_horiz_right_bottom' ||
      type === 'underground_ground' ||
      type === 'underground_brick' ||
      type === 'coral' ||
      type === 'sea_ground' ||
      type === 'bridge' ||
      type === 'castle_stone' ||
      type === 'ghost_floor' ||
      type === 'ghost_brick' ||
      type === 'grass_ground' ||
      type === 'dirt' ||
      type === 'sand_ground' ||
      type === 'sandstone_brick' ||
      type === 'snow_ground' ||
      type === 'ice_block' ||
      type === 'wood_plank' ||
      type === 'moss_stone' ||
      type === 'cloud_block' ||
      type === 'obsidian_brick' ||
      type === 'note_block' ||
      type === 'turn_block' ||
      type === 'message_block' ||
      this.isAnySwitchTile(type) ||
      type === 'bonus_block' ||
      (this.getExclamBlockColor(type) !== null &&
        this.isSwitchUnlocked(this.getExclamBlockColor(type)!))
    );
  }

  private isBlockTileSolid(tile: BlockTile | null | undefined): boolean {
    if (!tile) return false;
    if (tile.type === 'turn_block' && (tile.spinTimer ?? 0) > 0) {
      return false;
    }
    return this.isSolidTile(tile.type);
  }

  private getTilesIntersecting(rect: Rect): { tileX: number; tileY: number; tile: BlockTile }[] {
    const list: { tileX: number; tileY: number; tile: BlockTile }[] = [];
    const minTX = Math.floor(rect.x / GameEngine.TILE_SIZE);
    const maxTX = Math.floor((rect.x + rect.width - 0.01) / GameEngine.TILE_SIZE);
    const minTY = Math.floor(rect.y / GameEngine.TILE_SIZE);
    const maxTY = Math.floor((rect.y + rect.height - 0.01) / GameEngine.TILE_SIZE);

    for (let ty = minTY; ty <= maxTY; ty++) {
      if (ty < 0 || ty >= this.level.height) continue;
      for (let tx = minTX; tx <= maxTX; tx++) {
        if (tx < 0 || tx >= this.level.width) continue;
        const tile = this.level.tiles[ty][tx];
        if (tile && (!tile.invisible || tile.bumpOffset !== 0)) {
          list.push({ tileX: tx, tileY: ty, tile });
        }
      }
    }
    return list;
  }

  // --- RENDERING PIPELINE ---
  public render(ctx: CanvasRenderingContext2D) {
    const baseScale = GameEngine.getGraphicsQualityScale(this.graphicsQuality);
    const canvasRef = ctx.canvas;
    const renderScaleX =
      canvasRef && canvasRef.width > 0 ? canvasRef.width / GameEngine.NES_WIDTH : baseScale;
    const renderScaleY =
      canvasRef && canvasRef.height > 0 ? canvasRef.height / GameEngine.NES_HEIGHT : baseScale;
    const upscaleTier = resolveHdUpscaleTier(this.graphicsQuality, this.sharpHdContours);
    const restoreHdDraw = beginHdSpriteDrawScope(ctx, upscaleTier);

    ctx.save();
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(renderScaleX, 0, 0, renderScaleY, 0, 0);
    }
    try {
      this.renderScene(ctx, Math.max(renderScaleX, renderScaleY));
    } finally {
      ctx.restore();
      restoreHdDraw();
    }
  }

  private renderScene(ctx: CanvasRenderingContext2D, renderScale: number = 1) {
    const useSmoothCurves =
      this.sharpHdContours &&
      (this.graphicsQuality === 'ultrahd' ||
        (this.graphicsQuality === 'hd' && renderScale !== 4));
    ctx.imageSmoothingEnabled = useSmoothCurves;
    if (useSmoothCurves && 'imageSmoothingQuality' in ctx) {
      ctx.imageSmoothingQuality = 'high';
    }

    // 0. Intermission Screen (Classic NES World & Lives Card)
    if (this.intermissionTimer > 0) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);

      // Render the classic HUD at top
      this.renderInCanvasHUD(ctx);

      ctx.fillStyle = '#ffffff';
      ctx.font = '8px "Press Start 2P", monospace';
      ctx.textAlign = 'center';

      // WORLD 1-1
      ctx.fillText(`${tGame('WORLD')} ${this.stats.world}`, GameEngine.NES_WIDTH / 2, 90);
      if (this.level.biomeLabel) {
        ctx.fillStyle = '#fce078';
        ctx.font = '6px "Press Start 2P", monospace';
        ctx.fillText(tGame(this.level.biomeLabel), GameEngine.NES_WIDTH / 2, 106);
        ctx.font = '8px "Press Start 2P", monospace';
        ctx.fillStyle = '#ffffff';
      }

      // Mario Icon + x + Lives
      const iconX = GameEngine.NES_WIDTH / 2 - 24;
      const iconY = 118;
      ctx.drawImage(this.atlas.marioSmallIdle, iconX, iconY);
      ctx.fillText(`x  ${this.stats.lives}`, iconX + 36, iconY + 12);

      if (
        (this.level.endlessStage || this.level.singleplayerWorld !== undefined) &&
        this.level.seed !== undefined
      ) {
        ctx.fillStyle = '#58f898';
        ctx.font = '6px "Press Start 2P", monospace';
        ctx.fillText(`SEED: ${formatEndlessSeed(this.level.seed)}`, GameEngine.NES_WIDTH / 2, 152);
        ctx.font = '8px "Press Start 2P", monospace';
        ctx.fillStyle = '#ffffff';
      }

      if (this.activeEntryConditionNotices.length > 0) {
        ctx.fillStyle = '#f8a838';
        ctx.font = '5px "Press Start 2P", monospace';
        ctx.fillText(
          `${tGame('CONDICAO')}: ${this.activeEntryConditionNotices.slice(0, 2).map(n => tGame(n)).join(' + ')}`,
          GameEngine.NES_WIDTH / 2,
          174
        );
        ctx.font = '8px "Press Start 2P", monospace';
        ctx.fillStyle = '#ffffff';
      }

      ctx.textAlign = 'left';
      return;
    }

    if (this.isBonusStageActive) {
      this.renderBonusStage(ctx);
      return;
    }

    const camX = this.camera.renderX;

    // 1. Background Fill (Lunar Magic Sky Gradient + Split underwater/cavern vs open overworld sky)
    const getBgFillStyle = (bottomColor: string): string | CanvasGradient => {
      if (typeof ctx.createLinearGradient === 'function') {
        if (this.level.bgColorTop) {
          const grad = ctx.createLinearGradient(0, 0, 0, GameEngine.NES_HEIGHT);
          grad.addColorStop(0, this.level.bgColorTop);
          grad.addColorStop(1, bottomColor);
          return grad;
        }
        if (this.graphicsQuality !== 'classic' && this.sharpHdContours) {
          const grad = ctx.createLinearGradient(0, 0, 0, GameEngine.NES_HEIGHT);
          const theme = this.level.theme;
          if (theme === 'underwater') {
            grad.addColorStop(0, '#1060b8');
            grad.addColorStop(0.45, bottomColor || '#00489c');
            grad.addColorStop(1, '#041d46');
          } else if (theme === 'castle' || theme === 'volcano') {
            grad.addColorStop(0, '#07050c');
            grad.addColorStop(0.65, bottomColor || '#18080a');
            grad.addColorStop(1, '#36100a');
          } else if (theme === 'ghost_house') {
            grad.addColorStop(0, '#090614');
            grad.addColorStop(0.6, bottomColor || '#18102c');
            grad.addColorStop(1, '#26183e');
          } else if (theme === 'underground') {
            grad.addColorStop(0, '#050812');
            grad.addColorStop(0.7, bottomColor || '#0d1424');
            grad.addColorStop(1, '#162038');
          } else if (theme === 'desert') {
            grad.addColorStop(0, '#306ee8');
            grad.addColorStop(0.5, '#78aef8');
            grad.addColorStop(0.82, '#f8cc78');
            grad.addColorStop(1, '#fce4a6');
          } else if (theme === 'snow') {
            grad.addColorStop(0, '#2a62b8');
            grad.addColorStop(0.52, '#6ea8f0');
            grad.addColorStop(1, '#d4ecff');
          } else if (theme === 'sunset') {
            grad.addColorStop(0, '#2e1d5c');
            grad.addColorStop(0.45, '#b84258');
            grad.addColorStop(0.82, '#f49048');
            grad.addColorStop(1, '#fde08a');
          } else if (theme === 'night' || theme === 'star_world') {
            grad.addColorStop(0, '#060a22');
            grad.addColorStop(0.6, '#142052');
            grad.addColorStop(1, '#25397a');
          } else {
            // Classic bright sky upgraded to lush multi-stop daylight atmospheric gradient
            grad.addColorStop(0, '#2f6ee8');
            grad.addColorStop(0.46, bottomColor || '#5c94fc');
            grad.addColorStop(0.84, '#92c4ff');
            grad.addColorStop(1, '#c8e4ff');
          }
          return grad;
        }
      }
      return bottomColor;
    };

    if (this.hasExitedToDryFinish && this.level.dryFinishStartX !== undefined) {
      ctx.fillStyle = '#5c94fc';
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
    } else if (this.level.theme !== 'overworld' && this.level.dryFinishStartX !== undefined) {
      const splitScreenX = Math.round(this.level.dryFinishStartX - camX);
      if (splitScreenX <= 0) {
        ctx.fillStyle = '#5c94fc';
        ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
      } else if (splitScreenX >= GameEngine.NES_WIDTH) {
        ctx.fillStyle = getBgFillStyle(this.level.bgColor);
        ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
      } else {
        ctx.fillStyle = getBgFillStyle(this.level.bgColor);
        ctx.fillRect(0, 0, splitScreenX, GameEngine.NES_HEIGHT);
        ctx.fillStyle = '#5c94fc';
        ctx.fillRect(splitScreenX, 0, GameEngine.NES_WIDTH - splitScreenX, GameEngine.NES_HEIGHT);
      }
    } else {
      ctx.fillStyle = getBgFillStyle(this.level.bgColor);
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
    }

    // Apply Screen Shake offset to all world entities and background scenery
    ctx.save();
    if (this.screenShakeOffsetX !== 0 || this.screenShakeOffsetY !== 0) {
      ctx.translate(Math.round(this.screenShakeOffsetX), Math.round(this.screenShakeOffsetY));
    }

    // 2. Background Scenery (Clouds, Hills, Bushes, Seaweed & Water Surface)
    this.renderScenery(ctx);

    // 3. Tilemap & Floating Platforms
    this.renderTiles(ctx);
    this.renderFloatingPlatforms(ctx);

    // 4. Midway Checkpoints, Flagpole & SMW Castle Victory Banner
    this.renderMidwayCheckpoints(ctx);
    this.renderFlagpole(ctx);
    if (
      this.gameMode === 'smw_world_map' &&
      this.smwCastleBannerProgress > 0 &&
      this.level.castleX > 0 &&
      this.level.castleX < 99000
    ) {
      const poleBaseX = Math.round(this.level.castleX + 8 - camX);
      if (poleBaseX >= -24 && poleBaseX <= GameEngine.NES_WIDTH + 24) {
        const roofY = 8 * GameEngine.TILE_SIZE;
        const poleH = Math.round(24 * this.smwCastleBannerProgress);
        const topY = roofY - poleH;
        ctx.fillStyle = '#000000';
        ctx.fillRect(poleBaseX - 1, topY, 3, poleH);
        ctx.fillStyle = '#e8e8e8';
        ctx.fillRect(poleBaseX, topY, 1, poleH);
        if (poleH >= 8) {
          ctx.fillStyle = '#d82800';
          ctx.fillRect(poleBaseX + 1, topY + 1, 14, 9);
          ctx.fillStyle = '#fce078';
          ctx.fillRect(poleBaseX + 2, topY + 2, 12, 7);
          ctx.fillStyle = '#d82800';
          ctx.fillRect(poleBaseX + 4, topY + 4, 2, 3);
          ctx.fillRect(poleBaseX + 7, topY + 5, 2, 2);
          ctx.fillRect(poleBaseX + 10, topY + 4, 2, 3);
        }
      }
    }

    // 5. Items & Keyholes + Unheld Carryables (R1.19.1GX.5)
    this.renderKeyholes(ctx);
    this.renderItems(ctx);
    this.renderCarryables(ctx, false);

    // 6. Enemies
    this.renderEnemies(ctx);

    // 7. Fireballs
    this.renderFireballs(ctx);

    // 8. Remote Players (Multiplayer by IP) & Local 2P Co-op (Luigi)
    this.renderRemotePlayers(ctx);
    this.renderLocalCoopPlayer(ctx);

    // 9. Toodle / Princesa Femboy (Castle Victory Chamber)
    this.renderCastleToodle(ctx);
    this.renderCastlePrincess(ctx);

    // 9b. Unmounted Yoshis (R1.16.1RZ.4)
    this.renderYoshis(ctx);

    // 10. Mario / WazzimaGiygg (or Sonic Debug Placement Cursor)
    this.renderMario(ctx);
    this.renderCarryables(ctx, true);
    this.renderHeldShell(ctx);
    if (this.isDebugMode && this.isDebugPlacementActive) {
      this.renderDebugCursor(ctx);
    }

    // 10b. Foreground right pillar of the SMW Goal Gate (Mario passes behind it!)
    this.renderFlagpoleForeground(ctx);

    // 11. Particles & Floating Scores
    this.particleSystem.render(
      ctx,
      camX,
      GameEngine.NES_WIDTH,
      this.atlas,
      this.graphicsQuality !== 'classic' && this.sharpHdContours
    );

    ctx.restore();

    // 11a. Lunar Magic Water Level Global Tint + Surface Shimmer (when theme is not already 'underwater')
    if (
      this.level.isWaterLevel &&
      this.level.theme !== 'underwater' &&
      (this.level.dryFinishStartX === undefined || this.marioX < this.level.dryFinishStartX)
    ) {
      ctx.fillStyle = 'rgba(20, 95, 210, 0.20)';
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
      const wavePhase = Math.floor(Date.now() / 180);
      ctx.fillStyle = 'rgba(116, 216, 255, 0.35)';
      for (let wx = 0; wx < GameEngine.NES_WIDTH; wx += 12) {
        const wy = ((wx / 12 + wavePhase) % 2 === 0) ? 24 : 25;
        ctx.fillRect(wx, wy, 8, 1);
      }
    }

    // 11b. Lunar Magic Darkness Mode Layer 3 Spotlight Shroud (rendered under HUD)
    if (this.level.darknessMode && !this.isStageClear && typeof document !== 'undefined') {
      const darkScale = Math.min(4, renderScale);
      const darkW = GameEngine.NES_WIDTH * darkScale;
      const darkH = GameEngine.NES_HEIGHT * darkScale;
      if (!this.darknessCanvas) {
        this.darknessCanvas = document.createElement('canvas');
      }
      if (this.darknessCanvas.width !== darkW || this.darknessCanvas.height !== darkH) {
        this.darknessCanvas.width = darkW;
        this.darknessCanvas.height = darkH;
      }
      const dctx = this.darknessCanvas.getContext('2d');
      if (dctx) {
        dctx.save();
        if (typeof dctx.setTransform === 'function') {
          dctx.setTransform(darkScale, 0, 0, darkScale, 0, 0);
        }
        dctx.globalCompositeOperation = 'source-over';
        dctx.clearRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
        dctx.fillStyle = 'rgba(4, 6, 18, 0.90)';
        dctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
        dctx.globalCompositeOperation = 'destination-out';

        const punchLight = (sx: number, sy: number, innerR: number, outerR: number) => {
          const g = dctx.createRadialGradient(sx, sy, innerR, sx, sy, outerR);
          g.addColorStop(0, 'rgba(0, 0, 0, 1)');
          g.addColorStop(0.6, 'rgba(0, 0, 0, 0.65)');
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          dctx.fillStyle = g;
          dctx.beginPath();
          dctx.arc(sx, sy, outerR, 0, Math.PI * 2);
          dctx.fill();
        };

        const playerCx = Math.round(this.marioX + 8 - camX);
        const playerCy = Math.round(this.marioY + this.getMarioHeight() / 2);
        punchLight(playerCx, playerCy, 22, this.marioStarTimer > 0 ? 105 : 78);

        for (const fb of this.fireballs) {
          if (!fb.alive) continue;
          punchLight(Math.round(fb.x - camX), Math.round(fb.y), 6, 30);
        }
        if (this.level.flagX > 0 && this.level.flagX < 99000) {
          const flagScreenX = Math.round(this.level.flagX + 8 - camX);
          if (flagScreenX > -40 && flagScreenX < GameEngine.NES_WIDTH + 40) {
            punchLight(flagScreenX, 140, 10, 48);
          }
        }
        dctx.restore();
        ctx.drawImage(this.darknessCanvas, 0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
      }
    }

    // 11c. HD / ULTRA HD High-Resolution Lighting, Bloom & Depth Pass (SMT.C.C.2117.7EA)
    if (renderScale > 1) {
      this.renderHdAtmospherePass(ctx, camX);
    }

    // 12. Castle Dialogue Overlays, Message Box & In-Canvas Pixel HUD
    this.renderCastleToodleDialogue(ctx);
    this.renderCastlePrincessDialogue(ctx);
    this.renderMessageBoxOverlay(ctx);
    this.renderInCanvasHUD(ctx);

    // 13. SMW Keyhole Secret Exit Transition (Key lock-in + expanding keyhole + keyhole-shaped iris curtain)
    if (this.keyholeTransitionActive) {
      this.renderKeyholeClearTransition(ctx, camX);
    }

    // 13b. SMW Castle Circular Iris-Out Transition (R02.16.PG.4)
    if (this.gameMode === 'smw_world_map' && this.smwCastleIrisProgress > 0) {
      const doorScreenX =
        this.level.castleX > 0 && this.level.castleX < 99000
          ? Math.round(this.level.castleX + 8 - camX)
          : Math.round(this.marioX + 8 - camX);
      const doorScreenY = 12 * GameEngine.TILE_SIZE;
      const maxRadius = 280;
      const radius = Math.max(0, maxRadius * (1 - this.smwCastleIrisProgress));
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.rect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
      if (radius > 0.5) {
        ctx.arc(doorScreenX, doorScreenY, radius, 0, Math.PI * 2, true);
      }
      ctx.fill('evenodd');
      ctx.restore();
    }

    // 13c. Keep closed blackout while waiting for multiplayer teammates immediately after Bonus Stage
    if (this.bonusStageIrisProgress >= 1) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
    }

    // 13d. Smooth screen transition fade when entering/exiting doors or surface warps
    if (this.marioState === 'pipe_entering' && this.warpDir === 'door' && this.warpTimer >= 8) {
      const fadeInAlpha = Math.min(0.95, (this.warpTimer - 8) / 14);
      ctx.fillStyle = `rgba(0, 0, 0, ${fadeInAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
    } else if (this.warpScreenFadeTimer > 0) {
      const fadeAlpha = Math.min(1, this.warpScreenFadeTimer / 18);
      ctx.fillStyle = `rgba(0, 0, 0, ${fadeAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
    }

    // 14. Easter Egg: "ILLEGAL INSTRUCTION" Glitched Screen Effect
    if (this.isIllegalInstructionBug) {
      this.renderIllegalInstructionGlitch(ctx, renderScale);
    }
  }

  private renderHdAtmospherePass(ctx: CanvasRenderingContext2D, camX: number) {
    if (!this.sharpHdContours) return;
    if (typeof ctx.createLinearGradient !== 'function' || typeof ctx.createRadialGradient !== 'function') {
      return;
    }
    const isUltraHd = this.graphicsQuality === 'ultrahd';
    const theme = this.level?.theme ?? 'overworld';
    const isWater = theme === 'underwater' || Boolean(this.level?.isWaterLevel);
    const isCastle = theme === 'castle';
    const isGhost = theme === 'ghost_house';
    const isUnderground = theme === 'underground';
    const nowSec = this.isPaused
      ? this.stageElapsedMs * 0.001
      : typeof performance !== 'undefined'
      ? performance.now() * 0.001
      : this.stageElapsedMs * 0.001;

    ctx.save();

    // 1. Subtle grounded contact shadow beneath Mario when standing on terrain
    if (this.marioGrounded && this.marioState !== 'dead' && this.marioState !== 'pipe_entering' && this.marioState !== 'pipe_exiting') {
      const mShadowX = this.marioX + 8 - camX;
      const mShadowY = this.marioY + this.getMarioHeight() - 0.5;
      if (mShadowX >= -24 && mShadowX <= GameEngine.NES_WIDTH + 24) {
        const sg = ctx.createRadialGradient(mShadowX, mShadowY, 0.5, mShadowX, mShadowY, 8.5);
        sg.addColorStop(0, isUltraHd ? 'rgba(0, 0, 0, 0.34)' : 'rgba(0, 0, 0, 0.22)');
        sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sg;
        ctx.save();
        ctx.translate(mShadowX, mShadowY);
        ctx.scale(1.15, 0.34);
        ctx.beginPath();
        ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 2. Biome-aware atmospheric horizon sheen & directional light shafts
    if (isWater) {
      // Shimmering underwater surface gradient
      const waterTop = ctx.createLinearGradient(0, 0, 0, GameEngine.NES_HEIGHT * 0.72);
      waterTop.addColorStop(0, isUltraHd ? 'rgba(130, 238, 255, 0.16)' : 'rgba(120, 225, 250, 0.10)');
      waterTop.addColorStop(1, 'rgba(10, 60, 110, 0)');
      ctx.fillStyle = waterTop;
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT * 0.72);

      // Animated caustic light shafts
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const drift = Math.sin(nowSec * 0.9 + i * 1.7) * 14;
        const baseX = ((i * 86 - camX * 0.18 + drift) % (GameEngine.NES_WIDTH + 100) + (GameEngine.NES_WIDTH + 100)) % (GameEngine.NES_WIDTH + 100) - 50;
        const shaft = ctx.createLinearGradient(baseX, 0, baseX + 38, GameEngine.NES_HEIGHT * 0.78);
        shaft.addColorStop(0, isUltraHd ? 'rgba(160, 245, 255, 0.14)' : 'rgba(140, 235, 255, 0.09)');
        shaft.addColorStop(1, 'rgba(0, 120, 180, 0)');
        ctx.fillStyle = shaft;
        ctx.beginPath();
        ctx.moveTo(baseX - 8, 0);
        ctx.lineTo(baseX + 20, 0);
        ctx.lineTo(baseX + 58, GameEngine.NES_HEIGHT * 0.78);
        ctx.lineTo(baseX + 18, GameEngine.NES_HEIGHT * 0.78);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    } else if (isCastle) {
      // Warm bottom-up lava ambient bounce glow
      const lavaGlow = ctx.createLinearGradient(0, GameEngine.NES_HEIGHT, 0, GameEngine.NES_HEIGHT * 0.45);
      lavaGlow.addColorStop(0, isUltraHd ? 'rgba(255, 92, 24, 0.18)' : 'rgba(255, 86, 20, 0.11)');
      lavaGlow.addColorStop(1, 'rgba(255, 60, 10, 0)');
      ctx.fillStyle = lavaGlow;
      ctx.fillRect(0, GameEngine.NES_HEIGHT * 0.45, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT * 0.55);
    } else if (isGhost) {
      // Cool eerie moonlight shafts
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 2; i++) {
        const baseX = ((i * 150 + 40 - camX * 0.12) % (GameEngine.NES_WIDTH + 120) + (GameEngine.NES_WIDTH + 120)) % (GameEngine.NES_WIDTH + 120) - 60;
        const moon = ctx.createLinearGradient(baseX, 0, baseX + 46, GameEngine.NES_HEIGHT * 0.85);
        moon.addColorStop(0, isUltraHd ? 'rgba(185, 208, 255, 0.13)' : 'rgba(170, 195, 245, 0.08)');
        moon.addColorStop(1, 'rgba(80, 100, 180, 0)');
        ctx.fillStyle = moon;
        ctx.beginPath();
        ctx.moveTo(baseX - 10, 0);
        ctx.lineTo(baseX + 26, 0);
        ctx.lineTo(baseX + 76, GameEngine.NES_HEIGHT * 0.85);
        ctx.lineTo(baseX + 22, GameEngine.NES_HEIGHT * 0.85);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    } else if (isUnderground) {
      // Subtle subterranean atmospheric depth
      const caveGlow = ctx.createLinearGradient(0, 0, 0, GameEngine.NES_HEIGHT * 0.45);
      caveGlow.addColorStop(0, isUltraHd ? 'rgba(70, 115, 175, 0.11)' : 'rgba(65, 105, 160, 0.07)');
      caveGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = caveGlow;
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT * 0.45);
    } else {
      // Warm daylight sky sheen + subtle diagonal sunbeams
      const skyGlow = ctx.createLinearGradient(0, 0, 0, GameEngine.NES_HEIGHT * 0.58);
      skyGlow.addColorStop(0, isUltraHd ? 'rgba(255, 252, 232, 0.11)' : 'rgba(255, 250, 224, 0.06)');
      skyGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = skyGlow;
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT * 0.58);

      if (isUltraHd) {
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 3; i++) {
          const sway = Math.sin(nowSec * 0.45 + i * 2.1) * 8;
          const baseX = ((i * 115 - camX * 0.08 + sway) % (GameEngine.NES_WIDTH + 120) + (GameEngine.NES_WIDTH + 120)) % (GameEngine.NES_WIDTH + 120) - 60;
          const ray = ctx.createLinearGradient(baseX, 0, baseX + 52, GameEngine.NES_HEIGHT * 0.65);
          ray.addColorStop(0, 'rgba(255, 248, 200, 0.09)');
          ray.addColorStop(1, 'rgba(255, 248, 200, 0)');
          ctx.fillStyle = ray;
          ctx.beginPath();
          ctx.moveTo(baseX, 0);
          ctx.lineTo(baseX + 26, 0);
          ctx.lineTo(baseX + 82, GameEngine.NES_HEIGHT * 0.65);
          ctx.lineTo(baseX + 38, GameEngine.NES_HEIGHT * 0.65);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    // 3. Ambient Ultra HD drifting micro-details (embers, bubbles, dust motes, snowflakes, desert sand, sunlit pollen)
    if (isUltraHd) {
      const isSnow = theme === 'snow';
      const isDesert = theme === 'desert';
      const moteCount = isCastle ? 16 : isWater ? 15 : isSnow ? 18 : isDesert ? 12 : isGhost ? 12 : 10;
      ctx.globalCompositeOperation = isCastle || isWater ? 'lighter' : 'source-over';
      for (let i = 0; i < moteCount; i++) {
        const seed = i * 73.137;
        const speedX = isDesert ? -24 - (i % 4) * 7 : isSnow ? 10 + (i % 3) * 4 : 8 + (i % 5) * 3;
        const speedY = isCastle
          ? -20 - (i % 4) * 6
          : isWater
          ? -15 - (i % 3) * 5
          : isSnow
          ? 16 + (i % 4) * 5
          : isDesert
          ? 2 + (i % 3) * 1.5
          : 4 + (i % 3) * 2;
        const rawX =
          seed * 19.3 +
          nowSec * speedX +
          Math.sin(nowSec * (isSnow ? 2.1 : 1.4) + seed) * (isSnow ? 12 : 10) -
          camX * (0.2 + (i % 3) * 0.08);
        const mx = ((rawX % (GameEngine.NES_WIDTH + 16)) + (GameEngine.NES_WIDTH + 16)) % (GameEngine.NES_WIDTH + 16) - 8;
        const rawY = seed * 11.7 + nowSec * speedY;
        const my = ((rawY % GameEngine.NES_HEIGHT) + GameEngine.NES_HEIGHT) % GameEngine.NES_HEIGHT;
        const r = isCastle
          ? 0.95 + (i % 2) * 0.45
          : isWater
          ? 0.9 + (i % 3) * 0.35
          : isSnow
          ? 0.85 + (i % 3) * 0.45
          : isDesert
          ? 0.8 + (i % 2) * 0.35
          : 0.75;
        const pulse = 0.55 + 0.45 * Math.sin(nowSec * 3.1 + seed);

        if (isCastle) {
          ctx.fillStyle = `rgba(255, ${145 + (i % 3) * 35}, 45, ${(0.42 * pulse).toFixed(3)})`;
        } else if (isWater) {
          ctx.fillStyle = `rgba(205, 248, 255, ${(0.40 * pulse).toFixed(3)})`;
        } else if (isSnow) {
          ctx.fillStyle = `rgba(242, 250, 255, ${(0.62 * pulse).toFixed(3)})`;
        } else if (isDesert) {
          ctx.fillStyle = `rgba(255, 224, 155, ${(0.34 * pulse).toFixed(3)})`;
        } else if (isGhost) {
          ctx.fillStyle = `rgba(200, 220, 255, ${(0.32 * pulse).toFixed(3)})`;
        } else if (isUnderground) {
          ctx.fillStyle = `rgba(170, 225, 255, ${(0.28 * pulse).toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(255, 250, 210, ${(0.30 * pulse).toFixed(3)})`;
        }
        ctx.beginPath();
        ctx.arc(mx, my, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // 4. Crisp additive light blooms for fireballs, projectiles, Starman aura & collectibles
    ctx.globalCompositeOperation = 'lighter';
    const drawBloom = (cx: number, cy: number, radius: number, rgbaInner: string) => {
      if (cx < -radius || cx > GameEngine.NES_WIDTH + radius) return;
      const g = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, radius);
      g.addColorStop(0, rgbaInner);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    };

    for (const fb of this.fireballs) {
      if (!fb.alive) continue;
      drawBloom(fb.x - camX, fb.y, isUltraHd ? 15 : 11, isUltraHd ? 'rgba(255, 168, 55, 0.36)' : 'rgba(255, 150, 45, 0.24)');
    }

    for (const bf of this.bossFireballs) {
      drawBloom(bf.x + 8 - camX, bf.y + 4, isUltraHd ? 18 : 13, isUltraHd ? 'rgba(255, 110, 35, 0.38)' : 'rgba(255, 100, 30, 0.26)');
    }

    for (const mp of this.magicProjectiles) {
      const magicColor =
        mp.kind === 'fire' || mp.kind === 'flame'
          ? isUltraHd ? 'rgba(255, 130, 40, 0.34)' : 'rgba(255, 120, 35, 0.22)'
          : isUltraHd ? 'rgba(130, 220, 255, 0.34)' : 'rgba(120, 210, 255, 0.22)';
      drawBloom(mp.x + 4 - camX, mp.y + 4, isUltraHd ? 14 : 10, magicColor);
    }

    if (this.marioStarTimer > 0) {
      const mCx = this.marioX + 8 - camX;
      const mCy = this.marioY + this.getMarioHeight() / 2;
      drawBloom(mCx, mCy, isUltraHd ? 32 : 24, isUltraHd ? 'rgba(255, 238, 130, 0.38)' : 'rgba(255, 225, 100, 0.26)');
    } else if (this.marioPower === 'fire') {
      const mCx = this.marioX + 8 - camX;
      const mCy = this.marioY + this.getMarioHeight() / 2;
      drawBloom(mCx, mCy, isUltraHd ? 20 : 15, isUltraHd ? 'rgba(255, 145, 65, 0.18)' : 'rgba(255, 140, 60, 0.11)');
    } else if (this.marioPower === 'cape') {
      const mCx = this.marioX + 8 - camX;
      const mCy = this.marioY + this.getMarioHeight() / 2;
      drawBloom(mCx, mCy, isUltraHd ? 18 : 13, isUltraHd ? 'rgba(255, 220, 90, 0.14)' : 'rgba(255, 215, 80, 0.08)');
    }

    if (this.localCoopEnabled && this.p2 && !this.p2.inBubble) {
      const p2Cx = this.p2.x + 8 - camX;
      const p2Cy = this.p2.y + (this.p2.power === 'small' ? 8 : 16);
      if (this.p2.starTimer > 0) {
        drawBloom(p2Cx, p2Cy, isUltraHd ? 30 : 22, isUltraHd ? 'rgba(130, 255, 165, 0.36)' : 'rgba(110, 245, 145, 0.24)');
      } else if (this.p2.power === 'fire') {
        drawBloom(p2Cx, p2Cy, isUltraHd ? 18 : 13, isUltraHd ? 'rgba(255, 145, 65, 0.16)' : 'rgba(255, 140, 60, 0.10)');
      }
    }

    if (isUltraHd) {
      for (const item of this.items) {
        if (item.collected) continue;
        if (item.type === 'star' || item.type === 'fireflower' || item.type === 'w_coin' || item.type === 'coin' || item.type === 'feather') {
          drawBloom(item.x + 8 - camX, item.y + 8, 14, 'rgba(255, 232, 125, 0.21)');
        } else if (item.type === '1up') {
          drawBloom(item.x + 8 - camX, item.y + 8, 13, 'rgba(95, 255, 135, 0.18)');
        } else if (item.type === 'leaf' || item.type === 'femboy') {
          drawBloom(item.x + 8 - camX, item.y + 8, 13, 'rgba(255, 200, 145, 0.18)');
        }
      }
    }

    // 5. Gentle edge framing vignette for contrast depth
    ctx.globalCompositeOperation = 'source-over';
    const vignette = ctx.createRadialGradient(
      GameEngine.NES_WIDTH * 0.5,
      GameEngine.NES_HEIGHT * 0.48,
      GameEngine.NES_WIDTH * 0.36,
      GameEngine.NES_WIDTH * 0.5,
      GameEngine.NES_HEIGHT * 0.5,
      GameEngine.NES_WIDTH * 0.72
    );
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, isUltraHd ? 'rgba(4, 6, 14, 0.16)' : 'rgba(4, 6, 14, 0.09)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);

    ctx.restore();
  }

  private renderInCanvasHUD(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.font = '8px "Press Start 2P", monospace';

    // Helper for crisp NES drop-shadow text (enhanced 4-way dark ink outline in HD/ULTRA HD)
    const drawShadowText = (text: string, x: number, y: number, color: string = '#ffffff') => {
      if (this.graphicsQuality !== 'classic' && this.sharpHdContours) {
        ctx.fillStyle = '#080812';
        ctx.fillText(text, x - 0.5, y);
        ctx.fillText(text, x + 0.5, y);
        ctx.fillText(text, x, y - 0.5);
        ctx.fillText(text, x, y + 0.75);
        ctx.fillText(text, x + 0.75, y + 0.75);
      } else {
        ctx.fillStyle = '#000000';
        ctx.fillText(text, x + 1, y + 1);
      }
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    };

    // 1. SCORE COLUMN (X: 16) - In Sonic Debug Mode, Score transforms into live X/Y coordinates!
    const isWazzima = this.playerCharacter === 'wazzima';
    const isFemboy = !this.isFamilySafeMode && this.marioPower === 'femboy';
    if (this.isDebugMode) {
      const hexX = Math.max(0, Math.round(this.marioX)).toString(16).toUpperCase().padStart(4, '0');
      const hexY = Math.max(0, Math.round(this.marioY)).toString(16).toUpperCase().padStart(4, '0');
      ctx.font = '5px "Press Start 2P", monospace';
      drawShadowText(tGame('COORD DEBUG'), 16, 12, '#58f8f8');
      ctx.font = '7px "Press Start 2P", monospace';
      drawShadowText(`${hexX}${hexY}`, 16, 21, '#58f898');
      ctx.font = '5px "Press Start 2P", monospace';
      drawShadowText(`X:${Math.round(this.marioX)} Y:${Math.round(this.marioY)}`, 16, 29, '#fce078');
      ctx.font = '8px "Press Start 2P", monospace';
    } else {
      const charName = isWazzima ? 'WazzimaGiygg' : 'MARIO';
      const charColor = isWazzima ? '#38f838' : '#ffffff';
      if (isWazzima) {
        ctx.font = '5px "Press Start 2P", monospace';
        drawShadowText(charName, 16, 12, charColor);
        ctx.font = '8px "Press Start 2P", monospace';
      } else {
        drawShadowText(charName, 16, 12, charColor);
      }
      drawShadowText(String(this.stats.score).padStart(6, '0'), 16, 21, isFemboy ? '#ff99cc' : '#ffffff');

      if (isFemboy) {
        ctx.font = '5px "Press Start 2P", monospace';
        drawShadowText(tGame('LOVE POINTS'), 16, 29, '#ff4d94');
        ctx.font = '8px "Press Start 2P", monospace';
      }
    }

    // 2. MULTIPLAYER BADGE (Dynamic player count 2P..16P ON)
    if (this.remotePlayers.size > 0) {
      drawShadowText(`${1 + this.remotePlayers.size}P ON`, 84, 12, '#38f838');
    } else if (this.localCoopEnabled) {
      drawShadowText('2P CO-OP', 80, 12, '#48f868');
    }

    // CHEAT USE / DEBUG badge if active
    if (this.isCheatActive) {
      const cheatY = this.isDebugMode || isFemboy ? 37 : 29;
      ctx.font = '6px "Press Start 2P", monospace';
      const badgeLabel = tGame(this.isDebugMode ? 'DEBUG USE' : 'CHEAT USE');
      ctx.fillStyle = '#000000';
      ctx.fillText(badgeLabel, 17, cheatY + 1);
      ctx.fillStyle = this.isDebugMode ? '#58f8f8' : '#ff3333';
      ctx.fillText(badgeLabel, 16, cheatY);
      ctx.font = '8px "Press Start 2P", monospace';
    }

    // 2. COINS DISPLAY (X: 84)
    // Rotating animated golden coin sprite
    const qCoin = this.atlas.itemCoinFrames[Math.floor((Date.now() / 150) % 4)];
    // Coin drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(85, 14, 8, 8);
    ctx.drawImage(qCoin, 84, 13, 8, 8);
    drawShadowText(`x${String(this.stats.coins).padStart(2, '0')}`, 95, 21, '#f8d838');

    // 3. LIVES COUNT (X: 132)
    // Mario icon + x + lives (or ∞ for infinite lives)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(133, 11, 10, 10);
    ctx.drawImage(this.atlas.marioSmallIdle, 132, 10, 10, 10);
    const finiteLivesMode = this.isFiniteLivesEnforcedMode();
    const livesLabel =
      !finiteLivesMode && (this.infiniteLives || this.isEditorImmortality || this.stats.lives >= 99)
        ? 'x∞'
        : `x${this.stats.lives}`;
    const livesColor = this.stats.lives === 1 ? '#ff4444' : '#ffffff';
    drawShadowText(livesLabel, 144, 19, livesColor);

    // 4. WORLD COLUMN (X: 176)
    drawShadowText(tGame('WORLD'), 176, 12, '#ffffff');
    drawShadowText(this.stats.world, 180, 21, '#ffffff');

    // 5. TIME REMAINING (X: 218)
    const isLowTime = !this.level.noTimeLimit && this.stats.time < 100;
    const timeColor = isLowTime && Math.floor(Date.now() / 250) % 2 === 0 ? '#ff3333' : '#ffffff';
    drawShadowText(tGame('TIME'), 218, 12, '#ffffff');
    drawShadowText(
      this.level.noTimeLimit ? '---' : String(this.stats.time).padStart(3, '0'),
      222,
      21,
      timeColor
    );

    // 6. Active Temporary Starman Invincibility Meter (subtle 8x8 icon + timer bar under Coins column)
    if (this.marioStarTimer > 0 && this.atlas.itemStarFrames.length > 0) {
      const starIcon = this.atlas.itemStarFrames[Math.floor((Date.now() / 70) % this.atlas.itemStarFrames.length)];
      ctx.drawImage(starIcon, 84, 24, 8, 8);
      if (this.marioStarTimer > 10000) {
        ctx.font = '5px "Press Start 2P", monospace';
        drawShadowText('STAR ∞', 95, 30, '#fce078');
      } else {
        const ratio = Math.max(0, Math.min(1, this.marioStarTimer / 600));
        const barW = 30;
        const fillW = Math.max(1, Math.round(barW * ratio));
        ctx.fillStyle = '#000000';
        ctx.fillRect(94, 26, barW + 2, 4);
        ctx.fillStyle = this.marioStarTimer < 120 && Math.floor(this.marioStarTimer / 4) % 2 === 0 ? '#ff4444' : '#fce078';
        ctx.fillRect(95, 27, fillW, 2);
      }
    }

    // 7. SMW Power-Up Reserve Box ("Carteira de Power-UPs" — R1.16.13U.4)
    if (!this.isBonusStageActive) {
      const boxX = 128;
      const boxY = 22;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
      ctx.fillRect(boxX, boxY, 20, 20);
      ctx.strokeStyle = this.reservePowerUp ? '#fce078' : '#78716c';
      ctx.lineWidth = 1;
      ctx.strokeRect(boxX + 0.5, boxY + 0.5, 19, 19);
      if (this.reservePowerUp) {
        let resSprite: HTMLCanvasElement | null = null;
        if (this.reservePowerUp === 'mushroom') resSprite = this.atlas.itemMushroomSuper;
        else if (this.reservePowerUp === 'fireflower') resSprite = this.atlas.itemFireFlowerFrames[0];
        else if (this.reservePowerUp === 'leaf') resSprite = this.atlas.itemSuperLeaf;
        else if (this.reservePowerUp === 'feather') resSprite = this.atlas.itemFeather;
        else if (this.reservePowerUp === 'femboy') resSprite = this.atlas.itemFemboy;
        if (resSprite) {
          ctx.drawImage(resSprite, boxX + 2, boxY + 2, 16, 16);
        }
      }
    }

    // 8. SMW Goal Points Wallet badge (★XX/100) & 4 Giant W-Coins Counter (R1.16.OV.4)
    ctx.font = '5px "Press Start 2P", monospace';
    if (this.isBonusStageActive) {
      const rem = this.bonusStageBlocks.filter(b => !b.resolved).length;
      drawShadowText(`BONUS ${9 - rem}/9 +${this.bonusStageLivesWon}V`, 146, 30, '#58f898');
    } else {
      drawShadowText(`★${String(this.goalPointsWallet).padStart(2, '0')}/100`, 156, 30, '#fce078');
      if (this.wCoinsTotal > 0) {
        const wColor = this.wCoinsCollected >= 4 ? '#58f898' : '#f8d838';
        drawShadowText(`W:${this.wCoinsCollected}/${this.wCoinsTotal}`, 216, 30, wColor);
      }
    }

    if (this.entryConditionBannerTimer > 0 && this.activeEntryConditionNotices.length > 0) {
      const label = `REGRA: ${this.activeEntryConditionNotices.slice(0, 2).join(' · ')}`;
      ctx.font = '5px "Press Start 2P", monospace';
      const tw = Math.min(236, Math.max(80, label.length * 5 + 10));
      const bx = Math.round((GameEngine.NES_WIDTH - tw) / 2);
      const by = 45;
      ctx.fillStyle = 'rgba(16, 12, 28, 0.86)';
      ctx.fillRect(bx, by, tw, 12);
      ctx.strokeStyle = '#f8b838';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 11);
      ctx.textAlign = 'center';
      drawShadowText(label, GameEngine.NES_WIDTH / 2, by + 8, '#fce078');
      ctx.textAlign = 'left';
    }

    ctx.restore();
  }

  private renderParallaxPeriod(period: number, scrollOffset: number, drawSlice: (x: number, idx: number) => void) {
    const startIdx = Math.floor((scrollOffset - period) / period);
    const endIdx = Math.ceil((scrollOffset + GameEngine.NES_WIDTH + period) / period);
    for (let idx = startIdx; idx <= endIdx; idx++) {
      const screenX = Math.round(idx * period - scrollOffset);
      if (screenX > GameEngine.NES_WIDTH + period || screenX + period < -16) continue;
      drawSlice(screenX, idx);
    }
  }

  private renderOverworldParallax(ctx: CanvasRenderingContext2D, camX: number, clipStartX: number = 0) {
    const timeSec = Date.now() / 1000;
    ctx.save();
    if (clipStartX > 0) {
      ctx.beginPath();
      ctx.rect(clipStartX, 0, Math.max(0, GameEngine.NES_WIDTH - clipStartX), GameEngine.NES_HEIGHT);
      ctx.clip();
    }

    const isHdArt = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    const isUltraHdArt = isHdArt && this.graphicsQuality === 'ultrahd';

    // Layer 0: Atmospheric horizon sky blend
    if (isHdArt && typeof ctx.createLinearGradient === 'function') {
      const horizGrad = ctx.createLinearGradient(0, 118, 0, 214);
      horizGrad.addColorStop(0, 'rgba(140, 198, 255, 0)');
      horizGrad.addColorStop(0.55, 'rgba(170, 216, 255, 0.34)');
      horizGrad.addColorStop(1, 'rgba(222, 242, 255, 0.48)');
      ctx.fillStyle = horizGrad;
      ctx.fillRect(0, 118, GameEngine.NES_WIDTH, 96);
    } else {
      ctx.fillStyle = '#6ca2ff';
      ctx.fillRect(0, 128, GameEngine.NES_WIDTH, 42);
      ctx.fillStyle = '#84b6ff';
      ctx.fillRect(0, 170, GameEngine.NES_WIDTH, 42);
    }

    // Layer 1a: Distant drifting cirrus clouds (0.14x parallax + gentle wind drift)
    const farCloudScroll = camX * 0.14 + timeSec * 4.5;
    this.renderParallaxPeriod(160, farCloudScroll, (sx, idx) => {
      const cy = 34 + ((Math.abs(idx) * 19) % 34);
      if (isHdArt && typeof ctx.createLinearGradient === 'function') {
        const cGrad = ctx.createLinearGradient(0, cy, 0, cy + 12);
        cGrad.addColorStop(0, 'rgba(255, 255, 255, 0.78)');
        cGrad.addColorStop(1, 'rgba(195, 224, 255, 0.38)');
        ctx.fillStyle = cGrad;
        ctx.beginPath();
        ctx.arc(sx + 18, cy + 6, 5.5, 0, Math.PI * 2);
        ctx.arc(sx + 27, cy + 4, 7, 0, Math.PI * 2);
        ctx.arc(sx + 36, cy + 6, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#c8e0ff';
        ctx.fillRect(sx + 14, cy + 4, 28, 6);
        ctx.fillRect(sx + 20, cy + 1, 16, 4);
        ctx.fillStyle = '#e8f2ff';
        ctx.fillRect(sx + 16, cy + 3, 22, 4);
      }
    });

    // Layer 1b: Distant mountain range silhouettes (0.18x parallax)
    this.renderParallaxPeriod(240, camX * 0.18, (sx) => {
      if (isHdArt && typeof ctx.createLinearGradient === 'function') {
        // Shaded mountain body with atmospheric blue perspective
        const mGrad = ctx.createLinearGradient(0, 114, 0, 210);
        mGrad.addColorStop(0, '#5a90e8');
        mGrad.addColorStop(0.55, '#4176d6');
        mGrad.addColorStop(1, '#305ea8');
        ctx.fillStyle = mGrad;
        ctx.beginPath();
        ctx.moveTo(sx, 210);
        ctx.quadraticCurveTo(sx + 28, 152, sx + 56, 116);
        ctx.quadraticCurveTo(sx + 84, 152, sx + 114, 210);
        ctx.quadraticCurveTo(sx + 142, 164, sx + 172, 130);
        ctx.quadraticCurveTo(sx + 206, 168, sx + 240, 210);
        ctx.closePath();
        ctx.fill();

        // Sunlit left faces
        ctx.fillStyle = 'rgba(155, 206, 255, 0.36)';
        ctx.beginPath();
        ctx.moveTo(sx + 56, 116);
        ctx.quadraticCurveTo(sx + 34, 150, sx + 14, 208);
        ctx.lineTo(sx + 56, 208);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(sx + 172, 130);
        ctx.quadraticCurveTo(sx + 148, 166, sx + 130, 208);
        ctx.lineTo(sx + 172, 208);
        ctx.closePath();
        ctx.fill();

        // Soft snow / mist caps
        ctx.fillStyle = isUltraHdArt ? 'rgba(240, 248, 255, 0.72)' : 'rgba(220, 238, 255, 0.56)';
        ctx.beginPath();
        ctx.moveTo(sx + 56, 116);
        ctx.lineTo(sx + 74, 144);
        ctx.lineTo(sx + 56, 138);
        ctx.lineTo(sx + 38, 146);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(sx + 172, 130);
        ctx.lineTo(sx + 188, 154);
        ctx.lineTo(sx + 172, 149);
        ctx.lineTo(sx + 156, 156);
        ctx.closePath();
        ctx.fill();
      } else {
        // Twin distant peaks
        ctx.fillStyle = '#487ce0';
        ctx.beginPath();
        ctx.moveTo(sx, 208);
        ctx.lineTo(sx + 56, 118);
        ctx.lineTo(sx + 114, 208);
        ctx.lineTo(sx + 172, 132);
        ctx.lineTo(sx + 240, 208);
        ctx.closePath();
        ctx.fill();

        // Subtle sunlit upper ridge highlights
        ctx.fillStyle = '#6294ec';
        ctx.beginPath();
        ctx.moveTo(sx + 56, 118);
        ctx.lineTo(sx + 76, 148);
        ctx.lineTo(sx + 56, 142);
        ctx.lineTo(sx + 38, 150);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(sx + 172, 132);
        ctx.lineTo(sx + 190, 158);
        ctx.lineTo(sx + 172, 152);
        ctx.lineTo(sx + 156, 160);
        ctx.closePath();
        ctx.fill();
      }
    });

    // Layer 2: Mid-ground rolling emerald hills & treeline silhouettes (0.40x parallax)
    this.renderParallaxPeriod(192, camX * 0.40, (sx) => {
      if (isHdArt && typeof ctx.createLinearGradient === 'function') {
        const hGrad = ctx.createLinearGradient(0, 158, 0, 214);
        hGrad.addColorStop(0, '#5ad070');
        hGrad.addColorStop(0.45, '#349a52');
        hGrad.addColorStop(1, '#1e6638');
        ctx.fillStyle = hGrad;
        ctx.beginPath();
        ctx.arc(sx + 48, 212, 46, Math.PI, 0);
        ctx.arc(sx + 136, 214, 54, Math.PI, 0);
        ctx.fill();

        // Crisp sunlit upper crest rim
        ctx.strokeStyle = 'rgba(182, 255, 168, 0.55)';
        ctx.lineWidth = isUltraHdArt ? 1.4 : 1;
        ctx.beginPath();
        ctx.arc(sx + 48, 212, 45.2, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sx + 136, 214, 53.2, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#2e7e46';
        ctx.beginPath();
        ctx.arc(sx + 48, 212, 46, Math.PI, 0);
        ctx.arc(sx + 136, 214, 54, Math.PI, 0);
        ctx.fill();

        ctx.fillStyle = '#3b9854';
        ctx.beginPath();
        ctx.arc(sx + 48, 214, 38, Math.PI, 0);
        ctx.arc(sx + 136, 216, 44, Math.PI, 0);
        ctx.fill();

        // Distant hill ridge rim
        ctx.fillStyle = '#52b868';
        ctx.fillRect(sx + 26, 174, 44, 2);
        ctx.fillRect(sx + 110, 170, 52, 2);
      }
    });

    ctx.restore();
  }

  private renderUndergroundParallax(ctx: CanvasRenderingContext2D, camX: number) {
    const isHdArt = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    const canGrad = isHdArt && typeof ctx.createLinearGradient === 'function' && typeof ctx.createRadialGradient === 'function';

    if (canGrad) {
      const cavBg = ctx.createLinearGradient(0, 28, 0, 212);
      cavBg.addColorStop(0, '#070b18');
      cavBg.addColorStop(0.55, '#0e1732');
      cavBg.addColorStop(1, '#122142');
      ctx.fillStyle = cavBg;
      ctx.fillRect(0, 28, GameEngine.NES_WIDTH, 184);
    }

    // Layer 1: Deep cavern rock silhouettes & ceiling stalactites (0.18x parallax)
    this.renderParallaxPeriod(224, camX * 0.18, (sx, idx) => {
      if (!canGrad) {
        ctx.fillStyle = '#0c1024';
        ctx.fillRect(sx, 28, 224, 182);
      }

      // Deep stalactite clusters
      const peaks = [24, 72, 128, 184];
      peaks.forEach((px, pIdx) => {
        const len = 28 + (((Math.abs(idx) + pIdx) * 13) % 26);
        if (canGrad) {
          const sg = ctx.createLinearGradient(sx + px - 14, 28, sx + px + 14, 28 + len);
          sg.addColorStop(0, '#121a36');
          sg.addColorStop(0.55, '#1d2b54');
          sg.addColorStop(1, '#2a4270');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.moveTo(sx + px - 14, 28);
          ctx.lineTo(sx + px, 28 + len);
          ctx.lineTo(sx + px + 14, 28);
          ctx.closePath();
          ctx.fill();
          // Cool rim highlight facet
          ctx.fillStyle = 'rgba(110, 178, 232, 0.24)';
          ctx.beginPath();
          ctx.moveTo(sx + px - 14, 28);
          ctx.lineTo(sx + px, 28 + len);
          ctx.lineTo(sx + px - 2, 28);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = '#141c3c';
          ctx.beginPath();
          ctx.moveTo(sx + px - 14, 28);
          ctx.lineTo(sx + px, 28 + len);
          ctx.lineTo(sx + px + 14, 28);
          ctx.closePath();
          ctx.fill();
        }
      });

      // Deep stalagmites
      if (canGrad) {
        const stg = ctx.createLinearGradient(0, 144, 0, 212);
        stg.addColorStop(0, '#2a406c');
        stg.addColorStop(1, '#101830');
        ctx.fillStyle = stg;
      } else {
        ctx.fillStyle = '#141c3c';
      }
      ctx.beginPath();
      ctx.moveTo(sx + 40, 212);
      ctx.lineTo(sx + 64, 152);
      ctx.lineTo(sx + 92, 212);
      ctx.moveTo(sx + 148, 212);
      ctx.lineTo(sx + 178, 144);
      ctx.lineTo(sx + 208, 212);
      ctx.fill();

      if (canGrad) {
        ctx.fillStyle = 'rgba(120, 185, 240, 0.16)';
        ctx.beginPath();
        ctx.moveTo(sx + 40, 212);
        ctx.lineTo(sx + 64, 152);
        ctx.lineTo(sx + 64, 212);
        ctx.closePath();
        ctx.moveTo(sx + 148, 212);
        ctx.lineTo(sx + 178, 144);
        ctx.lineTo(sx + 178, 212);
        ctx.closePath();
        ctx.fill();
      }
    });

    // Layer 2: Mid-ground stone arches & faint glowing crystals (0.42x parallax)
    this.renderParallaxPeriod(192, camX * 0.42, (sx, idx) => {
      if (canGrad) {
        const drawPillar = (px: number, w: number) => {
          const pg = ctx.createLinearGradient(px, 0, px + w, 0);
          pg.addColorStop(0, '#263a68');
          pg.addColorStop(0.28, '#30487c');
          pg.addColorStop(0.75, '#19264c');
          pg.addColorStop(1, '#0e1630');
          ctx.fillStyle = pg;
          ctx.fillRect(px, 34, w, 178);
          ctx.fillStyle = 'rgba(130, 195, 245, 0.18)';
          ctx.fillRect(px + 1, 34, 2, 178);
        };
        drawPillar(sx + 18, 18);
        drawPillar(sx + 122, 14);
      } else {
        ctx.fillStyle = '#182448';
        ctx.fillRect(sx + 18, 36, 18, 174);
        ctx.fillRect(sx + 122, 36, 14, 174);
        ctx.fillStyle = '#1f2e58';
        ctx.fillRect(sx + 21, 36, 4, 174);
        ctx.fillRect(sx + 125, 36, 3, 174);
      }

      // Subtle glowing cavern crystal veins
      const glowPhase = Math.floor(Date.now() / 420 + idx) % 2 === 0;
      if (canGrad) {
        const drawCrystalCluster = (cx: number, cy: number, r: number, h: number) => {
          const cg = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, r);
          cg.addColorStop(0, glowPhase ? 'rgba(90, 232, 255, 0.48)' : 'rgba(70, 200, 245, 0.30)');
          cg.addColorStop(1, 'rgba(20, 90, 140, 0)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();

          // Faceted vector crystal shard
          ctx.fillStyle = glowPhase ? '#3ed4f4' : '#26a0c8';
          ctx.beginPath();
          ctx.moveTo(cx, cy - h);
          ctx.lineTo(cx + 3.2, cy - 1);
          ctx.lineTo(cx + 1.4, cy + h * 0.65);
          ctx.lineTo(cx - 2.2, cy + h * 0.55);
          ctx.lineTo(cx - 3.0, cy - 1);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#d4faff';
          ctx.beginPath();
          ctx.moveTo(cx, cy - h);
          ctx.lineTo(cx - 0.3, cy + h * 0.3);
          ctx.lineTo(cx - 2.5, cy - 1);
          ctx.closePath();
          ctx.fill();
        };
        drawCrystalCluster(sx + 26, 92, 14, 6);
        drawCrystalCluster(sx + 130, 126, 15, 7);
      } else {
        ctx.fillStyle = glowPhase ? '#287898' : '#206080';
        ctx.fillRect(sx + 24, 88, 4, 8);
        ctx.fillRect(sx + 30, 94, 3, 5);
        ctx.fillRect(sx + 128, 122, 4, 9);
        ctx.fillStyle = '#58b8d8';
        ctx.fillRect(sx + 25, 89, 1, 3);
        ctx.fillRect(sx + 129, 123, 1, 3);
      }
    });
  }

  private renderUnderwaterParallax(ctx: CanvasRenderingContext2D, camX: number, waterEndScreenX: number) {
    if (waterEndScreenX <= 0) return;
    const timeSec = Date.now() / 1000;
    const isHd = this.graphicsQuality !== 'classic' && this.sharpHdContours;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, waterEndScreenX, GameEngine.NES_HEIGHT);
    ctx.clip();

    // Layer 1a: Shimmering diagonal surface sunbeams (0.12x parallax)
    this.renderParallaxPeriod(144, camX * 0.12, (sx, idx) => {
      const sway = Math.sin(timeSec * 1.4 + idx) * 6;
      if (isHd && typeof ctx.createLinearGradient === 'function') {
        const beam = ctx.createLinearGradient(sx + 36, 18, sx + 64 + sway, 208);
        beam.addColorStop(0, 'rgba(175, 242, 255, 0.22)');
        beam.addColorStop(0.55, 'rgba(95, 205, 250, 0.08)');
        beam.addColorStop(1, 'rgba(20, 110, 190, 0)');
        ctx.fillStyle = beam;
      } else {
        ctx.fillStyle = 'rgba(130, 215, 255, 0.08)';
      }
      ctx.beginPath();
      ctx.moveTo(sx + 20, 22);
      ctx.lineTo(sx + 54, 22);
      ctx.lineTo(sx + 88 + sway, 208);
      ctx.lineTo(sx + 36 + sway, 208);
      ctx.closePath();
      ctx.fill();
    });

    // Layer 1b: Distant deep-sea trench silhouettes (0.20x parallax)
    this.renderParallaxPeriod(240, camX * 0.20, (sx) => {
      if (isHd && typeof ctx.createLinearGradient === 'function') {
        const trench = ctx.createLinearGradient(0, 126, 0, 208);
        trench.addColorStop(0, '#164bb0');
        trench.addColorStop(1, '#08205f');
        ctx.fillStyle = trench;
      } else {
        ctx.fillStyle = '#0e3694';
      }
      ctx.beginPath();
      ctx.moveTo(sx, 208);
      if (isHd) {
        ctx.quadraticCurveTo(sx + 38, 134, sx + 88, 162);
        ctx.quadraticCurveTo(sx + 144, 114, sx + 196, 158);
        ctx.quadraticCurveTo(sx + 220, 174, sx + 240, 208);
      } else {
        ctx.lineTo(sx + 36, 148);
        ctx.lineTo(sx + 92, 166);
        ctx.lineTo(sx + 148, 128);
        ctx.lineTo(sx + 204, 162);
        ctx.lineTo(sx + 240, 208);
      }
      ctx.closePath();
      ctx.fill();
    });

    // Layer 2: Mid-ground reef silhouettes, swaying kelp & glossy rising bubbles (0.42x parallax)
    this.renderParallaxPeriod(192, camX * 0.42, (sx, idx) => {
      if (isHd && typeof ctx.createLinearGradient === 'function') {
        const reef = ctx.createLinearGradient(0, 174, 0, 210);
        reef.addColorStop(0, '#2772dc');
        reef.addColorStop(1, '#103c94');
        ctx.fillStyle = reef;
      } else {
        ctx.fillStyle = '#1850b8';
      }
      ctx.beginPath();
      ctx.arc(sx + 44, 208, 30, Math.PI, 0);
      ctx.arc(sx + 132, 208, 24, Math.PI, 0);
      ctx.fill();

      if (isHd) {
        // Subtle sunlit reef rim highlight
        ctx.strokeStyle = 'rgba(130, 224, 255, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sx + 44, 208, 29.5, Math.PI + 0.15, -0.35);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sx + 132, 208, 23.5, Math.PI + 0.15, -0.35);
        ctx.stroke();

        // Swaying multi-segment kelp frond
        ctx.strokeStyle = 'rgba(26, 168, 146, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const kx = sx + 162;
        const kSway = Math.sin(timeSec * 1.6 + idx * 1.3) * 6;
        ctx.moveTo(kx, 208);
        ctx.bezierCurveTo(kx + kSway, 184, kx - kSway, 162, kx + kSway * 0.7, 138);
        ctx.stroke();
      }

      // Coral branching silhouette
      ctx.fillStyle = isHd ? '#2864ca' : '#1850b8';
      ctx.fillRect(sx + 90, 168, 6, 40);
      ctx.fillRect(sx + 82, 176, 8, 5);
      ctx.fillRect(sx + 96, 172, 8, 5);
      if (isHd) {
        ctx.fillStyle = 'rgba(180, 236, 255, 0.35)';
        ctx.fillRect(sx + 90, 168, 2, 34);
      }

      // Gentle ambient background bubble
      const bubbleY = 200 - (((timeSec * 18 + Math.abs(idx) * 47) % 156));
      const bx = sx + 62 + Math.sin(timeSec * 2 + idx) * 3;
      if (isHd) {
        ctx.strokeStyle = 'rgba(205, 248, 255, 0.55)';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.arc(bx, bubbleY, 2.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.arc(bx - 0.7, bubbleY - 0.8, 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(184, 244, 255, 0.35)';
        ctx.fillRect(Math.round(bx), Math.round(bubbleY), 3, 3);
      }
    });

    ctx.restore();
  }

  private renderGhostHouseParallax(ctx: CanvasRenderingContext2D, camX: number) {
    const isHd = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    const candleFlicker = Math.sin(Date.now() * 0.011);

    // Layer 1: Distant moonlit haunted towers & attic rafters (0.16x parallax)
    this.renderParallaxPeriod(256, camX * 0.16, (sx, idx) => {
      if (isHd && typeof ctx.createLinearGradient === 'function') {
        const towerGrad = ctx.createLinearGradient(0, 28, 0, 210);
        towerGrad.addColorStop(0, '#1c0f36');
        towerGrad.addColorStop(1, '#0e071a');
        ctx.fillStyle = towerGrad;
      } else {
        ctx.fillStyle = '#120822';
      }
      ctx.fillRect(sx + 24, 58, 40, 152);
      ctx.beginPath();
      ctx.moveTo(sx + 18, 58);
      ctx.lineTo(sx + 44, 26);
      ctx.lineTo(sx + 70, 58);
      ctx.closePath();
      ctx.fill();

      ctx.fillRect(sx + 156, 76, 52, 134);
      ctx.beginPath();
      ctx.moveTo(sx + 150, 76);
      ctx.lineTo(sx + 182, 44);
      ctx.lineTo(sx + 214, 76);
      ctx.closePath();
      ctx.fill();

      // Moonlit gothic arched windows
      if (isHd) {
        const drawGothicWindow = (wx: number, wy: number, ww: number, wh: number) => {
          ctx.fillStyle = '#5368a8';
          ctx.beginPath();
          ctx.moveTo(wx, wy + wh);
          ctx.lineTo(wx, wy + 5);
          ctx.quadraticCurveTo(wx + ww / 2, wy - 4, wx + ww, wy + 5);
          ctx.lineTo(wx + ww, wy + wh);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = 'rgba(205, 224, 255, 0.35)';
          ctx.fillRect(wx + 1.5, wy + 5, ww - 3, wh - 6);
          ctx.fillStyle = '#180c2c';
          ctx.fillRect(wx + ww / 2 - 0.5, wy + 1, 1, wh);
          ctx.fillRect(wx, wy + wh * 0.52, ww, 1);
        };
        drawGothicWindow(sx + 39, 67, 10, 16);
        drawGothicWindow(sx + 177, 86, 10, 16);
        // Subtle moon glow halo around window
        if (typeof ctx.createRadialGradient === 'function') {
          const wg = ctx.createRadialGradient(sx + 44, 75, 2, sx + 44, 75, 22 + (idx % 2) * 4);
          wg.addColorStop(0, 'rgba(165, 195, 255, 0.22)');
          wg.addColorStop(1, 'rgba(110, 140, 220, 0)');
          ctx.fillStyle = wg;
          ctx.beginPath();
          ctx.arc(sx + 44, 75, 24, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = '#2a2454';
        ctx.fillRect(sx + 40, 68, 8, 14);
        ctx.fillRect(sx + 178, 88, 8, 14);
      }
    });

    // Layer 2: Mid-ground gothic hallway pillars, curved arches & flickering candles (0.42x parallax)
    this.renderParallaxPeriod(160, camX * 0.42, (sx) => {
      if (isHd && typeof ctx.createLinearGradient === 'function') {
        const pillarGrad = ctx.createLinearGradient(sx + 12, 0, sx + 28, 0);
        pillarGrad.addColorStop(0, '#140a24');
        pillarGrad.addColorStop(0.35, '#2f1c4f');
        pillarGrad.addColorStop(1, '#140a24');
        ctx.fillStyle = pillarGrad;
      } else {
        ctx.fillStyle = '#1d1032';
      }
      ctx.fillRect(sx + 12, 24, 16, 186);
      ctx.fillRect(sx + 104, 24, 16, 186);

      if (isHd) {
        // Pointed stone arch span
        ctx.fillStyle = '#1d1034';
        ctx.beginPath();
        ctx.moveTo(sx + 28, 24);
        ctx.lineTo(sx + 104, 24);
        ctx.lineTo(sx + 104, 48);
        ctx.quadraticCurveTo(sx + 66, 22, sx + 28, 48);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(128, 102, 184, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx + 28, 48);
        ctx.quadraticCurveTo(sx + 66, 22, sx + 104, 48);
        ctx.stroke();

        // Warm ghostly floating candelabra glow
        if (typeof ctx.createRadialGradient === 'function') {
          const cg = ctx.createRadialGradient(sx + 66, 102, 1, sx + 66, 102, 22 + candleFlicker * 2);
          cg.addColorStop(0, 'rgba(255, 220, 120, 0.25)');
          cg.addColorStop(1, 'rgba(255, 160, 40, 0)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(sx + 66, 102, 24, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#e8d8ff';
        ctx.fillRect(sx + 65, 104, 2, 7);
        ctx.fillStyle = '#ffbe48';
        ctx.beginPath();
        ctx.arc(sx + 66, 102.5 + candleFlicker * 0.5, 1.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(sx + 28, 24, 76, 12);
        ctx.fillStyle = '#2a1848';
        ctx.fillRect(sx + 14, 24, 3, 186);
        ctx.fillRect(sx + 106, 24, 3, 186);
      }

      // Wainscoting lower wall trim & recessed panels
      ctx.fillStyle = '#22133a';
      ctx.fillRect(sx, 174, 160, 36);
      ctx.fillStyle = '#3f2668';
      ctx.fillRect(sx, 174, 160, 2);
      if (isHd) {
        ctx.strokeStyle = 'rgba(104, 72, 152, 0.35)';
        ctx.lineWidth = 1;
        for (let px = 8; px < 152; px += 30) {
          ctx.strokeRect(sx + px, 181, 22, 19);
        }
      }
    });
  }

  private renderCastleParallax(ctx: CanvasRenderingContext2D, camX: number) {
    const isHd = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    const nowMs = Date.now();
    const flicker = Math.floor(nowMs / 120) % 2;
    const smoothFlicker = Math.sin(nowMs * 0.015);

    // Layer 0: Pulsing magma glow near bottom abyss
    if (isHd && typeof ctx.createLinearGradient === 'function') {
      const magma = ctx.createLinearGradient(0, 152, 0, 240);
      magma.addColorStop(0, 'rgba(200, 40, 0, 0)');
      magma.addColorStop(0.65, `rgba(215, 58, 12, ${(0.16 + smoothFlicker * 0.03).toFixed(3)})`);
      magma.addColorStop(1, `rgba(255, 118, 28, ${(0.28 + smoothFlicker * 0.04).toFixed(3)})`);
      ctx.fillStyle = magma;
      ctx.fillRect(0, 152, GameEngine.NES_WIDTH, 88);
    } else {
      ctx.fillStyle = flicker === 0 ? 'rgba(180, 36, 0, 0.14)' : 'rgba(210, 54, 0, 0.18)';
      ctx.fillRect(0, 178, GameEngine.NES_WIDTH, 62);
    }

    // Layer 1: Distant fortress towers, battlements & glowing furnace slits (0.18x parallax)
    this.renderParallaxPeriod(240, camX * 0.18, (sx) => {
      if (isHd && typeof ctx.createLinearGradient === 'function') {
        const stone = ctx.createLinearGradient(0, 58, 0, 210);
        stone.addColorStop(0, '#2a161c');
        stone.addColorStop(1, '#12070a');
        ctx.fillStyle = stone;
      } else {
        ctx.fillStyle = '#16090c';
      }
      ctx.fillRect(sx + 18, 66, 48, 144);
      ctx.fillRect(sx + 18, 58, 10, 8);
      ctx.fillRect(sx + 37, 58, 10, 8);
      ctx.fillRect(sx + 56, 58, 10, 8);

      ctx.fillRect(sx + 132, 84, 60, 126);
      ctx.fillRect(sx + 132, 76, 12, 8);
      ctx.fillRect(sx + 156, 76, 12, 8);
      ctx.fillRect(sx + 180, 76, 12, 8);

      // Slit castle windows glowing warmly
      ctx.fillStyle = isHd ? '#e85d1a' : '#5c1810';
      ctx.fillRect(sx + 39, 82, 6, 14);
      ctx.fillRect(sx + 159, 102, 6, 14);
      if (isHd) {
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(sx + 41, 86, 2, 7);
        ctx.fillRect(sx + 161, 106, 2, 7);
      }
    });

    // Layer 2: Mid-ground stone arches, masonry seams, banners, chains & flickering dungeon torches (0.44x parallax)
    this.renderParallaxPeriod(176, camX * 0.44, (sx) => {
      if (isHd && typeof ctx.createLinearGradient === 'function') {
        const col = ctx.createLinearGradient(sx + 16, 0, sx + 32, 0);
        col.addColorStop(0, '#180e12');
        col.addColorStop(0.32, '#3d272e');
        col.addColorStop(1, '#180e12');
        ctx.fillStyle = col;
      } else {
        ctx.fillStyle = '#24161a';
      }
      ctx.fillRect(sx + 16, 24, 16, 186);
      ctx.fillRect(sx + 112, 24, 16, 186);

      if (isHd) {
        // Horizontal stone masonry courses on columns
        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        for (let my = 38; my < 206; my += 16) {
          ctx.fillRect(sx + 16, my, 16, 1);
          ctx.fillRect(sx + 112, my, 16, 1);
        }
        // Tattered crimson castle banner
        const sway = smoothFlicker * 1.4;
        ctx.fillStyle = '#7c121b';
        ctx.beginPath();
        ctx.moveTo(sx + 46, 28);
        ctx.lineTo(sx + 58, 28);
        ctx.lineTo(sx + 58 + sway, 68);
        ctx.lineTo(sx + 52 + sway, 58);
        ctx.lineTo(sx + 46 + sway, 68);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#d4a020';
        ctx.fillRect(sx + 51, 34, 2, 16);
      } else {
        ctx.fillStyle = '#322026';
        ctx.fillRect(sx + 18, 24, 3, 186);
        ctx.fillRect(sx + 114, 24, 3, 186);
      }

      // Hanging chain silhouette
      ctx.fillStyle = isHd ? '#4c3840' : '#3c2a30';
      for (let cy = 26; cy < 72; cy += 6) {
        ctx.fillRect(sx + 72, cy, 3, 4);
      }

      // Dungeon wall torch with warm radial halo
      if (isHd && typeof ctx.createRadialGradient === 'function') {
        const tg = ctx.createRadialGradient(sx + 73, 98, 2, sx + 73, 98, 28 + smoothFlicker * 3);
        tg.addColorStop(0, 'rgba(255, 198, 72, 0.34)');
        tg.addColorStop(0.5, 'rgba(248, 108, 24, 0.14)');
        tg.addColorStop(1, 'rgba(248, 80, 10, 0)');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(sx + 73, 98, 30, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(248, 152, 40, 0.14)';
        ctx.fillRect(sx + 62, 88, 22, 22);
      }
      ctx.fillStyle = '#4a3228';
      ctx.fillRect(sx + 71, 100, 4, 10);
      ctx.fillStyle = '#f87818';
      ctx.fillRect(sx + 70, 95 + flicker, 6, 5);
      ctx.fillStyle = '#fce068';
      ctx.fillRect(sx + 72, 96 - flicker, 2, 3);
    });
  }

  private renderBonusBackdrop(ctx: CanvasRenderingContext2D, camX: number = 0) {
    // SMW Indigo Bonus Room & Switch Palace Backdrop with diamond checker pattern
    const isHd = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    if (isHd && typeof ctx.createRadialGradient === 'function') {
      const bg = ctx.createRadialGradient(
        GameEngine.NES_WIDTH * 0.5,
        GameEngine.NES_HEIGHT * 0.42,
        18,
        GameEngine.NES_WIDTH * 0.5,
        GameEngine.NES_HEIGHT * 0.5,
        GameEngine.NES_WIDTH * 0.72
      );
      bg.addColorStop(0, '#1f2e6e');
      bg.addColorStop(0.55, this.level?.bgColor || '#101840');
      bg.addColorStop(1, '#070a1c');
      ctx.fillStyle = bg;
    } else {
      ctx.fillStyle = this.level?.bgColor || '#0c1230';
    }
    ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
    const parallaxScroll = camX * 0.25;
    const pulse = isHd ? 0.85 + 0.15 * Math.sin(Date.now() * 0.0025) : 1;
    this.renderParallaxPeriod(32, parallaxScroll, (sx, idx) => {
      for (let rowIdx = 0, y = 32; y < 208; rowIdx++, y += 24) {
        const dx = sx + (rowIdx % 2 === 1 ? 16 : 0);
        if (isHd) {
          const cx = dx + 8;
          const cy = y + 8;
          ctx.fillStyle = `rgba(62, 108, 224, ${(0.22 * pulse).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 6.5);
          ctx.lineTo(cx + 6.5, cy);
          ctx.lineTo(cx, cy + 6.5);
          ctx.lineTo(cx - 6.5, cy);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = `rgba(140, 185, 255, ${(0.28 * pulse).toFixed(3)})`;
          ctx.lineWidth = 0.7;
          ctx.stroke();
          // Upper specular diamond facet
          ctx.fillStyle = 'rgba(180, 215, 255, 0.14)';
          ctx.beginPath();
          ctx.moveTo(cx, cy - 6);
          ctx.lineTo(cx + 3.2, cy - 1);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx - 3.2, cy - 1);
          ctx.closePath();
          ctx.fill();
          if ((idx + rowIdx) % 3 === 0) {
            ctx.fillStyle = 'rgba(255, 255, 240, 0.35)';
            ctx.beginPath();
            ctx.arc(cx, cy, 0.9, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          ctx.fillStyle = 'rgba(48, 84, 176, 0.24)';
          ctx.fillRect(dx + 6, y + 2, 4, 4);
          ctx.fillRect(dx + 2, y + 6, 12, 4);
          ctx.fillRect(dx + 6, y + 10, 4, 4);
          ctx.fillStyle = 'rgba(92, 136, 232, 0.12)';
          ctx.fillRect(dx + 6, y + 6, 4, 4);
        }
      }
    });
  }

  private renderScenery(ctx: CanvasRenderingContext2D) {
    const camX = this.camera.renderX;
    const parallaxScale =
      this.level.bgParallaxMode === 'fixed'
        ? 0
        : this.level.bgParallaxMode === 'fast'
        ? 1.85
        : 1;
    const bgCamX = camX * parallaxScale;

    if (this.level.useBonusBackdrop || this.level.smwNodeId?.startsWith('wiki-switch-')) {
      this.renderBonusBackdrop(ctx, bgCamX);
      return;
    }
    if (this.level.theme === 'underwater') {
      const waterEndScreenX =
        this.hasExitedToDryFinish && this.level.dryFinishStartX !== undefined
          ? 0
          : this.level.dryFinishStartX !== undefined
          ? Math.min(GameEngine.NES_WIDTH, Math.round(this.level.dryFinishStartX - camX))
          : GameEngine.NES_WIDTH;

      // Deep ocean parallax layers clipped to underwater span + sky parallax on dry finale
      this.renderUnderwaterParallax(ctx, bgCamX, waterEndScreenX);
      if (waterEndScreenX < GameEngine.NES_WIDTH) {
        this.renderOverworldParallax(ctx, bgCamX, Math.max(0, waterEndScreenX));
      }

      if (waterEndScreenX > 0) {
        // Animated shimmering top water wave line
        const isHdWater = this.graphicsQuality !== 'classic' && this.sharpHdContours;
        if (isHdWater && typeof ctx.createLinearGradient === 'function') {
          const wt = Date.now() / 360;
          const surfGrad = ctx.createLinearGradient(0, 0, 0, 29);
          surfGrad.addColorStop(0, '#58b4ff');
          surfGrad.addColorStop(0.7, '#2d8eff');
          surfGrad.addColorStop(1, '#1864d0');
          ctx.fillStyle = surfGrad;
          ctx.fillRect(0, 0, waterEndScreenX, 26);

          ctx.beginPath();
          ctx.moveTo(0, 26);
          for (let wx = 0; wx <= waterEndScreenX; wx += 4) {
            const wy = 24.5 + Math.sin(wt + wx * 0.14) * 1.8;
            ctx.lineTo(wx, wy);
          }
          ctx.lineTo(waterEndScreenX, 29);
          ctx.lineTo(0, 29);
          ctx.closePath();
          ctx.fillStyle = 'rgba(116, 224, 255, 0.72)';
          ctx.fill();

          ctx.beginPath();
          for (let wx = 0; wx <= waterEndScreenX; wx += 4) {
            const wy = 24.5 + Math.sin(wt + wx * 0.14) * 1.8;
            if (wx === 0) ctx.moveTo(wx, wy);
            else ctx.lineTo(wx, wy);
          }
          ctx.strokeStyle = 'rgba(220, 252, 255, 0.95)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else {
          const phase = Math.floor(Date.now() / 160);
          ctx.fillStyle = '#3898ff';
          ctx.fillRect(0, 0, waterEndScreenX, 26);
          for (let wx = 0; wx < waterEndScreenX; wx += 8) {
            const offset = ((wx / 8 + phase) % 2 === 0) ? 0 : 2;
            ctx.fillStyle = '#74d8ff';
            ctx.fillRect(wx, 24 + offset, 6, 2);
            ctx.fillStyle = '#b8f4ff';
            ctx.fillRect(wx + 1, 24 + offset, 3, 1);
          }
        }
      }

      this.sceneries.forEach(s => {
        const sx = Math.round(s.x - camX);
        if (sx < -80 || sx > GameEngine.NES_WIDTH + 80) return;

        if (s.type === 'seaweed_tall') {
          if (waterEndScreenX > 0) this.drawSeaweed(ctx, sx, s.y, 44);
        } else if (s.type === 'seaweed_short') {
          if (waterEndScreenX > 0) this.drawSeaweed(ctx, sx, s.y, 26);
        } else if (s.type === 'cloud_med') {
          this.drawCloud(ctx, Math.round(s.x - bgCamX * 0.65), s.y, 32);
        } else if (s.type === 'bush_small') {
          this.drawBush(ctx, sx, s.y, 32);
        }
      });
      return;
    }

    if (this.level.theme === 'underground') {
      const dryScreenX =
        this.hasExitedToDryFinish && this.level.dryFinishStartX !== undefined
          ? 0
          : this.level.dryFinishStartX !== undefined
          ? Math.round(this.level.dryFinishStartX - camX)
          : GameEngine.NES_WIDTH;
      if (dryScreenX > 0) {
        ctx.save();
        if (dryScreenX < GameEngine.NES_WIDTH) {
          ctx.beginPath();
          ctx.rect(0, 0, dryScreenX, GameEngine.NES_HEIGHT);
          ctx.clip();
        }
        this.renderUndergroundParallax(ctx, bgCamX);
        ctx.restore();
      }
      if (dryScreenX < GameEngine.NES_WIDTH) {
        this.renderOverworldParallax(ctx, bgCamX, Math.max(0, dryScreenX));
        this.sceneries.forEach(s => {
          const sx = Math.round(s.x - camX);
          if (sx < -80 || sx > GameEngine.NES_WIDTH + 80) return;
          if (s.type === 'cloud_med') this.drawCloud(ctx, Math.round(s.x - bgCamX * 0.65), s.y, 32);
          else if (s.type === 'bush_small') this.drawBush(ctx, sx, s.y, 32);
        });
      }
      return;
    }

    if (this.level.theme === 'castle') {
      const dryScreenX =
        this.hasExitedToDryFinish && this.level.dryFinishStartX !== undefined
          ? 0
          : this.level.dryFinishStartX !== undefined
          ? Math.round(this.level.dryFinishStartX - camX)
          : GameEngine.NES_WIDTH;
      if (dryScreenX > 0) {
        this.renderCastleParallax(ctx, bgCamX);
      }
      if (dryScreenX < GameEngine.NES_WIDTH) {
        this.renderOverworldParallax(ctx, bgCamX, Math.max(0, dryScreenX));
        this.sceneries.forEach(s => {
          const sx = Math.round(s.x - camX);
          if (sx < -80 || sx > GameEngine.NES_WIDTH + 80) return;
          if (s.type === 'cloud_med') this.drawCloud(ctx, Math.round(s.x - bgCamX * 0.65), s.y, 32);
          else if (s.type === 'bush_small') this.drawBush(ctx, sx, s.y, 32);
        });
      }
      return;
    }

    if (this.level.theme === 'ghost_house') {
      const dryScreenX =
        this.hasExitedToDryFinish && this.level.dryFinishStartX !== undefined
          ? 0
          : this.level.dryFinishStartX !== undefined
          ? Math.round(this.level.dryFinishStartX - camX)
          : GameEngine.NES_WIDTH;
      if (dryScreenX < GameEngine.NES_WIDTH) {
        this.renderOverworldParallax(ctx, bgCamX, Math.max(0, dryScreenX));
        this.sceneries.forEach(s => {
          const sx = Math.round(s.x - camX);
          if (sx < -80 || sx > GameEngine.NES_WIDTH + 80) return;
          if (s.type === 'cloud_med') this.drawCloud(ctx, Math.round(s.x - bgCamX * 0.65), s.y, 32);
          else if (s.type === 'bush_small') this.drawBush(ctx, sx, s.y, 32);
        });
      }
      if (dryScreenX <= 0) {
        return;
      }
      ctx.save();
      if (dryScreenX < GameEngine.NES_WIDTH) {
        ctx.beginPath();
        ctx.rect(0, 0, dryScreenX, GameEngine.NES_HEIGHT);
        ctx.clip();
      }
      this.renderGhostHouseParallax(ctx, bgCamX);
      const flicker = Math.floor(Date.now() / 140) % 2;
      const mistShift = Math.sin(Date.now() / 900) * 6;
      this.sceneries.forEach(s => {
        const parallaxFactor =
          s.type === 'ghost_window' || s.type === 'ghost_portrait' ? 0.78 : 0.9;
        const sx = Math.round(s.x - bgCamX * parallaxFactor);
        if (sx < -80 || sx > GameEngine.NES_WIDTH + 80) return;

        const isHdGhost = this.graphicsQuality !== 'classic' && this.sharpHdContours && typeof ctx.createRadialGradient === 'function' && typeof ctx.createLinearGradient === 'function';
        if (s.type === 'ghost_window') {
          if (isHdGhost) {
            // Ornate moonlit Gothic arched window with soft moonlight bloom
            ctx.fillStyle = '#1b0f2f';
            ctx.fillRect(sx - 2, s.y + 8, 28, 38);
            ctx.beginPath();
            ctx.arc(sx + 12, s.y + 10, 14, Math.PI, 0);
            ctx.fill();

            const glassG = ctx.createLinearGradient(0, s.y, 0, s.y + 44);
            glassG.addColorStop(0, '#364488');
            glassG.addColorStop(0.55, '#1e2758');
            glassG.addColorStop(1, '#121434');
            ctx.fillStyle = glassG;
            ctx.fillRect(sx + 1, s.y + 10, 22, 33);
            ctx.beginPath();
            ctx.arc(sx + 12, s.y + 10, 11, Math.PI, 0);
            ctx.fill();

            const moonGlow = ctx.createRadialGradient(sx + 15, s.y + 12, 1.5, sx + 15, s.y + 12, 13);
            moonGlow.addColorStop(0, 'rgba(232, 240, 255, 0.95)');
            moonGlow.addColorStop(0.45, 'rgba(168, 192, 255, 0.42)');
            moonGlow.addColorStop(1, 'rgba(90, 110, 200, 0)');
            ctx.fillStyle = moonGlow;
            ctx.beginPath();
            ctx.arc(sx + 15, s.y + 12, 13, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#e8f0ff';
            ctx.beginPath();
            ctx.arc(sx + 15, s.y + 12, 3.6, 0, Math.PI * 2);
            ctx.fill();

            // Slender gothic mullions
            ctx.strokeStyle = '#120820';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(sx + 12, s.y - 1);
            ctx.lineTo(sx + 12, s.y + 43);
            ctx.moveTo(sx + 1, s.y + 24);
            ctx.lineTo(sx + 23, s.y + 24);
            ctx.stroke();
            ctx.strokeStyle = '#4e3876';
            ctx.lineWidth = 1.0;
            ctx.strokeRect(sx - 2, s.y + 8, 28, 38);
          } else {
            // Moonlit Gothic Arched Window
            ctx.fillStyle = '#24143c';
            ctx.fillRect(sx - 2, s.y + 8, 28, 38);
            ctx.beginPath();
            ctx.arc(sx + 12, s.y + 10, 14, Math.PI, 0);
            ctx.fill();
            ctx.fillStyle = '#1f2858';
            ctx.fillRect(sx + 1, s.y + 10, 22, 33);
            ctx.beginPath();
            ctx.arc(sx + 12, s.y + 10, 11, Math.PI, 0);
            ctx.fill();
            // Pale moon glow
            ctx.fillStyle = '#c8d4ff';
            ctx.beginPath();
            ctx.arc(sx + 15, s.y + 12, 4, 0, Math.PI * 2);
            ctx.fill();
            // Window mullions
            ctx.fillStyle = '#140822';
            ctx.fillRect(sx + 11, s.y, 2, 44);
            ctx.fillRect(sx + 1, s.y + 24, 22, 2);
          }
        } else if (s.type === 'ghost_chandelier') {
          if (isHdGhost) {
            const cPulse = 0.85 + 0.15 * Math.sin(Date.now() / 110 + s.x);
            const warmBloom = ctx.createRadialGradient(sx + 11, s.y + 6, 2, sx + 11, s.y + 6, 24);
            warmBloom.addColorStop(0, `rgba(255, 226, 128, ${(0.38 * cPulse).toFixed(3)})`);
            warmBloom.addColorStop(0.55, `rgba(248, 178, 72, ${(0.14 * cPulse).toFixed(3)})`);
            warmBloom.addColorStop(1, 'rgba(200, 110, 20, 0)');
            ctx.fillStyle = warmBloom;
            ctx.beginPath();
            ctx.arc(sx + 11, s.y + 6, 24, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = '#6c5090';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(sx + 11, s.y);
            ctx.lineTo(sx + 11, s.y + 12);
            ctx.moveTo(sx + 3, s.y + 8);
            ctx.quadraticCurveTo(sx + 11, s.y + 15, sx + 19, s.y + 8);
            ctx.stroke();

            // Wax candles & glowing tear-drop flames
            const drawCandle = (cx: number, cy: number, phaseOff: number) => {
              ctx.fillStyle = '#f2ead8';
              ctx.fillRect(cx - 1, cy, 2, 4);
              const fy = cy - 2 + Math.sin(Date.now() / 95 + phaseOff) * 0.6;
              ctx.fillStyle = '#ff9828';
              ctx.beginPath();
              ctx.ellipse(cx, fy, 1.4, 2.2, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#fff8c8';
              ctx.beginPath();
              ctx.arc(cx, fy + 0.4, 0.85, 0, Math.PI * 2);
              ctx.fill();
            };
            drawCandle(sx + 3, s.y + 5, 0);
            drawCandle(sx + 11, s.y + 3, 2.1);
            drawCandle(sx + 19, s.y + 5, 4.2);
          } else {
            // Hanging Candle Chandelier
            ctx.fillStyle = '#3c2a58';
            ctx.fillRect(sx + 10, s.y, 2, 10);
            ctx.fillRect(sx + 2, s.y + 10, 18, 3);
            ctx.fillRect(sx + 2, s.y + 6, 2, 5);
            ctx.fillRect(sx + 10, s.y + 4, 2, 7);
            ctx.fillRect(sx + 18, s.y + 6, 2, 5);
            // Flickering candle flames
            ctx.fillStyle = '#f8d850';
            ctx.fillRect(sx + 2, s.y + 3 + flicker, 2, 3);
            ctx.fillRect(sx + 10, s.y + 1 + (1 - flicker), 2, 3);
            ctx.fillRect(sx + 18, s.y + 3 + flicker, 2, 3);
            ctx.fillStyle = 'rgba(248, 216, 80, 0.14)';
            ctx.fillRect(sx - 2, s.y, 26, 16);
          }
        } else if (s.type === 'ghost_portrait') {
          if (isHdGhost) {
            const frameG = ctx.createLinearGradient(sx, s.y, sx + 20, s.y + 24);
            frameG.addColorStop(0, '#9c78b8');
            frameG.addColorStop(0.5, '#5a3c74');
            frameG.addColorStop(1, '#2c1840');
            ctx.fillStyle = frameG;
            ctx.fillRect(sx, s.y, 20, 24);
            ctx.fillStyle = '#180e28';
            ctx.fillRect(sx + 2.2, s.y + 2.2, 15.6, 19.6);
            // Eerie ghostly silhouette & glowing eyes
            ctx.fillStyle = 'rgba(136, 120, 182, 0.8)';
            ctx.beginPath();
            ctx.ellipse(sx + 10, s.y + 10.5, 4.2, 5.0, 0, 0, Math.PI * 2);
            ctx.fill();
            const eyeG = ctx.createRadialGradient(sx + 10, s.y + 10, 0.5, sx + 10, s.y + 10, 5.5);
            eyeG.addColorStop(0, 'rgba(255, 112, 188, 0.45)');
            eyeG.addColorStop(1, 'rgba(255, 112, 188, 0)');
            ctx.fillStyle = eyeG;
            ctx.beginPath();
            ctx.arc(sx + 10, s.y + 10, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ff98c8';
            ctx.beginPath();
            ctx.arc(sx + 8.5, s.y + 9.8, 0.9, 0, Math.PI * 2);
            ctx.arc(sx + 11.5, s.y + 9.8, 0.9, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Haunted Framed Painting
            ctx.fillStyle = '#4a3260';
            ctx.fillRect(sx, s.y, 20, 24);
            ctx.fillStyle = '#1c102e';
            ctx.fillRect(sx + 2, s.y + 2, 16, 20);
            ctx.fillStyle = '#7868a0';
            ctx.fillRect(sx + 6, s.y + 6, 8, 8);
            ctx.fillStyle = '#f888b8';
            ctx.fillRect(sx + 8, s.y + 9, 1, 1);
            ctx.fillRect(sx + 11, s.y + 9, 1, 1);
          }
        } else if (s.type === 'ghost_mist') {
          if (isHdGhost) {
            const mx = sx + 22 + mistShift;
            const mg = ctx.createRadialGradient(mx, s.y + 4, 2, mx, s.y + 4, 28);
            mg.addColorStop(0, 'rgba(168, 128, 232, 0.24)');
            mg.addColorStop(1, 'rgba(110, 72, 178, 0)');
            ctx.fillStyle = mg;
            ctx.beginPath();
            ctx.ellipse(mx, s.y + 4, 28, 10, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = 'rgba(130, 88, 190, 0.18)';
            ctx.fillRect(Math.round(sx + mistShift), s.y, 44, 12);
            ctx.fillRect(Math.round(sx + 10 + mistShift), s.y - 4, 26, 6);
          }
        }
      });
      ctx.restore();
      return;
    }

    if (this.level.theme === 'desert') {
      this.renderDesertParallax(ctx, bgCamX);
      return;
    }

    if (this.level.theme === 'snow') {
      this.renderSnowParallax(ctx, bgCamX);
      return;
    }

    if (this.level.theme === 'sky') {
      this.renderSkyParallax(ctx, bgCamX);
      return;
    }

    if (this.level.theme === 'forest') {
      this.renderForestParallax(ctx, bgCamX);
      return;
    }

    if (this.level.theme === 'volcano') {
      this.renderVolcanoParallax(ctx, bgCamX);
      return;
    }

    if (this.level.theme === 'night') {
      this.renderNightParallax(ctx, bgCamX);
      return;
    }

    if (this.level.theme === 'sunset') {
      this.renderSunsetParallax(ctx, bgCamX);
      return;
    }

    if (this.level.theme === 'star_world') {
      this.renderStarWorldParallax(ctx, bgCamX);
      return;
    }

    if (this.level.theme !== 'overworld') return;

    this.renderOverworldParallax(ctx, bgCamX);

    // Clouds scroll at 0.58x, midground hills at 0.78x, foreground bushes at 1.0x
    this.sceneries.forEach(s => {
      if (s.type === 'cloud_med' || s.type === 'cloud_large') {
        const sx = Math.round(s.x - bgCamX * 0.58);
        if (sx < -80 || sx > GameEngine.NES_WIDTH + 80) return;
        this.drawCloud(ctx, sx, s.y, s.type === 'cloud_large' ? 48 : 32);
      } else if (s.type === 'hill_large' || s.type === 'hill_small') {
        const sx = Math.round(s.x - bgCamX * 0.78);
        if (sx < -80 || sx > GameEngine.NES_WIDTH + 80) return;
        this.drawHill(ctx, sx, s.y, s.type === 'hill_large' ? 48 : 32, s.type === 'hill_large' ? 35 : 20);
      } else {
        const sx = Math.round(s.x - camX);
        if (sx < -80 || sx > GameEngine.NES_WIDTH + 80) return;
        if (s.type === 'bush_large') {
          this.drawBush(ctx, sx, s.y, 48);
        } else if (s.type === 'bush_small') {
          this.drawBush(ctx, sx, s.y, 32);
        }
      }
    });
  }

  private renderDesertParallax(ctx: CanvasRenderingContext2D, camX: number) {
    const timeSec = Date.now() / 1000;
    const isHdArt = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    const canGrad = isHdArt && typeof ctx.createLinearGradient === 'function' && typeof ctx.createRadialGradient === 'function';
    // Layer 0: Warm sun & golden haze
    if (canGrad) {
      const haze = ctx.createLinearGradient(0, 118, 0, 212);
      haze.addColorStop(0, 'rgba(248, 200, 96, 0)');
      haze.addColorStop(0.5, 'rgba(252, 208, 110, 0.44)');
      haze.addColorStop(1, 'rgba(255, 236, 168, 0.72)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, 118, GameEngine.NES_WIDTH, 94);

      const sunHalo = ctx.createRadialGradient(204, 52, 8, 204, 52, 52);
      sunHalo.addColorStop(0, 'rgba(255, 252, 224, 0.98)');
      sunHalo.addColorStop(0.38, 'rgba(255, 230, 140, 0.42)');
      sunHalo.addColorStop(1, 'rgba(255, 200, 90, 0)');
      ctx.fillStyle = sunHalo;
      ctx.beginPath();
      ctx.arc(204, 52, 52, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#f8c860';
      ctx.fillRect(0, 146, GameEngine.NES_WIDTH, 32);
      ctx.fillStyle = '#f8d888';
      ctx.fillRect(0, 178, GameEngine.NES_WIDTH, 34);
    }
    ctx.fillStyle = '#fff4b0';
    ctx.beginPath();
    ctx.arc(204, 52, 16, 0, Math.PI * 2);
    ctx.fill();

    // Layer 1: Distant pyramids (0.16x parallax)
    this.renderParallaxPeriod(240, camX * 0.16, (sx) => {
      if (canGrad) {
        const drawPyramid = (baseX: number, topY: number, halfW: number, litCol: string, shadeCol: string) => {
          const shadowG = ctx.createLinearGradient(baseX, topY, baseX + halfW, 208);
          shadowG.addColorStop(0, shadeCol);
          shadowG.addColorStop(1, '#8c4c1c');
          ctx.fillStyle = shadowG;
          ctx.beginPath();
          ctx.moveTo(baseX - halfW, 208);
          ctx.lineTo(baseX, topY);
          ctx.lineTo(baseX + halfW, 208);
          ctx.closePath();
          ctx.fill();

          const litG = ctx.createLinearGradient(baseX - halfW, 208, baseX, topY);
          litG.addColorStop(0, '#c47a32');
          litG.addColorStop(1, litCol);
          ctx.fillStyle = litG;
          ctx.beginPath();
          ctx.moveTo(baseX, topY);
          ctx.lineTo(baseX, 208);
          ctx.lineTo(baseX - halfW, 208);
          ctx.closePath();
          ctx.fill();

          // Subtle stepped sandstone stone courses
          ctx.strokeStyle = 'rgba(110, 56, 18, 0.22)';
          ctx.lineWidth = 0.6;
          for (let py = topY + 14; py < 204; py += 12) {
            const frac = (py - topY) / (208 - topY);
            ctx.beginPath();
            ctx.moveTo(baseX - halfW * frac, py);
            ctx.lineTo(baseX + halfW * frac, py);
            ctx.stroke();
          }

          // Sunlit sharp pyramid edge
          ctx.strokeStyle = 'rgba(255, 240, 178, 0.55)';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(baseX - halfW, 208);
          ctx.lineTo(baseX, topY);
          ctx.stroke();
        };
        drawPyramid(sx + 68, 118, 58, '#f4ba64', '#c2742c');
        drawPyramid(sx + 182, 134, 50, '#eaa854', '#ac6424');
      } else {
        ctx.fillStyle = '#c88038';
        ctx.beginPath();
        ctx.moveTo(sx + 10, 208);
        ctx.lineTo(sx + 68, 118);
        ctx.lineTo(sx + 126, 208);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e09c48';
        ctx.beginPath();
        ctx.moveTo(sx + 68, 118);
        ctx.lineTo(sx + 68, 208);
        ctx.lineTo(sx + 10, 208);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#b87030';
        ctx.beginPath();
        ctx.moveTo(sx + 132, 208);
        ctx.lineTo(sx + 182, 134);
        ctx.lineTo(sx + 232, 208);
        ctx.closePath();
        ctx.fill();
      }
    });

    // Layer 2: Rolling sand dunes & saguaro cacti (0.42x parallax)
    this.renderParallaxPeriod(192, camX * 0.42, (sx, idx) => {
      if (canGrad) {
        const duneG = ctx.createLinearGradient(0, 160, 0, 214);
        duneG.addColorStop(0, '#ffd47e');
        duneG.addColorStop(0.45, '#e8a84a');
        duneG.addColorStop(1, '#b87428');
        ctx.fillStyle = duneG;
        ctx.beginPath();
        ctx.arc(sx + 48, 214, 48, Math.PI, 0);
        ctx.arc(sx + 144, 216, 54, Math.PI, 0);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 246, 204, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(sx + 48, 214, 47.4, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sx + 144, 216, 53.4, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();

        // Smooth rounded ribbed saguaro cactus
        const cx = sx + 92 + ((Math.abs(idx) * 17) % 24);
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#144424';
        ctx.lineWidth = 7.4;
        ctx.beginPath();
        ctx.moveTo(cx + 3, 204);
        ctx.lineTo(cx + 3, 170);
        ctx.moveTo(cx + 2, 180);
        ctx.lineTo(cx - 4, 180);
        ctx.lineTo(cx - 4, 172);
        ctx.moveTo(cx + 4, 184);
        ctx.lineTo(cx + 10, 184);
        ctx.lineTo(cx + 10, 174);
        ctx.stroke();

        ctx.strokeStyle = '#2d9a4e';
        ctx.lineWidth = 5.0;
        ctx.stroke();

        ctx.strokeStyle = '#68d878';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + 1.8, 201);
        ctx.lineTo(cx + 1.8, 171);
        ctx.moveTo(cx - 4.8, 179);
        ctx.lineTo(cx - 4.8, 172.5);
        ctx.moveTo(cx + 9.2, 183);
        ctx.lineTo(cx + 9.2, 174.5);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = '#e8aa50';
        ctx.beginPath();
        ctx.arc(sx + 48, 214, 48, Math.PI, 0);
        ctx.arc(sx + 144, 216, 54, Math.PI, 0);
        ctx.fill();
        const cx = sx + 92 + ((Math.abs(idx) * 17) % 24);
        ctx.fillStyle = '#2c8848';
        ctx.fillRect(cx, 168, 6, 36);
        ctx.fillRect(cx - 5, 178, 5, 4);
        ctx.fillRect(cx - 5, 170, 3, 10);
        ctx.fillRect(cx + 6, 182, 5, 4);
        ctx.fillRect(cx + 8, 173, 3, 12);
      }
    });

    // Gentle drifting heat shimmer specks
    this.renderParallaxPeriod(128, camX * 0.25 + timeSec * 12, (sx, idx) => {
      if (canGrad) {
        const hx = sx + ((Math.abs(idx) * 29) % 90);
        const hy = 84 + ((Math.abs(idx) * 11) % 36);
        const hg = ctx.createRadialGradient(hx + 4, hy, 0.5, hx + 4, hy, 6);
        hg.addColorStop(0, 'rgba(255, 250, 212, 0.42)');
        hg.addColorStop(1, 'rgba(255, 232, 160, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.ellipse(hx + 4, hy, 8, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 248, 200, 0.35)';
        ctx.fillRect(sx + ((Math.abs(idx) * 29) % 90), 84 + ((Math.abs(idx) * 11) % 36), 6, 2);
      }
    });
  }

  private renderSnowParallax(ctx: CanvasRenderingContext2D, camX: number) {
    const timeSec = Date.now() / 1000;
    const isHdArt = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    const canGrad = isHdArt && typeof ctx.createLinearGradient === 'function';
    // Layer 0: Crisp winter horizon mist
    if (canGrad) {
      const mist = ctx.createLinearGradient(0, 120, 0, 212);
      mist.addColorStop(0, 'rgba(170, 216, 255, 0)');
      mist.addColorStop(0.55, 'rgba(186, 224, 255, 0.46)');
      mist.addColorStop(1, 'rgba(236, 248, 255, 0.78)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, 120, GameEngine.NES_WIDTH, 92);
    } else {
      ctx.fillStyle = '#9cccf8';
      ctx.fillRect(0, 140, GameEngine.NES_WIDTH, 72);
    }

    // Layer 1: Glacial alpine peaks (0.18x parallax)
    this.renderParallaxPeriod(240, camX * 0.18, (sx) => {
      if (canGrad) {
        const peakG = ctx.createLinearGradient(0, 106, 0, 208);
        peakG.addColorStop(0, '#80b0e6');
        peakG.addColorStop(0.55, '#5484c4');
        peakG.addColorStop(1, '#365e9c');
        ctx.fillStyle = peakG;
      } else {
        ctx.fillStyle = '#5c8cc8';
      }
      ctx.beginPath();
      ctx.moveTo(sx, 208);
      ctx.lineTo(sx + 56, 106);
      ctx.lineTo(sx + 112, 208);
      ctx.lineTo(sx + 174, 120);
      ctx.lineTo(sx + 240, 208);
      ctx.closePath();
      ctx.fill();

      if (canGrad) {
        ctx.fillStyle = 'rgba(220, 242, 255, 0.28)';
        ctx.beginPath();
        ctx.moveTo(sx, 208);
        ctx.lineTo(sx + 56, 106);
        ctx.lineTo(sx + 56, 208);
        ctx.closePath();
        ctx.moveTo(sx + 112, 208);
        ctx.lineTo(sx + 174, 120);
        ctx.lineTo(sx + 174, 208);
        ctx.closePath();
        ctx.fill();
      }

      // Snow caps
      ctx.fillStyle = canGrad ? '#f6fcff' : '#eef8ff';
      ctx.beginPath();
      ctx.moveTo(sx + 56, 106);
      ctx.lineTo(sx + 74, 134);
      ctx.lineTo(sx + 58, 128);
      ctx.lineTo(sx + 40, 134);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx + 174, 120);
      ctx.lineTo(sx + 190, 144);
      ctx.lineTo(sx + 174, 138);
      ctx.lineTo(sx + 158, 146);
      ctx.closePath();
      ctx.fill();
    });

    // Layer 2: Frosted pine silhouettes & snowbanks (0.42x parallax)
    this.renderParallaxPeriod(160, camX * 0.42, (sx) => {
      if (canGrad) {
        const bankG = ctx.createLinearGradient(0, 168, 0, 214);
        bankG.addColorStop(0, '#f4fbff');
        bankG.addColorStop(0.55, '#d2ecff');
        bankG.addColorStop(1, '#9cc8f0');
        ctx.fillStyle = bankG;
      } else {
        ctx.fillStyle = '#cce8ff';
      }
      ctx.beginPath();
      ctx.arc(sx + 40, 214, 42, Math.PI, 0);
      ctx.arc(sx + 120, 214, 48, Math.PI, 0);
      ctx.fill();

      const drawPine = (px: number, py: number) => {
        if (canGrad) {
          // Layered frosted alpine pine
          const drawTier = (ty: number, halfW: number, h: number) => {
            ctx.fillStyle = '#184c4c';
            ctx.beginPath();
            ctx.moveTo(px + 10, ty - h);
            ctx.lineTo(px + 10 - halfW, ty);
            ctx.lineTo(px + 10 + halfW, ty);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#eaf8ff';
            ctx.beginPath();
            ctx.moveTo(px + 10, ty - h);
            ctx.lineTo(px + 10 - halfW * 0.62, ty - h * 0.36);
            ctx.lineTo(px + 10 + halfW * 0.62, ty - h * 0.36);
            ctx.closePath();
            ctx.fill();
          };
          drawTier(py, 11, 13);
          drawTier(py - 9, 9, 12);
          drawTier(py - 18, 6.5, 11);
        } else {
          ctx.fillStyle = '#205858';
          ctx.beginPath();
          ctx.moveTo(px + 10, py - 28);
          ctx.lineTo(px, py);
          ctx.lineTo(px + 20, py);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#eef8ff';
          ctx.beginPath();
          ctx.moveTo(px + 10, py - 28);
          ctx.lineTo(px + 5, py - 16);
          ctx.lineTo(px + 15, py - 16);
          ctx.closePath();
          ctx.fill();
        }
      };
      drawPine(sx + 24, 186);
      drawPine(sx + 104, 184);
    });

    // Ambient falling snowflakes
    for (let i = 0; i < (isHdArt ? 32 : 24); i++) {
      const fx = ((i * 37 + timeSec * 14 - camX * 0.3 + (isHdArt ? Math.sin(timeSec * 1.4 + i) * 6 : 0)) % GameEngine.NES_WIDTH);
      const sx = fx < 0 ? fx + GameEngine.NES_WIDTH : fx;
      const fy = ((i * 23 + timeSec * (18 + (i % 3) * 6)) % (GameEngine.NES_HEIGHT - 24));
      if (isHdArt) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.88)' : 'rgba(216, 240, 255, 0.65)';
        ctx.beginPath();
        ctx.arc(sx, fy, 0.75 + (i % 3) * 0.35, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#d8f0ff';
        ctx.fillRect(Math.floor(sx), Math.floor(fy), 2, 2);
      }
    }
  }

  private renderSkyParallax(ctx: CanvasRenderingContext2D, camX: number) {
    const timeSec = Date.now() / 1000;
    const isHdArt = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    const canGrad = isHdArt && typeof ctx.createLinearGradient === 'function';
    // Lower atmospheric cloud sea
    if (canGrad) {
      const seaG = ctx.createLinearGradient(0, 128, 0, 240);
      seaG.addColorStop(0, 'rgba(168, 216, 255, 0)');
      seaG.addColorStop(0.35, 'rgba(168, 216, 255, 0.62)');
      seaG.addColorStop(1, '#dcf0ff');
      ctx.fillStyle = seaG;
      ctx.fillRect(0, 128, GameEngine.NES_WIDTH, 112);
    } else {
      ctx.fillStyle = '#a8d8ff';
      ctx.fillRect(0, 152, GameEngine.NES_WIDTH, 88);
    }

    // Distant floating cloud islands (0.18x parallax)
    this.renderParallaxPeriod(200, camX * 0.18 + timeSec * 6, (sx, idx) => {
      const y = 52 + ((Math.abs(idx) * 23) % 44);
      if (canGrad) {
        const cg = ctx.createLinearGradient(0, y - 12, 0, y + 22);
        cg.addColorStop(0, '#ffffff');
        cg.addColorStop(0.68, '#eef7ff');
        cg.addColorStop(1, '#bcdcf8');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(sx + 24, y + 10, 14, 0, Math.PI * 2);
        ctx.arc(sx + 44, y + 6, 18, 0, Math.PI * 2);
        ctx.arc(sx + 64, y + 10, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath();
        ctx.arc(sx + 44, y + 5, 13.5, Math.PI * 1.15, Math.PI * 1.85);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx + 24, y + 10, 14, 0, Math.PI * 2);
        ctx.arc(sx + 44, y + 6, 18, 0, Math.PI * 2);
        ctx.arc(sx + 64, y + 10, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d4ecff';
        ctx.fillRect(sx + 16, y + 14, 56, 8);
      }
    });

    // Midground giant puffy cloud banks at horizon (0.40x parallax)
    this.renderParallaxPeriod(128, camX * 0.40, (sx) => {
      if (canGrad) {
        const bg = ctx.createLinearGradient(0, 160, 0, 240);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(0.55, '#eaf5ff');
        bg.addColorStop(1, '#c4e2fc');
        ctx.fillStyle = bg;
      } else {
        ctx.fillStyle = '#eef8ff';
      }
      ctx.beginPath();
      ctx.arc(sx + 24, 198, 28, Math.PI, 0);
      ctx.arc(sx + 68, 194, 34, Math.PI, 0);
      ctx.arc(sx + 110, 200, 24, Math.PI, 0);
      ctx.rect(sx, 198, 128, 42);
      ctx.fill();
      if (canGrad) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(sx + 68, 194, 33, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx, 198, 128, 42);
      }
    });
  }

  private renderForestParallax(ctx: CanvasRenderingContext2D, camX: number) {
    const timeSec = Date.now() / 1000;
    const isHdArt = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    const canGrad = isHdArt && typeof ctx.createLinearGradient === 'function' && typeof ctx.createRadialGradient === 'function';
    // Deep forest mist backdrop
    if (canGrad) {
      const fBg = ctx.createLinearGradient(0, 24, 0, 212);
      fBg.addColorStop(0, '#0a2a1c');
      fBg.addColorStop(0.55, '#144c30');
      fBg.addColorStop(1, '#226c40');
      ctx.fillStyle = fBg;
      ctx.fillRect(0, 24, GameEngine.NES_WIDTH, 188);
    } else {
      ctx.fillStyle = '#14442c';
      ctx.fillRect(0, 32, GameEngine.NES_WIDTH, 180);
    }

    // Layer 1: Distant giant ancient trunks & canopy arches (0.20x parallax)
    this.renderParallaxPeriod(192, camX * 0.20, (sx) => {
      if (canGrad) {
        const drawTrunk = (tx: number, w: number) => {
          const tg = ctx.createLinearGradient(tx, 0, tx + w, 0);
          tg.addColorStop(0, '#102418');
          tg.addColorStop(0.35, '#2b4f34');
          tg.addColorStop(0.85, '#17301e');
          tg.addColorStop(1, '#0c1c12');
          ctx.fillStyle = tg;
          ctx.beginPath();
          ctx.moveTo(tx - 4, 212);
          ctx.quadraticCurveTo(tx + 2, 168, tx + 2, 24);
          ctx.lineTo(tx + w - 2, 24);
          ctx.quadraticCurveTo(tx + w - 2, 168, tx + w + 4, 212);
          ctx.closePath();
          ctx.fill();
        };
        drawTrunk(sx + 20, 26);
        drawTrunk(sx + 116, 30);

        const canG = ctx.createLinearGradient(0, 20, 0, 82);
        canG.addColorStop(0, '#0c301c');
        canG.addColorStop(1, '#227240');
        ctx.fillStyle = canG;
        ctx.beginPath();
        ctx.arc(sx + 32, 38, 38, 0, Math.PI);
        ctx.arc(sx + 130, 34, 44, 0, Math.PI);
        ctx.fill();
      } else {
        ctx.fillStyle = '#1e3824';
        ctx.fillRect(sx + 20, 24, 24, 188);
        ctx.fillRect(sx + 116, 24, 28, 188);
        ctx.fillStyle = '#185834';
        ctx.beginPath();
        ctx.arc(sx + 32, 38, 36, 0, Math.PI);
        ctx.arc(sx + 130, 34, 42, 0, Math.PI);
        ctx.fill();
      }
    });

    // Layer 2: Midground woodland foliage & glowing fireflies (0.44x parallax)
    this.renderParallaxPeriod(160, camX * 0.44, (sx, idx) => {
      if (canGrad) {
        const folG = ctx.createLinearGradient(0, 164, 0, 212);
        folG.addColorStop(0, '#44b054');
        folG.addColorStop(0.55, '#226c3a');
        folG.addColorStop(1, '#103820');
        ctx.fillStyle = folG;
      } else {
        ctx.fillStyle = '#246e3c';
      }
      ctx.beginPath();
      ctx.arc(sx + 36, 204, 34, Math.PI, 0);
      ctx.arc(sx + 116, 208, 40, Math.PI, 0);
      ctx.fill();

      // Sunbeam filtering through canopy
      if (canGrad) {
        const rayG = ctx.createLinearGradient(sx + 68, 24, sx + 88, 208);
        rayG.addColorStop(0, 'rgba(205, 255, 165, 0.16)');
        rayG.addColorStop(1, 'rgba(184, 248, 144, 0)');
        ctx.fillStyle = rayG;
      } else {
        ctx.fillStyle = 'rgba(184, 248, 144, 0.08)';
      }
      ctx.beginPath();
      ctx.moveTo(sx + 56, 24);
      ctx.lineTo(sx + 80, 24);
      ctx.lineTo(sx + 104, 208);
      ctx.lineTo(sx + 68, 208);
      ctx.closePath();
      ctx.fill();

      // Blinking forest firefly
      const fx = sx + 54 + Math.sin(timeSec * 2 + idx) * 14;
      const fy = 128 + Math.cos(timeSec * 1.7 + idx * 2) * 18;
      if (canGrad) {
        const pulse = 0.55 + 0.45 * Math.sin(timeSec * 4.2 + idx * 1.7);
        const fg = ctx.createRadialGradient(fx, fy, 0.4, fx, fy, 7.5);
        fg.addColorStop(0, `rgba(232, 255, 130, ${(0.9 * pulse).toFixed(3)})`);
        fg.addColorStop(0.45, `rgba(148, 232, 68, ${(0.42 * pulse).toFixed(3)})`);
        fg.addColorStop(1, 'rgba(80, 180, 40, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(fx, fy, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fffee0';
        ctx.beginPath();
        ctx.arc(fx, fy, 1.3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = Math.floor(timeSec * 3 + idx) % 2 === 0 ? '#d8fc68' : '#88d840';
        ctx.fillRect(Math.round(fx), Math.round(fy), 3, 3);
      }
    });
  }

  private renderVolcanoParallax(ctx: CanvasRenderingContext2D, camX: number) {
    const timeSec = Date.now() / 1000;
    const isHdArt = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    const canGrad = isHdArt && typeof ctx.createLinearGradient === 'function' && typeof ctx.createRadialGradient === 'function';
    const flicker = Math.floor(Date.now() / 140) % 2;

    // Layer 0: Molten crimson horizon glow
    if (canGrad) {
      const pulse = 0.85 + 0.15 * Math.sin(timeSec * 3.8);
      const vg = ctx.createLinearGradient(0, 120, 0, 240);
      vg.addColorStop(0, 'rgba(232, 72, 16, 0)');
      vg.addColorStop(0.6, `rgba(232, 72, 16, ${(0.24 * pulse).toFixed(3)})`);
      vg.addColorStop(1, `rgba(255, 120, 28, ${(0.46 * pulse).toFixed(3)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 120, GameEngine.NES_WIDTH, 120);
    } else {
      ctx.fillStyle = flicker === 0 ? 'rgba(232, 72, 16, 0.24)' : 'rgba(248, 104, 24, 0.30)';
      ctx.fillRect(0, 144, GameEngine.NES_WIDTH, 96);
    }

    // Layer 1: Smoking volcanic calderas (0.18x parallax)
    this.renderParallaxPeriod(240, camX * 0.18, (sx) => {
      if (canGrad) {
        const cg = ctx.createLinearGradient(0, 108, 0, 208);
        cg.addColorStop(0, '#44161a');
        cg.addColorStop(1, '#1e080c');
        ctx.fillStyle = cg;
      } else {
        ctx.fillStyle = '#2a0e12';
      }
      ctx.beginPath();
      ctx.moveTo(sx + 4, 208);
      ctx.lineTo(sx + 54, 108);
      ctx.lineTo(sx + 78, 108);
      ctx.lineTo(sx + 128, 208);
      ctx.closePath();
      ctx.fill();

      if (canGrad) {
        // Crater ambient glow & ash plume
        const plumeG = ctx.createRadialGradient(sx + 66, 108, 4, sx + 66, 104, 34);
        plumeG.addColorStop(0, 'rgba(255, 130, 32, 0.55)');
        plumeG.addColorStop(0.5, 'rgba(200, 48, 12, 0.18)');
        plumeG.addColorStop(1, 'rgba(100, 20, 10, 0)');
        ctx.fillStyle = plumeG;
        ctx.beginPath();
        ctx.arc(sx + 66, 104, 34, 0, Math.PI * 2);
        ctx.fill();

        // Curving glowing lava fissure
        ctx.strokeStyle = '#ff9828';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx + 55, 108.5);
        ctx.lineTo(sx + 77, 108.5);
        ctx.moveTo(sx + 66, 109);
        ctx.quadraticCurveTo(sx + 62, 130, sx + 70, 152);
        ctx.quadraticCurveTo(sx + 76, 174, sx + 68, 198);
        ctx.stroke();

        ctx.strokeStyle = '#fff080';
        ctx.lineWidth = 1.0;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#f85810';
        ctx.fillRect(sx + 55, 108, 22, 4);
        ctx.fillRect(sx + 64, 112, 3, 28);
        ctx.fillRect(sx + 67, 136, 3, 22);
      }

      // Distant volcanic spire
      ctx.fillStyle = canGrad ? '#301014' : '#381418';
      ctx.beginPath();
      ctx.moveTo(sx + 142, 208);
      ctx.lineTo(sx + 186, 126);
      ctx.lineTo(sx + 234, 208);
      ctx.closePath();
      ctx.fill();
    });

    // Layer 2: Basalt ridges & rising embers (0.44x parallax)
    this.renderParallaxPeriod(176, camX * 0.44, (sx) => {
      ctx.fillStyle = canGrad ? '#2c0e10' : '#401818';
      ctx.beginPath();
      ctx.moveTo(sx, 208);
      ctx.lineTo(sx + 42, 164);
      ctx.lineTo(sx + 92, 186);
      ctx.lineTo(sx + 144, 158);
      ctx.lineTo(sx + 176, 208);
      ctx.closePath();
      ctx.fill();
      if (canGrad) {
        ctx.strokeStyle = 'rgba(255, 120, 40, 0.45)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(sx, 208);
        ctx.lineTo(sx + 42, 164);
        ctx.lineTo(sx + 92, 186);
        ctx.lineTo(sx + 144, 158);
        ctx.lineTo(sx + 176, 208);
        ctx.stroke();
      }
    });

    // Rising glowing embers
    for (let i = 0; i < (isHdArt ? 24 : 16); i++) {
      const ex = ((i * 41 + Math.sin(timeSec * 2 + i) * 10) % GameEngine.NES_WIDTH);
      const sx = ex < 0 ? ex + GameEngine.NES_WIDTH : ex;
      const ey = GameEngine.NES_HEIGHT - ((timeSec * (24 + (i % 4) * 8) + i * 19) % 180);
      if (canGrad) {
        const eg = ctx.createRadialGradient(sx, ey, 0.3, sx, ey, 3.6);
        eg.addColorStop(0, i % 2 === 0 ? '#fff6a0' : '#ff9830');
        eg.addColorStop(1, 'rgba(255, 60, 0, 0)');
        ctx.fillStyle = eg;
        ctx.beginPath();
        ctx.arc(sx, ey, 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = i % 2 === 0 ? '#fce058' : '#f86818';
        ctx.fillRect(Math.floor(sx), Math.floor(ey), 2, 2);
      }
    }
  }

  private renderNightParallax(ctx: CanvasRenderingContext2D, camX: number) {
    const timeSec = Date.now() / 1000;
    const isHdArt = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    const canGrad = isHdArt && typeof ctx.createLinearGradient === 'function' && typeof ctx.createRadialGradient === 'function';
    // Starry midnight sky & crescent moon
    if (canGrad) {
      const skyG = ctx.createLinearGradient(0, 0, 0, 212);
      skyG.addColorStop(0, '#04081c');
      skyG.addColorStop(0.55, '#0c1842');
      skyG.addColorStop(1, '#1c2f68');
      ctx.fillStyle = skyG;
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, 212);
    } else {
      ctx.fillStyle = '#08102c';
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, 130);
      ctx.fillStyle = '#101d48';
      ctx.fillRect(0, 130, GameEngine.NES_WIDTH, 82);
    }

    // Twinkling stars
    for (let i = 0; i < (isHdArt ? 32 : 24); i++) {
      const sx = ((i * 53 + 17) % GameEngine.NES_WIDTH);
      const sy = 14 + ((i * 31) % 114);
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.0 + i * 1.3);
      if (canGrad) {
        if (i % 5 === 0) {
          ctx.fillStyle = `rgba(255, 248, 200, ${(0.55 + 0.45 * pulse).toFixed(3)})`;
          const sz = 2.6 + pulse * 0.9;
          ctx.beginPath();
          ctx.moveTo(sx, sy - sz);
          ctx.quadraticCurveTo(sx + 0.5, sy - 0.5, sx + sz, sy);
          ctx.quadraticCurveTo(sx + 0.5, sy + 0.5, sx, sy + sz);
          ctx.quadraticCurveTo(sx - 0.5, sy + 0.5, sx - sz, sy);
          ctx.quadraticCurveTo(sx - 0.5, sy - 0.5, sx, sy - sz);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = i % 2 === 0 ? `rgba(255, 248, 208, ${(0.45 + 0.5 * pulse).toFixed(3)})` : `rgba(148, 186, 255, ${(0.45 + 0.5 * pulse).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, 0.7 + (i % 2) * 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const bright = Math.floor(timeSec * 2.5 + i) % 3 !== 0;
        ctx.fillStyle = bright ? '#fff8c8' : '#7898e8';
        ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
      }
    }

    // Crescent Moon
    if (canGrad) {
      const mHalo = ctx.createRadialGradient(206, 46, 10, 206, 46, 42);
      mHalo.addColorStop(0, 'rgba(252, 236, 168, 0.42)');
      mHalo.addColorStop(0.5, 'rgba(150, 184, 255, 0.16)');
      mHalo.addColorStop(1, 'rgba(20, 32, 80, 0)');
      ctx.fillStyle = mHalo;
      ctx.beginPath();
      ctx.arc(206, 46, 42, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fce898';
    ctx.beginPath();
    ctx.arc(206, 46, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = canGrad ? '#08102e' : '#08102c';
    ctx.beginPath();
    ctx.arc(212, 42, 13, 0, Math.PI * 2);
    ctx.fill();

    // Distant indigo hills (0.20x)
    this.renderParallaxPeriod(200, camX * 0.20, (sx) => {
      if (canGrad) {
        const hg = ctx.createLinearGradient(0, 152, 0, 214);
        hg.addColorStop(0, '#2a4484');
        hg.addColorStop(1, '#101d42');
        ctx.fillStyle = hg;
      } else {
        ctx.fillStyle = '#182c58';
      }
      ctx.beginPath();
      ctx.arc(sx + 56, 212, 60, Math.PI, 0);
      ctx.arc(sx + 150, 214, 52, Math.PI, 0);
      ctx.fill();
      if (canGrad) {
        ctx.strokeStyle = 'rgba(182, 210, 255, 0.32)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(sx + 56, 212, 59.5, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
    });

    // Dark pine silhouettes (0.42x)
    this.renderParallaxPeriod(160, camX * 0.42, (sx) => {
      ctx.fillStyle = '#0f2836';
      for (const px of [24, 72, 128]) {
        ctx.beginPath();
        ctx.moveTo(sx + px, 158);
        ctx.lineTo(sx + px - 14, 208);
        ctx.lineTo(sx + px + 14, 208);
        ctx.closePath();
        ctx.fill();
        if (canGrad) {
          ctx.strokeStyle = 'rgba(170, 210, 255, 0.24)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(sx + px, 158);
          ctx.lineTo(sx + px + 14, 208);
          ctx.stroke();
        }
      }
    });
  }

  private renderSunsetParallax(ctx: CanvasRenderingContext2D, camX: number) {
    const isHdArt = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    const canGrad = isHdArt && typeof ctx.createLinearGradient === 'function' && typeof ctx.createRadialGradient === 'function';
    // Multi-band warm dusk sky
    if (canGrad) {
      const dusk = ctx.createLinearGradient(0, 0, 0, 214);
      dusk.addColorStop(0, '#4c204e');
      dusk.addColorStop(0.28, '#9c3c4c');
      dusk.addColorStop(0.58, '#e86e3c');
      dusk.addColorStop(0.84, '#f8b454');
      dusk.addColorStop(1, '#ffe492');
      ctx.fillStyle = dusk;
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, 214);

      const sunBloom = ctx.createRadialGradient(178, 136, 14, 178, 136, 68);
      sunBloom.addColorStop(0, 'rgba(255, 250, 200, 0.92)');
      sunBloom.addColorStop(0.4, 'rgba(255, 198, 92, 0.42)');
      sunBloom.addColorStop(1, 'rgba(232, 92, 48, 0)');
      ctx.fillStyle = sunBloom;
      ctx.beginPath();
      ctx.arc(178, 136, 68, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#703058';
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, 60);
      ctx.fillStyle = '#b44848';
      ctx.fillRect(0, 60, GameEngine.NES_WIDTH, 56);
      ctx.fillStyle = '#e87844';
      ctx.fillRect(0, 116, GameEngine.NES_WIDTH, 48);
      ctx.fillStyle = '#f8b458';
      ctx.fillRect(0, 164, GameEngine.NES_WIDTH, 50);
    }

    // Giant setting sun
    ctx.fillStyle = '#fff098';
    ctx.beginPath();
    ctx.arc(178, 136, 26, 0, Math.PI * 2);
    ctx.fill();

    // Distant twilight mesas (0.18x)
    this.renderParallaxPeriod(220, camX * 0.18, (sx) => {
      if (canGrad) {
        const mg = ctx.createLinearGradient(0, 126, 0, 212);
        mg.addColorStop(0, '#883448');
        mg.addColorStop(1, '#4c182c');
        ctx.fillStyle = mg;
      } else {
        ctx.fillStyle = '#68243c';
      }
      ctx.fillRect(sx + 18, 138, 64, 74);
      ctx.fillRect(sx + 30, 126, 40, 14);
      ctx.fillRect(sx + 124, 148, 72, 64);
      if (canGrad) {
        ctx.fillStyle = 'rgba(255, 200, 110, 0.45)';
        ctx.fillRect(sx + 30, 126, 40, 2);
        ctx.fillRect(sx + 18, 138, 64, 1.5);
        ctx.fillRect(sx + 124, 148, 72, 1.5);
      }
    });

    // Midground dark hills (0.40x)
    this.renderParallaxPeriod(180, camX * 0.40, (sx) => {
      if (canGrad) {
        const hg = ctx.createLinearGradient(0, 162, 0, 214);
        hg.addColorStop(0, '#5a2034');
        hg.addColorStop(1, '#2a0e18');
        ctx.fillStyle = hg;
      } else {
        ctx.fillStyle = '#421828';
      }
      ctx.beginPath();
      ctx.arc(sx + 48, 212, 48, Math.PI, 0);
      ctx.arc(sx + 136, 214, 52, Math.PI, 0);
      ctx.fill();
    });
  }

  private renderStarWorldParallax(ctx: CanvasRenderingContext2D, camX: number) {
    const timeSec = Date.now() / 1000;
    const isHdArt = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    const canGrad = isHdArt && typeof ctx.createLinearGradient === 'function' && typeof ctx.createRadialGradient === 'function';
    if (canGrad) {
      const cosG = ctx.createLinearGradient(0, 0, 0, 216);
      cosG.addColorStop(0, '#070424');
      cosG.addColorStop(0.58, '#161052');
      cosG.addColorStop(0.82, '#3a1a6c');
      cosG.addColorStop(1, '#1c4478');
      ctx.fillStyle = cosG;
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, 216);

      // Silky shimmering aurora glow band
      const aurG = ctx.createLinearGradient(0, 152, GameEngine.NES_WIDTH, 212);
      aurG.addColorStop(0, 'rgba(248, 104, 212, 0.28)');
      aurG.addColorStop(0.5, 'rgba(130, 198, 255, 0.26)');
      aurG.addColorStop(1, 'rgba(84, 248, 224, 0.30)');
      ctx.fillStyle = aurG;
      ctx.fillRect(0, 152, GameEngine.NES_WIDTH, 60);
    } else {
      ctx.fillStyle = '#100c3c';
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, 160);
      ctx.fillStyle = '#1e165c';
      ctx.fillRect(0, 160, GameEngine.NES_WIDTH, 56);
      ctx.fillStyle = 'rgba(248, 104, 192, 0.20)';
      ctx.fillRect(0, 174, GameEngine.NES_WIDTH, 18);
      ctx.fillStyle = 'rgba(92, 224, 248, 0.22)';
      ctx.fillRect(0, 192, GameEngine.NES_WIDTH, 20);
    }

    // Twinkling 4-point cosmos stars (0.14x)
    this.renderParallaxPeriod(192, camX * 0.14, (sx, idx) => {
      for (let s = 0; s < 5; s++) {
        const stx = sx + 20 + s * 36;
        const sty = 28 + ((Math.abs(idx + s) * 29) % 104);
        if (canGrad) {
          const pulse = 0.55 + 0.45 * Math.sin(timeSec * 3.5 + s + idx);
          const sz = 3.2 + pulse * 1.4;
          const halo = ctx.createRadialGradient(stx, sty, 0.3, stx, sty, sz * 1.6);
          halo.addColorStop(0, s % 2 === 0 ? 'rgba(255, 232, 128, 0.72)' : 'rgba(128, 236, 255, 0.72)');
          halo.addColorStop(1, 'rgba(120, 180, 255, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(stx, sty, sz * 1.6, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(stx, sty - sz);
          ctx.quadraticCurveTo(stx + 0.6, sty - 0.6, stx + sz, sty);
          ctx.quadraticCurveTo(stx + 0.6, sty + 0.6, stx, sty + sz);
          ctx.quadraticCurveTo(stx - 0.6, sty + 0.6, stx - sz, sty);
          ctx.quadraticCurveTo(stx - 0.6, sty - 0.6, stx, sty - sz);
          ctx.closePath();
          ctx.fill();
        } else {
          const pulse = Math.floor(timeSec * 3 + s + idx) % 2 === 0;
          ctx.fillStyle = pulse ? '#ffe878' : '#78e8ff';
          ctx.fillRect(stx - 2, sty, 5, 1);
          ctx.fillRect(stx, sty - 2, 1, 5);
        }
      }
    });

    // Floating Star World crystal spires (0.34x)
    this.renderParallaxPeriod(176, camX * 0.34, (sx) => {
      if (canGrad) {
        const drawSpire = (baseX: number, topY: number, halfW: number, cLight: string, cDark: string) => {
          const cg = ctx.createLinearGradient(baseX, topY, baseX + halfW, 212);
          cg.addColorStop(0, cLight);
          cg.addColorStop(1, cDark);
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.moveTo(baseX - halfW, 212);
          ctx.lineTo(baseX, topY);
          ctx.lineTo(baseX + halfW, 212);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = 'rgba(220, 248, 255, 0.30)';
          ctx.beginPath();
          ctx.moveTo(baseX - halfW, 212);
          ctx.lineTo(baseX, topY);
          ctx.lineTo(baseX, 212);
          ctx.closePath();
          ctx.fill();
        };
        drawSpire(sx + 44, 144, 20, '#6254dc', '#1e165c');
        drawSpire(sx + 132, 132, 24, '#8868f8', '#2a1e78');
      } else {
        ctx.fillStyle = '#2e2480';
        ctx.beginPath();
        ctx.moveTo(sx + 24, 212);
        ctx.lineTo(sx + 44, 144);
        ctx.lineTo(sx + 64, 212);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#4838a8';
        ctx.beginPath();
        ctx.moveTo(sx + 108, 212);
        ctx.lineTo(sx + 132, 132);
        ctx.lineTo(sx + 156, 212);
        ctx.closePath();
        ctx.fill();
      }
    });
  }

  private drawSeaweed(ctx: CanvasRenderingContext2D, x: number, y: number, h: number) {
    const isHdArt = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    if (isHdArt) {
      const t = Date.now() / 520;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + 3, y);
      for (let seg = 4; seg <= h; seg += 4) {
        const wave = Math.sin(t + seg * 0.14 + x * 0.05) * (1.8 + seg * 0.04);
        ctx.lineTo(x + 3 + wave, y - seg);
      }
      ctx.strokeStyle = '#063d28';
      ctx.lineWidth = 5.4;
      ctx.stroke();
      ctx.strokeStyle = '#0c9a64';
      ctx.lineWidth = 3.8;
      ctx.stroke();
      ctx.strokeStyle = '#3ef0a4';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
      return;
    }
    const sway = Math.floor(Date.now() / 320);
    for (let seg = 0; seg < h; seg += 6) {
      const dx = ((seg / 6 + sway) % 2 === 0) ? 0 : 2;
      ctx.fillStyle = '#008858';
      ctx.fillRect(x + dx, y - seg - 6, 6, 6);
      ctx.fillStyle = '#20c888';
      ctx.fillRect(x + dx + 1, y - seg - 5, 3, 4);
    }
  }

  private drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
    const isHdArt = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    if (isHdArt && typeof ctx.createLinearGradient === 'function') {
      ctx.save();
      const buildPath = () => {
        ctx.beginPath();
        ctx.arc(x + 12, y + 10, 8.2, 0, Math.PI * 2);
        ctx.arc(x + w / 2, y + 6, 12.2, 0, Math.PI * 2);
        ctx.arc(x + w - 12, y + 10, 8.2, 0, Math.PI * 2);
        ctx.rect(x + 10, y + 8, Math.max(0, w - 20), 10.2);
      };
      // Crisp soft sky-blue ink outline
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#3a6eb8';
      buildPath();
      ctx.stroke();
      // Shaded volumetric cloud fill
      const cGrad = ctx.createLinearGradient(0, y - 6, 0, y + 18);
      cGrad.addColorStop(0, '#ffffff');
      cGrad.addColorStop(0.62, '#eef6ff');
      cGrad.addColorStop(1, '#bdd9ff');
      ctx.fillStyle = cGrad;
      buildPath();
      ctx.fill();
      // Crisp sunlit top highlight arc
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x + w / 2, y + 6, 10.2, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();
      return;
    }
    ctx.fillStyle = NES_COLORS.CLOUD_WHITE;
    ctx.beginPath();
    ctx.arc(x + 12, y + 10, 8, 0, Math.PI * 2);
    ctx.arc(x + w / 2, y + 6, 12, 0, Math.PI * 2);
    ctx.arc(x + w - 12, y + 10, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x + 4, y + 8, w - 8, 8);
  }

  private drawHill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
    const isHdArt = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    if (isHdArt && typeof ctx.createLinearGradient === 'function') {
      ctx.save();
      const buildHill = () => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + w * 0.25, y - h * 1.05, x + w * 0.5, y - h);
        ctx.quadraticCurveTo(x + w * 0.75, y - h * 1.05, x + w, y);
        ctx.closePath();
      };
      const grad = ctx.createLinearGradient(x, y - h, x + w * 0.2, y);
      grad.addColorStop(0, '#5ce066');
      grad.addColorStop(0.5, '#1ea83a');
      grad.addColorStop(1, '#0d6e28');
      buildHill();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#093e18';
      ctx.stroke();

      // Sunlit left rim highlight
      ctx.strokeStyle = 'rgba(200, 255, 165, 0.7)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x + 2, y - 1);
      ctx.quadraticCurveTo(x + w * 0.25, y - h * 1.01, x + w * 0.48, y - h + 1);
      ctx.stroke();

      // Crisp rounded grass tufts / classic SMW/NES hill spots
      ctx.fillStyle = '#0e5822';
      const drawSpot = (sx: number, sy: number, r: number) => {
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      };
      drawSpot(x + w * 0.5, y - h + 11, 2.2);
      drawSpot(x + w * 0.5 - 7, y - h + 20, 1.9);
      drawSpot(x + w * 0.5 + 7, y - h + 21, 1.9);
      ctx.fillStyle = '#7cf27c';
      drawSpot(x + w * 0.5 - 0.5, y - h + 10.5, 1.2);
      drawSpot(x + w * 0.5 - 7.5, y - h + 19.5, 1.0);
      drawSpot(x + w * 0.5 + 6.5, y - h + 20.5, 1.0);
      ctx.restore();
      return;
    }
    ctx.fillStyle = NES_COLORS.HILL_GREEN;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w / 2, y - h);
    ctx.lineTo(x + w, y);
    ctx.closePath();
    ctx.fill();
    // Hill spots
    ctx.fillStyle = NES_COLORS.HILL_SPOTS;
    ctx.fillRect(x + w / 2 - 3, y - h + 10, 6, 2);
    ctx.fillRect(x + w / 2 - 8, y - h + 20, 4, 2);
    ctx.fillRect(x + w / 2 + 4, y - h + 22, 4, 2);
  }

  private drawBush(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
    const isHdArt = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    if (isHdArt && typeof ctx.createLinearGradient === 'function') {
      ctx.save();
      const buildBush = () => {
        ctx.beginPath();
        ctx.arc(x + 8.5, y - 6, 8.2, 0, Math.PI * 2);
        ctx.arc(x + w / 2, y - 10, 10.2, 0, Math.PI * 2);
        ctx.arc(x + w - 8.5, y - 6, 8.2, 0, Math.PI * 2);
        ctx.rect(x + 4, y - 6, Math.max(0, w - 8), 6);
      };
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = '#083a16';
      buildBush();
      ctx.stroke();

      const bGrad = ctx.createLinearGradient(0, y - 20, 0, y);
      bGrad.addColorStop(0, '#88f468');
      bGrad.addColorStop(0.5, '#34b838');
      bGrad.addColorStop(1, '#126e22');
      ctx.fillStyle = bGrad;
      buildBush();
      ctx.fill();

      // Sunlit leaf highlights
      ctx.fillStyle = 'rgba(225, 255, 175, 0.72)';
      ctx.beginPath();
      ctx.arc(x + w / 2 - 2.5, y - 14.5, 3.2, 0, Math.PI * 2);
      ctx.arc(x + 7, y - 9.5, 2.2, 0, Math.PI * 2);
      ctx.arc(x + w - 10, y - 9.5, 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.fillStyle = NES_COLORS.HILL_GREEN;
    ctx.beginPath();
    ctx.arc(x + 8, y - 6, 8, 0, Math.PI * 2);
    ctx.arc(x + w / 2, y - 10, 10, 0, Math.PI * 2);
    ctx.arc(x + w - 8, y - 6, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x, y - 6, w, 6);
  }

  private renderTiles(ctx: CanvasRenderingContext2D) {
    const camX = this.camera.renderX;
    const minVisibleTx =
      this.hasExitedToDryFinish && this.level.dryFinishStartX !== undefined
        ? Math.max(0, Math.floor(this.level.dryFinishStartX / GameEngine.TILE_SIZE))
        : 0;
    const startTX = Math.max(minVisibleTx, Math.floor(camX / GameEngine.TILE_SIZE));
    const endTX = Math.min(this.level.width - 1, Math.ceil((camX + GameEngine.NES_WIDTH) / GameEngine.TILE_SIZE));

    const qFrame = Math.floor((Date.now() / 150) % 4);

    for (let ty = 0; ty < this.level.height; ty++) {
      for (let tx = startTX; tx <= endTX; tx++) {
        const block = this.level.tiles[ty][tx];
        if (!block || (block.invisible && block.bumpOffset === 0)) continue;

        const screenX = tx * GameEngine.TILE_SIZE - camX;
        const screenY = Math.round(ty * GameEngine.TILE_SIZE + block.bumpOffset);

        switch (block.type) {
          case 'ground':
            ctx.drawImage(this.atlas.tileGround, screenX, screenY);
            break;
          case 'underground_ground':
            ctx.drawImage(this.atlas.tileGroundUnderground, screenX, screenY);
            break;
          case 'brick': {
            const isTempPSwitchBrick =
              this.pSwitchBlueTimer > 0 &&
              this.pSwitchBlueTimer < 120 &&
              this.pSwitchTransformedBlocks.some(b => b.tx === tx && b.ty === ty);
            if (isTempPSwitchBrick && Math.floor(this.pSwitchBlueTimer / 6) % 2 === 0) {
              ctx.save();
              ctx.globalAlpha = 0.45;
              ctx.drawImage(this.atlas.tileBrick, screenX, screenY);
              ctx.restore();
            } else {
              ctx.drawImage(this.atlas.tileBrick, screenX, screenY);
            }
            break;
          }
          case 'underground_brick':
            ctx.drawImage(this.atlas.tileBrickUnderground, screenX, screenY);
            break;
          case 'coral':
            ctx.drawImage(this.atlas.tileCoral, screenX, screenY);
            break;
          case 'sea_ground':
            ctx.drawImage(this.atlas.tileSeaGround, screenX, screenY);
            break;
          case 'ghost_floor':
            ctx.drawImage(this.atlas.tileGhostFloor, screenX, screenY);
            break;
          case 'ghost_brick':
            ctx.drawImage(this.atlas.tileGhostBrick, screenX, screenY);
            break;
          case 'question':
            ctx.drawImage(this.atlas.tileQuestionFrames[qFrame], screenX, screenY);
            break;
          case 'question_empty':
            ctx.drawImage(this.atlas.tileQuestionEmpty, screenX, screenY);
            break;
          case 'exclam_yellow':
            ctx.drawImage(
              this.yellowSwitchUnlocked
                ? this.atlas.tileExclamYellowActive
                : this.atlas.tileExclamYellowLocked,
              screenX,
              screenY
            );
            break;
          case 'exclam_green':
            ctx.drawImage(
              this.greenSwitchUnlocked
                ? this.atlas.tileExclamGreenActive
                : this.atlas.tileExclamGreenLocked,
              screenX,
              screenY
            );
            break;
          case 'exclam_red':
            ctx.drawImage(
              this.redSwitchUnlocked
                ? this.atlas.tileExclamRedActive
                : this.atlas.tileExclamRedLocked,
              screenX,
              screenY
            );
            break;
          case 'exclam_pink':
            ctx.drawImage(
              this.pinkSwitchUnlocked
                ? this.atlas.tileExclamPinkActive
                : this.atlas.tileExclamPinkLocked,
              screenX,
              screenY
            );
            break;
          case 'exclam_blue':
            ctx.drawImage(
              this.blueSwitchUnlocked
                ? this.atlas.tileExclamBlueActive
                : this.atlas.tileExclamBlueLocked,
              screenX,
              screenY
            );
            break;
          case 'yellow_switch':
            ctx.drawImage(this.atlas.tileYellowSwitch, screenX, screenY);
            break;
          case 'yellow_switch_pressed':
            ctx.drawImage(this.atlas.tileYellowSwitchPressed, screenX, screenY);
            break;
          case 'green_switch':
            ctx.drawImage(this.atlas.tileGreenSwitch, screenX, screenY);
            break;
          case 'green_switch_pressed':
            ctx.drawImage(this.atlas.tileGreenSwitchPressed, screenX, screenY);
            break;
          case 'red_switch':
            ctx.drawImage(this.atlas.tileRedSwitch, screenX, screenY);
            break;
          case 'red_switch_pressed':
            ctx.drawImage(this.atlas.tileRedSwitchPressed, screenX, screenY);
            break;
          case 'pink_switch':
            ctx.drawImage(this.atlas.tilePinkSwitch, screenX, screenY);
            break;
          case 'pink_switch_pressed':
            ctx.drawImage(this.atlas.tilePinkSwitchPressed, screenX, screenY);
            break;
          case 'blue_switch':
            ctx.drawImage(this.atlas.tileBlueSwitch, screenX, screenY);
            break;
          case 'blue_switch_pressed':
            ctx.drawImage(this.atlas.tileBlueSwitchPressed, screenX, screenY);
            break;
          case 'hard_block':
            ctx.drawImage(this.atlas.tileHardBlock, screenX, screenY);
            break;
          case 'pipe_top_left':
            ctx.drawImage(this.atlas.pipeTopLeft, screenX, screenY);
            break;
          case 'pipe_warp_top_left':
            ctx.drawImage(this.atlas.pipeTopLeft, screenX, screenY);
            if (this.level.isCustom && this.keyCavePipeLipKeys.has(`${tx},${ty}`)) {
              ctx.drawImage(this.atlas.itemKey, screenX + 11, screenY + 3, 10, 10);
            }
            break;
          case 'pipe_top_right':
          case 'pipe_warp_top_right':
            ctx.drawImage(this.atlas.pipeTopRight, screenX, screenY);
            break;
          case 'pipe_body_left':
            ctx.drawImage(this.atlas.pipeBodyLeft, screenX, screenY);
            break;
          case 'pipe_body_right':
            ctx.drawImage(this.atlas.pipeBodyRight, screenX, screenY);
            break;
          case 'pipe_horiz_top':
            ctx.drawImage(this.atlas.pipeHorizTop, screenX, screenY);
            break;
          case 'pipe_horiz_bottom':
            ctx.drawImage(this.atlas.pipeHorizBottom, screenX, screenY);
            break;
          case 'pipe_horiz_right_top':
            ctx.drawImage(this.atlas.pipeHorizRightTop, screenX, screenY);
            break;
          case 'pipe_horiz_right_bottom':
            ctx.drawImage(this.atlas.pipeHorizRightBottom, screenX, screenY);
            break;
          case 'castle_brick':
          case 'castle_stone':
            ctx.drawImage(this.atlas.castleBrick, screenX, screenY);
            break;
          case 'castle_window':
            ctx.drawImage(this.atlas.castleWindow, screenX, screenY);
            break;
          case 'castle_door':
            ctx.drawImage(this.atlas.castleDoor, screenX, screenY);
            break;
          case 'ghost_door_top':
            ctx.drawImage(this.atlas.ghostDoorTop, screenX, screenY);
            break;
          case 'ghost_door_bottom':
            ctx.drawImage(this.atlas.ghostDoorBottom, screenX, screenY);
            break;
          case 'castle_crenel':
            ctx.drawImage(this.atlas.castleCrenel, screenX, screenY);
            break;
          case 'pole':
            ctx.drawImage(this.atlas.flagPoleBody, screenX, screenY);
            break;
          case 'pole_top':
            ctx.drawImage(this.atlas.flagPoleTop, screenX, screenY);
            break;
          case 'lava': {
            const lavaFrame = Math.floor((Date.now() / 220) % 2);
            ctx.drawImage(this.atlas.tileLavaFrames[lavaFrame], screenX, screenY);
            break;
          }
          case 'bridge':
            ctx.drawImage(this.atlas.tileBridge, screenX, screenY);
            break;
          case 'axe': {
            const axeFrame = Math.floor((Date.now() / 160) % 2);
            ctx.drawImage(this.atlas.tileAxeFrames[axeFrame], screenX, screenY);
            break;
          }
          case 'grass_ground':
            ctx.drawImage(this.atlas.tileGrassGround, screenX, screenY);
            break;
          case 'dirt':
            ctx.drawImage(this.atlas.tileDirt, screenX, screenY);
            break;
          case 'sand_ground':
            ctx.drawImage(this.atlas.tileSandGround, screenX, screenY);
            break;
          case 'sandstone_brick':
            ctx.drawImage(this.atlas.tileSandstoneBrick, screenX, screenY);
            break;
          case 'snow_ground':
            ctx.drawImage(this.atlas.tileSnowGround, screenX, screenY);
            break;
          case 'ice_block':
            ctx.drawImage(this.atlas.tileIceBlock, screenX, screenY);
            break;
          case 'wood_plank':
            ctx.drawImage(this.atlas.tileWoodPlank, screenX, screenY);
            break;
          case 'moss_stone':
            ctx.drawImage(this.atlas.tileMossStone, screenX, screenY);
            break;
          case 'cloud_block':
            ctx.drawImage(this.atlas.tileCloudBlock, screenX, screenY);
            break;
          case 'obsidian_brick':
            ctx.drawImage(this.atlas.tileObsidianBrick, screenX, screenY);
            break;
          case 'note_block':
            ctx.drawImage(this.atlas.tileNoteBlock, screenX, screenY);
            break;
          case 'turn_block': {
            const spinT = block.spinTimer ?? 0;
            if (spinT > 0) {
              const spinIdx = Math.floor(spinT / 3) % this.atlas.tileTurnBlockSpinFrames.length;
              const isRecovering = spinT <= 45 && Math.floor(spinT / 4) % 2 === 0;
              if (isRecovering) {
                ctx.save();
                ctx.globalAlpha = 0.6;
                ctx.drawImage(this.atlas.tileTurnBlockSpinFrames[spinIdx], screenX, screenY);
                ctx.restore();
              } else {
                ctx.drawImage(this.atlas.tileTurnBlockSpinFrames[spinIdx], screenX, screenY);
              }
            } else {
              ctx.drawImage(this.atlas.tileTurnBlock, screenX, screenY);
            }
            break;
          }
          case 'message_block':
            ctx.drawImage(this.atlas.tileMessageBlock, screenX, screenY);
            break;
        }

        // HD / ULTRA HD native vector surface micro-detail, specular sheen & depth pass
        if (this.graphicsQuality !== 'classic' && this.sharpHdContours) {
          const isUltra = this.graphicsQuality === 'ultrahd';
          const T = GameEngine.TILE_SIZE;
          const tType = block.type;
          const nowMs = Date.now();

          if (tType === 'lava') {
            // Molten surface meniscus crest + animated rising lava bubbles
            if (typeof ctx.createLinearGradient === 'function') {
              const lg = ctx.createLinearGradient(screenX, screenY, screenX, screenY + T);
              lg.addColorStop(0, 'rgba(255, 240, 120, 0.52)');
              lg.addColorStop(0.28, 'rgba(255, 118, 22, 0.18)');
              lg.addColorStop(1, 'rgba(180, 18, 0, 0)');
              ctx.fillStyle = lg;
              ctx.fillRect(screenX, screenY, T, T);
            }
            const wavePhase = nowMs * 0.006 + tx * 1.1;
            const bubbleX = screenX + 4 + ((tx * 7) % 8);
            const bubbleY = screenY + 3 + Math.sin(wavePhase) * 1.4;
            ctx.fillStyle = 'rgba(255, 248, 175, 0.72)';
            ctx.beginPath();
            ctx.arc(bubbleX, bubbleY, isUltra ? 1.5 : 1.1, 0, Math.PI * 2);
            ctx.fill();
          }

          if (this.isSolidTile(tType)) {
            const upTile = ty > 0 ? this.level.tiles[ty - 1]?.[tx] : null;
            const downTile = ty < this.level.height - 1 ? this.level.tiles[ty + 1]?.[tx] : null;
            const leftTile = tx > 0 ? this.level.tiles[ty]?.[tx - 1] : null;
            const rightTile = tx < this.level.width - 1 ? this.level.tiles[ty]?.[tx + 1] : null;
            const hasSolidUp = Boolean(upTile && !upTile.invisible && this.isSolidTile(upTile.type));
            const hasSolidDown = Boolean(downTile && !downTile.invisible && this.isSolidTile(downTile.type));
            const hasSolidLeft = Boolean(leftTile && !leftTile.invisible && this.isSolidTile(leftTile.type));
            const hasSolidRight = Boolean(rightTile && !rightTile.invisible && this.isSolidTile(rightTile.type));

            // Glossy cylindrical specular sheen on pipes
            if (
              tType === 'pipe_top_left' ||
              tType === 'pipe_warp_top_left' ||
              tType === 'pipe_body_left'
            ) {
              ctx.fillStyle = isUltra ? 'rgba(225, 255, 215, 0.30)' : 'rgba(220, 255, 210, 0.20)';
              ctx.fillRect(screenX + 3, screenY, 2.5, T);
              ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
              ctx.fillRect(screenX + 4, screenY, 1, T);
            } else if (
              tType === 'pipe_top_right' ||
              tType === 'pipe_warp_top_right' ||
              tType === 'pipe_body_right'
            ) {
              ctx.fillStyle = isUltra ? 'rgba(4, 24, 10, 0.28)' : 'rgba(4, 24, 10, 0.18)';
              ctx.fillRect(screenX + T - 4, screenY, 3.5, T);
            } else if (tType === 'pipe_horiz_top' || tType === 'pipe_horiz_right_top') {
              ctx.fillStyle = isUltra ? 'rgba(225, 255, 215, 0.28)' : 'rgba(220, 255, 210, 0.18)';
              ctx.fillRect(screenX, screenY + 3, T, 2.2);
            } else if (tType === 'pipe_horiz_bottom' || tType === 'pipe_horiz_right_bottom') {
              ctx.fillStyle = 'rgba(4, 24, 10, 0.24)';
              ctx.fillRect(screenX, screenY + T - 4, T, 3.2);
            }

            // Sweeping glass glint on active Question blocks
            if (tType === 'question' || tType === 'bonus_block') {
              const glintPos = ((nowMs * 0.032 + tx * 9 + ty * 5) % 44) - 10;
              if (glintPos >= -6 && glintPos <= T + 4) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(screenX + 1, screenY + 1, T - 2, T - 2);
                ctx.clip();
                ctx.fillStyle = isUltra ? 'rgba(255, 255, 235, 0.34)' : 'rgba(255, 255, 230, 0.22)';
                ctx.beginPath();
                ctx.moveTo(screenX + glintPos, screenY);
                ctx.lineTo(screenX + glintPos + 4.5, screenY);
                ctx.lineTo(screenX + glintPos - 3.5, screenY + T);
                ctx.lineTo(screenX + glintPos - 8, screenY + T);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
              }
            }

            // Sparkling translucent diagonal streaks on ice blocks
            if (tType === 'ice_block') {
              ctx.fillStyle = isUltra ? 'rgba(255, 255, 255, 0.42)' : 'rgba(255, 255, 255, 0.26)';
              ctx.beginPath();
              ctx.moveTo(screenX + 2, screenY + 1);
              ctx.lineTo(screenX + 6, screenY + 1);
              ctx.lineTo(screenX + 2, screenY + 9);
              ctx.closePath();
              ctx.fill();
              ctx.beginPath();
              ctx.moveTo(screenX + 9, screenY + 6);
              ctx.lineTo(screenX + 12, screenY + 6);
              ctx.lineTo(screenX + 6, screenY + 15);
              ctx.lineTo(screenX + 4, screenY + 15);
              ctx.closePath();
              ctx.fill();
            }

            // Delicate overhanging icicles under exposed snow ledges
            if (isUltra && tType === 'snow_ground' && !hasSolidDown) {
              ctx.fillStyle = 'rgba(215, 244, 255, 0.78)';
              const drawIcicle = (ix: number, len: number) => {
                ctx.beginPath();
                ctx.moveTo(ix, screenY + T);
                ctx.lineTo(ix + 2.2, screenY + T);
                ctx.lineTo(ix + 1.1, screenY + T + len);
                ctx.closePath();
                ctx.fill();
              };
              drawIcicle(screenX + 3, 2.8 + (tx % 2));
              drawIcicle(screenX + 10, 3.6 - (tx % 2) * 0.9);
            }

            // Lush micro grass blades along exposed overworld/grass ground tops
            if (isUltra && (tType === 'grass_ground' || tType === 'ground') && !hasSolidUp && this.level.theme === 'overworld') {
              ctx.fillStyle = 'rgba(98, 224, 92, 0.62)';
              const sway = Math.sin(nowMs * 0.003 + tx * 0.9) * 0.65;
              for (let gx = 2; gx < T - 1; gx += 5) {
                ctx.beginPath();
                ctx.moveTo(screenX + gx, screenY);
                ctx.lineTo(screenX + gx + 1.4, screenY);
                ctx.lineTo(screenX + gx + 0.7 + sway, screenY - 2.1 - ((tx + gx) % 2) * 0.6);
                ctx.closePath();
                ctx.fill();
              }
            }

            // Subtle corner rivets on hard/castle/obsidian blocks
            if (isUltra && (tType === 'hard_block' || tType === 'obsidian_brick')) {
              ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
              ctx.fillRect(screenX + 2, screenY + 2, 1.2, 1.2);
              ctx.fillRect(screenX + T - 3.2, screenY + 2, 1.2, 1.2);
              ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
              ctx.fillRect(screenX + 2, screenY + T - 3.2, 1.2, 1.2);
              ctx.fillRect(screenX + T - 3.2, screenY + T - 3.2, 1.2, 1.2);
            }

            // Fine mortar bevels on brick / sandstone / castle masonry tiles
            if (
              isUltra &&
              (tType === 'brick' ||
                tType === 'underground_brick' ||
                tType === 'castle_brick' ||
                tType === 'castle_stone' ||
                tType === 'sandstone_brick')
            ) {
              ctx.fillStyle = 'rgba(255, 248, 224, 0.14)';
              ctx.fillRect(screenX + 1, screenY + 1, 6, 0.7);
              ctx.fillRect(screenX + 9, screenY + 1, 6, 0.7);
              ctx.fillRect(screenX + 5, screenY + 9, 6, 0.7);
              ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
              ctx.fillRect(screenX + 1, screenY + 7.3, 6, 0.7);
              ctx.fillRect(screenX + 9, screenY + 7.3, 6, 0.7);
            }

            // Wood grain sheen & iron nail heads on planks and bridges
            if (isUltra && (tType === 'wood_plank' || tType === 'bridge')) {
              ctx.fillStyle = 'rgba(255, 228, 175, 0.20)';
              ctx.fillRect(screenX + 1, screenY + 3, T - 2, 0.8);
              ctx.fillRect(screenX + 2, screenY + 10, T - 4, 0.7);
              ctx.fillStyle = 'rgba(28, 18, 12, 0.45)';
              ctx.beginPath();
              ctx.arc(screenX + 2.5, screenY + 2.5, 0.85, 0, Math.PI * 2);
              ctx.arc(screenX + T - 2.5, screenY + 2.5, 0.85, 0, Math.PI * 2);
              ctx.fill();
            }

            // Organic emerald moss tufts on moss stone
            if (isUltra && tType === 'moss_stone' && !hasSolidUp) {
              ctx.fillStyle = 'rgba(110, 232, 118, 0.62)';
              ctx.beginPath();
              ctx.arc(screenX + 3.5, screenY + 0.5, 2.2, Math.PI, 0);
              ctx.arc(screenX + 9.5, screenY + 0.5, 2.6, Math.PI, 0);
              ctx.arc(screenX + 13.5, screenY + 0.5, 1.8, Math.PI, 0);
              ctx.fill();
            }

            // Puffy sunlit crest on cloud blocks
            if (isUltra && tType === 'cloud_block') {
              ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
              ctx.beginPath();
              ctx.arc(screenX + 4.5, screenY + 3.5, 2.5, Math.PI, 0);
              ctx.arc(screenX + 10.5, screenY + 3, 3.0, Math.PI, 0);
              ctx.fill();
            }

            // Warm hearth glow inside castle windows & specular brass knob on doors
            if (tType === 'castle_window' && typeof ctx.createRadialGradient === 'function') {
              const wg = ctx.createRadialGradient(screenX + 8, screenY + 8, 1, screenX + 8, screenY + 8, 9);
              wg.addColorStop(0, 'rgba(255, 198, 92, 0.28)');
              wg.addColorStop(1, 'rgba(255, 120, 30, 0)');
              ctx.fillStyle = wg;
              ctx.beginPath();
              ctx.arc(screenX + 8, screenY + 8, 9, 0, Math.PI * 2);
              ctx.fill();
            } else if (isUltra && (tType === 'castle_door' || tType === 'ghost_door_bottom')) {
              ctx.fillStyle = '#ffe588';
              ctx.beginPath();
              ctx.arc(screenX + 11.2, screenY + 9, 1.1, 0, Math.PI * 2);
              ctx.fill();
            }

            // Tactile ledge highlight & underside/side ambient shadow pass
            if (!hasSolidUp) {
              ctx.fillStyle = isUltra ? 'rgba(255, 255, 232, 0.26)' : 'rgba(255, 255, 232, 0.14)';
              ctx.fillRect(screenX, screenY, T, 1);
            }
            if (!hasSolidLeft) {
              ctx.fillStyle = isUltra ? 'rgba(255, 255, 232, 0.14)' : 'rgba(255, 255, 232, 0.08)';
              ctx.fillRect(screenX, screenY, 1, T);
            }
            if (!hasSolidDown) {
              ctx.fillStyle = isUltra ? 'rgba(6, 8, 22, 0.30)' : 'rgba(6, 8, 22, 0.18)';
              ctx.fillRect(screenX + 1, screenY + T, T, isUltra ? 2.4 : 1.6);
            }
            if (!hasSolidRight) {
              ctx.fillStyle = isUltra ? 'rgba(6, 8, 22, 0.20)' : 'rgba(6, 8, 22, 0.11)';
              ctx.fillRect(screenX + T - 1, screenY, 1, T);
            }
          }
        }
      }
    }
  }

  private renderFloatingPlatforms(ctx: CanvasRenderingContext2D) {
    if (this.floatingPlatforms.length === 0) return;
    const camX = this.camera.renderX;
    const isHd = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    const pulse = (Math.sin(Date.now() / 180) + 1) * 0.5;

    for (const plat of this.floatingPlatforms) {
      const sx = Math.round(plat.x - camX);
      const sy = Math.round(plat.y);
      if (sx + plat.width < -16 || sx > GameEngine.NES_WIDTH + 16) continue;

      if (isHd && typeof ctx.createLinearGradient === 'function') {
        // Soft spectral aura beneath platform
        const aura = ctx.createLinearGradient(0, sy + plat.height, 0, sy + plat.height + 9);
        aura.addColorStop(0, `rgba(182, 132, 255, ${(0.34 + pulse * 0.16).toFixed(3)})`);
        aura.addColorStop(1, 'rgba(130, 80, 220, 0)');
        ctx.fillStyle = aura;
        ctx.fillRect(sx + 1, sy + plat.height, plat.width - 2, 9);

        // Beveled haunted stone/wood body
        const bodyGrad = ctx.createLinearGradient(0, sy, 0, sy + plat.height);
        bodyGrad.addColorStop(0, '#9d7cd8');
        bodyGrad.addColorStop(0.28, '#54387a');
        bodyGrad.addColorStop(1, '#24143c');
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.roundRect(sx, sy, plat.width, plat.height, 2);
        ctx.fill();
        ctx.strokeStyle = '#140924';
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // Crisp top specular strip
        ctx.fillStyle = 'rgba(235, 220, 255, 0.58)';
        ctx.fillRect(sx + 1.5, sy + 0.8, plat.width - 3, 1.1);

        // Plank seams & glowing amethyst rivets
        ctx.fillStyle = 'rgba(20, 10, 36, 0.6)';
        for (let px = 12; px < plat.width - 4; px += 12) {
          ctx.fillRect(sx + px, sy + 1, 0.8, plat.height - 2);
        }
        ctx.fillStyle = '#f2dcff';
        ctx.beginPath();
        ctx.arc(sx + 4, sy + plat.height * 0.55, 1.15, 0, Math.PI * 2);
        ctx.arc(sx + plat.width - 4, sy + plat.height * 0.55, 1.15, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Spectral purple aura beneath platform
        ctx.fillStyle = `rgba(168, 120, 255, ${(0.18 + pulse * 0.14).toFixed(2)})`;
        ctx.fillRect(sx + 2, sy + plat.height, plat.width - 4, 4);
        ctx.fillRect(sx + 6, sy + plat.height + 4, plat.width - 12, 2);

        // Dark wood/stone haunted platform body
        ctx.fillStyle = '#180c28';
        ctx.fillRect(sx, sy, plat.width, plat.height);
        ctx.fillStyle = '#483068';
        ctx.fillRect(sx + 1, sy + 1, plat.width - 2, plat.height - 2);

        // Top plank highlight
        ctx.fillStyle = '#9070c8';
        ctx.fillRect(sx + 1, sy + 1, plat.width - 2, 2);

        // Plank seams & glowing rivets
        ctx.fillStyle = '#241438';
        for (let px = 12; px < plat.width - 4; px += 12) {
          ctx.fillRect(sx + px, sy + 1, 1, plat.height - 2);
        }
        ctx.fillStyle = '#e8c8ff';
        ctx.fillRect(sx + 3, sy + 4, 2, 2);
        ctx.fillRect(sx + plat.width - 5, sy + 4, 2, 2);
      }
    }
  }

  private getGoalFrontPostGroundY(): number {
    const T = GameEngine.TILE_SIZE;
    const frontCenterTx = Math.floor((this.level.flagX + 28) / T);
    for (let ty = 12; ty < this.level.height; ty++) {
      const tile = this.level.tiles[ty]?.[frontCenterTx];
      if (tile && tile.type !== 'lava' && this.isSolidTile(tile.type)) {
        return ty * T;
      }
    }
    return 13 * T;
  }

  private renderMidwayCheckpoints(ctx: CanvasRenderingContext2D) {
    if (!this.level.checkpoints || this.level.checkpoints.length === 0) return;
    const camX = this.camera.renderX;
    const isHd = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    this.level.checkpoints.forEach((cp, idx) => {
      if (!cp.visible) return;
      const sx = Math.round(cp.x - camX);
      if (sx < -24 || sx > GameEngine.NES_WIDTH + 24) return;
      const sy = Math.round(cp.respawnPos.y + 16);
      const topY = sy - 34;
      const activated = this.activatedCheckpointIndices.has(idx);

      if (isHd && activated && typeof ctx.createRadialGradient === 'function') {
        const glow = ctx.createRadialGradient(sx + 9, topY + 6, 1, sx + 9, topY + 6, 18);
        glow.addColorStop(0, 'rgba(88, 248, 152, 0.38)');
        glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(sx + 9, topY + 6, 18, 0, Math.PI * 2);
        ctx.fill();
      }

      // Left & right SMW Midway Gate posts
      ctx.fillStyle = '#181828';
      ctx.fillRect(sx, topY, 4, 34);
      ctx.fillRect(sx + 14, topY, 4, 34);
      if (isHd && typeof ctx.createLinearGradient === 'function') {
        const postGrad = ctx.createLinearGradient(sx, 0, sx + 4, 0);
        postGrad.addColorStop(0, '#9cb0cc');
        postGrad.addColorStop(0.5, '#f2f7ff');
        postGrad.addColorStop(1, '#7a8aa6');
        ctx.fillStyle = postGrad;
        ctx.fillRect(sx + 0.8, topY + 1, 2.4, 32.5);
        const postGrad2 = ctx.createLinearGradient(sx + 14, 0, sx + 18, 0);
        postGrad2.addColorStop(0, '#9cb0cc');
        postGrad2.addColorStop(0.5, '#f2f7ff');
        postGrad2.addColorStop(1, '#7a8aa6');
        ctx.fillStyle = postGrad2;
        ctx.fillRect(sx + 14.8, topY + 1, 2.4, 32.5);
        // Rounded gold dome finials
        ctx.fillStyle = '#f8d838';
        ctx.beginPath();
        ctx.arc(sx + 2, topY - 1, 2.4, 0, Math.PI * 2);
        ctx.arc(sx + 16, topY - 1, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff9c4';
        ctx.beginPath();
        ctx.arc(sx + 1.3, topY - 1.7, 0.8, 0, Math.PI * 2);
        ctx.arc(sx + 15.3, topY - 1.7, 0.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#dce4f2';
        ctx.fillRect(sx + 1, topY + 2, 2, 31);
        ctx.fillRect(sx + 15, topY + 2, 2, 31);
        ctx.fillStyle = '#f8d838';
        ctx.fillRect(sx, topY - 2, 4, 3);
        ctx.fillRect(sx + 14, topY - 2, 4, 3);
      }

      // Midway crossbar ribbon (rises to top when activated)
      const tapeY = activated ? topY + 5 : sy - 14;
      ctx.fillStyle = activated ? '#58f898' : '#ffffff';
      ctx.fillRect(sx + 3, tapeY, 12, 3);
      ctx.fillStyle = activated ? '#10b981' : '#e02820';
      ctx.fillRect(sx + 5, tapeY + 1, 8, 1);
    });
  }

  private renderFlagpole(ctx: CanvasRenderingContext2D) {
    if (!this.hasGoalPointsPost()) return;
    const poleScreenX = Math.round(this.level.flagX - this.camera.renderX);
    if (poleScreenX < -44 || poleScreenX > GameEngine.NES_WIDTH + 44) return;

    const T = GameEngine.TILE_SIZE;

    // Back pillar pedestal collar resting on its base block (row 12 = y:192)
    ctx.fillStyle = '#181828';
    ctx.fillRect(poleScreenX + 2, 12 * T - 5, 12, 5);
    ctx.fillStyle = '#8494b0';
    ctx.fillRect(poleScreenX + 3, 12 * T - 4, 10, 1);
    ctx.fillStyle = '#4e5c78';
    ctx.fillRect(poleScreenX + 3, 12 * T - 3, 10, 2);
    ctx.fillStyle = '#f8d838';
    ctx.fillRect(poleScreenX + 4, 12 * T - 4, 2, 1);

    // 2.5D angled top crossbeam arch connecting back cap (x+8, y:39) to front cap (x+28, y:45)
    const archStartX = poleScreenX + 9;
    const archStartY = 2 * T + 7; // 39
    const isHdGate = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    if (isHdGate && typeof ctx.createLinearGradient === 'function') {
      const x1 = archStartX;
      const y1 = archStartY;
      const x2 = archStartX + 20;
      const y2 = archStartY + 6;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x1, y1 - 1);
      ctx.lineTo(x2, y2 - 1);
      ctx.lineTo(x2, y2 + 5.5);
      ctx.lineTo(x1, y1 + 5.5);
      ctx.closePath();
      const beamGrad = ctx.createLinearGradient(0, y1 - 1, 0, y2 + 5);
      beamGrad.addColorStop(0, '#ffffff');
      beamGrad.addColorStop(0.35, '#dce4f2');
      beamGrad.addColorStop(1, '#586884');
      ctx.fillStyle = beamGrad;
      ctx.fill();
      ctx.strokeStyle = '#181828';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();
    } else {
      const archSteps = 20;
      for (let i = 0; i <= archSteps; i++) {
        const px = archStartX + i;
        const py = archStartY + Math.round((i / archSteps) * 6);
        // Crisp 1px top & bottom border
        ctx.fillStyle = '#181828';
        ctx.fillRect(px, py - 1, 1, 7);
        // Silver-white beveled arch bar
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px, py, 1, 1);
        ctx.fillStyle = '#dce4f2';
        ctx.fillRect(px, py + 1, 1, 2);
        ctx.fillStyle = '#647490';
        ctx.fillRect(px, py + 3, 1, 2);
      }
    }

    // Centered SMW Golden Goal Crest / Checkered Header Plaque on top arch
    const crestX = poleScreenX + 14;
    const crestY = 2 * T + 5;
    ctx.fillStyle = '#181828';
    ctx.fillRect(crestX, crestY, 10, 9);
    ctx.fillStyle = '#f8d838';
    ctx.fillRect(crestX + 1, crestY + 1, 8, 7);
    ctx.fillStyle = '#182444';
    ctx.fillRect(crestX + 2, crestY + 2, 6, 5);
    // Checkered diamond/star emblem inside plaque
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(crestX + 4, crestY + 2, 2, 5);
    ctx.fillRect(crestX + 2, crestY + 4, 6, 1);
    ctx.fillStyle = '#fce078';
    ctx.fillRect(crestX + 4, crestY + 4, 2, 1);

    // Moving SMW Goal Tape (checkered white & gold ribbon spanning between both pillars)
    const tapeY = Math.round(this.goalTapeY);
    if (!this.goalTapeCut) {
      const shimmerPhase = Math.floor(Date.now() / 120) % 4;
      // Back slider ring on left pillar
      ctx.fillStyle = '#181828';
      ctx.fillRect(poleScreenX + 4, tapeY - 1, 7, 6);
      ctx.fillStyle = '#f8d038';
      ctx.fillRect(poleScreenX + 5, tapeY, 5, 4);

      // Diagonal 2.5D ribbon connecting back slider (x+10, tapeY) to front slider (x+25, tapeY+3)
      const tapeSpan = 16;
      for (let i = 0; i < tapeSpan; i++) {
        const rx = poleScreenX + 10 + i;
        const ry = tapeY + Math.round((i / tapeSpan) * 3);
        ctx.fillStyle = '#181828';
        ctx.fillRect(rx, ry - 1, 1, 6);
        const isLightSeg = ((i + shimmerPhase) >> 1) % 2 === 0;
        ctx.fillStyle = isLightSeg ? '#ffffff' : '#fce078';
        ctx.fillRect(rx, ry, 1, 2);
        ctx.fillStyle = isLightSeg ? '#dce4f2' : '#e8a820';
        ctx.fillRect(rx, ry + 2, 1, 2);
      }
    } else {
      // Subtle cut ribbon stub remaining on back slider clip
      ctx.fillStyle = '#181828';
      ctx.fillRect(poleScreenX + 4, tapeY - 1, 7, 5);
      ctx.fillStyle = '#f8d038';
      ctx.fillRect(poleScreenX + 5, tapeY, 5, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(poleScreenX + 10, tapeY, 3, 2);
    }
  }

  private renderFlagpoleForeground(ctx: CanvasRenderingContext2D) {
    if (!this.hasGoalPointsPost()) return;
    const poleScreenX = Math.round(this.level.flagX - this.camera.renderX);
    if (poleScreenX < -44 || poleScreenX > GameEngine.NES_WIDTH + 44) return;

    const T = GameEngine.TILE_SIZE;
    const frontPostX = poleScreenX + 20;
    const frontCapY = 2 * T + 6; // 38 (6px lower than back cap for 2.5D perspective)
    const shaftTopY = frontCapY + T; // 54
    const groundY = this.getGoalFrontPostGroundY();
    const shaftBottomY = Math.max(shaftTopY, groundY - 5);

    // Front cylindrical pillar shaft extending cleanly down to ground pedestal
    for (let y = shaftTopY; y < shaftBottomY; y += T) {
      const remaining = shaftBottomY - y;
      if (remaining >= T) {
        ctx.drawImage(this.atlas.flagPoleBody, frontPostX, y);
      } else {
        ctx.drawImage(this.atlas.flagPoleBody, 0, 0, T, remaining, frontPostX, y, T, remaining);
      }
    }

    // Front dome finial cap
    ctx.drawImage(this.atlas.flagPoleTop, frontPostX, frontCapY);

    // Front slider ring on tape height
    const tapeY = Math.round(this.goalTapeY) + 3;
    if (tapeY >= shaftTopY && tapeY <= shaftBottomY - 4) {
      ctx.fillStyle = '#181828';
      ctx.fillRect(frontPostX + 4, tapeY - 1, 8, 6);
      ctx.fillStyle = '#f8d038';
      ctx.fillRect(frontPostX + 5, tapeY, 6, 4);
      ctx.fillStyle = '#fff8c8';
      ctx.fillRect(frontPostX + 6, tapeY + 1, 2, 2);
    }

    // Solid stepped stone & iron pedestal base resting cleanly on groundY (no floating pillar)
    ctx.fillStyle = '#181828';
    ctx.fillRect(frontPostX + 2, groundY - 6, 12, 6);
    ctx.fillRect(frontPostX + 1, groundY - 4, 14, 4);
    ctx.fillStyle = '#dce4f2';
    ctx.fillRect(frontPostX + 3, groundY - 5, 10, 1);
    ctx.fillStyle = '#8494b0';
    ctx.fillRect(frontPostX + 2, groundY - 3, 12, 1);
    ctx.fillStyle = '#4e5c78';
    ctx.fillRect(frontPostX + 2, groundY - 2, 12, 1);
    ctx.fillStyle = '#f8d838';
    ctx.fillRect(frontPostX + 4, groundY - 5, 2, 1);

    // Refined height tick markers & compact SMW point tags (50 / 30 / 10)
    const markers: { label: string; y: number; color: string }[] = [
      { label: '50', y: 56, color: '#fce078' },
      { label: '30', y: 110, color: '#ffffff' },
      { label: '10', y: 162, color: '#d8e4f4' },
    ];
    ctx.save();
    ctx.font = '5px "Press Start 2P", monospace';
    for (const m of markers) {
      if (m.y >= groundY - 10) continue;
      // Subtle gold-rimmed tick notch on the front pillar
      ctx.fillStyle = '#181828';
      ctx.fillRect(frontPostX + 11, m.y - 3, 4, 3);
      ctx.fillStyle = m.color;
      ctx.fillRect(frontPostX + 11, m.y - 2, 3, 1);
      // Compact translucent backing for crisp legibility against any sky/scenery
      ctx.fillStyle = 'rgba(16, 20, 36, 0.55)';
      ctx.fillRect(frontPostX + 14, m.y - 6, 13, 8);
      ctx.fillStyle = '#000000';
      ctx.fillText(m.label, frontPostX + 16, m.y + 1);
      ctx.fillStyle = m.color;
      ctx.fillText(m.label, frontPostX + 15, m.y);
    }
    ctx.restore();
  }

  private renderBonusStage(ctx: CanvasRenderingContext2D) {
    // 1. SMW Indigo Bonus Room Backdrop with diamond checker pattern
    this.renderBonusBackdrop(ctx, 0);

    // 2. Bonus Stage Banner
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '7px "Press Start 2P", monospace';
    const bonusBanner = tGame('BONUS STAGE · VIDAS & POWER-UPS');
    ctx.fillStyle = '#000000';
    ctx.fillText(bonusBanner, GameEngine.NES_WIDTH / 2 + 1, 45);
    ctx.fillStyle = '#fce078';
    ctx.fillText(bonusBanner, GameEngine.NES_WIDTH / 2, 44);
    const rem = this.bonusStageBlocks.filter(b => !b.resolved).length;
    ctx.font = '5px "Press Start 2P", monospace';
    ctx.fillStyle = '#58f898';
    if (this.bonusStageFinishDelay > 0) {
      const doneMsg =
        this.bonusStageLivesWon > 0
          ? `${tGame('BONUS CONCLUIDO!')} +${this.bonusStageLivesWon} ${tGame('VIDAS')}`
          : tGame('BONUS CONCLUIDO!');
      ctx.fillText(doneMsg, GameEngine.NES_WIDTH / 2, 55);
    } else {
      ctx.fillText(`${tGame('RESTAM')}: ${rem}/9   ${tGame('VIDAS GANHAS')}: +${this.bonusStageLivesWon}`, GameEngine.NES_WIDTH / 2, 55);
    }
    ctx.restore();

    // 3. Floor & spent tiles
    this.renderTiles(ctx);

    // 4. Active 3x3 rotating SMW Bonus Blocks
    const resolvedTags: Record<BonusBlockFace, { label: string; color: string }> = {
      '1up': { label: '1UP', color: '#58f898' },
      mushroom: { label: 'SUP', color: '#ff6868' },
      flower: { label: 'FIR', color: '#ffa848' },
      feather: { label: 'PEN', color: '#58f8f8' },
      leaf: { label: 'TAN', color: '#f0b868' },
      femboy: { label: 'FEM', color: '#ff80d8' },
    };
    for (const b of this.bonusStageBlocks) {
      const tile = this.level.tiles[b.ty]?.[b.tx];
      const bump = tile ? Math.round(tile.bumpOffset) : 0;
      const bx = b.x;
      const by = b.y + bump;

      if (b.resolved) {
        if (b.result) {
          const tag = resolvedTags[b.result];
          ctx.save();
          ctx.font = '5px "Press Start 2P", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = tag.color;
          ctx.fillText(tag.label, bx + 8, by + 11);
          ctx.restore();
        }
        continue;
      }

      // Gleaming SMW roulette box
      ctx.fillStyle = '#000000';
      ctx.fillRect(bx, by, 16, 16);
      ctx.fillStyle = '#fce078';
      ctx.fillRect(bx + 1, by + 1, 14, 14);
      ctx.fillStyle = '#182448';
      ctx.fillRect(bx + 2, by + 2, 12, 12);

      const activeFaces = this.getActiveBonusFaces();
      const face = activeFaces[b.faceIndex % activeFaces.length];
      const sprite =
        face === '1up'
          ? this.atlas.itemMushroom1Up
          : face === 'mushroom'
          ? this.atlas.itemMushroomSuper
          : face === 'flower'
          ? this.atlas.itemFireFlowerFrames[0]
          : face === 'feather'
          ? this.atlas.itemFeather
          : face === 'leaf'
          ? this.atlas.itemSuperLeaf
          : this.atlas.itemFemboy;
      if (sprite) {
        ctx.drawImage(sprite, bx + 2, by + 2, 12, 12);
      }
    }

    // 5. Mario & Particles & HUD
    this.renderMario(ctx);
    this.particleSystem.render(
      ctx,
      0,
      GameEngine.NES_WIDTH,
      this.atlas,
      this.graphicsQuality !== 'classic' && this.sharpHdContours
    );
    this.renderInCanvasHUD(ctx);

    // 6. SMW Circular Iris-Out Closing Curtain
    if (this.bonusStageIrisProgress > 0) {
      const centerX = Math.round(this.marioX + 8);
      const centerY = Math.round(this.marioY + this.getMarioHeight() / 2);
      const maxRadius = 280;
      const radius = Math.max(0, maxRadius * (1 - this.bonusStageIrisProgress));
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.rect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
      if (radius > 0.5) {
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2, true);
      }
      ctx.fill('evenodd');
      ctx.restore();
    }
  }

  private renderItems(ctx: CanvasRenderingContext2D) {
    const camX = this.camera.renderX;
    const coinFrame = Math.floor((Date.now() / 120) % 4);
    const flowerFrame = Math.floor((Date.now() / 100) % 4);
    const starFrame = Math.floor((Date.now() / 70) % Math.max(1, this.atlas.itemStarFrames.length));

    const isHdItems = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    this.items.forEach(item => {
      const ix = Math.round(item.x - camX);
      const iy = Math.round(item.y);
      if (ix < -24 || ix > GameEngine.NES_WIDTH + 24) return;
      if (isHdItems && !item.collected && item.grounded && item.type !== 'coin' && item.type !== 'w_coin') {
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.beginPath();
        ctx.ellipse(ix + 8, iy + 15.5, 6.5, 1.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // R1.16.OV.4: Giant Floating "W" Coin rendering
      if (item.type === 'w_coin') {
        const nowMs = Date.now();
        const phase = (item.wCoinIndex ?? 0);
        const bobY = isHdItems
          ? Math.sin(nowMs / 220 + phase * 1.4) * 3
          : Math.round(Math.sin(nowMs / 220 + phase * 1.4) * 3);
        const spinScale = Math.max(0.3, Math.abs(Math.cos(nowMs / 320 + phase * 0.9)));
        const cx = ix + 10;
        const cy = iy + 13 + bobY;
        const rx = isHdItems ? Math.max(3, 10.2 * spinScale) : Math.max(3, Math.round(10 * spinScale));
        const ry = isHdItems ? 13.2 : 13;

        ctx.save();
        if (isHdItems && typeof ctx.createLinearGradient === 'function' && typeof ctx.createRadialGradient === 'function') {
          // Soft radiant golden aura halo
          const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, 20);
          aura.addColorStop(0, 'rgba(255, 240, 120, 0.45)');
          aura.addColorStop(0.55, 'rgba(252, 192, 32, 0.18)');
          aura.addColorStop(1, 'rgba(252, 160, 0, 0)');
          ctx.fillStyle = aura;
          ctx.beginPath();
          ctx.arc(cx, cy, 20, 0, Math.PI * 2);
          ctx.fill();

          // Dark bronze metallic coin rim
          ctx.fillStyle = '#5a2e00';
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx + 1.0, ry + 1.0, 0, 0, Math.PI * 2);
          ctx.fill();

          // Brushed gold medallion face gradient
          const goldG = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
          goldG.addColorStop(0, '#fff7a8');
          goldG.addColorStop(0.35, '#ffd428');
          goldG.addColorStop(0.75, '#f09e08');
          goldG.addColorStop(1, '#c86c00');
          ctx.fillStyle = goldG;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();

          // Inner milled coin bezel ring
          ctx.strokeStyle = 'rgba(130, 68, 0, 0.55)';
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.ellipse(cx, cy, Math.max(1.2, rx * 0.78), ry * 0.80, 0, 0, Math.PI * 2);
          ctx.stroke();

          // Crisp sunlit specular crescent
          ctx.strokeStyle = 'rgba(255, 255, 224, 0.9)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.ellipse(cx, cy, Math.max(1.5, rx * 0.88), ry * 0.88, 0, Math.PI * 1.12, Math.PI * 1.62);
          ctx.stroke();

          // Razor-sharp embossed "W" vector letter when facing camera
          if (spinScale > 0.42) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.scale(Math.min(1, spinScale * 1.05), 1);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.strokeStyle = '#7c3c00';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(-5.0, -4.6);
            ctx.lineTo(-2.7, 4.4);
            ctx.lineTo(0, -1.6);
            ctx.lineTo(2.7, 4.4);
            ctx.lineTo(5.0, -4.6);
            ctx.stroke();

            ctx.strokeStyle = '#fff9c4';
            ctx.lineWidth = 1.1;
            ctx.stroke();
            ctx.restore();
          }

          // Twinkling corner sparkle on the coin edge
          const sp = 0.5 + 0.5 * Math.sin(nowMs / 170 + phase);
          if (sp > 0.55) {
            const sx = cx + rx * 0.6;
            const sy = cy - ry * 0.58;
            const ss = 2.2 * sp;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(sx, sy - ss);
            ctx.quadraticCurveTo(sx + 0.4, sy - 0.4, sx + ss, sy);
            ctx.quadraticCurveTo(sx + 0.4, sy + 0.4, sx, sy + ss);
            ctx.quadraticCurveTo(sx - 0.4, sy + 0.4, sx - ss, sy);
            ctx.quadraticCurveTo(sx - 0.4, sy - 0.4, sx, sy - ss);
            ctx.closePath();
            ctx.fill();
          }
        } else {
          // Outer golden rim
          ctx.fillStyle = '#683800';
          ctx.fillRect(cx - rx - 1, cy - ry + 2, (rx + 1) * 2, ry * 2 - 4);
          ctx.fillRect(cx - rx + 1, cy - ry, Math.max(2, (rx - 1) * 2), ry * 2);

          // Main bright gold coin face
          ctx.fillStyle = '#f8c818';
          ctx.fillRect(cx - rx, cy - ry + 2, rx * 2, ry * 2 - 4);
          ctx.fillRect(cx - Math.max(1, rx - 2), cy - ry + 1, Math.max(2, (rx - 2) * 2), ry * 2 - 2);

          // Highlight & bevel
          ctx.fillStyle = '#fff59d';
          ctx.fillRect(cx - Math.max(1, rx - 2), cy - ry + 2, Math.max(2, rx), 2);
          ctx.fillStyle = '#d48200';
          ctx.fillRect(cx - Math.max(1, rx - 2), cy + ry - 4, Math.max(2, (rx - 2) * 2), 2);

          // Crisp embossed "W" letter when coin faces camera
          if (spinScale > 0.48) {
            ctx.fillStyle = '#8c4800';
            ctx.fillRect(cx - 5, cy - 5, 2, 8);
            ctx.fillRect(cx - 3, cy + 1, 2, 4);
            ctx.fillRect(cx - 1, cy - 2, 2, 4);
            ctx.fillRect(cx + 1, cy + 1, 2, 4);
            ctx.fillRect(cx + 3, cy - 5, 2, 8);

            ctx.fillStyle = '#fff9c4';
            ctx.fillRect(cx - 5, cy - 6, 2, 7);
            ctx.fillRect(cx + 3, cy - 6, 2, 7);
          }
        }
        ctx.restore();
        return;
      }

      let sprite: HTMLCanvasElement | null = null;
      if (item.type === 'leaf') {
        sprite = this.atlas.itemSuperLeaf;
      } else if (item.type === 'feather') {
        sprite = this.atlas.itemFeather;
      } else if (item.type === 'mushroom') {
        sprite = this.atlas.itemMushroomSuper;
      } else if (item.type === '1up') {
        sprite = this.atlas.itemMushroom1Up;
      } else if (item.type === 'fireflower') {
        sprite = this.atlas.itemFireFlowerFrames[flowerFrame];
      } else if (item.type === 'coin') {
        sprite = this.atlas.itemCoinFrames[coinFrame];
      } else if (item.type === 'star') {
        sprite = this.atlas.itemStarFrames[starFrame] ?? this.atlas.itemFireFlowerFrames[flowerFrame];
      } else if (item.type === 'femboy') {
        sprite = this.atlas.itemFemboy;
      }

      if (!sprite) return;

      if (item.emerging) {
        // Clip emerging item neatly at the top lip of the ? block so it rises out from inside
        const blockTopY = item.emergeY + 16;
        ctx.save();
        ctx.beginPath();
        ctx.rect(ix - 2, 0, 20, Math.max(0, blockTopY));
        ctx.clip();
        ctx.drawImage(sprite, ix, iy);
        ctx.restore();
      } else {
        ctx.drawImage(sprite, ix, iy);
      }
    });
  }

  private renderYoshis(ctx: CanvasRenderingContext2D) {
    if (this.yoshis.length === 0) return;
    const camX = this.camera.renderX;
    this.yoshis.forEach(yoshi => {
      const yx = Math.round(yoshi.x - camX);
      const yy = Math.round(yoshi.y);
      if (yx < -28 || yx > GameEngine.NES_WIDTH + 28) return;
      const sprite =
        yoshi.state === 'runaway' && yoshi.animFrame === 1 ? this.atlas.yoshiWalk : this.atlas.yoshiIdle;
      ctx.save();
      if (yoshi.facing === 'left') {
        ctx.translate(yx + yoshi.width, yy);
        ctx.scale(-1, 1);
        ctx.drawImage(sprite, 0, 0);
      } else {
        ctx.drawImage(sprite, yx, yy);
      }
      ctx.restore();
    });
  }

  private traceSmwKeyholePath(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number) {
    const r = 6.2 * scale;
    const headCy = cy - 3.5 * scale;
    const neckAngle = Math.PI * 0.28;
    const rightStartAngle = neckAngle;
    const leftEndAngle = Math.PI - neckAngle;
    const bottomY = cy + 10.5 * scale;
    const bottomHalfW = 5.2 * scale;
    ctx.arc(cx, headCy, r, rightStartAngle, leftEndAngle, true);
    ctx.lineTo(cx - bottomHalfW, bottomY);
    ctx.lineTo(cx + bottomHalfW, bottomY);
    ctx.closePath();
  }

  private renderKeyholeClearTransition(ctx: CanvasRenderingContext2D, camX: number) {
    const activeKh = this.keyholes.find(k => k.id === this.activeKeyholeId);
    const khScreenX = activeKh ? Math.round(activeKh.x + 8 - camX) : Math.round(this.marioX + 8 - camX);
    const khScreenY = activeKh ? Math.round(activeKh.y + 12) : Math.round(this.marioY + 12);
    const t = Math.max(1, this.keyholeTotalTimer);
    const irisProg = Math.min(1, Math.max(0, (t - 15) / 62));

    // Pitch-black hold after the keyhole iris finishes closing (no bright flash before leaving the stage)
    if (irisProg >= 0.99) {
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
      ctx.restore();
      return;
    }

    // 1. Growing SMW keyhole emblem + golden key sliding/locking inside it
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    let emblemScale = 1;
    if (t <= 14) {
      // Crisp lock-in bounce when key snaps into keyhole
      emblemScale = t < 10 ? 1 : 1 + Math.sin(((t - 10) / 4) * Math.PI) * 0.28;
    } else {
      emblemScale = 1.08 + Math.min(3.1, (t - 15) * 0.08);
    }

    ctx.save();
    ctx.translate(khScreenX, khScreenY);
    ctx.scale(emblemScale, emblemScale);
    ctx.drawImage(this.atlas.itemKeyhole, -8, -12);
    ctx.restore();

    // Draw golden Key sliding into the keyhole slot and turning/disappearing inside the lock
    if (t <= 26) {
      const keyScreenX = Math.round(this.keyholeKeyX - camX) + 8;
      const keyScreenY = Math.round(this.keyholeKeyY) + 8;
      let keyScale = 1;
      let keyAngle = 0;
      let keyAlpha = 1;
      if (t > 10 && t <= 15) {
        const turnT = (t - 10) / 5;
        keyAngle = Math.sin(turnT * Math.PI) * 0.42;
        keyScale = 1 - turnT * 0.14;
      } else if (t > 15) {
        const absorbT = Math.min(1, (t - 15) / 11);
        keyScale = Math.max(0.15, 0.86 * (1 - absorbT));
        keyAlpha = Math.max(0, 1 - absorbT);
      }

      ctx.save();
      ctx.globalAlpha = keyAlpha;
      ctx.translate(keyScreenX, keyScreenY);
      if (keyAngle !== 0) ctx.rotate(keyAngle);
      ctx.scale(keyScale, keyScale);
      ctx.drawImage(this.atlas.itemKey, -8, -8);
      ctx.restore();
    }
    ctx.restore();

    // 2. Iconic SMW keyhole-shaped black iris curtain sweeping inward around (khScreenX, khScreenY)
    if (irisProg > 0) {
      const apertureScale = 34 * Math.pow(1 - irisProg, 1.55);
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.rect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);
      if (apertureScale > 0.25) {
        this.traceSmwKeyholePath(ctx, khScreenX, khScreenY, apertureScale);
      }
      ctx.fill('evenodd');

      if (apertureScale > 0.45 && apertureScale < 26) {
        ctx.beginPath();
        this.traceSmwKeyholePath(ctx, khScreenX, khScreenY, apertureScale);
        ctx.strokeStyle = '#f8d038';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private renderKeyholes(ctx: CanvasRenderingContext2D) {
    if (this.keyholes.length === 0) return;
    const camX = this.camera.renderX;
    for (const kh of this.keyholes) {
      if (this.keyholeTransitionActive && kh.id === this.activeKeyholeId) {
        // Active keyhole is rendered cleanly in renderKeyholeClearTransition inside the keyhole curtain
        continue;
      }
      const kx = Math.round(kh.x - camX);
      const ky = Math.round(kh.y);
      if (kx < -24 || kx > GameEngine.NES_WIDTH + 24) continue;
      ctx.save();
      if (kh.activated && kh.animTimer > 0) {
        const scale = 1 + Math.min(2.2, kh.animTimer * 0.08);
        ctx.translate(kx + 8, ky + 12);
        ctx.scale(scale, scale);
        ctx.drawImage(this.atlas.itemKeyhole, -8, -12);
      } else {
        ctx.drawImage(this.atlas.itemKeyhole, kx, ky);
      }
      ctx.restore();
    }
  }

  private renderCarryables(ctx: CanvasRenderingContext2D, heldOnly: boolean) {
    if (this.carryables.length === 0) return;
    const camX = this.camera.renderX;
    const heldBobY =
      heldOnly && this.marioGrounded && Math.abs(this.marioVx) > 0.1 && this.marioAnimFrame === 1
        ? -1
        : 0;
    for (const obj of this.carryables) {
      if (obj.consumed) continue;
      const isHeld = this.heldCarryableId === obj.id;
      if (isHeld !== heldOnly) continue;

      const sx = Math.round(obj.x - camX);
      const sy = Math.round(obj.y) + (isHeld ? heldBobY : 0);
      if (sx < -24 || sx > GameEngine.NES_WIDTH + 24) continue;

      let sprite = this.atlas.itemKey;
      if (obj.kind === 'p_switch_blue') {
        sprite = obj.pressed ? this.atlas.itemPSwitchBluePressed : this.atlas.itemPSwitchBlue;
      } else if (obj.kind === 'p_switch_cyan') {
        sprite = obj.pressed ? this.atlas.itemPSwitchCyanPressed : this.atlas.itemPSwitchCyan;
      }

      ctx.save();
      if (obj.kind === 'key' && isHeld && this.marioFacing === 'left') {
        ctx.translate(sx + 16, sy);
        ctx.scale(-1, 1);
        ctx.drawImage(sprite, 0, 0);
      } else {
        ctx.drawImage(sprite, sx, sy);
      }
      ctx.restore();
    }
  }

  private renderHeldShell(ctx: CanvasRenderingContext2D) {
    if (this.heldShellEnemyId === null) return;
    const shell = this.enemies.find(e => e.id === this.heldShellEnemyId && e.alive);
    if (!shell) return;
    const camX = this.camera.renderX;
    const ex = Math.round(shell.x - camX);
    if (ex < -32 || ex > GameEngine.NES_WIDTH + 32) return;
    const heldBobY =
      this.marioGrounded && Math.abs(this.marioVx) > 0.1 && this.marioAnimFrame === 1 ? -1 : 0;
    const sprite =
      shell.type === 'bob_omb'
        ? shell.animFrame === 0
          ? this.atlas.bobOmbLit1
          : this.atlas.bobOmbLit2
        : shell.type === 'galoomba'
        ? this.atlas.galoombaFlipped
        : shell.type === 'koopatrol'
        ? this.atlas.koopatrolShell
        : shell.type === 'buzzy_beetle'
        ? this.atlas.buzzyShell
        : shell.type === 'red_koopa'
        ? this.atlas.redKoopaShell
        : this.atlas.koopaShell;
    ctx.drawImage(
      sprite,
      ex,
      Math.round(
        shell.y +
          (shell.type === 'bob_omb' || shell.type === 'buzzy_beetle' || shell.type === 'galoomba' || shell.type === 'koopatrol'
            ? 0
            : 2)
      ) + heldBobY
    );
  }

  private renderEnemies(ctx: CanvasRenderingContext2D) {
    const camX = this.camera.renderX;
    const isHdEnemies = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    this.enemies.forEach(e => {
      if (!e.alive && e.state !== 'flipped' && e.state !== 'squashed') return;
      if (this.heldShellEnemyId === e.id) return;
      const ex = Math.round(e.x - camX);
      if (ex < -32 || ex > GameEngine.NES_WIDTH + 32) return;

      // Grounded contact shadow beneath living enemies in HD / ULTRA HD
      if (
        isHdEnemies &&
        e.alive &&
        e.state !== 'flipped' &&
        e.type !== 'boo' &&
        e.type !== 'lava_bubble' &&
        e.type !== 'cheep_cheep' &&
        e.type !== 'blooper' &&
        e.type !== 'bullet_bill'
      ) {
        ctx.save();
        ctx.fillStyle = this.graphicsQuality === 'ultrahd' ? 'rgba(0, 0, 0, 0.26)' : 'rgba(0, 0, 0, 0.18)';
        ctx.beginPath();
        ctx.ellipse(
          ex + e.width * 0.5,
          e.y + e.height - 0.5,
          Math.max(5.5, e.width * 0.44),
          2.0,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      if (e.state === 'flipped') {
        // Upside down flipped enemy
        ctx.translate(ex + e.width / 2, e.y + e.height / 2);
        ctx.rotate(Math.PI);
        ctx.translate(-(ex + e.width / 2), -(e.y + e.height / 2));
      }

      if (e.type === 'goomba') {
        if (e.state === 'squashed') {
          ctx.drawImage(this.atlas.goombaSquashed, ex, Math.round(e.y + 1));
        } else {
          const frame = e.animFrame === 0 ? this.atlas.goombaWalk1 : this.atlas.goombaWalk2;
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      } else if (e.type === 'koopa' || e.type === 'red_koopa') {
        const isRed = e.type === 'red_koopa';
        if (e.state === 'shell_idle' || e.state === 'shell_moving') {
          const shakeX =
            e.state === 'shell_idle' && e.stateTimer > 0 && e.stateTimer < 60 && Math.floor(e.stateTimer / 3) % 2 === 0
              ? 1
              : 0;
          ctx.drawImage(isRed ? this.atlas.redKoopaShell : this.atlas.koopaShell, ex + shakeX, Math.round(e.y + 2));
        } else {
          const frame = isRed
            ? e.animFrame === 0
              ? this.atlas.redKoopaWalk1
              : this.atlas.redKoopaWalk2
            : e.animFrame === 0
            ? this.atlas.koopaWalk1
            : this.atlas.koopaWalk2;
          if (e.facing === 'right') {
            ctx.translate(ex + 16, Math.round(e.y));
            ctx.scale(-1, 1);
            ctx.drawImage(frame, 0, 0);
          } else {
            ctx.drawImage(frame, ex, Math.round(e.y));
          }
        }
      } else if (e.type === 'paratroopa') {
        const frame = e.animFrame === 0 ? this.atlas.paratroopa1 : this.atlas.paratroopa2;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, e.y);
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, e.y);
        }
      } else if (e.type === 'hammer_bro') {
        const isWindingUp = e.fireTimer !== undefined && e.fireTimer <= 16;
        const frame = isWindingUp
          ? this.atlas.hammerBroThrow
          : e.animFrame === 0
          ? this.atlas.hammerBroWalk1
          : this.atlas.hammerBroWalk2;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, e.y);
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, e.y);
        }
      } else if (e.type === 'piranha') {
        // Only render if protruding outside the pipe
        if (e.pipeOriginY === undefined || e.y < e.pipeOriginY - 2) {
          const frame = e.animFrame === 0 ? this.atlas.piranha1 : this.atlas.piranha2;
          ctx.save();
          if (e.pipeOriginY !== undefined) {
            ctx.beginPath();
            ctx.rect(ex - 8, 0, 32, e.pipeOriginY);
            ctx.clip();
          }
          ctx.drawImage(frame, ex - 4, e.y);
          ctx.restore();
        }
      } else if (e.type === 'blooper') {
        const frame = e.animFrame === 0 ? this.atlas.blooper1 : this.atlas.blooper2;
        ctx.drawImage(frame, ex, e.y);
      } else if (e.type === 'cheep_cheep' || e.type === 'fast_cheep') {
        const frame =
          e.type === 'fast_cheep'
            ? e.animFrame === 0
              ? this.atlas.fastCheep1
              : this.atlas.fastCheep2
            : e.animFrame === 0
            ? this.atlas.cheepCheep1
            : this.atlas.cheepCheep2;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, e.y);
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, e.y);
        }
      } else if (e.type === 'bullet_bill') {
        if (e.facing === 'right') {
          ctx.translate(ex + 16, e.y);
          ctx.scale(-1, 1);
          ctx.drawImage(this.atlas.bulletBill, 0, 0);
        } else {
          ctx.drawImage(this.atlas.bulletBill, ex, e.y);
        }
      } else if (e.type === 'lava_bubble') {
        const frame = e.animFrame === 0 ? this.atlas.lavaBubble1 : this.atlas.lavaBubble2;
        ctx.drawImage(frame, ex, e.y);
      } else if (e.type === 'bowser') {
        if (!e.hitFlashTimer || Math.floor(e.hitFlashTimer / 2) % 2 === 0) {
          const frame = e.animFrame === 0 ? this.atlas.bowser1 : this.atlas.bowser2;
          if (e.facing === 'right') {
            ctx.translate(ex + 24, e.y);
            ctx.scale(-1, 1);
            ctx.drawImage(frame, 0, 0);
          } else {
            ctx.drawImage(frame, ex, e.y);
          }
        }
        if (e.alive && e.bossName) {
          ctx.restore();
          ctx.save();
          const label = e.bossName.toUpperCase();
          ctx.font = '5px "Press Start 2P", monospace';
          ctx.textAlign = 'center';
          const tw = ctx.measureText(label).width;
          const bw = tw + 6;
          const bx = Math.round(ex + 12 - bw / 2);
          const by = Math.max(26, Math.round(e.y - 12));
          ctx.fillStyle = 'rgba(20, 4, 8, 0.88)';
          ctx.fillRect(bx, by, bw, 9);
          ctx.strokeStyle = '#fce078';
          ctx.lineWidth = 1;
          ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, 8);
          ctx.fillStyle = '#fce078';
          ctx.fillText(label, ex + 12, by + 7);
        }
      } else if (e.type === 'boo') {
        ctx.globalAlpha = 0.92;
        const frame = e.animFrame === 1 ? this.atlas.booShy : this.atlas.booChase;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, e.y);
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, e.y);
        }
      } else if (e.type === 'dry_bones') {
        if (e.state === 'shell_idle') {
          const shakeX = e.stateTimer < 45 && Math.floor(e.stateTimer / 3) % 2 === 0 ? 1 : 0;
          ctx.drawImage(this.atlas.dryBonesCrumbled, ex + shakeX, Math.round(e.y));
        } else {
          const frame = e.animFrame === 0 ? this.atlas.dryBonesWalk1 : this.atlas.dryBonesWalk2;
          if (e.facing === 'right') {
            ctx.translate(ex + 16, Math.round(e.y));
            ctx.scale(-1, 1);
            ctx.drawImage(frame, 0, 0);
          } else {
            ctx.drawImage(frame, ex, Math.round(e.y));
          }
        }
      } else if (e.type === 'spiny') {
        const frame = e.animFrame === 0 ? this.atlas.spiny1 : this.atlas.spiny2;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, Math.round(e.y));
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      } else if (e.type === 'buzzy_beetle') {
        if (e.state === 'shell_idle' || e.state === 'shell_moving') {
          const shakeX =
            e.state === 'shell_idle' && e.stateTimer > 0 && e.stateTimer < 60 && Math.floor(e.stateTimer / 3) % 2 === 0
              ? 1
              : 0;
          ctx.drawImage(this.atlas.buzzyShell, ex + shakeX, Math.round(e.y));
        } else {
          const frame = e.animFrame === 0 ? this.atlas.buzzyBeetle1 : this.atlas.buzzyBeetle2;
          if (e.facing === 'right') {
            ctx.translate(ex + 16, Math.round(e.y));
            ctx.scale(-1, 1);
            ctx.drawImage(frame, 0, 0);
          } else {
            ctx.drawImage(frame, ex, Math.round(e.y));
          }
        }
      } else if (e.type === 'monty_mole') {
        const frame = e.animFrame === 0 ? this.atlas.montyMole1 : this.atlas.montyMole2;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, Math.round(e.y));
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      } else if (e.type === 'chargin_chuck') {
        if (!e.hitFlashTimer || Math.floor(e.hitFlashTimer / 2) % 2 === 0) {
          const frame = e.animFrame === 0 ? this.atlas.charginChuck1 : this.atlas.charginChuck2;
          if (e.facing === 'right') {
            ctx.translate(ex + 18, Math.round(e.y));
            ctx.scale(-1, 1);
            ctx.drawImage(frame, 0, 0);
          } else {
            ctx.drawImage(frame, ex, Math.round(e.y));
          }
        }
      } else if (e.type === 'rex') {
        if (!e.hitFlashTimer || Math.floor(e.hitFlashTimer / 2) % 2 === 0) {
          const isSquished = (e.hp ?? 2) <= 1 || e.state === 'squashed';
          const frame = isSquished
            ? e.animFrame === 0
              ? this.atlas.rexSquished1
              : this.atlas.rexSquished2
            : e.animFrame === 0
            ? this.atlas.rexTall1
            : this.atlas.rexTall2;
          if (e.facing === 'right') {
            ctx.translate(ex + 16, Math.round(e.y));
            ctx.scale(-1, 1);
            ctx.drawImage(frame, 0, 0);
          } else {
            ctx.drawImage(frame, ex, Math.round(e.y));
          }
        }
      } else if (e.type === 'thwomp') {
        const frame = e.animFrame === 1 ? this.atlas.thwompAngry : this.atlas.thwompIdle;
        ctx.drawImage(frame, ex, Math.round(e.y));
      } else if (e.type === 'spike_top') {
        const frame = e.animFrame === 0 ? this.atlas.spikeTop1 : this.atlas.spikeTop2;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, Math.round(e.y));
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      } else if (e.type === 'bob_omb') {
        const isLit = e.state === 'shell_idle' || e.state === 'shell_moving';
        const frame = isLit
          ? e.animFrame === 0
            ? this.atlas.bobOmbLit1
            : this.atlas.bobOmbLit2
          : e.animFrame === 0
          ? this.atlas.bobOmb1
          : this.atlas.bobOmb2;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, Math.round(e.y));
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      } else if (e.type === 'para_goomba') {
        const frame = e.animFrame === 0 ? this.atlas.paraGoomba1 : this.atlas.paraGoomba2;
        ctx.drawImage(frame, ex, Math.round(e.y));
      } else if (e.type === 'swoop') {
        const frame =
          (e.swoopPhase ?? 'hanging') === 'hanging'
            ? this.atlas.swoopHang
            : e.animFrame === 0
            ? this.atlas.swoopFly1
            : this.atlas.swoopFly2;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, Math.round(e.y));
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      } else if (e.type === 'pokey') {
        const frame = e.animFrame === 0 ? this.atlas.pokey1 : this.atlas.pokey2;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, Math.round(e.y));
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      } else if (e.type === 'lakitu') {
        const frame = e.animFrame === 0 ? this.atlas.lakitu1 : this.atlas.lakitu2;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, Math.round(e.y));
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      } else if (e.type === 'magikoopa') {
        const isCasting = e.fireTimer !== undefined && e.fireTimer <= 16;
        const frame = isCasting ? this.atlas.magikoopaCast : this.atlas.magikoopa1;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, Math.round(e.y));
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      } else if (e.type === 'wiggler') {
        if (!e.hitFlashTimer || Math.floor(e.hitFlashTimer / 2) % 2 === 0) {
          const frame = e.enraged
            ? e.animFrame === 0
              ? this.atlas.wigglerAngry1
              : this.atlas.wigglerAngry2
            : e.animFrame === 0
            ? this.atlas.wiggler1
            : this.atlas.wiggler2;
          if (e.facing === 'right') {
            ctx.translate(ex + 24, Math.round(e.y));
            ctx.scale(-1, 1);
            ctx.drawImage(frame, 0, 0);
          } else {
            ctx.drawImage(frame, ex, Math.round(e.y));
          }
        }
      } else if (e.type === 'torpedo_ted') {
        const frame = e.animFrame === 0 ? this.atlas.torpedoTed1 : this.atlas.torpedoTed2;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, Math.round(e.y));
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      } else if (e.type === 'boom_boom') {
        const isSpinning = Boolean(e.hitFlashTimer && e.hitFlashTimer > 0);
        if (!e.hitFlashTimer || Math.floor(e.hitFlashTimer / 2) % 2 === 0) {
          const frame = isSpinning
            ? this.atlas.boomBoomSpin
            : e.animFrame === 0
            ? this.atlas.boomBoom1
            : this.atlas.boomBoom2;
          if (e.facing === 'right') {
            ctx.translate(ex + 24, Math.round(e.y));
            ctx.scale(-1, 1);
            ctx.drawImage(frame, 0, 0);
          } else {
            ctx.drawImage(frame, ex, Math.round(e.y));
          }
        }
      } else if (e.type === 'galoomba') {
        if (e.state === 'squashed') {
          ctx.drawImage(this.atlas.goombaSquashed, ex, Math.round(e.y + 1));
        } else if (e.state === 'shell_idle' || e.state === 'shell_moving') {
          ctx.drawImage(this.atlas.galoombaFlipped, ex, Math.round(e.y));
        } else {
          const frame = e.animFrame === 0 ? this.atlas.galoomba1 : this.atlas.galoomba2;
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      } else if (e.type === 'chain_chomp') {
        // Draw segmented iron chain back to anchor post
        const anchorScreenX = Math.round((e.originX ?? e.x) - camX) + 8;
        const anchorScreenY = Math.round(e.homeY ?? e.y) + 12;
        const bodyCenterX = ex + 10;
        const bodyCenterY = Math.round(e.y) + 10;
        for (let i = 1; i <= 4; i++) {
          const t = i / 5;
          const lx = Math.round(anchorScreenX + (bodyCenterX - anchorScreenX) * t);
          const ly = Math.round(anchorScreenY + (bodyCenterY - anchorScreenY) * t);
          ctx.fillStyle = '#141020';
          ctx.fillRect(lx - 2, ly - 2, 5, 5);
          ctx.fillStyle = '#8898b0';
          ctx.fillRect(lx - 1, ly - 1, 3, 3);
        }
        ctx.fillStyle = '#685848';
        ctx.fillRect(anchorScreenX - 3, anchorScreenY + 2, 6, 6);
        const frame = e.animFrame === 0 ? this.atlas.chainChomp1 : this.atlas.chainChomp2;
        if (e.facing === 'right') {
          ctx.drawImage(frame, ex, Math.round(e.y));
        } else {
          ctx.translate(ex + 20, Math.round(e.y));
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        }
      } else if (e.type === 'shy_guy') {
        const frame = e.animFrame === 0 ? this.atlas.shyGuy1 : this.atlas.shyGuy2;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, Math.round(e.y));
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      } else if (e.type === 'koopatrol') {
        if (e.state === 'shell_idle' || e.state === 'shell_moving') {
          ctx.drawImage(this.atlas.koopatrolShell, ex, Math.round(e.y));
        } else {
          const frame = e.animFrame === 0 ? this.atlas.koopatrol1 : this.atlas.koopatrol2;
          if (e.facing === 'right') {
            ctx.translate(ex + 16, Math.round(e.y));
            ctx.scale(-1, 1);
            ctx.drawImage(frame, 0, 0);
          } else {
            ctx.drawImage(frame, ex, Math.round(e.y));
          }
        }
      } else if (e.type === 'fire_bro') {
        const frame = e.animFrame === 0 ? this.atlas.fireBro1 : this.atlas.fireBro2;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, Math.round(e.y));
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      } else if (e.type === 'boomerang_bro') {
        const frame = e.animFrame === 0 ? this.atlas.boomerangBro1 : this.atlas.boomerangBro2;
        if (e.facing === 'right') {
          ctx.translate(ex + 16, Math.round(e.y));
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      } else if (e.type === 'fuzzy') {
        const frame = e.animFrame === 0 ? this.atlas.fuzzy1 : this.atlas.fuzzy2;
        ctx.drawImage(frame, ex, Math.round(e.y));
      } else if (e.type === 'sumo_bro') {
        if (!e.hitFlashTimer || Math.floor(e.hitFlashTimer / 2) % 2 === 0) {
          const frame = e.animFrame === 0 ? this.atlas.sumoBro1 : this.atlas.sumoBro2;
          if (e.facing === 'right') {
            ctx.translate(ex + 18, Math.round(e.y));
            ctx.scale(-1, 1);
            ctx.drawImage(frame, 0, 0);
          } else {
            ctx.drawImage(frame, ex, Math.round(e.y));
          }
        }
      } else if (e.type === 'urchin') {
        const frame = e.animFrame === 0 ? this.atlas.urchin1 : this.atlas.urchin2;
        ctx.drawImage(frame, ex, Math.round(e.y));
      } else if (e.type === 'bowser_jr') {
        const isSpinning = Boolean(e.hitFlashTimer && e.hitFlashTimer > 0);
        const frame = isSpinning
          ? this.atlas.bowserJrShell
          : e.animFrame === 0
          ? this.atlas.bowserJr1
          : this.atlas.bowserJr2;
        if (e.facing === 'right') {
          ctx.translate(ex + 20, Math.round(e.y));
          ctx.scale(-1, 1);
          ctx.drawImage(frame, 0, 0);
        } else {
          ctx.drawImage(frame, ex, Math.round(e.y));
        }
      }

      ctx.restore();
    });
  }

  private renderFireballs(ctx: CanvasRenderingContext2D) {
    const camX = this.camera.renderX;
    const isHd = this.graphicsQuality !== 'classic' && this.sharpHdContours;
    const frame = Math.floor((Date.now() / 60) % 4);
    this.fireballs.forEach(fb => {
      const fx = Math.round(fb.x - camX);
      if (fx < -8 || fx > GameEngine.NES_WIDTH + 8) return;
      const frames = fb.color === 'white' ? this.atlas.whiteFireballFrames : this.atlas.fireballFrames;
      if (isHd && !fb.exploding) {
        // Hot incandescent trail spark behind fireball
        ctx.save();
        const trailX = fb.x - camX - fb.vx * 1.1;
        const trailY = fb.y + 4 - fb.vy * 0.4;
        ctx.fillStyle = fb.color === 'white' ? 'rgba(220, 248, 255, 0.55)' : 'rgba(255, 196, 65, 0.52)';
        ctx.beginPath();
        ctx.arc(trailX + 4, trailY, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = fb.color === 'white' ? 'rgba(255, 255, 255, 0.7)' : 'rgba(255, 110, 28, 0.40)';
        ctx.beginPath();
        ctx.arc(trailX + 4 - fb.vx * 0.8, trailY, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (fb.exploding) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - fb.explodeTimer / 10);
        ctx.drawImage(frames[frame], fx, Math.round(fb.y));
        ctx.restore();
      } else {
        ctx.drawImage(frames[frame], fx, Math.round(fb.y));
      }
    });

    this.bossFireballs.forEach(bf => {
      const bx = Math.round(bf.x - camX);
      const by = Math.round(bf.y);
      if (bx < -20 || bx > GameEngine.NES_WIDTH + 20) return;
      const bFrame = Math.floor(bf.animTimer / 4) % 2;
      ctx.save();
      if (bf.vx > 0) {
        ctx.translate(bx + 16, by);
        ctx.scale(-1, 1);
        ctx.drawImage(this.atlas.bowserFireFrames[bFrame], 0, 0);
      } else {
        ctx.drawImage(this.atlas.bowserFireFrames[bFrame], bx, by);
      }
      ctx.restore();
    });

    this.hammerProjectiles.forEach(h => {
      const hx = Math.round(h.x - camX);
      const hy = Math.round(h.y);
      if (hx < -16 || hx > GameEngine.NES_WIDTH + 16 || hy > GameEngine.NES_HEIGHT + 16) return;
      const hFrame = Math.floor(h.animTimer / 3) % this.atlas.hammerFrames.length;
      const sprite = this.atlas.hammerFrames[hFrame];
      ctx.save();
      if (h.vx > 0) {
        ctx.translate(hx + 12, hy);
        ctx.scale(-1, 1);
        ctx.drawImage(sprite, 0, 0);
      } else {
        ctx.drawImage(sprite, hx, hy);
      }
      ctx.restore();
    });

    this.magicProjectiles.forEach(m => {
      const mx = Math.round(m.x - camX);
      const my = Math.round(m.y);
      if (mx < -16 || mx > GameEngine.NES_WIDTH + 16 || my < -16 || my > GameEngine.NES_HEIGHT + 16) return;
      ctx.save();
      if (m.kind === 'fire' || m.kind === 'flame') {
        if (isHd) {
          ctx.fillStyle = Math.floor(m.animTimer / 2) % 2 === 0 ? '#ff6420' : '#ffd848';
          ctx.beginPath();
          ctx.arc(mx + 5, my + 5, 4.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(mx + 5, my + 5, 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = Math.floor(m.animTimer / 2) % 2 === 0 ? '#fc5428' : '#fce058';
          ctx.fillRect(mx + 1, my + 1, 8, 8);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(mx + 3, my + 3, 4, 4);
        }
      } else if (m.kind === 'boomerang') {
        ctx.translate(mx + 5, my + 5);
        ctx.rotate(m.animTimer * 0.35);
        ctx.fillStyle = '#68b8ff';
        ctx.fillRect(-5, -2, 10, 4);
        ctx.fillRect(-2, -5, 4, 7);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-2, -2, 4, 3);
      } else {
        const colors = ['#48f8f8', '#f858d8', '#fce058'];
        if (isHd) {
          ctx.fillStyle = colors[Math.floor(m.animTimer / 2) % colors.length];
          ctx.beginPath();
          ctx.arc(mx + 5, my + 5, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(mx + 5, my + 5, 2.1, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = colors[Math.floor(m.animTimer / 2) % colors.length];
          ctx.fillRect(mx + 2, my + 1, 6, 8);
          ctx.fillRect(mx + 1, my + 2, 8, 6);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(mx + 3, my + 3, 4, 4);
        }
      }
      ctx.restore();
    });
  }

  private renderCastleToodle(ctx: CanvasRenderingContext2D) {
    if (!this.castleToodleActive) return;

    const tx = Math.round(this.castleToodleX - this.camera.renderX);
    if (tx < -24 || tx > GameEngine.NES_WIDTH + 24) return;

    const isTalking = this.marioState === 'castle_entered';
    const cheerStep = isTalking ? Math.floor(this.castleToodleDialogueTimer / 14) % 2 : 0;
    const bounceY = cheerStep === 1 ? -2 : 0;
    const ty = Math.round(this.castleToodleY + bounceY);

    const sprite = cheerStep === 1 ? this.atlas.toodleHappySprite : this.atlas.toodleSprite;
    ctx.drawImage(sprite, tx, ty);
  }

  private renderCastleToodleDialogue(ctx: CanvasRenderingContext2D) {
    if (!this.castleToodleActive || this.marioState !== 'castle_entered') return;

    const boxX = 10;
    const boxY = 64;
    const boxW = GameEngine.NES_WIDTH - 20; // 236px
    const boxH = 58;

    const toodleScreenX = Math.round(this.castleToodleX - this.camera.renderX) + 8;
    const pointerX = Math.max(boxX + 16, Math.min(boxX + boxW - 24, toodleScreenX));

    ctx.save();

    // Classic NES double-bordered dialogue panel
    ctx.fillStyle = 'rgba(8, 8, 22, 0.94)';
    ctx.fillRect(boxX, boxY, boxW, boxH);

    // Outer white pixel frame
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX + 1, boxY + 1, boxW - 2, boxH - 2);

    // Inner crimson NES accent frame
    ctx.strokeStyle = '#d82800';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 3, boxY + 3, boxW - 6, boxH - 6);

    // Speech tail pointing toward Toodle
    ctx.fillStyle = 'rgba(8, 8, 22, 0.94)';
    ctx.beginPath();
    ctx.moveTo(pointerX - 6, boxY + boxH - 1);
    ctx.lineTo(pointerX + 6, boxY + boxH - 1);
    ctx.lineTo(pointerX, boxY + boxH + 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pointerX - 6, boxY + boxH);
    ctx.lineTo(pointerX, boxY + boxH + 8);
    ctx.lineTo(pointerX + 6, boxY + boxH);
    ctx.stroke();

    // Speaker badge: TOODLE
    ctx.fillStyle = '#d82800';
    ctx.fillRect(boxX + 10, boxY - 6, 54, 11);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 10, boxY - 6, 54, 11);
    ctx.font = '7px "Press Start 2P", monospace';
    ctx.fillStyle = '#fce078';
    ctx.textAlign = 'left';
    ctx.fillText('TOODLE', boxX + 16, boxY + 2);

    // Typewriter dialogue lines
    const heroName = this.playerCharacter === 'wazzima' ? 'WAZZIMAGIYGG' : 'MARIO';
    const isWikiCastle = this.level.smwNodeId === 'wiki-5-castelo';
    const bossUpper = this.getBossDisplayName().toUpperCase();
    const line1 = `${tGame('OBRIGADO')}, ${heroName}!`;
    const line2 = isWikiCastle ? tGame('CASTELO DE JOHANNNNES89') : tGame('MAS A NOSSA PRINCESA');
    const line3 = isWikiCastle ? `${tGame('LIVRE DE')} ${bossUpper}!` : tGame('ESTÁ EM OUTRO CASTELO!');
    const fullChars = line1.length + line2.length + line3.length;
    const revealedChars = Math.min(fullChars, Math.floor(this.castleToodleDialogueTimer * 1.6));

    const vis1 = line1.slice(0, revealedChars);
    const rem1 = Math.max(0, revealedChars - line1.length);
    const vis2 = line2.slice(0, rem1);
    const rem2 = Math.max(0, rem1 - line2.length);
    const vis3 = line3.slice(0, rem2);

    ctx.font = '8px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    const centerX = GameEngine.NES_WIDTH / 2;

    const drawTextLine = (text: string, y: number, color: string) => {
      if (!text) return;
      ctx.fillStyle = '#000000';
      ctx.fillText(text, centerX + 1, y + 1);
      ctx.fillStyle = color;
      ctx.fillText(text, centerX, y);
    };

    drawTextLine(vis1, boxY + 21, '#fce078');
    drawTextLine(vis2, boxY + 35, '#ffffff');
    drawTextLine(vis3, boxY + 49, '#ffffff');

    ctx.restore();
  }

  private renderCastlePrincess(ctx: CanvasRenderingContext2D) {
    if (!this.castlePrincessActive) return;

    const px = Math.round(this.castlePrincessX - this.camera.renderX);
    if (px < -24 || px > GameEngine.NES_WIDTH + 24) return;

    const isTalking = this.marioState === 'castle_entered';
    const cheerStep = isTalking ? Math.floor(this.castlePrincessDialogueTimer / 14) % 2 : 0;
    const bounceY = cheerStep === 1 ? -2 : 0;
    const py = Math.round(this.castlePrincessY + bounceY);

    const sprite = cheerStep === 1 ? this.atlas.princessFemboyHappySprite : this.atlas.princessFemboySprite;
    ctx.drawImage(sprite, px, py);
  }

  private renderCastlePrincessDialogue(ctx: CanvasRenderingContext2D) {
    if (!this.castlePrincessActive || this.marioState !== 'castle_entered') return;

    const boxX = 10;
    const boxY = 60;
    const boxW = GameEngine.NES_WIDTH - 20; // 236px
    const boxH = 62;

    const princessScreenX = Math.round(this.castlePrincessX - this.camera.renderX) + 8;
    const pointerX = Math.max(boxX + 16, Math.min(boxX + boxW - 24, princessScreenX));

    ctx.save();

    // NES double-bordered dialogue panel with pastel pink royal accent
    ctx.fillStyle = 'rgba(20, 6, 26, 0.95)';
    ctx.fillRect(boxX, boxY, boxW, boxH);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX + 1, boxY + 1, boxW - 2, boxH - 2);

    ctx.strokeStyle = '#ff66b8';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 3, boxY + 3, boxW - 6, boxH - 6);

    // Speech tail pointing toward Princesa Femboy
    ctx.fillStyle = 'rgba(20, 6, 26, 0.95)';
    ctx.beginPath();
    ctx.moveTo(pointerX - 6, boxY + boxH - 1);
    ctx.lineTo(pointerX + 6, boxY + boxH - 1);
    ctx.lineTo(pointerX, boxY + boxH + 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pointerX - 6, boxY + boxH);
    ctx.lineTo(pointerX, boxY + boxH + 8);
    ctx.lineTo(pointerX + 6, boxY + boxH);
    ctx.stroke();

    // Speaker badge: PRINCESA FEMBOY / PRINCESA PEACH
    const speakerLabel = tGame(getPrincessSpeakerLabel(this.isFamilySafeMode));
    ctx.fillStyle = '#d82878';
    ctx.fillRect(boxX + 10, boxY - 6, speakerLabel.length * 7 + 12, 11);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 10, boxY - 6, speakerLabel.length * 7 + 12, 11);
    ctx.font = '7px "Press Start 2P", monospace';
    ctx.fillStyle = '#ffd6ee';
    ctx.textAlign = 'left';
    ctx.fillText(speakerLabel, boxX + 15, boxY + 2);

    const heroName = this.playerCharacter === 'wazzima' ? 'WAZZIMAGIYGG' : 'MARIO';
    const line1 = `${tGame('OBRIGADO')}, ${heroName}!`;
    const line2 = tGame('VOCÊ VENCEU OS 7 MUNDOS!');
    const line3 = tGame('BEM-VINDO AO CASTELO FINAL!');
    const fullChars = line1.length + line2.length + line3.length;
    const revealedChars = Math.min(fullChars, Math.floor(this.castlePrincessDialogueTimer * 1.5));

    const vis1 = line1.slice(0, revealedChars);
    const rem1 = Math.max(0, revealedChars - line1.length);
    const vis2 = line2.slice(0, rem1);
    const rem2 = Math.max(0, rem1 - line2.length);
    const vis3 = line3.slice(0, rem2);

    ctx.font = '7px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    const centerX = GameEngine.NES_WIDTH / 2;

    const drawTextLine = (text: string, y: number, color: string) => {
      if (!text) return;
      ctx.fillStyle = '#000000';
      ctx.fillText(text, centerX + 1, y + 1);
      ctx.fillStyle = color;
      ctx.fillText(text, centerX, y);
    };

    drawTextLine(vis1, boxY + 22, '#ff99d6');
    drawTextLine(vis2, boxY + 37, '#fce078');
    drawTextLine(vis3, boxY + 52, '#ffffff');

    ctx.restore();
  }

  public openMessageBox(rawText?: string): void {
    const clean = sanitizeMessageBlockText(rawText);
    const resolved =
      clean || 'CAIXA DE MENSAGENS SMW! EDITE ESTA MENSAGEM NO EDITOR DE FASES.';
    this.activeMessageBoxText = resolved.slice(0, MESSAGE_BLOCK_MAX_LEN);
    this.activeMessageBoxTimer = 0;
    this.messageBoxDismissCooldown = 14;
    this.sound.playPowerUpAppear();
  }

  public dismissMessageBox(): boolean {
    if (this.activeMessageBoxText === null) return false;
    this.activeMessageBoxText = null;
    this.activeMessageBoxTimer = 0;
    this.messageBoxDismissCooldown = 0;
    this.jumpBufferFrames = 0;
    this.spinJumpBufferFrames = 0;
    this.smartTvHoldBoostFrames = 0;
    this.sound.playCoin();
    return true;
  }

  private wrapMessageBoxLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
    const normalized = text.replace(/\r\n/g, '\n').trim();
    if (!normalized) return [''];
    const paragraphs = normalized.split('\n');
    const lines: string[] = [];
    for (const para of paragraphs) {
      const words = para.split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        if (lines.length < maxLines) lines.push('');
        continue;
      }
      let current = '';
      for (const word of words) {
        if (word.length > maxCharsPerLine) {
          if (current) {
            if (lines.length < maxLines) lines.push(current);
            current = '';
          }
          let rem = word;
          while (rem.length > maxCharsPerLine && lines.length < maxLines) {
            lines.push(rem.slice(0, maxCharsPerLine));
            rem = rem.slice(maxCharsPerLine);
          }
          current = rem;
        } else if (!current) {
          current = word;
        } else if (current.length + 1 + word.length <= maxCharsPerLine) {
          current += ' ' + word;
        } else {
          if (lines.length < maxLines) lines.push(current);
          current = word;
        }
        if (lines.length >= maxLines) break;
      }
      if (current && lines.length < maxLines) {
        lines.push(current);
      }
      if (lines.length >= maxLines) break;
    }
    return lines.slice(0, maxLines);
  }

  private renderMessageBoxOverlay(ctx: CanvasRenderingContext2D) {
    if (this.activeMessageBoxText === null) return;

    const boxX = 12;
    const boxY = 50;
    const boxW = GameEngine.NES_WIDTH - 24; // 232px
    const boxH = 98;

    ctx.save();

    // Dim backdrop subtly
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(0, 0, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT);

    // Classic SMW dark dialog box with double white/gold frame
    ctx.fillStyle = 'rgba(8, 10, 24, 0.96)';
    ctx.fillRect(boxX, boxY, boxW, boxH);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX + 1, boxY + 1, boxW - 2, boxH - 2);

    ctx.strokeStyle = '#f8d838';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 3, boxY + 3, boxW - 6, boxH - 6);

    // Header badge
    ctx.fillStyle = '#d89018';
    ctx.fillRect(boxX + 10, boxY - 6, 108, 11);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX + 10, boxY - 6, 108, 11);
    ctx.font = '6px "Press Start 2P", monospace';
    ctx.fillStyle = '#fff8c8';
    ctx.textAlign = 'left';
    ctx.fillText(tGame('CAIXA MENSAGEM'), boxX + 15, boxY + 2);

    const lines = this.wrapMessageBoxLines(tGame(this.activeMessageBoxText), 33, 6);
    const totalChars = lines.reduce((acc, l) => acc + l.length, 0);
    const revealedChars = Math.min(totalChars, Math.max(12, Math.floor(this.activeMessageBoxTimer * 2.5)));

    ctx.font = '6px "Press Start 2P", monospace';
    ctx.textAlign = 'left';
    let remaining = revealedChars;
    const textX = boxX + 12;
    for (let i = 0; i < lines.length; i++) {
      if (remaining <= 0) break;
      const line = lines[i];
      const vis = line.slice(0, remaining);
      remaining = Math.max(0, remaining - line.length);
      const lineY = boxY + 18 + i * 11;
      ctx.fillStyle = '#000000';
      ctx.fillText(vis, textX + 1, lineY + 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(vis, textX, lineY);
    }

    // Bottom prompt
    if (this.activeMessageBoxTimer >= 10 && Math.floor(this.activeMessageBoxTimer / 18) % 2 === 0) {
      ctx.font = '5px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fce078';
      ctx.fillText(tGame('[PULO / ENTER] CONTINUAR'), GameEngine.NES_WIDTH / 2, boxY + boxH - 8);
    }

    ctx.restore();
  }

  private renderDebugCursor(ctx: CanvasRenderingContext2D) {
    const spec = this.getCurrentDebugPlaceable();
    const cx = Math.round(this.marioX - this.camera.renderX);
    const cy = Math.round(this.marioY);
    const coinFrame = Math.floor((Date.now() / 120) % 4);
    const flowerFrame = Math.floor((Date.now() / 100) % 4);
    const blink = Math.floor(Date.now() / 130) % 2 === 0;

    ctx.save();
    // Draw sprite preview of the currently selected Sonic debug item
    let sprite: HTMLCanvasElement | null = null;
    let drawY = cy;
    switch (spec.id) {
      case 'w_coin':
        sprite = this.atlas.itemCoinFrames[coinFrame];
        break;
      case 'coin':
        sprite = this.atlas.itemCoinFrames[coinFrame];
        break;
      case 'mushroom':
        sprite = this.atlas.itemMushroomSuper;
        break;
      case 'fireflower':
        sprite = this.atlas.itemFireFlowerFrames[flowerFrame];
        break;
      case 'star':
        sprite = this.atlas.itemStarFrames[flowerFrame] || this.atlas.itemFireFlowerFrames[flowerFrame];
        break;
      case 'leaf':
        sprite = this.atlas.itemSuperLeaf;
        break;
      case 'feather':
        sprite = this.atlas.itemFeather;
        break;
      case 'femboy':
        sprite = this.isFamilySafeMode ? this.atlas.itemFeather : this.atlas.itemFemboy;
        break;
      case '1up':
        sprite = this.atlas.itemMushroom1Up;
        break;
      case 'question_coin':
      case 'question_mushroom':
      case 'question_fireflower':
      case 'question_leaf':
      case 'question_feather':
      case 'question_star':
      case 'question_1up':
      case 'bonus_block':
        sprite = this.atlas.tileQuestionFrames[Math.floor((Date.now() / 180) % 3)];
        break;
      case 'question_empty':
        sprite = this.atlas.tileQuestionEmpty;
        break;
      case 'exclam_yellow':
        sprite = this.yellowSwitchUnlocked
          ? this.atlas.tileExclamYellowActive
          : this.atlas.tileExclamYellowLocked;
        break;
      case 'exclam_green':
        sprite = this.greenSwitchUnlocked
          ? this.atlas.tileExclamGreenActive
          : this.atlas.tileExclamGreenLocked;
        break;
      case 'exclam_red':
        sprite = this.redSwitchUnlocked
          ? this.atlas.tileExclamRedActive
          : this.atlas.tileExclamRedLocked;
        break;
      case 'exclam_pink':
        sprite = this.pinkSwitchUnlocked
          ? this.atlas.tileExclamPinkActive
          : this.atlas.tileExclamPinkLocked;
        break;
      case 'exclam_blue':
        sprite = this.blueSwitchUnlocked
          ? this.atlas.tileExclamBlueActive
          : this.atlas.tileExclamBlueLocked;
        break;
      case 'yellow_switch':
        sprite = this.atlas.tileYellowSwitch;
        break;
      case 'green_switch':
        sprite = this.atlas.tileGreenSwitch;
        break;
      case 'red_switch':
        sprite = this.atlas.tileRedSwitch;
        break;
      case 'pink_switch':
        sprite = this.atlas.tilePinkSwitch;
        break;
      case 'blue_switch':
        sprite = this.atlas.tileBlueSwitch;
        break;
      case 'brick':
        sprite = this.atlas.tileBrick;
        break;
      case 'turn_block':
        sprite = this.atlas.tileTurnBlock;
        break;
      case 'message_block':
        sprite = this.atlas.tileMessageBlock;
        break;
      case 'note_block':
        sprite = this.atlas.tileNoteBlock;
        break;
      case 'hard_block':
        sprite = this.atlas.tileHardBlock;
        break;
      case 'ground':
        sprite = this.atlas.tileGround;
        break;
      case 'grass_ground':
        sprite = this.atlas.tileGrassGround;
        break;
      case 'dirt':
        sprite = this.atlas.tileDirt;
        break;
      case 'sand_ground':
        sprite = this.atlas.tileSandGround;
        break;
      case 'sandstone_brick':
        sprite = this.atlas.tileSandstoneBrick;
        break;
      case 'snow_ground':
        sprite = this.atlas.tileSnowGround;
        break;
      case 'ice_block':
        sprite = this.atlas.tileIceBlock;
        break;
      case 'wood_plank':
        sprite = this.atlas.tileWoodPlank;
        break;
      case 'moss_stone':
        sprite = this.atlas.tileMossStone;
        break;
      case 'cloud_block':
        sprite = this.atlas.tileCloudBlock;
        break;
      case 'obsidian_brick':
        sprite = this.atlas.tileObsidianBrick;
        break;
      case 'underground_ground':
        sprite = this.atlas.tileGroundUnderground;
        break;
      case 'underground_brick':
        sprite = this.atlas.tileBrickUnderground;
        break;
      case 'sea_ground':
        sprite = this.atlas.tileSeaGround;
        break;
      case 'coral':
        sprite = this.atlas.tileCoral;
        break;
      case 'castle_stone':
        sprite = this.atlas.castleBrick;
        break;
      case 'castle_crenel':
        sprite = this.atlas.castleCrenel;
        break;
      case 'castle_window':
        sprite = this.atlas.castleWindow;
        break;
      case 'bridge':
        sprite = this.atlas.tileBridge;
        break;
      case 'lava':
        sprite = this.atlas.tileLavaFrames[0];
        break;
      case 'ghost_floor':
        sprite = this.atlas.tileGhostFloor;
        break;
      case 'ghost_brick':
        sprite = this.atlas.tileGhostBrick;
        break;
      case 'axe':
        sprite = this.atlas.tileAxeFrames[0];
        break;
      case 'pipe_horiz_top':
        sprite = this.atlas.pipeHorizTop;
        break;
      case 'pipe_horiz_bottom':
        sprite = this.atlas.pipeHorizBottom;
        break;
      case 'pipe_horiz_right_top':
        sprite = this.atlas.pipeHorizRightTop;
        break;
      case 'pipe_horiz_right_bottom':
        sprite = this.atlas.pipeHorizRightBottom;
        break;
      case 'pipe_2':
      case 'pipe_3':
      case 'pipe_4_piranha':
      case 'pipe_warp_down':
      case 'pipe_warp_right':
      case 'pipe_warp_left':
      case 'pipe_key_cave':
      case 'pipe_surface_exit':
        sprite = this.atlas.pipeTopLeft;
        break;
      case 'ghost_door_outside':
      case 'ghost_door_map':
        sprite = this.atlas.ghostDoorTop;
        break;
      case 'flagpole_goal':
        sprite = this.atlas.flagPoleTop;
        break;
      case 'goomba':
        sprite = this.atlas.goombaWalk1;
        break;
      case 'koopa':
        sprite = this.atlas.koopaWalk1;
        drawY = cy - 8;
        break;
      case 'red_koopa':
        sprite = this.atlas.redKoopaWalk1;
        drawY = cy - 8;
        break;
      case 'paratroopa':
        sprite = this.atlas.paratroopa1;
        drawY = cy - 8;
        break;
      case 'hammer_bro':
        sprite = this.atlas.hammerBroWalk1;
        drawY = cy - 8;
        break;
      case 'piranha':
        sprite = this.atlas.piranha1;
        break;
      case 'cheep_cheep':
        sprite = this.atlas.cheepCheep1;
        break;
      case 'fast_cheep':
        sprite = this.atlas.fastCheep1;
        break;
      case 'blooper':
        sprite = this.atlas.blooper1;
        break;
      case 'bullet_bill':
        sprite = this.atlas.bulletBill;
        break;
      case 'lava_bubble':
        sprite = this.atlas.lavaBubble1;
        break;
      case 'boo':
        sprite = this.atlas.booChase;
        break;
      case 'dry_bones':
        sprite = this.atlas.dryBonesWalk1;
        drawY = cy - 8;
        break;
      case 'bowser':
        sprite = this.atlas.bowser1;
        drawY = cy - 8;
        break;
      case 'spiny':
        sprite = this.atlas.spiny1;
        break;
      case 'buzzy_beetle':
        sprite = this.atlas.buzzyBeetle1;
        break;
      case 'monty_mole':
        sprite = this.atlas.montyMole1;
        break;
      case 'chargin_chuck':
        sprite = this.atlas.charginChuck1;
        drawY = cy - 8;
        break;
      case 'rex':
        sprite = this.atlas.rexTall1;
        drawY = cy - 8;
        break;
      case 'thwomp':
        sprite = this.atlas.thwompIdle;
        drawY = cy - 8;
        break;
      case 'spike_top':
        sprite = this.atlas.spikeTop1;
        break;
      case 'bob_omb':
        sprite = this.atlas.bobOmb1;
        break;
      case 'para_goomba':
        sprite = this.atlas.paraGoomba1;
        break;
      case 'swoop':
        sprite = this.atlas.swoopHang;
        break;
      case 'pokey':
        sprite = this.atlas.pokey1;
        drawY = cy - 16;
        break;
      case 'lakitu':
        sprite = this.atlas.lakitu1;
        drawY = cy - 8;
        break;
      case 'magikoopa':
        sprite = this.atlas.magikoopa1;
        drawY = cy - 8;
        break;
      case 'wiggler':
        sprite = this.atlas.wiggler1;
        break;
      case 'torpedo_ted':
        sprite = this.atlas.torpedoTed1;
        break;
      case 'boom_boom':
        sprite = this.atlas.boomBoom1;
        drawY = cy - 8;
        break;
      case 'galoomba':
        sprite = this.atlas.galoomba1;
        break;
      case 'chain_chomp':
        sprite = this.atlas.chainChomp1;
        drawY = cy - 4;
        break;
      case 'shy_guy':
        sprite = this.atlas.shyGuy1;
        break;
      case 'koopatrol':
        sprite = this.atlas.koopatrol1;
        drawY = cy - 8;
        break;
      case 'fire_bro':
        sprite = this.atlas.fireBro1;
        drawY = cy - 8;
        break;
      case 'boomerang_bro':
        sprite = this.atlas.boomerangBro1;
        drawY = cy - 8;
        break;
      case 'fuzzy':
        sprite = this.atlas.fuzzy1;
        break;
      case 'sumo_bro':
        sprite = this.atlas.sumoBro1;
        drawY = cy - 8;
        break;
      case 'urchin':
        sprite = this.atlas.urchin1;
        break;
      case 'bowser_jr':
        sprite = this.atlas.bowserJr1;
        drawY = cy - 8;
        break;
      case 'yoshi':
        sprite = this.atlas.yoshiIdle;
        drawY = cy - 4;
        break;
      case 'key':
        sprite = this.atlas.itemKey;
        break;
      case 'keyhole':
        sprite = this.atlas.itemKeyhole;
        break;
      case 'p_switch_blue':
        sprite = this.atlas.itemPSwitchBlue;
        break;
      case 'p_switch_cyan':
        sprite = this.atlas.itemPSwitchCyan;
        break;
      case 'mario_start':
        sprite = this.atlas.marioSmallIdle;
        break;
      case 'secondary_entrance':
        sprite = this.atlas.itemKey;
        break;
      case 'checkpoint':
        sprite = this.atlas.flagPoleTop;
        break;
      case 'floating_plat_horiz':
      case 'floating_plat_vert':
      case 'floating_plat_bob':
        ctx.fillStyle = '#e89838';
        ctx.fillRect(cx, cy + 3, 24, 6);
        ctx.strokeStyle = '#683008';
        ctx.strokeRect(cx, cy + 3, 24, 6);
        break;
      case 'erase':
        ctx.strokeStyle = '#ff4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + 2, cy + 2);
        ctx.lineTo(cx + 14, cy + 14);
        ctx.moveTo(cx + 14, cy + 2);
        ctx.lineTo(cx + 2, cy + 14);
        ctx.stroke();
        break;
    }

    if (sprite) {
      ctx.globalAlpha = blink ? 1 : 0.72;
      ctx.drawImage(sprite, cx, drawY);
    }

    // Sonic-style pixel crosshair corners
    ctx.globalAlpha = 1;
    ctx.strokeStyle = blink ? '#58f8f8' : '#fce078';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 1.5, cy - 1.5, 19, 19);

    // Compact floating label above cursor
    const debugLabel = tGame(spec.label);
    ctx.font = '5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    const labelW = ctx.measureText(debugLabel).width + 6;
    const labelX = Math.max(4, Math.min(GameEngine.NES_WIDTH - labelW - 4, cx + 8 - labelW / 2));
    const labelY = Math.max(42, drawY - 11);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
    ctx.fillRect(labelX, labelY, labelW, 8);
    ctx.fillStyle = '#58f8f8';
    ctx.fillText(debugLabel, labelX + labelW / 2, labelY + 6);
    ctx.restore();
  }

  private renderIllegalInstructionGlitch(ctx: CanvasRenderingContext2D, renderScale: number = 1) {
    const t = this.illegalInstructionTimer;
    const canvas = ctx.canvas;

    // 1. Horizontal scanline tearing & corrupted VRAM slices
    const sliceSeed = Math.floor(t / 2);
    for (let i = 0; i < 14; i++) {
      const pseudo = Math.sin(sliceSeed * 12.9898 + i * 78.233) * 43758.5453;
      const frac = pseudo - Math.floor(pseudo);
      const sy = Math.floor(frac * (GameEngine.NES_HEIGHT - 16));
      const sh = 3 + (i % 4) * 3;
      const shiftX = Math.round(Math.sin(sliceSeed * 3.7 + i * 1.9) * 14);
      ctx.drawImage(
        canvas,
        0,
        sy * renderScale,
        GameEngine.NES_WIDTH * renderScale,
        sh * renderScale,
        shiftX,
        sy,
        GameEngine.NES_WIDTH,
        sh
      );
    }

    // 2. Garbled 8-bit color blocks & corrupted sprite static
    const glitchColors = ['#ff0055', '#00ffff', '#fce078', '#00ff66', '#ff00ff', '#000000', '#ffffff'];
    for (let i = 0; i < 24; i++) {
      const p1 = Math.sin((sliceSeed + 1) * 91.7 + i * 17.3) * 19381.1;
      const p2 = Math.cos((sliceSeed + 3) * 43.1 + i * 29.7) * 28173.9;
      const gx = Math.floor((p1 - Math.floor(p1)) * GameEngine.NES_WIDTH);
      const gy = Math.floor((p2 - Math.floor(p2)) * GameEngine.NES_HEIGHT);
      const gw = 4 + (i % 5) * 6;
      const gh = 2 + (i % 3) * 2;
      ctx.fillStyle = glitchColors[(i + sliceSeed) % glitchColors.length];
      ctx.globalAlpha = 0.72;
      ctx.fillRect(gx, gy, gw, gh);
    }
    ctx.globalAlpha = 1;

    // Occasional inverted scan band flash
    if (Math.floor(t / 4) % 5 === 0) {
      ctx.fillStyle = 'rgba(255, 0, 70, 0.16)';
      ctx.fillRect(0, (t * 7) % GameEngine.NES_HEIGHT, GameEngine.NES_WIDTH, 18);
    }

    // 3. Classic Motorola 68000 / Sega crash banner: "ILLEGAL INSTRUCTION"
    ctx.save();
    const boxX = 14;
    const boxY = 74;
    const boxW = GameEngine.NES_WIDTH - 28;
    const boxH = 88;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.92)';
    ctx.fillRect(boxX, boxY, boxW, boxH);

    ctx.strokeStyle = Math.floor(t / 6) % 2 === 0 ? '#ff2244' : '#00ffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX + 1, boxY + 1, boxW - 2, boxH - 2);

    const hexX = Math.max(0, Math.round(this.marioX)).toString(16).toUpperCase().padStart(4, '0');
    const hexY = Math.max(0, Math.round(this.marioY)).toString(16).toUpperCase().padStart(4, '0');

    ctx.textAlign = 'center';
    // Chromatic aberration split on ILLEGAL INSTRUCTION
    ctx.font = '10px "Press Start 2P", monospace';
    ctx.fillStyle = '#00ffff';
    ctx.fillText('ILLEGAL INSTRUCTION', GameEngine.NES_WIDTH / 2 - 1, boxY + 26);
    ctx.fillStyle = '#ff2244';
    ctx.fillText('ILLEGAL INSTRUCTION', GameEngine.NES_WIDTH / 2 + 1, boxY + 27);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('ILLEGAL INSTRUCTION', GameEngine.NES_WIDTH / 2, boxY + 26);

    ctx.font = '6px "Press Start 2P", monospace';
    ctx.fillStyle = '#ff6688';
    ctx.fillText(`TRAP #04  PC:$00FF${hexX}  A7:$${hexY}`, GameEngine.NES_WIDTH / 2, boxY + 46);
    ctx.fillStyle = '#fce078';
    ctx.fillText('SYSTEM HALTED - SCREEN CORRUPTED', GameEngine.NES_WIDTH / 2, boxY + 60);

    if (Math.floor(t / 14) % 2 === 0) {
      ctx.fillStyle = '#58f898';
      ctx.fillText(tGame('PRESSIONE BOTÃO DO DESENVOLVEDOR'), GameEngine.NES_WIDTH / 2, boxY + 76);
    }
    ctx.restore();
  }

  private renderMario(ctx: CanvasRenderingContext2D) {
    // Mario has entered the castle door - hidden from view inside (unless standing with Toodle or Princesa Femboy)
    if (
      this.marioState === 'castle_entered' &&
      !this.castleToodleActive &&
      !this.castlePrincessActive &&
      !this.switchPalaceActivated &&
      !this.keyholeTransitionActive
    ) {
      return;
    }

    // Blinking during temporary post-damage invulnerability (only when alive and after growth/shrink freeze)
    if (
      this.marioState !== 'dead' &&
      this.marioStarTimer <= 0 &&
      this.marioGrowthTimer <= 0 &&
      this.marioShrinkTimer <= 0 &&
      this.marioInvulnerableTimer > 0 &&
      Math.floor(this.marioInvulnerableTimer / 3) % 2 === 0
    ) {
      return;
    }

    // Subtract smooth float camera before rounding so Mario stays rock-steady during high-speed tracking
    const mx = Math.round(this.marioX - this.camera.x);
    const my = Math.round(this.marioY);

    ctx.save();
    if (this.isDebugMode && this.isDebugPlacementActive) {
      ctx.globalAlpha = 0.28;
    }

    // R02.16.PG.4: SMW Castle doorway entry depth-scale & archway fade as Mario steps inside
    if (
      this.smwCastleEntryActive &&
      this.marioState === 'castle_walk' &&
      !this.castleToodleActive &&
      !this.castlePrincessActive &&
      this.smwCastleEntryTimer > 14
    ) {
      const progress = Math.min(1, (this.smwCastleEntryTimer - 14) / 30);
      const scale = 1 - progress * 0.28;
      const footY = my + this.getMarioHeight();
      const centerX = mx + 8;
      ctx.globalAlpha = Math.max(0.15, 1 - progress * 0.8);
      ctx.translate(centerX, footY);
      ctx.scale(scale, scale);
      ctx.translate(-centerX, -footY);
    }

    // Ghost House door entry shrink & fade into doorway
    if (this.marioState === 'pipe_entering' && this.warpDir === 'door') {
      const progress = Math.min(1, this.warpTimer / 22);
      const scale = 1 - progress * 0.35;
      const footY = my + this.getMarioHeight();
      const centerX = mx + 8;
      ctx.globalAlpha = Math.max(0.08, 1 - progress * 0.9);
      ctx.translate(centerX, footY);
      ctx.scale(scale, scale);
      ctx.translate(-centerX, -footY);
    }

    // Authentic NES Pipe Entering / Exiting Clipping:
    // Mario visually sinks INSIDE the pipe rather than rendering on top of the rim!
    if (this.marioState === 'pipe_entering' || this.marioState === 'pipe_exiting') {
      if (this.pipeClipLipY !== null) {
        ctx.beginPath();
        if (this.marioState === 'pipe_exiting' && this.pipeExitDir === 'down') {
          // Exiting down from ceiling: clip to below lip
          ctx.rect(0, this.pipeClipLipY, GameEngine.NES_WIDTH, GameEngine.NES_HEIGHT - this.pipeClipLipY);
        } else {
          // Entering down or exiting up: clip strictly above pipe rim
          ctx.rect(0, 0, GameEngine.NES_WIDTH, this.pipeClipLipY);
        }
        ctx.clip();
      } else if (this.pipeClipLipX !== null) {
        const lipScreenX = Math.round(this.pipeClipLipX - this.camera.renderX);
        ctx.beginPath();
        if (
          (this.marioState === 'pipe_entering' && this.warpDir === 'right') ||
          (this.marioState === 'pipe_exiting' && this.pipeExitDir === 'left')
        ) {
          // Entering horizontally to the right or exiting left: visible only to the LEFT of lipScreenX
          ctx.rect(0, 0, Math.max(0, lipScreenX), GameEngine.NES_HEIGHT);
        } else {
          // Entering horizontally to the left or exiting right: visible only to the RIGHT of lipScreenX
          ctx.rect(
            Math.max(0, lipScreenX),
            0,
            Math.max(0, GameEngine.NES_WIDTH - Math.max(0, lipScreenX)),
            GameEngine.NES_HEIGHT
          );
        }
        ctx.clip();
      }
    }

    // Facing Left Flip
    if (this.marioFacing === 'left') {
      ctx.translate(mx + 16, my);
      ctx.scale(-1, 1);
      ctx.translate(-mx, -my);
    }

    const getIdlePowerSprite = (power: MarioPower): HTMLCanvasElement => {
      return this.atlas.getCharacterSprite(this.playerCharacter, power, 'idle', 0);
    };

    // Authentic NES Growth & Power-Up Flash Transitions
    if (this.marioGrowthTimer > 0) {
      if (this.marioTransitionKind === 'power_flash') {
        const currentSprite = this.atlas.getCharacterSprite(
          this.playerCharacter,
          this.marioPower,
          this.marioState,
          this.marioAnimFrame,
          {
            isStatue: this.isStatue,
            tailWhipTimer: this.tailWhipTimer,
            isFluttering: this.isFluttering,
            marioVx: this.marioVx,
          }
        );
        const phase = Math.floor(this.marioGrowthTimer / 2);
        const flashed = phase % 2 === 0 ? currentSprite : this.atlas.getStarmanSprite(currentSprite, phase);
        ctx.drawImage(flashed, mx, my);
      } else {
        const isSmallFlicker = Math.floor(this.marioGrowthTimer / 4) % 2 === 1;
        const sprite = isSmallFlicker ? getIdlePowerSprite('small') : getIdlePowerSprite(this.marioPower);
        const drawY = isSmallFlicker ? my + 16 : my;
        ctx.drawImage(sprite, mx, drawY);
      }
      ctx.restore();
      return;
    }

    // Authentic NES Shrink Transition (Flickering between previous Big sprite and new state with anchored feet)
    if (this.marioShrinkTimer > 0) {
      const showPrevBig = Math.floor(this.marioShrinkTimer / 4) % 2 === 1;
      const fromPower = this.marioTransitionFrom !== 'small' ? this.marioTransitionFrom : 'super';
      if (this.marioPower === 'small') {
        const sprite = showPrevBig ? getIdlePowerSprite(fromPower) : getIdlePowerSprite('small');
        const drawY = showPrevBig ? my - 16 : my;
        ctx.drawImage(sprite, mx, drawY);
      } else {
        const sprite = showPrevBig ? getIdlePowerSprite(fromPower) : getIdlePowerSprite(this.marioPower);
        ctx.drawImage(sprite, mx, my);
      }
      ctx.restore();
      return;
    }

    // Get current character sprite (Mario or WazzimaGiygg)
    const effectiveState =
      this.switchPalaceActivated && this.marioState === 'castle_entered'
        ? 'idle'
        : this.marioFireThrowTimer > 0 && this.marioPower === 'fire' && this.marioGrounded && Math.abs(this.marioVx) < 0.2
        ? 'running'
        : this.marioState;
    const effectiveFrame = this.marioFireThrowTimer > 0 && this.marioPower === 'fire' ? 1 : this.marioAnimFrame;

    const activeSpin =
      this.isSpinJumping &&
      !this.marioOnYoshi &&
      !this.isStatue &&
      this.marioState !== 'dead' &&
      this.marioState !== 'pipe_entering' &&
      this.marioState !== 'pipe_exiting';

    const carryingItem = this.isCarryingAnything();
    const crouchingOnYoshi = this.marioOnYoshi && this.controls.down && this.marioGrounded;

    let spriteCanvas = this.atlas.getCharacterSprite(
      this.playerCharacter,
      this.marioPower,
      effectiveState,
      effectiveFrame,
      {
        isStatue: this.isStatue,
        tailWhipTimer: this.tailWhipTimer,
        isFluttering: this.isFluttering,
        marioVx: this.marioVx,
        isSpinning: activeSpin,
        spinTimer: this.spinJumpTimer,
        isCarrying: carryingItem,
        onYoshi: this.marioOnYoshi,
        yoshiTongue: this.yoshiTongueTimer > 0,
        isCrouchingOnYoshi: crouchingOnYoshi,
      }
    );

    if (spriteCanvas && this.marioStarTimer > 0) {
      // Rapid rainbow palette cycling; slows & alternates base colors in the final 2 seconds to warn expiration
      const isExpiring = this.marioStarTimer < 120;
      const stepDivisor = isExpiring ? 5 : 3;
      const tick = Math.floor(this.marioStarTimer / stepDivisor);
      if (!isExpiring || tick % 2 === 0) {
        spriteCanvas = this.atlas.getStarmanSprite(spriteCanvas, tick);
      }
    }

    if (this.marioOnYoshi) {
      const isMovingOnYoshi = Math.abs(this.marioVx) > 0.12;
      const yoshiSprite =
        this.yoshiTongueTimer > 0
          ? this.atlas.yoshiTongue
          : !this.marioGrounded
          ? this.atlas.yoshiJump
          : isMovingOnYoshi && this.marioAnimFrame === 1
          ? this.atlas.yoshiWalk
          : this.atlas.yoshiIdle;
      const yoshiDrawY = Math.round(my + this.getMarioHeight() - 20);
      const yoshiStepBob =
        this.marioGrounded && isMovingOnYoshi && this.marioAnimFrame === 1 && this.yoshiTongueTimer <= 0
          ? 1
          : 0;
      const riderOffset = this.marioPower === 'small' ? -4 : -13;
      const riderDrawY = yoshiDrawY + riderOffset + yoshiStepBob;

      ctx.drawImage(yoshiSprite, mx - 2, yoshiDrawY);
      if (spriteCanvas) {
        ctx.drawImage(spriteCanvas, mx - 1, riderDrawY);
      }
      if (this.yoshiTongueTimer > 0) {
        const tongueProgress = Math.sin(((14 - this.yoshiTongueTimer) / 14) * Math.PI);
        const reach = Math.max(4, Math.round(26 * tongueProgress));
        const tongueY = yoshiDrawY + 7;
        ctx.fillStyle = '#ff5a96';
        ctx.fillRect(mx + 17, tongueY, reach, 3);
        ctx.fillStyle = '#ff2870';
        ctx.fillRect(mx + 17 + reach - 3, tongueY - 1, 4, 5);
      }
    } else if (spriteCanvas) {
      const crouchOffset =
        effectiveState === 'crouching' && this.marioPower !== 'small' ? -12 : 0;
      const drawY = my + crouchOffset;
      if (activeSpin) {
        const spinStep = Math.floor(this.spinJumpTimer / 3) % 4;
        const spinScales =
          this.marioPower === 'cape' || this.marioPower === 'tanooki'
            ? [1, 0.86, -1, -0.86]
            : [1, 0.58, -1, -0.58];
        ctx.save();
        ctx.translate(mx + 8, drawY);
        ctx.scale(spinScales[spinStep], 1);
        ctx.translate(-(mx + 8), -drawY);
        ctx.drawImage(spriteCanvas, mx, drawY);
        ctx.restore();
      } else {
        ctx.drawImage(spriteCanvas, mx, drawY);
      }
    }

    ctx.restore();

    // If multiplayer or local 2P co-op is active, render local overhead name badge too
    if (this.remotePlayers.size > 0 || this.localCoopEnabled) {
      ctx.save();
      const badgeY = my - 8;
      const isW = this.playerCharacter === 'wazzima';
      const badgeColor = isW ? '#00a800' : '#d82800';
      const nameText = this.localCoopEnabled && this.remotePlayers.size === 0
        ? 'P1'
        : isW
        ? 'WazzimaGiygg'
        : 'MARIO';

      ctx.font = '5px "Press Start 2P", monospace';
      ctx.textAlign = 'center';
      const textWidth = ctx.measureText(nameText).width;
      const bgW = Math.max(this.localCoopEnabled && this.remotePlayers.size === 0 ? 18 : 26, textWidth + 6);
      const bgX = mx + 8 - bgW / 2;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.fillRect(bgX, badgeY - 6, bgW, 8);
      ctx.fillStyle = badgeColor;
      ctx.fillRect(bgX, badgeY - 6, bgW, 1);

      ctx.fillStyle = '#ffffff';
      ctx.fillText(nameText, mx + 8, badgeY);
      ctx.restore();
    }
  }

  // --- MULTIPLAYER REMOTE PLAYERS RENDERING (Velocity-Assisted Dead-Reckoning & Interpolation) ---
  private renderRemotePlayers(ctx: CanvasRenderingContext2D) {
    if (this.remotePlayers.size === 0) return;

    const now = Date.now();
    this.remotePlayers.forEach(rp => {
      const elapsedMs = now - rp.lastUpdated;
      // Discard stale players (no updates in 15 seconds)
      if (elapsedMs > 15000) return;
      if (rp.state === 'castle_entered') return;

      // Velocity-assisted prediction bounded to 180ms so 8-20 Hz adaptive packets glide smoothly
      const leadFrames = Math.max(0, Math.min(180, elapsedMs)) / 16.67;
      const targetX = rp.x + rp.vx * leadFrames * 0.54;
      const targetY = rp.y + rp.vy * leadFrames * 0.36;
      rp.targetX = targetX;
      rp.targetY = targetY;

      // Smooth exponential interpolation toward predicted network target (snap on pipe warp / respawn > 96px)
      if (rp.renderX === undefined || Math.abs(targetX - rp.renderX) > 96) {
        rp.renderX = rp.x;
      } else {
        rp.renderX += (targetX - rp.renderX) * 0.28;
      }
      if (rp.renderY === undefined || Math.abs(targetY - rp.renderY) > 96) {
        rp.renderY = rp.y;
      } else {
        rp.renderY += (targetY - rp.renderY) * 0.28;
      }

      const px = Math.round(rp.renderX - this.camera.renderX);
      const py = Math.round(rp.renderY);
      if (px < -32 || px > GameEngine.NES_WIDTH + 32) return;

      ctx.save();

      // Facing left flip
      if (rp.facing === 'left') {
        ctx.translate(px + 16, py);
        ctx.scale(-1, 1);
        ctx.translate(-px, -py);
      }

      // Blinking if invulnerable
      if (rp.invulnerable && Math.floor(now / 80) % 2 === 0) {
        ctx.restore();
        return;
      }

      // Interpolate walk animation frame smoothly at 60 FPS between network packets
      const effectiveAnimFrame =
        Math.abs(rp.vx) > 0.2 && (rp.state === 'running' || rp.state === 'idle')
          ? (rp.animFrame + Math.floor(Math.max(0, elapsedMs) / 85)) % 3
          : rp.animFrame;

      const spriteCanvas = this.atlas.getCharacterSprite(
        rp.character,
        rp.power,
        rp.state,
        effectiveAnimFrame,
        {
          isStatue: rp.isStatue,
          tailWhipTimer: rp.tailWhipTimer,
          isFluttering: rp.isFluttering,
          marioVx: rp.vx,
        }
      );

      if (spriteCanvas) {
        const remoteDrawY = rp.state === 'crouching' && rp.power !== 'small' ? py - 12 : py;
        ctx.drawImage(spriteCanvas, px, remoteDrawY);
      }

      ctx.restore();

      // Overhead player tag with cached width measurement for 8-16 player efficiency
      ctx.save();
      const badgeY = py - 8;
      const isW = rp.character === 'wazzima';
      const badgeColor = isW ? '#00a800' : '#d82800';
      const nameText = (rp.name || (isW ? 'WazzimaGiygg' : 'Mario')).substring(0, 12);

      ctx.font = '5px "Press Start 2P", monospace';
      ctx.textAlign = 'center';

      let textWidth = this.remoteBadgeWidthCache.get(nameText);
      if (textWidth === undefined) {
        textWidth = ctx.measureText(nameText).width;
        if (this.remoteBadgeWidthCache.size >= 64) {
          this.remoteBadgeWidthCache.clear();
        }
        this.remoteBadgeWidthCache.set(nameText, textWidth);
      }
      const bgW = Math.max(28, textWidth + 6);
      const bgX = px + 8 - bgW / 2;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.fillRect(bgX, badgeY - 6, bgW, 8);
      ctx.fillStyle = badgeColor;
      ctx.fillRect(bgX, badgeY - 6, bgW, 1);

      ctx.fillStyle = '#ffffff';
      ctx.fillText(nameText, px + 8, badgeY);

      ctx.restore();
    });
  }

  // --- LOCAL 2-PLAYER CO-OP UPDATE & RENDER (P2 / LUIGI) ---
  private updateLocalCoopPlayer() {
    const p2 = this.p2;
    if (!p2) return;

    const isUnderwater =
      (this.level.theme === 'underwater' || Boolean(this.level.isWaterLevel)) &&
      !this.hasExitedToDryFinish;
    const isIceLevel =
      Boolean(this.level.slipperyFloor) ||
      this.level.theme === 'snow';

    stepLocalCoopPlayer(p2, this.p2PrevControls, this.p2Controls, {
      tileSize: GameEngine.TILE_SIZE,
      nesWidth: GameEngine.NES_WIDTH,
      nesHeight: GameEngine.NES_HEIGHT,
      levelWidthPx: this.level.width * GameEngine.TILE_SIZE,
      cameraX: this.cameraX,
      isUnderwater,
      isIceLevel,
      windMode: this.level.windMode,
      p1X: this.marioX,
      p1Y: this.marioY,
      p1Width: 16,
      p1Height: this.getMarioHeight(),
      p1Alive: this.marioState !== 'dead' && this.marioState !== 'castle_entered',
      p1Grounded: this.marioGrounded,
      getTile: (tx, ty) => {
        if (ty < 0 || ty >= this.level.height || tx < 0 || tx >= this.level.width) return null;
        return this.level.tiles[ty]?.[tx] ?? null;
      },
      isBlockSolid: tile => this.isBlockTileSolid(tile),
      isIceTile: tile => tile?.type === 'ice_block' || tile?.type === 'snow_ground',
      enemies: this.enemies,
      items: this.items,
      flagX: this.level.flagX,
      checkpoints: this.level.checkpoints ?? [],
      activatedCheckpointIndices: this.activatedCheckpointIndices,
      onHitBlock: (tx, ty, tile) => {
        this.hitBlock(tx, ty, tile);
      },
      onShootFireball: actor => {
        this.sound.playFireball();
        const isCrouching = actor.power !== 'small' && actor.state === 'crouching';
        const dir = actor.facing === 'right' ? 1 : -1;
        this.fireballs.push({
          id: this.nextEntityId++,
          x: actor.facing === 'right' ? actor.x + 14 : actor.x - 4,
          y: isCrouching ? actor.y + 14 : actor.y + 8,
          vx: dir * 5.0,
          vy: 1.5,
          alive: true,
          exploding: false,
          explodeTimer: 0,
        });
      },
      onCollectItem: (item, actor) => {
        if (item.type === 'coin' || item.type === 'w_coin') {
          this.sound.playCoin();
          this.stats.coins++;
          if (this.stats.coins >= 100) {
            this.stats.coins -= 100;
            this.awardExtraLife(actor.x, actor.y);
          }
          this.addScore(item.type === 'w_coin' ? 1000 : 200, item.x, item.y);
          return;
        }
        this.spawnItemCollectParticles(
          item.x,
          item.y,
          sanitizeItemTypeForAgeRating(item.type, this.isFamilySafeMode)
        );
        if (item.type === 'mushroom') {
          this.sound.playPowerUpEat();
          if (actor.power === 'small') {
            actor.y -= 16;
            actor.power = 'super';
          }
          this.addScore(1000, item.x, item.y, 'P2 SUPER!');
          this.spawnPowerUpSparkles(actor.x, actor.y);
        } else if (item.type === 'fireflower') {
          this.sound.playPowerUpEat();
          if (actor.power === 'small') actor.y -= 16;
          actor.power = 'fire';
          this.addScore(1000, item.x, item.y, 'P2 FIRE!');
          this.spawnPowerUpSparkles(actor.x, actor.y);
        } else if (item.type === 'leaf') {
          this.sound.playPowerUpEat();
          if (actor.power === 'small') actor.y -= 16;
          actor.power = 'tanooki';
          this.addScore(1000, item.x, item.y, 'P2 TANOOKI!');
          this.spawnPowerUpSparkles(actor.x, actor.y);
        } else if (item.type === 'feather') {
          this.sound.playPowerUpEat();
          if (actor.power === 'small') actor.y -= 16;
          actor.power = 'cape';
          this.addScore(1000, item.x, item.y, 'P2 PENA!');
          this.spawnPowerUpSparkles(actor.x, actor.y);
        } else if (item.type === 'femboy') {
          this.sound.playPowerUpEat();
          if (actor.power === 'small') actor.y -= 16;
          actor.power = this.isFamilySafeMode ? 'cape' : 'femboy';
          this.addScore(1000, item.x, item.y, this.isFamilySafeMode ? 'P2 PENA!' : 'P2 FEMBOY!');
          this.spawnPowerUpSparkles(actor.x, actor.y);
        } else if (item.type === 'star') {
          this.sound.playPowerUpEat();
          actor.starTimer = 600;
          this.addScore(1000, item.x, item.y, 'P2 STAR!');
          this.spawnPowerUpSparkles(actor.x, actor.y);
        } else if (item.type === '1up') {
          this.awardExtraLife(item.x, item.y);
        }
      },
      onStompEnemy: (enemy, actor) => {
        if (enemy.type === 'koopa' || enemy.type === 'red_koopa' || enemy.type === 'buzzy_beetle') {
          if (enemy.state === 'shell_idle') {
            enemy.state = 'shell_moving';
            enemy.vx = actor.x < enemy.x ? 3.5 : -3.5;
            this.sound.playKick();
            this.addScore(400, enemy.x, enemy.y);
          } else {
            enemy.state = 'shell_idle';
            enemy.vx = 0;
            this.sound.playStomp();
            this.addScore(100, enemy.x, enemy.y);
          }
        } else if (enemy.type === 'bowser' || enemy.type === 'boom_boom') {
          enemy.hp = (enemy.hp ?? 3) - 1;
          enemy.hitFlashTimer = 18;
          this.sound.playKick();
          if (enemy.hp <= 0) {
            enemy.alive = false;
            enemy.state = 'flipped';
            enemy.vy = -5;
            this.spawnEnemyDefeatParticles(enemy.x, enemy.y, enemy.type);
            this.addScore(enemy.type === 'bowser' ? 5000 : 1500, enemy.x, enemy.y);
          } else {
            this.addScore(200, enemy.x, enemy.y);
          }
        } else {
          enemy.alive = false;
          enemy.state = 'squashed';
          enemy.stateTimer = 20;
          enemy.vx = 0;
          this.sound.playStomp();
          this.spawnEnemyDefeatParticles(enemy.x, enemy.y, enemy.type);
          this.addScore(100, enemy.x, enemy.y);
        }
      },
      onStarKillEnemy: enemy => {
        if (enemy.type === 'lava_bubble') return;
        enemy.alive = false;
        enemy.state = 'flipped';
        enemy.vy = -5;
        this.sound.playKick();
        this.spawnEnemyDefeatParticles(enemy.x, enemy.y, enemy.type, false, 'star');
        this.addScore(200, enemy.x, enemy.y);
      },
      onDamageP2: (actor, fatal) => {
        if (this.isEditorImmortality) return;
        if (!fatal && actor.power !== 'small') {
          actor.power = 'small';
          actor.y += 16;
          actor.invulnerableTimer = 120;
          this.sound.playPipe();
          this.spawnPowerUpSparkles(actor.x, actor.y);
          return;
        }
        // In co-op, P2 enters a rescue bubble smoothly so P1 isn't abruptly interrupted
        if (!this.infiniteLives && this.stats.lives > 1 && !this.isDebugMode) {
          this.stats.lives = Math.max(1, this.stats.lives - 1);
        }
        this.sound.playPipe();
        enterLocalCoopBubble(actor, true);
        this.particleSystem.emitScoreText('P2 BOLHA!', actor.x - 8, Math.max(24, actor.y - 14), {
          maxLife: 45,
          vy: -0.9,
          color: '#68f888',
        });
      },
      onCheckpoint: (idx, cp, actor) => {
        this.activatedCheckpointIndices.add(idx);
        this.activeCheckpoint = { ...cp.respawnPos };
        this.persistActiveCheckpointForStage(this.level);
        this.sound.playPowerUpEat();
        this.particleSystem.emitScoreText('CHECKPOINT!', actor.x - 24, actor.y - 20, {
          maxLife: 60,
          vy: -1.0,
        });
      },
      onGoalReached: () => {
        if (!this.isStageClear && this.hasGoalPointsPost()) {
          this.marioX = Math.max(this.marioX, this.level.flagX);
          this.checkFlagpoleCollision();
        }
      },
      onJumpSound: (isBig, isSpin) => {
        if (isSpin) this.sound.playSpinBounce();
        else if (isBig) this.sound.playJumpSuper();
        else this.sound.playJumpSmall();
      },
      onBounceOnP1: () => {
        this.sound.playStomp();
        this.spawnPowerUpSparkles(this.marioX + 4, this.marioY);
      },
      onBubblePop: actor => {
        this.sound.playKick();
        this.spawnPowerUpSparkles(actor.x, actor.y);
      },
      onBubbleEnter: () => {},
    });
  }

  private renderLocalCoopPlayer(ctx: CanvasRenderingContext2D) {
    if (!this.localCoopEnabled || !this.p2) return;
    const p2 = this.p2;
    const px = Math.round(p2.x - this.camera.renderX);
    const py = Math.round(p2.y);
    if (px < -40 || px > GameEngine.NES_WIDTH + 40) return;

    const p2Height = getLocalCoopP2Height(p2.power, p2.state);
    const shouldBlink = !p2.inBubble && p2.invulnerableTimer > 0 && Math.floor(p2.invulnerableTimer / 3) % 2 === 0;

    // Ground contact shadow in HD / ULTRA HD
    if (this.graphicsQuality !== 'classic' && !p2.inBubble && p2.grounded) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.beginPath();
      ctx.ellipse(px + 8, py + p2Height - 0.5, 7, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (!shouldBlink) {
      const baseSprite = this.atlas.getCharacterSprite(
        'mario',
        p2.power,
        p2.state,
        p2.animFrame,
        {
          marioVx: p2.vx,
          isStatue: false,
          tailWhipTimer: 0,
          isFluttering: false,
        }
      );
      const spriteCanvas =
        this.playerCharacter === 'wazzima' ? baseSprite : getLuigiTintedSprite(baseSprite);
      const drawnSprite =
        p2.starTimer > 0
          ? this.atlas.getStarmanSprite(spriteCanvas, Math.floor(p2.starTimer / 3))
          : spriteCanvas;

      if (drawnSprite) {
        ctx.save();
        const drawY = p2.state === 'crouching' && p2.power !== 'small' ? py - 16 : py;
        if (p2.facing === 'left') {
          ctx.translate(px + 16, py);
          ctx.scale(-1, 1);
          ctx.translate(-px, -py);
        }
        if (p2.inBubble) {
          ctx.translate(px + 8, py + p2Height * 0.5);
          ctx.scale(0.84, 0.84);
          ctx.translate(-(px + 8), -(py + p2Height * 0.5));
        }
        if (p2.isSpinJumping) {
          const spinStep = Math.floor(p2.spinJumpTimer / 2) % 4;
          const spinScales = [1, 0.58, -1, -0.58];
          ctx.translate(px + 8, drawY);
          ctx.scale(spinScales[spinStep], 1);
          ctx.translate(-(px + 8), -drawY);
        }
        ctx.drawImage(drawnSprite, px, drawY);
        ctx.restore();
      }
    }

    // Translucent glossy rescue bubble when floating back to P1
    if (p2.inBubble) {
      ctx.save();
      const cx = px + 8;
      const cy = py + p2Height * 0.5;
      const r = 13 + Math.sin(p2.bubbleTimer * 0.18) * 1.2;
      const grad = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, r);
      grad.addColorStop(0, 'rgba(220, 255, 240, 0.18)');
      grad.addColorStop(0.75, 'rgba(80, 240, 160, 0.25)');
      grad.addColorStop(1, 'rgba(180, 255, 220, 0.72)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(210, 255, 235, 0.88)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.ellipse(cx - 4.5, cy - 5, 3, 1.5, -0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Overhead emerald P2 badge
    ctx.save();
    const badgeY = py - (p2.inBubble ? 12 : 8);
    const nameText = 'P2';
    ctx.font = '5px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    const bgW = 18;
    const bgX = px + 8 - bgW / 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillRect(bgX, badgeY - 6, bgW, 8);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(bgX, badgeY - 6, bgW, 1);
    ctx.fillStyle = '#dcfce7';
    ctx.fillText(nameText, px + 8, badgeY);
    ctx.restore();
  }
}
