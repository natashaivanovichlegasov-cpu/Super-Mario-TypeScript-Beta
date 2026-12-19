/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GameEngine } from '../game/engine.ts';
import { resolveLocalCoopP2Key } from '../game/localCoop.ts';
import { RetroHUD } from './RetroHUD.tsx';
import { TouchControls } from './TouchControls.tsx';
import { SettingsModal } from './SettingsModal.tsx';
import { LeaderboardModal } from './LeaderboardModal.tsx';
import { CheatMenuModal } from './CheatMenuModal.tsx';
import { MultiplayerModal } from './MultiplayerModal.tsx';
import { LevelEditorModal } from './LevelEditorModal.tsx';
import { MapSandboxModal } from './MapSandboxModal.tsx';
import { UpdatesModal, UpdatesModalFilter } from './UpdatesModal.tsx';
import { SMT_CURRENT_UPDATE_ID } from '../game/updateIds.ts';
import { LegalComplianceModal, LegalModalTab } from './LegalComplianceModal.tsx';
import { AchievementsModal } from './AchievementsModal.tsx';
import { LiveTranslatorModal } from './LiveTranslatorModal.tsx';
import { useUiTranslation } from './UniversalTranslator.tsx';
import { SmwOverworldMap } from './SmwOverworldMap.tsx';
import { WazzimaCommercialOverlay } from './WazzimaCommercialOverlay.tsx';
import { EndingCreditsOverlay } from './EndingCreditsOverlay.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { OfflineIndicator } from './OfflineIndicator.tsx';
import { ExtensionsManagerModal } from './ExtensionsManagerModal.tsx';
import {
  BureaucratAdminPage,
  BureaucratAdminSection,
} from './BureaucratAdminPage.tsx';
import {
  AntiCheatBotConfig,
  DEFAULT_ANTI_CHEAT_BOT_CONFIG,
  fetchOwnModerationStatus,
  loadAntiCheatBotConfigAtStartup,
  PatrolSweepResult,
  recordStageClearTelemetryAndAudit,
  runAutomatedBotPatrolSweep,
  UserModerationRecord,
} from '../game/antiCheatBots.ts';
import {
  createInitialGameExtensionsState,
  GameExtensionsLoadResult,
  isExtensionEnabled,
  loadGameExtensionsAtStartup,
  saveGameExtensionsByBureaucrat,
  subscribeGameExtensions,
} from '../game/extensions.ts';
import {
  canPersistOptionalLocalData,
  getLegalPrivacyPreferences,
  LegalConsentStatus,
  maskEmailForDisplay,
  saveLegalPrivacyPreferences,
} from '../game/legalCompliance.ts';
import {
  LAST_COMMERCIAL_STORAGE_KEY,
  WazzimaCommercial,
  getNextCommercialInRotation,
} from '../game/commercials.ts';
import { multiplayerClient } from '../game/multiplayer.ts';
import { SpriteAtlas } from '../game/sprites.ts';
import { SoundEngine } from '../game/audio.ts';
import { BlockTile, DebugPlaceableId, Enemy, GamepadControls, GameStats, ItemContent, LevelData, MarioPower, MarioState, Rect, TileType, GameDifficulty, ResolutionScale, GraphicsQuality, MultiplayerMatchResult, MultiplayerLogoffEvent, SmwSwitchColor, StageEntryContext } from '../game/types.ts';
import {
  AgeRatingSettings,
  getAgeRatingBadgeLabel,
  getAgeRatingSettings,
  getPrincessDisplayTitle,
  isFamilySafeModeEnabled,
  setAgeRatingChoice,
  setReplaceFemboyWithPeach,
} from '../game/ageRating.ts';
import {
  AchievementManager,
  AchievementProgressView,
  AchievementUnlockEvent,
} from '../game/achievements.ts';
import {
  SMW_WIKIWORLD_NODES,
  SMW_DEV_ONLY_SWITCH_PALACES,
  SmwBetaProgress,
  SmwSaveSlotData,
  SmwWorldMapJson,
  cloneWorldMapJson,
  createSmwWikiWorldStage,
  getDefaultWorldMapJson,
  getNextUnlockedWorldAfterCastle,
  getSmwIslandUnlockStatus,
  loadSmwBetaProgress,
  isSmwNodeUnlocked,
  isSmwNodeCompletedAndLocked,
  canEnterSmwNode,
  loadSmwSaveSlots,
  saveSmwToSlot,
  deleteSmwSlot,
  applySmwSlotToProgress,
  applySmwStageCompletion,
  resolveSmwGameOverResetProgress,
  canExitSmwStageWithSelect,
  resolveWorldStageForNode,
} from '../game/smwWorldMap.ts';
import { getTopScore } from '../game/scoreboard.ts';
import { CommunityLevelsModal } from './CommunityLevelsModal.tsx';
import {
  CommunityLevelRecord,
  recordCommunityLevelClear,
  recordCommunityLevelPlay,
} from '../game/communityLevels.ts';
import {
  downloadAndCompileCloudMidiTrack,
  resolveLevelCloudMidiForExecution,
} from '../game/cloudMidi.ts';
import {
  EDITOR_MAX_CUSTOM_LEVELS,
  cloneLevelData,
  sanitizeCustomLevelEntities,
  createWorld1_1,
  createSecretVault,
  createWorld1_2,
  createWorld2_2,
  createWorldGhostHouse,
  createWorld1_4,
} from '../game/levels.ts';
import {
  isLikelySmartTvRemoteKey,
  isSmartTvUserAgent,
  moveFocusWithDpad,
  resolveTvRemoteAction,
} from '../game/smartTv.ts';
import {
  isModeAndEditorLocked as isModeAndEditorLockedPolicy,
  canOpenLevelEditor,
  canSwitchGameMode,
  canExitToMainMenu,
} from '../game/modePolicy.ts';
import {
  Award,
  Settings,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Trophy,
  Flame,
  Users,
  Crown,
  Clock,
  CheckCircle2,
  WifiOff,
  Hammer,
  Box,
  ShieldAlert,
  Shield,
  ScrollText,
  Heart,
  Map as MapIcon,
  Bug,
  Crosshair,
  ChevronLeft,
  ChevronRight,
  Plus,
  Tv,
  Wrench,
  FolderOpen,
  Lock,
  Home,
  Globe,
  CloudUpload,
  LogIn,
  Upload,
  AlertTriangle,
  Scale,
  Languages,
  Puzzle,
  RefreshCw,
  ShieldCheck,
  Gamepad2,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  auth,
  formatFirebaseUploadError,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuth,
  syncUserPrivacyConsentToCloud,
} from '../firebase.ts';
import {
  checkIsBureaucrat,
  fetchWorldOnlineStage,
  fetchWorldOnlineWorlds,
  getLocalRepositoryStageTemplate,
  getLocalRepositoryWorldTemplate,
  getWorldSuggestedFilename,
  mergeUploadedWorldIntoPack,
  resolveWorldOnlineStageRef,
  uploadWorldOnlineStage,
  uploadWorldOnlineStageFromJsonText,
  uploadWorldOnlineWorld,
  uploadWorldOnlineWorldFromJsonText,
} from '../game/worldOnline.ts';

interface WorldOnlineMissingPromptState {
  kind: 'stage' | 'world';
  mapKey: string;
  suggestedFilename: string;
  title: string;
  detail: string;
  canSeedFromRepo: boolean;
  pendingNodeId?: string;
  retryWarpReq?: {
    targetLevelId: string;
    targetHex?: string;
    destPos: { x: number; y: number };
    originSmwNodeId: string | null;
    originSmwWorldName?: string;
    isDoorWarp: boolean;
    entryMode?: 'normal' | 'pipe';
    destPipeDir?: 'up' | 'down' | 'left' | 'right';
    isSmwSubAreaShortcut: boolean;
  };
  busy?: boolean;
  error?: string;
}

export interface PlayerPhysicsStepOptions {
  isUnderwater?: boolean;
  groundY?: number;
}

/**
 * Core Player physics model matching the original NES Super Mario Bros.
 * movement velocity, skidding, friction, split ascending/descending gravity,
 * and variable-height jumping impulses.
 */
export class Player {
  // NES Sprite Hitbox Dimensions (16px tile scale)
  public static readonly WIDTH = 16;
  public static readonly SMALL_HEIGHT = 16;
  public static readonly BIG_HEIGHT = 30;
  public static readonly CROUCH_HEIGHT = 20;

  // Horizontal Movement Constants (NES-calibrated px/frame at 60 FPS)
  public static readonly WALK_MAX_SPEED = 2.0;
  public static readonly RUN_MAX_SPEED = 3.4;
  public static readonly WALK_ACCEL = 0.16;
  public static readonly RUN_ACCEL = 0.22;
  public static readonly SKID_DECEL = 0.45;
  public static readonly GROUND_FRICTION = 0.72;
  public static readonly AIR_FRICTION = 0.90;
  public static readonly STOP_THRESHOLD = 0.25;
  public static readonly CROUCH_BRAKE_FACTOR = 0.5;
  public static readonly STAR_SPEED_BOOST = 1.15;

  // Jumping & Gravity Constants (NES variable jump + split arc gravity)
  public static readonly WALK_JUMP_IMPULSE = -7.4;
  public static readonly RUN_JUMP_IMPULSE = -8.4;
  public static readonly SPIN_WALK_IMPULSE = -6.8;
  public static readonly SPIN_RUN_IMPULSE = -7.6;
  public static readonly VARIABLE_JUMP_CUT_VY = -2.5;
  public static readonly GRAVITY_ASCENDING = 0.38;
  public static readonly GRAVITY_DESCENDING = 0.62;
  public static readonly MAX_FALL_SPEED = 7.0;

  // Power-Up Glide & Underwater Physics Constants
  public static readonly TANOOKI_GLIDE_MAX_VY = 1.15;
  public static readonly TANOOKI_GLIDE_GRAVITY = 0.08;
  public static readonly CAPE_GLIDE_MAX_VY = 0.85;
  public static readonly CAPE_GLIDE_GRAVITY = 0.05;
  public static readonly CAPE_DIVE_ACCEL = 0.22;
  public static readonly UNDERWATER_WALK_MAX_SPEED = 1.55;
  public static readonly UNDERWATER_RUN_MAX_SPEED = 2.2;
  public static readonly UNDERWATER_ACCEL = 0.13;
  public static readonly UNDERWATER_SKID_DECEL = 0.25;
  public static readonly UNDERWATER_GROUND_FRICTION = 0.78;
  public static readonly UNDERWATER_AIR_FRICTION = 0.92;
  public static readonly UNDERWATER_SWIM_IMPULSE = -2.55;
  public static readonly UNDERWATER_RUN_SWIM_IMPULSE = -2.9;
  public static readonly UNDERWATER_GRAVITY = 0.085;
  public static readonly UNDERWATER_MAX_FALL = 1.65;
  public static readonly UNDERWATER_SWIM_HELD_MAX_FALL = 1.1;

  public x: number;
  public y: number;
  public vx: number = 0;
  public vy: number = 0;
  public power: MarioPower;
  public state: MarioState = 'idle';
  public facing: 'left' | 'right' = 'right';
  public grounded: boolean = false;
  public isSpinJumping: boolean = false;
  public spinJumpTimer: number = 0;
  public isFluttering: boolean = false;
  public isStatue: boolean = false;
  public starTimer: number = 0;
  public tailWhipTimer: number = 0;
  public animFrame: number = 0;
  public animTimer: number = 0;
  public prevJumpHeld: boolean = false;
  public prevSpinHeld: boolean = false;

  constructor(x: number = 40, y: number = 192, power: MarioPower = 'small') {
    this.x = x;
    this.y = y;
    this.power = power;
  }

  public getHeight(): number {
    if (this.power === 'small') return Player.SMALL_HEIGHT;
    if (this.state === 'crouching') return Player.CROUCH_HEIGHT;
    return Player.BIG_HEIGHT;
  }

  public getHitbox(): Rect {
    return {
      x: this.x + 2,
      y: this.y,
      width: Player.WIDTH - 4,
      height: this.getHeight(),
    };
  }

  public reset(x: number = 40, y: number = 192, power: MarioPower = 'small'): void {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.power = power;
    this.state = 'idle';
    this.facing = 'right';
    this.grounded = false;
    this.isSpinJumping = false;
    this.spinJumpTimer = 0;
    this.isFluttering = false;
    this.isStatue = false;
    this.starTimer = 0;
    this.tailWhipTimer = 0;
    this.animFrame = 0;
    this.animTimer = 0;
    this.prevJumpHeld = false;
    this.prevSpinHeld = false;
  }

  public applyHorizontalVelocity(
    controls: Partial<GamepadControls>,
    options: PlayerPhysicsStepOptions = {}
  ): void {
    const isUnderwater = Boolean(options.isUnderwater);
    const isRunning = Boolean(controls.run);
    const starBoost = this.starTimer > 0 ? Player.STAR_SPEED_BOOST : 1;
    const maxSpeed =
      (isUnderwater
        ? isRunning
          ? Player.UNDERWATER_RUN_MAX_SPEED
          : Player.UNDERWATER_WALK_MAX_SPEED
        : isRunning
        ? Player.RUN_MAX_SPEED
        : Player.WALK_MAX_SPEED) * starBoost;
    const accel = isUnderwater
      ? Player.UNDERWATER_ACCEL
      : isRunning
      ? Player.RUN_ACCEL
      : Player.WALK_ACCEL;
    const skidDecel = isUnderwater ? Player.UNDERWATER_SKID_DECEL : Player.SKID_DECEL;
    const friction = isUnderwater
      ? this.grounded
        ? Player.UNDERWATER_GROUND_FRICTION
        : Player.UNDERWATER_AIR_FRICTION
      : this.grounded
      ? Player.GROUND_FRICTION
      : Player.AIR_FRICTION;

    this.isStatue = this.power === 'tanooki' && Boolean(controls.down) && this.grounded;

    if (!this.isStatue && controls.left && !controls.right) {
      this.facing = 'left';
      if (this.vx > 0.3) {
        this.vx -= skidDecel;
        this.state = 'skidding';
      } else {
        this.vx -= accel;
        if (this.vx < -maxSpeed) this.vx = -maxSpeed;
        if (this.tailWhipTimer <= 0) this.state = 'running';
      }
    } else if (!this.isStatue && controls.right && !controls.left) {
      this.facing = 'right';
      if (this.vx < -0.3) {
        this.vx += skidDecel;
        this.state = 'skidding';
      } else {
        this.vx += accel;
        if (this.vx > maxSpeed) this.vx = maxSpeed;
        if (this.tailWhipTimer <= 0) this.state = 'running';
      }
    } else {
      this.vx *= friction;
      if (Math.abs(this.vx) < Player.STOP_THRESHOLD) {
        this.vx = 0;
        if (this.grounded && this.tailWhipTimer <= 0) {
          this.state = 'idle';
        }
      }
    }

    const isCrouching = Boolean(controls.down) && this.grounded && this.power !== 'small';
    if (isCrouching) {
      this.state = 'crouching';
      this.vx *= Player.CROUCH_BRAKE_FACTOR;
      if (Math.abs(this.vx) < 0.2) this.vx = 0;
    }
  }

  public applyJumpAndGravity(
    controls: Partial<GamepadControls>,
    options: PlayerPhysicsStepOptions = {}
  ): void {
    const isUnderwater = Boolean(options.isUnderwater);
    const isRunning = Boolean(controls.run);
    const jumpHeld = Boolean(controls.jump);
    const spinHeld = Boolean(controls.spinJump);
    const jumpPressed = jumpHeld && !this.prevJumpHeld;
    const spinPressed = spinHeld && !this.prevSpinHeld;
    const jumpMult = this.power === 'femboy' ? Math.SQRT2 : 1;

    if (isUnderwater) {
      this.isSpinJumping = false;
      this.spinJumpTimer = 0;
      this.isFluttering = false;

      if ((jumpPressed || spinPressed) && !this.isStatue) {
        this.vy =
          (isRunning ? Player.UNDERWATER_RUN_SWIM_IMPULSE : Player.UNDERWATER_SWIM_IMPULSE) *
          jumpMult;
        this.grounded = false;
        this.state = 'jumping';
      }

      this.vy += Player.UNDERWATER_GRAVITY;
      const maxUnderwaterFall =
        jumpHeld || spinHeld
          ? Player.UNDERWATER_SWIM_HELD_MAX_FALL
          : Player.UNDERWATER_MAX_FALL;
      if (this.vy > maxUnderwaterFall) {
        this.vy = maxUnderwaterFall;
      }
    } else {
      if (spinPressed && this.grounded && !this.isStatue) {
        const capeLaunchMult =
          this.power === 'cape' && Math.abs(this.vx) >= 2.5 ? 1.08 : 1;
        this.vy =
          (isRunning ? Player.SPIN_RUN_IMPULSE : Player.SPIN_WALK_IMPULSE) *
          jumpMult *
          capeLaunchMult;
        this.grounded = false;
        this.state = 'jumping';
        this.isSpinJumping = true;
        this.spinJumpTimer = 0;
      } else if (jumpPressed && this.grounded && !this.isStatue) {
        const capeLaunchMult =
          this.power === 'cape' && Math.abs(this.vx) >= 2.5 ? 1.12 : 1;
        this.vy =
          (isRunning ? Player.RUN_JUMP_IMPULSE : Player.WALK_JUMP_IMPULSE) *
          jumpMult *
          capeLaunchMult;
        this.grounded = false;
        this.state = 'jumping';
        this.isSpinJumping = false;
        this.spinJumpTimer = 0;
      }

      if (!this.grounded && this.isSpinJumping) {
        this.spinJumpTimer++;
      }

      this.isFluttering = false;
      if (!this.isSpinJumping && this.power === 'cape' && !this.grounded && jumpHeld && this.vy > 0.25) {
        this.isFluttering = true;
        this.vy = Math.min(this.vy, Player.CAPE_GLIDE_MAX_VY);
      } else if (
        !this.isSpinJumping &&
        this.power === 'tanooki' &&
        !this.grounded &&
        jumpHeld &&
        this.vy > 0.5
      ) {
        this.isFluttering = true;
        this.vy = Math.min(this.vy, Player.TANOOKI_GLIDE_MAX_VY);
      } else if (this.power === 'cape' && !this.grounded && controls.down) {
        this.vy = Math.min(Player.MAX_FALL_SPEED, this.vy + Player.CAPE_DIVE_ACCEL);
      }

      // Variable jump height cut when jump/spin button is released early
      if (!jumpHeld && !spinHeld && this.vy < Player.VARIABLE_JUMP_CUT_VY) {
        this.vy = Player.VARIABLE_JUMP_CUT_VY;
      }

      const glideGravity =
        this.power === 'cape' ? Player.CAPE_GLIDE_GRAVITY : Player.TANOOKI_GLIDE_GRAVITY;
      const gravity = this.isFluttering
        ? glideGravity
        : this.vy < 0
        ? Player.GRAVITY_ASCENDING
        : Player.GRAVITY_DESCENDING;

      this.vy += gravity;
      if (this.vy > Player.MAX_FALL_SPEED) {
        this.vy = Player.MAX_FALL_SPEED;
      }
    }

    this.prevJumpHeld = jumpHeld;
    this.prevSpinHeld = spinHeld;
  }

  public update(
    controls: Partial<GamepadControls>,
    options: PlayerPhysicsStepOptions = {}
  ): void {
    this.applyHorizontalVelocity(controls, options);
    this.applyJumpAndGravity(controls, options);

    this.x += this.vx;
    this.y += this.vy;

    if (options.groundY !== undefined) {
      const floorTop = options.groundY - this.getHeight();
      if (this.y >= floorTop && this.vy >= 0) {
        this.y = floorTop;
        this.vy = 0;
        this.grounded = true;
        this.isSpinJumping = false;
        this.spinJumpTimer = 0;
        this.isFluttering = false;
      } else if (this.y < floorTop) {
        this.grounded = false;
      }
    }

    if (this.grounded) {
      if (Math.abs(this.vx) > 0.1) {
        const frameInterval = controls.run ? 4 : 7;
        this.animTimer++;
        if (this.animTimer >= frameInterval) {
          this.animTimer = 0;
          this.animFrame = (this.animFrame + 1) % 3;
        }
      } else {
        this.animFrame = 0;
        this.animTimer = 0;
      }
      if (
        this.state !== 'crouching' &&
        this.state !== 'skidding' &&
        this.tailWhipTimer <= 0
      ) {
        this.state = Math.abs(this.vx) > 0.1 ? 'running' : 'idle';
      }
    } else if (this.tailWhipTimer <= 0) {
      this.state = this.vy < 0 ? 'jumping' : 'falling';
    }
  }

  public syncFromEngine(engine: GameEngine): void {
    this.x = engine.marioX;
    this.y = engine.marioY;
    this.vx = engine.marioVx;
    this.vy = engine.marioVy;
    this.power = engine.marioPower;
    this.state = engine.marioState;
    this.facing = engine.marioFacing;
    this.grounded = engine.marioGrounded;
    this.isSpinJumping = engine.isSpinJumping;
    this.spinJumpTimer = engine.spinJumpTimer;
    this.isFluttering = engine.isFluttering;
    this.isStatue = engine.isStatue;
    this.starTimer = engine.marioStarTimer;
    this.tailWhipTimer = engine.tailWhipTimer;
    this.animFrame = engine.marioAnimFrame;
    this.animTimer = engine.marioAnimTimer;
    this.prevJumpHeld = Boolean(engine.controls.jump);
    this.prevSpinHeld = Boolean(engine.controls.spinJump);
  }
}

export interface TileHitInfo {
  tileX: number;
  tileY: number;
  tile: BlockTile;
}

export interface TileMapCollisionResult {
  hitWall: boolean;
  landed: boolean;
  hitCeiling: boolean;
  collidedTiles: TileHitInfo[];
  revealedHiddenBlocks: TileHitInfo[];
}

export interface TileMapSwitchState {
  yellow?: boolean;
  green?: boolean;
  red?: boolean;
  pink?: boolean;
  blue?: boolean;
}

/**
 * TileMap system managing level tile loading, visibility-culled static block
 * rendering via SpriteAtlas, and horizontal/vertical AABB collision detection
 * between Mario (Player) and the environment.
 */
export class TileMap {
  public static readonly DEFAULT_TILE_SIZE = 16;

  public level: LevelData | null = null;
  public width: number = 0;
  public height: number = 0;
  public tileSize: number;
  public tiles: (BlockTile | null)[][] = [];
  public switchStates: Record<SmwSwitchColor, boolean> = {
    yellow: false,
    green: false,
    red: false,
    pink: false,
    blue: false,
  };
  private atlas: SpriteAtlas | null = null;

  constructor(level?: LevelData, tileSize: number = TileMap.DEFAULT_TILE_SIZE) {
    this.tileSize = tileSize;
    if (level) {
      this.loadLevel(level);
    }
  }

  public loadLevel(level: LevelData, cloneTiles: boolean = true): void {
    this.level = level;
    this.width = level.width;
    this.height = level.height;
    this.tiles = cloneTiles
      ? level.tiles.map(row =>
          row.map(cell => (cell ? { ...cell } : null))
        )
      : level.tiles;
  }

  public setSwitchStates(states: TileMapSwitchState): void {
    if (states.yellow !== undefined) this.switchStates.yellow = states.yellow;
    if (states.green !== undefined) this.switchStates.green = states.green;
    if (states.red !== undefined) this.switchStates.red = states.red;
    if (states.pink !== undefined) this.switchStates.pink = states.pink;
    if (states.blue !== undefined) this.switchStates.blue = states.blue;
  }

  public getTileAt(tx: number, ty: number): BlockTile | null {
    if (ty < 0 || ty >= this.height || tx < 0 || tx >= this.width) {
      return null;
    }
    return this.tiles[ty]?.[tx] ?? null;
  }

  public setTileAt(tx: number, ty: number, tile: BlockTile | null): boolean {
    if (ty < 0 || ty >= this.height || tx < 0 || tx >= this.width) {
      return false;
    }
    if (!this.tiles[ty]) return false;
    this.tiles[ty][tx] = tile;
    return true;
  }

  public isSolidTile(type: TileType): boolean {
    if (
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
      type === 'bonus_block' ||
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
    ) {
      return true;
    }
    if (type === 'exclam_yellow') return this.switchStates.yellow;
    if (type === 'exclam_green') return this.switchStates.green;
    if (type === 'exclam_red') return this.switchStates.red;
    if (type === 'exclam_pink') return this.switchStates.pink;
    if (type === 'exclam_blue') return this.switchStates.blue;
    return false;
  }

  public getTilesIntersecting(rect: Rect): TileHitInfo[] {
    const hits: TileHitInfo[] = [];
    const minTX = Math.floor(rect.x / this.tileSize);
    const maxTX = Math.floor((rect.x + rect.width - 0.01) / this.tileSize);
    const minTY = Math.floor(rect.y / this.tileSize);
    const maxTY = Math.floor((rect.y + rect.height - 0.01) / this.tileSize);

    for (let ty = minTY; ty <= maxTY; ty++) {
      if (ty < 0 || ty >= this.height) continue;
      for (let tx = minTX; tx <= maxTX; tx++) {
        if (tx < 0 || tx >= this.width) continue;
        const tile = this.tiles[ty]?.[tx];
        if (tile && (!tile.invisible || tile.bumpOffset !== 0)) {
          hits.push({ tileX: tx, tileY: ty, tile });
        }
      }
    }
    return hits;
  }

  public resolvePlayerCollision(
    player: Player,
    callbacks?: {
      onBlockHit?: (hit: TileHitInfo) => void;
    }
  ): TileMapCollisionResult {
    const result: TileMapCollisionResult = {
      hitWall: false,
      landed: false,
      hitCeiling: false,
      collidedTiles: [],
      revealedHiddenBlocks: [],
    };
    if (this.width <= 0 || this.height <= 0) return result;

    const collisionWidth = 14;
    const height = player.getHeight();

    // 1. Horizontal movement + level bounds clamp + wall collision
    player.x += player.vx;
    if (player.x < 0) {
      player.x = 0;
      player.vx = 0;
      result.hitWall = true;
    }
    const maxPlayerX = this.width * this.tileSize - Player.WIDTH;
    if (player.x > maxPlayerX) {
      player.x = maxPlayerX;
      player.vx = 0;
      result.hitWall = true;
    }

    const horizBox: Rect = {
      x: player.x + 1,
      y: player.y,
      width: collisionWidth,
      height: height - 2,
    };
    for (const hit of this.getTilesIntersecting(horizBox)) {
      if (this.isSolidTile(hit.tile.type)) {
        if (player.vx > 0) {
          player.x = hit.tileX * this.tileSize - (collisionWidth + 1);
        } else if (player.vx < 0) {
          player.x = (hit.tileX + 1) * this.tileSize - 1;
        }
        player.vx = 0;
        result.hitWall = true;
        result.collidedTiles.push(hit);
        break;
      }
    }

    // 2. Vertical movement + hidden block reveal + floor/ceiling collision
    const prevY = player.y;
    player.y += player.vy;
    player.grounded = false;

    if (player.vy < 0) {
      const currHeadTY = Math.floor(player.y / this.tileSize);
      const prevHeadTY = Math.floor(prevY / this.tileSize);
      const minTX = Math.floor((player.x + 2) / this.tileSize);
      const maxTX = Math.floor((player.x + collisionWidth - 2) / this.tileSize);

      let foundHidden = false;
      for (let ty = prevHeadTY; ty >= currHeadTY && !foundHidden; ty--) {
        if (ty < 0 || ty >= this.height) continue;
        for (let tx = minTX; tx <= maxTX; tx++) {
          if (tx < 0 || tx >= this.width) continue;
          const block = this.tiles[ty]?.[tx];
          if (block && block.invisible) {
            const blockBottomY = (ty + 1) * this.tileSize;
            if (prevY >= blockBottomY - 4) {
              block.invisible = false;
              player.y = blockBottomY;
              player.vy = 0;
              const hitInfo: TileHitInfo = { tileX: tx, tileY: ty, tile: block };
              result.hitCeiling = true;
              result.revealedHiddenBlocks.push(hitInfo);
              result.collidedTiles.push(hitInfo);
              callbacks?.onBlockHit?.(hitInfo);
              foundHidden = true;
              break;
            }
          }
        }
      }
    }

    const vertBox: Rect = {
      x: player.x + 1,
      y: player.y,
      width: collisionWidth,
      height,
    };
    for (const hit of this.getTilesIntersecting(vertBox)) {
      if (this.isSolidTile(hit.tile.type)) {
        if (player.vy > 0) {
          player.y = hit.tileY * this.tileSize - height;
          player.vy = 0;
          player.grounded = true;
          player.isSpinJumping = false;
          player.spinJumpTimer = 0;
          player.isFluttering = false;
          if (player.state === 'jumping' || player.state === 'falling') {
            player.state = Math.abs(player.vx) > 0.1 ? 'running' : 'idle';
          }
          result.landed = true;
          result.collidedTiles.push(hit);
        } else if (player.vy < 0) {
          player.y = (hit.tileY + 1) * this.tileSize;
          player.vy = 0;
          result.hitCeiling = true;
          result.collidedTiles.push(hit);
          callbacks?.onBlockHit?.(hit);
        }
        break;
      }
    }

    return result;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    cameraX: number,
    viewportWidth: number = GameEngine.NES_WIDTH
  ): void {
    if (this.width <= 0 || this.height <= 0) return;
    if (!this.atlas) {
      this.atlas = SpriteAtlas.get();
    }
    const atlas = this.atlas;
    const startTX = Math.max(0, Math.floor(cameraX / this.tileSize));
    const endTX = Math.min(this.width - 1, Math.ceil((cameraX + viewportWidth) / this.tileSize));
    const qFrame = Math.floor((Date.now() / 150) % 4);
    const lavaFrame = Math.floor((Date.now() / 220) % 2);
    const axeFrame = Math.floor((Date.now() / 160) % 2);

    for (let ty = 0; ty < this.height; ty++) {
      for (let tx = startTX; tx <= endTX; tx++) {
        const block = this.tiles[ty]?.[tx];
        if (!block || (block.invisible && block.bumpOffset === 0)) continue;

        const screenX = tx * this.tileSize - cameraX;
        const screenY = Math.round(ty * this.tileSize + block.bumpOffset);

        switch (block.type) {
          case 'ground':
            ctx.drawImage(atlas.tileGround, screenX, screenY);
            break;
          case 'underground_ground':
            ctx.drawImage(atlas.tileGroundUnderground, screenX, screenY);
            break;
          case 'brick':
            ctx.drawImage(atlas.tileBrick, screenX, screenY);
            break;
          case 'underground_brick':
            ctx.drawImage(atlas.tileBrickUnderground, screenX, screenY);
            break;
          case 'coral':
            ctx.drawImage(atlas.tileCoral, screenX, screenY);
            break;
          case 'sea_ground':
            ctx.drawImage(atlas.tileSeaGround, screenX, screenY);
            break;
          case 'ghost_floor':
            ctx.drawImage(atlas.tileGhostFloor, screenX, screenY);
            break;
          case 'ghost_brick':
            ctx.drawImage(atlas.tileGhostBrick, screenX, screenY);
            break;
          case 'question':
            ctx.drawImage(atlas.tileQuestionFrames[qFrame], screenX, screenY);
            break;
          case 'question_empty':
            ctx.drawImage(atlas.tileQuestionEmpty, screenX, screenY);
            break;
          case 'exclam_yellow':
            ctx.drawImage(
              this.switchStates.yellow ? atlas.tileExclamYellowActive : atlas.tileExclamYellowLocked,
              screenX,
              screenY
            );
            break;
          case 'exclam_green':
            ctx.drawImage(
              this.switchStates.green ? atlas.tileExclamGreenActive : atlas.tileExclamGreenLocked,
              screenX,
              screenY
            );
            break;
          case 'exclam_red':
            ctx.drawImage(
              this.switchStates.red ? atlas.tileExclamRedActive : atlas.tileExclamRedLocked,
              screenX,
              screenY
            );
            break;
          case 'exclam_pink':
            ctx.drawImage(
              this.switchStates.pink ? atlas.tileExclamPinkActive : atlas.tileExclamPinkLocked,
              screenX,
              screenY
            );
            break;
          case 'exclam_blue':
            ctx.drawImage(
              this.switchStates.blue ? atlas.tileExclamBlueActive : atlas.tileExclamBlueLocked,
              screenX,
              screenY
            );
            break;
          case 'yellow_switch':
            ctx.drawImage(atlas.tileYellowSwitch, screenX, screenY);
            break;
          case 'yellow_switch_pressed':
            ctx.drawImage(atlas.tileYellowSwitchPressed, screenX, screenY);
            break;
          case 'green_switch':
            ctx.drawImage(atlas.tileGreenSwitch, screenX, screenY);
            break;
          case 'green_switch_pressed':
            ctx.drawImage(atlas.tileGreenSwitchPressed, screenX, screenY);
            break;
          case 'red_switch':
            ctx.drawImage(atlas.tileRedSwitch, screenX, screenY);
            break;
          case 'red_switch_pressed':
            ctx.drawImage(atlas.tileRedSwitchPressed, screenX, screenY);
            break;
          case 'pink_switch':
            ctx.drawImage(atlas.tilePinkSwitch, screenX, screenY);
            break;
          case 'pink_switch_pressed':
            ctx.drawImage(atlas.tilePinkSwitchPressed, screenX, screenY);
            break;
          case 'blue_switch':
            ctx.drawImage(atlas.tileBlueSwitch, screenX, screenY);
            break;
          case 'blue_switch_pressed':
            ctx.drawImage(atlas.tileBlueSwitchPressed, screenX, screenY);
            break;
          case 'hard_block':
            ctx.drawImage(atlas.tileHardBlock, screenX, screenY);
            break;
          case 'pipe_top_left':
          case 'pipe_warp_top_left':
            ctx.drawImage(atlas.pipeTopLeft, screenX, screenY);
            break;
          case 'pipe_top_right':
          case 'pipe_warp_top_right':
            ctx.drawImage(atlas.pipeTopRight, screenX, screenY);
            break;
          case 'pipe_body_left':
            ctx.drawImage(atlas.pipeBodyLeft, screenX, screenY);
            break;
          case 'pipe_body_right':
            ctx.drawImage(atlas.pipeBodyRight, screenX, screenY);
            break;
          case 'pipe_horiz_top':
            ctx.drawImage(atlas.pipeHorizTop, screenX, screenY);
            break;
          case 'pipe_horiz_bottom':
            ctx.drawImage(atlas.pipeHorizBottom, screenX, screenY);
            break;
          case 'pipe_horiz_right_top':
            ctx.drawImage(atlas.pipeHorizRightTop, screenX, screenY);
            break;
          case 'pipe_horiz_right_bottom':
            ctx.drawImage(atlas.pipeHorizRightBottom, screenX, screenY);
            break;
          case 'castle_brick':
          case 'castle_stone':
            ctx.drawImage(atlas.castleBrick, screenX, screenY);
            break;
          case 'castle_crenel':
            ctx.drawImage(atlas.castleCrenel, screenX, screenY);
            break;
          case 'castle_window':
            ctx.drawImage(atlas.castleWindow, screenX, screenY);
            break;
          case 'castle_door':
            ctx.drawImage(atlas.castleDoor, screenX, screenY);
            break;
          case 'ghost_door_top':
            ctx.drawImage(atlas.ghostDoorTop, screenX, screenY);
            break;
          case 'ghost_door_bottom':
            ctx.drawImage(atlas.ghostDoorBottom, screenX, screenY);
            break;
          case 'pole':
            ctx.drawImage(atlas.flagPoleBody, screenX, screenY);
            break;
          case 'pole_top':
            ctx.drawImage(atlas.flagPoleTop, screenX, screenY);
            break;
          case 'lava':
            ctx.drawImage(atlas.tileLavaFrames[lavaFrame], screenX, screenY);
            break;
          case 'bridge':
            ctx.drawImage(atlas.tileBridge, screenX, screenY);
            break;
          case 'axe':
            ctx.drawImage(atlas.tileAxeFrames[axeFrame], screenX, screenY);
            break;
          case 'grass_ground':
            ctx.drawImage(atlas.tileGrassGround, screenX, screenY);
            break;
          case 'dirt':
            ctx.drawImage(atlas.tileDirt, screenX, screenY);
            break;
          case 'sand_ground':
            ctx.drawImage(atlas.tileSandGround, screenX, screenY);
            break;
          case 'sandstone_brick':
            ctx.drawImage(atlas.tileSandstoneBrick, screenX, screenY);
            break;
          case 'snow_ground':
            ctx.drawImage(atlas.tileSnowGround, screenX, screenY);
            break;
          case 'ice_block':
            ctx.drawImage(atlas.tileIceBlock, screenX, screenY);
            break;
          case 'wood_plank':
            ctx.drawImage(atlas.tileWoodPlank, screenX, screenY);
            break;
          case 'moss_stone':
            ctx.drawImage(atlas.tileMossStone, screenX, screenY);
            break;
          case 'cloud_block':
            ctx.drawImage(atlas.tileCloudBlock, screenX, screenY);
            break;
          case 'obsidian_brick':
            ctx.drawImage(atlas.tileObsidianBrick, screenX, screenY);
            break;
          case 'note_block':
            ctx.drawImage(atlas.tileNoteBlock, screenX, screenY);
            break;
          case 'message_block':
            ctx.drawImage(atlas.tileMessageBlock, screenX, screenY);
            break;
        }
      }
    }
  }

  public syncFromEngine(engine: GameEngine): void {
    if (engine.level) {
      if (this.level !== engine.level) {
        this.loadLevel(engine.level, false);
      } else {
        this.width = engine.level.width;
        this.height = engine.level.height;
        this.tiles = engine.level.tiles;
      }
    }
    this.setSwitchStates({
      yellow: engine.yellowSwitchUnlocked,
      green: engine.greenSwitchUnlocked,
      red: engine.redSwitchUnlocked,
      pink: engine.pinkSwitchUnlocked,
      blue: engine.blueSwitchUnlocked,
    });
  }

  public getQuestionBlocks(): QuestionBlock[] {
    const blocks: QuestionBlock[] = [];
    for (let ty = 0; ty < this.height; ty++) {
      const row = this.tiles[ty];
      if (!row) continue;
      for (let tx = 0; tx < this.width; tx++) {
        const tile = row[tx];
        if (tile && (tile.type === 'question' || tile.type === 'question_empty')) {
          blocks.push(QuestionBlock.fromTile(tx, ty, tile, this.tileSize));
        }
      }
    }
    return blocks;
  }
}

export type GoombaCollisionOutcome = 'none' | 'stomped' | 'hurt_player' | 'star_defeat';

export interface GoombaUpdateResult {
  turnedAround: boolean;
  hitPipe: boolean;
  hitWall: boolean;
  hitWorldBound: boolean;
  landed: boolean;
  collidedTiles: TileHitInfo[];
}

/**
 * Classic Goomba enemy implementing horizontal patrol velocity, gravity,
 * pipe and solid tile collision reversal, Mario stomp/hurt/starman interaction,
 * and SpriteAtlas canvas rendering.
 */
export class Goomba {
  public static readonly WIDTH = 16;
  public static readonly HEIGHT = 16;
  public static readonly DEFAULT_SPEED = 0.72;
  public static readonly GRAVITY = 0.35;
  public static readonly MAX_FALL_SPEED = 6.0;
  public static readonly ANIM_INTERVAL = 10;
  public static readonly SQUASH_DURATION = 30;
  public static readonly STOMP_BOUNCE_VY = -6.0;
  public static readonly SPIN_STOMP_BOUNCE_VY = -5.4;
  public static readonly STAR_FLIP_VY = -5.0;

  public id: number;
  public readonly type = 'goomba' as const;
  public x: number;
  public y: number;
  public vx: number;
  public vy: number = 0;
  public width: number = Goomba.WIDTH;
  public height: number = Goomba.HEIGHT;
  public alive: boolean = true;
  public state: 'walk' | 'squashed' | 'flipped' = 'walk';
  public stateTimer: number = 0;
  public facing: 'left' | 'right';
  public grounded: boolean = false;
  public animFrame: number = 0;
  public animTimer: number = 0;

  constructor(
    x: number = 0,
    y: number = 0,
    initialVx: number = -Goomba.DEFAULT_SPEED,
    id: number = 0
  ) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.vx = initialVx;
    this.facing = initialVx > 0 ? 'right' : 'left';
  }

  public static isPipeTile(type: TileType): boolean {
    return (
      type === 'pipe_top_left' ||
      type === 'pipe_top_right' ||
      type === 'pipe_body_left' ||
      type === 'pipe_body_right' ||
      type === 'pipe_warp_top_left' ||
      type === 'pipe_warp_top_right' ||
      type === 'pipe_horiz_top' ||
      type === 'pipe_horiz_bottom'
    );
  }

  public getHitbox(): Rect {
    return {
      x: this.x + 1,
      y: this.y + 1,
      width: this.width - 2,
      height: this.height - 1,
    };
  }

  public isExpired(levelPixelHeight: number = 240): boolean {
    if (this.state === 'squashed') {
      return this.stateTimer >= Goomba.SQUASH_DURATION;
    }
    if (this.state === 'flipped') {
      return this.y > levelPixelHeight + 48;
    }
    return !this.alive;
  }

  public update(tileMap?: TileMap): GoombaUpdateResult {
    const result: GoombaUpdateResult = {
      turnedAround: false,
      hitPipe: false,
      hitWall: false,
      hitWorldBound: false,
      landed: false,
      collidedTiles: [],
    };

    if (this.state === 'squashed') {
      this.stateTimer++;
      return result;
    }

    if (this.state === 'flipped') {
      this.vy = Math.min(Goomba.MAX_FALL_SPEED, this.vy + Goomba.GRAVITY);
      this.x += this.vx;
      this.y += this.vy;
      this.stateTimer++;
      return result;
    }

    // Walking animation toggle every 10 frames (matching NES Goomba stride)
    this.animTimer++;
    if (this.animTimer % Goomba.ANIM_INTERVAL === 0) {
      this.animFrame = (this.animFrame + 1) % 2;
    }

    // Horizontal patrol step
    this.x += this.vx;

    if (tileMap) {
      const tileSize = tileMap.tileSize;
      const levelPixelWidth = tileMap.width * tileSize;

      // World horizontal boundary check
      if (this.x < 0) {
        this.x = 0;
        this.vx = Math.abs(this.vx) || Goomba.DEFAULT_SPEED;
        this.facing = 'right';
        result.hitWorldBound = true;
        result.turnedAround = true;
      } else if (levelPixelWidth > 0 && this.x + this.width > levelPixelWidth) {
        this.x = levelPixelWidth - this.width;
        this.vx = -(Math.abs(this.vx) || Goomba.DEFAULT_SPEED);
        this.facing = 'left';
        result.hitWorldBound = true;
        result.turnedAround = true;
      }

      // Horizontal wall and pipe collision check with exact boundary snapping
      const boxH: Rect = {
        x: this.x,
        y: this.y + 1,
        width: this.width,
        height: this.height - 3,
      };
      const tilesH = tileMap.getTilesIntersecting(boxH);
      for (const hit of tilesH) {
        if (tileMap.isSolidTile(hit.tile.type)) {
          if (this.vx > 0) {
            this.x = hit.tileX * tileSize - this.width;
          } else if (this.vx < 0) {
            this.x = (hit.tileX + 1) * tileSize;
          }
          this.vx = -this.vx;
          this.facing = this.vx > 0 ? 'right' : 'left';
          result.hitWall = true;
          result.hitPipe = Goomba.isPipeTile(hit.tile.type);
          result.turnedAround = true;
          result.collidedTiles.push(hit);
          break;
        }
      }
    }

    // Vertical gravity & ground/pipe-top collision
    this.vy = Math.min(Goomba.MAX_FALL_SPEED, this.vy + Goomba.GRAVITY);
    this.y += this.vy;
    this.grounded = false;

    if (tileMap) {
      const tileSize = tileMap.tileSize;
      const boxV: Rect = {
        x: this.x + 1,
        y: this.y,
        width: this.width - 2,
        height: this.height,
      };
      const tilesV = tileMap.getTilesIntersecting(boxV);
      for (const hit of tilesV) {
        if (tileMap.isSolidTile(hit.tile.type)) {
          if (this.vy > 0) {
            this.y = hit.tileY * tileSize - this.height;
            this.vy = 0;
            this.grounded = true;
            result.landed = true;
            result.collidedTiles.push(hit);
          } else if (this.vy < 0) {
            this.y = (hit.tileY + 1) * tileSize;
            this.vy = 0;
            result.collidedTiles.push(hit);
          }
          break;
        }
      }
    }

    return result;
  }

  public checkPlayerCollision(player: Player): GoombaCollisionOutcome {
    if (!this.alive || this.state !== 'walk') {
      return 'none';
    }

    if (
      player.state === 'dead' ||
      player.state === 'pipe_entering' ||
      player.state === 'pipe_exiting' ||
      player.state === 'pole_slide' ||
      player.state === 'castle_walk' ||
      player.state === 'castle_entered'
    ) {
      return 'none';
    }

    const marioBox = player.getHitbox();
    const goombaBox = this.getHitbox();
    const overlaps =
      marioBox.x < goombaBox.x + goombaBox.width &&
      marioBox.x + marioBox.width > goombaBox.x &&
      marioBox.y < goombaBox.y + goombaBox.height &&
      marioBox.y + marioBox.height > goombaBox.y;

    if (!overlaps) {
      return 'none';
    }

    if (player.starTimer > 0) {
      this.alive = false;
      this.state = 'flipped';
      this.vy = Goomba.STAR_FLIP_VY;
      return 'star_defeat';
    }

    const prevMarioBottom = marioBox.y + marioBox.height - player.vy;
    const isStomp = player.vy > 0 && prevMarioBottom <= this.y + (player.isSpinJumping ? 13 : 9);

    if (isStomp) {
      this.alive = false;
      this.state = 'squashed';
      this.vx = 0;
      this.vy = 0;
      this.stateTimer = 0;
      player.grounded = false;
      player.state = 'jumping';
      player.vy = player.isSpinJumping ? Goomba.SPIN_STOMP_BOUNCE_VY : Goomba.STOMP_BOUNCE_VY;
      return 'stomped';
    }

    return 'hurt_player';
  }

  public render(ctx: CanvasRenderingContext2D, cameraX: number): void {
    const screenX = Math.round(this.x - cameraX);
    if (screenX < -32 || screenX > 288) {
      return;
    }

    const atlas = SpriteAtlas.get();
    if (this.state === 'squashed') {
      ctx.drawImage(atlas.goombaSquashed, screenX, Math.round(this.y + 1));
      return;
    }

    if (this.state === 'flipped') {
      ctx.save();
      ctx.translate(screenX + this.width / 2, Math.round(this.y) + this.height / 2);
      ctx.scale(1, -1);
      ctx.drawImage(atlas.goombaWalk1, -this.width / 2, -this.height / 2);
      ctx.restore();
      return;
    }

    const frame = this.animFrame % 2 === 0 ? atlas.goombaWalk1 : atlas.goombaWalk2;
    ctx.drawImage(frame, screenX, Math.round(this.y));
  }

  public syncFromEnemy(enemy: Enemy): void {
    this.id = enemy.id;
    this.x = enemy.x;
    this.y = enemy.y;
    this.vx = enemy.vx;
    this.vy = enemy.vy;
    this.width = enemy.width;
    this.height = enemy.height;
    this.alive = enemy.alive;
    this.state =
      enemy.state === 'squashed' || enemy.state === 'flipped' ? enemy.state : 'walk';
    this.stateTimer = enemy.stateTimer;
    this.facing = enemy.facing;
    this.animFrame = enemy.animFrame;
    this.animTimer = enemy.animTimer;
  }

  public static fromEnemy(enemy: Enemy): Goomba {
    const goomba = new Goomba(enemy.x, enemy.y, enemy.vx, enemy.id);
    goomba.syncFromEnemy(enemy);
    return goomba;
  }
}

export interface QuestionBlockBumpResult {
  bumped: boolean;
  spent: boolean;
  revealedInvisible: boolean;
  spawnedItem: ItemContent;
  coinAwarded: boolean;
  depletedToEmpty: boolean;
}

export interface QuestionBlockOptions {
  type?: 'question' | 'question_empty';
  coinsLeft?: number;
  invisible?: boolean;
  tileSize?: number;
}

/**
 * Interactive Question Block (?) containing coins or power-ups when bumped
 * from below by Mario. Supports classic Mario power-dependent progression
 * (mushroom -> fireflower when already Super+), multi-coin blocks, invisible
 * hidden blocks, spring bump animation, and SpriteAtlas rendering.
 */
export class QuestionBlock {
  public static readonly WIDTH = 16;
  public static readonly HEIGHT = 16;
  public static readonly BUMP_INITIAL_VY = -4;
  public static readonly BUMP_GRAVITY = 0.8;

  public tileX: number;
  public tileY: number;
  public x: number;
  public y: number;
  public width: number;
  public height: number;
  public type: 'question' | 'question_empty';
  public content: ItemContent;
  public bumpOffset: number = 0;
  public bumpVel: number = 0;
  public coinsLeft: number;
  public invisible: boolean;

  constructor(
    tileX: number = 0,
    tileY: number = 0,
    content: ItemContent = 'coin',
    options?: QuestionBlockOptions
  ) {
    const tileSize = options?.tileSize ?? QuestionBlock.WIDTH;
    this.tileX = tileX;
    this.tileY = tileY;
    this.x = tileX * tileSize;
    this.y = tileY * tileSize;
    this.width = tileSize;
    this.height = tileSize;
    this.type = options?.type ?? (content === 'none' ? 'question_empty' : 'question');
    this.content = this.type === 'question_empty' ? 'none' : content;
    this.coinsLeft =
      options?.coinsLeft ?? (this.content === 'coin' && this.type === 'question' ? 1 : 0);
    this.invisible = Boolean(options?.invisible);
  }

  public isEmpty(): boolean {
    return this.type === 'question_empty' || this.content === 'none';
  }

  public isSolid(): boolean {
    return !this.invisible || this.bumpOffset !== 0;
  }

  public getHitbox(): Rect {
    return {
      x: this.x,
      y: this.y,
      width: this.width,
      height: this.height,
    };
  }

  /**
   * Resolves which item should emerge given Mario's current power state,
   * matching classic SMB progressive upgrade behavior for mushroom blocks.
   */
  public resolveDispensedItem(playerPower: MarioPower = 'small'): ItemContent {
    if (this.isEmpty()) {
      return 'none';
    }
    if (this.content === 'mushroom') {
      return playerPower === 'small' ? 'mushroom' : 'fireflower';
    }
    return this.content;
  }

  /**
   * Triggers a bump from below, revealing hidden blocks, starting the spring
   * bounce animation, dispensing a coin or power-up, and transitioning to
   * 'question_empty' once exhausted.
   */
  public bumpFromBelow(player?: Player): QuestionBlockBumpResult {
    if (this.bumpOffset !== 0 || this.bumpVel !== 0) {
      return {
        bumped: false,
        spent: this.isEmpty(),
        revealedInvisible: false,
        spawnedItem: 'none',
        coinAwarded: false,
        depletedToEmpty: false,
      };
    }

    if (this.isEmpty()) {
      return {
        bumped: false,
        spent: true,
        revealedInvisible: false,
        spawnedItem: 'none',
        coinAwarded: false,
        depletedToEmpty: false,
      };
    }

    const revealedInvisible = this.invisible;
    this.invisible = false;
    this.bumpOffset = 0;
    this.bumpVel = QuestionBlock.BUMP_INITIAL_VY;

    const spawnedItem = this.resolveDispensedItem(player?.power ?? 'small');
    const coinAwarded = spawnedItem === 'coin';
    let depletedToEmpty = false;

    if (this.content === 'coin' && this.coinsLeft > 1) {
      this.coinsLeft -= 1;
    } else {
      this.coinsLeft = 0;
      this.type = 'question_empty';
      this.content = 'none';
      depletedToEmpty = true;
    }

    return {
      bumped: true,
      spent: false,
      revealedInvisible,
      spawnedItem,
      coinAwarded,
      depletedToEmpty,
    };
  }

  /**
   * Checks whether an upward-moving Player bumps the bottom face of this
   * QuestionBlock, snaps Player's head beneath the block, zeroes vy, and
   * dispenses the block's contents.
   */
  public checkPlayerBumpFromBelow(player: Player): QuestionBlockBumpResult {
    const emptyResult: QuestionBlockBumpResult = {
      bumped: false,
      spent: this.isEmpty(),
      revealedInvisible: false,
      spawnedItem: 'none',
      coinAwarded: false,
      depletedToEmpty: false,
    };

    if (
      player.vy >= 0 ||
      player.state === 'dead' ||
      player.state === 'pipe_entering' ||
      player.state === 'pipe_exiting' ||
      player.state === 'pole_slide' ||
      player.state === 'castle_walk' ||
      player.state === 'castle_entered'
    ) {
      return emptyResult;
    }

    const playerBox = player.getHitbox();
    const blockBottom = this.y + this.height;
    const prevTop = playerBox.y - player.vy;
    const horizOverlap =
      playerBox.x < this.x + this.width && playerBox.x + playerBox.width > this.x;
    const hitBottomFromBelow =
      horizOverlap &&
      playerBox.y <= blockBottom &&
      prevTop >= blockBottom - 4 &&
      playerBox.y + playerBox.height > this.y;

    if (!hitBottomFromBelow) {
      return emptyResult;
    }

    player.y = blockBottom;
    player.vy = 0;
    return this.bumpFromBelow(player);
  }

  /**
   * Advances the block's vertical bump bounce animation by one frame (60 FPS).
   */
  public update(): void {
    if (this.bumpOffset !== 0 || this.bumpVel !== 0) {
      this.bumpOffset += this.bumpVel;
      this.bumpVel += QuestionBlock.BUMP_GRAVITY;
      if (this.bumpOffset >= 0) {
        this.bumpOffset = 0;
        this.bumpVel = 0;
      }
    }
  }

  public syncFromTile(tile: BlockTile): void {
    this.type = tile.type === 'question_empty' ? 'question_empty' : 'question';
    this.content = this.type === 'question_empty' ? 'none' : tile.content;
    this.bumpOffset = tile.bumpOffset;
    this.bumpVel = tile.bumpVel;
    this.coinsLeft =
      tile.coinsLeft ?? (this.content === 'coin' && this.type === 'question' ? 1 : 0);
    this.invisible = Boolean(tile.invisible);
  }

  public syncToTile(tile: BlockTile): void {
    tile.type = this.type;
    tile.content = this.content;
    tile.bumpOffset = this.bumpOffset;
    tile.bumpVel = this.bumpVel;
    tile.coinsLeft = this.coinsLeft;
    tile.invisible = this.invisible;
  }

  public toTile(): BlockTile {
    return {
      type: this.type,
      content: this.content,
      bumpOffset: this.bumpOffset,
      bumpVel: this.bumpVel,
      coinsLeft: this.coinsLeft,
      invisible: this.invisible,
    };
  }

  public static fromTile(
    tileX: number,
    tileY: number,
    tile: BlockTile,
    tileSize: number = QuestionBlock.WIDTH
  ): QuestionBlock {
    const qb = new QuestionBlock(tileX, tileY, tile.content, {
      type: tile.type === 'question_empty' ? 'question_empty' : 'question',
      coinsLeft: tile.coinsLeft,
      invisible: tile.invisible,
      tileSize,
    });
    qb.syncFromTile(tile);
    return qb;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    cameraX: number,
    animTickMs: number = Date.now()
  ): void {
    if (this.invisible && this.bumpOffset === 0) {
      return;
    }

    const screenX = Math.round(this.x - cameraX);
    if (screenX < -32 || screenX > 288) {
      return;
    }

    const atlas = SpriteAtlas.get();
    const screenY = Math.round(this.y + this.bumpOffset);
    if (this.type === 'question_empty') {
      ctx.drawImage(atlas.tileQuestionEmpty, screenX, screenY);
    } else {
      const qFrame = Math.floor((animTickMs / 150) % atlas.tileQuestionFrames.length);
      ctx.drawImage(atlas.tileQuestionFrames[qFrame], screenX, screenY);
    }
  }
}

export type KoopaVariant = 'koopa' | 'red_koopa';
export type KoopaState = 'walk' | 'shell_idle' | 'shell_moving' | 'flipped';
export type KoopaCollisionOutcome =
  | 'none'
  | 'entered_shell'
  | 'kicked_shell'
  | 'stopped_shell'
  | 'hurt_player'
  | 'star_defeat'
  | 'spin_defeat';

export interface KoopaUpdateResult {
  turnedAround: boolean;
  turnedAtLedge: boolean;
  hitPipe: boolean;
  hitWall: boolean;
  hitWorldBound: boolean;
  landed: boolean;
  wokeUp: boolean;
  collidedTiles: TileHitInfo[];
}

export interface KoopaEnemyCollisionResult {
  defeatedOther: boolean;
  turnedAround: boolean;
  bouncedBothShells: boolean;
}

/**
 * Classic Koopa Troopa (Green & Red) supporting horizontal patrol, Red Koopa
 * platform ledge reversal, retreat-into-shell stomp mechanics, sliding shell
 * physics (wall/pipe rebound, enemy sweeping combos, stomp-to-stop, kick-to-slide),
 * idle shell wake-up recovery, and SpriteAtlas rendering.
 */
export class KoopaTroopa {
  public static readonly WIDTH = 16;
  public static readonly WALK_HEIGHT = 24;
  public static readonly SHELL_HEIGHT = 16;
  public static readonly GREEN_SPEED = 0.78;
  public static readonly RED_SPEED = 1.28;
  public static readonly SHELL_SLIDE_SPEED = 4.8;
  public static readonly SHELL_STOMP_KICK_SPEED = 4.2;
  public static readonly GRAVITY = 0.35;
  public static readonly MAX_FALL_SPEED = 6.0;
  public static readonly ANIM_INTERVAL = 10;
  public static readonly SHELL_REVIVE_TIME = 330;
  public static readonly KICK_GRACE_FRAMES = 8;
  public static readonly STOMP_BOUNCE_VY = -6.0;
  public static readonly SHELL_STOP_BOUNCE_VY = -5.5;
  public static readonly SHELL_KICK_BOUNCE_VY = -5.0;
  public static readonly STAR_FLIP_VY = -5.0;

  public id: number;
  public type: KoopaVariant;
  public x: number;
  public y: number;
  public vx: number;
  public vy: number = 0;
  public width: number = KoopaTroopa.WIDTH;
  public height: number = KoopaTroopa.WALK_HEIGHT;
  public alive: boolean = true;
  public state: KoopaState = 'walk';
  public stateTimer: number = 0;
  public facing: 'left' | 'right';
  public grounded: boolean = false;
  public animFrame: number = 0;
  public animTimer: number = 0;
  public shellKillStreak: number = 0;

  constructor(
    x: number = 0,
    y: number = 0,
    variant: KoopaVariant = 'koopa',
    initialVx?: number,
    id: number = 0
  ) {
    this.id = id;
    this.type = variant;
    this.x = x;
    this.y = y;
    const defaultSpeed =
      variant === 'red_koopa' ? KoopaTroopa.RED_SPEED : KoopaTroopa.GREEN_SPEED;
    this.vx = initialVx !== undefined ? initialVx : -defaultSpeed;
    this.facing = this.vx > 0 ? 'right' : 'left';
  }

  public isShell(): boolean {
    return this.state === 'shell_idle' || this.state === 'shell_moving';
  }

  public getHitbox(): Rect {
    return {
      x: this.x + 1,
      y: this.y + 1,
      width: this.width - 2,
      height: this.height - 1,
    };
  }

  public isExpired(levelPixelHeight: number = 240): boolean {
    if (this.state === 'flipped') {
      return this.y > levelPixelHeight + 48;
    }
    return !this.alive;
  }

  public enterShell(reviveTime: number = KoopaTroopa.SHELL_REVIVE_TIME): void {
    if (this.state === 'walk') {
      this.y += KoopaTroopa.WALK_HEIGHT - KoopaTroopa.SHELL_HEIGHT;
    }
    this.state = 'shell_idle';
    this.height = KoopaTroopa.SHELL_HEIGHT;
    this.vx = 0;
    this.stateTimer = reviveTime;
    this.shellKillStreak = 0;
  }

  public stopShell(reviveTime: number = KoopaTroopa.SHELL_REVIVE_TIME): void {
    this.state = 'shell_idle';
    this.height = KoopaTroopa.SHELL_HEIGHT;
    this.vx = 0;
    this.stateTimer = reviveTime;
    this.shellKillStreak = 0;
  }

  public kickShell(
    direction: -1 | 1,
    speed: number = KoopaTroopa.SHELL_SLIDE_SPEED
  ): void {
    if (this.state === 'walk') {
      this.y += KoopaTroopa.WALK_HEIGHT - KoopaTroopa.SHELL_HEIGHT;
    }
    this.state = 'shell_moving';
    this.height = KoopaTroopa.SHELL_HEIGHT;
    this.vx = direction * Math.abs(speed);
    this.facing = direction > 0 ? 'right' : 'left';
    this.stateTimer = KoopaTroopa.KICK_GRACE_FRAMES;
    this.shellKillStreak = 0;
  }

  public update(tileMap?: TileMap, targetX?: number): KoopaUpdateResult {
    const result: KoopaUpdateResult = {
      turnedAround: false,
      turnedAtLedge: false,
      hitPipe: false,
      hitWall: false,
      hitWorldBound: false,
      landed: false,
      wokeUp: false,
      collidedTiles: [],
    };

    if (this.state === 'flipped') {
      this.vy = Math.min(KoopaTroopa.MAX_FALL_SPEED, this.vy + KoopaTroopa.GRAVITY);
      this.x += this.vx;
      this.y += this.vy;
      this.stateTimer++;
      return result;
    }

    if (this.state === 'shell_idle') {
      if (this.stateTimer > 0) {
        this.stateTimer--;
        if (this.stateTimer <= 0) {
          const speed =
            this.type === 'red_koopa'
              ? KoopaTroopa.RED_SPEED
              : KoopaTroopa.GREEN_SPEED;
          const dir: -1 | 1 =
            targetX !== undefined
              ? targetX >= this.x
                ? 1
                : -1
              : this.facing === 'right'
              ? 1
              : -1;
          this.state = 'walk';
          this.height = KoopaTroopa.WALK_HEIGHT;
          this.y -= KoopaTroopa.WALK_HEIGHT - KoopaTroopa.SHELL_HEIGHT;
          this.facing = dir > 0 ? 'right' : 'left';
          this.vx = speed * dir;
          result.wokeUp = true;
        }
      }
    } else if (this.state === 'shell_moving') {
      if (this.stateTimer > 0) {
        this.stateTimer--;
      }
    } else {
      // Walking patrol stride every 10 frames
      this.animTimer++;
      if (this.animTimer % KoopaTroopa.ANIM_INTERVAL === 0) {
        this.animFrame = (this.animFrame + 1) % 2;
      }
    }

    // Horizontal step (walk or sliding shell)
    this.x += this.vx;

    if (tileMap) {
      const tileSize = tileMap.tileSize;
      const levelPixelWidth = tileMap.width * tileSize;

      // World boundary bounce
      if (this.x < 0) {
        this.x = 0;
        if (this.vx !== 0) {
          this.vx = Math.abs(this.vx);
          this.facing = 'right';
          result.hitWorldBound = true;
          result.turnedAround = true;
        }
      } else if (levelPixelWidth > 0 && this.x + this.width > levelPixelWidth) {
        this.x = levelPixelWidth - this.width;
        if (this.vx !== 0) {
          this.vx = -Math.abs(this.vx);
          this.facing = 'left';
          result.hitWorldBound = true;
          result.turnedAround = true;
        }
      }

      // Horizontal pipe/wall collision reversal (applies to both walk and sliding shell)
      if (this.vx !== 0) {
        const boxH: Rect = {
          x: this.x,
          y: this.y + 1,
          width: this.width,
          height: this.height - 3,
        };
        const tilesH = tileMap.getTilesIntersecting(boxH);
        for (const hit of tilesH) {
          if (tileMap.isSolidTile(hit.tile.type)) {
            if (this.vx > 0) {
              this.x = hit.tileX * tileSize - this.width;
            } else if (this.vx < 0) {
              this.x = (hit.tileX + 1) * tileSize;
            }
            this.vx = -this.vx;
            this.facing = this.vx > 0 ? 'right' : 'left';
            result.hitWall = true;
            result.hitPipe = Goomba.isPipeTile(hit.tile.type);
            result.turnedAround = true;
            result.collidedTiles.push(hit);
            break;
          }
        }
      }
    }

    // Vertical gravity & ground collision
    this.vy = Math.min(KoopaTroopa.MAX_FALL_SPEED, this.vy + KoopaTroopa.GRAVITY);
    this.y += this.vy;
    this.grounded = false;

    if (tileMap) {
      const tileSize = tileMap.tileSize;
      const boxV: Rect = {
        x: this.x + 1,
        y: this.y,
        width: this.width - 2,
        height: this.height,
      };
      const tilesV = tileMap.getTilesIntersecting(boxV);
      for (const hit of tilesV) {
        if (tileMap.isSolidTile(hit.tile.type)) {
          if (this.vy > 0) {
            this.y = hit.tileY * tileSize - this.height;
            this.vy = 0;
            this.grounded = true;
            result.landed = true;
            result.collidedTiles.push(hit);
          } else if (this.vy < 0) {
            this.y = (hit.tileY + 1) * tileSize;
            this.vy = 0;
            result.collidedTiles.push(hit);
          }
          break;
        }
      }

      // Red Koopa smart ledge-turn AI while walking on solid ground
      if (this.type === 'red_koopa' && this.state === 'walk' && this.grounded && this.vx !== 0) {
        const probeX = this.vx > 0 ? this.x + this.width + 2 : this.x - 2;
        const probeTX = Math.floor(probeX / tileSize);
        const footTY = Math.floor((this.y + this.height + 2) / tileSize);
        if (
          probeTX >= 0 &&
          probeTX < tileMap.width &&
          footTY >= 0 &&
          footTY < tileMap.height
        ) {
          const groundAhead = tileMap.getTileAt(probeTX, footTY);
          if (!groundAhead || !tileMap.isSolidTile(groundAhead.type)) {
            this.vx = -this.vx;
            this.facing = this.vx > 0 ? 'right' : 'left';
            result.turnedAtLedge = true;
            result.turnedAround = true;
          }
        }
      }
    }

    return result;
  }

  public checkPlayerCollision(player: Player): KoopaCollisionOutcome {
    if (!this.alive || this.state === 'flipped') {
      return 'none';
    }

    if (
      player.state === 'dead' ||
      player.state === 'pipe_entering' ||
      player.state === 'pipe_exiting' ||
      player.state === 'pole_slide' ||
      player.state === 'castle_walk' ||
      player.state === 'castle_entered'
    ) {
      return 'none';
    }

    const marioBox = player.getHitbox();
    const koopaBox = this.getHitbox();
    const overlaps =
      marioBox.x < koopaBox.x + koopaBox.width &&
      marioBox.x + marioBox.width > koopaBox.x &&
      marioBox.y < koopaBox.y + koopaBox.height &&
      marioBox.y + marioBox.height > koopaBox.y;

    if (!overlaps) {
      return 'none';
    }

    if (player.starTimer > 0) {
      this.alive = false;
      this.state = 'flipped';
      this.vy = KoopaTroopa.STAR_FLIP_VY;
      return 'star_defeat';
    }

    const prevMarioBottom = marioBox.y + marioBox.height - player.vy;
    const isShell = this.isShell();
    const isStomp =
      player.vy > 0 &&
      prevMarioBottom <= this.y + (isShell ? 12 : player.isSpinJumping ? 13 : 9);

    if (this.state === 'shell_moving' && this.stateTimer > 0 && !isStomp) {
      return 'none';
    }

    if (isStomp) {
      if (player.isSpinJumping) {
        this.alive = false;
        this.state = 'flipped';
        this.vx = 0;
        this.vy = -4.2;
        player.grounded = false;
        player.state = 'jumping';
        player.vy = Goomba.SPIN_STOMP_BOUNCE_VY;
        return 'spin_defeat';
      }

      if (this.state === 'walk') {
        this.enterShell();
        player.grounded = false;
        player.state = 'jumping';
        player.y = Math.min(player.y, this.y - player.getHeight());
        player.vy = KoopaTroopa.STOMP_BOUNCE_VY;
        return 'entered_shell';
      }

      if (this.state === 'shell_moving') {
        this.stopShell();
        player.grounded = false;
        player.state = 'jumping';
        player.y = Math.min(player.y, this.y - player.getHeight());
        player.vy = KoopaTroopa.SHELL_STOP_BOUNCE_VY;
        return 'stopped_shell';
      }

      // Stationary shell stomped from above -> kick sliding shell
      const dir: -1 | 1 = player.x + 7 < this.x + 8 ? 1 : -1;
      this.kickShell(dir, KoopaTroopa.SHELL_STOMP_KICK_SPEED);
      player.grounded = false;
      player.state = 'jumping';
      player.y = Math.min(player.y, this.y - player.getHeight());
      player.vy = KoopaTroopa.SHELL_KICK_BOUNCE_VY;
      return 'kicked_shell';
    }

    // Side contact
    if (this.state === 'shell_idle') {
      const dir: -1 | 1 = player.x < this.x ? 1 : -1;
      this.kickShell(dir, KoopaTroopa.SHELL_SLIDE_SPEED);
      return 'kicked_shell';
    }

    return 'hurt_player';
  }

  /**
   * Resolves shell-sweep or walking patrol collision against another enemy.
   */
  public checkEnemyCollision(other: KoopaTroopa | Goomba): KoopaEnemyCollisionResult {
    const result: KoopaEnemyCollisionResult = {
      defeatedOther: false,
      turnedAround: false,
      bouncedBothShells: false,
    };

    if (!this.alive || !other.alive || other === this) {
      return result;
    }

    const overlaps =
      this.x < other.x + other.width &&
      this.x + this.width > other.x &&
      this.y < other.y + other.height &&
      this.y + this.height > other.y;

    if (!overlaps) {
      return result;
    }

    if (this.state === 'shell_moving') {
      const otherWasMovingShell = other.state === 'shell_moving';
      other.alive = false;
      other.state = 'flipped';
      other.vy = -5;
      this.shellKillStreak++;
      result.defeatedOther = true;
      if (otherWasMovingShell) {
        this.alive = false;
        this.state = 'flipped';
        this.vy = -5;
        result.bouncedBothShells = true;
      }
      return result;
    }

    if (
      this.state === 'walk' &&
      (other.state === 'walk' || other.state === 'shell_idle')
    ) {
      const overlapX =
        Math.min(this.x + this.width, other.x + other.width) -
        Math.max(this.x, other.x);
      const overlapY =
        Math.min(this.y + this.height, other.y + other.height) -
        Math.max(this.y, other.y);
      if (overlapX > 0 && overlapY > 2) {
        const thisCenter = this.x + this.width / 2;
        const otherCenter = other.x + other.width / 2;
        const thisLeft = thisCenter <= otherCenter;
        if (other.state === 'walk') {
          const halfPush = overlapX / 2;
          this.x += thisLeft ? -halfPush : halfPush;
          other.x += thisLeft ? halfPush : -halfPush;
          this.vx = thisLeft ? -Math.abs(this.vx) : Math.abs(this.vx);
          this.facing = this.vx > 0 ? 'right' : 'left';
          other.vx = thisLeft ? Math.abs(other.vx) : -Math.abs(other.vx);
          other.facing = other.vx > 0 ? 'right' : 'left';
        } else {
          this.x = thisLeft ? other.x - this.width : other.x + other.width;
          this.vx = thisLeft ? -Math.abs(this.vx) : Math.abs(this.vx);
          this.facing = this.vx > 0 ? 'right' : 'left';
        }
        result.turnedAround = true;
      }
    }

    return result;
  }

  public render(ctx: CanvasRenderingContext2D, cameraX: number): void {
    const screenX = Math.round(this.x - cameraX);
    if (screenX < -32 || screenX > 288) {
      return;
    }

    const atlas = SpriteAtlas.get();
    const isRed = this.type === 'red_koopa';

    if (this.state === 'flipped') {
      ctx.save();
      ctx.translate(
        screenX + this.width / 2,
        Math.round(this.y) + this.height / 2
      );
      ctx.scale(1, -1);
      const sprite = isRed ? atlas.redKoopaShell : atlas.koopaShell;
      ctx.drawImage(sprite, -this.width / 2, -sprite.height / 2);
      ctx.restore();
      return;
    }

    if (this.state === 'shell_idle' || this.state === 'shell_moving') {
      const shakeX =
        this.state === 'shell_idle' &&
        this.stateTimer > 0 &&
        this.stateTimer < 60 &&
        Math.floor(this.stateTimer / 3) % 2 === 0
          ? 1
          : 0;
      const shellSprite = isRed ? atlas.redKoopaShell : atlas.koopaShell;
      ctx.drawImage(shellSprite, screenX + shakeX, Math.round(this.y + 2));
      return;
    }

    const walkSprite = isRed
      ? this.animFrame % 2 === 0
        ? atlas.redKoopaWalk1
        : atlas.redKoopaWalk2
      : this.animFrame % 2 === 0
      ? atlas.koopaWalk1
      : atlas.koopaWalk2;

    if (this.facing === 'right') {
      ctx.save();
      ctx.translate(screenX + this.width, Math.round(this.y));
      ctx.scale(-1, 1);
      ctx.drawImage(walkSprite, 0, 0);
      ctx.restore();
    } else {
      ctx.drawImage(walkSprite, screenX, Math.round(this.y));
    }
  }

  public syncFromEnemy(enemy: Enemy): void {
    this.id = enemy.id;
    this.type = enemy.type === 'red_koopa' ? 'red_koopa' : 'koopa';
    this.x = enemy.x;
    this.y = enemy.y;
    this.vx = enemy.vx;
    this.vy = enemy.vy;
    this.width = enemy.width;
    this.height = enemy.height;
    this.alive = enemy.alive;
    this.state =
      enemy.state === 'shell_idle' ||
      enemy.state === 'shell_moving' ||
      enemy.state === 'flipped'
        ? enemy.state
        : 'walk';
    this.stateTimer = enemy.stateTimer;
    this.facing = enemy.facing;
    this.animFrame = enemy.animFrame;
    this.animTimer = enemy.animTimer;
    this.shellKillStreak = enemy.shellKillStreak ?? 0;
  }

  public toEnemy(): Enemy {
    return {
      id: this.id,
      type: this.type,
      x: this.x,
      y: this.y,
      vx: this.vx,
      vy: this.vy,
      width: this.width,
      height: this.height,
      alive: this.alive,
      state: this.state,
      stateTimer: this.stateTimer,
      facing: this.facing,
      animFrame: this.animFrame,
      animTimer: this.animTimer,
      shellKillStreak: this.shellKillStreak,
    };
  }

  public static fromEnemy(enemy: Enemy): KoopaTroopa {
    const koopa = new KoopaTroopa(
      enemy.x,
      enemy.y,
      enemy.type === 'red_koopa' ? 'red_koopa' : 'koopa',
      enemy.vx,
      enemy.id
    );
    koopa.syncFromEnemy(enemy);
    return koopa;
  }
}

export type PiranhaPhase = 'hidden' | 'emerging' | 'retracting' | 'flipped';
export type PiranhaCollisionOutcome = 'none' | 'hurt_player' | 'star_defeat' | 'spin_bounce';

export interface PiranhaUpdateResult {
  phase: PiranhaPhase;
  protrudingHeight: number;
  isExposed: boolean;
  blockedByProximity: boolean;
}

/**
 * Classic Piranha Plant emerging vertically from green pipe obstacles on a
 * timed interval (60-frame rise window within a 180-frame cycle), pausing
 * inside the pipe when Mario stands nearby, clipping below the pipe rim when
 * rendered, and only damaging Mario once sufficiently exposed above the pipe.
 */
export class PiranhaPlant {
  public static readonly WIDTH = 16;
  public static readonly HEIGHT = 16;
  public static readonly HITBOX_WIDTH = 14;
  public static readonly MAX_RISE_HEIGHT = 24;
  public static readonly VERTICAL_SPEED = 0.5;
  public static readonly CYCLE_DURATION = 180;
  public static readonly EMERGE_WINDOW = 60;
  public static readonly SAFE_PROTRUDE_THRESHOLD = 6;
  public static readonly RENDER_PROTRUDE_THRESHOLD = 2;
  public static readonly PROXIMITY_THRESHOLD = 28;
  public static readonly ANIM_INTERVAL = 8;
  public static readonly GRAVITY = 0.35;
  public static readonly MAX_FALL_SPEED = 6.0;
  public static readonly STAR_FLIP_VY = -5.0;

  public id: number;
  public readonly type = 'piranha' as const;
  public x: number;
  public y: number;
  public pipeOriginY: number;
  public vx: number = 0;
  public vy: number = 0;
  public width: number = PiranhaPlant.WIDTH;
  public height: number = PiranhaPlant.HEIGHT;
  public alive: boolean = true;
  public state: 'walk' | 'flipped' = 'walk';
  public phase: PiranhaPhase = 'hidden';
  public stateTimer: number;
  public facing: 'left' | 'right' = 'left';
  public animFrame: number = 0;
  public animTimer: number = 0;

  constructor(
    x: number = 0,
    pipeOriginY: number = 0,
    id: number = 0,
    initialStateTimer: number = 0
  ) {
    this.id = id;
    this.x = x;
    this.y = pipeOriginY;
    this.pipeOriginY = pipeOriginY;
    this.stateTimer = initialStateTimer;
  }

  public getProtrudingHeight(): number {
    return Math.max(0, this.pipeOriginY - this.y);
  }

  public isExposed(): boolean {
    return (
      this.alive &&
      this.state !== 'flipped' &&
      this.y < this.pipeOriginY - PiranhaPlant.SAFE_PROTRUDE_THRESHOLD
    );
  }

  public isVisibleAbovePipe(): boolean {
    if (this.state === 'flipped') {
      return true;
    }
    return this.y < this.pipeOriginY - PiranhaPlant.RENDER_PROTRUDE_THRESHOLD;
  }

  public isPlayerNearby(player?: Player): boolean {
    if (!player) {
      return false;
    }
    const marioCenter = player.x + 7;
    return Math.abs(marioCenter - this.x) < PiranhaPlant.PROXIMITY_THRESHOLD;
  }

  public getHitbox(): Rect | null {
    if (!this.isExposed()) {
      return null;
    }
    const protrudingHeight = Math.max(4, this.pipeOriginY - this.y);
    return {
      x: this.x - 7,
      y: this.y,
      width: PiranhaPlant.HITBOX_WIDTH,
      height: protrudingHeight,
    };
  }

  public isExpired(levelPixelHeight: number = 240): boolean {
    if (this.state === 'flipped') {
      return this.y > levelPixelHeight + 48;
    }
    return !this.alive;
  }

  public update(player?: Player): PiranhaUpdateResult {
    if (!this.alive || this.state === 'flipped') {
      if (this.state === 'flipped') {
        this.vy = Math.min(
          PiranhaPlant.MAX_FALL_SPEED,
          this.vy + PiranhaPlant.GRAVITY
        );
        this.x += this.vx;
        this.y += this.vy;
        this.stateTimer++;
      }
      this.phase = 'flipped';
      return {
        phase: 'flipped',
        protrudingHeight: 0,
        isExposed: false,
        blockedByProximity: false,
      };
    }

    // Chomp jaw animation every 8 frames
    this.animTimer++;
    if (this.animTimer % PiranhaPlant.ANIM_INTERVAL === 0) {
      this.animFrame = (this.animFrame + 1) % 2;
    }

    const blockedByProximity = this.isPlayerNearby(player);

    // Timed pipe emergence/retraction cycle (0..59 rise if player not standing near pipe, 60..179 retract)
    this.stateTimer++;
    const cycle = this.stateTimer % PiranhaPlant.CYCLE_DURATION;
    if (cycle < PiranhaPlant.EMERGE_WINDOW && !blockedByProximity) {
      this.y = Math.max(
        this.pipeOriginY - PiranhaPlant.MAX_RISE_HEIGHT,
        this.y - PiranhaPlant.VERTICAL_SPEED
      );
      this.phase = 'emerging';
    } else {
      this.y = Math.min(this.pipeOriginY, this.y + PiranhaPlant.VERTICAL_SPEED);
      this.phase = this.y >= this.pipeOriginY ? 'hidden' : 'retracting';
    }

    return {
      phase: this.phase,
      protrudingHeight: this.getProtrudingHeight(),
      isExposed: this.isExposed(),
      blockedByProximity,
    };
  }

  public checkPlayerCollision(player: Player): PiranhaCollisionOutcome {
    if (!this.alive || this.state === 'flipped') {
      return 'none';
    }

    if (
      player.state === 'dead' ||
      player.state === 'pipe_entering' ||
      player.state === 'pipe_exiting' ||
      player.state === 'pole_slide' ||
      player.state === 'castle_walk' ||
      player.state === 'castle_entered'
    ) {
      return 'none';
    }

    const piranhaBox = this.getHitbox();
    if (!piranhaBox) {
      return 'none';
    }

    const marioBox = player.getHitbox();
    const overlaps =
      marioBox.x < piranhaBox.x + piranhaBox.width &&
      marioBox.x + marioBox.width > piranhaBox.x &&
      marioBox.y < piranhaBox.y + piranhaBox.height &&
      marioBox.y + marioBox.height > piranhaBox.y;

    if (!overlaps) {
      return 'none';
    }

    if (player.starTimer > 0) {
      this.alive = false;
      this.state = 'flipped';
      this.phase = 'flipped';
      this.vy = PiranhaPlant.STAR_FLIP_VY;
      return 'star_defeat';
    }

    const prevMarioBottom = marioBox.y + marioBox.height - player.vy;
    const isSpinBounce =
      player.isSpinJumping &&
      player.vy >= -0.6 &&
      prevMarioBottom <= this.y + 13;

    if (isSpinBounce) {
      player.y = Math.min(player.y, this.y - player.getHeight());
      player.grounded = false;
      player.state = 'jumping';
      player.vy = Goomba.SPIN_STOMP_BOUNCE_VY;
      return 'spin_bounce';
    }

    return 'hurt_player';
  }

  public render(ctx: CanvasRenderingContext2D, cameraX: number): void {
    if (!this.isVisibleAbovePipe()) {
      return;
    }

    const ex = Math.round(this.x - cameraX);
    if (ex < -32 || ex > 288) {
      return;
    }

    const atlas = SpriteAtlas.get();
    const frame = this.animFrame % 2 === 0 ? atlas.piranha1 : atlas.piranha2;

    if (this.state === 'flipped') {
      ctx.save();
      ctx.translate(ex + 4, Math.round(this.y) + this.height / 2);
      ctx.scale(1, -1);
      ctx.drawImage(frame, -this.width / 2, -this.height / 2);
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(ex - 8, 0, 32, this.pipeOriginY);
    ctx.clip();
    ctx.drawImage(frame, ex - 4, Math.round(this.y));
    ctx.restore();
  }

  public syncFromEnemy(enemy: Enemy): void {
    this.id = enemy.id;
    this.x = enemy.x;
    this.y = enemy.y;
    this.pipeOriginY = enemy.pipeOriginY ?? enemy.y;
    this.vx = enemy.vx;
    this.vy = enemy.vy;
    this.width = enemy.width;
    this.height = enemy.height;
    this.alive = enemy.alive;
    this.state = enemy.state === 'flipped' ? 'flipped' : 'walk';
    this.stateTimer = enemy.stateTimer;
    this.facing = enemy.facing;
    this.animFrame = enemy.animFrame;
    this.animTimer = enemy.animTimer;
    if (this.state === 'flipped') {
      this.phase = 'flipped';
    } else if (this.y >= this.pipeOriginY) {
      this.phase = 'hidden';
    } else if (this.stateTimer % PiranhaPlant.CYCLE_DURATION < PiranhaPlant.EMERGE_WINDOW) {
      this.phase = 'emerging';
    } else {
      this.phase = 'retracting';
    }
  }

  public toEnemy(): Enemy {
    return {
      id: this.id,
      type: 'piranha',
      x: this.x,
      y: this.y,
      vx: this.vx,
      vy: this.vy,
      width: this.width,
      height: this.height,
      alive: this.alive,
      state: this.state,
      stateTimer: this.stateTimer,
      facing: this.facing,
      animFrame: this.animFrame,
      animTimer: this.animTimer,
      pipeOriginY: this.pipeOriginY,
    };
  }

  public static fromEnemy(enemy: Enemy): PiranhaPlant {
    const piranha = new PiranhaPlant(
      enemy.x,
      enemy.pipeOriginY ?? enemy.y,
      enemy.id,
      enemy.stateTimer
    );
    piranha.syncFromEnemy(enemy);
    return piranha;
  }

  /**
   * Scans a green pipe column in a TileMap and constructs a PiranhaPlant
   * anchored at the top rim of that pipe, or null if no pipe top exists.
   */
  public static fromPipeTile(
    tileMap: TileMap,
    pipeLeftTileX: number,
    id: number = 0
  ): PiranhaPlant | null {
    for (let ty = 0; ty < tileMap.height; ty++) {
      const tile = tileMap.getTileAt(pipeLeftTileX, ty);
      if (
        tile &&
        (tile.type === 'pipe_top_left' || tile.type === 'pipe_warp_top_left')
      ) {
        const plantX = pipeLeftTileX * tileMap.tileSize + 8;
        const pipeOriginY = ty * tileMap.tileSize;
        return new PiranhaPlant(plantX, pipeOriginY, id);
      }
    }
    return null;
  }
}

export const GameCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const playerRef = useRef<Player>(new Player());
  const tileMapRef = useRef<TileMap>(new TileMap());
  const goombasRef = useRef<Goomba[]>([]);
  const koopaTroopasRef = useRef<KoopaTroopa[]>([]);
  const piranhaPlantsRef = useRef<PiranhaPlant[]>([]);
  const questionBlocksRef = useRef<QuestionBlock[]>([]);
  const animFrameRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(performance.now());
  const cheatBufferRef = useRef<string>('');

  // UI state for reactive updates
  const [stats, setStats] = useState<GameStats>({
    score: 0,
    coins: 0,
    world: '1-1',
    time: 400,
    lives: 3,
    highScore: getTopScore(),
    isNewHighScore: false,
  });

  const [isPaused, setIsPaused] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [lastSavedRank, setLastSavedRank] = useState<number | null>(null);
  const [marioPower, setMarioPower] = useState<MarioPower>('small');
  const [isStageClear, setIsStageClear] = useState(false);
  const [isKeyholeTransition, setIsKeyholeTransition] = useState(false);
  const [waitingForPlayersFinish, setWaitingForPlayersFinish] = useState(false);
  const [waitingPlayersNames, setWaitingPlayersNames] = useState<string[]>([]);
  const [stageArrivalNotice, setStageArrivalNotice] = useState('');
  const [allPlayersClearedReady, setAllPlayersClearedReady] = useState(false);
  const [localStageCleared, setLocalStageCleared] = useState(false);
  const [isCampaignVictory, setIsCampaignVictory] = useState(false);
  const [isEndingCreditsActive, setIsEndingCreditsActive] = useState(false);
  const [isMultiplayerMatchOver, setIsMultiplayerMatchOver] = useState(false);
  const [multiplayerMatchResult, setMultiplayerMatchResult] = useState<MultiplayerMatchResult | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const soundTestDirtyRef = useRef(false);
  const prevSettingsOpenRef = useRef(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [isCheatMenuOpen, setIsCheatMenuOpen] = useState(false);
  const [isCheatActive, setIsCheatActive] = useState(false);
  const [isDebugMode, setIsDebugMode] = useState(false);
  const [isDebugPlacementActive, setIsDebugPlacementActive] = useState(false);
  const [debugCoords, setDebugCoords] = useState<{ x: number; y: number }>({ x: 40, y: 192 });
  const [debugSelectedLabel, setDebugSelectedLabel] = useState('MOEDA');
  const [isIllegalInstructionBug, setIsIllegalInstructionBug] = useState(false);
  const [cheatToast, setCheatToast] = useState('');
  const [splashCheatInput, setSplashCheatInput] = useState('');
  const [hasStarted, setHasStarted] = useState(false);
  const [isCommercialOpen, setIsCommercialOpen] = useState(true);
  const [ageSettings, setAgeSettings] = useState<AgeRatingSettings>(() => getAgeRatingSettings());
  const isFamilySafeMode = isFamilySafeModeEnabled(ageSettings);
  const [isAgeGateOpen, setIsAgeGateOpen] = useState(false);
  const [isEasyModeSuggestionOpen, setIsEasyModeSuggestionOpen] = useState(false);
  const [pendingStartAction, setPendingStartAction] = useState<
    null | 'classic' | 'singleplayer' | 'smw' | 'world_online' | 'community'
  >(null);
  const [activeCommercial] = useState<WazzimaCommercial>(() => {
    try {
      const lastId = localStorage.getItem(LAST_COMMERCIAL_STORAGE_KEY);
      return getNextCommercialInRotation(lastId);
    } catch {
      return getNextCommercialInRotation(null);
    }
  });
  const [crtFilter, setCrtFilter] = useState(true);

  useEffect(() => {
    try {
      if (canPersistOptionalLocalData()) {
        localStorage.setItem(LAST_COMMERCIAL_STORAGE_KEY, activeCommercial.id);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [activeCommercial.id]);

  // Suspende completamente som e música do jogo enquanto o comercial estiver ativo
  useEffect(() => {
    const sound = SoundEngine.get();
    sound.setCommercialSuspended(isCommercialOpen);
    setSoundStatus(sound.getStatus());
    return () => {
      sound.setCommercialSuspended(false);
    };
  }, [isCommercialOpen]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const wasNativeFullscreenRef = useRef(false);
  const [isMobileDevice, setIsMobileDevice] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const isTvUa = isSmartTvUserAgent();
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      (!isTvUa && (navigator.maxTouchPoints > 0 || window.innerWidth < 768))
    );
  });
  const [smartTvMode, setSmartTvMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('smb_smart_tv_mode');
      if (saved !== null) return saved === 'true';
    } catch {
      // ignore
    }
    return isSmartTvUserAgent();
  });
  const [smartTvJumpWithUp, setSmartTvJumpWithUp] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('smb_smart_tv_jump_up');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });
  const [smartTvAutoRun, setSmartTvAutoRun] = useState<boolean>(() => {
    try {
      return localStorage.getItem('smb_smart_tv_autorun') === 'true';
    } catch {
      return false;
    }
  });
  const manualRunHeldRef = useRef(false);
  const smartTvExplicitOffRef = useRef<boolean>((() => {
    try {
      return localStorage.getItem('smb_smart_tv_mode') === 'false';
    } catch {
      return false;
    }
  })());
  const jumpKeyDownAtRef = useRef<number>(0);
  const jumpReleaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spinKeyDownAtRef = useRef<number>(0);
  const spinReleaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerJumpReleaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tvRemoteJumpUsedRef = useRef<boolean>(false);
  const lastKeyDownSignatureRef = useRef<{ sig: string; at: number } | null>(null);
  const splashOverlayRef = useRef<HTMLDivElement | null>(null);
  const pauseOverlayRef = useRef<HTMLDivElement | null>(null);
  const gameOverOverlayRef = useRef<HTMLDivElement | null>(null);
  const victoryOverlayRef = useRef<HTMLDivElement | null>(null);
  const multiplayerOverOverlayRef = useRef<HTMLDivElement | null>(null);
  const [touchOverlayOnCanvas, setTouchOverlayOnCanvas] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('smb_touch_overlay_mode');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });
  const [difficulty, setDifficulty] = useState<GameDifficulty>('normal');
  const [resolutionScale, setResolutionScale] = useState<ResolutionScale>('fit');
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(() => {
    try {
      const saved = localStorage.getItem('smb_graphics_quality');
      if (saved === 'classic' || saved === 'hd' || saved === 'ultrahd') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'hd';
  });
  const [sharpHdContours, setSharpHdContours] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('smb_sharp_hd_contours');
      if (saved === '0' || saved === 'false') return false;
    } catch {
      // ignore storage errors
    }
    return true;
  });
  const [localCoopEnabled, setLocalCoopEnabled] = useState<boolean>(false);
  const [viewportDpr, setViewportDpr] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    return Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  });
  const [extensionsState, setExtensionsState] = useState<GameExtensionsLoadResult>(() =>
    createInitialGameExtensionsState()
  );
  const [isExtensionsWarningDismissed, setIsExtensionsWarningDismissed] = useState(false);
  const [isExtensionsModalOpen, setIsExtensionsModalOpen] = useState(false);
  const [isExtensionsReloading, setIsExtensionsReloading] = useState(false);
  const [isBureaucratAdminOpen, setIsBureaucratAdminOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.location.hash === '#bureaucrat-admin' ||
      new URLSearchParams(window.location.search).get('admin') === 'bureaucrat'
    );
  });
  const [bureaucratAdminInitialSection, setBureaucratAdminInitialSection] =
    useState<BureaucratAdminSection>('overview');
  const [antiCheatBotConfig, setAntiCheatBotConfig] = useState<AntiCheatBotConfig>(
    () => ({ ...DEFAULT_ANTI_CHEAT_BOT_CONFIG })
  );
  const antiCheatBotConfigRef = useRef<AntiCheatBotConfig>(antiCheatBotConfig);
  const [lastPatrolResult, setLastPatrolResult] = useState<PatrolSweepResult | null>(null);
  const [ownModerationStatus, setOwnModerationStatus] =
    useState<UserModerationRecord | null>(null);
  const effectiveGraphicsQuality: GraphicsQuality = isExtensionEnabled(
    extensionsState.states,
    'hd_ultrahd_render'
  )
    ? graphicsQuality
    : 'classic';
  const graphicsBackingScale = GameEngine.getGraphicsQualityScale(effectiveGraphicsQuality);
  const dprBoostFactor =
    effectiveGraphicsQuality === 'classic'
      ? 1
      : effectiveGraphicsQuality === 'ultrahd'
      ? viewportDpr >= 2
        ? 2
        : viewportDpr > 1.1
        ? 1.75
        : 1.5
      : viewportDpr >= 2
      ? 2
      : viewportDpr > 1.1
      ? 1.75
      : 1.75;
  const effectiveCanvasScale =
    effectiveGraphicsQuality === 'classic'
      ? 1
      : Math.min(16, graphicsBackingScale * dprBoostFactor);
  const canvasBackingWidth = Math.round(GameEngine.NES_WIDTH * effectiveCanvasScale);
  const canvasBackingHeight = Math.round(GameEngine.NES_HEIGHT * effectiveCanvasScale);
  const [isMultiplayerOpen, setIsMultiplayerOpen] = useState(false);
  const [isLevelEditorOpen, setIsLevelEditorOpen] = useState(false);
  const [isMapSandboxOpen, setIsMapSandboxOpen] = useState(false);
  const [isCommunityOpen, setIsCommunityOpen] = useState(false);
  const [activeCommunityLevel, setActiveCommunityLevel] = useState<CommunityLevelRecord | null>(null);
  const [isUpdatesOpen, setIsUpdatesOpen] = useState(false);
  const [updatesFilter, setUpdatesFilter] = useState<UpdatesModalFilter>('all');
  const [isLegalModalOpen, setIsLegalModalOpen] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalModalTab>('rules');
  const [legalConsentStatus, setLegalConsentStatus] = useState<LegalConsentStatus>(
    () => getLegalPrivacyPreferences().consentStatus
  );
  const [isAchievementsOpen, setIsAchievementsOpen] = useState(false);
  const [isLiveTranslatorOpen, setIsLiveTranslatorOpen] = useState(false);
  const { languageCode, languageMeta, supportedLanguages, setLanguageCode, isTranslating } = useUiTranslation();
  const [achievements, setAchievements] = useState<AchievementProgressView[]>(() =>
    new AchievementManager().getViews()
  );
  const [achievementsSummary, setAchievementsSummary] = useState(() =>
    new AchievementManager().getSummary()
  );
  const [achievementToast, setAchievementToast] = useState<AchievementUnlockEvent | null>(null);
  const achievementToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isSmwMapOpen, setIsSmwMapOpen] = useState(false);

  useEffect(() => {
    if (prevSettingsOpenRef.current && !isSettingsOpen && soundTestDirtyRef.current) {
      soundTestDirtyRef.current = false;
      if (hasStarted && engineRef.current?.isGameStarted && !isSmwMapOpen) {
        engineRef.current.restoreLevelMusicAfterSoundTest();
      } else {
        SoundEngine.get().stopSoundTest();
      }
      setSoundStatus(SoundEngine.get().getStatus());
    }
    prevSettingsOpenRef.current = isSettingsOpen;
  }, [isSettingsOpen, hasStarted, isSmwMapOpen]);
  const [isSmwModeActive, setIsSmwModeActive] = useState(false);
  const [smwProgress, setSmwProgress] = useState<SmwBetaProgress>(() => loadSmwBetaProgress());
  const [smwJustClearedNodeId, setSmwJustClearedNodeId] = useState<string | null>(null);
  const [smwSaveSlots, setSmwSaveSlots] = useState<(SmwSaveSlotData | null)[]>(() => loadSmwSaveSlots());
  const [smwCastleSaveTitle, setSmwCastleSaveTitle] = useState<string | null>(null);
  const [smwOpenLoadSignal, setSmwOpenLoadSignal] = useState(0);
  const lastSmwSaveSlotIndexRef = useRef<number | null>(null);
  const handleResetSmwToLastSavedPointRef = useRef<
    (options?: { keepEasyDifficulty?: boolean }) => void
  >(() => {});
  const [customLevels, setCustomLevels] = useState<LevelData[]>([]);
  const [activeCustomLevelId, setActiveCustomLevelId] = useState<string | null>(null);
  const [customCampaignIds, setCustomCampaignIds] = useState<string[]>([]);
  const [editorImmortality, setEditorImmortality] = useState(false);
  const [isCustomLevelActive, setIsCustomLevelActive] = useState(false);
  const [worldMapConfig, setWorldMapConfig] = useState<SmwWorldMapJson>(() => getDefaultWorldMapJson());
  const [isCustomWorldMapLoaded, setIsCustomWorldMapLoaded] = useState(false);
  const worldMapConfigRef = useRef<SmwWorldMapJson>(worldMapConfig);
  const customLevelsRef = useRef<LevelData[]>(customLevels);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isBureaucrat, setIsBureaucrat] = useState(false);
  const [isWorldOnlineMode, setIsWorldOnlineMode] = useState(false);
  const isWorldOnlineModeRef = useRef(false);
  const [isWorldOnlineLoading, setIsWorldOnlineLoading] = useState(false);
  const [worldOnlineMissingWorlds, setWorldOnlineMissingWorlds] = useState<
    { worldKey: string; suggestedFilename: string; label: string }[]
  >([]);
  const [worldOnlineMissingPrompt, setWorldOnlineMissingPrompt] =
    useState<WorldOnlineMissingPromptState | null>(null);
  const worldOnlineMissingFileInputRef = useRef<HTMLInputElement | null>(null);
  const offlineWorldMapBackupRef = useRef<{
    worldMapConfig: SmwWorldMapJson;
    isCustomWorldMapLoaded: boolean;
  } | null>(null);
  const activeWorldOnlineStageRef = useRef<{
    nodeId?: string;
    mapKey: string;
    title: string;
    ownerWorldName?: string;
    bossName?: string;
    isFinalCastle?: boolean;
  } | null>(null);
  const handleEnterSmwStageRef = useRef<(nodeId: string) => void>(() => {});
  const [multiplayerStatus, setMultiplayerStatus] = useState(() => multiplayerClient.getStatus());
  const [multiplayerNotice, setMultiplayerNotice] = useState<MultiplayerLogoffEvent | null>(null);

  useEffect(() => {
    const unsubAuth = subscribeAuth((user) => {
      setAuthUser(user);
      if (!user) {
        setIsBureaucrat(false);
        return;
      }
      void checkIsBureaucrat()
        .then(ok => setIsBureaucrat(ok))
        .catch(() => setIsBureaucrat(false));
    });
    return () => unsubAuth();
  }, []);

  const reloadGameExtensions = useCallback(async () => {
    setIsExtensionsReloading(true);
    try {
      const res = await loadGameExtensionsAtStartup();
      setExtensionsState(res);
      if (res.loaded) {
        setIsExtensionsWarningDismissed(false);
      }
      return res;
    } finally {
      setIsExtensionsReloading(false);
    }
  }, []);

  const autoPublishedExtensionsRef = useRef(false);

  useEffect(() => {
    let active = true;
    void loadGameExtensionsAtStartup().then((res) => {
      if (active) {
        setExtensionsState(res);
      }
    });
    const unsubscribeExtensions = subscribeGameExtensions((liveRes) => {
      if (!active) return;
      setExtensionsState((prev) => {
        if (prev.status === 'error' && liveRes.source !== 'firestore') {
          return prev;
        }
        return liveRes;
      });
    });
    return () => {
      active = false;
      unsubscribeExtensions();
    };
  }, []);

  useEffect(() => {
    if (
      !isBureaucrat ||
      !extensionsState.loaded ||
      extensionsState.publishedOnServer !== false ||
      autoPublishedExtensionsRef.current
    ) {
      return;
    }
    autoPublishedExtensionsRef.current = true;
    let active = true;
    void saveGameExtensionsByBureaucrat({
      states: extensionsState.states,
      notes: extensionsState.notes || 'Registro inicial publicado automaticamente.',
    })
      .then((saved) => {
        if (active) {
          setExtensionsState(saved);
        }
      })
      .catch(() => {
        autoPublishedExtensionsRef.current = false;
      });
    return () => {
      active = false;
    };
  }, [isBureaucrat, extensionsState.loaded, extensionsState.publishedOnServer, extensionsState.states, extensionsState.notes]);

  useEffect(() => {
    if (!authUser?.uid) {
      setOwnModerationStatus(null);
      return;
    }
    let active = true;
    void fetchOwnModerationStatus(authUser.uid).then((rec) => {
      if (active) setOwnModerationStatus(rec);
    });
    return () => {
      active = false;
    };
  }, [authUser]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncAdminHash = () => {
      if (
        window.location.hash === '#bureaucrat-admin' ||
        new URLSearchParams(window.location.search).get('admin') === 'bureaucrat'
      ) {
        setIsBureaucratAdminOpen(true);
      }
    };
    window.addEventListener('hashchange', syncAdminHash);
    return () => window.removeEventListener('hashchange', syncAdminHash);
  }, []);

  useEffect(() => {
    antiCheatBotConfigRef.current = antiCheatBotConfig;
  }, [antiCheatBotConfig]);

  useEffect(() => {
    let active = true;
    void loadAntiCheatBotConfigAtStartup().then((cfg) => {
      if (active) {
        setAntiCheatBotConfig(cfg);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const runBotPatrolNow = useCallback(
    async (persistSummary: boolean = false) => {
      const cfg = antiCheatBotConfigRef.current;
      const peers = engineRef.current
        ? Array.from(engineRef.current.remotePlayers.values()).map((rp) => ({
            id: rp.id,
            name: rp.name,
            score: rp.score,
            lives: rp.lives,
            levelId: rp.levelId,
            stageCleared: rp.stageCleared,
          }))
        : [];
      const res = await runAutomatedBotPatrolSweep({
        config: cfg,
        multiplayerPlayers: peers,
        actorUid: authUser?.uid || null,
        actorName: authUser?.displayName || null,
        persistSummaryToFirestore: persistSummary && isBureaucrat,
      });
      setLastPatrolResult(res);
      return res;
    },
    [authUser, isBureaucrat]
  );

  // Automatic periodic bot patrol timer
  useEffect(() => {
    if (!antiCheatBotConfig.patrolActive) return;
    const intervalMs = Math.max(15000, antiCheatBotConfig.patrolIntervalSec * 1000);
    const id = setInterval(() => {
      void runBotPatrolNow(false);
    }, intervalMs);
    return () => clearInterval(id);
  }, [antiCheatBotConfig.patrolActive, antiCheatBotConfig.patrolIntervalSec, runBotPatrolNow]);

  useEffect(() => {
    SoundEngine.get().setExtensionSnesDspAllowed(
      isExtensionEnabled(extensionsState.states, 'snes_dsp_64bit')
    );
    setSoundStatus(SoundEngine.get().getStatus());
  }, [extensionsState.states]);

  useEffect(() => {
    worldMapConfigRef.current = worldMapConfig;
  }, [worldMapConfig]);

  useEffect(() => {
    customLevelsRef.current = customLevels;
    engineRef.current?.registerCustomLevels(customLevels);
  }, [customLevels]);

  const isDeveloperModeActive = isCheatActive || isDebugMode;
  const isUsingLevelEditor = isLevelEditorOpen || isCustomLevelActive;
  const isModeAndEditorLocked = isModeAndEditorLockedPolicy({
    hasStarted,
    isDeveloperMode: isDeveloperModeActive,
    isUsingEditor: isUsingLevelEditor,
    isCampaignVictory,
  });

  const getModePolicyInput = useCallback(
    () => ({
      hasStarted,
      isDeveloperMode: Boolean(
        isCheatActive ||
          isDebugMode ||
          engineRef.current?.isCheatActive ||
          engineRef.current?.isDebugMode
      ),
      isUsingEditor: Boolean(
        isLevelEditorOpen ||
          isCustomLevelActive ||
          engineRef.current?.level?.isCustom
      ),
      isCampaignVictory,
      isGameOver: isGameOver || Boolean(engineRef.current?.isGameOver),
    }),
    [hasStarted, isCheatActive, isDebugMode, isLevelEditorOpen, isCustomLevelActive, isCampaignVictory, isGameOver]
  );

  // Audio state
  const [soundStatus, setSoundStatus] = useState(() => SoundEngine.get().getStatus());
  const [activeSmwNodeId, setActiveSmwNodeId] = useState<string | null>(null);
  const prevGamepadSelectRef = useRef<boolean>(false);

  // Controls state for touch/gamepad
  const [controls, setControls] = useState<GamepadControls>({
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    spinJump: false,
    run: false,
    select: false,
    pause: false,
  });

  const isCurrentSmwStageCleared = canExitSmwStageWithSelect({
    isSmwModeActive,
    activeNodeId: activeSmwNodeId ?? smwProgress.selectedNodeId,
    progress: smwProgress,
  });

  // Subscribe to multiplayer client, logoff/inactivity events & check URL invite room
  useEffect(() => {
    const unsub = multiplayerClient.subscribe((status) => {
      setMultiplayerStatus(status);
      if (status.connected) {
        setHasStarted(true);
        if (engineRef.current) {
          engineRef.current.isGameStarted = true;
        }
      }
    });
    let noticeTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubLogoff = multiplayerClient.onLogoffEvent((evt) => {
      setMultiplayerNotice(evt);
      if (noticeTimer) clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => {
        setMultiplayerNotice(null);
      }, 5500);
    });
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('room')) {
        setIsMultiplayerOpen(true);
      }
    }
    return () => {
      unsub();
      unsubLogoff();
      if (noticeTimer) clearTimeout(noticeTimer);
    };
  }, []);

  // Keep mobile/touch device detection reactive across resize & orientation changes
  useEffect(() => {
    const checkMobile = () => {
      const isTvUa = isSmartTvUserAgent();
      setIsMobileDevice(
        window.matchMedia('(pointer: coarse)').matches ||
          (!isTvUa && (navigator.maxTouchPoints > 0 || window.innerWidth < 768))
      );
    };
    window.addEventListener('resize', checkMobile);
    window.addEventListener('orientationchange', checkMobile);
    return () => {
      window.removeEventListener('resize', checkMobile);
      window.removeEventListener('orientationchange', checkMobile);
    };
  }, []);

  const toggleTouchOverlayMode = useCallback(() => {
    setTouchOverlayOnCanvas(prev => {
      const next = !prev;
      try {
        if (canPersistOptionalLocalData()) {
          localStorage.setItem('smb_touch_overlay_mode', String(next));
        }
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleSmartTvMode = useCallback(() => {
    setSmartTvMode(prev => {
      const next = !prev;
      smartTvExplicitOffRef.current = !next;
      try {
        if (canPersistOptionalLocalData()) {
          localStorage.setItem('smb_smart_tv_mode', String(next));
        }
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleSmartTvJumpWithUp = useCallback(() => {
    setSmartTvJumpWithUp(prev => {
      const next = !prev;
      try {
        if (canPersistOptionalLocalData()) {
          localStorage.setItem('smb_smart_tv_jump_up', String(next));
        }
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleSmartTvAutoRun = useCallback(() => {
    setSmartTvAutoRun(prev => {
      const next = !prev;
      try {
        if (canPersistOptionalLocalData()) {
          localStorage.setItem('smb_smart_tv_autorun', String(next));
        }
      } catch {
        // ignore
      }
      if (!next && engineRef.current && !manualRunHeldRef.current) {
        engineRef.current.controls.run = false;
        setControls(c => ({ ...c, run: false }));
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      const next = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
      setViewportDpr(prev => (Math.abs(prev - next) > 0.05 ? next : prev));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setGraphicsQuality(effectiveGraphicsQuality);
    engine.setSharpHdContours(sharpHdContours);
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        engine.render(ctx);
      }
    }
  }, [effectiveGraphicsQuality, sharpHdContours, canvasBackingWidth, canvasBackingHeight]);

  const handleToggleSharpHdContours = useCallback(() => {
    setSharpHdContours(prev => {
      const next = !prev;
      try {
        if (canPersistOptionalLocalData()) {
          localStorage.setItem('smb_sharp_hd_contours', next ? '1' : '0');
        }
      } catch {
        // ignore storage errors
      }
      if (engineRef.current) {
        engineRef.current.setSharpHdContours(next);
      }
      return next;
    });
  }, []);

  const handleToggleLocalCoop = useCallback(() => {
    setLocalCoopEnabled(prev => {
      const next = !prev;
      if (engineRef.current) {
        engineRef.current.setLocalCoopEnabled(next);
      }
      setCheatToast(
        next
          ? 'Co-op 2P ativo! P1: WASD + Espaço/ShiftE • P2: Setas + Enter/ShiftD'
          : 'Co-op 2P desativado (modo 1 jogador).'
      );
      setTimeout(() => setCheatToast(''), 4000);
      return next;
    });
  }, []);

  const handleSelectGraphicsQuality = useCallback(
    (quality: GraphicsQuality) => {
      if (
        quality !== 'classic' &&
        !isExtensionEnabled(extensionsState.states, 'hd_ultrahd_render')
      ) {
        setCheatToast('Extensão Renderização HD/ULTRA HD desativada pelo administrador burocrata.');
        setTimeout(() => setCheatToast(''), 3200);
        return;
      }
      setGraphicsQuality(quality);
      try {
        if (canPersistOptionalLocalData()) {
          localStorage.setItem('smb_graphics_quality', quality);
        }
      } catch {
        // ignore storage errors
      }
      if (engineRef.current) {
        engineRef.current.setGraphicsQuality(quality);
      }
    },
    [extensionsState.states]
  );

  const cycleGraphicsQuality = useCallback(() => {
    if (!isExtensionEnabled(extensionsState.states, 'hd_ultrahd_render')) {
      setCheatToast('Extensão HD/ULTRA HD desativada pelo administrador burocrata (Clássico 256×240 ativo).');
      setTimeout(() => setCheatToast(''), 3200);
      return;
    }
    const order: GraphicsQuality[] = ['classic', 'hd', 'ultrahd'];
    const idx = order.indexOf(graphicsQuality);
    const next = order[(idx + 1) % order.length];
    handleSelectGraphicsQuality(next);
    setCheatToast(
      next === 'ultrahd'
        ? 'Qualidade Gráfica: ULTRA HD (2048×1920 · Scale8x)'
        : next === 'hd'
        ? 'Qualidade Gráfica: HD (1024×960 · Scale4x)'
        : 'Qualidade Gráfica: Clássico (256×240)'
    );
    setTimeout(() => setCheatToast(''), 2200);
  }, [extensionsState.states, graphicsQuality, handleSelectGraphicsQuality]);

  const openMultiplayerModal = useCallback(() => {
    if (ownModerationStatus?.status === 'suspended') {
      setCheatToast('Sua conta está suspensa pela moderação burocrata para salas multiplayer.');
      setTimeout(() => setCheatToast(''), 3600);
      return;
    }
    if (!isExtensionEnabled(extensionsState.states, 'multiplayer_sync')) {
      setCheatToast('Extensão Multiplayer Online desativada pelo administrador burocrata.');
      setTimeout(() => setCheatToast(''), 3400);
      return;
    }
    setIsMultiplayerOpen(true);
  }, [extensionsState.states, ownModerationStatus]);

  const openLiveTranslatorModal = useCallback(() => {
    if (!isExtensionEnabled(extensionsState.states, 'voice_ui_translator')) {
      setCheatToast('Extensão Tradutor Universal e Voz ao Vivo desativada pelo administrador burocrata.');
      setTimeout(() => setCheatToast(''), 3400);
      return;
    }
    setIsLiveTranslatorOpen(true);
  }, [extensionsState.states]);

  // Initialize engine once
  useEffect(() => {
    const engine = new GameEngine();
    engine.setGraphicsQuality(effectiveGraphicsQuality);
    engine.setFamilySafeMode(isFamilySafeModeEnabled(getAgeRatingSettings()));
    engine.stats.highScore = getTopScore();
    setAchievements(engine.getAchievements());
    setAchievementsSummary(engine.getAchievementSummary());
    engine.onAchievementsChanged = (views) => {
      setAchievements(views);
      setAchievementsSummary(engine.getAchievementSummary());
    };
    engine.onAchievementUnlocked = (evt) => {
      setAchievements(engine.getAchievements());
      setAchievementsSummary(engine.getAchievementSummary());
      setStats({ ...engine.stats, isNewHighScore: engine.isNewHighScore });
      setAchievementToast(evt);
      if (achievementToastTimerRef.current) {
        clearTimeout(achievementToastTimerRef.current);
      }
      achievementToastTimerRef.current = setTimeout(() => {
        setAchievementToast(null);
      }, 4200);
    };
    engine.onCommunityStageCompleted = (docId: string) => {
      void recordCommunityLevelClear(docId);
    };
    engine.onCloudMidiResolveNeeded = (trackId, onResolved) => {
      void downloadAndCompileCloudMidiTrack(trackId)
        .then(res => onResolved(res?.bgm ?? null))
        .catch(() => onResolved(null));
    };
    const initialSmwProgress = loadSmwBetaProgress();
    engine.yellowSwitchUnlocked = initialSmwProgress.yellowSwitchUnlocked;
    engine.greenSwitchUnlocked = Boolean(initialSmwProgress.greenSwitchUnlocked);
    engine.redSwitchUnlocked = Boolean(initialSmwProgress.redSwitchUnlocked);
    engine.pinkSwitchUnlocked = Boolean(initialSmwProgress.pinkSwitchUnlocked);
    engine.blueSwitchUnlocked = Boolean(initialSmwProgress.blueSwitchUnlocked);
    engine.goalPointsWallet = initialSmwProgress.goalPointsWallet ?? 0;
    engine.stats.goalPointsWallet = engine.goalPointsWallet;
    engine.onSmwGoalWalletChanged = (wallet: number) => {
      if (engine.gameMode !== 'smw_world_map') return;
      setSmwProgress(prev => {
        if ((prev.goalPointsWallet ?? 0) === wallet) return prev;
        return {
          ...prev,
          goalPointsWallet: wallet,
        };
      });
    };
    engine.onSmwYellowSwitchActivated = () => {
      setSmwProgress(prev => {
        if (prev.yellowSwitchUnlocked) return prev;
        return {
          ...prev,
          yellowSwitchUnlocked: true,
        };
      });
    };
    engine.onSmwSwitchActivated = (color: SmwSwitchColor) => {
      setSmwProgress(prev => ({
        ...prev,
        yellowSwitchUnlocked: prev.yellowSwitchUnlocked || color === 'yellow',
        greenSwitchUnlocked: Boolean(prev.greenSwitchUnlocked) || color === 'green',
        redSwitchUnlocked: Boolean(prev.redSwitchUnlocked) || color === 'red',
        pinkSwitchUnlocked: Boolean(prev.pinkSwitchUnlocked) || color === 'pink',
        blueSwitchUnlocked: Boolean(prev.blueSwitchUnlocked) || color === 'blue',
      }));
    };
    engine.onSmwStageCompleted = (nodeId: string, meta?: { secretExit?: boolean }) => {
      const cfg = worldMapConfigRef.current;
      const ownerIsland = cfg.islands.find(i => i.nodes.some(n => n.id === nodeId));
      const activeNodes = ownerIsland?.nodes ?? SMW_WIKIWORLD_NODES;
      const currNode = activeNodes.find(n => n.id === nodeId);
      setSmwProgress(prev => applySmwStageCompletion(prev, nodeId, meta, activeNodes));
      if (currNode?.isCastle) {
        setSmwSaveSlots(loadSmwSaveSlots());
        setSmwCastleSaveTitle(currNode.title);
        if (ownerIsland && ownerIsland.worldType !== 'subworld') {
          const nextWorld = getNextUnlockedWorldAfterCastle(ownerIsland.id, cfg);
          if (nextWorld) {
            setCheatToast(`${nextWorld.name} desbloqueado!`);
            setTimeout(() => setCheatToast(''), 4000);
          }
        }
      } else {
        setSmwCastleSaveTitle(null);
      }
      setSmwJustClearedNodeId(nodeId);
      setActiveSmwNodeId(null);
      setIsStageClear(false);
      setIsPaused(false);
      setIsGameOver(false);
      setIsSmwModeActive(true);
      const creditsStarted = engine.isEndingCreditsActive;
      setIsEndingCreditsActive(creditsStarted);
      setIsSmwMapOpen(!creditsStarted);
      manualRunHeldRef.current = false;
      setControls({
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        spinJump: false,
        run: false,
        select: false,
        pause: false,
      });
      setStats({ ...engine.stats, isNewHighScore: engine.isNewHighScore });
    };
    engine.onSmwReturnToWorldOnDeath = ({ livesRemaining, isGameOver: smwGameOver }) => {
      if (smwGameOver) {
        const slots = loadSmwSaveSlots();
        const resolved = resolveSmwGameOverResetProgress(
          slots,
          lastSmwSaveSlotIndexRef.current
        );
        const cfg = worldMapConfigRef.current;
        const firstIsland =
          cfg.islands.find(i => i.id === cfg.defaultIslandId) || cfg.islands[0];
        const nextProgress = resolved.loadedFromSlot
          ? resolved.progress
          : {
              ...resolved.progress,
              selectedNodeId:
                firstIsland?.nodes[0]?.id || resolved.progress.selectedNodeId,
              selectedIslandId:
                firstIsland?.id || resolved.progress.selectedIslandId,
            };
        setSmwProgress(nextProgress);
        setSmwSaveSlots(slots);
        setIsGameOver(true);
        setIsPaused(false);
        setIsStageClear(false);
        setStats({ ...engine.stats, isNewHighScore: engine.isNewHighScore });
        setMarioPower(engine.marioPower);
        return;
      }
      setSmwJustClearedNodeId(null);
      setSmwCastleSaveTitle(null);
      setActiveSmwNodeId(null);
      setIsPaused(false);
      setIsStageClear(false);
      setIsGameOver(false);
      setIsSmwModeActive(true);
      setIsSmwMapOpen(true);
      manualRunHeldRef.current = false;
      setControls({
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        spinJump: false,
        run: false,
        select: false,
        pause: false,
      });
      setStats({ ...engine.stats, isNewHighScore: engine.isNewHighScore });
      setMarioPower(engine.marioPower);
      setCheatToast(`Você morreu na fase! Voltando ao Modo World (${livesRemaining} vidas).`);
      setTimeout(() => setCheatToast(''), 3200);
    };
    engine.onSmwGameOverRestartToSavedWorld = () => {
      handleResetSmwToLastSavedPointRef.current();
    };
    engine.onRequestWorldOnlineWarp = async (req) => {
      const ref = resolveWorldOnlineStageRef({
        toLevel: req.targetLevelId,
        targetHex: req.targetHex,
      });
      const prevPaused = engine.isPaused;
      engine.isPaused = true;
      setIsPaused(true);
      try {
        const res = await fetchWorldOnlineStage(ref.mapKey);
        if (res.exists) {
          engine.isPaused = prevPaused;
          setIsPaused(prevPaused);
          activeWorldOnlineStageRef.current = {
            nodeId: req.originSmwNodeId ?? activeWorldOnlineStageRef.current?.nodeId,
            mapKey: res.mapKey,
            title: res.level.name || res.mapKey,
            ownerWorldName: req.originSmwWorldName ?? activeWorldOnlineStageRef.current?.ownerWorldName,
            bossName: activeWorldOnlineStageRef.current?.bossName,
            isFinalCastle: activeWorldOnlineStageRef.current?.isFinalCastle,
          };
          const resolvedWarpMidi = await resolveLevelCloudMidiForExecution(res.level);
          engine.completeWorldOnlineWarp(resolvedWarpMidi.level, req);
          return;
        }
        engine.cancelPendingWorldOnlineWarp();
        setWorldOnlineMissingPrompt({
          kind: 'stage',
          mapKey: res.mapKey,
          suggestedFilename: res.suggestedFilename,
          title: `Mapa de Destino (${res.suggestedFilename})`,
          detail: `O mapa "${res.suggestedFilename}" (chave ${res.mapKey}) ainda não existe na nuvem do World Online. Um burocrata precisa fazer o upload para acessar esta passagem.`,
          canSeedFromRepo: res.canSeedFromRepo,
          retryWarpReq: req,
        });
      } catch (err) {
        engine.cancelPendingWorldOnlineWarp();
        setWorldOnlineMissingPrompt({
          kind: 'stage',
          mapKey: ref.mapKey,
          suggestedFilename: ref.suggestedFilename,
          title: `Erro ao Abrir ${ref.suggestedFilename}`,
          detail: 'Não foi possível consultar este mapa no Firebase World Online.',
          canSeedFromRepo: Boolean(getLocalRepositoryStageTemplate(ref.mapKey)),
          retryWarpReq: req,
          error: err instanceof Error ? err.message : 'Erro ao consultar mapa na nuvem.',
        });
      }
    };
    engine.onRequestWorldOnlineRestart = async () => {
      const activeNodeId =
        engine.getActiveSmwNodeId() ?? activeWorldOnlineStageRef.current?.nodeId ?? null;
      const cfg = worldMapConfigRef.current;
      const ownerIsland = activeNodeId
        ? cfg.islands.find(i => i.nodes.some(n => n.id === activeNodeId))
        : undefined;
      const node = activeNodeId ? ownerIsland?.nodes.find(n => n.id === activeNodeId) : undefined;
      const ref = activeWorldOnlineStageRef.current
        ? {
            mapKey: activeWorldOnlineStageRef.current.mapKey,
            suggestedFilename: `${activeWorldOnlineStageRef.current.mapKey}.json`,
          }
        : resolveWorldOnlineStageRef({ node });
      engine.isPaused = true;
      setIsPaused(true);
      try {
        const res = await fetchWorldOnlineStage(ref.mapKey);
        if (res.exists) {
          const nextStage = cloneLevelData(res.level);
          if (activeNodeId) {
            nextStage.smwNodeId = activeNodeId;
            nextStage.smwWorldName =
              ownerIsland?.name ?? activeWorldOnlineStageRef.current?.ownerWorldName ?? nextStage.smwWorldName;
            nextStage.bossName =
              node?.bossName ?? activeWorldOnlineStageRef.current?.bossName ?? nextStage.bossName;
            nextStage.isFinalCastle = Boolean(
              activeWorldOnlineStageRef.current?.isFinalCastle ?? nextStage.isFinalCastle
            );
          }
          nextStage.isCustom = false;
          engine.startSmwStage(nextStage, true);
          setIsPaused(false);
          setIsGameOver(false);
          setIsStageClear(false);
          setStats({ ...engine.stats, isNewHighScore: false });
          setMarioPower(engine.marioPower);
          return;
        }
        setWorldOnlineMissingPrompt({
          kind: 'stage',
          mapKey: res.mapKey,
          suggestedFilename: res.suggestedFilename,
          title: node?.title || activeWorldOnlineStageRef.current?.title || res.suggestedFilename,
          detail: `O mapa "${res.suggestedFilename}" (chave ${res.mapKey}) ainda não foi enviado para o World Online.`,
          canSeedFromRepo: res.canSeedFromRepo,
          pendingNodeId: activeNodeId ?? undefined,
        });
      } catch (err) {
        setCheatToast(err instanceof Error ? err.message : 'Erro ao recarregar mapa da nuvem.');
        setTimeout(() => setCheatToast(''), 3500);
      }
    };
    engineRef.current = engine;
    tileMapRef.current.syncFromEngine(engine);
    playerRef.current.syncFromEngine(engine);
    goombasRef.current = engine.enemies
      .filter(enemy => enemy.type === 'goomba')
      .map(enemy => Goomba.fromEnemy(enemy));
    koopaTroopasRef.current = engine.enemies
      .filter(enemy => enemy.type === 'koopa' || enemy.type === 'red_koopa')
      .map(enemy => KoopaTroopa.fromEnemy(enemy));
    piranhaPlantsRef.current = engine.enemies
      .filter(enemy => enemy.type === 'piranha')
      .map(enemy => PiranhaPlant.fromEnemy(enemy));
    questionBlocksRef.current = tileMapRef.current.getQuestionBlocks();
    multiplayerClient.setEngine(engine);

    engine.onStageClearTelemetry = (tel) => {
      void recordStageClearTelemetryAndAudit(
        {
          ...tel,
          targetUid: auth.currentUser?.uid || 'local_session',
          targetName:
            auth.currentUser?.displayName ||
            engine.localPlayerName ||
            'Jogador',
        },
        antiCheatBotConfigRef.current
      ).then((audit) => {
        if (audit.noticeMessage) {
          setCheatToast(audit.noticeMessage);
          setTimeout(() => setCheatToast(''), 4200);
        }
      });
    };

    return () => {
      engine.onSmwStageCompleted = undefined;
      engine.onSmwReturnToWorldOnDeath = undefined;
      engine.onSmwGameOverRestartToSavedWorld = undefined;
      engine.onSmwYellowSwitchActivated = undefined;
      engine.onSmwGoalWalletChanged = undefined;
      engine.onAchievementUnlocked = undefined;
      engine.onAchievementsChanged = undefined;
      engine.onCommunityStageCompleted = undefined;
      engine.onRequestWorldOnlineWarp = undefined;
      engine.onRequestWorldOnlineRestart = undefined;
      engine.onStageClearTelemetry = undefined;
      if (achievementToastTimerRef.current) {
        clearTimeout(achievementToastTimerRef.current);
      }
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
      SoundEngine.get().stopMusic();
    };
  }, []);

  const openUpdatesModal = useCallback((filter: UpdatesModalFilter = 'all') => {
    setUpdatesFilter(filter);
    setIsUpdatesOpen(true);
  }, []);

  const openAchievementsModal = useCallback(() => {
    if (engineRef.current) {
      setAchievements(engineRef.current.getAchievements());
      setAchievementsSummary(engineRef.current.getAchievementSummary());
    }
    setIsAchievementsOpen(true);
  }, []);

  // Update controls to engine (only during active gameplay; blocked in menus/overlays — R1.16.UF.4)
  const handleControlChange = useCallback(
    (key: keyof GamepadControls, active: boolean) => {
      const engine = engineRef.current;
      if (!engine) return;
      const canControlGameplay =
        hasStarted &&
        engine.isGameStarted &&
        !isSmwMapOpen &&
        !isPaused &&
        !isGameOver &&
        !isCampaignVictory &&
        !isMultiplayerMatchOver &&
        !isSettingsOpen &&
        !isLeaderboardOpen &&
        !isCheatMenuOpen &&
        !isMultiplayerOpen &&
        !isLevelEditorOpen &&
        !isCommunityOpen &&
        !isUpdatesOpen &&
        !isLegalModalOpen &&
        !isAchievementsOpen &&
        !isLiveTranslatorOpen;
      if (!canControlGameplay) {
        engine.controls.left = false;
        engine.controls.right = false;
        engine.controls.up = false;
        engine.controls.down = false;
        engine.controls.jump = false;
        engine.controls.spinJump = false;
        engine.controls.run = false;
        engine.controls.select = false;
        setControls({
          left: false,
          right: false,
          up: false,
          down: false,
          jump: false,
          spinJump: false,
          run: false,
          select: false,
          pause: false,
        });
        return;
      }
      engine.controls[key] = active;
      setControls(prev => ({ ...prev, [key]: active }));
    },
    [
      hasStarted,
      isSmwMapOpen,
      isPaused,
      isGameOver,
      isCampaignVictory,
      isMultiplayerMatchOver,
      isSettingsOpen,
      isLeaderboardOpen,
      isCheatMenuOpen,
      isMultiplayerOpen,
      isLevelEditorOpen,
      isCommunityOpen,
      isUpdatesOpen,
      isLegalModalOpen,
      isAchievementsOpen,
      isLiveTranslatorOpen,
    ]
  );

  // Activate developer mode ("lula132026")
  const activateCheat = useCallback(() => {
    if (!engineRef.current) return;
    engineRef.current.activateCheatMode();
    setIsCheatActive(true);
    setIsCheatMenuOpen(true);
    setCheatToast('PÁGINA DO DESENVOLVEDOR ATIVADA!');
    setTimeout(() => setCheatToast(''), 4500);
  }, []);

  const handleSetBureaucratDeveloperMode = useCallback(
    (enabled: boolean) => {
      const engine = engineRef.current;
      if (!engine || !authUser || !isBureaucrat) return;
      if (enabled) {
        engine.activateCheatMode();
        setIsCheatActive(true);
        setStats({ ...engine.stats, isNewHighScore: engine.isNewHighScore });
        setCheatToast('Modo Desenvolvedor ativado pela conta Burocrata!');
        setTimeout(() => setCheatToast(''), 3500);
      } else {
        engine.deactivateCheatMode();
        setIsCheatActive(false);
        setIsDebugMode(false);
        setIsDebugPlacementActive(false);
        setIsIllegalInstructionBug(false);
        setIsCheatMenuOpen(false);
        setStats({ ...engine.stats, isNewHighScore: engine.isNewHighScore });
        setCheatToast('Modo Desenvolvedor desativado (Modo Jogador).');
        setTimeout(() => setCheatToast(''), 3500);
      }
    },
    [authUser, isBureaucrat]
  );

  const handleDeveloperButtonClick = useCallback(() => {
    const engine = engineRef.current;
    if (engine && engine.isIllegalInstructionBug) {
      engine.recoverFromIllegalInstruction();
      setIsIllegalInstructionBug(false);
      setCheatToast('TELA RESTAURADA PELO BOTÃO DO DESENVOLVEDOR!');
      setTimeout(() => setCheatToast(''), 4000);
      return;
    }
    setIsCheatMenuOpen(true);
  }, []);

  const handleToggleDebugMode = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.isDebugLockedAtStageEnd()) {
      engine.toggleDebugMode(false);
      setIsDebugMode(false);
      setIsDebugPlacementActive(false);
      setIsCheatActive(engine.isCheatActive);
      setCheatToast('Modo Debug bloqueado ao alcançar o final da fase!');
      setTimeout(() => setCheatToast(''), 3800);
      return;
    }
    const active = engine.toggleDebugMode();
    setIsDebugMode(active);
    setIsDebugPlacementActive(engine.isDebugPlacementActive);
    setIsCheatActive(engine.isCheatActive);
    setDebugCoords({ x: engine.marioX, y: engine.marioY });
    setDebugSelectedLabel(engine.getCurrentDebugPlaceable().label);
    setCheatToast(
      active
        ? 'MODO DEBUG (SONIC) ATIVADO! Pressione B para inserir itens.'
        : 'Modo Debug desativado.'
    );
    setTimeout(() => setCheatToast(''), 3800);
  }, []);

  const handleToggleDebugPlacement = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.isDebugLockedAtStageEnd()) {
      engine.toggleDebugPlacementCursor(false);
      setIsDebugMode(engine.isDebugMode);
      setIsDebugPlacementActive(false);
      setIsCheatActive(engine.isCheatActive);
      setCheatToast('Modo Debug bloqueado ao alcançar o final da fase!');
      setTimeout(() => setCheatToast(''), 3200);
      return;
    }
    const placing = engine.toggleDebugPlacementCursor();
    setIsDebugMode(engine.isDebugMode);
    setIsDebugPlacementActive(placing);
    setIsCheatActive(engine.isCheatActive);
    setDebugSelectedLabel(engine.getCurrentDebugPlaceable().label);
  }, []);

  const handleCycleDebugItem = useCallback((delta: -1 | 1) => {
    const engine = engineRef.current;
    if (!engine || engine.isDebugLockedAtStageEnd()) return;
    const spec = engine.cycleDebugPlaceable(delta);
    setDebugSelectedLabel(spec.label);
  }, []);

  const handleSelectDebugItemById = useCallback((id: DebugPlaceableId) => {
    const engine = engineRef.current;
    if (!engine || engine.isDebugLockedAtStageEnd()) return;
    const spec = engine.setDebugPlaceableById(id);
    setDebugSelectedLabel(spec.label);
  }, []);

  const handlePlaceDebugItem = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !engine.isDebugMode) return;
    if (engine.isDebugLockedAtStageEnd()) {
      engine.placeDebugItemAt();
      setIsDebugMode(engine.isDebugMode);
      setIsDebugPlacementActive(engine.isDebugPlacementActive);
      return;
    }
    engine.placeDebugItemAt();
  }, []);

  const syncEngineFamilySafeState = useCallback((safeEnabled: boolean) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setFamilySafeMode(safeEnabled);
    setMarioPower(engine.marioPower);
    setDebugSelectedLabel(engine.getCurrentDebugPlaceable().label);
    setStats(prev => ({
      ...prev,
      reservePowerUp: engine.stats.reservePowerUp ?? null,
    }));
  }, []);

  const handleCanvasDebugClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!engine) return;
    if (engine.activeMessageBoxText !== null) {
      engine.dismissMessageBox();
      return;
    }
    if (!canvas || !engine.isDebugMode || !engine.isDebugPlacementActive) return;
    if (engine.isPaused || engine.isGameOver || engine.isIllegalInstructionBug) return;
    if (engine.isDebugLockedAtStageEnd()) {
      engine.toggleDebugMode(false);
      setIsDebugMode(false);
      setIsDebugPlacementActive(false);
      return;
    }

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const scale = Math.min(rect.width / GameEngine.NES_WIDTH, rect.height / GameEngine.NES_HEIGHT);
    const renderW = GameEngine.NES_WIDTH * scale;
    const renderH = GameEngine.NES_HEIGHT * scale;
    const offsetX = rect.left + (rect.width - renderW) / 2;
    const offsetY = rect.top + (rect.height - renderH) / 2;

    const nesX = (e.clientX - offsetX) / scale;
    const nesY = (e.clientY - offsetY) / scale;
    if (nesX < 0 || nesX > GameEngine.NES_WIDTH || nesY < 0 || nesY > GameEngine.NES_HEIGHT) return;

    const worldX = Math.max(
      0,
      Math.min(engine.level.width * GameEngine.TILE_SIZE - 16, Math.round(nesX + engine.camera.renderX - 8))
    );
    const worldY = Math.max(16, Math.min(GameEngine.NES_HEIGHT - 16, Math.round(nesY - 8)));
    if (engine.isDebugPlacementBlockedAt(worldX)) {
      engine.placeDebugItemAt(worldX, worldY);
      return;
    }
    engine.marioX = worldX;
    engine.marioY = worldY;
    engine.placeDebugItemAt(worldX, worldY);
    setDebugCoords({ x: engine.marioX, y: engine.marioY });
  }, []);

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const engine = engineRef.current;
      if (!engine) return;
      SoundEngine.get().resume();
      if (engine.activeMessageBoxText !== null) {
        engine.dismissMessageBox();
        return;
      }
      if (
        !smartTvMode ||
        !hasStarted ||
        isPaused ||
        isGameOver ||
        isCampaignVictory ||
        isMultiplayerMatchOver ||
        isSmwMapOpen ||
        (engine.isDebugMode && engine.isDebugPlacementActive)
      ) {
        return;
      }
      if (e.button === 0 || e.button === -1 || e.pointerType !== 'touch') {
        engine.queueBufferedJump('jump', 10);
        engine.controls.jump = true;
        setControls(c => ({ ...c, jump: true }));
        if (pointerJumpReleaseTimerRef.current) {
          clearTimeout(pointerJumpReleaseTimerRef.current);
        }
        pointerJumpReleaseTimerRef.current = setTimeout(() => {
          if (engineRef.current) {
            engineRef.current.controls.jump = false;
          }
          setControls(c => ({ ...c, jump: false }));
          pointerJumpReleaseTimerRef.current = null;
        }, 170);
      }
    },
    [
      smartTvMode,
      hasStarted,
      isPaused,
      isGameOver,
      isCampaignVictory,
      isMultiplayerMatchOver,
      isSmwMapOpen,
    ]
  );

  const handleReturnToSmwOverworld = useCallback(() => {
    SoundEngine.get().stopMusic();
    setIsPaused(false);
    setIsGameOver(false);
    setIsStageClear(false);
    setSmwJustClearedNodeId(null);
    setSmwCastleSaveTitle(null);
    setActiveSmwNodeId(null);
    setSmwSaveSlots(loadSmwSaveSlots());
    setIsSmwModeActive(true);
    setIsSmwMapOpen(true);
    manualRunHeldRef.current = false;
    setControls({
      left: false,
      right: false,
      up: false,
      down: false,
      jump: false,
      spinJump: false,
      run: false,
      select: false,
      pause: false,
    });
    if (engineRef.current) {
      engineRef.current.returnToSmwOverworldState({ preserveCheckpoint: true });
    }
  }, []);

  const handleSelectAction = useCallback(() => {
    const engine = engineRef.current;
    if (
      !engine ||
      !hasStarted ||
      !engine.isGameStarted ||
      isSmwMapOpen ||
      isGameOver ||
      isCampaignVictory ||
      isMultiplayerMatchOver
    ) {
      return;
    }

    const currentNodeId = engine.getActiveSmwNodeId() ?? activeSmwNodeId ?? smwProgress.selectedNodeId;
    const canExitClearedStage = canExitSmwStageWithSelect({
      isSmwModeActive,
      activeNodeId: currentNodeId,
      progress: smwProgress,
    });

    if (engine.isPaused) {
      if (isSmwModeActive) {
        if (canExitClearedStage) {
          handleReturnToSmwOverworld();
        } else {
          setCheatToast('Fase ainda não passada! Conclua a fase antes de sair com Select.');
          setTimeout(() => setCheatToast(''), 3000);
        }
      }
      return;
    }

    if (engine.dropReservePowerUp(true)) {
      setStats({ ...engine.stats, isNewHighScore: engine.isNewHighScore });
      return;
    }

    if (canExitClearedStage) {
      setCheatToast('Carteira vazia! Pause (P/Esc) + Select (V) para sair da fase já passada.');
      setTimeout(() => setCheatToast(''), 3200);
    } else if (isSmwModeActive) {
      setCheatToast('Nenhum power-up na carteira! Conclua a fase para sair com Select.');
      setTimeout(() => setCheatToast(''), 3200);
    } else {
      setCheatToast('Nenhum power-up armazenado na carteira!');
      setTimeout(() => setCheatToast(''), 2500);
    }
  }, [
    hasStarted,
    isSmwMapOpen,
    isGameOver,
    isCampaignVictory,
    isMultiplayerMatchOver,
    isSmwModeActive,
    activeSmwNodeId,
    smwProgress,
    handleReturnToSmwOverworld,
  ]);

  const togglePauseGame = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !hasStarted || engine.isGameOver || engine.isMultiplayerMatchOver) return;
    engine.togglePause();
    setIsPaused(engine.isPaused);
    if (engine.isPaused) {
      setControls({
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        spinJump: false,
        run: false,
        select: false,
        pause: false,
      });
    }
  }, [hasStarted]);

  // Auto-focus primary menu button for 10-foot Smart TV D-Pad navigation
  useEffect(() => {
    if (!smartTvMode || isCommercialOpen) return;
    const timer = window.setTimeout(() => {
      if (isSettingsOpen || isLeaderboardOpen || isCheatMenuOpen || isMultiplayerOpen || isUpdatesOpen || isLegalModalOpen || isAchievementsOpen || isLiveTranslatorOpen || isLevelEditorOpen || isCommunityOpen) {
        const dialog = document.querySelector<HTMLElement>('.fixed.inset-0.z-50');
        const firstBtn = dialog?.querySelector<HTMLElement>('button:not(:disabled)');
        firstBtn?.focus();
        return;
      }
      if (!hasStarted) {
        const firstBtn = splashOverlayRef.current?.querySelector<HTMLElement>('button:not(:disabled)');
        firstBtn?.focus();
      } else if (isPaused) {
        const firstBtn = pauseOverlayRef.current?.querySelector<HTMLElement>('button:not(:disabled)');
        firstBtn?.focus();
      } else if (isMultiplayerMatchOver) {
        const firstBtn = multiplayerOverOverlayRef.current?.querySelector<HTMLElement>('button:not(:disabled)');
        firstBtn?.focus();
      } else if (isGameOver) {
        const firstBtn = gameOverOverlayRef.current?.querySelector<HTMLElement>('button:not(:disabled)');
        firstBtn?.focus();
      } else if (isCampaignVictory) {
        const firstBtn = victoryOverlayRef.current?.querySelector<HTMLElement>('button:not(:disabled)');
        firstBtn?.focus();
      } else if (!isSmwMapOpen) {
        // Keep focus on game canvas during active gameplay so TV remote OK/Enter/Up won't trigger HUD buttons
        canvasRef.current?.focus({ preventScroll: true });
      }
    }, 30);
    return () => clearTimeout(timer);
  }, [
    smartTvMode,
    isCommercialOpen,
    hasStarted,
    isPaused,
    isGameOver,
    isCampaignVictory,
    isMultiplayerMatchOver,
    isSmwMapOpen,
    isSettingsOpen,
    isLeaderboardOpen,
    isCheatMenuOpen,
    isMultiplayerOpen,
    isUpdatesOpen,
    isLegalModalOpen,
    isAchievementsOpen,
    isLiveTranslatorOpen,
    isLevelEditorOpen,
    isCommunityOpen,
  ]);

  // Keyboard & Smart TV Remote Event Listeners
  useEffect(() => {
    const clearAllInputs = () => {
      manualRunHeldRef.current = false;
      if (jumpReleaseTimerRef.current) {
        clearTimeout(jumpReleaseTimerRef.current);
        jumpReleaseTimerRef.current = null;
      }
      if (spinReleaseTimerRef.current) {
        clearTimeout(spinReleaseTimerRef.current);
        spinReleaseTimerRef.current = null;
      }
      if (pointerJumpReleaseTimerRef.current) {
        clearTimeout(pointerJumpReleaseTimerRef.current);
        pointerJumpReleaseTimerRef.current = null;
      }
      const engine = engineRef.current;
      if (engine) {
        engine.controls.left = false;
        engine.controls.right = false;
        engine.controls.up = false;
        engine.controls.down = false;
        engine.controls.jump = false;
        engine.controls.spinJump = false;
        engine.controls.run = false;
        engine.controls.select = false;
        engine.clearLocalCoopControls();
      }
      setControls({
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        spinJump: false,
        run: false,
        select: false,
        pause: false,
      });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isCommercialOpen || isEndingCreditsActive) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const inputType = target?.tagName === 'INPUT' ? (target as HTMLInputElement).type.toLowerCase() : '';
      const isTextEntry = Boolean(
        target &&
          ((target.tagName === 'INPUT' &&
            !['button', 'submit', 'reset', 'checkbox', 'radio', 'range'].includes(inputType)) ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      const isRangeInput = Boolean(target && target.tagName === 'INPUT' && inputType === 'range');

      const rawKeyInput = { code: e.code, key: e.key, keyCode: e.keyCode };
      const isTvHardwareKey = isLikelySmartTvRemoteKey(rawKeyInput);
      const effectiveSmartTvMode = smartTvMode || (isTvHardwareKey && !smartTvExplicitOffRef.current);
      if (!smartTvMode && isTvHardwareKey && !smartTvExplicitOffRef.current) {
        setSmartTvMode(true);
        try {
          if (canPersistOptionalLocalData()) {
            localStorage.setItem('smb_smart_tv_mode', 'true');
          }
        } catch {
          // ignore
        }
      }

      lastKeyDownSignatureRef.current = {
        sig: `${e.code || e.key || e.keyCode}`,
        at: typeof performance !== 'undefined' ? performance.now() : Date.now(),
      };

      const tv = resolveTvRemoteAction(rawKeyInput, {
        smartTvMode: effectiveSmartTvMode,
        jumpWithUp: smartTvJumpWithUp,
        autoRun: smartTvAutoRun,
      });

      // Inside text fields: only intercept dedicated non-Backspace Back keys (Esc / TV Return 461 / 10009)
      if (isTextEntry) {
        if (tv.isBack && e.code !== 'Backspace' && e.key !== 'Backspace' && e.keyCode !== 8) {
          e.preventDefault();
          target?.blur();
          if (isCheatMenuOpen) setIsCheatMenuOpen(false);
          else if (isLegalModalOpen) setIsLegalModalOpen(false);
          else if (isAchievementsOpen) setIsAchievementsOpen(false);
          else if (isLiveTranslatorOpen) setIsLiveTranslatorOpen(false);
          else if (isUpdatesOpen) setIsUpdatesOpen(false);
          else if (isLeaderboardOpen) setIsLeaderboardOpen(false);
          else if (isSettingsOpen) setIsSettingsOpen(false);
          else if (isMultiplayerOpen) setIsMultiplayerOpen(false);
          else if (isLevelEditorOpen) setIsLevelEditorOpen(false);
          else if (isMapSandboxOpen) setIsMapSandboxOpen(false);
          else if (isCommunityOpen) setIsCommunityOpen(false);
        }
        return;
      }

      const anyModalOpen =
        isMultiplayerOpen ||
        isSettingsOpen ||
        isLeaderboardOpen ||
        isLevelEditorOpen ||
        isMapSandboxOpen ||
        isCommunityOpen ||
        isUpdatesOpen ||
        isLegalModalOpen ||
        isAchievementsOpen ||
        isLiveTranslatorOpen ||
        isCheatMenuOpen ||
        isEasyModeSuggestionOpen;

      if (anyModalOpen) {
        if (tv.isBack && !e.repeat) {
          e.preventDefault();
          if (isEasyModeSuggestionOpen) {
            if (engineRef.current) {
              engineRef.current.dismissEasyModeSuggestion();
              if (!engineRef.current.isGameOver) {
                engineRef.current.isPaused = false;
                setIsPaused(false);
              }
            }
            setIsEasyModeSuggestionOpen(false);
          }
          else if (isCheatMenuOpen) setIsCheatMenuOpen(false);
          else if (isLegalModalOpen) setIsLegalModalOpen(false);
          else if (isAchievementsOpen) setIsAchievementsOpen(false);
          else if (isLiveTranslatorOpen) setIsLiveTranslatorOpen(false);
          else if (isUpdatesOpen) setIsUpdatesOpen(false);
          else if (isLeaderboardOpen) setIsLeaderboardOpen(false);
          else if (isSettingsOpen) setIsSettingsOpen(false);
          else if (isMultiplayerOpen) setIsMultiplayerOpen(false);
          else if (isLevelEditorOpen) setIsLevelEditorOpen(false);
          else if (isCommunityOpen) setIsCommunityOpen(false);
          return;
        }

        if (tv.isDirection) {
          const modalEl = document.querySelector<HTMLElement>('.fixed.inset-0.z-50');
          const dir = tv.actions.includes('up')
            ? 'up'
            : tv.actions.includes('down')
            ? 'down'
            : tv.actions.includes('left')
            ? 'left'
            : 'right';
          if (isRangeInput && (dir === 'left' || dir === 'right')) {
            return; // Let left/right adjust volume or sync rate sliders natively
          }
          if (modalEl && moveFocusWithDpad(modalEl, dir)) {
            e.preventDefault();
          }
          return;
        }

        if (
          tv.isConfirm &&
          target &&
          (target.tagName === 'BUTTON' || (target.tagName === 'INPUT' && inputType === 'checkbox')) &&
          (e.code === 'Select' || e.key === 'Select' || e.key === 'OK' || e.keyCode === 23)
        ) {
          e.preventDefault();
          target.click();
        }
        return;
      }

      // Secret Cheat Code Detection: "lula132026" (allowed both in-game and on SMW Overworld Map)
      if (e.key && e.key.length === 1) {
        cheatBufferRef.current = (cheatBufferRef.current + e.key.toLowerCase()).slice(-16);
        if (cheatBufferRef.current.endsWith('lula132026')) {
          activateCheat();
        }
      }

      if (isSmwMapOpen) {
        return;
      }

      // TV Info / Menu key opens Settings cleanly
      if (tv.isInfo && !e.repeat) {
        e.preventDefault();
        if (engineRef.current && hasStarted && !engineRef.current.isPaused && !isGameOver && !isMultiplayerMatchOver) {
          togglePauseGame();
        }
        setIsSettingsOpen(true);
        return;
      }

      // Menu / Overlay State: Splash, Pause, Game Over, Victory, Multiplayer Match Over
      const inMenuOverlay =
        !hasStarted || isPaused || isGameOver || isCampaignVictory || isMultiplayerMatchOver;

      if (inMenuOverlay) {
        if (isPaused && hasStarted && !isGameOver && !isMultiplayerMatchOver && (tv.isPause || tv.isBack)) {
          if (e.repeat) return;
          e.preventDefault();
          SoundEngine.get().resume();
          togglePauseGame();
          return;
        }
        if (
          isPaused &&
          hasStarted &&
          !isGameOver &&
          !isMultiplayerMatchOver &&
          tv.isSelect &&
          e.code !== 'Tab'
        ) {
          if (e.repeat) return;
          e.preventDefault();
          SoundEngine.get().resume();
          handleSelectAction();
          return;
        }

        const activeOverlayEl = !hasStarted
          ? splashOverlayRef.current
          : isPaused
          ? pauseOverlayRef.current
          : isMultiplayerMatchOver
          ? multiplayerOverOverlayRef.current
          : isGameOver
          ? gameOverOverlayRef.current
          : victoryOverlayRef.current;

        if (tv.isDirection && activeOverlayEl) {
          const dir = tv.actions.includes('up')
            ? 'up'
            : tv.actions.includes('down')
            ? 'down'
            : tv.actions.includes('left')
            ? 'left'
            : 'right';
          if (moveFocusWithDpad(activeOverlayEl, dir)) {
            e.preventDefault();
          }
          return;
        }

        if (tv.isConfirm || tv.actions.includes('jump')) {
          if (target && target.tagName === 'BUTTON' && activeOverlayEl?.contains(target)) {
            e.preventDefault();
            target.click();
            return;
          }
          if (!hasStarted) {
            e.preventDefault();
            handleStartGame();
            return;
          }
          if (isPaused && !isGameOver && !isMultiplayerMatchOver) {
            e.preventDefault();
            SoundEngine.get().resume();
            togglePauseGame();
            return;
          }
        }

        if (tv.actions.includes('restart') && !e.ctrlKey && !e.metaKey && hasStarted && engineRef.current) {
          SoundEngine.get().resume();
          if (multiplayerStatus.connected) {
            if (multiplayerStatus.transport === 'websocket' || multiplayerStatus.isHost) {
              multiplayerClient.startMultiplayerRematch();
              setIsGameOver(false);
              setIsStageClear(false);
              setIsPaused(false);
            }
          } else {
            engineRef.current.restartGame();
            setIsGameOver(false);
            setIsStageClear(false);
            setIsPaused(false);
          }
        }
        return;
      }

      // --- ACTIVE GAMEPLAY CONTROLS ---
      if (engineRef.current && engineRef.current.activeMessageBoxText !== null) {
        if (e.repeat) return;
        if (
          e.code === 'Enter' ||
          e.code === 'NumpadEnter' ||
          e.code === 'Space' ||
          e.code === 'Escape' ||
          tv.isPause ||
          tv.isBack ||
          tv.actions.includes('jump') ||
          tv.actions.includes('run') ||
          tv.actions.includes('spinJump')
        ) {
          e.preventDefault();
          SoundEngine.get().resume();
          engineRef.current.dismissMessageBox();
          return;
        }
      }

      // Pause / Unpause on Escape, P, Media Play/Pause, or TV Back/Return
      if (tv.isPause || tv.isBack) {
        if (e.repeat) return;
        e.preventDefault();
        SoundEngine.get().resume();
        togglePauseGame();
        return;
      }

      // Prevent Enter/Space/OK from accidentally clicking or scrolling via a focused HUD/toolbar element mid-jump
      if (
        target &&
        target !== canvasRef.current &&
        (target.tagName === 'BUTTON' ||
          target.tagName === 'A' ||
          target.getAttribute('role') === 'button' ||
          (target.tagName === 'INPUT' && ['button', 'checkbox', 'radio', 'range'].includes(inputType)))
      ) {
        target.blur();
        canvasRef.current?.focus({ preventScroll: true });
      }

      if (tv.shouldPreventDefault) {
        e.preventDefault();
      }

      SoundEngine.get().resume();

      const engine = engineRef.current;
      if (!engine || engine.isPaused) return;

      // Local 2P Co-op: route P2 keys strictly to P2 (never P1) with zero overlap
      if (localCoopEnabled) {
        const p2Action = resolveLocalCoopP2Key(rawKeyInput);
        if (p2Action) {
          e.preventDefault();
          engine.p2Controls[p2Action] = true;
          return;
        }
      }

      const isTvJumpInput = effectiveSmartTvMode || isTvHardwareKey;

      for (const action of tv.actions) {
        switch (action) {
          case 'left':
            engine.controls.left = true;
            if (effectiveSmartTvMode && smartTvAutoRun) engine.controls.run = true;
            setControls(c => ({ ...c, left: true, ...(effectiveSmartTvMode && smartTvAutoRun ? { run: true } : {}) }));
            break;
          case 'right':
            engine.controls.right = true;
            if (effectiveSmartTvMode && smartTvAutoRun) engine.controls.run = true;
            setControls(c => ({ ...c, right: true, ...(effectiveSmartTvMode && smartTvAutoRun ? { run: true } : {}) }));
            break;
          case 'up':
            engine.controls.up = true;
            setControls(c => ({ ...c, up: true }));
            break;
          case 'down':
            engine.controls.down = true;
            setControls(c => ({ ...c, down: true }));
            break;
          case 'jump':
            if (!e.repeat) {
              if (jumpReleaseTimerRef.current) {
                clearTimeout(jumpReleaseTimerRef.current);
                jumpReleaseTimerRef.current = null;
              }
              jumpKeyDownAtRef.current =
                typeof performance !== 'undefined' ? performance.now() : Date.now();
              tvRemoteJumpUsedRef.current = isTvJumpInput;
              engine.queueBufferedJump('jump', isTvJumpInput ? 10 : 0);
            }
            engine.controls.jump = true;
            setControls(c => ({ ...c, jump: true }));
            break;
          case 'spinJump':
            if (!e.repeat) {
              if (spinReleaseTimerRef.current) {
                clearTimeout(spinReleaseTimerRef.current);
                spinReleaseTimerRef.current = null;
              }
              spinKeyDownAtRef.current =
                typeof performance !== 'undefined' ? performance.now() : Date.now();
              engine.queueBufferedJump('spin', isTvJumpInput ? 10 : 0);
            }
            engine.controls.spinJump = true;
            setControls(c => ({ ...c, spinJump: true }));
            break;
          case 'run':
            manualRunHeldRef.current = true;
            if (effectiveSmartTvMode && smartTvAutoRun && engine.controls.run && !e.repeat) {
              // Pulse rising edge so Fireball / Tail Whip triggers even while TV Auto-Run is active
              engine.controls.run = false;
              requestAnimationFrame(() => {
                if (engineRef.current && !engineRef.current.isPaused) {
                  engineRef.current.controls.run = true;
                }
              });
            } else {
              engine.controls.run = true;
            }
            setControls(c => ({ ...c, run: true }));
            break;
          case 'select':
            engine.controls.select = true;
            setControls(c => ({ ...c, select: true }));
            if (!e.repeat && !engine.reservePowerUp) {
              handleSelectAction();
            }
            break;
        }
      }

      // Preserve Debug Mode & Quick Restart keys
      if (e.code === 'KeyB' || e.code === 'KeyE') {
        if (!e.repeat && engine.isDebugMode && !engine.isDebugLockedAtStageEnd()) {
          e.preventDefault();
          engine.toggleDebugPlacementCursor();
          setIsDebugPlacementActive(engine.isDebugPlacementActive);
          setDebugSelectedLabel(engine.getCurrentDebugPlaceable().label);
        }
      } else if (e.code === 'BracketLeft' && engine.isDebugMode && !engine.isDebugLockedAtStageEnd()) {
        e.preventDefault();
        const spec = engine.cycleDebugPlaceable(-1);
        setDebugSelectedLabel(spec.label);
      } else if (e.code === 'BracketRight' && engine.isDebugMode && !engine.isDebugLockedAtStageEnd()) {
        e.preventDefault();
        const spec = engine.cycleDebugPlaceable(1);
        setDebugSelectedLabel(spec.label);
      } else if (tv.actions.includes('restart') && !e.ctrlKey && !e.metaKey) {
        if (multiplayerStatus.connected) {
          if (multiplayerStatus.transport === 'websocket' || multiplayerStatus.isHost) {
            multiplayerClient.startMultiplayerRematch();
            setIsGameOver(false);
            setIsStageClear(false);
          }
        } else {
          engine.restartGame();
          setIsGameOver(false);
          setIsStageClear(false);
        }
      }
    };

    // Fallback for older Smart TV browsers that fire `keypress` without `keydown` on OK/Enter/Space
    const handleKeyPressFallback = (e: KeyboardEvent) => {
      if (isCommercialOpen || isEndingCreditsActive || isSmwMapOpen) return;
      const anyModalOpen =
        isMultiplayerOpen ||
        isSettingsOpen ||
        isLeaderboardOpen ||
        isLevelEditorOpen ||
        isCommunityOpen ||
        isUpdatesOpen ||
        isLegalModalOpen ||
        isAchievementsOpen ||
        isLiveTranslatorOpen ||
        isCheatMenuOpen ||
        isEasyModeSuggestionOpen;
      if (anyModalOpen) return;
      if (!hasStarted || isPaused || isGameOver || isCampaignVictory || isMultiplayerMatchOver) {
        return;
      }
      const engine = engineRef.current;
      if (!engine || engine.isPaused) return;

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (lastKeyDownSignatureRef.current && now - lastKeyDownSignatureRef.current.at < 45) {
        return;
      }

      const rawKeyInput = { code: e.code, key: e.key, keyCode: e.keyCode || e.which };
      if (localCoopEnabled && resolveLocalCoopP2Key(rawKeyInput)) {
        return;
      }
      const tv = resolveTvRemoteAction(rawKeyInput, {
        smartTvMode: smartTvMode || !smartTvExplicitOffRef.current,
        jumpWithUp: smartTvJumpWithUp,
        autoRun: smartTvAutoRun,
      });
      if (!tv.actions.includes('jump') && !tv.isConfirm) return;

      e.preventDefault();
      SoundEngine.get().resume();
      if (engine.activeMessageBoxText !== null) {
        engine.dismissMessageBox();
        return;
      }
      if (jumpReleaseTimerRef.current) {
        clearTimeout(jumpReleaseTimerRef.current);
      }
      jumpKeyDownAtRef.current = now;
      tvRemoteJumpUsedRef.current = true;
      engine.queueBufferedJump('jump', 10);
      engine.controls.jump = true;
      setControls(c => ({ ...c, jump: true }));
      jumpReleaseTimerRef.current = setTimeout(() => {
        if (engineRef.current) {
          engineRef.current.controls.jump = false;
        }
        setControls(c => ({ ...c, jump: false }));
        jumpReleaseTimerRef.current = null;
      }, 170);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      const rawKeyInput = { code: e.code, key: e.key, keyCode: e.keyCode };
      const isTvHardwareKey = isLikelySmartTvRemoteKey(rawKeyInput);
      const effectiveSmartTvMode = smartTvMode || (isTvHardwareKey && !smartTvExplicitOffRef.current);
      const tv = resolveTvRemoteAction(rawKeyInput, {
        smartTvMode: effectiveSmartTvMode,
        jumpWithUp: smartTvJumpWithUp,
        autoRun: smartTvAutoRun,
      });

      const inGameplay =
        hasStarted &&
        !isPaused &&
        !isGameOver &&
        !isCampaignVictory &&
        !isMultiplayerMatchOver &&
        !isSmwMapOpen &&
        !isCommercialOpen &&
        !isEndingCreditsActive;
      if (inGameplay && tv.shouldPreventDefault) {
        e.preventDefault();
      }

      if (localCoopEnabled) {
        const p2Action = resolveLocalCoopP2Key(rawKeyInput);
        if (p2Action) {
          if (inGameplay) e.preventDefault();
          engine.p2Controls[p2Action] = false;
          return;
        }
      }

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();

      for (const action of tv.actions) {
        switch (action) {
          case 'left':
            engine.controls.left = false;
            if (effectiveSmartTvMode && smartTvAutoRun && !engine.controls.right && !manualRunHeldRef.current) {
              engine.controls.run = false;
              setControls(c => ({ ...c, left: false, run: false }));
            } else {
              setControls(c => ({ ...c, left: false }));
            }
            break;
          case 'right':
            engine.controls.right = false;
            if (effectiveSmartTvMode && smartTvAutoRun && !engine.controls.left && !manualRunHeldRef.current) {
              engine.controls.run = false;
              setControls(c => ({ ...c, right: false, run: false }));
            } else {
              setControls(c => ({ ...c, right: false }));
            }
            break;
          case 'up':
            engine.controls.up = false;
            setControls(c => ({ ...c, up: false }));
            break;
          case 'down':
            engine.controls.down = false;
            setControls(c => ({ ...c, down: false }));
            break;
          case 'jump': {
            const heldMs = Math.max(0, now - jumpKeyDownAtRef.current);
            const isTvTap = effectiveSmartTvMode || tvRemoteJumpUsedRef.current;
            const releaseDelayMs = isTvTap && heldMs < 110
              ? Math.max(40, Math.round(175 - heldMs))
              : heldMs < 20
              ? 22
              : 0;
            if (releaseDelayMs > 0 && inGameplay && !engine.isPaused) {
              if (jumpReleaseTimerRef.current) {
                clearTimeout(jumpReleaseTimerRef.current);
              }
              jumpReleaseTimerRef.current = setTimeout(() => {
                if (engineRef.current) {
                  engineRef.current.controls.jump = false;
                }
                setControls(c => ({ ...c, jump: false }));
                jumpReleaseTimerRef.current = null;
              }, releaseDelayMs);
            } else {
              if (jumpReleaseTimerRef.current) {
                clearTimeout(jumpReleaseTimerRef.current);
                jumpReleaseTimerRef.current = null;
              }
              engine.controls.jump = false;
              setControls(c => ({ ...c, jump: false }));
            }
            break;
          }
          case 'spinJump': {
            const heldMs = Math.max(0, now - spinKeyDownAtRef.current);
            const releaseDelayMs = (effectiveSmartTvMode || isTvHardwareKey) && heldMs < 110
              ? Math.max(40, Math.round(175 - heldMs))
              : heldMs < 20
              ? 22
              : 0;
            if (releaseDelayMs > 0 && inGameplay && !engine.isPaused) {
              if (spinReleaseTimerRef.current) {
                clearTimeout(spinReleaseTimerRef.current);
              }
              spinReleaseTimerRef.current = setTimeout(() => {
                if (engineRef.current) {
                  engineRef.current.controls.spinJump = false;
                }
                setControls(c => ({ ...c, spinJump: false }));
                spinReleaseTimerRef.current = null;
              }, releaseDelayMs);
            } else {
              if (spinReleaseTimerRef.current) {
                clearTimeout(spinReleaseTimerRef.current);
                spinReleaseTimerRef.current = null;
              }
              engine.controls.spinJump = false;
              setControls(c => ({ ...c, spinJump: false }));
            }
            break;
          }
          case 'run':
            manualRunHeldRef.current = false;
            if (!(effectiveSmartTvMode && smartTvAutoRun && (engine.controls.left || engine.controls.right))) {
              engine.controls.run = false;
              setControls(c => ({ ...c, run: false }));
            }
            break;
          case 'select':
            engine.controls.select = false;
            setControls(c => ({ ...c, select: false }));
            break;
        }
      }
    };

    const handleGestureAudioUnlock = () => {
      if (!isCommercialOpen) {
        SoundEngine.get().resume();
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) clearAllInputs();
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keypress', handleKeyPressFallback, true);
    window.addEventListener('keyup', handleKeyUp, true);
    window.addEventListener('pointerdown', handleGestureAudioUnlock, { passive: true, capture: true });
    window.addEventListener('touchstart', handleGestureAudioUnlock, { passive: true, capture: true });
    window.addEventListener('blur', clearAllInputs);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (jumpReleaseTimerRef.current) {
        clearTimeout(jumpReleaseTimerRef.current);
        jumpReleaseTimerRef.current = null;
      }
      if (spinReleaseTimerRef.current) {
        clearTimeout(spinReleaseTimerRef.current);
        spinReleaseTimerRef.current = null;
      }
      if (pointerJumpReleaseTimerRef.current) {
        clearTimeout(pointerJumpReleaseTimerRef.current);
        pointerJumpReleaseTimerRef.current = null;
      }
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keypress', handleKeyPressFallback, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      window.removeEventListener('pointerdown', handleGestureAudioUnlock, { capture: true });
      window.removeEventListener('touchstart', handleGestureAudioUnlock, { capture: true });
      window.removeEventListener('blur', clearAllInputs);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [
    isCommercialOpen,
    isEndingCreditsActive,
    hasStarted,
    isPaused,
    isGameOver,
    isCampaignVictory,
    isMultiplayerMatchOver,
    isCheatMenuOpen,
    isMultiplayerOpen,
    isSettingsOpen,
    isLeaderboardOpen,
    isLevelEditorOpen,
    isCommunityOpen,
    isUpdatesOpen,
    isLegalModalOpen,
    isAchievementsOpen,
    isLiveTranslatorOpen,
    isEasyModeSuggestionOpen,
    isSmwMapOpen,
    smartTvMode,
    smartTvJumpWithUp,
    smartTvAutoRun,
    localCoopEnabled,
    multiplayerStatus.connected,
    multiplayerStatus.isHost,
    multiplayerStatus.transport,
    activateCheat,
    togglePauseGame,
    handleSelectAction,
  ]);

  // Gamepad API Polling (blocked while in menus/overlays — R1.16.UF.4)
  const pollGamepad = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const gamepads = navigator.getGamepads();
    const gp = gamepads[0];
    if (!gp || !engineRef.current) return;

    const engine = engineRef.current;
    const anyModalOpen =
      isSettingsOpen ||
      isLeaderboardOpen ||
      isCheatMenuOpen ||
      isMultiplayerOpen ||
      isLevelEditorOpen ||
      isCommunityOpen ||
      isUpdatesOpen ||
      isLegalModalOpen ||
      isAchievementsOpen ||
      isLiveTranslatorOpen ||
      isEasyModeSuggestionOpen;

    if (
      isCommercialOpen ||
      isEndingCreditsActive ||
      !hasStarted ||
      !engine.isGameStarted ||
      isSmwMapOpen ||
      isGameOver ||
      isCampaignVictory ||
      isMultiplayerMatchOver ||
      anyModalOpen
    ) {
      engine.controls.left = false;
      engine.controls.right = false;
      engine.controls.up = false;
      engine.controls.down = false;
      engine.controls.jump = false;
      engine.controls.spinJump = false;
      engine.controls.run = false;
      engine.controls.select = false;
      engine.controls.pause = false;
      prevGamepadSelectRef.current = false;
      return;
    }

    const btnStart = gp.buttons[9]?.pressed || false;
    const btnSelect = gp.buttons[8]?.pressed || false;
    if (btnStart && !engine.controls.pause) {
      engine.togglePause();
      setIsPaused(engine.isPaused);
    }

    if (engine.isPaused) {
      if (btnSelect && !prevGamepadSelectRef.current) {
        handleSelectAction();
      }
      prevGamepadSelectRef.current = btnSelect;
      engine.controls.left = false;
      engine.controls.right = false;
      engine.controls.up = false;
      engine.controls.down = false;
      engine.controls.jump = false;
      engine.controls.spinJump = false;
      engine.controls.run = false;
      engine.controls.select = false;
      engine.controls.pause = btnStart;
      return;
    }

    // D-Pad / Thumbstick
    const axisX = gp.axes[0] || 0;
    const axisY = gp.axes[1] || 0;
    const dpadLeft = gp.buttons[14]?.pressed || axisX < -0.4;
    const dpadRight = gp.buttons[15]?.pressed || axisX > 0.4;
    const dpadUp = gp.buttons[12]?.pressed || axisY < -0.4;
    const dpadDown = gp.buttons[13]?.pressed || axisY > 0.4;

    // A button (button 0), B button (button 1 or 2), Spin Jump (button 3), Select (button 8), Start (button 9)
    const btnA = gp.buttons[0]?.pressed || false;
    const btnB = gp.buttons[1]?.pressed || gp.buttons[2]?.pressed || false;
    const btnSpin = gp.buttons[3]?.pressed || false;

    prevGamepadSelectRef.current = btnSelect;
    engine.controls.left = dpadLeft;
    engine.controls.right = dpadRight;
    engine.controls.up = dpadUp;
    engine.controls.down = dpadDown;
    engine.controls.jump = btnA;
    engine.controls.spinJump = btnSpin;
    engine.controls.run = btnB;
    engine.controls.select = btnSelect;
    engine.controls.pause = btnStart;
  }, [
    isCommercialOpen,
    isEndingCreditsActive,
    hasStarted,
    isSmwMapOpen,
    isGameOver,
    isCampaignVictory,
    isMultiplayerMatchOver,
    isSettingsOpen,
    isLeaderboardOpen,
    isCheatMenuOpen,
    isMultiplayerOpen,
    isLevelEditorOpen,
    isCommunityOpen,
    isUpdatesOpen,
    isLegalModalOpen,
    isAchievementsOpen,
    isLiveTranslatorOpen,
    isEasyModeSuggestionOpen,
    handleSelectAction,
  ]);

  // Main Game Loop (60 FPS) — Freezes canvas rendering & RAF loop completely while paused
  useEffect(() => {
    if (isPaused) {
      // Keep listening only for Gamepad Start button while paused so controller users can unpause
      const gamepadPauseTimer = window.setInterval(() => {
        pollGamepad();
        if (engineRef.current && !engineRef.current.isPaused) {
          setIsPaused(false);
        }
      }, 120);
      return () => clearInterval(gamepadPauseTimer);
    }

    let animationFrameId: number;
    let uiTimer = 0;
    lastTimeRef.current = performance.now();

    const loop = (timestamp: number) => {
      const deltaMs = Math.min(32, timestamp - lastTimeRef.current);
      lastTimeRef.current = timestamp;

      const engine = engineRef.current;
      const canvas = canvasRef.current;

      if (engine && canvas) {
        // Poll Gamepad
        pollGamepad();

        if (engine.isPaused) {
          setIsPaused(true);
          return;
        }

        // Update Physics & Game State (freeze background stage loop while SMW Overworld Map is open)
        if (!isSmwMapOpen) {
          engine.update(deltaMs);
          tileMapRef.current.syncFromEngine(engine);
          playerRef.current.syncFromEngine(engine);
          goombasRef.current = engine.enemies
            .filter(enemy => enemy.type === 'goomba')
            .map(enemy => Goomba.fromEnemy(enemy));
          koopaTroopasRef.current = engine.enemies
            .filter(enemy => enemy.type === 'koopa' || enemy.type === 'red_koopa')
            .map(enemy => KoopaTroopa.fromEnemy(enemy));
          piranhaPlantsRef.current = engine.enemies
            .filter(enemy => enemy.type === 'piranha')
            .map(enemy => PiranhaPlant.fromEnemy(enemy));
          questionBlocksRef.current = tileMapRef.current.getQuestionBlocks();

          // Render Canvas
          const ctx = canvas.getContext('2d');
          if (ctx) {
            engine.render(ctx);
          }

          // Throttle UI React state updates to ~10 times per second for smooth DOM performance
          uiTimer += deltaMs;
          if (uiTimer >= 100) {
            uiTimer = 0;
            setStats({ ...engine.stats, isNewHighScore: engine.isNewHighScore });
            setLastSavedRank(engine.lastSavedRank);
            setMarioPower(engine.marioPower);
            setIsPaused(engine.isPaused);
            setIsGameOver(engine.isGameOver);
            setIsStageClear(engine.isStageClear);
            setIsKeyholeTransition(engine.keyholeTransitionActive);
            setWaitingForPlayersFinish(engine.waitingForPlayersFinish);
            setWaitingPlayersNames([...engine.waitingPlayersNames]);
            setStageArrivalNotice(engine.stageArrivalNotice);
            setAllPlayersClearedReady(engine.allPlayersClearedReady);
            setLocalStageCleared(engine.localStageCleared);
            setIsCampaignVictory(engine.isCampaignVictory);
            setIsEndingCreditsActive(engine.isEndingCreditsActive);
            setIsSmwModeActive(engine.gameMode === 'smw_world_map');
            setActiveSmwNodeId(engine.getActiveSmwNodeId());
            setIsMultiplayerMatchOver(engine.isMultiplayerMatchOver);
            setMultiplayerMatchResult(engine.multiplayerMatchResult);
            setIsCustomLevelActive(Boolean(engine.level?.isCustom));
            setIsCheatActive(engine.isCheatActive);
            setIsDebugMode(engine.isDebugMode);
            setIsDebugPlacementActive(engine.isDebugPlacementActive);
            setDebugCoords({ x: engine.marioX, y: engine.marioY });
            setDebugSelectedLabel(engine.getCurrentDebugPlaceable().label);
            setIsIllegalInstructionBug(engine.isIllegalInstructionBug);
            if (
              !multiplayerClient.getStatus().connected &&
              engine.isEasyModeSuggestionActive &&
              (engine.difficulty === 'normal' || engine.difficulty === 'hard') &&
              (engine.isGameOver || (engine.marioState !== 'dead' && engine.intermissionTimer <= 0))
            ) {
              if (!engine.isGameOver && !engine.isPaused) {
                engine.isPaused = true;
                setIsPaused(true);
              }
              setIsEasyModeSuggestionOpen(true);
            }
          }
        }
      }

      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationFrameId);
  }, [isPaused, isSmwMapOpen, pollGamepad]);

  // Audio Controls Handlers
  const toggleMute = () => {
    const sound = SoundEngine.get();
    sound.toggleMute();
    setSoundStatus(sound.getStatus());
  };

  const toggleMusic = () => {
    const sound = SoundEngine.get();
    sound.toggleMusic();
    setSoundStatus(sound.getStatus());
  };

  const handleVolumeChange = (vol: number) => {
    const sound = SoundEngine.get();
    sound.setVolume(vol);
    setSoundStatus(sound.getStatus());
  };

  const handleSelectLevel = (level: LevelData) => {
    if (!canSwitchGameMode(getModePolicyInput())) {
      setCheatToast('Troca de modo/fase bloqueada após iniciar a partida! Disponível apenas no Modo Desenvolvedor ou usando o Editor.');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    if (multiplayerStatus.connected && multiplayerStatus.transport === 'firebase' && !multiplayerStatus.isHost) {
      setCheatToast('Apenas o anfitrião pode escolher a fase da sala!');
      setTimeout(() => setCheatToast(''), 3000);
      return;
    }
    if (engineRef.current) {
      engineRef.current.isPaused = false;
      engineRef.current.gameMode = level.smwNodeId
        ? 'smw_world_map'
        : level.singleplayerWorld
        ? 'singleplayer'
        : 'classic';
      if (engineRef.current.isFiniteLivesEnforcedMode(level)) {
        engineRef.current.isEditorImmortality = false;
        engineRef.current.infiniteLives = false;
      }
      engineRef.current.loadLevel(level, true, false);
      setStats({ ...engineRef.current.stats });
      setHasStarted(true);
      setIsCustomLevelActive(false);
      setIsPaused(false);
      setIsGameOver(false);
      setIsStageClear(false);
      setIsCampaignVictory(false);
      setIsSmwMapOpen(false);
      setIsSmwModeActive(Boolean(level.smwNodeId));
    }
  };

  const deactivateWorldOnlineMode = useCallback(() => {
    if (!isWorldOnlineModeRef.current && !engineRef.current?.isWorldOnlineMode) return;
    isWorldOnlineModeRef.current = false;
    setIsWorldOnlineMode(false);
    setWorldOnlineMissingWorlds([]);
    setWorldOnlineMissingPrompt(null);
    activeWorldOnlineStageRef.current = null;
    if (engineRef.current) {
      engineRef.current.isWorldOnlineMode = false;
    }
    if (offlineWorldMapBackupRef.current) {
      setWorldMapConfig(offlineWorldMapBackupRef.current.worldMapConfig);
      setIsCustomWorldMapLoaded(offlineWorldMapBackupRef.current.isCustomWorldMapLoaded);
      offlineWorldMapBackupRef.current = null;
    } else {
      setWorldMapConfig(getDefaultWorldMapJson());
      setIsCustomWorldMapLoaded(false);
    }
  }, []);

  const handleWarpToSpecificStage = useCallback(
    (stageId: string) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (multiplayerStatus.connected && multiplayerStatus.transport === 'firebase' && !multiplayerStatus.isHost) {
        setCheatToast('Apenas o anfitrião pode trocar a fase da sala!');
        setTimeout(() => setCheatToast(''), 3000);
        return;
      }

      SoundEngine.get().resume();
      deactivateWorldOnlineMode();
      engine.activateCheatMode();
      setIsCheatActive(true);
      setIsSmwMapOpen(false);
      setSmwCastleSaveTitle(null);
      setSmwJustClearedNodeId(null);
      setIsCustomLevelActive(false);
      setIsPaused(false);
      setIsGameOver(false);
      setIsStageClear(false);
      setIsCampaignVictory(false);
      setHasStarted(true);
      manualRunHeldRef.current = false;
      setControls({
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        spinJump: false,
        run: false,
        select: false,
        pause: false,
      });

      const isSmwStage =
        stageId.startsWith('wiki-') ||
        SMW_DEV_ONLY_SWITCH_PALACES.some(p => p.id === stageId);

      if (isSmwStage) {
        engine.yellowSwitchUnlocked = smwProgress.yellowSwitchUnlocked;
        engine.greenSwitchUnlocked = Boolean(smwProgress.greenSwitchUnlocked);
        engine.redSwitchUnlocked = Boolean(smwProgress.redSwitchUnlocked);
        engine.pinkSwitchUnlocked = Boolean(smwProgress.pinkSwitchUnlocked);
        engine.blueSwitchUnlocked = Boolean(smwProgress.blueSwitchUnlocked);
        engine.goalPointsWallet = smwProgress.goalPointsWallet ?? 0;
        engine.stats.goalPointsWallet = engine.goalPointsWallet;
        const smwStage = createSmwWikiWorldStage(stageId);
        engine.startSmwStage(smwStage, false);
        setIsSmwModeActive(true);
        setActiveSmwNodeId(stageId);
        setStats({ ...engine.stats, isNewHighScore: false });
        setMarioPower(engine.marioPower);
        setCheatToast(`Modo Dev: ${smwStage.biomeLabel || smwStage.name}`);
        setTimeout(() => setCheatToast(''), 3500);
        return;
      }

      let classicLevel: LevelData;
      switch (stageId) {
        case 'secret-vault':
          classicLevel = createSecretVault();
          break;
        case 'world-1-2':
          classicLevel = createWorld1_2();
          break;
        case 'world-2-2':
          classicLevel = createWorld2_2();
          break;
        case 'world-ghost':
          classicLevel = createWorldGhostHouse();
          break;
        case 'world-1-4':
          classicLevel = createWorld1_4();
          break;
        case 'world-1-1':
        default:
          classicLevel = createWorld1_1();
          break;
      }
      engine.isPaused = false;
      engine.gameMode = 'classic';
      engine.isGameStarted = true;
      engine.loadLevel(classicLevel, true, false);
      setIsSmwModeActive(false);
      setStats({ ...engine.stats, isNewHighScore: false });
      setMarioPower(engine.marioPower);
      setCheatToast(`Modo Dev: ${classicLevel.biomeLabel || classicLevel.name}`);
      setTimeout(() => setCheatToast(''), 3500);
    },
    [multiplayerStatus.connected, multiplayerStatus.isHost, multiplayerStatus.transport, smwProgress, deactivateWorldOnlineMode]
  );

  const openLevelEditor = useCallback(() => {
    if (!isExtensionEnabled(extensionsState.states, 'lunar_magic_editor')) {
      setCheatToast('Extensão Editor de Fases Lunar Magic desativada pelo administrador burocrata.');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    if (!canOpenLevelEditor(getModePolicyInput())) {
      setCheatToast('Editor de Fases bloqueado após iniciar a partida! Disponível apenas no Modo Desenvolvedor ou usando o Editor.');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    const engine = engineRef.current;
    if (engine) {
      engine.controls = {
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        run: false,
        pause: false,
      };
      if (hasStarted && !engine.isPaused && !engine.isGameOver && !engine.isMultiplayerMatchOver) {
        engine.togglePause();
        setIsPaused(true);
      }
    }
    setControls({
      left: false,
      right: false,
      up: false,
      down: false,
      jump: false,
      run: false,
      pause: false,
    });
    setIsSettingsOpen(false);
    setIsUpdatesOpen(false);
    setIsLevelEditorOpen(true);
  }, [extensionsState.states, hasStarted, getModePolicyInput]);

  const handlePlayCustomLevel = useCallback(
    (
      level: LevelData,
      options?: { immortality?: boolean; entryOverrides?: Partial<StageEntryContext> }
    ) => {
      if (multiplayerStatus.connected) {
        setCheatToast('Saia da sala multiplayer para testar fases personalizadas!');
        setTimeout(() => setCheatToast(''), 3500);
        return;
      }
      const immortal = options?.immortality ?? editorImmortality;
      const sanitizedLevel = sanitizeCustomLevelEntities(level).level;
      setEditorImmortality(immortal);
      SoundEngine.get().resume();
      deactivateWorldOnlineMode();
      setIsLevelEditorOpen(false);
      setIsSettingsOpen(false);
      setIsUpdatesOpen(false);
      setIsCampaignVictory(false);
      setIsMultiplayerMatchOver(false);
      setHasStarted(true);
      setIsCustomLevelActive(true);
      setActiveCommunityLevel(null);
      setIsSmwMapOpen(false);
      setIsSmwModeActive(false);
      if (engineRef.current) {
        engineRef.current.registerCustomLevels(customLevels);
        engineRef.current.playCustomLevel(sanitizedLevel, immortal, options?.entryOverrides);
        setIsPaused(false);
        setIsGameOver(false);
        setIsStageClear(false);
        setStats({ ...engineRef.current.stats, isNewHighScore: false });
        setMarioPower(engineRef.current.marioPower);
      }
    },
    [multiplayerStatus.connected, editorImmortality, customLevels, deactivateWorldOnlineMode]
  );

  const handlePlayCustomCampaign = useCallback(
    (levels: LevelData[], options?: { immortality?: boolean }) => {
      if (multiplayerStatus.connected) {
        setCheatToast('Saia da sala multiplayer para jogar sua campanha personalizada!');
        setTimeout(() => setCheatToast(''), 3500);
        return;
      }
      if (!levels || levels.length === 0) return;
      const immortal = options?.immortality ?? editorImmortality;
      const sanitizedLevels = levels.map(l => sanitizeCustomLevelEntities(l).level);
      setEditorImmortality(immortal);
      SoundEngine.get().resume();
      deactivateWorldOnlineMode();
      setIsLevelEditorOpen(false);
      setIsSettingsOpen(false);
      setIsUpdatesOpen(false);
      setIsCampaignVictory(false);
      setIsMultiplayerMatchOver(false);
      setHasStarted(true);
      setIsCustomLevelActive(true);
      setActiveCommunityLevel(null);
      setIsSmwMapOpen(false);
      setIsSmwModeActive(false);
      if (engineRef.current) {
        engineRef.current.registerCustomLevels(customLevels);
        engineRef.current.startCustomCampaign(sanitizedLevels, immortal);
        setIsPaused(false);
        setIsGameOver(false);
        setIsStageClear(false);
        setStats({ ...engineRef.current.stats, isNewHighScore: false });
        setMarioPower(engineRef.current.marioPower);
      }
    },
    [multiplayerStatus.connected, editorImmortality, customLevels, deactivateWorldOnlineMode]
  );

  const handleOpenCommunityMode = useCallback(() => {
    if (ownModerationStatus?.status === 'suspended') {
      setCheatToast('Conta suspensa pela moderação burocrata: acesso à Comunidade restrito.');
      setTimeout(() => setCheatToast(''), 3600);
      return;
    }
    if (!isExtensionEnabled(extensionsState.states, 'lunar_magic_editor')) {
      setCheatToast('Extensão Editor & Comunidade desativada pelo administrador burocrata.');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    if (multiplayerStatus.connected) {
      setCheatToast('Desconecte do multiplayer para explorar as Fases da Comunidade!');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    if (!isCustomLevelActive && !activeCommunityLevel && !canSwitchGameMode(getModePolicyInput())) {
      setCheatToast('Troca de modo bloqueada após iniciar a partida! Disponível apenas no Modo Desenvolvedor ou usando o Editor.');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    const engine = engineRef.current;
    if (engine && hasStarted && !engine.isPaused && !engine.isGameOver && !engine.isCampaignVictory) {
      engine.togglePause();
      setIsPaused(true);
    }
    setIsSettingsOpen(false);
    setIsLevelEditorOpen(false);
    setIsUpdatesOpen(false);
    setIsCommunityOpen(true);
  }, [extensionsState.states, multiplayerStatus.connected, isCustomLevelActive, activeCommunityLevel, getModePolicyInput, hasStarted, ownModerationStatus?.status]);

  const handlePlayCommunityLevel = useCallback(
    (record: CommunityLevelRecord) => {
      if (multiplayerStatus.connected) {
        setCheatToast('Saia da sala multiplayer para jogar fases da comunidade!');
        setTimeout(() => setCheatToast(''), 3500);
        return;
      }
      const sanitizedLevel = sanitizeCustomLevelEntities(record.level).level;
      SoundEngine.get().resume();
      deactivateWorldOnlineMode();
      setIsCommunityOpen(false);
      setIsLevelEditorOpen(false);
      setIsSettingsOpen(false);
      setIsUpdatesOpen(false);
      setIsCampaignVictory(false);
      setIsMultiplayerMatchOver(false);
      setHasStarted(true);
      setIsCustomLevelActive(true);
      setActiveCommunityLevel(record);
      setIsSmwMapOpen(false);
      setIsSmwModeActive(false);
      if (engineRef.current) {
        engineRef.current.playCommunityLevel(sanitizedLevel, {
          docId: record.docId,
          authorName: record.authorName,
        });
        setIsPaused(false);
        setIsGameOver(false);
        setIsStageClear(false);
        setStats({ ...engineRef.current.stats, isNewHighScore: false });
        setMarioPower(engineRef.current.marioPower);
      }
      void recordCommunityLevelPlay(record.docId);
    },
    [multiplayerStatus.connected, deactivateWorldOnlineMode]
  );

  const handleOpenEditorWithCommunityLevel = useCallback(
    (initialLevel?: LevelData) => {
      if (initialLevel) {
        if (customLevels.length >= EDITOR_MAX_CUSTOM_LEVELS) {
          setCheatToast(`Limite de ${EDITOR_MAX_CUSTOM_LEVELS} fases no editor atingido. Apague uma para editar uma cópia.`);
          setTimeout(() => setCheatToast(''), 3500);
        } else {
          const copy = cloneLevelData(sanitizeCustomLevelEntities(initialLevel).level);
          copy.id = `community-copy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          copy.name = `${(initialLevel.name || 'FASE').slice(0, 14)} (Cópia)`;
          copy.isCustom = true;
          const nextLevels = [...customLevels, copy];
          setCustomLevels(nextLevels);
          setActiveCustomLevelId(copy.id);
        }
      }
      setIsCommunityOpen(false);
      openLevelEditor();
    },
    [customLevels, openLevelEditor]
  );

  const handleCompleteEndingCredits = useCallback(() => {
    const engine = engineRef.current;
    const source = engine?.endingCreditsSource ?? null;
    if (engine) {
      engine.finishEndingCredits();
      setIsEndingCreditsActive(false);
      setIsCampaignVictory(engine.isCampaignVictory);
      setStats({ ...engine.stats, isNewHighScore: engine.isNewHighScore });
    } else {
      setIsEndingCreditsActive(false);
    }
    if (source === 'smw_world_map') {
      setIsSmwModeActive(true);
      setIsSmwMapOpen(true);
    }
    manualRunHeldRef.current = false;
    setControls({
      left: false,
      right: false,
      up: false,
      down: false,
      jump: false,
      spinJump: false,
      run: false,
      select: false,
      pause: false,
    });
  }, []);

  const handleResetSmwToLastSavedPoint = useCallback(
    (options?: { keepEasyDifficulty?: boolean }) => {
      const slots = loadSmwSaveSlots();
      const resolved = resolveSmwGameOverResetProgress(
        slots,
        lastSmwSaveSlotIndexRef.current
      );
      const cfg = worldMapConfigRef.current;
      const firstIsland =
        cfg.islands.find(i => i.id === cfg.defaultIslandId) || cfg.islands[0];
      const nextProgress = resolved.loadedFromSlot
        ? resolved.progress
        : {
            ...resolved.progress,
            selectedNodeId:
              firstIsland?.nodes[0]?.id || resolved.progress.selectedNodeId,
            selectedIslandId:
              firstIsland?.id || resolved.progress.selectedIslandId,
          };

      if (resolved.loadedFromSlot) {
        lastSmwSaveSlotIndexRef.current = resolved.loadedFromSlot.slotIndex;
      }

      SoundEngine.get().stopMusic();
      setSmwProgress(nextProgress);
      setSmwSaveSlots(slots);
      setSmwJustClearedNodeId(null);
      setSmwCastleSaveTitle(null);
      setActiveSmwNodeId(null);
      setIsPaused(false);
      setIsGameOver(false);
      setIsStageClear(false);
      setIsCampaignVictory(false);
      setIsEndingCreditsActive(false);
      setIsEasyModeSuggestionOpen(false);
      setHasStarted(true);
      setIsSmwModeActive(true);
      setIsSmwMapOpen(true);
      manualRunHeldRef.current = false;
      setControls({
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        spinJump: false,
        run: false,
        select: false,
        pause: false,
      });

      const engine = engineRef.current;
      if (engine) {
        engine.returnToSmwOverworldState({ resetRunTracking: true });
        engine.yellowSwitchUnlocked = nextProgress.yellowSwitchUnlocked;
        engine.greenSwitchUnlocked = Boolean(nextProgress.greenSwitchUnlocked);
        engine.redSwitchUnlocked = Boolean(nextProgress.redSwitchUnlocked);
        engine.pinkSwitchUnlocked = Boolean(nextProgress.pinkSwitchUnlocked);
        engine.blueSwitchUnlocked = Boolean(nextProgress.blueSwitchUnlocked);
        engine.goalPointsWallet = nextProgress.goalPointsWallet ?? 0;
        engine.stats.goalPointsWallet = engine.goalPointsWallet;

        if (resolved.loadedFromSlot) {
          const savedLives = Math.max(1, resolved.loadedFromSlot.lives);
          engine.stats.lives = options?.keepEasyDifficulty
            ? Math.max(5, savedLives)
            : savedLives;
          engine.stats.score = Math.max(0, resolved.loadedFromSlot.score);
          engine.marioPower =
            options?.keepEasyDifficulty || engine.difficulty === 'easy'
              ? 'super'
              : 'small';
        } else {
          const fallbackLives =
            options?.keepEasyDifficulty || engine.difficulty === 'easy'
              ? 5
              : engine.difficulty === 'hard'
              ? 1
              : 3;
          engine.stats.lives = engine.infiniteLives ? 99 : fallbackLives;
          engine.stats.score = 0;
          engine.stats.coins = 0;
          engine.reservePowerUp = null;
          engine.stats.reservePowerUp = null;
          engine.marioPower =
            options?.keepEasyDifficulty || engine.difficulty === 'easy'
              ? 'super'
              : 'small';
        }
        setStats({ ...engine.stats, isNewHighScore: false });
        setLastSavedRank(null);
        setMarioPower(engine.marioPower);
      }

      setCheatToast(
        resolved.loadedFromSlot
          ? `Game Over! Voltando ao último ponto salvo no World (Slot ${resolved.loadedFromSlot.slotIndex + 1}).`
          : 'Game Over! Reiniciando do início do Modo World.'
      );
      setTimeout(() => setCheatToast(''), 3800);
    },
    []
  );

  useEffect(() => {
    handleResetSmwToLastSavedPointRef.current = handleResetSmwToLastSavedPoint;
  }, [handleResetSmwToLastSavedPoint]);

  const handleReturnToMainMenu = useCallback(() => {
    if (!canExitToMainMenu(getModePolicyInput())) {
      setCheatToast('Troca de modo bloqueada após iniciar a partida! Disponível apenas no Modo Desenvolvedor ou usando o Editor.');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    if (
      isSmwModeActive &&
      (isGameOver ||
        (engineRef.current &&
          (engineRef.current.isGameOver || engineRef.current.stats.lives <= 0)))
    ) {
      const slots = loadSmwSaveSlots();
      const resolved = resolveSmwGameOverResetProgress(
        slots,
        lastSmwSaveSlotIndexRef.current
      );
      setSmwProgress(resolved.progress);
    }
    deactivateWorldOnlineMode();
    setIsLevelEditorOpen(false);
    setIsCommunityOpen(false);
    setIsSettingsOpen(false);
    setIsUpdatesOpen(false);
    setIsCheatMenuOpen(false);
    setIsEasyModeSuggestionOpen(false);
    setIsSmwMapOpen(false);
    setIsSmwModeActive(false);
    setSmwJustClearedNodeId(null);
    setSmwCastleSaveTitle(null);
    setSmwSaveSlots(loadSmwSaveSlots());
    setIsPaused(false);
    setIsGameOver(false);
    setIsStageClear(false);
    setIsCampaignVictory(false);
    setIsEndingCreditsActive(false);
    setHasStarted(false);
    setIsCustomLevelActive(false);
    setActiveCommunityLevel(null);
    manualRunHeldRef.current = false;
    setControls({
      left: false,
      right: false,
      up: false,
      down: false,
      jump: false,
      run: false,
      pause: false,
    });
    if (engineRef.current) {
      engineRef.current.exitToMainMenu();
      setStats({ ...engineRef.current.stats, isNewHighScore: false });
      setMarioPower(engineRef.current.marioPower);
    } else {
      SoundEngine.get().stopMusic();
    }
  }, [getModePolicyInput, isSmwModeActive, isGameOver]);

  const handleRestart = () => {
    SoundEngine.get().resume();
    if (multiplayerStatus.connected) {
      if (multiplayerStatus.transport === 'websocket' || multiplayerStatus.isHost) {
        if (engineRef.current) engineRef.current.isPaused = false;
        multiplayerClient.startMultiplayerRematch();
        setIsPaused(false);
        setIsGameOver(false);
        setIsStageClear(false);
      } else {
        setCheatToast('Apenas o anfitrião pode reiniciar a partida da sala!');
        setTimeout(() => setCheatToast(''), 3000);
      }
      return;
    }
    if (
      engineRef.current &&
      engineRef.current.gameMode === 'smw_world_map' &&
      (engineRef.current.isGameOver || engineRef.current.stats.lives <= 0 || isGameOver)
    ) {
      handleResetSmwToLastSavedPoint();
      return;
    }
    if (engineRef.current) {
      setIsEasyModeSuggestionOpen(false);
      engineRef.current.restartGame();
      setIsPaused(false);
      setIsGameOver(false);
      setIsStageClear(false);
    }
  };

  const handleAcceptEasyModeSuggestion = () => {
    const engine = engineRef.current;
    setIsEasyModeSuggestionOpen(false);
    if (!engine) return;
    const wasGameOver = engine.isGameOver;
    engine.acceptEasyModeSuggestion();
    setDifficulty('easy');
    if (wasGameOver && engine.gameMode === 'smw_world_map') {
      handleResetSmwToLastSavedPoint({ keepEasyDifficulty: true });
      setCheatToast('Modo Fácil ativado! Voltando ao último ponto salvo no World com 5 vidas.');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    if (wasGameOver) {
      engine.restartGame();
      setIsGameOver(false);
      setIsStageClear(false);
      setIsPaused(false);
    } else {
      engine.isPaused = false;
      setIsPaused(false);
    }
    setStats({ ...engine.stats, isNewHighScore: engine.isNewHighScore });
    setMarioPower(engine.marioPower);
    setCheatToast('Modo Fácil ativado! 5 vidas, +80s de tempo e Super Mario.');
    setTimeout(() => setCheatToast(''), 3500);
  };

  const handleDismissEasyModeSuggestion = () => {
    const engine = engineRef.current;
    setIsEasyModeSuggestionOpen(false);
    if (!engine) return;
    engine.dismissEasyModeSuggestion();
    if (!engine.isGameOver) {
      engine.isPaused = false;
      setIsPaused(false);
    }
    setStats({ ...engine.stats, isNewHighScore: engine.isNewHighScore });
  };

  useEffect(() => {
    const getFullscreenElement = () =>
      document.fullscreenElement ||
      (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement ||
      null;

    const handleFullscreenChange = () => {
      const activeNative = Boolean(getFullscreenElement());
      if (activeNative) {
        wasNativeFullscreenRef.current = true;
        setIsFullscreen(true);
      } else if (wasNativeFullscreenRef.current) {
        wasNativeFullscreenRef.current = false;
        setIsFullscreen(false);
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const el = (stageContainerRef.current || containerRef.current) as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;

    const nativeFsEl = document.fullscreenElement || doc.webkitFullscreenElement;

    if (isFullscreen || nativeFsEl) {
      setIsFullscreen(false);
      wasNativeFullscreenRef.current = false;
      if (nativeFsEl) {
        if (document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        } else if (doc.webkitExitFullscreen) {
          Promise.resolve(doc.webkitExitFullscreen()).catch(() => {});
        }
      }
      return;
    }

    // Always activate immersive 100dvh fullscreen immediately (ensures full support on iOS Safari & mobile iframes)
    setIsFullscreen(true);

    if (el) {
      if (el.requestFullscreen) {
        el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions).catch(() => {
          // Fallback to CSS immersive mobile fullscreen already enabled above
        });
      } else if (el.webkitRequestFullscreen) {
        try {
          Promise.resolve(el.webkitRequestFullscreen()).catch(() => {});
        } catch {
          // Immersive CSS fullscreen remains active
        }
      }
    }
  }, [isFullscreen]);

  const startClassicDirect = () => {
    if (!canSwitchGameMode(getModePolicyInput())) {
      setCheatToast('Troca de modo bloqueada após iniciar a partida! Disponível apenas no Modo Desenvolvedor ou usando o Editor.');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    SoundEngine.get().resume();
    deactivateWorldOnlineMode();
    setIsCampaignVictory(false);
    setIsSmwMapOpen(false);
    setIsSmwModeActive(false);
    setIsCustomLevelActive(false);
    setActiveCommunityLevel(null);
    setHasStarted(true);
    if (engineRef.current) {
      if (multiplayerStatus.connected) {
        engineRef.current.isGameStarted = true;
      } else {
        engineRef.current.gameMode = 'classic';
        engineRef.current.restartGame();
      }
    }
  };

  const handleStartGame = () => {
    if (ageSettings.ageChoice === 'unset') {
      setPendingStartAction('classic');
      setIsAgeGateOpen(true);
      return;
    }
    startClassicDirect();
  };

  const startSingleplayerDirect = () => {
    if (!canSwitchGameMode(getModePolicyInput())) {
      setCheatToast('Troca de modo bloqueada após iniciar a partida! Disponível apenas no Modo Desenvolvedor ou usando o Editor.');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    if (multiplayerStatus.connected) {
      setCheatToast('Desconecte do multiplayer para jogar o modo Singleplayer (7 Mundos)!');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    SoundEngine.get().resume();
    deactivateWorldOnlineMode();
    setIsCampaignVictory(false);
    setIsSmwMapOpen(false);
    setIsSmwModeActive(false);
    setIsSettingsOpen(false);
    setIsLevelEditorOpen(false);
    setIsCommunityOpen(false);
    setHasStarted(true);
    setIsCustomLevelActive(false);
    setActiveCommunityLevel(null);
    if (engineRef.current) {
      engineRef.current.startSingleplayerCampaign(1, 1);
      setIsPaused(false);
      setIsGameOver(false);
      setIsStageClear(false);
      setStats({ ...engineRef.current.stats, isNewHighScore: false });
      setMarioPower(engineRef.current.marioPower);
    }
  };

  const handleStartSingleplayer = () => {
    if (ageSettings.ageChoice === 'unset') {
      setPendingStartAction('singleplayer');
      setIsAgeGateOpen(true);
      return;
    }
    startSingleplayerDirect();
  };

  const handleStartLocalCoop = () => {
    if (multiplayerStatus.connected) {
      setCheatToast('Desconecte do multiplayer online para iniciar o Co-op Local 2P!');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    setLocalCoopEnabled(true);
    if (engineRef.current) {
      engineRef.current.setLocalCoopEnabled(true);
    }
    if (ageSettings.ageChoice === 'unset') {
      setPendingStartAction('classic');
      setIsAgeGateOpen(true);
      return;
    }
    startClassicDirect();
    setCheatToast('Co-op 2P ativo! P1: WASD + Espaço/ShiftE • P2: Setas + Enter/ShiftD');
    setTimeout(() => setCheatToast(''), 4500);
  };

  const handleReplaySingleplayerVictory = useCallback(() => {
    if (multiplayerStatus.connected) return;
    SoundEngine.get().resume();
    deactivateWorldOnlineMode();
    setIsCampaignVictory(false);
    setIsSmwMapOpen(false);
    setIsSmwModeActive(false);
    setIsSettingsOpen(false);
    setIsLevelEditorOpen(false);
    setIsCommunityOpen(false);
    setHasStarted(true);
    setIsCustomLevelActive(false);
    setActiveCommunityLevel(null);
    if (engineRef.current) {
      engineRef.current.startSingleplayerCampaign(1, 1);
      setIsPaused(false);
      setIsGameOver(false);
      setIsStageClear(false);
      setStats({ ...engineRef.current.stats, isNewHighScore: false });
      setMarioPower(engineRef.current.marioPower);
    }
  }, [multiplayerStatus.connected, deactivateWorldOnlineMode]);

  const openSmwWorldMapDirect = useCallback(() => {
    if (!canSwitchGameMode(getModePolicyInput())) {
      setCheatToast('Troca de modo bloqueada após iniciar a partida! Disponível apenas no Modo Desenvolvedor ou usando o Editor.');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    if (multiplayerStatus.connected) {
      setCheatToast('Desconecte do multiplayer para explorar o Overworld (Beta V0.9)!');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    SoundEngine.get().stopMusic();
    deactivateWorldOnlineMode();
    setIsCampaignVictory(false);
    setIsSettingsOpen(false);
    setIsLevelEditorOpen(false);
    setIsCommunityOpen(false);
    setIsUpdatesOpen(false);
    setIsPaused(false);
    setIsGameOver(false);
    setIsStageClear(false);
    setIsCustomLevelActive(false);
    setActiveCommunityLevel(null);
    setSmwJustClearedNodeId(null);
    setSmwCastleSaveTitle(null);
    setSmwSaveSlots(loadSmwSaveSlots());
    setHasStarted(true);
    setIsSmwModeActive(true);
    setIsSmwMapOpen(true);
    manualRunHeldRef.current = false;
    setControls({
      left: false,
      right: false,
      up: false,
      down: false,
      jump: false,
      run: false,
      pause: false,
    });
    if (engineRef.current) {
      engineRef.current.returnToSmwOverworldState();
    }
  }, [multiplayerStatus.connected, getModePolicyInput, deactivateWorldOnlineMode]);

  const handleOpenSmwWorldMap = useCallback(() => {
    if (ageSettings.ageChoice === 'unset') {
      setPendingStartAction('smw');
      setIsAgeGateOpen(true);
      return;
    }
    openSmwWorldMapDirect();
  }, [ageSettings.ageChoice, openSmwWorldMapDirect]);

  const openWorldOnlineDirect = useCallback(async () => {
    if (!isExtensionEnabled(extensionsState.states, 'world_online_cloud')) {
      setCheatToast('Extensão World Online desativada pelo administrador burocrata.');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    if (!canSwitchGameMode(getModePolicyInput())) {
      setCheatToast('Troca de modo bloqueada após iniciar a partida! Disponível apenas no Modo Desenvolvedor ou usando o Editor.');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    if (multiplayerStatus.connected) {
      setCheatToast('Desconecte do multiplayer para jogar Super Mario TypeScript World Online!');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    if (isWorldOnlineLoading) return;
    setIsWorldOnlineLoading(true);
    try {
      const res = await fetchWorldOnlineWorlds();
      if (!res.defaultWorldExists || !res.worldPack) {
        setWorldOnlineMissingPrompt({
          kind: 'world',
          mapKey: 'wikiworld',
          suggestedFilename: 'worlds/world-1.json',
          title: 'Mundo Principal — World Online',
          detail:
            'O mapa principal do Super Mario TypeScript World Online ainda não foi enviado para o Firebase. Um burocrata autorizado precisa fazer o upload de worlds/world-1.json para liberar a versão em testes.',
          canSeedFromRepo: true,
        });
        return;
      }

      if (!isWorldOnlineModeRef.current) {
        offlineWorldMapBackupRef.current = {
          worldMapConfig: cloneWorldMapJson(worldMapConfigRef.current),
          isCustomWorldMapLoaded,
        };
      }

      SoundEngine.get().stopMusic();
      setWorldMapConfig(res.worldPack);
      setIsCustomWorldMapLoaded(false);
      setWorldOnlineMissingWorlds(res.missingWorldKeys);
      isWorldOnlineModeRef.current = true;
      setIsWorldOnlineMode(true);
      activeWorldOnlineStageRef.current = null;

      const targetIsland =
        res.worldPack.islands.find(i => i.id === smwProgress.selectedIslandId) ||
        res.worldPack.islands.find(i => i.id === res.worldPack?.defaultIslandId) ||
        res.worldPack.islands[0];
      if (targetIsland) {
        const hasNode = targetIsland.nodes.some(n => n.id === smwProgress.selectedNodeId);
        if (targetIsland.id !== smwProgress.selectedIslandId || !hasNode) {
          setSmwProgress(prev => ({
            ...prev,
            selectedIslandId: targetIsland.id,
            selectedNodeId: hasNode ? prev.selectedNodeId : targetIsland.nodes[0]?.id || 'wiki-1-overworld',
          }));
        }
      }

      setIsCampaignVictory(false);
      setIsSettingsOpen(false);
      setIsLevelEditorOpen(false);
      setIsCommunityOpen(false);
      setIsUpdatesOpen(false);
      setIsPaused(false);
      setIsGameOver(false);
      setIsStageClear(false);
      setIsCustomLevelActive(false);
      setActiveCommunityLevel(null);
      setSmwJustClearedNodeId(null);
      setSmwCastleSaveTitle(null);
      setSmwSaveSlots(loadSmwSaveSlots());
      setHasStarted(true);
      setIsSmwModeActive(true);
      setIsSmwMapOpen(true);
      manualRunHeldRef.current = false;
      setControls({
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        spinJump: false,
        run: false,
        select: false,
        pause: false,
      });
      if (engineRef.current) {
        engineRef.current.isWorldOnlineMode = true;
        engineRef.current.returnToSmwOverworldState();
      }
    } catch (err) {
      setCheatToast(err instanceof Error ? err.message : 'Erro ao conectar ao World Online.');
      setTimeout(() => setCheatToast(''), 3500);
    } finally {
      setIsWorldOnlineLoading(false);
    }
  }, [
    getModePolicyInput,
    multiplayerStatus.connected,
    isWorldOnlineLoading,
    isCustomWorldMapLoaded,
    smwProgress.selectedIslandId,
    smwProgress.selectedNodeId,
  ]);

  const handleOpenWorldOnline = useCallback(async () => {
    if (ageSettings.ageChoice === 'unset') {
      setPendingStartAction('world_online');
      setIsAgeGateOpen(true);
      return;
    }
    await openWorldOnlineDirect();
  }, [ageSettings.ageChoice, openWorldOnlineDirect]);

  const handleSelectAgeChoice = useCallback(
    (choice: 'under18' | 'adult18plus') => {
      const next = setAgeRatingChoice(choice);
      const safe = isFamilySafeModeEnabled(next);
      setAgeSettings(next);
      syncEngineFamilySafeState(safe);
      setIsAgeGateOpen(false);
      setCheatToast(
        safe
          ? 'Modo Livre (-18) ativado: Princesa Peach em cena e power-up Femboy desativado.'
          : 'Modo 18+ ativado: conteúdo padrão completo habilitado.'
      );
      setTimeout(() => setCheatToast(''), 3800);

      const action = pendingStartAction;
      setPendingStartAction(null);
      if (action === 'classic') {
        startClassicDirect();
      } else if (action === 'singleplayer') {
        startSingleplayerDirect();
      } else if (action === 'smw') {
        openSmwWorldMapDirect();
      } else if (action === 'world_online') {
        void openWorldOnlineDirect();
      } else if (action === 'community') {
        handleOpenCommunityMode();
      }
    },
    [
      pendingStartAction,
      syncEngineFamilySafeState,
      openSmwWorldMapDirect,
      openWorldOnlineDirect,
      handleOpenCommunityMode,
    ]
  );

  const handleToggleReplaceFemboyWithPeach = useCallback(
    (enabled: boolean) => {
      const next = setReplaceFemboyWithPeach(enabled);
      const safe = isFamilySafeModeEnabled(next);
      setAgeSettings(next);
      syncEngineFamilySafeState(safe);
      setCheatToast(
        safe
          ? 'Princesa Peach e linguagem livre ativadas!'
          : 'Textos originais restaurados.'
      );
      setTimeout(() => setCheatToast(''), 3200);
    },
    [syncEngineFamilySafeState]
  );

  const handleOpenSmwLoadProgress = useCallback(() => {
    if (!canSwitchGameMode(getModePolicyInput())) {
      setCheatToast('Troca de modo bloqueada após iniciar a partida! Disponível apenas no Modo Desenvolvedor ou usando o Editor.');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    if (multiplayerStatus.connected) {
      setCheatToast('Desconecte do multiplayer para carregar o Modo World!');
      setTimeout(() => setCheatToast(''), 3500);
      return;
    }
    handleOpenSmwWorldMap();
    setSmwOpenLoadSignal(prev => prev + 1);
  }, [multiplayerStatus.connected, handleOpenSmwWorldMap, getModePolicyInput]);

  const handleEnterSmwStage = useCallback(
    async (nodeId: string) => {
      const cfg = worldMapConfig;
      const ownerIsland =
        cfg.islands.find(i => i.nodes.some(n => n.id === nodeId)) || cfg.islands[0];
      const activeNodes = ownerIsland?.nodes ?? SMW_WIKIWORLD_NODES;
      const node = activeNodes.find(n => n.id === nodeId);
      if (!node) return;
      if (ownerIsland) {
        const islandStatus = getSmwIslandUnlockStatus(
          ownerIsland.id,
          smwProgress,
          cfg,
          isDeveloperModeActive
        );
        if (!islandStatus.unlocked) {
          setCheatToast(
            islandStatus.reason || 'Mundo bloqueado! Passe as fases anteriores primeiro.'
          );
          setTimeout(() => setCheatToast(''), 3500);
          return;
        }
      }
      if (!isSmwNodeUnlocked(node.id, smwProgress, activeNodes, isDeveloperModeActive)) return;
      if (!canEnterSmwNode(node.id, smwProgress, activeNodes, isDeveloperModeActive)) {
        if (isSmwNodeCompletedAndLocked(node.id, smwProgress, activeNodes)) {
          setCheatToast(
            node.isCastle || node.nodeKind === 'castle'
              ? 'Castelo já destruído e concluído! Entrada bloqueada.'
              : 'Palácio Interruptor já concluído!'
          );
          setTimeout(() => setCheatToast(''), 3000);
        }
        return;
      }

      if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      let stageLevel: LevelData;
      if (isWorldOnlineModeRef.current) {
        const ref = resolveWorldOnlineStageRef({ node });
        try {
          const res = await fetchWorldOnlineStage(ref.mapKey);
          if (!res.exists) {
            setWorldOnlineMissingPrompt({
              kind: 'stage',
              mapKey: res.mapKey,
              suggestedFilename: res.suggestedFilename,
              title: node.title || res.suggestedFilename,
              detail: `A fase "${node.title}" (${res.suggestedFilename}) ainda não foi enviada para a nuvem do World Online. Solicite ou realize o upload como burocrata para jogar esta fase.`,
              canSeedFromRepo: res.canSeedFromRepo,
              pendingNodeId: nodeId,
            });
            return;
          }
          stageLevel = cloneLevelData(res.level);
          stageLevel.smwNodeId = node.id;
          stageLevel.smwWorldName = ownerIsland?.name ?? stageLevel.smwWorldName;
          stageLevel.bossName = node.bossName ?? stageLevel.bossName;
          stageLevel.isFinalCastle = Boolean(stageLevel.isFinalCastle);
          stageLevel.isCustom = false;
          activeWorldOnlineStageRef.current = {
            nodeId: node.id,
            mapKey: res.mapKey,
            title: node.title || res.level.name || res.mapKey,
            ownerWorldName: ownerIsland?.name,
            bossName: node.bossName,
            isFinalCastle: Boolean(stageLevel.isFinalCastle),
          };
        } catch (err) {
          setWorldOnlineMissingPrompt({
            kind: 'stage',
            mapKey: ref.mapKey,
            suggestedFilename: ref.suggestedFilename,
            title: node.title || ref.suggestedFilename,
            detail: 'Não foi possível carregar esta fase do servidor World Online.',
            canSeedFromRepo: Boolean(getLocalRepositoryStageTemplate(ref.mapKey)),
            pendingNodeId: nodeId,
            error: err instanceof Error ? err.message : 'Erro de conexão com o Firebase.',
          });
          return;
        }
      } else {
        stageLevel = resolveWorldStageForNode(node, customLevels, ownerIsland?.name);
      }
      if (stageLevel.cloudMidiTrackId) {
        const resolvedStageMidi = await resolveLevelCloudMidiForExecution(stageLevel);
        stageLevel = resolvedStageMidi.level;
      }

      const updated: SmwBetaProgress = {
        ...smwProgress,
        selectedNodeId: nodeId,
        selectedIslandId: ownerIsland?.id ?? smwProgress.selectedIslandId,
        storySeen: true,
      };
      setSmwProgress(updated);
      setSmwCastleSaveTitle(null);

      SoundEngine.get().resume();
      setIsSmwMapOpen(false);
      setIsSmwModeActive(true);
      setActiveSmwNodeId(nodeId);
      setSmwJustClearedNodeId(null);
      setHasStarted(true);
      setIsCustomLevelActive(false);
      manualRunHeldRef.current = false;
      setControls({
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        spinJump: false,
        run: false,
        select: false,
        pause: false,
      });
      if (engineRef.current) {
        engineRef.current.isWorldOnlineMode = isWorldOnlineModeRef.current;
        engineRef.current.registerCustomLevels(customLevels);
        engineRef.current.yellowSwitchUnlocked = updated.yellowSwitchUnlocked;
        engineRef.current.greenSwitchUnlocked = Boolean(updated.greenSwitchUnlocked);
        engineRef.current.redSwitchUnlocked = Boolean(updated.redSwitchUnlocked);
        engineRef.current.pinkSwitchUnlocked = Boolean(updated.pinkSwitchUnlocked);
        engineRef.current.blueSwitchUnlocked = Boolean(updated.blueSwitchUnlocked);
        engineRef.current.goalPointsWallet = updated.goalPointsWallet ?? 0;
        engineRef.current.stats.goalPointsWallet = engineRef.current.goalPointsWallet;
        engineRef.current.startSmwStage(stageLevel, false);
        if (engineRef.current.activeCheckpoint) {
          setCheatToast('Retomando do checkpoint!');
          setTimeout(() => setCheatToast(''), 2500);
        }
        setIsPaused(false);
        setIsGameOver(false);
        setIsStageClear(false);
        setStats({ ...engineRef.current.stats, isNewHighScore: false });
        setMarioPower(engineRef.current.marioPower);
      }
    },
    [smwProgress, worldMapConfig, customLevels, isDeveloperModeActive]
  );

  useEffect(() => {
    handleEnterSmwStageRef.current = (nodeId: string) => {
      void handleEnterSmwStage(nodeId);
    };
  }, [handleEnterSmwStage]);

  const handleSaveSmwSlot = useCallback(
    (slotIndex: number) => {
      const nextSlots = saveSmwToSlot(slotIndex, smwProgress, {
        stageName: smwCastleSaveTitle || 'Castelo de Johannnnes89',
        lives: engineRef.current?.stats.lives ?? stats.lives,
        score: engineRef.current?.stats.score ?? stats.score,
      });
      lastSmwSaveSlotIndexRef.current = slotIndex;
      setSmwSaveSlots(nextSlots);
      setSmwCastleSaveTitle(null);
      setCheatToast(`Progresso salvo no Slot ${slotIndex + 1}!`);
      setTimeout(() => setCheatToast(''), 3000);
    },
    [smwProgress, smwCastleSaveTitle, stats.lives, stats.score]
  );

  const handleLoadSmwSlot = useCallback((slotIndex: number) => {
    const slots = loadSmwSaveSlots();
    const slot = slots[slotIndex];
    if (!slot) return;
    lastSmwSaveSlotIndexRef.current = slotIndex;
    const loadedProgress = applySmwSlotToProgress(slot);
    setSmwProgress(loadedProgress);
    setSmwSaveSlots(slots);
    setSmwCastleSaveTitle(null);
    setSmwJustClearedNodeId(null);
    setIsGameOver(false);
    setIsPaused(false);
    setIsStageClear(false);
    setIsCampaignVictory(false);
    setHasStarted(true);
    setIsSmwModeActive(true);
    setIsSmwMapOpen(true);
    setActiveSmwNodeId(null);
    manualRunHeldRef.current = false;
    setControls({
      left: false,
      right: false,
      up: false,
      down: false,
      jump: false,
      spinJump: false,
      run: false,
      select: false,
      pause: false,
    });
    if (engineRef.current) {
      engineRef.current.returnToSmwOverworldState();
      if (!engineRef.current.currentRunId) {
        engineRef.current.currentRunId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      }
      engineRef.current.yellowSwitchUnlocked = loadedProgress.yellowSwitchUnlocked;
      engineRef.current.greenSwitchUnlocked = Boolean(loadedProgress.greenSwitchUnlocked);
      engineRef.current.redSwitchUnlocked = Boolean(loadedProgress.redSwitchUnlocked);
      engineRef.current.pinkSwitchUnlocked = Boolean(loadedProgress.pinkSwitchUnlocked);
      engineRef.current.blueSwitchUnlocked = Boolean(loadedProgress.blueSwitchUnlocked);
      engineRef.current.goalPointsWallet = loadedProgress.goalPointsWallet ?? 0;
      engineRef.current.stats.goalPointsWallet = engineRef.current.goalPointsWallet;
      engineRef.current.stats.lives = Math.max(1, slot.lives);
      engineRef.current.stats.score = Math.max(0, slot.score);
      setStats({ ...engineRef.current.stats, isNewHighScore: false });
    }
    setCheatToast(`Slot ${slotIndex + 1} carregado!`);
    setTimeout(() => setCheatToast(''), 3000);
  }, []);

  const handleDeleteSmwSlot = useCallback((slotIndex: number) => {
    const nextSlots = deleteSmwSlot(slotIndex);
    if (lastSmwSaveSlotIndexRef.current === slotIndex) {
      lastSmwSaveSlotIndexRef.current = null;
    }
    setSmwSaveSlots(nextSlots);
    setCheatToast(`Slot ${slotIndex + 1} apagado!`);
    setTimeout(() => setCheatToast(''), 2500);
  }, []);

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col items-center justify-start w-full min-h-[100dvh] bg-black select-none overflow-x-hidden ${
        smartTvMode ? 'px-4 py-2 sm:px-6 sm:py-3' : ''
      }`}
    >
      {/* Top HUD (Placar & Vidas) — oculto em Tela Cheia para exibir apenas o cenário do jogo */}
      {!isFullscreen && (
        <RetroHUD
          stats={stats}
          onOpenLeaderboard={() => setIsLeaderboardOpen(true)}
          isCheatActive={isCheatActive}
          isCustomLevel={isCustomLevelActive}
          isFemboy={marioPower === 'femboy'}
          isFamilySafeMode={isFamilySafeMode}
          onOpenCheatMenu={handleDeveloperButtonClick}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          isDebugMode={isDebugMode}
          isDebugPlacementActive={isDebugPlacementActive}
          debugCoords={debugCoords}
          isIllegalInstructionBug={isIllegalInstructionBug}
          onToggleDebugPlacement={handleToggleDebugPlacement}
        />
      )}

      {/* Startup Extensions Load Failure Warning (Outside Start Screen) */}
      {!isFullscreen && hasStarted && !extensionsState.loaded && extensionsState.status !== 'loading' && !isExtensionsWarningDismissed && (
        <div
          role="alert"
          className="w-full max-w-4xl px-3 sm:px-4 pt-2"
        >
          <div className="rounded-lg border border-amber-500/70 bg-amber-950/90 px-3.5 py-2.5 text-amber-100 flex flex-wrap items-center justify-between gap-2.5 shadow-lg">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-xs leading-snug">
                <span className="font-bold text-amber-200">Aviso de Extensões:</span>{' '}
                {extensionsState.warningMessage ||
                  'As extensões não foram carregadas ao entrar no jogo. O jogo pode não funcionar corretamente.'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isExtensionsReloading}
                onClick={() => void reloadGameExtensions()}
                className="min-h-[36px] px-3 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-stone-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isExtensionsReloading ? 'animate-spin' : ''}`} />
                <span>{isExtensionsReloading ? 'Tentando...' : 'Recarregar'}</span>
              </button>
              {isBureaucrat && (
                <button
                  type="button"
                  onClick={() => setIsExtensionsModalOpen(true)}
                  className="min-h-[36px] px-3 py-1 rounded-md bg-stone-900 hover:bg-stone-800 border border-amber-400/60 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Puzzle className="w-3.5 h-3.5" />
                  <span>Gerenciar</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsExtensionsWarningDismissed(true)}
                aria-label="Dispensar aviso de extensões"
                className="min-h-[36px] min-w-[36px] p-1.5 rounded-md hover:bg-amber-900/70 text-amber-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Sonic Debug Placement Bar when Debug Mode is active */}
      {!isFullscreen && hasStarted && isDebugMode && !isIllegalInstructionBug && !isSmwMapOpen && (
        <div className="w-full max-w-4xl px-2 sm:px-4 pt-1 flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleDebugPlacement}
              className={`px-2 py-1 rounded border font-bold flex items-center gap-1 cursor-pointer transition ${
                isDebugPlacementActive
                  ? 'bg-cyan-600/80 border-cyan-300 text-white shadow'
                  : 'bg-stone-900 border-cyan-600/50 text-cyan-300 hover:bg-stone-800'
              }`}
            >
              <Crosshair className="w-3 h-3" />
              <span>{isDebugPlacementActive ? 'CURSOR: ON (B)' : 'CURSOR: OFF (B)'}</span>
            </button>

            <div className="flex items-center bg-stone-900 border border-stone-700 rounded overflow-hidden">
              <button
                type="button"
                onClick={() => handleCycleDebugItem(-1)}
                title="Item anterior ([)"
                className="px-1.5 py-1 hover:bg-stone-800 text-amber-300 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 py-1 text-amber-200 font-bold tracking-wide min-w-[110px] text-center">
                {debugSelectedLabel}
              </span>
              <button
                type="button"
                onClick={() => handleCycleDebugItem(1)}
                title="Próximo item (] / Shift / X)"
                className="px-1.5 py-1 hover:bg-stone-800 text-amber-300 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {(() => {
              const allPlaceables =
                engineRef.current?.getAvailableDebugPlaceables() ??
                GameEngine.DEBUG_PLACEABLES.filter(
                  p => !(isFamilySafeMode && p.id === 'femboy')
                );
              const currentId =
                engineRef.current?.getCurrentDebugPlaceable().id ??
                allPlaceables[0]?.id ??
                'coin';
              const categories: { key: 'item' | 'tile' | 'enemy' | 'special'; label: string }[] = [
                { key: 'item', label: 'Itens & Power-Ups' },
                { key: 'tile', label: 'Blocos, Terreno, Canos & Portas' },
                { key: 'enemy', label: 'Inimigos & Chefes' },
                { key: 'special', label: 'Especiais & Ferramentas' },
              ];
              return (
                <select
                  aria-label="Selecionar item do Modo Debug"
                  value={currentId}
                  onChange={e =>
                    handleSelectDebugItemById(e.target.value as DebugPlaceableId)
                  }
                  className="bg-stone-900 border border-cyan-700/70 rounded px-2 py-1 text-cyan-200 text-[10px] max-w-[200px] cursor-pointer"
                >
                  {categories.map(cat => {
                    const groupItems = allPlaceables.filter(
                      p => p.category === cat.key
                    );
                    if (groupItems.length === 0) return null;
                    return (
                      <optgroup key={cat.key} label={cat.label}>
                        {groupItems.map(spec => (
                          <option key={spec.id} value={spec.id}>
                            {spec.label}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              );
            })()}

            <button
              type="button"
              onClick={handlePlaceDebugItem}
              className="px-2.5 py-1 rounded bg-emerald-700/80 hover:bg-emerald-600 border border-emerald-400/70 text-white font-bold flex items-center gap-1 cursor-pointer transition"
            >
              <Plus className="w-3 h-3" />
              <span>INSERIR (Espaço)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleDebugMode}
            className="px-2 py-1 rounded bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-300 text-[9px] flex items-center gap-1 cursor-pointer"
          >
            <Bug className="w-3 h-3 text-cyan-400" />
            <span>SAIR DEBUG</span>
          </button>
        </div>
      )}

      {/* Stage-only Fullscreen Viewport Container (SMT.C.C.2120.7EA) */}
      <div
        ref={stageContainerRef}
        style={
          isFullscreen
            ? {
                paddingTop: 'env(safe-area-inset-top)',
                paddingBottom: 'env(safe-area-inset-bottom)',
                paddingLeft: 'env(safe-area-inset-left)',
                paddingRight: 'env(safe-area-inset-right)',
              }
            : undefined
        }
        className={
          isFullscreen
            ? `fixed inset-0 z-40 w-screen h-[100dvh] bg-black flex flex-col items-center justify-center overflow-hidden ${
                smartTvMode ? 'p-3 sm:p-4' : 'p-0 m-0'
              }`
            : 'w-full flex-1 min-h-0 bg-black flex flex-col items-center justify-start'
        }
      >
      {/* Main Arcade Frame / TV Screen Bezel */}
      <div
        className={`relative flex-1 min-h-0 w-full bg-black flex items-center justify-center ${
          isFullscreen ? 'h-full p-0 m-0 overflow-hidden' : 'p-2 sm:p-4 overflow-auto'
        }`}
      >
        <div
          className={`relative bg-black overflow-hidden flex items-center justify-center transition-all duration-200 ${
            isFullscreen
              ? 'w-full h-full max-w-none max-h-full border-0 rounded-none shadow-none'
              : 'rounded-lg sm:rounded-2xl border-2 sm:border-8 border-stone-800 shadow-2xl'
          } ${
            !isFullscreen && resolutionScale === 'fit'
              ? isMobileDevice && touchOverlayOnCanvas
                ? 'w-full max-w-4xl aspect-[4/3] max-h-[76vh] sm:max-h-[75vh]'
                : 'w-full max-w-4xl aspect-[4/3] max-h-[46vh] sm:max-h-[68vh] md:max-h-[75vh]'
              : ''
          }`}
          style={
            !isFullscreen && resolutionScale !== 'fit'
              ? {
                  width:
                    resolutionScale === '0.5x'
                      ? 128
                      : resolutionScale === '0.75x'
                      ? 192
                      : resolutionScale === '1x'
                      ? 256
                      : resolutionScale === '1.25x'
                      ? 320
                      : resolutionScale === '1.5x'
                      ? 384
                      : 512,
                  height:
                    resolutionScale === '0.5x'
                      ? 120
                      : resolutionScale === '0.75x'
                      ? 180
                      : resolutionScale === '1x'
                      ? 240
                      : resolutionScale === '1.25x'
                      ? 300
                      : resolutionScale === '1.5x'
                      ? 360
                      : 480,
                }
              : undefined
          }
        >
          {/* HTML5 Canvas (Classic 256x240, HD 1024x960+, or ULTRA HD 2048x1920+) */}
          <canvas
            ref={canvasRef}
            tabIndex={0}
            width={canvasBackingWidth}
            height={canvasBackingHeight}
            onPointerDown={handleCanvasPointerDown}
            onClick={handleCanvasDebugClick}
            className={`w-full h-full object-contain focus:outline-none ${
              effectiveGraphicsQuality === 'classic' ? 'image-rendering-pixelated' : ''
            } ${
              isDebugMode && isDebugPlacementActive ? 'cursor-crosshair' : ''
            }`}
            style={{
              imageRendering: effectiveGraphicsQuality === 'classic' ? 'pixelated' : 'auto',
              filter:
                effectiveGraphicsQuality !== 'classic' && sharpHdContours && !crtFilter
                  ? effectiveGraphicsQuality === 'ultrahd'
                    ? 'contrast(1.08) saturate(1.10)'
                    : 'contrast(1.06) saturate(1.07)'
                  : undefined,
            }}
          />

          {/* Discreet corner button to exit stage-only fullscreen */}
          {isFullscreen && hasStarted && (
            <button
              type="button"
              onClick={toggleFullscreen}
              title="Sair da Tela Cheia (ESC)"
              aria-label="Sair da Tela Cheia"
              className="absolute top-3 right-3 z-40 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-black/55 hover:bg-black/85 border border-white/25 text-white/80 hover:text-white text-[10px] font-mono opacity-65 hover:opacity-100 transition cursor-pointer backdrop-blur-sm"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sair Tela Cheia</span>
            </button>
          )}

          {/* CRT Scanline & Phosphor Overlay */}
          {crtFilter && (
            <div
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                backgroundImage: 'repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.25) 0px, rgba(0, 0, 0, 0.25) 1px, transparent 1px, transparent 2px)',
                boxShadow: 'inset 0 0 60px rgba(0, 0, 0, 0.65)',
              }}
            />
          )}

          {/* Translucent On-Screen D-Pad & Action Buttons (A, B) Overlay on Canvas for Mobile Devices (hidden in Smart TV mode) */}
          {!smartTvMode && isMobileDevice && touchOverlayOnCanvas && hasStarted && !isSmwMapOpen && !isPaused && !isGameOver && !isEndingCreditsActive && !isCampaignVictory && !isMultiplayerMatchOver && (
            <TouchControls
              variant="canvas-overlay"
              controls={controls}
              onControlChange={handleControlChange}
              isPaused={isPaused}
              onTogglePause={togglePauseGame}
              onSelectAction={handleSelectAction}
              reservePowerUp={stats.reservePowerUp ?? null}
              canExitClearedWorldStage={isCurrentSmwStageCleared}
              isMuted={soundStatus.muted}
              onToggleMute={toggleMute}
              onRestart={handleRestart}
              isFullscreen={isFullscreen}
              onToggleFullscreen={toggleFullscreen}
              onOpenMultiplayer={openMultiplayerModal}
              onOpenSettings={() => setIsSettingsOpen(true)}
              multiplayerConnected={multiplayerStatus.connected}
            />
          )}

          {/* Start Screen Splash — Simplified & Clean Hierarchy (R1.16.7H.4 + R1.16.EG.4) */}
          {!hasStarted && (
            <div
              ref={splashOverlayRef}
              className="absolute inset-0 z-20 flex flex-col items-center justify-between bg-black/88 p-3 sm:p-6 text-center animate-in fade-in overflow-y-auto"
            >
              {/* Top Utility Strip: Age Rating Badge + Quick Display/TV Toggles */}
              <div className="w-full max-w-xl flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingStartAction(null);
                    setIsAgeGateOpen(true);
                  }}
                  title="Alterar classificação etária (-18 / 18+)"
                  className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border text-[10px] sm:text-xs cursor-pointer transition ${
                    isFamilySafeMode
                      ? 'bg-emerald-950/85 hover:bg-emerald-900 border-emerald-500/70 text-emerald-200'
                      : 'bg-amber-950/80 hover:bg-amber-900 border-amber-500/70 text-amber-200'
                  }`}
                >
                  <span
                    className={`px-1.5 py-0.5 rounded font-['Press_Start_2P',monospace] text-[9px] font-extrabold ${
                      isFamilySafeMode
                        ? 'bg-emerald-500 text-stone-950'
                        : 'bg-amber-500 text-stone-950'
                    }`}
                  >
                    {isFamilySafeMode ? 'LIVRE' : '16+'}
                  </span>
                  <span className="hidden sm:inline font-medium">
                    {getAgeRatingBadgeLabel(isFamilySafeMode)}
                  </span>
                </button>

                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  <OfflineIndicator />
                  <PWAInstallButton compact />

                  <label
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-stone-700 bg-stone-900/90 text-[10px] sm:text-xs font-mono text-stone-200"
                    title="Idioma do jogo"
                  >
                    <Globe className={`w-3.5 h-3.5 text-sky-400 shrink-0 ${isTranslating ? 'animate-spin' : ''}`} />
                    <select
                      value={languageCode}
                      onChange={(e) => setLanguageCode(e.target.value)}
                      aria-label="Selecionar idioma do jogo"
                      data-no-translate="true"
                      className="bg-transparent text-stone-100 focus:outline-none cursor-pointer max-w-[104px]"
                    >
                      {!supportedLanguages.some((l) => l.code === languageCode) && (
                        <option value={languageCode} className="bg-stone-900 text-stone-100">
                          {languageMeta.nativeName}
                        </option>
                      )}
                      {supportedLanguages.map((lang) => (
                        <option key={lang.code} value={lang.code} className="bg-stone-900 text-stone-100">
                          {lang.code === 'pt-BR' ? 'PT-BR' : lang.nativeName}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    onClick={cycleGraphicsQuality}
                    title="Alternar qualidade gráfica (Clássico / HD / ULTRA HD)"
                    className={`px-2.5 py-1.5 rounded-lg border text-[10px] sm:text-xs font-mono font-bold flex items-center gap-1 cursor-pointer transition ${
                      effectiveGraphicsQuality === 'ultrahd'
                        ? 'bg-cyan-900/90 border-cyan-400 text-cyan-100'
                        : effectiveGraphicsQuality === 'hd'
                        ? 'bg-emerald-900/90 border-emerald-400 text-emerald-100'
                        : 'bg-stone-900/90 hover:bg-stone-800 border-stone-700 text-stone-300'
                    }`}
                  >
                    <span>
                      {effectiveGraphicsQuality === 'ultrahd'
                        ? 'ULTRA HD'
                        : effectiveGraphicsQuality === 'hd'
                        ? 'HD'
                        : '256p'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleSmartTvMode}
                    className={`px-2.5 py-1.5 rounded-lg border text-[10px] sm:text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer transition ${
                      smartTvMode
                        ? 'bg-sky-900/90 border-sky-400 text-sky-100'
                        : 'bg-stone-900/90 hover:bg-stone-800 border-stone-700 text-stone-300'
                    }`}
                  >
                    <Tv className="w-3.5 h-3.5 text-sky-400" />
                    <span>{smartTvMode ? 'TV: ON' : 'TV'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    className={`px-2.5 py-1.5 rounded-lg border text-[10px] sm:text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer transition ${
                      isFullscreen
                        ? 'bg-emerald-950/90 border-emerald-500 text-emerald-200'
                        : 'bg-stone-900/90 hover:bg-stone-800 border-stone-700 text-stone-200'
                    }`}
                  >
                    {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">{isFullscreen ? 'Sair' : 'Tela Cheia'}</span>
                  </button>
                </div>
              </div>

              {/* Startup Extensions Failed-Load Warning inside Start Screen */}
              {!extensionsState.loaded && extensionsState.status !== 'loading' && !isExtensionsWarningDismissed && (
                <div
                  role="alert"
                  className="w-full max-w-3xl mt-2 rounded-xl border border-amber-500/75 bg-amber-950/90 px-3.5 py-2.5 text-left text-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-lg"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="text-[11px] sm:text-xs leading-snug">
                      <span className="font-bold text-amber-200">Aviso: Extensões não carregadas.</span>{' '}
                      {extensionsState.warningMessage ||
                        'As extensões não foram carregadas ao entrar no jogo. O jogo pode não funcionar corretamente.'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 justify-end">
                    <button
                      type="button"
                      disabled={isExtensionsReloading}
                      onClick={() => void reloadGameExtensions()}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isExtensionsReloading ? 'animate-spin' : ''}`} />
                      <span>{isExtensionsReloading ? 'Tentando...' : 'Recarregar'}</span>
                    </button>
                    {isBureaucrat && (
                      <button
                        type="button"
                        onClick={() => setIsExtensionsModalOpen(true)}
                        className="min-h-[36px] px-3 py-1 rounded-lg bg-stone-900 hover:bg-stone-800 border border-amber-400/60 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Puzzle className="w-3.5 h-3.5" />
                        <span>Gerenciar</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsExtensionsWarningDismissed(true)}
                      aria-label="Fechar aviso de extensões"
                      className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg hover:bg-amber-900/70 text-amber-200 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Bureaucrat Suspension Warning Banner */}
              {ownModerationStatus?.status === 'suspended' && (
                <div
                  role="alert"
                  className="w-full max-w-3xl mt-2 rounded-xl border border-red-500/75 bg-red-950/90 px-3.5 py-2.5 text-left text-red-100 flex items-start gap-2 shadow-lg"
                >
                  <ShieldAlert className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
                  <div className="text-[11px] sm:text-xs leading-snug">
                    <span className="font-bold text-red-200">Conta suspensa pela moderação burocrata:</span>{' '}
                    {ownModerationStatus.lastIncidentReason ||
                      'Recursos online (Multiplayer e Comunidade) estão restritos até revisão administrativa.'}
                  </div>
                </div>
              )}

              {/* Center Hero & Focused Mode Selection */}
              <div className="w-full max-w-3xl my-auto py-3 flex flex-col items-center">
                <span className="block text-amber-400 font-['Press_Start_2P',monospace] text-xl sm:text-3xl font-extrabold tracking-wider drop-shadow-md">
                  SUPER MARIO BROS.
                </span>
                <p className="mt-1.5 text-[11px] sm:text-xs text-stone-400 font-mono">
                  60 FPS Canvas · Clássico NES · Modo World · World Online (Testes) · 7 Mundos · Comunidade · {SMT_CURRENT_UPDATE_ID}
                </p>

                {/* Primary Play Actions */}
                <div className="mt-4 sm:mt-5 w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  <button
                    type="button"
                    onClick={handleStartGame}
                    className="px-3 py-3.5 rounded-xl bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 font-['Press_Start_2P',monospace] text-white text-[10px] sm:text-[11px] font-bold shadow-xl shadow-red-950/50 transform hover:scale-[1.03] active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-white shrink-0" />
                    <span>JOGAR CLÁSSICO</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenSmwWorldMap}
                    className="px-3 py-3.5 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-600 hover:from-emerald-600 hover:to-teal-500 border border-amber-300/70 font-['Press_Start_2P',monospace] text-white text-[10px] sm:text-[11px] font-bold shadow-xl shadow-emerald-950/50 transform hover:scale-[1.03] active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <MapIcon className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>MODO WORLD</span>
                  </button>

                  <button
                    type="button"
                    disabled={isWorldOnlineLoading}
                    onClick={() => void handleOpenWorldOnline()}
                    title="Super Mario TypeScript World Online (Versão em Testes)"
                    className="relative px-3 py-3.5 rounded-xl bg-gradient-to-r from-cyan-700 to-indigo-700 hover:from-cyan-600 hover:to-indigo-600 border border-cyan-300/80 font-['Press_Start_2P',monospace] text-white text-[10px] sm:text-[11px] font-bold shadow-xl shadow-cyan-950/50 transform hover:scale-[1.03] active:scale-95 transition flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-60"
                  >
                    <span className="flex items-center gap-1.5">
                      <CloudUpload className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>{isWorldOnlineLoading ? 'CARREGANDO...' : 'WORLD ONLINE'}</span>
                    </span>
                    <span className="text-[7px] font-mono tracking-widest text-cyan-200 uppercase">
                      EM TESTES
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleStartSingleplayer}
                    className="px-3 py-3.5 rounded-xl bg-gradient-to-r from-pink-600 to-rose-500 hover:from-pink-500 hover:to-rose-400 border border-pink-300/60 font-['Press_Start_2P',monospace] text-white text-[10px] sm:text-[11px] font-bold shadow-xl shadow-pink-950/50 transform hover:scale-[1.03] active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Crown className="w-4 h-4 text-amber-200 shrink-0" />
                    <span>7 MUNDOS</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenCommunityMode}
                    className="px-3 py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 border border-sky-300/65 font-['Press_Start_2P',monospace] text-white text-[10px] sm:text-[11px] font-bold shadow-xl shadow-indigo-950/50 transform hover:scale-[1.03] active:scale-95 transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Globe className="w-4 h-4 text-sky-200 shrink-0" />
                    <span>COMUNIDADE</span>
                  </button>
                </div>

                {/* Secondary Utilities (Compact single row) */}
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenSmwLoadProgress}
                    title="Carregar progresso salvo manualmente no Modo World"
                    className="px-3 py-2 rounded-lg bg-amber-950/90 hover:bg-amber-900 border border-amber-500/70 text-amber-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                    <span>Carregar World ({smwSaveSlots.filter(Boolean).length}/3)</span>
                  </button>

                  <button
                    type="button"
                    onClick={openMultiplayerModal}
                    className="px-3 py-2 rounded-lg bg-emerald-950/85 hover:bg-emerald-900 border border-emerald-500/70 text-emerald-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Users className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Multiplayer</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleStartLocalCoop}
                    title="2 jogadores simultâneos no mesmo teclado e tela (P1: WASD + Espaço • P2: Setas + Enter)"
                    className="px-3 py-2 rounded-lg bg-gradient-to-r from-green-900/95 to-emerald-800/95 hover:from-green-800 hover:to-emerald-700 border border-green-400/80 text-green-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shadow-md shadow-green-950/50"
                  >
                    <Gamepad2 className="w-3.5 h-3.5 text-green-300" />
                    <span>2P CO-OP LOCAL</span>
                  </button>

                  <button
                    type="button"
                    onClick={openLevelEditor}
                    className="px-3 py-2 rounded-lg bg-sky-950/85 hover:bg-sky-900 border border-sky-500/70 text-sky-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Hammer className="w-3.5 h-3.5 text-sky-400" />
                    <span>Editor</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsMapSandboxOpen(true)}
                    title="Abrir Sandbox de Mapas para editar e exportar JSON sem login"
                    className="px-3 py-2 rounded-lg bg-emerald-950/85 hover:bg-emerald-900 border border-emerald-400/70 text-emerald-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Box className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Sandbox</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsLeaderboardOpen(true)}
                    className="px-3 py-2 rounded-lg bg-stone-900/90 hover:bg-stone-800 border border-amber-500/60 text-amber-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    <span>Ranking{stats.highScore > 0 ? ` (${stats.highScore.toLocaleString()})` : ''}</span>
                  </button>

                  <button
                    type="button"
                    onClick={openAchievementsModal}
                    className="px-3 py-2 rounded-lg bg-stone-900/90 hover:bg-stone-800 border border-emerald-500/60 text-emerald-300 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 tabular-nums"
                  >
                    <Award className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      Conquistas ({achievementsSummary.unlockedCount}/{achievementsSummary.totalCount})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openUpdatesModal('fixes')}
                    className="px-3 py-2 rounded-lg bg-amber-950/85 hover:bg-amber-900 border border-amber-400/80 text-amber-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
                  >
                    <Wrench className="w-3.5 h-3.5 text-amber-400" />
                    <span>Correções Recentes</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsSettingsOpen(true)}
                    className="px-3 py-2 rounded-lg bg-stone-900/90 hover:bg-stone-800 border border-stone-700 text-stone-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
                  >
                    <Settings className="w-3.5 h-3.5 text-stone-300" />
                    <span>Opções</span>
                  </button>

                  {isBureaucrat && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setBureaucratAdminInitialSection('overview');
                          setIsBureaucratAdminOpen(true);
                        }}
                        className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Painel Burocrata</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsExtensionsModalOpen(true)}
                        className="px-3 py-2 rounded-lg bg-amber-950/85 hover:bg-amber-900 border border-amber-500/70 text-amber-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
                      >
                        <Puzzle className="w-3.5 h-3.5 text-amber-400" />
                        <span>Extensões</span>
                      </button>
                    </>
                  )}

                  <a
                    href="https://wazzimagiygg.com/rv/?uid=https://github.com/natashaivanovichlegasov-cpu/Super-Mario-TypeScript-Beta"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Repositório oficial no GitHub: Super-Mario-TypeScript-Beta"
                    className="px-3 py-2 rounded-lg bg-stone-900/90 hover:bg-stone-800 border border-stone-500/70 text-stone-100 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                      className="w-3.5 h-3.5 fill-current text-stone-200 shrink-0"
                    >
                      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.69-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.4-5.26 5.68.41.36.78 1.07.78 2.15 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
                    </svg>
                    <span>GitHub</span>
                  </a>
                </div>

                {/* Compact Controls Hint */}
                <div className="mt-3 text-[10px] sm:text-[11px] text-amber-300/90 font-mono">
                  {smartTvMode
                    ? '[◀▶▼] Mover • [OK / ▲ / Vermelho] Pular • [Azul / 0] Correr/Fogo • [Voltar] Pausar'
                    : '[Setas / WASD] Mover • [Espaço / Z] Pular • [C / Q] Pulo Carpado • [Shift / X] Correr/Fogo • [V / Tab] Select'}
                </div>
              </div>

              {/* Highlighted LGPD & Marco Civil Consent Notice (Art. 7º IX Marco Civil / Art. 8º LGPD) */}
              {legalConsentStatus === 'pending' && (
                <div className="w-full max-w-2xl mb-2 px-3 py-2 rounded-xl bg-emerald-950/90 border border-emerald-400/75 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-lg">
                  <div className="flex items-start gap-2 min-w-0">
                    <Scale className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                    <p className="text-[10px] sm:text-[11px] font-mono text-emerald-100 leading-snug">
                      <strong className="text-emerald-300">Privacidade (LGPD &amp; Marco Civil):</strong>{' '}
                      Salvamos recordes/progresso no navegador apenas com seu consentimento. Login Google e nuvem são opcionais, sem cookies de anúncios ou retenção de IP.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const next = saveLegalPrivacyPreferences({
                          consentStatus: 'accepted_all',
                          allowLocalPersistence: true,
                          allowPublicProfilePhoto: true,
                          anonymizePublicName: false,
                        });
                        setLegalConsentStatus(next.consentStatus);
                        if (authUser) void syncUserPrivacyConsentToCloud(next);
                      }}
                      className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-mono font-bold cursor-pointer"
                    >
                      Aceitar Tudo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = saveLegalPrivacyPreferences({
                          consentStatus: 'essential_only',
                          allowLocalPersistence: false,
                          allowPublicProfilePhoto: false,
                          anonymizePublicName: true,
                        });
                        setLegalConsentStatus(next.consentStatus);
                        setSmwSaveSlots(loadSmwSaveSlots());
                        if (authUser) void syncUserPrivacyConsentToCloud(next);
                      }}
                      className="px-2.5 py-1 rounded bg-sky-800 hover:bg-sky-700 border border-sky-400/60 text-sky-100 text-[10px] font-mono font-bold cursor-pointer"
                    >
                      Apenas Essencial
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLegalModalTab('privacy');
                        setIsLegalModalOpen(true);
                      }}
                      className="px-2 py-1 rounded bg-stone-900 hover:bg-stone-800 border border-stone-600 text-stone-200 text-[10px] font-mono cursor-pointer"
                    >
                      Configurar
                    </button>
                  </div>
                </div>
              )}

              {/* Compact Footer Attribution + LGPD/Marco Civil Link + Hidden Cheat Trigger */}
              <div className="w-full max-w-2xl flex flex-col items-center gap-1.5">
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                  <p className="text-[10px] text-stone-500 font-mono leading-snug">
                    Projeto não oficial de fãs (WazzimaGiygg). Jogo original pertence à Nintendo. Όχι, ο Χρόνος δεν είναι ο άρχοντας της γνώσης!
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalModalTab('rules');
                      setIsLegalModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-300 hover:text-emerald-200 underline underline-offset-2 cursor-pointer"
                  >
                    <Scale className="w-3 h-3" />
                    <span>Privacidade · LGPD · Marco Civil</span>
                  </button>
                </div>
                <p className="text-[10px] sm:text-[11px] text-amber-300/90 font-mono font-semibold leading-snug">
                  Este jogo pertence ao ecossistema WazzimaGiygg, wazzimagiygg.com. &quot;Don&apos;t Play Fool, Chronus!&quot;
                </p>
                <input
                  type="text"
                  tabIndex={-1}
                  aria-hidden="true"
                  value={splashCheatInput}
                  onChange={e => {
                    const val = e.target.value;
                    setSplashCheatInput(val);
                    if (val.trim().toLowerCase() === 'lula132026') {
                      activateCheat();
                      setSplashCheatInput('');
                    }
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.stopPropagation();
                      if (splashCheatInput.trim().toLowerCase() === 'lula132026') {
                        activateCheat();
                        setSplashCheatInput('');
                      }
                    }
                  }}
                  className="opacity-0 w-1 h-1 pointer-events-none select-none absolute"
                />
              </div>
            </div>
          )}

          {/* Pause Overlay */}
          {isPaused && hasStarted && !isEasyModeSuggestionOpen && (
            <div
              ref={pauseOverlayRef}
              role="dialog"
              aria-label="PAUSED"
              className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/75 backdrop-blur-xs p-4 text-center"
            >
              <h2 className="font-['Press_Start_2P',monospace] text-2xl sm:text-4xl text-amber-400 mb-3 tracking-widest drop-shadow-[0_3px_0_rgba(0,0,0,0.9)]">
                PAUSED
              </h2>
              <p className="text-stone-300 font-mono text-xs mb-6">
                {smartTvMode ? (
                  <>
                    Use as <kbd className="px-1.5 py-0.5 bg-stone-800 border border-stone-600 rounded text-amber-300">SETAS</kbd> +{' '}
                    <kbd className="px-1.5 py-0.5 bg-stone-800 border border-stone-600 rounded text-amber-300">OK</kbd> ou{' '}
                    <kbd className="px-1.5 py-0.5 bg-stone-800 border border-stone-600 rounded text-amber-300">VOLTAR</kbd> para continuar
                  </>
                ) : (
                  <>
                    Pressione <kbd className="px-1.5 py-0.5 bg-stone-800 border border-stone-600 rounded text-amber-300">ESC</kbd> ou{' '}
                    <kbd className="px-1.5 py-0.5 bg-stone-800 border border-stone-600 rounded text-amber-300">P</kbd> para continuar
                  </>
                )}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    togglePauseGame();
                  }}
                  className="px-6 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-['Press_Start_2P',monospace] text-xs shadow cursor-pointer"
                >
                  CONTINUAR
                </button>
                <button
                  type="button"
                  onClick={() => setIsLeaderboardOpen(true)}
                  className="px-5 py-2.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-amber-500/50 text-amber-300 font-['Press_Start_2P',monospace] text-xs shadow flex items-center gap-1.5 cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  RANKING
                </button>
                <button
                  type="button"
                  disabled={isModeAndEditorLocked}
                  onClick={openLevelEditor}
                  title={
                    isModeAndEditorLocked
                      ? 'Editor de Fases bloqueado após iniciar a partida (permitido no Modo Desenvolvedor ou usando o Editor)'
                      : 'Abrir Editor de Fases'
                  }
                  className="px-5 py-2.5 rounded-lg bg-sky-900 hover:bg-sky-800 border border-sky-400/60 text-sky-200 disabled:opacity-45 disabled:hover:bg-sky-900 disabled:cursor-not-allowed font-['Press_Start_2P',monospace] text-xs shadow flex items-center gap-1.5 cursor-pointer"
                >
                  {isModeAndEditorLocked ? (
                    <Lock className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Hammer className="w-3.5 h-3.5 text-sky-400" />
                  )}
                  EDITOR DE FASES
                </button>
                <button
                  type="button"
                  onClick={() => setIsMapSandboxOpen(true)}
                  title="Abrir Sandbox de Mapas para editar e exportar JSON"
                  className="px-4 py-2.5 rounded-lg bg-emerald-950 hover:bg-emerald-900 border border-emerald-400/70 text-emerald-200 font-['Press_Start_2P',monospace] text-xs shadow flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Box className="w-3.5 h-3.5 text-emerald-400" />
                  SANDBOX
                </button>
                {activeCommunityLevel && (
                  <button
                    type="button"
                    onClick={handleOpenCommunityMode}
                    className="px-5 py-2.5 rounded-lg bg-indigo-900 hover:bg-indigo-800 border border-sky-400/60 text-sky-200 font-['Press_Start_2P',monospace] text-xs shadow flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Globe className="w-3.5 h-3.5 text-sky-300" />
                    FASES COMUNIDADE
                  </button>
                )}
                <button
                  type="button"
                  onClick={openAchievementsModal}
                  className="px-4 py-2.5 rounded-lg bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-200 font-['Press_Start_2P',monospace] text-xs shadow flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Award className="w-3.5 h-3.5 text-emerald-400" />
                  CONQUISTAS
                </button>
                <button
                  type="button"
                  onClick={() => openUpdatesModal('fixes')}
                  className="px-4 py-2.5 rounded-lg bg-amber-950 hover:bg-amber-900 border border-amber-400/70 text-amber-200 font-['Press_Start_2P',monospace] text-xs shadow flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Wrench className="w-3.5 h-3.5 text-amber-400" />
                  CORREÇÕES
                </button>
                <button
                  type="button"
                  onClick={() => openUpdatesModal('all')}
                  className="px-5 py-2.5 rounded-lg bg-purple-950 hover:bg-purple-900 border border-purple-500/60 text-purple-200 font-['Press_Start_2P',monospace] text-xs shadow flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ScrollText className="w-3.5 h-3.5 text-purple-300" />
                  NOVIDADES
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLegalModalTab('privacy');
                    setIsLegalModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-lg bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-200 font-['Press_Start_2P',monospace] text-xs shadow flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Scale className="w-3.5 h-3.5 text-emerald-300" />
                  PRIVACIDADE / LGPD
                </button>
                {isCustomLevelActive && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !editorImmortality;
                      setEditorImmortality(next);
                      engineRef.current?.setEditorImmortality(next);
                      if (engineRef.current) {
                        setStats({ ...engineRef.current.stats, isNewHighScore: false });
                      }
                    }}
                    className={`px-4 py-2.5 rounded-lg border font-['Press_Start_2P',monospace] text-xs shadow flex items-center gap-1.5 cursor-pointer ${
                      editorImmortality
                        ? 'bg-purple-900 hover:bg-purple-800 border-purple-400 text-purple-100'
                        : 'bg-stone-800 hover:bg-stone-700 border-stone-600 text-stone-300'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5 text-purple-300" />
                    IMORTAL: {editorImmortality ? 'ON' : 'OFF'}
                  </button>
                )}
                {isSmwModeActive && (
                  <button
                    type="button"
                    disabled={!isCurrentSmwStageCleared}
                    onClick={handleSelectAction}
                    title={
                      isCurrentSmwStageCleared
                        ? 'Select (V): Sair desta fase já passada e voltar ao Mapa do Modo World'
                        : 'Select bloqueado: conclua esta fase ao menos uma vez antes de sair pelo Select'
                    }
                    className={`px-5 py-2.5 rounded-lg border font-['Press_Start_2P',monospace] text-xs shadow flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
                      isCurrentSmwStageCleared
                        ? 'bg-emerald-900 hover:bg-emerald-800 border-emerald-400/70 text-emerald-100 cursor-pointer'
                        : 'bg-stone-900/90 border-stone-700 text-stone-500 opacity-60 cursor-not-allowed'
                    }`}
                  >
                    {isCurrentSmwStageCleared ? (
                      <MapIcon className="w-3.5 h-3.5 text-amber-300" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-stone-500" />
                    )}
                    <span>
                      {isCurrentSmwStageCleared ? 'SELECT · OVERWORLD' : 'SELECT · PASSE A FASE'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    handleRestart();
                    setIsPaused(false);
                  }}
                  className="px-6 py-2.5 rounded-lg bg-red-700 hover:bg-red-600 text-white font-['Press_Start_2P',monospace] text-xs shadow cursor-pointer"
                >
                  REINICIAR
                </button>
              </div>
            </div>
          )}

          {/* Super Mario World Beta V0.9 Overworld Map (Ilha 1 WikiWorldWeb & Ilha 2 Terras de Chronus) */}
          <SmwOverworldMap
            isOpen={isSmwMapOpen && hasStarted && !isGameOver && !isMultiplayerMatchOver}
            progress={smwProgress}
            playerCharacter={engineRef.current?.playerCharacter || 'mario'}
            justClearedNodeId={smwJustClearedNodeId}
            saveSlots={smwSaveSlots}
            castleSavePromptNodeTitle={smwCastleSaveTitle}
            openLoadSignal={smwOpenLoadSignal}
            worldMapConfig={worldMapConfig}
            isCustomWorldLoaded={isCustomWorldMapLoaded}
            customLevels={customLevels}
            isDeveloperMode={isDeveloperModeActive}
            isFamilySafeMode={isFamilySafeMode}
            enableCastleIntroFx={isExtensionEnabled(extensionsState.states, 'smw_castle_fx')}
            onLoadWorldMapJson={nextWorld => {
              const cloned = cloneWorldMapJson(nextWorld);
              setWorldMapConfig(cloned);
              setIsCustomWorldMapLoaded(true);
              const firstIsland =
                cloned.islands.find(i => i.id === cloned.defaultIslandId) || cloned.islands[0];
              if (firstIsland) {
                setSmwProgress(prev => ({
                  ...prev,
                  selectedIslandId: firstIsland.id,
                  selectedNodeId: firstIsland.nodes[0]?.id || prev.selectedNodeId,
                }));
              }
              setCheatToast('Mapa de mundo JSON carregado no Modo World (SMB3)!');
              setTimeout(() => setCheatToast(''), 3000);
            }}
            onResetWorldMapJson={() => {
              const def = getDefaultWorldMapJson();
              setWorldMapConfig(def);
              setIsCustomWorldMapLoaded(false);
              const firstIsland =
                def.islands.find(i => i.id === def.defaultIslandId) || def.islands[0];
              if (firstIsland) {
                setSmwProgress(prev => ({
                  ...prev,
                  selectedIslandId: firstIsland.id,
                  selectedNodeId: firstIsland.nodes[0]?.id || 'wiki-1-overworld',
                }));
              }
              setCheatToast('Mundo restaurado para o JSON padrão!');
              setTimeout(() => setCheatToast(''), 3000);
            }}
            onSelectNode={nodeId => {
              setSmwProgress(prev => ({ ...prev, selectedNodeId: nodeId }));
            }}
            onSelectIsland={(islandId, targetNodeId) => {
              const targetIsland = worldMapConfig.islands.find(i => i.id === islandId);
              setSmwProgress(prev => ({
                ...prev,
                selectedIslandId: islandId,
                selectedNodeId: targetNodeId || targetIsland?.nodes[0]?.id || prev.selectedNodeId,
              }));
            }}
            onEnterStage={handleEnterSmwStage}
            onDismissStory={() => {
              setSmwProgress(prev => (prev.storySeen ? prev : { ...prev, storySeen: true }));
            }}
            onResetProgress={() => {
              const firstIsland =
                worldMapConfig.islands.find(i => i.id === worldMapConfig.defaultIslandId) ||
                worldMapConfig.islands[0];
              const reset: SmwBetaProgress = {
                clearedNodeIds: [],
                selectedNodeId: firstIsland?.nodes[0]?.id || 'wiki-1-overworld',
                selectedIslandId: firstIsland?.id || 'wikiworld',
                storySeen: true,
                yellowSwitchUnlocked: false,
                greenSwitchUnlocked: false,
                redSwitchUnlocked: false,
                pinkSwitchUnlocked: false,
                blueSwitchUnlocked: false,
                goalPointsWallet: 0,
              };
              if (engineRef.current) {
                engineRef.current.yellowSwitchUnlocked = false;
                engineRef.current.greenSwitchUnlocked = false;
                engineRef.current.redSwitchUnlocked = false;
                engineRef.current.pinkSwitchUnlocked = false;
                engineRef.current.blueSwitchUnlocked = false;
                engineRef.current.goalPointsWallet = 0;
                engineRef.current.stats.goalPointsWallet = 0;
              }
              setSmwProgress(reset);
              setSmwJustClearedNodeId(null);
              setSmwCastleSaveTitle(null);
            }}
            onSaveToSlot={handleSaveSmwSlot}
            onLoadFromSlot={handleLoadSmwSlot}
            onDeleteSlot={handleDeleteSmwSlot}
            onDismissCastleSave={() => setSmwCastleSaveTitle(null)}
            onBackToMainMenu={handleReturnToMainMenu}
            isReturnToMenuLocked={isModeAndEditorLocked}
            isWorldOnlineMode={isWorldOnlineMode}
            isBureaucrat={isBureaucrat}
            worldOnlineMissingKeys={worldOnlineMissingWorlds}
            onUploadWorldOnlineWorld={async (worldKey, island) => {
              await uploadWorldOnlineWorld(worldKey, island, getWorldSuggestedFilename(worldKey));
              setWorldMapConfig(prev =>
                mergeUploadedWorldIntoPack(prev, { ...island, id: worldKey })
              );
              setWorldOnlineMissingWorlds(prev => prev.filter(m => m.worldKey !== worldKey));
              setCheatToast(`Mapa "${island.name}" enviado para o World Online!`);
              setTimeout(() => setCheatToast(''), 3200);
            }}
            onUploadWorldOnlineJsonFile={async (worldKey, file) => {
              const rawJson = await file.text();
              const uploaded = await uploadWorldOnlineWorldFromJsonText(
                worldKey,
                rawJson,
                file.name
              );
              setWorldMapConfig(prev => mergeUploadedWorldIntoPack(prev, uploaded.island));
              setWorldOnlineMissingWorlds(prev =>
                prev.filter(m => m.worldKey !== uploaded.worldKey)
              );
              setCheatToast(`JSON "${file.name}" publicado no World Online!`);
              setTimeout(() => setCheatToast(''), 3200);
            }}
          />

          {/* Multiplayer Winner Overlay (when any player loses all lives) */}
          {isMultiplayerMatchOver && multiplayerMatchResult && (
            <div
              ref={multiplayerOverOverlayRef}
              className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/92 p-4 sm:p-6 text-center animate-in zoom-in-95 overflow-y-auto"
            >
              <div className="flex items-center gap-2 mb-1.5">
                <Crown className="w-6 h-6 sm:w-8 sm:h-8 text-amber-400 fill-amber-400 animate-bounce" />
                <h2 className="font-['Press_Start_2P',monospace] text-lg sm:text-2xl text-amber-400 tracking-wider drop-shadow-lg">
                  FIM DE PARTIDA!
                </h2>
              </div>

              <p className="text-red-400 font-mono text-[11px] sm:text-xs mb-3">
                {multiplayerMatchResult.loserNames.join(', ')} perdeu todas as vidas!
              </p>

              {/* Winner Highlight Card */}
              <div className="w-full max-w-md rounded-xl border-2 border-amber-400 bg-gradient-to-br from-amber-950/70 via-stone-900 to-stone-950 p-3 sm:p-4 mb-3 shadow-[0_0_25px_rgba(245,158,11,0.3)]">
                <div className="text-[10px] font-['Press_Start_2P',monospace] text-amber-300 mb-1.5">
                  {multiplayerMatchResult.isTie ? 'EMPATE NO 1º LUGAR!' : 'JOGADOR VENCEDOR'}
                </div>
                <div className="flex items-center justify-center gap-3">
                  {multiplayerMatchResult.winner.photoUrl ? (
                    <img
                      src={multiplayerMatchResult.winner.photoUrl}
                      alt={multiplayerMatchResult.winner.name}
                      className="w-10 h-10 rounded-full border-2 border-amber-400"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div
                      className={`w-10 h-10 rounded-full border-2 border-amber-400 flex items-center justify-center font-['Press_Start_2P',monospace] text-xs font-bold ${
                        multiplayerMatchResult.winner.character === 'wazzima'
                          ? 'bg-emerald-700 text-white'
                          : 'bg-red-700 text-white'
                      }`}
                    >
                      {multiplayerMatchResult.winner.character === 'wazzima' ? 'W' : 'M'}
                    </div>
                  )}
                  <div className="text-left">
                    <div className="font-['Press_Start_2P',monospace] text-xs sm:text-sm text-white">
                      {multiplayerMatchResult.winner.name}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold ${
                          multiplayerMatchResult.winner.character === 'wazzima'
                            ? 'bg-emerald-900/90 text-emerald-300 border border-emerald-500/50'
                            : 'bg-red-900/90 text-red-200 border border-red-500/50'
                        }`}
                      >
                        {multiplayerMatchResult.winner.character === 'wazzima' ? 'WazzimaGiygg' : 'Mario'}
                      </span>
                      <span className="font-['Press_Start_2P',monospace] text-xs text-amber-400">
                        {multiplayerMatchResult.winner.score} PTS
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Ranked Standings */}
              <div className="w-full max-w-md bg-stone-900/90 border border-stone-700 rounded-xl p-2.5 sm:p-3 mb-4 space-y-1.5 text-left">
                {multiplayerMatchResult.standings.map((player, idx) => (
                  <div
                    key={player.id}
                    className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-mono ${
                      idx === 0
                        ? 'bg-amber-500/15 border border-amber-400/50 text-amber-100'
                        : 'bg-stone-950/70 border border-stone-800 text-stone-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-['Press_Start_2P',monospace] text-[10px] text-amber-400 w-6">
                        {idx + 1}º
                      </span>
                      <span className="truncate font-bold">
                        {player.name}
                        {player.isLocal ? ' (Você)' : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded ${
                          player.lives <= 0
                            ? 'bg-red-950 text-red-400 border border-red-700/60'
                            : 'bg-emerald-950 text-emerald-300 border border-emerald-700/50'
                        }`}
                      >
                        {player.lives <= 0 ? 'SEM VIDAS' : `x${player.lives}`}
                      </span>
                      <span className="font-bold text-amber-300">{player.score} pts</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Rematch / Exit Actions */}
              <div className="flex flex-col sm:flex-row gap-2.5 items-center justify-center">
                {(!multiplayerStatus.connected || multiplayerStatus.transport === 'websocket' || multiplayerStatus.isHost) ? (
                  <button
                    type="button"
                    onClick={() => multiplayerClient.startMultiplayerRematch()}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-['Press_Start_2P',monospace] text-[10px] sm:text-xs font-bold shadow-lg flex items-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    NOVA PARTIDA
                  </button>
                ) : (
                  <div className="px-4 py-2 rounded-lg bg-stone-900 border border-amber-500/40 text-amber-300 font-mono text-xs animate-pulse">
                    Aguardando o anfitrião iniciar nova partida...
                  </div>
                )}

                {multiplayerStatus.connected && (
                  <button
                    type="button"
                    onClick={async () => {
                      await multiplayerClient.disconnect();
                      handleRestart();
                      setIsMultiplayerMatchOver(false);
                      setMultiplayerMatchResult(null);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-600 font-['Press_Start_2P',monospace] text-[10px] cursor-pointer"
                  >
                    SAIR DA SALA
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Solo Game Over Overlay */}
          {isGameOver && !isMultiplayerMatchOver && (
            <div
              ref={gameOverOverlayRef}
              className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/90 p-6 text-center animate-in zoom-in-95"
            >
              <h2 className="font-['Press_Start_2P',monospace] text-3xl sm:text-5xl text-red-600 mb-3 tracking-widest drop-shadow-lg">
                GAME OVER
              </h2>
              {stats.isNewHighScore && !isCheatActive && !isCustomLevelActive && (
                <div className="mb-3 px-4 py-1.5 rounded-full bg-amber-500/20 border border-amber-400 text-amber-300 font-['Press_Start_2P',monospace] text-[10px] sm:text-xs animate-bounce flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-amber-400 fill-amber-400" />
                  <span>NOVO RECORDE LOCAL!</span>
                </div>
              )}
              <p className="text-stone-300 font-mono text-sm mb-2">
                {marioPower === 'femboy' && !isFamilySafeMode ? 'LOVE POINTS FINAIS: ' : 'PONTUAÇÃO FINAL: '}
                <span className={`font-bold text-base ${marioPower === 'femboy' && !isFamilySafeMode ? 'text-pink-400' : 'text-amber-400'}`}>
                  {stats.score.toLocaleString()}
                </span>
              </p>
              <p className="text-stone-400 font-mono text-xs mb-5">
                RECORDE MÁXIMO: <span className="text-amber-300 font-bold">{stats.highScore.toLocaleString()}</span>
                {lastSavedRank !== null && !isCheatActive && !isCustomLevelActive && (
                  <span className="ml-2 px-2 py-0.5 rounded bg-emerald-950/90 border border-emerald-500/50 text-emerald-300 font-bold">
                    #{lastSavedRank} NO RANKING
                  </span>
                )}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={handleRestart}
                  className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-['Press_Start_2P',monospace] text-xs font-bold shadow-lg transform hover:scale-105 active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSmwModeActive ? (
                    <MapIcon className="w-4 h-4" />
                  ) : (
                    <RotateCcw className="w-4 h-4" />
                  )}
                  {isSmwModeActive ? 'REINICIAR NO WORLD' : 'JOGAR NOVAMENTE'}
                </button>
                {(stats.stageDeaths ?? 0) > 6 && (difficulty === 'normal' || difficulty === 'hard') && (
                  <button
                    type="button"
                    onClick={handleAcceptEasyModeSuggestion}
                    className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-300/80 font-['Press_Start_2P',monospace] text-xs font-bold shadow-lg transform hover:scale-105 active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Shield className="w-4 h-4 text-emerald-100" />
                    TROCAR PARA MODO FÁCIL
                  </button>
                )}
                {activeCommunityLevel && (
                  <button
                    type="button"
                    onClick={handleOpenCommunityMode}
                    className="px-5 py-3 rounded-xl bg-indigo-900 hover:bg-indigo-800 text-sky-100 border border-sky-400/70 font-['Press_Start_2P',monospace] text-xs font-bold shadow-lg flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Globe className="w-4 h-4 text-sky-300" />
                    FASES DA COMUNIDADE
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsLeaderboardOpen(true)}
                  className="px-6 py-3 rounded-xl bg-stone-800 hover:bg-stone-700 text-amber-300 border border-amber-500/50 font-['Press_Start_2P',monospace] text-xs font-bold shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Trophy className="w-4 h-4 text-amber-400" />
                  {!isCheatActive && !isCustomLevelActive && stats.score > 0 ? 'RANKING / NOME' : 'VER RANKING'}
                </button>
                <button
                  type="button"
                  onClick={handleReturnToMainMenu}
                  className="px-5 py-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-stone-200 border border-stone-600 font-['Press_Start_2P',monospace] text-xs font-bold shadow-lg flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Home className="w-4 h-4 text-stone-300" />
                  TELA INICIAL
                </button>
              </div>
            </div>
          )}

          {/* Ending Credits Sequence after rescuing Princesa */}
          <EndingCreditsOverlay
            isOpen={isEndingCreditsActive && !isGameOver && !isMultiplayerMatchOver}
            score={stats.score}
            coins={stats.coins}
            isFamilySafeMode={isFamilySafeMode}
            onComplete={handleCompleteEndingCredits}
            getPlaybackState={() => engineRef.current?.getCreditsPlaybackState() ?? null}
          />

          {/* Final Campaign Victory Overlay (7-World Singleplayer or Custom Editor Campaign) */}
          {isCampaignVictory && !isEndingCreditsActive && !isGameOver && !isMultiplayerMatchOver && (
            <div
              ref={victoryOverlayRef}
              className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/92 p-5 sm:p-6 text-center animate-in zoom-in-95 overflow-y-auto"
            >
              <div className="flex items-center gap-2 mb-2">
                <Crown className="w-7 h-7 text-amber-400 fill-amber-400" />
                {!isCustomLevelActive && <Heart className="w-6 h-6 text-pink-400 fill-pink-500" />}
              </div>
              <h2 className="font-['Press_Start_2P',monospace] text-lg sm:text-2xl text-pink-300 mb-2 tracking-wider drop-shadow-lg">
                {activeCommunityLevel
                  ? 'FASE CONCLUÍDA!'
                  : isCustomLevelActive
                  ? 'CAMPANHA CONCLUÍDA!'
                  : '7 MUNDOS CONCLUÍDOS!'}
              </h2>
              <p className="text-amber-300 font-mono text-xs sm:text-sm font-bold mb-1">
                {activeCommunityLevel
                  ? `Fase "${activeCommunityLevel.title}" por ${activeCommunityLevel.authorName}`
                  : isCustomLevelActive
                  ? 'Você venceu todas as fases da sua campanha personalizada!'
                  : `Você salvou a ${getPrincessDisplayTitle(isFamilySafeMode)} no Castelo Final (7-5)!`}
              </p>
              <p className="text-stone-300 font-mono text-xs mb-3">
                Pontuação Final:{' '}
                <span className="font-bold text-amber-400 text-sm">{stats.score.toLocaleString()}</span>
                {' · '}
                Moedas: <span className="font-bold text-amber-300">{stats.coins}</span>
              </p>
              {stats.isNewHighScore && !isCheatActive && !isCustomLevelActive && (
                <div className="mb-3 px-4 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400 text-amber-300 font-['Press_Start_2P',monospace] text-[10px] sm:text-xs flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-amber-400 fill-amber-400" />
                  <span>NOVO RECORDE LOCAL!</span>
                </div>
              )}
              <div className="flex flex-wrap gap-3 justify-center mt-2">
                <button
                  type="button"
                  onClick={isCustomLevelActive ? handleRestart : handleReplaySingleplayerVictory}
                  className="px-5 py-3 rounded-xl bg-gradient-to-r from-pink-600 to-rose-500 hover:from-pink-500 hover:to-rose-400 text-white font-['Press_Start_2P',monospace] text-[10px] sm:text-xs font-bold shadow-lg flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-4 h-4" />
                  JOGAR NOVAMENTE
                </button>
                {activeCommunityLevel && (
                  <button
                    type="button"
                    onClick={handleOpenCommunityMode}
                    className="px-5 py-3 rounded-xl bg-indigo-900 hover:bg-indigo-800 text-sky-100 border border-sky-400/70 font-['Press_Start_2P',monospace] text-[10px] sm:text-xs font-bold shadow-lg flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Globe className="w-4 h-4 text-sky-300" />
                    FASES DA COMUNIDADE
                  </button>
                )}
                {isCustomLevelActive && !activeCommunityLevel && (
                  <button
                    type="button"
                    onClick={openLevelEditor}
                    className="px-5 py-3 rounded-xl bg-sky-900 hover:bg-sky-800 text-sky-200 border border-sky-400/60 font-['Press_Start_2P',monospace] text-[10px] sm:text-xs font-bold shadow-lg flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Hammer className="w-4 h-4 text-sky-400" />
                    EDITOR
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsLeaderboardOpen(true)}
                  className="px-5 py-3 rounded-xl bg-stone-800 hover:bg-stone-700 text-amber-300 border border-amber-500/50 font-['Press_Start_2P',monospace] text-[10px] sm:text-xs font-bold shadow-lg flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Trophy className="w-4 h-4 text-amber-400" />
                  {!isCheatActive && !isCustomLevelActive && stats.score > 0 ? 'RANKING / NOME' : 'VER RANKING'}
                </button>
                <button
                  type="button"
                  onClick={handleReturnToMainMenu}
                  className="px-5 py-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-stone-200 border border-stone-600 font-['Press_Start_2P',monospace] text-[10px] sm:text-xs font-bold shadow-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  MENU INICIAL
                </button>
              </div>
            </div>
          )}

          {/* Stage Clear & Multiplayer Waiting Banner (kept clean during solo SMW Keyhole transition) */}
          {isStageClear &&
            !isEndingCreditsActive &&
            !isCampaignVictory &&
            !isMultiplayerMatchOver &&
            (!isKeyholeTransition ||
              waitingForPlayersFinish ||
              allPlayersClearedReady ||
              Boolean(stageArrivalNotice)) && (
            <div className="absolute top-12 left-1/2 -translate-x-1/2 z-20 px-5 py-3 bg-black/92 border-2 border-amber-400 rounded-xl text-center shadow-2xl max-w-[92%]">
              <span className="block font-['Press_Start_2P',monospace] text-amber-400 text-xs sm:text-base">
                FASE CONCLUÍDA!
              </span>
              {stageArrivalNotice && (
                <div className="mt-2 px-3 py-1.5 rounded-lg bg-emerald-950/90 border border-emerald-400/70 flex items-center justify-center gap-1.5 text-emerald-200 font-mono text-[11px] sm:text-xs font-bold shadow">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{stageArrivalNotice}</span>
                </div>
              )}
              {waitingForPlayersFinish && (
                <div className="mt-2 flex items-center justify-center gap-2 text-amber-200 font-mono text-[11px] sm:text-xs animate-pulse">
                  <Clock className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                  <span>
                    Aguardando {waitingPlayersNames.join(', ')} terminar a fase...
                  </span>
                </div>
              )}
              {(allPlayersClearedReady || (!waitingForPlayersFinish && localStageCleared && multiplayerStatus.connected && multiplayerStatus.playerCount > 1)) && (
                <div className="mt-2 text-amber-300 font-mono text-[11px] sm:text-xs font-bold animate-pulse">
                  Todos terminaram! Avançando juntos para a próxima fase...
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Local 2P Co-op Key Legend Bar */}
      {localCoopEnabled && hasStarted && !isFullscreen && !isSmwMapOpen && (
        <div className="w-full max-w-4xl px-3 py-1.5 mt-1.5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 rounded-lg bg-stone-950/90 border border-emerald-700/60 text-[10px] sm:text-[11px] font-mono text-stone-200">
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded bg-red-600/90 text-white font-bold text-[9px]">P1</span>
            <span className="text-stone-300">Mover: <strong className="text-white">WASD</strong></span>
            <span className="text-stone-500">•</span>
            <span className="text-stone-300">Pular: <strong className="text-white">Espaço/Z</strong></span>
            <span className="text-stone-500">•</span>
            <span className="text-stone-300">Correr: <strong className="text-white">ShiftE/X</strong></span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-1.5 py-0.5 rounded bg-emerald-600/90 text-white font-bold text-[9px]">P2</span>
            <span className="text-stone-300">Mover: <strong className="text-emerald-200">Setas</strong></span>
            <span className="text-stone-500">•</span>
            <span className="text-stone-300">Pular: <strong className="text-emerald-200">Enter/I</strong></span>
            <span className="text-stone-500">•</span>
            <span className="text-stone-300">Correr: <strong className="text-emerald-200">ShiftD/O</strong></span>
          </div>
          <button
            type="button"
            onClick={handleToggleLocalCoop}
            className="px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-[9px] text-stone-300 cursor-pointer"
          >
            Sair 2P
          </button>
        </div>
      )}

      {/* Floating Bottom Toolbar (Audio, Settings, Fullscreen - for desktop/tablet, hidden during fullscreen) */}
      {!isFullscreen && (
        <div className="hidden sm:flex w-full max-w-4xl px-4 py-2 items-center justify-between text-stone-400 text-xs">
        <div className="flex items-center gap-2">
          {/* Mute SFX button */}
          <button
            type="button"
            onClick={toggleMute}
            title={soundStatus.muted ? 'Desmutar Som' : 'Mutar Som'}
            className="p-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-300 hover:text-white transition"
          >
            {soundStatus.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
          </button>

          {/* Toggle Music */}
          <button
            type="button"
            onClick={toggleMusic}
            className={`px-3 py-1.5 rounded-lg border font-mono text-[11px] transition ${
              soundStatus.musicEnabled
                ? 'bg-stone-900 border-amber-600/50 text-amber-300'
                : 'bg-stone-900 border-stone-800 text-stone-500'
            }`}
          >
            Música: {soundStatus.musicEnabled ? 'ON' : 'OFF'}
          </button>

          {/* Toggle CRT lines */}
          <button
            type="button"
            onClick={() => setCrtFilter(!crtFilter)}
            className={`hidden sm:inline-block px-3 py-1.5 rounded-lg border font-mono text-[11px] transition ${
              crtFilter
                ? 'bg-stone-900 border-emerald-600/50 text-emerald-300'
                : 'bg-stone-900 border-stone-800 text-stone-500'
            }`}
          >
            CRT: {crtFilter ? 'ON' : 'OFF'}
          </button>

          {/* Toggle Graphics Quality (Clássico / HD / ULTRA HD) */}
          <button
            type="button"
            onClick={cycleGraphicsQuality}
            title="Alternar qualidade gráfica (Clássico / HD / ULTRA HD)"
            className={`hidden sm:inline-block px-3 py-1.5 rounded-lg border font-mono text-[11px] font-bold transition cursor-pointer ${
              effectiveGraphicsQuality === 'ultrahd'
                ? 'bg-cyan-950/80 border-cyan-500/70 text-cyan-300'
                : effectiveGraphicsQuality === 'hd'
                ? 'bg-emerald-950/80 border-emerald-500/70 text-emerald-300'
                : 'bg-stone-900 border-stone-700 text-stone-300'
            }`}
          >
            {effectiveGraphicsQuality === 'ultrahd'
              ? 'ULTRA HD'
              : effectiveGraphicsQuality === 'hd'
              ? 'HD'
              : '256p'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* Restart */}
          <button
            type="button"
            onClick={handleRestart}
            title="Reiniciar jogo (R)"
            className="p-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-300 hover:text-white transition"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          {/* Placar de Recordes */}
          <button
            type="button"
            onClick={() => setIsLeaderboardOpen(true)}
            title="Placar de Recordes (Hall da Fama)"
            className="p-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-amber-500/40 text-amber-300 hover:text-white transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline text-[11px]">Placar</span>
          </button>

          {/* Conquistas */}
          <button
            type="button"
            onClick={openAchievementsModal}
            title="Conquistas e Recompensas"
            className="p-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-emerald-500/45 text-emerald-300 hover:text-white transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
          >
            <Award className="w-4 h-4 text-emerald-400" />
            <span className="hidden md:inline text-[11px]">
              Conquistas ({achievementsSummary.unlockedCount}/{achievementsSummary.totalCount})
            </span>
          </button>

          {/* Multiplayer Firebase (Login Google) */}
          <button
            type="button"
            onClick={openMultiplayerModal}
            title="Multiplayer Online com Login Google (Firebase)"
            className={`p-2 rounded-lg border text-xs transition flex items-center gap-1.5 cursor-pointer ${
              multiplayerStatus.connected
                ? 'bg-emerald-950/90 border-emerald-500 text-emerald-300 ring-2 ring-emerald-500/30'
                : 'bg-stone-900 hover:bg-stone-800 border-emerald-700/60 text-emerald-400 hover:text-emerald-200'
            }`}
          >
            <Users className="w-4 h-4 text-emerald-400" />
            <span className="hidden sm:inline text-[11px] font-bold">
              {multiplayerStatus.connected ? `ONLINE (${multiplayerStatus.playerCount})` : 'Multiplayer'}
            </span>
          </button>

          {/* Botão do Desenvolvedor (ativo com cheat, debug ou para restaurar ILLEGAL INSTRUCTION) */}
          {(isCheatActive || isDebugMode || isIllegalInstructionBug) && (
            <button
              type="button"
              onClick={handleDeveloperButtonClick}
              title={isIllegalInstructionBug ? 'Restaurar tela bugada (Botão do Desenvolvedor)' : 'Página do desenvolvedor'}
              className={`p-2 rounded-lg border transition flex items-center gap-1.5 animate-pulse cursor-pointer ${
                isIllegalInstructionBug
                  ? 'bg-emerald-950/90 hover:bg-emerald-900 border-emerald-400 text-emerald-200'
                  : 'bg-red-950/80 hover:bg-red-900 border-red-500 text-red-300 hover:text-white'
              }`}
            >
              <Flame className={`w-4 h-4 ${isIllegalInstructionBug ? 'text-emerald-400' : 'text-red-400'}`} />
              <span className="hidden sm:inline text-[11px] font-bold">
                {isIllegalInstructionBug ? 'Restaurar (Dev)' : 'Dev'}
              </span>
            </button>
          )}

          {/* Editor de Fases (Memória Temporária) */}
          <button
            type="button"
            disabled={isModeAndEditorLocked}
            onClick={openLevelEditor}
            title={
              isModeAndEditorLocked
                ? 'Editor de Fases bloqueado após iniciar a partida (permitido no Modo Desenvolvedor ou usando o Editor)'
                : 'Editor de Fases (Memória Temporária)'
            }
            className="p-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-sky-600/50 text-sky-300 hover:text-white disabled:opacity-45 disabled:hover:bg-stone-900 disabled:hover:text-sky-300 disabled:cursor-not-allowed transition flex items-center gap-1.5 cursor-pointer"
          >
            {isModeAndEditorLocked ? (
              <Lock className="w-4 h-4 text-amber-400" />
            ) : (
              <Hammer className="w-4 h-4 text-sky-400" />
            )}
            <span className="hidden sm:inline text-[11px] font-bold">Editor</span>
          </button>

          {/* Correções Recentes com UID */}
          <button
            type="button"
            onClick={() => openUpdatesModal('fixes')}
            title="Correções recentes com UID específica"
            className="p-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-amber-500/45 text-amber-300 hover:text-white transition flex items-center gap-1.5 cursor-pointer"
          >
            <Wrench className="w-4 h-4 text-amber-400" />
            <span className="hidden md:inline text-[11px]">Correções</span>
          </button>

          {/* Novidades / Updates */}
          <button
            type="button"
            onClick={() => openUpdatesModal('all')}
            title="Novidades e atualizações recentes do jogo"
            className="p-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-purple-500/40 text-purple-300 hover:text-white transition flex items-center gap-1.5 cursor-pointer"
          >
            <ScrollText className="w-4 h-4 text-purple-400" />
            <span className="hidden sm:inline text-[11px]">Novidades</span>
          </button>

          {/* Settings */}
          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            title="Configurações e Fases"
            className="p-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-300 hover:text-white transition flex items-center gap-1.5"
          >
            <Settings className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline text-[11px]">Menu</span>
          </button>

          {/* Idioma Universal */}
          <label
            className="p-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-300 hover:text-white transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            title="Idioma universal da interface"
          >
            <Globe className={`w-4 h-4 text-sky-400 shrink-0 ${isTranslating ? 'animate-spin' : ''}`} />
            <select
              value={languageCode}
              onChange={(e) => setLanguageCode(e.target.value)}
              aria-label="Idioma da interface"
              data-no-translate="true"
              className="bg-transparent text-[11px] text-stone-200 focus:outline-none cursor-pointer max-w-[96px]"
            >
              {!supportedLanguages.some((l) => l.code === languageCode) && (
                <option value={languageCode} className="bg-stone-900 text-stone-100">
                  {languageMeta.nativeName}
                </option>
              )}
              {supportedLanguages.map((lang) => (
                <option key={lang.code} value={lang.code} className="bg-stone-900 text-stone-100">
                  {lang.code === 'pt-BR' ? 'PT-BR' : lang.nativeName}
                </option>
              ))}
            </select>
          </label>

          {/* Tradutor de Voz ao Vivo */}
          <button
            type="button"
            onClick={openLiveTranslatorModal}
            title="Tradutor de voz ao vivo"
            className="p-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-sky-600/45 text-sky-300 hover:text-white transition flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Languages className="w-4 h-4 text-sky-400" />
            <span className="hidden md:inline text-[11px]">Voz</span>
          </button>

          {/* Smart TV Mode Quick Button */}
          <button
            type="button"
            onClick={toggleSmartTvMode}
            title="Modo Smart TV (Controle Remoto)"
            className={`p-2 rounded-lg border transition flex items-center gap-1.5 cursor-pointer ${
              smartTvMode
                ? 'bg-sky-950/90 border-sky-400 text-sky-200'
                : 'bg-stone-900 hover:bg-stone-800 border-stone-800 text-stone-300 hover:text-white'
            }`}
          >
            <Tv className="w-4 h-4 text-sky-400" />
            <span className="hidden sm:inline text-[11px]">TV</span>
          </button>

          {/* PWA Install & Offline Status */}
          <OfflineIndicator />
          <PWAInstallButton />

          {/* Fullscreen */}
          <button
            type="button"
            onClick={toggleFullscreen}
            title="Tela Cheia"
            className="p-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-300 hover:text-white transition"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
        </div>
      )}

      {/* Mobile Compact Utility Strip (Install App, Offline Indicator, Menu & Mode Toggles below canvas when not fullscreen) */}
      {!isFullscreen && (
        <div className="flex sm:hidden w-full max-w-4xl px-3 py-2 items-center justify-between gap-2 text-stone-300 text-xs overflow-x-auto">
          <div className="flex items-center gap-2 shrink-0">
            <OfflineIndicator />
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={toggleTouchOverlayMode}
              aria-label="Alternar posição dos controles táteis"
              title="Alternar posição dos controles táteis"
              className={`min-h-[40px] px-3 py-1.5 rounded-lg border font-mono text-[11px] font-bold transition whitespace-nowrap flex items-center ${
                touchOverlayOnCanvas
                  ? 'bg-emerald-950/85 border-emerald-500/70 text-emerald-200'
                  : 'bg-stone-900 border-stone-700 text-stone-300'
              }`}
            >
              {touchOverlayOnCanvas ? 'D-Pad: Tela' : 'D-Pad: Barra'}
            </button>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openLiveTranslatorModal}
              aria-label="Tradutor de voz ao vivo"
              title="Tradutor de voz ao vivo"
              className="min-h-[40px] min-w-[40px] p-2 rounded-lg bg-stone-900 border border-sky-600/45 text-sky-300 flex items-center justify-center"
            >
              <Languages className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => openUpdatesModal('fixes')}
              aria-label="Correções recentes"
              title="Correções recentes"
              className="min-h-[40px] min-w-[40px] p-2 rounded-lg bg-stone-900 border border-amber-500/45 text-amber-300 flex items-center justify-center"
            >
              <Wrench className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              aria-label="Configurações"
              title="Configurações"
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-stone-900 border border-stone-700 text-stone-200 font-mono text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Settings className="w-4 h-4 text-amber-400" />
              <span>Menu</span>
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label="Tela Cheia"
              title="Tela Cheia"
              className="min-h-[40px] min-w-[40px] p-2 rounded-lg bg-stone-900 border border-stone-700 text-stone-200 flex items-center justify-center"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Smart TV Compact Remote Control Legend Strip */}
      {smartTvMode && !isFullscreen && (
        <div className="w-full max-w-4xl px-4 pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-sky-950/45 border border-sky-700/50 text-[11px] font-mono text-sky-100">
            <span className="flex items-center gap-1.5 font-bold text-sky-300">
              <Tv className="w-3.5 h-3.5 text-sky-400" />
              MODO SMART TV
            </span>
            <span className="text-stone-300">
              <strong className="text-amber-300">◀▶▼</strong> Mover/Cano •{' '}
              <strong className="text-amber-300">OK/Vermelho{smartTvJumpWithUp ? '/▲' : ''}</strong> Pular •{' '}
              <strong className="text-amber-300">Azul/Verde/Ch+/0</strong> Correr/Fogo •{' '}
              <strong className="text-amber-300">Voltar/Play-Pause</strong> Pausar
            </span>
          </div>
        </div>
      )}

      {/* Docked Touch Controls (Shown ONLY during active non-fullscreen gameplay; blocked in menus — R1.16.UF.4) */}
      {!isFullscreen &&
        !smartTvMode &&
        (!isMobileDevice || !touchOverlayOnCanvas) &&
        hasStarted &&
        !isSmwMapOpen &&
        !isPaused &&
        !isGameOver &&
        !isCampaignVictory &&
        !isMultiplayerMatchOver && (
        <TouchControls
          variant="docked"
          controls={controls}
          onControlChange={handleControlChange}
          isPaused={isPaused}
          onTogglePause={togglePauseGame}
          onSelectAction={handleSelectAction}
          reservePowerUp={stats.reservePowerUp ?? null}
          canExitClearedWorldStage={isCurrentSmwStageCleared}
          isMuted={soundStatus.muted}
          onToggleMute={toggleMute}
          onRestart={handleRestart}
          isFullscreen={isFullscreen}
          onToggleFullscreen={toggleFullscreen}
          onOpenMultiplayer={openMultiplayerModal}
          onOpenSettings={() => setIsSettingsOpen(true)}
          multiplayerConnected={multiplayerStatus.connected}
        />
      )}

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSelectLevel={handleSelectLevel}
        onRestart={handleRestart}
        isMuted={soundStatus.muted}
        onToggleMute={toggleMute}
        musicEnabled={soundStatus.musicEnabled}
        onToggleMusic={toggleMusic}
        volume={soundStatus.volume}
        onVolumeChange={handleVolumeChange}
        crtFilter={crtFilter}
        onToggleCrt={() => setCrtFilter(!crtFilter)}
        difficulty={difficulty}
        onSelectDifficulty={(diff: GameDifficulty) => {
          setDifficulty(diff);
          if (engineRef.current) {
            engineRef.current.setDifficulty(diff);
            setStats({ ...engineRef.current.stats });
          }
        }}
        resolutionScale={resolutionScale}
        onSelectResolution={(scale: ResolutionScale) => {
          setResolutionScale(scale);
        }}
        graphicsQuality={effectiveGraphicsQuality}
        onSelectGraphicsQuality={handleSelectGraphicsQuality}
        sharpHdContours={sharpHdContours}
        onToggleSharpHdContours={handleToggleSharpHdContours}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        touchOverlayOnCanvas={touchOverlayOnCanvas}
        onToggleTouchOverlay={toggleTouchOverlayMode}
        onOpenLevelEditor={openLevelEditor}
        onStartSingleplayer={handleStartSingleplayer}
        onStartSmwWorldMap={handleOpenSmwWorldMap}
        onLoadSmwWorldProgress={handleOpenSmwLoadProgress}
        smwSavedSlotsCount={smwSaveSlots.filter(Boolean).length}
        isDebugMode={isDebugMode}
        onToggleDebugMode={handleToggleDebugMode}
        smartTvMode={smartTvMode}
        onToggleSmartTvMode={toggleSmartTvMode}
        smartTvJumpWithUp={smartTvJumpWithUp}
        onToggleSmartTvJumpWithUp={toggleSmartTvJumpWithUp}
        smartTvAutoRun={smartTvAutoRun}
        onToggleSmartTvAutoRun={toggleSmartTvAutoRun}
        localCoopEnabled={localCoopEnabled}
        onToggleLocalCoop={handleToggleLocalCoop}
        isModeAndEditorLocked={isModeAndEditorLocked}
        currentEndlessSeedCode={stats.endlessSeedCode}
        onOpenCommunityMode={handleOpenCommunityMode}
        isSignedIn={Boolean(authUser)}
        authDisplayName={authUser?.displayName || maskEmailForDisplay(authUser?.email) || null}
        onSignInGoogle={async () => {
          const user = await signInWithGoogle();
          setAuthUser(user);
          const ok = await checkIsBureaucrat();
          setIsBureaucrat(ok);
        }}
        onSignOutGoogle={async () => {
          await signOutGoogle();
          setIsBureaucrat(false);
        }}
        isBureaucrat={Boolean(authUser && isBureaucrat)}
        isDeveloperMode={isDeveloperModeActive}
        onSetDeveloperMode={handleSetBureaucratDeveloperMode}
        onOpenDeveloperPage={() => {
          setIsSettingsOpen(false);
          setIsCheatMenuOpen(true);
        }}
        onOpenLegalModal={() => {
          setLegalModalTab('privacy');
          setIsLegalModalOpen(true);
        }}
        onSoundTestPlayed={() => {
          soundTestDirtyRef.current = true;
        }}
        ageChoice={ageSettings.ageChoice}
        replaceFemboyWithPeach={ageSettings.replaceFemboyWithPeach}
        onSelectAgeChoice={handleSelectAgeChoice}
        onToggleReplaceFemboyWithPeach={handleToggleReplaceFemboyWithPeach}
        onOpenLiveTranslator={openLiveTranslatorModal}
        extensionsState={extensionsState}
        onOpenExtensionsManager={() => setIsExtensionsModalOpen(true)}
        onOpenBureaucratAdmin={() => {
          setBureaucratAdminInitialSection('overview');
          setIsBureaucratAdminOpen(true);
        }}
      />

      {/* Leaderboard / Placar Modal */}
      <LeaderboardModal
        isOpen={isLeaderboardOpen}
        onClose={() => setIsLeaderboardOpen(false)}
        currentScore={stats.score}
        currentCoins={stats.coins}
        currentWorld={stats.world}
        currentRunId={engineRef.current?.currentRunId}
        currentCharacter={engineRef.current?.playerCharacter || 'mario'}
        currentDifficulty={difficulty}
        isCheatActive={isCheatActive}
        isCustomLevel={isCustomLevelActive}
        onScoresCleared={() => {
          engineRef.current?.resetLocalHighScore();
          setLastSavedRank(null);
          setStats(prev => ({ ...prev, highScore: 0, isNewHighScore: false }));
        }}
        onScoreSaved={(rank) => {
          if (engineRef.current) {
            engineRef.current.lastSavedRank = rank;
          }
          setLastSavedRank(rank);
          setStats(prev => ({
            ...prev,
            highScore: getTopScore(),
          }));
        }}
      />

      {/* Cheat Menu Modal ("lula132026") */}
      <CheatMenuModal
        isOpen={isCheatMenuOpen}
        onClose={() => setIsCheatMenuOpen(false)}
        infiniteLives={engineRef.current?.infiniteLives || false}
        isInfiniteLivesDisabled={Boolean(engineRef.current?.isFiniteLivesEnforcedMode())}
        isFemboy={marioPower === 'femboy'}
        isFamilySafeMode={isFamilySafeMode}
        isDebugMode={isDebugMode}
        isDebugPlacementActive={isDebugPlacementActive}
        switchStates={{
          yellow: smwProgress.yellowSwitchUnlocked,
          green: Boolean(smwProgress.greenSwitchUnlocked),
          red: Boolean(smwProgress.redSwitchUnlocked),
          pink: Boolean(smwProgress.pinkSwitchUnlocked),
          blue: Boolean(smwProgress.blueSwitchUnlocked),
        }}
        onToggleInfiniteLives={() => {
          engineRef.current?.toggleInfiniteLives();
          setStats({ ...engineRef.current!.stats });
        }}
        onToggleDebugMode={handleToggleDebugMode}
        onToggleDebugPlacement={handleToggleDebugPlacement}
        onSetPowerUp={(power: MarioPower | 'star') => {
          engineRef.current?.setPowerUp(power);
          if (engineRef.current) {
            setMarioPower(engineRef.current.marioPower);
          }
        }}
        onAddScore={(pts: number) => {
          engineRef.current?.addCheatScore(pts);
          setStats({ ...engineRef.current!.stats });
        }}
        onTeleportToEnd={() => {
          engineRef.current?.teleportToStageEnd();
          if (engineRef.current) {
            setStats({ ...engineRef.current.stats });
          }
        }}
        onWarpToSpecificStage={handleWarpToSpecificStage}
        onShowEndingCredits={() => {
          if (engineRef.current) {
            engineRef.current.startEndingCredits('dev_preview');
            setIsEndingCreditsActive(true);
          }
        }}
      />

      {/* Multiplayer por IP Modal (WazzimaGiygg / Mario) */}
      <MultiplayerModal
        isOpen={isMultiplayerOpen}
        onClose={() => setIsMultiplayerOpen(false)}
      />

      {/* Editor de Fases Modal (Memória Temporária do Navegador) */}
      <LevelEditorModal
        isOpen={isLevelEditorOpen}
        onClose={() => setIsLevelEditorOpen(false)}
        customLevels={customLevels}
        activeCustomLevelId={activeCustomLevelId}
        onUpdateCustomLevels={(levels, activeId) => {
          setCustomLevels(levels);
          setActiveCustomLevelId(activeId);
        }}
        onPlayLevel={handlePlayCustomLevel}
        customCampaignIds={customCampaignIds}
        onUpdateCustomCampaignIds={setCustomCampaignIds}
        onPlayCampaign={handlePlayCustomCampaign}
        onBackToMainMenu={handleReturnToMainMenu}
        editorImmortality={editorImmortality}
        onToggleEditorImmortality={enabled => {
          setEditorImmortality(enabled);
          if (engineRef.current?.level?.isCustom) {
            engineRef.current.setEditorImmortality(enabled);
          }
        }}
        onOpenCommunityMode={handleOpenCommunityMode}
        isFamilySafeMode={isFamilySafeMode}
        worldMapConfig={worldMapConfig}
        onApplyWorldMapJson={(nextWorld, openWorldMode, focusTarget) => {
          const cloned = cloneWorldMapJson(nextWorld);
          setWorldMapConfig(cloned);
          setIsCustomWorldMapLoaded(true);
          const targetIsland =
            (focusTarget?.islandId &&
              cloned.islands.find(i => i.id === focusTarget.islandId)) ||
            cloned.islands.find(i => i.id === cloned.defaultIslandId) ||
            cloned.islands[0];
          if (targetIsland) {
            const targetNode =
              (focusTarget?.nodeId &&
                targetIsland.nodes.find(n => n.id === focusTarget.nodeId)) ||
              targetIsland.nodes[0];
            setSmwProgress(prev => ({
              ...prev,
              selectedIslandId: targetIsland.id,
              selectedNodeId: targetNode?.id || prev.selectedNodeId,
              storySeen: true,
            }));
          }
          if (openWorldMode) {
            SoundEngine.get().stopMusic();
            isWorldOnlineModeRef.current = false;
            setIsWorldOnlineMode(false);
            offlineWorldMapBackupRef.current = null;
            activeWorldOnlineStageRef.current = null;
            setIsLevelEditorOpen(false);
            setIsCampaignVictory(false);
            setIsCustomLevelActive(false);
            setActiveCommunityLevel(null);
            setIsGameOver(false);
            setIsPaused(false);
            setIsStageClear(false);
            setHasStarted(true);
            setIsSmwModeActive(true);
            setIsSmwMapOpen(true);
            if (engineRef.current) {
              engineRef.current.isWorldOnlineMode = false;
              engineRef.current.registerCustomLevels(customLevelsRef.current);
              engineRef.current.returnToSmwOverworldState();
            }
          }
        }}
        onResetWorldMapJson={() => {
          const def = getDefaultWorldMapJson();
          setWorldMapConfig(def);
          setIsCustomWorldMapLoaded(false);
          const firstIsland =
            def.islands.find(i => i.id === def.defaultIslandId) || def.islands[0];
          if (firstIsland) {
            setSmwProgress(prev => ({
              ...prev,
              selectedIslandId: firstIsland.id,
              selectedNodeId: firstIsland.nodes[0]?.id || 'wiki-1-overworld',
            }));
          }
        }}
      />

      {/* Sandbox de Mapas (Edição rápida + Diagnóstico + Exportação JSON sem login) */}
      <MapSandboxModal
        isOpen={isMapSandboxOpen}
        onClose={() => setIsMapSandboxOpen(false)}
        customLevels={customLevels}
        onSaveToCustomLevels={savedLevel => {
          setCustomLevels(prev => {
            const exists = prev.some(l => l.id === savedLevel.id);
            const next = exists
              ? prev.map(l => (l.id === savedLevel.id ? savedLevel : l))
              : [...prev, savedLevel].slice(-EDITOR_MAX_CUSTOM_LEVELS);
            return next;
          });
          setActiveCustomLevelId(savedLevel.id);
        }}
        onPlayLevel={(lvl, opts) => {
          setIsMapSandboxOpen(false);
          handlePlayCustomLevel(lvl, opts);
        }}
        onOpenFullEditor={lvl => {
          setIsMapSandboxOpen(false);
          setActiveCustomLevelId(lvl.id);
          setIsLevelEditorOpen(true);
        }}
      />

      {/* Modo Comunidade (Fases JSON na Nuvem via Firebase + Login Google) */}
      <CommunityLevelsModal
        isOpen={isCommunityOpen}
        onClose={() => setIsCommunityOpen(false)}
        onPlayCommunityLevel={handlePlayCommunityLevel}
        onOpenLevelEditor={handleOpenEditorWithCommunityLevel}
        isEditorLocked={isModeAndEditorLocked}
      />

      {/* Updates / Correções Recentes Modal */}
      <UpdatesModal
        isOpen={isUpdatesOpen}
        initialFilter={updatesFilter}
        onClose={() => setIsUpdatesOpen(false)}
      />

      {/* LGPD & Marco Civil da Internet Modal */}
      <LegalComplianceModal
        isOpen={isLegalModalOpen}
        onClose={() => setIsLegalModalOpen(false)}
        isSignedIn={Boolean(authUser)}
        authUid={authUser?.uid ?? null}
        authEmail={authUser?.email ?? null}
        initialTab={legalModalTab}
        onPrivacyPreferencesChanged={next => {
          setLegalConsentStatus(next.consentStatus);
          setSmwSaveSlots(loadSmwSaveSlots());
        }}
        onDataPurged={scope => {
          setLegalConsentStatus('pending');
          setSmwSaveSlots(loadSmwSaveSlots());
          setSmwProgress(loadSmwBetaProgress());
          setLastSavedRank(null);
          if (engineRef.current) {
            engineRef.current.resetLocalHighScore();
            const cleared = engineRef.current.resetAchievements();
            setAchievements(cleared);
            setAchievementsSummary(engineRef.current.getAchievementSummary());
            setStats({ ...engineRef.current.stats, highScore: 0, isNewHighScore: false });
          }
          if (scope === 'all') {
            setIsBureaucrat(false);
          }
        }}
      />

      {/* Achievements Modal */}
      <AchievementsModal
        isOpen={isAchievementsOpen}
        onClose={() => setIsAchievementsOpen(false)}
        achievements={achievements}
        summary={achievementsSummary}
        onResetAchievements={() => {
          if (engineRef.current) {
            const next = engineRef.current.resetAchievements();
            setAchievements(next);
            setAchievementsSummary(engineRef.current.getAchievementSummary());
          }
        }}
      />

      {/* Live Speech-to-Speech Voice Translator Modal */}
      <LiveTranslatorModal
        isOpen={isLiveTranslatorOpen}
        onClose={() => setIsLiveTranslatorOpen(false)}
      />

      {/* Bureaucrat Game Extensions Manager Modal */}
      <ExtensionsManagerModal
        isOpen={isExtensionsModalOpen}
        onClose={() => setIsExtensionsModalOpen(false)}
        extensionsState={extensionsState}
        onExtensionsUpdated={(next) => {
          setExtensionsState(next);
          if (next.loaded) {
            setIsExtensionsWarningDismissed(false);
          }
        }}
        onReloadFromServer={reloadGameExtensions}
        isSignedIn={Boolean(authUser)}
        isBureaucrat={Boolean(authUser && isBureaucrat)}
        onSignInGoogle={async () => {
          const user = await signInWithGoogle();
          setAuthUser(user);
          const ok = await checkIsBureaucrat();
          setIsBureaucrat(ok);
        }}
      />

      {/* Exclusive Bureaucrat Administrators Page (Users, Extensions & Anti-Cheat Patrol Bots) */}
      <BureaucratAdminPage
        isOpen={isBureaucratAdminOpen}
        onClose={() => {
          setIsBureaucratAdminOpen(false);
          if (typeof window !== 'undefined' && window.location.hash === '#bureaucrat-admin') {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }
        }}
        initialSection={bureaucratAdminInitialSection}
        isSignedIn={Boolean(authUser)}
        isBureaucrat={Boolean(authUser && isBureaucrat)}
        currentUserUid={authUser?.uid || null}
        currentUserName={authUser?.displayName || maskEmailForDisplay(authUser?.email) || null}
        onSignInGoogle={async () => {
          const user = await signInWithGoogle();
          setAuthUser(user);
          const ok = await checkIsBureaucrat();
          setIsBureaucrat(ok);
        }}
        extensionsState={extensionsState}
        onExtensionsUpdated={(next) => {
          setExtensionsState(next);
          if (next.loaded) {
            setIsExtensionsWarningDismissed(false);
          }
        }}
        onReloadExtensions={reloadGameExtensions}
        botConfig={antiCheatBotConfig}
        onBotConfigUpdated={(next) => setAntiCheatBotConfig(next)}
        onRunBotPatrolNow={() => runBotPatrolNow(true)}
        lastPatrolResult={lastPatrolResult}
      />

      {/* Achievement Unlock Toast Notification */}
      {achievementToast && (
        <div
          role="status"
          className="fixed top-14 right-4 z-50 px-4 py-3 rounded-xl bg-stone-900/95 border-2 border-emerald-400 text-stone-100 shadow-2xl flex items-center gap-3 max-w-xs sm:max-w-sm animate-in fade-in slide-in-from-top-2"
        >
          <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-400 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5 text-amber-300" />
          </div>
          <div className="min-w-0 text-left">
            <div className="font-['Press_Start_2P',monospace] text-[9px] text-emerald-300">
              CONQUISTA DESBLOQUEADA!
            </div>
            <div className="mt-1 text-xs font-bold text-white truncate">
              {achievementToast.achievement.title}
            </div>
            <div className="text-[11px] font-mono text-amber-300 tabular-nums">
              +{achievementToast.rewardPoints.toLocaleString()} PTS
              {achievementToast.rewardLives > 0
                ? ` · +${achievementToast.rewardLives} ${achievementToast.rewardLives === 1 ? 'Vida' : 'Vidas'}`
                : ''}
            </div>
          </div>
        </div>
      )}

      {/* Multiplayer Logoff / Room Inactivity Toast Notification */}
      {multiplayerNotice && (
        <div
          className={`fixed top-14 z-50 px-4 py-2.5 rounded-xl border-2 font-mono text-xs shadow-2xl flex items-center gap-2 max-w-[92vw] ${
            multiplayerNotice.type === 'room_inactive'
              ? 'bg-amber-950/95 border-amber-400 text-amber-200'
              : 'bg-rose-950/95 border-rose-500 text-rose-100'
          }`}
        >
          {multiplayerNotice.type === 'room_inactive' ? (
            <Clock className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <WifiOff className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{multiplayerNotice.message}</span>
        </div>
      )}

      {/* Cheat Toast Notification */}
      {cheatToast && (
        <div className="fixed top-24 z-50 px-5 py-3 rounded-xl bg-red-950 border-2 border-red-500 text-amber-300 font-['Press_Start_2P',monospace] text-[10px] sm:text-xs shadow-2xl animate-bounce flex items-center gap-2">
          <Flame className="w-4 h-4 text-red-500 fill-red-500" />
          <span>{cheatToast}</span>
        </div>
      )}

      {/* Missing-Map Bureaucrat Notification Modal (World Online — R1.26.1PJ.0) */}
      {worldOnlineMissingPrompt && (
        <div
          role="dialog"
          aria-label="Mapa Ausente no World Online"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-lg rounded-2xl bg-stone-950 border-2 border-cyan-400/80 shadow-2xl p-5 text-left text-stone-100">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/70 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-amber-300" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-['Press_Start_2P',monospace] text-cyan-300">
                  WORLD ONLINE · MAPA AUSENTE
                </div>
                <h3 className="mt-1 text-base font-bold text-white truncate">
                  {worldOnlineMissingPrompt.title}
                </h3>
                <p className="mt-1.5 text-xs text-stone-300 leading-relaxed">
                  {worldOnlineMissingPrompt.detail}
                </p>
                <div className="mt-2.5 px-3 py-2 rounded-lg bg-stone-900 border border-stone-700 text-[11px] font-mono text-amber-300 flex flex-wrap items-center justify-between gap-2">
                  <span>Arquivo esperado: {worldOnlineMissingPrompt.suggestedFilename}</span>
                  <span className="text-cyan-300">Chave: {worldOnlineMissingPrompt.mapKey}</span>
                </div>
              </div>
            </div>

            {worldOnlineMissingPrompt.error && (
              <div className="mt-3 px-3 py-2 rounded-lg bg-rose-950/90 border border-rose-500/70 text-rose-200 text-xs">
                {worldOnlineMissingPrompt.error}
              </div>
            )}

            <div className="mt-4 rounded-xl bg-stone-900/90 border border-stone-800 p-3.5 space-y-3">
              {!authUser ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <p className="text-xs text-stone-300">
                    Entre com sua conta Google de burocrata para enviar este mapa para a nuvem do Firebase.
                  </p>
                  <button
                    type="button"
                    disabled={worldOnlineMissingPrompt.busy}
                    onClick={async () => {
                      setWorldOnlineMissingPrompt(prev =>
                        prev ? { ...prev, busy: true, error: undefined } : prev
                      );
                      try {
                        await signInWithGoogle();
                        const ok = await checkIsBureaucrat();
                        setIsBureaucrat(ok);
                      } catch (err) {
                        setWorldOnlineMissingPrompt(prev =>
                          prev
                            ? {
                                ...prev,
                                error: err instanceof Error ? err.message : 'Falha no login Google.',
                              }
                            : prev
                        );
                      } finally {
                        setWorldOnlineMissingPrompt(prev =>
                          prev ? { ...prev, busy: false } : prev
                        );
                      }
                    }}
                    className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition disabled:opacity-60"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Entrar com Google</span>
                  </button>
                </div>
              ) : !isBureaucrat ? (
                <div className="text-xs text-amber-200/90 leading-relaxed">
                  A conta Google conectada não possui permissão de burocrata para enviar mapas oficiais do World Online. Aguarde um burocrata publicar o mapa{' '}
                  <span className="font-mono text-amber-300">{worldOnlineMissingPrompt.suggestedFilename}</span>.
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="text-[11px] font-semibold text-emerald-300">
                    Burocrata autenticado — faça o upload deste mapa para a nuvem:
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {worldOnlineMissingPrompt.canSeedFromRepo && (
                      <button
                        type="button"
                        disabled={worldOnlineMissingPrompt.busy}
                        onClick={async () => {
                          const currentPrompt = worldOnlineMissingPrompt;
                          setWorldOnlineMissingPrompt(prev =>
                            prev ? { ...prev, busy: true, error: undefined } : prev
                          );
                          try {
                            if (currentPrompt.kind === 'world') {
                              const tpl = getLocalRepositoryWorldTemplate(currentPrompt.mapKey);
                              if (!tpl) {
                                throw new Error('Modelo padrão de mundo não encontrado no repositório.');
                              }
                              await uploadWorldOnlineWorld(
                                currentPrompt.mapKey,
                                tpl,
                                currentPrompt.suggestedFilename
                              );
                              setWorldOnlineMissingPrompt(null);
                              await handleOpenWorldOnline();
                              return;
                            }

                            const tpl = getLocalRepositoryStageTemplate(currentPrompt.mapKey);
                            if (!tpl) {
                              throw new Error('Modelo padrão da fase não encontrado no repositório.');
                            }
                            await uploadWorldOnlineStage(currentPrompt.mapKey, tpl, {
                              sourceFilename: currentPrompt.suggestedFilename,
                            });
                            setWorldOnlineMissingPrompt(null);
                            if (currentPrompt.pendingNodeId) {
                              handleEnterSmwStageRef.current(currentPrompt.pendingNodeId);
                            } else if (currentPrompt.retryWarpReq && engineRef.current) {
                              engineRef.current.isPaused = false;
                              setIsPaused(false);
                              engineRef.current.completeWorldOnlineWarp(tpl, currentPrompt.retryWarpReq);
                            }
                          } catch (err) {
                            setWorldOnlineMissingPrompt(prev =>
                              prev
                                ? {
                                    ...prev,
                                    busy: false,
                                    error: formatFirebaseUploadError(err, 'world_online'),
                                  }
                                : prev
                            );
                          }
                        }}
                        className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-60"
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        <span>
                          {worldOnlineMissingPrompt.busy ? 'Enviando...' : 'Enviar Mapa Padrão para Nuvem'}
                        </span>
                      </button>
                    )}

                    <input
                      ref={worldOnlineMissingFileInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={async e => {
                        const file = e.target.files?.[0];
                        const currentPrompt = worldOnlineMissingPrompt;
                        if (!file || !currentPrompt) return;
                        setWorldOnlineMissingPrompt(prev =>
                          prev ? { ...prev, busy: true, error: undefined } : prev
                        );
                        try {
                          const rawJson = await file.text();
                          if (currentPrompt.kind === 'world') {
                            await uploadWorldOnlineWorldFromJsonText(
                              currentPrompt.mapKey,
                              rawJson,
                              file.name
                            );
                            setWorldOnlineMissingPrompt(null);
                            await handleOpenWorldOnline();
                            return;
                          }

                          const uploaded = await uploadWorldOnlineStageFromJsonText(
                            currentPrompt.mapKey,
                            rawJson,
                            file.name
                          );
                          setWorldOnlineMissingPrompt(null);
                          if (currentPrompt.pendingNodeId) {
                            handleEnterSmwStageRef.current(currentPrompt.pendingNodeId);
                          } else if (currentPrompt.retryWarpReq && engineRef.current) {
                            engineRef.current.isPaused = false;
                            setIsPaused(false);
                            engineRef.current.completeWorldOnlineWarp(
                              uploaded.level,
                              currentPrompt.retryWarpReq
                            );
                          }
                        } catch (err) {
                          setWorldOnlineMissingPrompt(prev =>
                            prev
                              ? {
                                  ...prev,
                                  busy: false,
                                  error: formatFirebaseUploadError(err, 'world_online'),
                                }
                              : prev
                          );
                        } finally {
                          if (worldOnlineMissingFileInputRef.current) {
                            worldOnlineMissingFileInputRef.current.value = '';
                          }
                        }
                      }}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={worldOnlineMissingPrompt.busy}
                      onClick={() => worldOnlineMissingFileInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition disabled:opacity-60"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Enviar Arquivo .JSON Personalizado</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                disabled={worldOnlineMissingPrompt.busy}
                onClick={() => {
                  const hadWarp = Boolean(worldOnlineMissingPrompt.retryWarpReq);
                  setWorldOnlineMissingPrompt(null);
                  if (hadWarp && engineRef.current) {
                    engineRef.current.isPaused = false;
                    setIsPaused(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 text-xs font-medium cursor-pointer transition"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Easy Mode Suggestion Modal after > 6 deaths on Medium/Hard */}
      {isEasyModeSuggestionOpen && (difficulty === 'normal' || difficulty === 'hard') && (
        <div
          role="dialog"
          aria-label="Sugestão de Modo Fácil"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border-2 border-emerald-400/80 bg-stone-900 p-5 shadow-2xl text-stone-100">
            <div className="flex items-center gap-2.5 mb-3">
              <Shield className="w-5 h-5 text-emerald-400 shrink-0" />
              <h2 className="font-['Press_Start_2P',monospace] text-xs sm:text-sm text-emerald-300 leading-snug">
                FASE DESAFIADORA?
              </h2>
            </div>

            <p className="text-xs sm:text-sm text-stone-200 leading-relaxed mb-3">
              Você morreu{' '}
              <strong className="text-amber-300">{stats.stageDeaths ?? 7} vezes</strong> na fase{' '}
              <strong className="text-white">
                {engineRef.current?.level?.name || engineRef.current?.level?.biomeLabel || 'atual'}
              </strong>{' '}
              jogando no modo{' '}
              <strong className="text-amber-300">{difficulty === 'hard' ? 'Difícil' : 'Médio'}</strong>.
            </p>

            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-3 mb-4 text-[11px] sm:text-xs text-emerald-100 space-y-1">
              <div className="font-bold text-emerald-300">Deseja trocar para o Modo Fácil?</div>
              <p className="text-emerald-100/90 leading-relaxed">
                No Modo Fácil você joga com mais fôlego: 5 vidas garantidas, Super Mario e +80 segundos extras no relógio.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={handleAcceptEasyModeSuggestion}
                className="w-full px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-300/80 text-white font-['Press_Start_2P',monospace] text-[10px] sm:text-xs font-bold shadow-lg cursor-pointer transition"
              >
                Trocar para o Modo Fácil
              </button>
              <button
                type="button"
                onClick={handleDismissEasyModeSuggestion}
                className="w-full px-4 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 font-mono text-xs font-semibold cursor-pointer transition"
              >
                Continuar no modo {difficulty === 'hard' ? 'Difícil' : 'Médio'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Age Rating Selection Modal (-18 vs 18+ — R1.08.1N2.02) */}
      {(isAgeGateOpen || (!hasStarted && !isCommercialOpen && ageSettings.ageChoice === 'unset')) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border-2 border-amber-500/70 bg-stone-900 p-5 shadow-2xl text-stone-100">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-emerald-400 shrink-0" />
                <h2 className="font-['Press_Start_2P',monospace] text-xs sm:text-sm text-amber-300">
                  VERIFICAÇÃO DE IDADE
                </h2>
              </div>
              {ageSettings.ageChoice !== 'unset' && (
                <button
                  type="button"
                  onClick={() => {
                    setPendingStartAction(null);
                    setIsAgeGateOpen(false);
                  }}
                  className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs cursor-pointer"
                >
                  Fechar
                </button>
              )}
            </div>

            <p className="text-xs sm:text-sm text-stone-300 leading-relaxed mb-4">
              Para iniciar o jogo, informe sua faixa etária. Jogadores menores de 18 anos jogam no{' '}
              <strong className="text-emerald-300">Modo Livre (Princesa Peach)</strong>, com termos sugestivos filtrados e o power-up especial alternativo desativado.
            </p>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => handleSelectAgeChoice('under18')}
                className="w-full px-4 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 border border-emerald-400/80 text-white text-left cursor-pointer transition shadow-lg"
              >
                <div className="font-['Press_Start_2P',monospace] text-[10px] sm:text-xs text-emerald-100">
                  MENOR DE 18 ANOS (-18 / LIVRE)
                </div>
                <div className="text-[11px] text-emerald-50/90 mt-1">
                  Substitui pela Princesa Peach, filtra termos inapropriados e desativa o power-up Femboy.
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSelectAgeChoice('adult18plus')}
                className="w-full px-4 py-3 rounded-xl bg-amber-700/90 hover:bg-amber-600 border border-amber-400/70 text-white text-left cursor-pointer transition shadow-lg"
              >
                <div className="font-['Press_Start_2P',monospace] text-[10px] sm:text-xs text-amber-100">
                  18 ANOS OU MAIS (18+)
                </div>
                <div className="text-[11px] text-amber-50/90 mt-1">
                  Mantém a versão padrão completa (você ainda pode ativar "Princesa Peach" nas Opções).
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* YouTube-Style WazzimaGiygg Ecosystem Pre-Roll Commercial (15s Skip Guard) */}
      <WazzimaCommercialOverlay
        isOpen={isCommercialOpen}
        commercial={activeCommercial}
        onSkipCommercial={() => {
          const sound = SoundEngine.get();
          sound.setCommercialSuspended(false);
          sound.resume();
          setSoundStatus(sound.getStatus());
          setIsCommercialOpen(false);
        }}
      />
      </div>
    </div>
  );
};
