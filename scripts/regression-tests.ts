/**
 * Automated Regression Test Suite — R0.15.6J.3
 * Verifies preservation of original physics, power-ups, scoring, lives,
 * death/dev-mode guards, all game modes/levels, Firebase rules + Google Auth integrity,
 * and same-version multiplayer interoperability.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

// --- Minimal Headless Canvas/DOM Stubs for Node.js Execution ---
function installHeadlessDomStubs() {
  const noop = () => {};
  const ctxStub = {
    imageSmoothingEnabled: false,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '10px monospace',
    textAlign: 'left',
    globalAlpha: 1,
    fillRect: noop,
    clearRect: noop,
    strokeRect: noop,
    rect: noop,
    clip: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    fill: noop,
    stroke: noop,
    drawImage: noop,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    fillText: noop,
    measureText: (text: string) => ({ width: text.length * 6 }),
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
    }),
    putImageData: noop,
  };

  (globalThis as any).document = {
    createElement: () => ({
      width: 16,
      height: 16,
      getContext: () => ctxStub,
    }),
  };
}

installHeadlessDomStubs();

import { GameEngine } from '../src/game/engine.ts';
import { Goomba, KoopaTroopa, PiranhaPlant, Player, QuestionBlock, TileMap } from '../src/components/GameCanvas.tsx';
import {
  isModeAndEditorLocked,
  canOpenLevelEditor,
  canSwitchGameMode,
  canExitToMainMenu,
} from '../src/game/modePolicy.ts';
import {
  createWorld1_1,
  createWorld1_2,
  createWorld2_2,
  createWorldGhostHouse,
  createWorld1_4,
  createEndlessLevel,
  materializeEndlessChunk,
  materializeAllEndlessChunks,
  normalizeEndlessSeed,
  formatEndlessSeed,
  ENDLESS_BIOME_CYCLE,
  ENDLESS_CHUNK_WIDTH,
  ENDLESS_INITIAL_CHUNKS,
  createSingleplayerLevel,
  createBlankCustomLevel,
  createSecretVault,
  sanitizeCustomLevelEntities,
  parseImportedLevelFile,
  parseWorldStageFromJson,
  serializeLevelToFileJson,
  placeKeyCavePipeInLevel,
  pruneKeyCavePipeWarps,
  placeSurfaceExitPipeInLevel,
  pruneSurfaceExitPipeWarps,
  isSurfaceExitPipeWarp,
  placeGhostDoorInLevel,
  pruneGhostDoorWarps,
  isGhostDoorTile,
  isGhostOutsideExitDoorWarp,
  placeWarpPipeInLevel,
  placeWCoinInLevel,
  placeMidwayCheckpointInLevel,
  insertLevelColumnAt,
  deleteLevelColumnAt,
  applyTerrainPresetToLevel,
  shiftLevelTiles,
  replaceTileTypeInLevel,
  mirrorLevelHorizontally,
  clearLevelScreenAt,
  KEY_CAVE_PIPE_TARGET,
  isPowerUpBoxContent,
  normalizeHexLevelCode,
  formatHexCoord,
  parseHexCoord,
  EDITOR_MAX_ENEMIES,
  EDITOR_MAX_COINS,
  EDITOR_MAX_FLOATING_PLATFORMS,
  EDITOR_MAX_TOTAL_ENTITIES,
  STAGE_W_COINS_COUNT,
  THEME_DEFAULT_BG,
  hasValidStageGoal,
  isSmwExclamTileType,
  createWorldDesertStage,
  createWorldSnowStage,
  createWorldSkyStage,
  createWorldForestStage,
  createWorldVolcanoStage,
  createWorldNightStage,
  createWorldSunsetStage,
  createWorldStarWorldStage,
  applyStageEntryConditionsToLevel,
  evaluateStageEntryCondition,
  sanitizeMessageBlockText,
  inspectLevelForWorldMode,
  mirrorLevelScreenAt,
  adaptLevelTilesToTheme,
  clearLevelSprites,
  bindMidiToStageJsonText,
  EDITOR_MAX_SECONDARY_ENTRANCES,
  insertLevelScreenAt,
  deleteLevelScreenAt,
  swapLevelScreens,
  fillScreenStructure,
  replaceTileTypeInScreen,
  computeLevelStatistics,
  placeSecondaryEntranceInLevel,
  flipScreenEnemiesFacing,
  convertScreenCoinsAndBlocks,
  validateLevelPlayability,
} from '../src/game/levels.ts';
import { FieldValue, serverTimestamp, Timestamp } from 'firebase/firestore';
import {
  normalizeWorldOnlineKey,
  resolveWorldOnlineStageRef,
  getWorldSuggestedFilename,
  getLocalRepositoryStageTemplate,
  getLocalRepositoryWorldTemplate,
  getCanonicalWorldOnlineStageChoices,
  buildWorldOnlineStageDocData,
  buildWorldOnlineWorldDocData,
  findNestedArrayPath,
  stripUndefinedDeep,
} from '../src/game/worldOnline.ts';
import {
  buildCommunityLevelDocument,
  estimateFirestoreDocumentBytes,
  FIRESTORE_SAFE_DOC_BYTES,
  firestoreDocToCommunityLevel,
  levelDataToFirestorePayload,
  COMMUNITY_MAX_BLOCKS,
  COMMUNITY_TITLE_MAX_LEN,
  COMMUNITY_DESC_MAX_LEN,
} from '../src/game/communityLevels.ts';
import {
  buildTestStandardMidiBytes,
  compileCloudMidiJsonToMidiExecution,
  compileCustomMidiBgmToStandardMidiBytes,
  MIDI_RICH_MAX_NOTES,
  parseMidiFileRichBgm,
  parseMidiFileToCustomBgm,
  sanitizeCustomMidiBgm,
} from '../src/game/midiBgm.ts';
import {
  REPO_MIDI_JINGLES,
  REPO_MIDI_TRACKS,
  getRepositoryDefaultMidiBgm,
  getRepositoryDefaultMidiJingle,
  getRepositoryMidiJingleRawBytes,
  listAllDetectedRepositoryMidiFiles,
  listLoadedRepositoryMidiJingles,
  listLoadedRepositoryMidiTracks,
  setRepositoryMidiDisabledForTest,
} from '../src/game/midiRepo.ts';
import {
  MARIO_PAINT_STAMPS,
  COMPOSER_DRUM_LANES,
  composerProjectToCustomMidiBgm,
  createEmptyComposerProject,
  customMidiBgmToComposerProject,
  exportComposerProjectToStandardMidiBytes,
  importStandardMidiBytesToComposerProject,
  makeComposerNoteId,
} from '../src/game/midiComposer.ts';
import {
  buildCloudMidiTrackDocument,
  downloadAndCompileCloudMidiTrack,
  resolveLevelCloudMidiForExecution,
} from '../src/game/cloudMidi.ts';
import {
  classifyGmInstrumentPatch,
  classifySnesInstrument,
  getSnesInstrumentCatalogEntry,
  getSnesInstrumentSpec,
  SNES_INSTRUMENT_CATALOG,
  SoundEngine,
} from '../src/game/audio.ts';
import {
  buildSnesDspBus,
  buildSnesSfxMasterBus,
  createSnesSoftClipCurve,
  SnesWavetableBank,
  type SnesInstrumentPreset,
  type SnesSynthProfile,
  type SnesWavetableId,
} from '../src/game/snesDsp.ts';
import {
  formatSoundTestDuration,
  getDetectedAudioFolders,
  getDigitalRepoSoundTestCatalog,
  getMultiFolderAudioTestCatalog,
  getSoundTestCatalog,
  getUnifiedAudioItemDownloadBytes,
  parseScannedAudioFileBytes,
  SOUND_TEST_ENTRIES,
  stepSoundTestIndex,
} from '../src/game/soundTest.ts';
import { formatFirebaseUploadError, OperationType } from '../src/firebase.ts';
import { CameraSystem } from '../src/game/camera.ts';
import { EnemySpawnManager } from '../src/game/enemySpawnManager.ts';
import { AchievementManager } from '../src/game/achievements.ts';
import {
  buildExtensionsLoadWarning,
  buildGameExtensionsRegistryWritePayload,
  DEFAULT_GAME_EXTENSION_STATES,
  GAME_EXTENSION_IDS,
  GAME_EXTENSIONS_CATALOG,
  GAME_EXTENSIONS_NOTES_MAX_LEN,
  GAME_EXTENSIONS_REGISTRY_DOC_ID,
  GAME_EXTENSIONS_SCHEMA_VERSION,
  getDisabledCriticalExtensions,
  getDisabledExtensions,
  isExtensionEnabled,
  isValidExtensionStatesMap,
  loadGameExtensionsAtStartup,
  sanitizeExtensionStates,
} from '../src/game/extensions.ts';
import {
  buildSystemExtensionsFileTree,
  classifyFirebaseEntityKind,
  EXTENSION_APP_FILE_CLASSIFICATION,
  EXTENSIONS_INNER_FOLDER_ID,
  EXTENSIONS_PARENT_FOLDER_ID,
  FIREBASE_COLLECTIONS_CATALOG,
  FIREBASE_FOLDER_CLASSIFICATION,
  FIREBASE_JSON_FILE_CLASSIFICATION,
  getSystemFolderApplicationFiles,
  getSystemFolderBreadcrumbs,
  getSystemFolderDirectSubfolders,
  parseEditableExtensionAppJson,
  serializeFirestoreValueForJson,
  SYSTEM_ROOT_FOLDER_ID,
} from '../src/game/adminFileExplorer.ts';
import {
  auditAllGameMaps,
  auditLevelConfiguration,
  repairLevelConfigurationDefects,
  repairPipeWarpHitboxesInLevel,
} from '../src/game/mapConfigAudit.ts';
import {
  PATROL_BOT_CATALOG,
  DEFAULT_ANTI_CHEAT_BOT_CONFIG,
  sanitizeAntiCheatBotConfig,
  buildAntiCheatBotRegistryPayload,
  buildUserModerationPayload,
  buildAntiCheatIncidentPayload,
  computeExpectedMinClearSeconds,
  analyzeStageClearForCheats,
  recordStageClearTelemetryAndAudit,
  runAutomatedBotPatrolSweep,
  getLocalAntiCheatIncidents,
} from '../src/game/antiCheatBots.ts';
import {
  JOHANNNNES_CASTLE_1_BOSS_NAME,
  SMW_ISLANDS,
  SMW_ISLAND2_NODES,
  SMW_ISLAND2_PATH_SEGMENTS,
  SMW_ISLAND2_UNAVAILABLE_MSG,
  SMW_PATH_SEGMENTS,
  SMW_WIKIWORLD_NODES,
  SMW_DEV_ONLY_SWITCH_PALACES,
  WORLD_STAGE_JSON_REGISTRY,
  HEX_LEVEL_LIST,
  inspectHexLevelTarget,
  resolveHexLevelTarget,
  createSmwWiki1SecretRoom,
  createSmwWikiWorldStage,
  getWorldStageFilename,
  findSmwMapPath,
  isSmwNodeUnlocked,
  isSmwNodeCompletedAndLocked,
  canEnterSmwNode,
  loadSmwBetaProgress,
  saveSmwBetaProgress,
  loadSmwSaveSlots,
  saveSmwToSlot,
  deleteSmwSlot,
  applySmwSlotToProgress,
  applySmwStageCompletion,
  resolveSmwDirectionalStep,
  isSmwNodeCleared,
  canExitSmwStageWithSelect,
  buildOrthogonalWaypoints,
  evaluateSmwPathSegment,
  getDefaultWorldMapJson,
  parseWorldMapJson,
  serializeWorldMapToJson,
  resolveWorldStageForNode,
  WORLD_JSON_FILES_REGISTRY,
  LM_OVERWORLD_GRID_COLS,
  LM_OVERWORLD_GRID_ROWS,
  gridCoordToPercent,
  percentToGridCoord,
  isSmwPortalNode,
  parseSingleWorldJson,
  serializeSingleWorldToJson,
  mergeSingleWorldIntoPack,
  getMainWorlds,
  getSubworlds,
  getLinkedSubworld,
  getLinkedParentWorld,
  getSmwIslandUnlockStatus,
  isSmwIslandUnlocked,
  isSmwSwitchColorUnlocked,
  getUnlockedSmwSwitchColors,
  getNextUnlockedWorldAfterCastle,
  getWorldCastleNode,
  SMW_WORLD_ENTRY_DURATION_MS,
  computeSmwWorldEntryFrame,
  SMW_CASTLE_DESTROY_DURATION_MS,
  computeSmwCastleDestructionFrame,
  createFreshSmwProgress,
  getLatestSmwSaveSlot,
  resolveSmwGameOverResetProgress,
  type SmwBetaProgress,
} from '../src/game/smwWorldMap.ts';
import {
  CORE_GAME_CANVAS_STRINGS,
  DEFAULT_SOURCE_LANGUAGE,
  SUPPORTED_LANGUAGES,
  drainPendingCanvasTexts,
  getActiveUiLanguage,
  getLanguageCache,
  getLanguageMeta,
  isRtlLanguage,
  setActiveUiLanguage,
  shouldSkipTranslatableText,
  tGame,
} from '../src/game/translator.ts';
import {
  CREDITS_BANNER_TEXT,
  CREDITS_CASTLE_NAME,
  CREDITS_CELEBRATION_PLAYERS,
  CREDITS_FINAL_WORD,
  CREDITS_JOURNEY_BIOMES,
  CREDITS_MONSTER_CAST,
  CREDITS_SECTIONS,
  CREDITS_TIMING,
  DEFAULT_CREDITS_FALLBACK_DURATION_SEC,
  getCreditsTiming,
  getCreditsTimingForDuration,
  resolveCreditsPhase,
} from '../src/game/creditsData.ts';
import {
  ALL_GAME_LOCAL_STORAGE_KEYS,
  buildPortableUserDataExportBundle,
  canPersistOptionalLocalData,
  GAME_DATA_INVENTORY,
  getLegalPrivacyPreferences,
  getSafePublicDisplayName,
  getSafePublicPhotoUrl,
  LEGAL_COMPLIANCE_RULES,
  LEGAL_POLICY_VERSION,
  LEGAL_PRIVACY_STORAGE_KEY,
  maskEmailForDisplay,
  OPTIONAL_GAME_LOCAL_STORAGE_KEYS,
  purgeAllLocalGameData,
  resetLegalPrivacyPreferencesForTest,
  sanitizePublicTextForLgpdAndMarcoCivil,
  saveLegalPrivacyPreferences,
} from '../src/game/legalCompliance.ts';
import { clearHighScores, getHighScores, saveNewScore } from '../src/game/scoreboard.ts';
import {
  getLoadedSpriteAssetCount,
  getSpriteAssetUrl,
  getSpriteManifest,
  getSpriteSheetUrl,
} from '../src/game/spriteRepo.ts';
import { buildStraightPathSvgData } from '../src/components/Smb3WorldBoardSvg.tsx';
import { GAME_UPDATES } from '../src/components/UpdatesModal.tsx';
import {
  SMT_CURRENT_UPDATE_ID,
  SMT_UPDATE_ID_SPEC,
  formatSmtUpdateId,
  formatSmtUpdateIdFromDate,
  isValidSmtUpdateId,
  parseCentralReportUpdateId,
  parseSmtUpdateId,
} from '../src/game/updateIds.ts';
import {
  ALL_DIGITAL_AUDIO_FORMATS,
  GEW_DIGITAL_FORMATS,
  SMT_DIGITAL_FORMATS,
  buildGewEcosystemDigitalBank,
  buildSmtStudioDigitalBank,
  decodeBrrSample,
  decodeVagSample,
  decodeXaAdpcmSector,
  encodeBrrBlocks,
  encodeVagBlocks,
  loadDigitalAudioPayload,
  parseSeqToCustomMidi,
  parseSf2File,
  parseSpcFile,
} from '../src/game/digitalAudioData.ts';
import {
  DIGITAL_AUDIO_LEVEL_DIRS,
  clearRepositoryDigitalAssetsForTest,
  getRepositoryDigitalAssetsForStem,
  hasRepositoryDigitalAssetForStem,
  listLoadedRepositoryDigitalAssets,
  registerRepositoryDigitalAssetForTest,
  setRepositoryDigitalDisabledForTest,
} from '../src/game/digitalAudioRepo.ts';
import {
  getAgeRatingBadgeLabel,
  getAgeRatingSettings,
  getPrincessDisplayTitle,
  getPrincessSpeakerLabel,
  isFamilySafeModeEnabled,
  isFemboyPowerDisabled,
  sanitizeItemContentForAgeRating,
  sanitizeItemTypeForAgeRating,
  sanitizeMarioPowerForAgeRating,
  sanitizeTextForAgeRating,
  setAgeRatingChoice,
  setReplaceFemboyWithPeach,
} from '../src/game/ageRating.ts';
import {
  isSmartTvUserAgent,
  isLikelySmartTvRemoteKey,
  resolveTvRemoteAction,
  findBestSpatialCandidateIndex,
} from '../src/game/smartTv.ts';
import {
  COMMERCIAL_SKIP_DELAY_SECONDS,
  WAZZIMAGIYGG_COMMERCIALS,
  WAZZIMA_EXTERNAL_LINK_PREFIX,
  canSkipCommercial,
  formatExternalLink,
  getActiveCommercialScene,
  getCommercialById,
  getCommercialRemainingSeconds,
  getDossierWazzimaCommercial,
  getNextCommercialInRotation,
  getPrimaryWazzimaCommercial,
} from '../src/game/commercials.ts';
import {
  EDITOR_MAX_LEVEL_WIDTH,
  MESSAGE_BLOCK_MAX_LEN,
  type Enemy,
  type Item,
  type LevelData,
  type LevelTheme,
  type StageEntryContext,
  type TileType,
} from '../src/game/types.ts';
import { NES_COLORS, SNES_COLORS, SpriteAtlas } from '../src/game/sprites.ts';

function stepEngine(engine: GameEngine, frames: number, deltaMs = 16.67) {
  for (let i = 0; i < frames; i++) {
    engine.update(deltaMs);
  }
}

function createFreshEngine(): GameEngine {
  const engine = new GameEngine();
  engine.isGameStarted = true;
  engine.intermissionTimer = 0;
  engine.isPaused = false;
  engine.marioInvulnerableTimer = 0;
  engine.marioGrowthTimer = 0;
  engine.marioShrinkTimer = 0;
  engine.marioStarTimer = 0;
  return engine;
}

function createStandardSmwW1Fixture(): LevelData {
  const actual = createSmwWikiWorldStage('wiki-1-overworld');
  if (
    actual.flagX < 99000 &&
    actual.tiles[11]?.[33]?.type === 'pipe_warp_top_left' &&
    actual.pipeWarps?.some(pw => pw.toLevel === 'smw-wiki-1-secret') &&
    actual.carryables?.some(c => c.kind === 'p_switch_blue')
  ) {
    return actual;
  }
  const base = createWorld1_1();
  base.id = 'smw-wiki-1';
  base.smwNodeId = 'wiki-1-overworld';
  base.smwWorldName = 'Ilha WikiWorldWeb';
  base.isCustom = false;
  base.biomeLabel = "YOSHI'S ISLAND · W-1";
  base.tiles[11][33] = { type: 'pipe_warp_top_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
  base.tiles[11][34] = { type: 'pipe_warp_top_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
  base.tiles[12][33] = { type: 'pipe_body_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
  base.tiles[12][34] = { type: 'pipe_body_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
  base.tiles[9][33] = null;
  base.tiles[9][34] = null;
  base.tiles[10][33] = null;
  base.tiles[10][34] = null;
  base.pipeWarps = [
    ...(base.pipeWarps ?? []),
    {
      from: { x: 33 * 16, y: 10 * 16, width: 32, height: 18 },
      toLevel: 'smw-wiki-1-secret',
      toPos: { x: 48, y: 192 },
      type: 'down',
    },
  ];
  base.carryables = [{ kind: 'p_switch_blue', x: 180, y: 192 }];
  return base;
}

function makeItem(id: number, type: Item['type'], x: number, y: number): Item {
  return {
    id,
    type,
    x,
    y,
    vx: 0,
    vy: 0,
    width: 16,
    height: 16,
    grounded: true,
    collected: false,
    emerging: false,
    emergeY: y,
  };
}

function makeEnemy(id: number, type: Enemy['type'], x: number, y: number): Enemy {
  return {
    id,
    type,
    x,
    y,
    vx: -0.6,
    vy: 0,
    width: 16,
    height: type === 'koopa' || type === 'red_koopa' ? 24 : 16,
    alive: true,
    state: 'walk',
    stateTimer: 0,
    facing: 'left',
    animFrame: 0,
    animTimer: 0,
  };
}

let passed = 0;
function test(name: string, fn: () => void | Promise<void>): Promise<void> {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passed += 1;
      console.log(`  [PASS] ${name}`);
    });
}

async function runPhysicsTests() {
  console.log('\n[1/6] Física Original & Movimentação');

  await test('Constantes NES e dimensões originais preservadas (256x240, tile 16px)', () => {
    assert.equal(GameEngine.NES_WIDTH, 256);
    assert.equal(GameEngine.NES_HEIGHT, 240);
    assert.equal(GameEngine.TILE_SIZE, 16);
  });

  await test('Velocidade máxima de caminhada (2.0) vs corrida (3.4) e atrito firme no chão', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    // Settle on ground
    stepEngine(engine, 10);
    assert.equal(engine.marioGrounded, true);

    // Walk right
    engine.controls.right = true;
    engine.controls.run = false;
    stepEngine(engine, 40);
    assert.ok(engine.marioVx > 1.8 && engine.marioVx <= 2.01, `walk vx=${engine.marioVx}`);

    // Run right
    engine.controls.run = true;
    stepEngine(engine, 40);
    assert.ok(engine.marioVx > 3.2 && engine.marioVx <= 3.41, `run vx=${engine.marioVx}`);

    // Release -> crisp stop
    engine.controls.right = false;
    engine.controls.run = false;
    stepEngine(engine, 25);
    assert.equal(engine.marioVx, 0);
    assert.equal(engine.marioState, 'idle');
  });

  await test('Impulso de salto (-7.4/-8.4), corte variável (-2.5) e gravidade (0.38/0.62)', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 10);
    assert.equal(engine.marioGrounded, true);

    // Standing walk jump
    engine.controls.jump = true;
    engine.update(16.67);
    // Impulse was -7.4 + ascending gravity 0.38 = -7.02
    assert.ok(Math.abs(engine.marioVy - (-7.4 + 0.38)) < 1e-4, `first jump vy=${engine.marioVy}`);
    assert.equal(engine.marioGrounded, false);

    // Releasing jump early cuts ascent cleanly to -2.5 + gravity
    engine.controls.jump = false;
    engine.update(16.67);
    assert.ok(engine.marioVy >= -2.5, `variable jump cut vy=${engine.marioVy}`);

    // Settle back on ground
    stepEngine(engine, 50);
    assert.equal(engine.marioGrounded, true);
    assert.equal(engine.marioVy, 0);

    // Running jump impulse (-8.4)
    engine.controls.run = true;
    engine.controls.jump = true;
    engine.update(16.67);
    assert.ok(Math.abs(engine.marioVy - (-8.4 + 0.38)) < 1e-4, `run jump vy=${engine.marioVy}`);
  });

  await test('Física aquática preservada no Mundo 2-2 (gravidade reduzida e nado)', () => {
    const engine = createFreshEngine();
    engine.loadLevel(createWorld2_2(), false, false, false);
    engine.intermissionTimer = 0;
    engine.enemies = [];
    engine.marioX = 80;
    engine.marioY = 120;
    engine.controls.jump = true;
    engine.update(16.67);
    assert.ok(engine.marioVy < -2.0 && engine.marioVy > -3.2, `swim vy=${engine.marioVy}`);
  });

  await test('Classe Player em GameCanvas replica velocidade, gravidade e pulo originais do NES', () => {
    const player = new Player(40, 192, 'small');
    assert.equal(Player.WIDTH, 16);
    assert.equal(Player.SMALL_HEIGHT, 16);
    assert.equal(Player.BIG_HEIGHT, 30);
    assert.equal(Player.WALK_MAX_SPEED, 2.0);
    assert.equal(Player.RUN_MAX_SPEED, 3.4);
    assert.equal(Player.GRAVITY_ASCENDING, 0.38);
    assert.equal(Player.GRAVITY_DESCENDING, 0.62);
    assert.equal(Player.WALK_JUMP_IMPULSE, -7.4);
    assert.equal(Player.RUN_JUMP_IMPULSE, -8.4);

    // 1. Settle on ground (y + height = 208)
    for (let i = 0; i < 10; i++) {
      player.update({}, { groundY: 208 });
    }
    assert.equal(player.grounded, true);
    assert.equal(player.y, 192);
    assert.equal(player.vy, 0);

    // 2. Walk vs Run velocity & skidding/friction
    for (let i = 0; i < 40; i++) {
      player.update({ right: true, run: false }, { groundY: 208 });
    }
    assert.ok(player.vx > 1.8 && player.vx <= 2.01, `player walk vx=${player.vx}`);
    assert.equal(player.state, 'running');

    for (let i = 0; i < 40; i++) {
      player.update({ right: true, run: true }, { groundY: 208 });
    }
    assert.ok(player.vx > 3.2 && player.vx <= 3.41, `player run vx=${player.vx}`);

    // Skid on turnaround
    player.update({ left: true, run: true }, { groundY: 208 });
    assert.equal(player.state, 'skidding');

    // Crisp stop on release
    for (let i = 0; i < 30; i++) {
      player.update({}, { groundY: 208 });
    }
    assert.equal(player.vx, 0);
    assert.equal(player.state, 'idle');

    // 3. Standing jump (-7.4 + 0.38), variable jump cut (-2.5 + 0.38), descending gravity (0.62), terminal velocity (7.0)
    player.update({ jump: true }, { groundY: 208 });
    assert.ok(Math.abs(player.vy - (-7.4 + 0.38)) < 1e-4, `player walk jump vy=${player.vy}`);
    assert.equal(player.grounded, false);
    assert.equal(player.state, 'jumping');

    player.update({ jump: false }, { groundY: 208 });
    assert.ok(Math.abs(player.vy - (-2.5 + 0.38)) < 1e-4, `player variable cut vy=${player.vy}`);

    // Step until descending and verify 0.62 gravity
    for (let i = 0; i < 10; i++) {
      player.update({}, {});
    }
    assert.ok(player.vy > 0, `player should be descending vy=${player.vy}`);
    const vyBefore = player.vy;
    player.update({}, {});
    assert.ok(Math.abs((player.vy - vyBefore) - 0.62) < 1e-4, `descending gravity step=${player.vy - vyBefore}`);

    // Terminal velocity clamp
    for (let i = 0; i < 30; i++) {
      player.update({}, {});
    }
    assert.equal(player.vy, Player.MAX_FALL_SPEED);

    // Land back on ground & verify running jump impulse (-8.4 + 0.38)
    for (let i = 0; i < 50; i++) {
      player.update({}, { groundY: 208 });
    }
    assert.equal(player.grounded, true);
    player.update({ jump: true, run: true }, { groundY: 208 });
    assert.ok(Math.abs(player.vy - (-8.4 + 0.38)) < 1e-4, `player run jump vy=${player.vy}`);

    // 4. Sync with live GameEngine state
    const engine = createFreshEngine();
    engine.enemies = [];
    engine.controls.right = true;
    stepEngine(engine, 12);
    player.syncFromEngine(engine);
    assert.equal(player.x, engine.marioX);
    assert.equal(player.y, engine.marioY);
    assert.equal(player.vx, engine.marioVx);
    assert.equal(player.vy, engine.marioVy);
    assert.equal(player.power, engine.marioPower);
  });

  await test('Sistema TileMap em GameCanvas carrega fases, renderiza blocos estáticos e resolve colisões com Player', () => {
    const world = createWorld1_1();
    const tileMap = new TileMap();
    tileMap.loadLevel(world);
    assert.equal(tileMap.width, world.width);
    assert.equal(tileMap.height, world.height);
    assert.equal(tileMap.tileSize, 16);

    // 1. Verificação de solidez (chão, tijolo e [!] controlado por Switch)
    assert.equal(tileMap.isSolidTile('ground'), true);
    assert.equal(tileMap.isSolidTile('brick'), true);
    assert.equal(tileMap.isSolidTile('exclam_yellow'), false);
    tileMap.setSwitchStates({ yellow: true });
    assert.equal(tileMap.isSolidTile('exclam_yellow'), true);

    // 2. Renderização de blocos estáticos visíveis dentro da câmera sem erros
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 240;
    const ctx = canvas.getContext('2d')!;
    tileMap.render(ctx, 0, 256);

    // 3. Colisão vertical (pouso no chão, batida no teto e revelação de bloco invisível)
    const testLevel = createBlankCustomLevel('TILEMAP TEST', 'overworld', 30);
    // Floor at row 13 (y = 208)
    for (let tx = 0; tx < 30; tx++) {
      testLevel.tiles[13][tx] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    // Brick wall at tx=6, ty=12 (x=96..112, y=192..208)
    testLevel.tiles[12][6] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    // Ceiling question block at tx=3, ty=9 (y=144..160)
    testLevel.tiles[9][3] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0 };
    // Hidden block at tx=4, ty=9 (y=144..160)
    testLevel.tiles[9][4] = { type: 'question', content: '1up', bumpOffset: 0, bumpVel: 0, invisible: true };

    const map = new TileMap(testLevel);
    const p = new Player(48, 190, 'small');
    p.vy = 4;
    const landRes = map.resolvePlayerCollision(p);
    assert.equal(landRes.landed, true);
    assert.equal(p.grounded, true);
    assert.equal(p.y, 13 * 16 - 16);

    // Horizontal wall collision against tx=6
    p.x = 78;
    p.vx = 6;
    p.vy = 0;
    const wallRes = map.resolvePlayerCollision(p);
    assert.equal(wallRes.hitWall, true);
    assert.equal(p.vx, 0);
    assert.equal(p.x, 6 * 16 - 15);

    // Ceiling question block hit from below
    p.x = 3 * 16;
    p.y = 162;
    p.vx = 0;
    p.vy = -5;
    let hitCount = 0;
    const ceilRes = map.resolvePlayerCollision(p, {
      onBlockHit: (hit) => {
        hitCount++;
        assert.equal(hit.tileX, 3);
        assert.equal(hit.tileY, 9);
      },
    });
    assert.equal(ceilRes.hitCeiling, true);
    assert.equal(hitCount, 1);
    assert.equal(p.y, 10 * 16);

    // Hidden block reveal from below
    p.x = 4 * 16;
    p.y = 160;
    p.vy = -4;
    const hiddenRes = map.resolvePlayerCollision(p);
    assert.equal(hiddenRes.revealedHiddenBlocks.length, 1);
    assert.equal(map.getTileAt(4, 9)?.invisible, false);

    // 4. Sincronização com GameEngine
    const engine = createFreshEngine();
    map.syncFromEngine(engine);
    assert.equal(map.level, engine.level);
    assert.equal(map.width, engine.level.width);
  });

  await test('Classe Goomba (GameCanvas.tsx): patrulha horizontal, colisão com canos e interação com Mario', () => {
    const level = createBlankCustomLevel('GOOMBA TEST', 'overworld', 30);
    // Floor at row 13 (y = 208)
    for (let tx = 0; tx < 30; tx++) {
      level.tiles[13][tx] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    // Pipe at tx=10..11, ty=11..12 (x=160..192, y=176..208)
    level.tiles[11][10] = { type: 'pipe_top_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[11][11] = { type: 'pipe_top_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[12][10] = { type: 'pipe_body_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[12][11] = { type: 'pipe_body_right', content: 'none', bumpOffset: 0, bumpVel: 0 };

    const map = new TileMap(level);

    // 1. Patrulha para direita, pouso no chão e reversão ao bater no cano
    const g = new Goomba(140, 192, Goomba.DEFAULT_SPEED, 1);
    let sawPipeHit = false;
    for (let i = 0; i < 20; i++) {
      const res = g.update(map);
      if (res.hitPipe) {
        sawPipeHit = true;
        assert.equal(res.turnedAround, true);
        assert.equal(g.x, 10 * 16 - Goomba.WIDTH);
        assert.ok(g.vx < 0);
        assert.equal(g.facing, 'left');
        break;
      }
    }
    assert.equal(sawPipeHit, true);
    assert.equal(g.grounded, true);
    assert.equal(g.y, 13 * 16 - Goomba.HEIGHT);

    // 2. Reversão no limite esquerdo do mundo
    const leftGoomba = new Goomba(1, 192, -Goomba.DEFAULT_SPEED, 2);
    let sawWorldBounce = false;
    for (let i = 0; i < 10; i++) {
      const res = leftGoomba.update(map);
      if (res.hitWorldBound) {
        sawWorldBounce = true;
        assert.equal(leftGoomba.x, 0);
        assert.ok(leftGoomba.vx > 0);
        assert.equal(leftGoomba.facing, 'right');
        break;
      }
    }
    assert.equal(sawWorldBounce, true);

    // 3. Colisão lateral fere Mario
    const patrolGoomba = new Goomba(100, 192, -Goomba.DEFAULT_SPEED, 3);
    const sideMario = new Player(90, 192, 'small');
    sideMario.vy = 0;
    assert.equal(patrolGoomba.checkPlayerCollision(sideMario), 'hurt_player');
    assert.equal(patrolGoomba.alive, true);

    // 4. Stomp de cima esmaga Goomba e aplica quique no Mario
    const stompGoomba = new Goomba(100, 192, -Goomba.DEFAULT_SPEED, 4);
    const stompMario = new Player(100, 181, 'small');
    stompMario.vy = 4.5;
    assert.equal(stompGoomba.checkPlayerCollision(stompMario), 'stomped');
    assert.equal(stompGoomba.alive, false);
    assert.equal(stompGoomba.state, 'squashed');
    assert.equal(stompMario.vy, Goomba.STOMP_BOUNCE_VY);

    // Timer de squashed até expirar
    for (let i = 0; i < Goomba.SQUASH_DURATION; i++) {
      stompGoomba.update(map);
    }
    assert.equal(stompGoomba.isExpired(), true);

    // 5. Starman vira Goomba de ponta-cabeça e renderização headless sem erro
    const starGoomba = new Goomba(100, 192, -Goomba.DEFAULT_SPEED, 5);
    const starMario = new Player(96, 192, 'small');
    starMario.starTimer = 120;
    assert.equal(starGoomba.checkPlayerCollision(starMario), 'star_defeat');
    assert.equal(starGoomba.state, 'flipped');
    assert.equal(starGoomba.vy, Goomba.STAR_FLIP_VY);

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    patrolGoomba.render(ctx, 0);
    stompGoomba.render(ctx, 0);
    starGoomba.render(ctx, 0);
  });

  await test('Classe QuestionBlock (GameCanvas.tsx): moedas, power-ups progressivos, bloco invisível e colisão por baixo', () => {
    // 1. Bloco de moeda único: colisão por cima não ativa; colisão por baixo dispensa moeda e esgota
    const coinBlock = new QuestionBlock(5, 9, 'coin'); // x=80, y=144, bottom=160
    const fallingMario = new Player(80, 128, 'small');
    fallingMario.vy = 3.0;
    const topHit = coinBlock.checkPlayerBumpFromBelow(fallingMario);
    assert.equal(topHit.bumped, false);
    assert.equal(coinBlock.isEmpty(), false);

    const bumpingMario = new Player(80, 158, 'small');
    bumpingMario.vy = -4.5;
    const coinHit = coinBlock.checkPlayerBumpFromBelow(bumpingMario);
    assert.equal(coinHit.bumped, true);
    assert.equal(coinHit.spawnedItem, 'coin');
    assert.equal(coinHit.coinAwarded, true);
    assert.equal(coinHit.depletedToEmpty, true);
    assert.equal(coinBlock.type, 'question_empty');
    assert.equal(coinBlock.isEmpty(), true);
    assert.equal(bumpingMario.y, 160);
    assert.equal(bumpingMario.vy, 0);

    // Animação de quique sobe e retorna a 0 após alguns frames
    coinBlock.update();
    assert.ok(coinBlock.bumpOffset < 0);
    for (let i = 0; i < 15; i++) {
      coinBlock.update();
    }
    assert.equal(coinBlock.bumpOffset, 0);
    assert.equal(coinBlock.bumpVel, 0);

    // Segunda batida no bloco já vazio não dispensa novamente
    bumpingMario.y = 158;
    bumpingMario.vy = -4.5;
    const emptyHit = coinBlock.checkPlayerBumpFromBelow(bumpingMario);
    assert.equal(emptyHit.bumped, false);
    assert.equal(emptyHit.spent, true);
    assert.equal(emptyHit.spawnedItem, 'none');

    // 2. Bloco multi-moedas mantém '?' até a última moeda
    const multiCoinBlock = new QuestionBlock(6, 9, 'coin', { coinsLeft: 3 });
    const r1 = multiCoinBlock.bumpFromBelow(new Player(96, 160, 'small'));
    assert.equal(r1.bumped, true);
    assert.equal(r1.spawnedItem, 'coin');
    assert.equal(r1.depletedToEmpty, false);
    assert.equal(multiCoinBlock.coinsLeft, 2);
    assert.equal(multiCoinBlock.type, 'question');
    for (let i = 0; i < 15; i++) multiCoinBlock.update();

    const r2 = multiCoinBlock.bumpFromBelow();
    assert.equal(r2.depletedToEmpty, false);
    assert.equal(multiCoinBlock.coinsLeft, 1);
    for (let i = 0; i < 15; i++) multiCoinBlock.update();

    const r3 = multiCoinBlock.bumpFromBelow();
    assert.equal(r3.depletedToEmpty, true);
    assert.equal(multiCoinBlock.type, 'question_empty');
    assert.equal(multiCoinBlock.isEmpty(), true);

    // 3. Bloco de power-up progressivo ('mushroom'): Small -> 'mushroom', Super+ -> 'fireflower'
    const smallPowerBlock = new QuestionBlock(7, 9, 'mushroom');
    const smallMario = new Player(112, 158, 'small');
    smallMario.vy = -4;
    const smallRes = smallPowerBlock.checkPlayerBumpFromBelow(smallMario);
    assert.equal(smallRes.bumped, true);
    assert.equal(smallRes.spawnedItem, 'mushroom');
    assert.equal(smallRes.coinAwarded, false);
    assert.equal(smallPowerBlock.type, 'question_empty');

    const superPowerBlock = new QuestionBlock(8, 9, 'mushroom');
    const superMario = new Player(128, 158, 'super');
    superMario.vy = -4;
    const superRes = superPowerBlock.checkPlayerBumpFromBelow(superMario);
    assert.equal(superRes.bumped, true);
    assert.equal(superRes.spawnedItem, 'fireflower');
    assert.equal(superPowerBlock.type, 'question_empty');

    // Itens explícitos (Leaf, Feather, Star, 1UP)
    assert.equal(new QuestionBlock(9, 9, 'leaf').bumpFromBelow(superMario).spawnedItem, 'leaf');
    assert.equal(new QuestionBlock(10, 9, 'feather').bumpFromBelow(superMario).spawnedItem, 'feather');
    assert.equal(new QuestionBlock(11, 9, 'star').bumpFromBelow(smallMario).spawnedItem, 'star');
    assert.equal(new QuestionBlock(12, 9, '1up').bumpFromBelow(smallMario).spawnedItem, '1up');

    // 4. Bloco oculto (invisible) é revelado ao ser batido por baixo
    const hiddenBlock = new QuestionBlock(13, 9, '1up', { invisible: true });
    assert.equal(hiddenBlock.isSolid(), false);
    const hiddenMario = new Player(13 * 16, 158, 'small');
    hiddenMario.vy = -4.2;
    const hiddenRes = hiddenBlock.checkPlayerBumpFromBelow(hiddenMario);
    assert.equal(hiddenRes.bumped, true);
    assert.equal(hiddenRes.revealedInvisible, true);
    assert.equal(hiddenRes.spawnedItem, '1up');
    assert.equal(hiddenBlock.invisible, false);
    assert.equal(hiddenBlock.isSolid(), true);

    // 5. Integração com TileMap e renderização headless sem erro
    const level = createBlankCustomLevel('QBLOCK TEST', 'overworld', 20);
    level.tiles[9][4] = { type: 'question', content: 'mushroom', bumpOffset: 0, bumpVel: 0 };
    const map = new TileMap(level);
    const qBlocks = map.getQuestionBlocks();
    assert.equal(qBlocks.length, 1);
    assert.equal(qBlocks[0].tileX, 4);
    assert.equal(qBlocks[0].content, 'mushroom');
    const resMap = qBlocks[0].bumpFromBelow(smallMario);
    assert.equal(resMap.spawnedItem, 'mushroom');
    qBlocks[0].syncToTile(level.tiles[9][4]!);
    assert.equal(level.tiles[9][4]!.type, 'question_empty');

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    coinBlock.render(ctx, 0);
    multiCoinBlock.render(ctx, 0);
    qBlocks[0].render(ctx, 0);
  });

  await test('Classe KoopaTroopa (GameCanvas.tsx): patrulha, quina do Red Koopa, casco deslizante, ricochete e despertar', () => {
    const level = createBlankCustomLevel('KOOPA TEST', 'overworld', 30);
    // Chão em row 13 (y = 208) com buraco em tx=16..17
    for (let tx = 0; tx < 30; tx++) {
      if (tx === 16 || tx === 17) {
        level.tiles[13][tx] = null;
        if (level.tiles[14]) level.tiles[14][tx] = null;
        continue;
      }
      level.tiles[13][tx] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    // Cano em tx=10..11, ty=11..12 (x=160..192, y=176..208)
    level.tiles[11][10] = { type: 'pipe_top_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[11][11] = { type: 'pipe_top_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[12][10] = { type: 'pipe_body_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[12][11] = { type: 'pipe_body_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
    // Parede à esquerda em tx=2, ty=11..12
    level.tiles[11][2] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[12][2] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };

    const map = new TileMap(level);

    // 1. Koopa Verde patrulha horizontal e reverte ao bater no cano
    const green = new KoopaTroopa(138, 184, 'koopa', KoopaTroopa.GREEN_SPEED, 1);
    let sawPipeTurn = false;
    for (let i = 0; i < 20; i++) {
      const res = green.update(map);
      if (res.hitPipe) {
        sawPipeTurn = true;
        assert.equal(res.turnedAround, true);
        assert.ok(green.vx < 0);
        assert.equal(green.facing, 'left');
        break;
      }
    }
    assert.equal(sawPipeTurn, true);
    assert.equal(green.grounded, true);
    assert.equal(green.y, 13 * 16 - KoopaTroopa.WALK_HEIGHT);

    // 2. Koopa Vermelho detecta quina de plataforma e retorna sem cair no buraco
    const red = new KoopaTroopa(14 * 16, 184, 'red_koopa', KoopaTroopa.RED_SPEED, 2);
    let sawLedgeTurn = false;
    for (let i = 0; i < 30; i++) {
      const res = red.update(map);
      if (res.turnedAtLedge) {
        sawLedgeTurn = true;
        assert.ok(red.vx < 0);
        assert.equal(red.facing, 'left');
        break;
      }
    }
    assert.equal(sawLedgeTurn, true);

    // 3. Stomp de cima recolhe Koopa no casco ('shell_idle', altura 16) e aplica quique no Mario
    const stompedKoopa = new KoopaTroopa(90, 184, 'koopa', -KoopaTroopa.GREEN_SPEED, 3);
    const stompMario = new Player(90, 174, 'small');
    stompMario.vy = 4.0;
    assert.equal(stompedKoopa.checkPlayerCollision(stompMario), 'entered_shell');
    assert.equal(stompedKoopa.state, 'shell_idle');
    assert.equal(stompedKoopa.height, KoopaTroopa.SHELL_HEIGHT);
    assert.equal(stompedKoopa.y, 192);
    assert.equal(stompedKoopa.vx, 0);
    assert.equal(stompMario.vy, KoopaTroopa.STOMP_BOUNCE_VY);

    // 4. Chute lateral dispara casco deslizante ('shell_moving'), derrota Goomba, ricocheteia no cano e para ao ser pisado
    const kickMario = new Player(78, 192, 'small');
    kickMario.vy = 0;
    assert.equal(stompedKoopa.checkPlayerCollision(kickMario), 'kicked_shell');
    assert.equal(stompedKoopa.state, 'shell_moving');
    assert.equal(stompedKoopa.vx, KoopaTroopa.SHELL_SLIDE_SPEED);

    // Durante a janela de graça logo após o chute, não fere quem chutou
    assert.equal(stompedKoopa.checkPlayerCollision(kickMario), 'none');

    // Casco deslizando derrota Goomba no caminho e ricocheteia no cano
    const victimGoomba = new Goomba(128, 192, -Goomba.DEFAULT_SPEED, 99);
    let defeatedGoomba = false;
    let shellRebounded = false;
    for (let i = 0; i < 25; i++) {
      const res = stompedKoopa.update(map);
      const col = stompedKoopa.checkEnemyCollision(victimGoomba);
      if (col.defeatedOther) defeatedGoomba = true;
      if (res.hitPipe) {
        shellRebounded = true;
        assert.ok(stompedKoopa.vx < 0);
        break;
      }
    }
    assert.equal(defeatedGoomba, true);
    assert.equal(victimGoomba.alive, false);
    assert.equal(victimGoomba.state, 'flipped');
    assert.equal(shellRebounded, true);

    // Pisar no casco em movimento interrompe o deslize ('stopped_shell')
    const stopMario = new Player(stompedKoopa.x, stompedKoopa.y - 11, 'small');
    stopMario.vy = 4.0;
    assert.equal(stompedKoopa.checkPlayerCollision(stopMario), 'stopped_shell');
    assert.equal(stompedKoopa.state, 'shell_idle');
    assert.equal(stompedKoopa.vx, 0);

    // 5. Casco parado desperta ao expirar timer e volta a patrulhar
    stompedKoopa.x = 64;
    stompedKoopa.stateTimer = 2;
    stompedKoopa.update(map);
    const wakeRes = stompedKoopa.update(map, stompedKoopa.x + 32);
    assert.equal(wakeRes.wokeUp, true);
    assert.equal(stompedKoopa.state, 'walk');
    assert.equal(stompedKoopa.height, KoopaTroopa.WALK_HEIGHT);
    assert.ok(stompedKoopa.vx > 0);

    // 6. Sincronização Enemy <-> KoopaTroopa e renderização headless
    const synced = KoopaTroopa.fromEnemy(stompedKoopa.toEnemy());
    assert.equal(synced.type, 'koopa');
    assert.equal(synced.state, 'walk');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    green.render(ctx, 0);
    red.render(ctx, 0);
    synced.enterShell();
    synced.render(ctx, 0);
  });

  await test('Classe PiranhaPlant (GameCanvas.tsx): emergência temporizada em canos verdes, proximidade e colisão', () => {
    const level = createBlankCustomLevel('PIRANHA TEST', 'overworld', 25);
    // Cano verde em tx=10..11, ty=11..12 (topo em y=176)
    level.tiles[11][10] = { type: 'pipe_top_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[11][11] = { type: 'pipe_top_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[12][10] = { type: 'pipe_body_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
    level.tiles[12][11] = { type: 'pipe_body_right', content: 'none', bumpOffset: 0, bumpVel: 0 };

    const map = new TileMap(level);
    const maybePlant = PiranhaPlant.fromPipeTile(map, 10, 1);
    assert.ok(maybePlant !== null, 'PiranhaPlant deve ancorar no topo do cano verde');
    if (!maybePlant) {
      throw new Error('PiranhaPlant deve ancorar no topo do cano verde');
    }
    const plant: PiranhaPlant = maybePlant;
    assert.equal(plant.x, 10 * 16 + 8);
    assert.equal(plant.pipeOriginY, 11 * 16);
    assert.equal(plant.y, 176);
    assert.equal(plant.isExposed(), false);
    assert.equal(plant.getHitbox(), null);

    // 1. Proximidade do Mario impede que a planta escondida saia do cano
    const nearMario = new Player(plant.x - 10, plant.pipeOriginY - 16, 'small');
    for (let i = 0; i < 20; i++) {
      const updateRes = plant.update(nearMario);
      assert.equal(updateRes.blockedByProximity, true);
      assert.equal(plant.y, plant.pipeOriginY);
      assert.equal(plant.isExposed(), false);
    }

    // 2. Com Mario afastado, planta emerge no intervalo temporizado e depois retrai
    const freshPlant = new PiranhaPlant(168, 176, 2);
    const farMario = new Player(40, 192, 'small');
    for (let i = 0; i < 48; i++) {
      freshPlant.update(farMario);
    }
    assert.equal(freshPlant.phase, 'emerging');
    assert.equal(freshPlant.y, 176 - PiranhaPlant.MAX_RISE_HEIGHT);
    assert.equal(freshPlant.isExposed(), true);
    assert.ok(freshPlant.getHitbox() !== null);

    // Continua ciclo até retrair completamente para dentro do cano
    for (let i = 48; i < 120; i++) {
      freshPlant.update(farMario);
    }
    assert.equal(freshPlant.y, freshPlant.pipeOriginY);
    assert.equal(freshPlant.phase, 'hidden');
    assert.equal(freshPlant.isExposed(), false);

    // 3. Enquanto exposta, fere Mario normalmente, rebate Spin Jump e é derrotada por Starman
    const exposedPlant = new PiranhaPlant(168, 176, 3);
    exposedPlant.y = 152; // totalmente exposta

    const stompAttemptMario = new Player(164, 144, 'small');
    stompAttemptMario.vy = 2.0;
    assert.equal(exposedPlant.checkPlayerCollision(stompAttemptMario), 'hurt_player');
    assert.equal(exposedPlant.alive, true);

    const spinMario = new Player(164, 144, 'small');
    spinMario.vy = 2.0;
    spinMario.isSpinJumping = true;
    assert.equal(exposedPlant.checkPlayerCollision(spinMario), 'spin_bounce');
    assert.equal(spinMario.vy, Goomba.SPIN_STOMP_BOUNCE_VY);
    assert.equal(exposedPlant.alive, true);

    const starMario = new Player(164, 144, 'small');
    starMario.starTimer = 120;
    assert.equal(exposedPlant.checkPlayerCollision(starMario), 'star_defeat');
    assert.equal(exposedPlant.alive, false);
    assert.equal(exposedPlant.state, 'flipped');

    // 4. Sincronização Enemy <-> PiranhaPlant e renderização headless sem erro
    const synced = PiranhaPlant.fromEnemy(freshPlant.toEnemy());
    assert.equal(synced.type, 'piranha');
    assert.equal(synced.pipeOriginY, 176);
    synced.y = 156;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    synced.render(ctx, 0);
    exposedPlant.render(ctx, 0);
  });
}

async function runPowerUpTests() {
  console.log('\n[2/6] Efeitos & Transições dos Power-Ups');

  await test('Super Mushroom: small -> super (+1000 pts, 30px altura) e não regride Fire/Tanooki', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 10);
    const startY = engine.marioY;

    engine.items.push(makeItem(9001, 'mushroom', engine.marioX, engine.marioY));
    engine.update(16.67);
    assert.equal(engine.marioPower, 'super');
    assert.equal(engine.stats.score, 1000);
    assert.equal(engine.marioGrowthTimer, 36);
    assert.equal(engine.marioY, startY - 16);
    assert.equal(engine.getMarioHitbox().height, 30);

    // Upgrading to fire then touching a mushroom must NOT downgrade fire -> super
    engine.marioGrowthTimer = 0;
    engine.marioPower = 'fire';
    engine.items.push(makeItem(9002, 'mushroom', engine.marioX, engine.marioY));
    engine.update(16.67);
    assert.equal(engine.marioPower, 'fire');
    assert.equal(engine.stats.score, 2000);
  });

  await test('Fire Flower: transição para fire e limite clássico de 2 bolas de fogo ativas', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 10);
    engine.items.push(makeItem(9003, 'fireflower', engine.marioX, engine.marioY));
    engine.update(16.67);
    assert.equal(engine.marioPower, 'fire');
    engine.marioGrowthTimer = 0;

    // Fire 1, 2, and blocked 3rd
    for (let i = 0; i < 3; i++) {
      engine.controls.run = true;
      engine.update(16.67);
      engine.controls.run = false;
      engine.update(16.67);
    }
    const activePlayerFireballs = engine.fireballs.filter(fb => fb.alive && !fb.exploding && fb.color !== 'white');
    assert.equal(activePlayerFireballs.length, 2);
  });

  await test('Super Leaf (tanooki): flutter limitado a vy<=1.15, estátua imune e tailWhipTimer=18', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 10);
    engine.items.push(makeItem(9004, 'leaf', engine.marioX, engine.marioY));
    engine.update(16.67);
    assert.equal(engine.marioPower, 'tanooki');
    engine.marioGrowthTimer = 0;

    // Statue when holding down on ground
    engine.controls.down = true;
    engine.update(16.67);
    assert.equal(engine.isStatue, true);
    engine.controls.down = false;
    engine.update(16.67);
    assert.equal(engine.isStatue, false);

    // Tail whip on run press
    engine.controls.run = true;
    engine.update(16.67);
    assert.equal(engine.tailWhipTimer, 18);
    engine.controls.run = false;

    // Flutter cap when falling and holding jump
    engine.marioGrounded = false;
    engine.marioVy = 3.0;
    engine.controls.jump = true;
    engine.update(16.67);
    assert.equal(engine.isFluttering, true);
    assert.ok(engine.marioVy <= 1.25, `tanooki flutter vy=${engine.marioVy}`);
  });

  await test('Cape Feather (cape): super impulso correndo e planagem ampla (vy<=0.90)', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 10);
    engine.items.push(makeItem(9005, 'feather', engine.marioX, engine.marioY));
    engine.update(16.67);
    assert.equal(engine.marioPower, 'cape');
    engine.marioGrowthTimer = 0;

    engine.marioVx = 3.0;
    engine.controls.right = true;
    engine.controls.run = true;
    engine.controls.jump = true;
    engine.update(16.67);
    engine.controls.right = false;
    // Run cape jump has 1.12x multiplier (~ -9.408 + 0.38 = -9.028)
    assert.ok(engine.marioVy < -8.5, `cape launch vy=${engine.marioVy}`);

    engine.marioVy = 2.0;
    engine.update(16.67);
    assert.equal(engine.isFluttering, true);
    assert.ok(engine.marioVy <= 0.91, `cape glide vy=${engine.marioVy}`);
  });

  await test('Laço Femboy (femboy): salto SQRT2 e 2 bolas de fogo brancas ao aterrissar', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 10);
    engine.items.push(makeItem(9006, 'femboy', engine.marioX, engine.marioY));
    engine.update(16.67);
    assert.equal(engine.marioPower, 'femboy');
    engine.marioGrowthTimer = 0;

    engine.controls.jump = true;
    engine.update(16.67);
    assert.ok(engine.marioVy < -9.5, `femboy sqrt2 jump vy=${engine.marioVy}`);
    engine.controls.jump = false;

    // Step until Mario lands back on floor and check white fireballs immediately on impact
    for (let i = 0; i < 65; i++) {
      engine.update(16.67);
      if (engine.marioGrounded) break;
    }
    const whiteBalls = engine.fireballs.filter(fb => fb.color === 'white');
    assert.ok(whiteBalls.length >= 2, `Femboy ground impact must fire white fireballs (got ${whiteBalls.length})`);
  });

  await test('Starman: invencibilidade temporária 600 frames, elimina inimigos e decai para 0', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 10);
    engine.items.push(makeItem(9007, 'star', engine.marioX, engine.marioY));
    engine.update(16.67);
    assert.equal(engine.marioStarTimer, 600);
    assert.equal(engine.stats.score, 1000);

    // Collide with Goomba while star active
    const g = makeEnemy(9008, 'goomba', engine.marioX + 2, engine.marioY);
    engine.enemies.push(g);
    engine.update(16.67);
    assert.equal(g.alive, false);
    assert.equal(engine.marioState, 'idle');
    assert.equal(engine.stats.score, 1100);

    // Timer expires cleanly
    engine.marioStarTimer = 2;
    stepEngine(engine, 3);
    assert.equal(engine.marioStarTimer, 0);
  });

  await test('1-UP e cadeia de degradação por dano (tanooki/cape -> super -> small -> dead)', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 10);
    const initialLives = engine.stats.lives;

    engine.items.push(makeItem(9009, '1up', engine.marioX, engine.marioY));
    engine.update(16.67);
    assert.equal(engine.stats.lives, initialLives + 1);

    // Cape -> hit -> Super
    engine.marioPower = 'cape';
    engine.marioY -= 16;
    engine.enemies.push(makeEnemy(9010, 'goomba', engine.marioX + 2, engine.marioY + 14));
    engine.update(16.67);
    assert.equal(engine.marioPower, 'super');
    assert.equal(engine.marioInvulnerableTimer, 120);

    // Clear timers, Super -> hit -> Small
    engine.marioShrinkTimer = 0;
    engine.marioInvulnerableTimer = 0;
    engine.enemies.push(makeEnemy(9011, 'goomba', engine.marioX + 2, engine.marioY + 14));
    engine.update(16.67);
    assert.equal(engine.marioPower, 'small');
    assert.equal(engine.marioInvulnerableTimer, 120);

    // Clear timers, Small -> hit -> Dead
    engine.marioShrinkTimer = 0;
    engine.marioInvulnerableTimer = 0;
    engine.enemies.push(makeEnemy(9012, 'goomba', engine.marioX + 2, engine.marioY));
    engine.update(16.67);
    assert.equal(engine.marioState, 'dead');
  });
}

async function runScoringLivesAndGuardsTests() {
  console.log('\n[3/6] Pontuação, Vidas, Proteção de Recorde & Guardas de Jogabilidade');

  await test('Moedas: +200 pontos e rollover de 100 moedas -> 1-UP', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 10);
    engine.stats.coins = 99;
    const livesBefore = engine.stats.lives;
    engine.items.push(makeItem(9101, 'coin', engine.marioX, engine.marioY));
    engine.update(16.67);
    assert.equal(engine.stats.coins, 0);
    assert.equal(engine.stats.lives, livesBefore + 1);
    assert.equal(engine.stats.score, 200);
  });

  await test('Dificuldades preservam vidas iniciais (easy=5, normal=3, hard=1) e Game Over em 0 vidas', () => {
    const eEasy = createFreshEngine();
    eEasy.setDifficulty('easy');
    assert.equal(eEasy.stats.lives, 5);

    const eHard = createFreshEngine();
    eHard.setDifficulty('hard');
    assert.equal(eHard.stats.lives, 1);

    eHard.killMario();
    stepEngine(eHard, 145);
    assert.equal(eHard.stats.lives, 0);
    assert.equal(eHard.isGameOver, true);
  });

  await test('Proteção de recorde: Cheat Mode e Editor bloqueiam atualização de High Score', () => {
    const engine = createFreshEngine();
    engine.resetLocalHighScore();
    engine.activateCheatMode();
    engine.enemies = [];
    engine.items.push(makeItem(9102, 'coin', engine.marioX, engine.marioY));
    engine.update(16.67);
    assert.equal(engine.stats.score, 200);
    assert.equal(engine.stats.highScore, 0);
    assert.equal(engine.persistRunScoreToRanking(), null);
  });

  await test('R0.15.0.RL.4: Personagem morto não coleta moedas nem power-ups nem sofre dano duplo', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 10);
    engine.killMario();
    assert.equal(engine.marioState, 'dead');

    const scoreBefore = engine.stats.score;
    const coinsBefore = engine.stats.coins;
    const livesBefore = engine.stats.lives;

    engine.items.push(makeItem(9103, 'coin', engine.marioX, engine.marioY));
    engine.items.push(makeItem(9104, 'mushroom', engine.marioX, engine.marioY));
    engine.enemies.push(makeEnemy(9105, 'goomba', engine.marioX, engine.marioY));
    stepEngine(engine, 5);

    assert.equal(engine.stats.score, scoreBefore);
    assert.equal(engine.stats.coins, coinsBefore);
    assert.equal(engine.stats.lives, livesBefore);
    assert.equal(engine.marioPower, 'small');
  });

  await test('R0.15.0.OO.4: Easter Egg ILLEGAL INSTRUCTION restrito ao Modo Desenvolvedor', () => {
    const normalEngine = createFreshEngine();
    normalEngine.enemies = [];
    normalEngine.isCheatActive = false;
    normalEngine.isDebugMode = false;
    normalEngine.marioY = GameEngine.NES_HEIGHT + 24;
    normalEngine.controls.run = true;
    normalEngine.update(16.67);
    assert.equal(normalEngine.isIllegalInstructionBug, false);
    assert.equal(normalEngine.marioState, 'dead');

    const devEngine = createFreshEngine();
    devEngine.enemies = [];
    devEngine.toggleDebugMode(true);
    devEngine.marioY = GameEngine.NES_HEIGHT + 24;
    devEngine.controls.run = true;
    devEngine.update(16.67);
    assert.equal(devEngine.isIllegalInstructionBug, true);
    assert.equal(devEngine.recoverFromIllegalInstruction(), true);
    assert.equal(devEngine.isIllegalInstructionBug, false);
  });
}

async function runModesAndLevelsTests() {
  console.log('\n[4/6] Modos Existentes & Geradores de Fases');

  await test('Todas as fases clássicas, sem fim, campanha 7x5 e Ilha WikiWorldWeb carregam sem erro', () => {
    const levels = [
      createWorld1_1(),
      createWorld1_2(),
      createWorld2_2(),
      createWorldGhostHouse(),
      createWorld1_4(),
      createEndlessLevel(12345, 5),
      createSingleplayerLevel(1, 1),
      createSingleplayerLevel(7, 5),
      createSmwWikiWorldStage('wiki-1-overworld'),
      createSmwWikiWorldStage('wiki-5-castelo'),
    ];
    for (const lvl of levels) {
      assert.ok(lvl.width >= 30 && lvl.height === 15, `Invalid dims on ${lvl.id}`);
      assert.ok(Array.isArray(lvl.tiles) && lvl.tiles.length === 15);
    }
  });
}

async function runFirebaseAndPolicyIntegrityTests() {
  console.log('\n[5/6] Regras de Segurança Firebase, Blueprint, Google Auth & Política');

  await test('Política de compatibilidade e riscos documentados presentes em COMPATIBILITY_POLICY.md', () => {
    const policyPath = path.resolve(process.cwd(), 'COMPATIBILITY_POLICY.md');
    const content = fs.readFileSync(policyPath, 'utf8');
    assert.ok(content.includes('RISK-01'));
    assert.ok(content.includes('RISK-06'));
    assert.ok(content.includes('MAX_ROOM_PLAYERS = 16'));
  });

  await test('firestore.rules, firebase-blueprint.json, src/firebase.ts e multiplayer.ts 100% alinhados', () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    const blueprint = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'));
    const firebaseTs = fs.readFileSync(path.resolve(process.cwd(), 'src/firebase.ts'), 'utf8');
    const mpTs = fs.readFileSync(path.resolve(process.cwd(), 'src/game/multiplayer.ts'), 'utf8');

    // 1. Default deny safety net
    assert.ok(rules.includes('allow read, write: if false;'));

    // 2. UserProfile keys in blueprint vs rules vs src/firebase.ts
    const userBlueprintKeys = Object.keys(blueprint.entities.UserProfile.properties).sort();
    for (const key of userBlueprintKeys) {
      assert.ok(rules.includes(`'${key}'`), `Missing UserProfile key ${key} in firestore.rules`);
    }
    assert.ok(firebaseTs.includes('signInWithPopup(auth, googleProvider)'));
    assert.ok(
      rules.includes("'displayName', 'photoUrl', 'preferredCharacter'") &&
        rules.includes("'lgpdConsentStatus', 'lgpdConsentVersion', 'lgpdConsentAt'") &&
        rules.includes("'allowPublicPhoto', 'anonymizePublicName', 'updatedAt'")
    );

    // 3. RoomPlayer 23 keys in blueprint vs rules vs multiplayer.ts buildPlayerDocPayload
    const playerKeys = Object.keys(blueprint.entities.RoomPlayer.properties);
    assert.equal(playerKeys.length, 23);
    for (const key of playerKeys) {
      assert.ok(rules.includes(`'${key}'`), `Missing RoomPlayer key ${key} in firestore.rules`);
      assert.ok(mpTs.includes(`${key}:`), `Missing RoomPlayer key ${key} in multiplayer.ts payload`);
    }

    // 4. Cape sanitization parity
    assert.ok(rules.includes("data.power in ['small', 'super', 'fire', 'tanooki', 'femboy']"));
    assert.ok(mpTs.includes("if (power === 'cape') return 'super';"));

    // 5. Batched event <= 64 chars parity
    assert.ok(rules.includes('data.meta is string && data.meta.size() <= 64'));
    assert.ok(mpTs.includes('currentLen + extra > 64'));

    // 6. CommunityLevel keys in blueprint vs firestore.rules vs src/game/communityLevels.ts
    const communityTs = fs.readFileSync(path.resolve(process.cwd(), 'src/game/communityLevels.ts'), 'utf8');
    const communityBlueprintKeys = Object.keys(blueprint.entities.CommunityLevel.properties);
    for (const key of communityBlueprintKeys) {
      assert.ok(rules.includes(`'${key}'`), `Missing CommunityLevel key ${key} in firestore.rules`);
      assert.ok(communityTs.includes(`${key}`), `Missing CommunityLevel key ${key} in communityLevels.ts`);
    }
    assert.ok(Boolean(blueprint.firestore['/community_levels/{levelId}']));
    assert.ok(rules.includes('match /community_levels/{levelId}'));
  });
}

async function runMultiplayerCompatibilityTests() {
  console.log('\n[6/6] Compatibilidade Multiplayer Entre Jogadores da Mesma Versão (WebSocket)');

  const TEST_PORT = 3198;
  const serverProc = spawn('./node_modules/.bin/tsx', ['server.ts'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(TEST_PORT), WS_ONLY: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timeout starting test server')), 8000);
    serverProc.stdout?.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('WebSocket multiplayer active')) {
        clearTimeout(timer);
        resolve();
      }
    });
    serverProc.stderr?.on('data', (chunk: Buffer) => {
      const err = chunk.toString();
      if (err.includes('EADDRINUSE')) {
        clearTimeout(timer);
        reject(new Error(`Port ${TEST_PORT} in use`));
      }
    });
  });

  const connectPeer = (id: string, name: string, character: 'mario' | 'wazzima', room = 'COMPAT-1') =>
    new Promise<{ ws: WebSocket; msgs: any[] }>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${TEST_PORT}/ws`);
      const msgs: any[] = [];
      ws.on('message', (d) => msgs.push(JSON.parse(d.toString())));
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'join', roomId: room, senderId: id, payload: { name, character } }));
        resolve({ ws, msgs });
      });
      ws.on('error', reject);
    });

  try {
    await test('Handshake, delta update, cape power, batch events, ping probe e rejeição de spoof', async () => {
      const p1 = await connectPeer('peer_alpha', 'Wazzima1', 'wazzima');
      const p2 = await connectPeer('peer_beta', 'Mario2', 'mario');

      await new Promise(r => setTimeout(r, 150));
      assert.ok(p1.msgs.some(m => m.type === 'room_joined'));
      assert.ok(p2.msgs.some(m => m.type === 'room_joined'));
      assert.ok(p1.msgs.some(m => m.type === 'player_joined' && m.senderId === 'peer_beta'));

      // Send cape power-up & position delta from peer 1
      p1.ws.send(JSON.stringify({
        type: 'player_update',
        roomId: 'COMPAT-1',
        senderId: 'peer_alpha',
        seq: 1,
        payload: { x: 145.5, y: 178, vx: 2.2, vy: 0, power: 'cape', state: 'running' },
      }));

      // Send spoofed senderId (must be dropped by server!)
      p1.ws.send(JSON.stringify({
        type: 'player_update',
        roomId: 'COMPAT-1',
        senderId: 'spoofed_attacker',
        seq: 2,
        payload: { x: 999, y: 10 },
      }));

      // Send batched world events + ping probe
      p1.ws.send(JSON.stringify({
        type: 'world_events_batch',
        roomId: 'COMPAT-1',
        senderId: 'peer_alpha',
        seq: 3,
        payload: {
          events: [
            { eventType: 'coin_collect', x: 120, y: 140 },
            { eventType: 'enemy_defeat', x: 160, y: 192 },
          ],
        },
      }));
      p2.ws.send(JSON.stringify({
        type: 'ping_probe',
        roomId: 'COMPAT-1',
        senderId: 'peer_beta',
        payload: { t: Date.now() },
      }));

      await new Promise(r => setTimeout(r, 150));

      const p2Update = p2.msgs.find(m => m.type === 'player_update' && m.senderId === 'peer_alpha');
      assert.ok(p2Update, 'Peer 2 should receive player_update from Peer 1');
      assert.equal(p2Update.payload.power, 'cape');
      assert.equal(p2Update.payload.x, 145.5);

      assert.equal(
        p2.msgs.some(m => m.senderId === 'spoofed_attacker'),
        false,
        'Spoofed senderId must be rejected by server'
      );

      const batchMsg = p2.msgs.find(m => m.type === 'world_events_batch');
      assert.ok(batchMsg && batchMsg.payload.events.length === 2);

      assert.ok(p2.msgs.some(m => m.type === 'pong_probe'), 'Ping probe should reply pong_probe');

      p1.ws.close();
      p2.ws.close();
    });
  } finally {
    serverProc.kill('SIGTERM');
    await new Promise(r => setTimeout(r, 200));
  }
}

async function runSmartTvAdaptationTests() {
  console.log('\n[7/7] Adaptação para Smart TV & Controle Remoto (R0.15.0.6L.4)');

  await test('Detecção de navegador Smart TV (Tizen, WebOS, Android TV, Fire TV, Roku) sem falsos positivos', () => {
    assert.equal(isSmartTvUserAgent('Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36'), true);
    assert.equal(isSmartTvUserAgent('Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36'), true);
    assert.equal(isSmartTvUserAgent('Mozilla/5.0 (Linux; Android 11; SHIELD Android TV) AppleWebKit/537.36'), true);
    assert.equal(isSmartTvUserAgent('Mozilla/5.0 (Linux; Android 9; AFTMM) AppleWebKit/537.36'), true);
    assert.equal(isSmartTvUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0'), false);
    assert.equal(isSmartTvUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), false);
  });

  await test('Mapeamento de teclas de controle remoto de TV preservando teclado clássico no PC', () => {
    // OK / Select / DPAD_CENTER / ColorF0Red -> Jump + Confirm
    assert.ok(resolveTvRemoteAction({ code: 'Select', key: 'Select' }, { smartTvMode: true }).actions.includes('jump'));
    assert.ok(resolveTvRemoteAction({ keyCode: 23 }, { smartTvMode: true }).actions.includes('jump'));
    assert.ok(resolveTvRemoteAction({ keyCode: 403, key: 'ColorF0Red' }, { smartTvMode: true }).actions.includes('jump'));

    // Run / Fire -> Blue/Green/Yellow/ChannelUp/Digit0
    assert.ok(resolveTvRemoteAction({ keyCode: 406, key: 'ColorF3Blue' }, { smartTvMode: true }).actions.includes('run'));
    assert.ok(resolveTvRemoteAction({ keyCode: 404, key: 'ColorF1Green' }, { smartTvMode: true }).actions.includes('run'));
    assert.ok(resolveTvRemoteAction({ code: 'ChannelUp' }, { smartTvMode: true }).actions.includes('run'));
    assert.ok(resolveTvRemoteAction({ code: 'Digit0' }, { smartTvMode: true }).actions.includes('run'));

    // Back / Return (LG 461, Samsung 10009, BrowserBack) & Play/Pause (10252)
    assert.equal(resolveTvRemoteAction({ keyCode: 461 }, { smartTvMode: true }).isBack, true);
    assert.equal(resolveTvRemoteAction({ keyCode: 10009 }, { smartTvMode: true }).isBack, true);
    assert.equal(resolveTvRemoteAction({ key: 'BrowserBack' }, { smartTvMode: true }).isBack, true);
    assert.equal(resolveTvRemoteAction({ keyCode: 10252, key: 'MediaPlayPause' }, { smartTvMode: true }).isPause, true);

    // ArrowUp jumps ONLY when Smart TV mode + jumpWithUp are active (preserves PC ArrowUp)
    assert.equal(
      resolveTvRemoteAction({ code: 'ArrowUp' }, { smartTvMode: false, jumpWithUp: true }).actions.includes('jump'),
      false
    );
    assert.equal(
      resolveTvRemoteAction({ code: 'ArrowUp' }, { smartTvMode: true, jumpWithUp: true }).actions.includes('jump'),
      true
    );
  });

  await test('Navegação espacial D-Pad entre botões de menu e overlays', () => {
    const boxes = [
      { id: 0, cx: 100, cy: 100, width: 120, height: 40 }, // Top-left
      { id: 1, cx: 260, cy: 100, width: 120, height: 40 }, // Top-right
      { id: 2, cx: 100, cy: 180, width: 120, height: 40 }, // Bottom-left
      { id: 3, cx: 260, cy: 180, width: 120, height: 40 }, // Bottom-right
    ];
    assert.equal(findBestSpatialCandidateIndex(boxes[0], boxes, 'right'), 1);
    assert.equal(findBestSpatialCandidateIndex(boxes[0], boxes, 'down'), 2);
    assert.equal(findBestSpatialCandidateIndex(boxes[3], boxes, 'left'), 2);
    assert.equal(findBestSpatialCandidateIndex(boxes[3], boxes, 'up'), 1);
  });

  await test('Detecção ampliada de TVs (TitanOS, SAPHI, BrowseHere, TV Bro, VIDAA, SmartCast) e autodetecção por tecla remota', () => {
    assert.equal(isSmartTvUserAgent('Mozilla/5.0 (Linux; TitanOS 1.0) AppleWebKit/537.36'), true);
    assert.equal(isSmartTvUserAgent('Mozilla/5.0 (Linux; Philips SAPHI) AppleWebKit/537.36'), true);
    assert.equal(isSmartTvUserAgent('Mozilla/5.0 (Linux; Android 10) BrowseHere/7.0 Chrome/95.0'), true);
    assert.equal(isSmartTvUserAgent('Mozilla/5.0 (Linux; Android 11) TV Bro/1.7 Chrome/95.0'), true);
    assert.equal(isSmartTvUserAgent('Mozilla/5.0 (Linux; U; en; SmartCast(AND)/1.0) AppleWebKit/537.36'), true);
    assert.equal(isSmartTvUserAgent('Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Mobile Safari/537.36'), false);

    assert.equal(isLikelySmartTvRemoteKey({ code: 'Select', key: 'Select' }), true);
    assert.equal(isLikelySmartTvRemoteKey({ key: 'OK' }), true);
    assert.equal(isLikelySmartTvRemoteKey({ code: '', key: 'Unidentified', keyCode: 19 }), true);
    assert.equal(isLikelySmartTvRemoteKey({ code: 'ColorF0Red', keyCode: 403 }), true);
    assert.equal(isLikelySmartTvRemoteKey({ code: 'Pause', key: 'Pause', keyCode: 19 }), false);
    assert.equal(isLikelySmartTvRemoteKey({ code: 'ArrowUp', key: 'ArrowUp', keyCode: 38 }), false);
    assert.equal(isLikelySmartTvRemoteKey({ code: 'KeyZ', key: 'z', keyCode: 90 }), false);
  });

  await test('Teclas legadas sem event.code, Qt/Android keyCode 19..22/66 e correção do DPAD_UP (19) sem pausar', () => {
    // Android WebView DPAD_UP (keyCode 19 sem Pause): move para cima e pula no modo Smart TV sem acionar pausa
    const dpadUpTv = resolveTvRemoteAction(
      { code: '', key: 'Unidentified', keyCode: 19 },
      { smartTvMode: true, jumpWithUp: true }
    );
    assert.equal(dpadUpTv.isPause, false);
    assert.ok(dpadUpTv.actions.includes('up'));
    assert.ok(dpadUpTv.actions.includes('jump'));

    // Tecla física Pause do PC (code: 'Pause', keyCode: 19) continua pausando normalmente
    const realPause = resolveTvRemoteAction(
      { code: 'Pause', key: 'Pause', keyCode: 19 },
      { smartTvMode: true, jumpWithUp: true }
    );
    assert.equal(realPause.isPause, true);
    assert.equal(realPause.actions.includes('jump'), false);

    // Android DPAD Left/Right/Down & KEYCODE_ENTER (66) & Gamepad Button A (96)
    assert.ok(resolveTvRemoteAction({ code: '', keyCode: 21 }, { smartTvMode: true }).actions.includes('left'));
    assert.ok(resolveTvRemoteAction({ code: '', keyCode: 22 }, { smartTvMode: true }).actions.includes('right'));
    assert.ok(resolveTvRemoteAction({ code: '', keyCode: 20 }, { smartTvMode: true }).actions.includes('down'));
    assert.ok(resolveTvRemoteAction({ code: '', keyCode: 66 }, { smartTvMode: true }).actions.includes('jump'));
    assert.ok(resolveTvRemoteAction({ code: '', keyCode: 96 }, { smartTvMode: true }).actions.includes('jump'));

    // Navegadores legados sem e.code (Qt 16777220, Spacebar, PageDown, Ok)
    assert.ok(resolveTvRemoteAction({ code: '', keyCode: 16777220 }, { smartTvMode: true }).actions.includes('jump'));
    assert.ok(resolveTvRemoteAction({ code: '', key: 'Spacebar', keyCode: 32 }, { smartTvMode: true }).actions.includes('jump'));
    assert.ok(resolveTvRemoteAction({ code: '', key: 'Ok', keyCode: 0 }, { smartTvMode: true }).actions.includes('jump'));
    assert.ok(resolveTvRemoteAction({ code: '', key: 'PageDown', keyCode: 34 }, { smartTvMode: true }).actions.includes('jump'));
  });

  await test('Buffer de pulo, Coyote Time e sustento de pulso curto Smart TV no GameEngine', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    // Posiciona Mario pouco acima do chão (caindo) e enfileira um pulso curto de TV (queueBufferedJump)
    engine.marioX = 48;
    engine.marioY = 13 * 16 - 16 - 4;
    engine.marioVy = 2.0;
    engine.marioGrounded = false;
    engine.queueBufferedJump('jump', 10);

    // Sem segurar controls.jump (como em controles remotos que enviam keydown+keyup instantâneo), Mario aterrissa e pula!
    let jumpedY = engine.marioY;
    let sawStrongUpwardVy = false;
    for (let f = 0; f < 10; f++) {
      engine.update(16.67);
      if (engine.marioVy <= -5.0) {
        sawStrongUpwardVy = true;
      }
      if (engine.marioY < jumpedY) {
        jumpedY = engine.marioY;
      }
    }
    assert.equal(sawStrongUpwardVy, true, 'Pulso curto de TV enfileirado pré-pouso deve disparar impulso completo ao tocar o chão');
    assert.ok(engine.marioY < 13 * 16 - 24, 'Mario deve ganhar altura real mesmo após keyup instantâneo de Smart TV');

    // Coyote time: Mario no chão sai da borda e aperta pulo 2 frames depois
    const coyoteEngine = createFreshEngine();
    coyoteEngine.enemies = [];
    coyoteEngine.marioX = 48;
    coyoteEngine.marioY = 13 * 16 - 16;
    coyoteEngine.marioGrounded = true;
    coyoteEngine.update(16.67); // registra grounded -> coyoteFrames = 5
    // Move para sobre um buraco / ar logo após sair da plataforma
    coyoteEngine.marioGrounded = false;
    coyoteEngine.marioVy = 0.2;
    coyoteEngine.update(16.67);
    coyoteEngine.queueBufferedJump('jump', 10);
    coyoteEngine.update(16.67);
    assert.ok(coyoteEngine.marioVy < -4.0, 'Coyote time deve permitir pular nos primeiros frames após sair da borda');
  });

  await test('GameCanvas e World Map escutam teclado em fase de captura e suportam pulo por ponteiro/cursor de TV', () => {
    const gameCanvasSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'components', 'GameCanvas.tsx'), 'utf8');
    const worldMapSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'components', 'SmwOverworldMap.tsx'), 'utf8');
    assert.ok(gameCanvasSrc.includes("window.addEventListener('keydown', handleKeyDown, true)"));
    assert.ok(gameCanvasSrc.includes("window.addEventListener('keyup', handleKeyUp, true)"));
    assert.ok(gameCanvasSrc.includes("window.addEventListener('keypress', handleKeyPressFallback, true)"));
    assert.ok(gameCanvasSrc.includes('queueBufferedJump('));
    assert.ok(gameCanvasSrc.includes('onPointerDown={handleCanvasPointerDown}'));
    assert.ok(worldMapSrc.includes("window.addEventListener('keydown', handleKeyDown, true)"));
  });
}

async function runYellowSwitchPalaceTests() {
  console.log('\n[8/8] Palácio Interruptor Amarelo & Blocos [!] Amarelos (RW0.15.0.1DM.4)');

  await test('Ilha WikiWorldWeb possui Palácio Interruptor Amarelo ramificado e blocos [!] em W-1..W-5', () => {
    const switchNode = SMW_WIKIWORLD_NODES.find(n => n.id === 'wiki-switch-yellow');
    assert.ok(switchNode && switchNode.isSwitchPalace && switchNode.switchColor === 'yellow');

    const baseProgress: SmwBetaProgress = {
      clearedNodeIds: [],
      selectedNodeId: 'wiki-1-overworld',
      storySeen: true,
      yellowSwitchUnlocked: false,
    };
    assert.equal(isSmwNodeUnlocked('wiki-switch-yellow', baseProgress), false);

    const afterW1Normal: SmwBetaProgress = { ...baseProgress, clearedNodeIds: ['wiki-1-overworld'] };
    assert.equal(isSmwNodeUnlocked('wiki-switch-yellow', afterW1Normal), false);
    assert.equal(isSmwNodeUnlocked('wiki-2-caverna', afterW1Normal), true);

    const afterW1Secret: SmwBetaProgress = { ...baseProgress, secretClearedNodeIds: ['wiki-1-overworld'] };
    assert.equal(isSmwNodeUnlocked('wiki-switch-yellow', afterW1Secret), true);
    assert.equal(isSmwNodeUnlocked('wiki-2-caverna', afterW1Secret), false);

    const branchWalk = findSmwMapPath('wiki-2-caverna', 'wiki-switch-yellow');
    assert.equal(branchWalk.length, 2);

    const switchStage = createSmwWikiWorldStage('wiki-switch-yellow');
    const hasSwitchTile = switchStage.tiles.some(row => row.some(t => t?.type === 'yellow_switch'));
    assert.equal(hasSwitchTile, true, 'Palácio Amarelo deve conter um tile yellow_switch');

    for (const id of ['wiki-1-overworld', 'wiki-2-caverna', 'wiki-3-agua', 'wiki-4-mansao', 'wiki-5-castelo']) {
      const stage = createSmwWikiWorldStage(id);
      const count = stage.tiles.reduce(
        (acc, row) => acc + row.filter(t => t?.type === 'exclam_yellow').length,
        0
      );
      assert.ok(count >= 2, `${id} deve conter ao menos 2 blocos exclam_yellow (encontrados ${count})`);
    }
  });

  await test('Bloco [!] Amarelo é intangível antes do Switch e sólido liberando Cogumelo após ativado', () => {
    const engine = createFreshEngine();
    engine.enemies = [];

    // Coloca um bloco exclam_yellow no nível atual em (5, 9) acima do chão em row 13
    const tx = 5;
    const ty = 9;
    engine.level.tiles[ty][tx] = { type: 'exclam_yellow', content: 'mushroom', bumpOffset: 0, bumpVel: 0 };

    // 1. Antes do interruptor: bloco não é sólido (Mario cai através dele)
    engine.yellowSwitchUnlocked = false;
    engine.marioX = tx * 16;
    engine.marioY = (ty - 1) * 16 - 2;
    engine.marioVy = 2.0;
    engine.marioGrounded = false;
    stepEngine(engine, 12);
    assert.ok(engine.marioY > ty * 16, `Mario deve atravessar exclam_yellow bloqueado (y=${engine.marioY})`);
    assert.equal(engine.level.tiles[ty][tx]?.type, 'exclam_yellow');

    // 2. Após o interruptor: bloco é sólido e libera Super Cogumelo mesmo se Mario for Super/Fire
    engine.yellowSwitchUnlocked = true;
    engine.marioPower = 'fire';
    engine.marioX = tx * 16;
    engine.marioY = (ty + 1) * 16 + 2;
    engine.marioVy = -5.0;
    engine.marioGrounded = false;
    engine.items = [];
    engine.update(16.67);

    assert.equal(engine.level.tiles[ty][tx]?.type, 'question_empty');
    const spawnedMushroom = engine.items.find(it => it.type === 'mushroom');
    assert.ok(spawnedMushroom, 'Bloco [!] Amarelo deve gerar um Super Cogumelo ao ser atingido');
  });

  await test('Pisar no Interruptor Amarelo achata o botão, libera blocos [!] e conclui o Palácio', () => {
    const engine = createFreshEngine();
    let activatedHook = false;
    let completedNode = '';
    engine.yellowSwitchUnlocked = false;
    engine.onSmwYellowSwitchActivated = () => {
      activatedHook = true;
    };
    engine.onSmwStageCompleted = nodeId => {
      completedNode = nodeId;
    };

    const switchStage = createSmwWikiWorldStage('wiki-switch-yellow');
    engine.startSmwStage(switchStage, false);
    engine.intermissionTimer = 0;

    // Localiza tile yellow_switch e posiciona Mario caindo sobre ele
    let sx = -1;
    let sy = -1;
    for (let y = 0; y < engine.level.height; y++) {
      for (let x = 0; x < engine.level.width; x++) {
        if (engine.level.tiles[y][x]?.type === 'yellow_switch') {
          sx = x;
          sy = y;
        }
      }
    }
    assert.ok(sx >= 0 && sy >= 0);

    engine.marioX = sx * 16;
    engine.marioY = (sy - 1) * 16 - 2;
    engine.marioVy = 4.0;
    engine.marioGrounded = false;
    engine.update(16.67);

    assert.equal(engine.level.tiles[sy][sx]?.type, 'yellow_switch_pressed');
    assert.equal(engine.yellowSwitchUnlocked, true);
    assert.equal(engine.switchPalaceActivated, true);
    assert.equal(activatedHook, true);
    assert.equal(engine.isStageClear, true);

    // Avança contagem de tempo até disparar onSmwStageCompleted('wiki-switch-yellow')
    engine.stats.time = 0;
    stepEngine(engine, 110);
    assert.equal(completedNode, 'wiki-switch-yellow');
  });
}

async function runR116FixesTests() {
  console.log('\n[9/9] Correções R1.16 & Segunda Ilha Beta (RW0.15.0.PW.4, R1.16.*)');

  await test('R1.16.UC.4: Navegação no modo World permite andar para trás até W-1 pelas estradas', () => {
    const allClearedProgress: SmwBetaProgress = {
      clearedNodeIds: [
        'wiki-1-overworld',
        'wiki-2-caverna',
        'wiki-3-agua',
        'wiki-4-mansao',
        'wiki-5-castelo',
        'wiki-switch-yellow',
      ],
      selectedNodeId: 'wiki-5-castelo',
      selectedIslandId: 'wikiworld',
      storySeen: true,
      yellowSwitchUnlocked: true,
    };

    const s4 = resolveSmwDirectionalStep('wiki-5-castelo', 'left', allClearedProgress, 'wikiworld');
    assert.equal(s4?.id, 'wiki-4-mansao');

    const s3 = resolveSmwDirectionalStep('wiki-4-mansao', 'left', allClearedProgress, 'wikiworld');
    assert.equal(s3?.id, 'wiki-3-agua');

    const s2 = resolveSmwDirectionalStep('wiki-3-agua', 'left', allClearedProgress, 'wikiworld');
    assert.equal(s2?.id, 'wiki-2-caverna');

    const s1 = resolveSmwDirectionalStep('wiki-2-caverna', 'left', allClearedProgress, 'wikiworld');
    assert.equal(s1?.id, 'wiki-1-overworld');

    const fromSwitch = resolveSmwDirectionalStep('wiki-switch-yellow', 'left', allClearedProgress, 'wikiworld');
    assert.equal(fromSwitch?.id, 'wiki-1-overworld');

    const reversePath = findSmwMapPath('wiki-5-castelo', 'wiki-1-overworld');
    assert.equal(reversePath.length, 4);
    assert.ok(reversePath.every(step => step.reverse));
  });

  await test('RW0.15.0.PW.4: Segunda ilha existe com primeira fase 2-1 e fallback Beta para mapas não jogáveis', () => {
    assert.ok(SMW_ISLANDS.length >= 14);
    const island2 = SMW_ISLANDS.find(isl => isl.id === 'island2');
    assert.ok(island2);
    assert.equal(island2.playable, true);
    assert.equal(SMW_ISLAND2_UNAVAILABLE_MSG, '(Versão Beta) ainda não disponível para jogar');

    const firstStage = SMW_ISLAND2_NODES[0];
    assert.ok(firstStage);
    assert.equal(firstStage.code, '2-1');
    assert.ok(firstStage.subtitle.length > 0);
  });

  await test('R1.16.UF.4: Controles interativos no menu com isGameStarted=false não movem o personagem', () => {
    const engine = new GameEngine();
    assert.equal(engine.isGameStarted, false);
    const startX = engine.marioX;
    const startY = engine.marioY;
    const startScore = engine.stats.score;

    engine.controls.right = true;
    engine.controls.jump = true;
    engine.controls.run = true;
    stepEngine(engine, 15);

    assert.equal(engine.marioX, startX);
    assert.equal(engine.marioY, startY);
    assert.equal(engine.stats.score, startScore);
    assert.equal(engine.controls.right, false);
    assert.equal(engine.controls.jump, false);
  });

  await test('R1.16.EG.4 & R1.16.7H.4: Correções recentes têm UIDs exclusivas e Tela Inicial simplificada mantém recursos', () => {
    const uids = GAME_UPDATES.map(u => u.uid);
    const uniqueUids = new Set(uids);
    assert.equal(uniqueUids.size, uids.length, 'Todas as UIDs de correções devem ser únicas');
    for (const requiredUid of [
      'R1.16.MV.4',
      'R1.16.SL.4',
      'R1.16.1B0.4',
      'R1.16.FH.4',
      'R02.16.PG.4',
      'R1.16.OV.4',
      'R1.16.SW.4',
      'R1.16.X6.4',
      'R1.16.13U.4',
      'R1.16.O0.4',
      'R1.16.OY.4',
      'R1.16.P4.4',
      'R1.16.3FG.4',
      'R1.16.1IZ.4',
      'R1.16.116.4',
      'R1.16.HH.4',
      'R1.16.QO.4',
      'RW0.15.0.PW.4',
      'R1.16.EG.4',
      'R1.16.UF.4',
      'R1.16.7H.4',
      'R1.16.UC.4',
      'R0.15.0.RL.4',
    ]) {
      assert.ok(uniqueUids.has(requiredUid), `UID ausente em UpdatesModal: ${requiredUid}`);
    }

    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    assert.ok(canvasSrc.includes('Correções Recentes'));
    assert.ok(canvasSrc.includes('JOGAR CLÁSSICO'));
    assert.ok(canvasSrc.includes('MODO WORLD'));
    assert.ok(canvasSrc.includes('7 MUNDOS'));
  });

  await test('R1.16.116.4: Caverna (W-2) usa tema underground e Água (W-3) usa tema underwater no Modo World', () => {
    const caverna = createSmwWikiWorldStage('wiki-2-caverna');
    const agua = createSmwWikiWorldStage('wiki-3-agua');
    assert.equal(caverna.theme, 'underground');
    assert.equal(agua.theme, 'underwater');
  });

  await test('R1.16.HH.4: Opção de liberar todas as fases removida do mapa do Super Mario World', () => {
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SmwOverworldMap.tsx'), 'utf8');
    assert.equal(mapSrc.includes('Liberar Fases'), false);
    assert.equal(mapSrc.includes('Todas Liberadas'), false);
    assert.equal(mapSrc.includes('betaUnlockAll'), false);

    const freshProgress: SmwBetaProgress = {
      clearedNodeIds: [],
      selectedNodeId: 'wiki-1-overworld',
      selectedIslandId: 'wikiworld',
      storySeen: true,
      yellowSwitchUnlocked: false,
    };
    assert.equal(isSmwNodeUnlocked('wiki-1-overworld', freshProgress), true);
    assert.equal(isSmwNodeUnlocked('wiki-5-castelo', freshProgress), false);
  });

  await test('R1.16.QO.4: Modo Debug bloqueia inserção de objetos em cima ou a até 3 blocos do final da fase', () => {
    const engine = createFreshEngine();
    engine.toggleDebugMode(true);
    const itemsBefore = engine.items.length;

    const flagX = engine.level.flagX;
    assert.ok(flagX > 0 && flagX < 99000);

    // Em cima da bandeira e a 3 blocos (48px) -> BLOQUEADO
    assert.equal(engine.isDebugPlacementBlockedAt(flagX), true);
    assert.equal(engine.isDebugPlacementBlockedAt(flagX - 48), true);
    assert.equal(engine.isDebugPlacementBlockedAt(flagX + 48), true);
    assert.equal(engine.placeDebugItemAt(flagX, 160), false);
    assert.equal(engine.placeDebugItemAt(flagX - 48, 160), false);
    assert.equal(engine.items.length, itemsBefore);

    // A 4 blocos (64px) de distância -> PERMITIDO
    assert.equal(engine.isDebugPlacementBlockedAt(flagX - 64), false);
    assert.equal(engine.placeDebugItemAt(flagX - 64, 160), true);
    assert.equal(engine.items.length, itemsBefore + 1);

    // Fase de Castelo (machado 'axe'): bloqueado em cima e a até 3 blocos do machado
    const castleEngine = createFreshEngine();
    castleEngine.loadLevel(createWorld1_4(), false, false, false);
    castleEngine.intermissionTimer = 0;
    castleEngine.toggleDebugMode(true);
    let axeTx = -1;
    for (let y = 0; y < castleEngine.level.height; y++) {
      for (let x = 0; x < castleEngine.level.width; x++) {
        if (castleEngine.level.tiles[y]?.[x]?.type === 'axe') axeTx = x;
      }
    }
    assert.ok(axeTx > 0);
    assert.equal(castleEngine.placeDebugItemAt(axeTx * 16, 160), false);
    assert.equal(castleEngine.placeDebugItemAt((axeTx - 3) * 16, 160), false);
    assert.equal(castleEngine.placeDebugItemAt((axeTx - 4) * 16, 160), true);
  });

  await test('R1.16.1IZ.4: Editor aplica limite seguro de entidades, evita redesenho em hover e testa fase editada sem tela preta', () => {
    // 1. Templates oficiais permanecem intactos dentro do limite seguro
    for (const tpl of [
      createWorld1_1(),
      createWorld1_2(),
      createWorld2_2(),
      createWorldGhostHouse(),
      createWorld1_4(),
      createSecretVault(),
    ]) {
      const sanitized = sanitizeCustomLevelEntities(tpl);
      assert.equal(sanitized.truncated, false, `Template ${tpl.id} não deve ser truncado`);
    }

    // 2. Excesso de entidades em fase editada ou importada é truncado com segurança
    const custom = createBlankCustomLevel('TESTE MEMORIA', 'overworld', 100);
    for (let i = 0; i < 150; i++) {
      custom.enemies.push({ type: 'goomba', x: (i % 80) * 16, y: 192 });
    }
    for (let i = 0; i < 200; i++) {
      custom.coins.push({ x: (i % 80) * 16 + 8, y: 144 });
    }
    custom.floatingPlatforms = Array.from({ length: 40 }, (_, i) => ({
      x: i * 32,
      y: 120,
      width: 48,
      axis: 'horizontal' as const,
      range: 24,
      speed: 0.035,
    }));

    const imported = parseImportedLevelFile(JSON.stringify(custom));
    assert.ok(imported.enemies.length <= EDITOR_MAX_ENEMIES);
    assert.ok(imported.coins.length <= EDITOR_MAX_COINS);
    assert.ok((imported.floatingPlatforms?.length || 0) <= EDITOR_MAX_FLOATING_PLATFORMS);
    const totalImported =
      imported.enemies.length + imported.coins.length + (imported.floatingPlatforms?.length || 0);
    assert.ok(totalImported <= EDITOR_MAX_TOTAL_ENTITIES);

    // 3. Execução no motor via playCustomLevel respeita limite, reseta estado SMW/íris/glitch e inicia com câmera válida
    const engine = new GameEngine();
    engine.gameMode = 'smw_world_map';
    engine.smwCastleIrisProgress = 1;
    engine.smwCastleEntryActive = true;
    engine.isIllegalInstructionBug = true;
    custom.marioStart = { x: 640, y: 192 };
    engine.playCustomLevel(custom, true);
    assert.equal(engine.isGameStarted, true);
    assert.equal(engine.isPaused, false);
    assert.equal(engine.isGameOver, false);
    assert.equal(engine.level.isCustom, true);
    assert.equal(engine.gameMode, 'classic');
    assert.equal(engine.smwCastleIrisProgress, 0);
    assert.equal(engine.smwCastleEntryActive, false);
    assert.equal(engine.isIllegalInstructionBug, false);
    assert.ok(engine.enemies.length <= EDITOR_MAX_ENEMIES);
    assert.ok(engine.items.length <= EDITOR_MAX_COINS);
    assert.ok(engine.floatingPlatforms.length <= EDITOR_MAX_FLOATING_PLATFORMS);
    assert.ok(engine.camera.x > 0, 'Câmera deve centralizar quando início customizado está além de 160px');

    // 4. Editor usa janela virtual limitada (<= 2048px), inclui isOpen no redraw e mantém hover fora das dependências
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    assert.ok(editorSrc.includes('EDITOR_MAX_CANVAS_BACKING_WIDTH = 2048'));
    assert.ok(
      editorSrc.includes(
        '}, [isOpen, currentLevel, cellSize, showGrid, showScreenGuides, showHexCoordsOverlay, showSpritesLayer, showExitsOverlay, activeLayer, atlas]);'
      )
    );
    assert.ok(editorSrc.includes('EDITOR_MAX_TOTAL_ENTITIES'));
    assert.ok(editorSrc.includes('EDITOR_MAX_ENEMIES'));
  });

  await test('R1.16.3FG.4: Poste de Pontos SMW, Carteira (50 = +3 vidas, 100 = Bonus Stage 9 vidas) e exceção nos castelos de chefe', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    assert.equal(engine.hasGoalPointsPost(), true);
    assert.equal(engine.goalPointsWallet, 0);

    // 1. Pontuação do poste varia conforme a altura (50 no topo, 1 embaixo)
    assert.equal(engine.computeGoalGatePoints(56, 56), 50);
    assert.equal(engine.computeGoalGatePoints(190, 178), 1);

    // 2. Atingir o topo do poste (50 pts) na 1-1 -> ganha +3 vidas e acumula 50 na carteira
    const livesStart = engine.stats.lives;
    engine.marioX = engine.level.flagX;
    engine.marioY = 48;
    engine.update(16.67);
    assert.equal(engine.lastGoalGatePoints, 50);
    assert.equal(engine.goalPointsWallet, 50);
    assert.equal(engine.stats.goalPointsWallet, 50);
    assert.equal(engine.stats.lives, livesStart + 3);
    assert.equal(engine.pendingBonusStage, false);
    assert.equal(engine.marioState, 'castle_walk');

    // 3. Acumular mais 50 pts (total 100) zera a carteira, soma +3 vidas e entra automaticamente no Bonus Stage após contagem
    engine.loadLevel(createWorld1_2(), false, false, false);
    engine.intermissionTimer = 0;
    engine.enemies = [];
    assert.equal(engine.hasGoalPointsPost(), true);
    const livesBeforeSecondHit = engine.stats.lives;
    engine.marioX = engine.level.flagX;
    engine.marioY = 48;
    engine.update(16.67);
    assert.equal(engine.lastGoalGatePoints, 50);
    assert.equal(engine.goalPointsWallet, 0);
    assert.equal(engine.stats.goalPointsWallet, 0);
    assert.equal(engine.stats.lives, livesBeforeSecondHit + 3);
    assert.equal(engine.pendingBonusStage, true);

    // Avançar frames até completar a caminhada e contagem de tempo -> entra no Bonus Stage automaticamente
    for (let i = 0; i < 400 && !engine.isBonusStageActive; i++) {
      engine.update(16.67);
    }
    assert.equal(engine.isBonusStageActive, true);
    assert.equal(engine.bonusStageBlocks.length, 9);
    assert.equal(engine.stats.isBonusStage, true);
    assert.equal(engine.stats.bonusBlocksRemaining, 9);

    // 4. Pegar todas as 9 vidas nos 9 blocos do Bonus Stage -> fase finaliza automaticamente ao completar as 9 possibilidades
    const livesEnteringBonus = engine.stats.lives;
    for (const block of engine.bonusStageBlocks) {
      block.faceIndex = 0; // '1up'
      const resolved = engine.resolveBonusStageBlock(block.tx, block.ty);
      assert.equal(resolved, true);
    }
    assert.equal(engine.bonusStageLivesWon, 9);
    assert.equal(engine.stats.lives, livesEnteringBonus + 9);
    assert.equal(engine.stats.bonusBlocksRemaining, 0);
    assert.ok(engine.bonusStageFinishDelay > 0);

    // Aguardar fim do delay de celebração -> encerra Bonus Stage e avança para próxima fase (2-2)
    stepEngine(engine, engine.bonusStageFinishDelay + 2);
    assert.equal(engine.isBonusStageActive, false);
    assert.equal(engine.level.id, 'world-2-2');

    // 5. Castelo do chefe (world-1-4 e wiki-5-castelo) NÃO usa Poste de Pontos
    const bossEngine = createFreshEngine();
    bossEngine.loadLevel(createWorld1_4(), false, false, false);
    bossEngine.intermissionTimer = 0;
    assert.equal(bossEngine.hasGoalPointsPost(), false);

    const smwBoss = createSmwWikiWorldStage('wiki-5-castelo');
    bossEngine.startSmwStage(smwBoss, true);
    bossEngine.intermissionTimer = 0;
    assert.equal(bossEngine.hasGoalPointsPost(), false);
  });

  await test('R1.16.OY.4: Modo Debug é desativado e bloqueado automaticamente se o jogador alcançar o final da fase', () => {
    // 1. Fase comum: Debug ativado antes do fim desliga e bloqueia ao entrar na zona final (flagX - 3 blocos)
    const engine = createFreshEngine();
    assert.equal(engine.toggleDebugMode(true), true);
    assert.equal(engine.toggleDebugPlacementCursor(true), true);
    assert.equal(engine.isDebugMode, true);
    assert.equal(engine.isDebugPlacementActive, true);

    engine.marioX = engine.level.flagX - 32;
    engine.marioY = 176;
    engine.update(16.67);

    assert.equal(engine.isDebugLockedAtStageEnd(), true);
    assert.equal(engine.isDebugMode, false);
    assert.equal(engine.isDebugPlacementActive, false);
    assert.equal(engine.toggleDebugMode(true), false);
    assert.equal(engine.toggleDebugPlacementCursor(true), false);
    assert.equal(engine.placeDebugItemAt(engine.marioX, engine.marioY), false);

    // 2. Cruzando a meta / caminhando para o castelo com debug ativado mantém bloqueio total
    const finishEngine = createFreshEngine();
    finishEngine.enemies = [];
    finishEngine.toggleDebugMode(true);
    finishEngine.marioX = finishEngine.level.flagX;
    finishEngine.marioY = 160;
    finishEngine.update(16.67);

    assert.equal(finishEngine.marioState, 'castle_walk');
    assert.equal(finishEngine.isDebugLockedAtStageEnd(), true);
    assert.equal(finishEngine.isDebugMode, false);
    assert.equal(finishEngine.toggleDebugMode(true), false);

    // 3. Castelo com machado ('axe'): também bloqueia e desativa Debug ao alcançar o machado
    const castleEngine = createFreshEngine();
    castleEngine.loadLevel(createWorld1_4(), false, false, false);
    castleEngine.intermissionTimer = 0;
    castleEngine.toggleDebugMode(true);
    castleEngine.toggleDebugPlacementCursor(true);
    let axeTx = -1;
    for (let y = 0; y < castleEngine.level.height; y++) {
      for (let x = 0; x < castleEngine.level.width; x++) {
        if (castleEngine.level.tiles[y]?.[x]?.type === 'axe') axeTx = x;
      }
    }
    assert.ok(axeTx > 0);
    castleEngine.marioX = axeTx * 16 - 32;
    castleEngine.marioY = 144;
    castleEngine.update(16.67);

    assert.equal(castleEngine.isDebugLockedAtStageEnd(), true);
    assert.equal(castleEngine.isDebugMode, false);
    assert.equal(castleEngine.isDebugPlacementActive, false);
    assert.equal(castleEngine.toggleDebugMode(true), false);
  });

  await test('R1.16.P4.4: Inimigos próximos ao término da fase são transformados em pontos multiplicados', () => {
    const engine = createFreshEngine();
    const flagX = engine.level.flagX;

    engine.enemies = [
      {
        id: 901,
        type: 'goomba',
        x: 200,
        y: 192,
        vx: 0,
        vy: 0,
        width: 16,
        height: 16,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
      },
      {
        id: 902,
        type: 'goomba',
        x: flagX - 160,
        y: 192,
        vx: 0,
        vy: 0,
        width: 16,
        height: 16,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
      },
      {
        id: 903,
        type: 'koopa',
        x: flagX - 96,
        y: 184,
        vx: 0,
        vy: 0,
        width: 16,
        height: 24,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
      },
      {
        id: 904,
        type: 'hammer_bro',
        x: flagX - 48,
        y: 184,
        vx: 0,
        vy: 0,
        width: 16,
        height: 24,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
      },
    ];

    const scoreBefore = engine.stats.score;
    engine.marioX = flagX;
    engine.marioY = 178; // Mario pequeno (altura 16 -> centro +8)
    const expectedGoalBonus = engine.computeGoalGatePoints(
      engine.marioY + 8,
      engine.goalTapeY
    ) * 100;

    engine.update(16.67);

    // 1. Inimigo distante permanece vivo; os 3 próximos ao final são convertidos
    assert.equal(engine.enemies[0].alive, true);
    assert.equal(engine.enemies[1].alive, false);
    assert.equal(engine.enemies[1].state, 'flipped');
    assert.equal(engine.enemies[2].alive, false);
    assert.equal(engine.enemies[2].state, 'flipped');
    assert.equal(engine.enemies[3].alive, false);
    assert.equal(engine.enemies[3].state, 'flipped');

    // 2. Pontuação: 200*2 + 200*3 + 400*4 = 400 + 600 + 1600 = 2600 + bônus do poste
    const expectedMultiplied = 200 * 2 + 200 * 3 + 400 * 4;
    assert.equal(engine.stats.score - scoreBefore, expectedGoalBonus + expectedMultiplied);

    // 3. Castelo: inimigos comuns perto do machado também viram pontos multiplicados
    const castleEngine = createFreshEngine();
    castleEngine.loadLevel(createWorld1_4(), false, false, false);
    castleEngine.intermissionTimer = 0;
    let axeTx = -1;
    for (let y = 0; y < castleEngine.level.height; y++) {
      for (let x = 0; x < castleEngine.level.width; x++) {
        if (castleEngine.level.tiles[y]?.[x]?.type === 'axe') axeTx = x;
      }
    }
    assert.ok(axeTx > 0);
    castleEngine.enemies = [
      {
        id: 950,
        type: 'dry_bones',
        x: axeTx * 16 - 64,
        y: 144,
        vx: 0,
        vy: 0,
        width: 16,
        height: 24,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
      },
    ];
    const castleResult = castleEngine.transformStageEndEnemiesToPoints();
    assert.equal(castleResult.count, 1);
    assert.equal(castleResult.totalPoints, 400 * 2);
    assert.equal(castleEngine.enemies[0].alive, false);
  });

  await test('R1.16.O0.4: Palácio Interruptor Amarelo bloqueia reentrada após ser concluído', () => {
    const afterW1: SmwBetaProgress = {
      clearedNodeIds: ['wiki-1-overworld'],
      secretClearedNodeIds: ['wiki-1-overworld'],
      selectedNodeId: 'wiki-switch-yellow',
      selectedIslandId: 'wikiworld',
      storySeen: true,
      yellowSwitchUnlocked: false,
    };
    assert.equal(isSmwNodeCompletedAndLocked('wiki-switch-yellow', afterW1), false);
    assert.equal(canEnterSmwNode('wiki-switch-yellow', afterW1), true);

    const afterSwitch: SmwBetaProgress = {
      ...afterW1,
      clearedNodeIds: ['wiki-1-overworld', 'wiki-switch-yellow'],
      yellowSwitchUnlocked: true,
    };
    assert.equal(isSmwNodeCompletedAndLocked('wiki-switch-yellow', afterSwitch), true);
    assert.equal(canEnterSmwNode('wiki-switch-yellow', afterSwitch), false);
    assert.equal(canEnterSmwNode('wiki-1-overworld', afterSwitch), true);
    assert.equal(canEnterSmwNode('wiki-2-caverna', afterSwitch), true);

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SmwOverworldMap.tsx'), 'utf8');
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    assert.ok(mapSrc.includes('PALÁCIO CONCLUÍDO'));
    assert.ok(mapSrc.includes('isSmwNodeCompletedAndLocked'));
    assert.ok(canvasSrc.includes('canEnterSmwNode'));
  });

  await test('R1.16.13U.4: Carteira de Power-UPs armazena reserva e solta do topo ao sofrer dano', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 10);

    // 1. Pegar Super Cogumelo -> fica Super; pegar Flor de Fogo -> armazena Cogumelo na carteira
    engine.items.push(makeItem(9201, 'mushroom', engine.marioX, engine.marioY));
    engine.update(16.67);
    assert.equal(engine.marioPower, 'super');
    assert.equal(engine.reservePowerUp, null);
    engine.marioGrowthTimer = 0;

    engine.items.push(makeItem(9202, 'fireflower', engine.marioX, engine.marioY));
    engine.update(16.67);
    assert.equal(engine.marioPower, 'fire');
    assert.equal(engine.reservePowerUp, 'mushroom');
    assert.equal(engine.stats.reservePowerUp, 'mushroom');
    engine.marioGrowthTimer = 0;

    // 2. Ao sofrer dano e perder o Fire, o Cogumelo armazenado cai do topo da tela
    engine.marioInvulnerableTimer = 0;
    engine.enemies.push(makeEnemy(9203, 'goomba', engine.marioX + 2, engine.marioY + 14));
    engine.update(16.67);
    assert.equal(engine.marioPower, 'small');
    assert.equal(engine.reservePowerUp, null);
    assert.equal(engine.stats.reservePowerUp, null);

    const droppedReserve = engine.items.find(it => it.fromReserveBox && it.type === 'mushroom');
    assert.ok(droppedReserve, 'O power-up guardado na carteira deve cair para o jogador pegar');

    // 3. Limpa freeze/inimigo e deixa o item cair até o personagem para reequipar Super
    engine.enemies = [];
    engine.marioShrinkTimer = 0;
    engine.marioInvulnerableTimer = 0;
    for (let i = 0; i < 180 && engine.marioPower === 'small'; i++) {
      engine.update(16.67);
    }
    assert.equal(engine.marioPower, 'super');
  });

  await test('R1.16.X6.4: Salvamento automático desativado no SMW e Slots manuais salvam/carregam ao vencer castelos', () => {
    const mapMem = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => (mapMem.has(k) ? mapMem.get(k)! : null),
      setItem: (k: string, v: string) => {
        mapMem.set(k, v);
      },
    };

    const progress: SmwBetaProgress = {
      clearedNodeIds: [
        'wiki-1-overworld',
        'wiki-2-caverna',
        'wiki-3-agua',
        'wiki-4-mansao',
        'wiki-5-castelo',
      ],
      selectedNodeId: 'wiki-5-castelo',
      selectedIslandId: 'wikiworld',
      storySeen: true,
      yellowSwitchUnlocked: false,
      goalPointsWallet: 50,
    };

    // Auto-save é no-op e loadSmwBetaProgress sempre inicia limpo
    saveSmwBetaProgress(progress);
    const freshLoaded = loadSmwBetaProgress();
    assert.equal(freshLoaded.clearedNodeIds.length, 0);

    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    assert.equal(canvasSrc.includes('saveSmwBetaProgress('), false, 'GameCanvas não pode chamar saveSmwBetaProgress');
    assert.ok(canvasSrc.includes('currNode?.isCastle'));

    // Salvamento manual no Slot 1 (índice 0)
    const afterSave = saveSmwToSlot(
      0,
      progress,
      { stageName: 'Castelo de Johannnnes89', lives: 7, score: 12500 },
      mockStorage
    );
    assert.ok(afterSave[0]);
    assert.equal(afterSave[1], null);
    assert.equal(afterSave[2], null);

    const reloaded = loadSmwSaveSlots(mockStorage);
    assert.equal(reloaded[0]?.lives, 7);
    assert.equal(reloaded[0]?.score, 12500);
    assert.equal(reloaded[0]?.clearedNodeIds.length, 5);

    const applied = applySmwSlotToProgress(reloaded[0]!);
    assert.deepEqual(applied.clearedNodeIds, progress.clearedNodeIds);
    assert.equal(applied.goalPointsWallet, 50);

    const afterDelete = deleteSmwSlot(0, mockStorage);
    assert.equal(afterDelete[0], null);
  });

  await test('R1.16.SW.4: Bola de fogo transforma inimigos comuns em moedas, exceto fantasmas e esqueletos', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    engine.items = [];
    stepEngine(engine, 10);

    const yGround = 12 * GameEngine.TILE_SIZE;
    // Goomba atingido por bola de fogo -> vira moeda coletável
    const goomba = makeEnemy(9301, 'goomba', 140, yGround);
    goomba.vx = 0;
    engine.enemies.push(goomba);
    engine.fireballs.push({
      id: 9302,
      x: 138,
      y: yGround + 4,
      vx: 5,
      vy: 0,
      alive: true,
      exploding: false,
      explodeTimer: 0,
    });
    engine.update(16.67);
    assert.equal(goomba.alive, false);
    const spawnedCoin = engine.items.find(it => it.type === 'coin' && Math.abs(it.x - 140) <= 4);
    assert.ok(spawnedCoin, 'Goomba derrotado por bola de fogo deve virar moeda');

    // Boo (fantasma) e Dry Bones (esqueleto) NÃO viram moedas
    const itemsCountBefore = engine.items.length;
    const boo = makeEnemy(9303, 'boo', 200, yGround);
    boo.vx = 0;
    const dryBones = makeEnemy(9304, 'dry_bones', 260, yGround - 8);
    dryBones.vx = 0;
    engine.enemies.push(boo, dryBones);
    engine.fireballs.push(
      {
        id: 9305,
        x: 198,
        y: yGround + 4,
        vx: 5,
        vy: 0,
        alive: true,
        exploding: false,
        explodeTimer: 0,
      },
      {
        id: 9306,
        x: 258,
        y: yGround,
        vx: 5,
        vy: 0,
        alive: true,
        exploding: false,
        explodeTimer: 0,
      }
    );
    engine.update(16.67);
    assert.equal(boo.alive, true, 'Boo deve permanecer vivo e não virar moeda');
    assert.equal(dryBones.state, 'shell_idle', 'Dry Bones deve desmoronar sem virar moeda');
    assert.equal(engine.items.length, itemsCountBefore, 'Boo e Dry Bones não podem gerar moedas');
  });

  await test('R1.16.OV.4: Fases possuem 4 moedas gigantes flutuantes W e coletar as 4 concede +1 vida', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    const wCoins = engine.items.filter(it => it.type === 'w_coin');
    assert.equal(wCoins.length, STAGE_W_COINS_COUNT);
    assert.equal(STAGE_W_COINS_COUNT, 4);
    assert.equal(engine.wCoinsTotal, 4);
    assert.equal(engine.wCoinsCollected, 0);

    const livesBefore = engine.stats.lives;
    // Coletar 3 primeiras W-Coins -> ainda não ganha vida extra
    for (let i = 0; i < 3; i++) {
      engine.marioX = wCoins[i].x;
      engine.marioY = wCoins[i].y;
      engine.marioVx = 0;
      engine.marioVy = 0;
      engine.update(16.67);
    }
    assert.equal(engine.wCoinsCollected, 3);
    assert.equal(engine.stats.lives, livesBefore);

    // Coletar a 4ª W-Coin -> concede +1 Vida Extra!
    engine.marioX = wCoins[3].x;
    engine.marioY = wCoins[3].y;
    engine.marioVx = 0;
    engine.marioVy = 0;
    engine.update(16.67);
    assert.equal(engine.wCoinsCollected, 4);
    assert.equal(engine.stats.wCoinsCollected, 4);
    assert.equal(engine.stats.lives, livesBefore + 1);
  });

  await test('R02.16.PG.4: Modo Super Mario World executa animação de entrada no castelo, bandeira e íris antes de concluir', () => {
    const engine = createFreshEngine();
    let completedId = '';
    engine.onSmwStageCompleted = id => {
      completedId = id;
    };
    engine.startSmwStage(createStandardSmwW1Fixture(), true);
    engine.intermissionTimer = 0;
    engine.enemies = [];

    // Cruza o poste e caminha até a porta do castelo
    engine.marioX = engine.level.flagX;
    engine.marioY = 176;
    engine.update(16.67);
    assert.equal(engine.marioState, 'castle_walk');

    for (let i = 0; i < 160 && !engine.smwCastleEntryActive; i++) {
      engine.update(16.67);
    }
    assert.equal(engine.smwCastleEntryActive, true, 'Deve ativar smwCastleEntryActive ao chegar na porta do castelo');
    assert.equal(engine.marioState, 'castle_walk');

    // Avança frames de entrada na porta do castelo até finalizar estágio e erguer bandeira/íris
    for (let i = 0; i < 60 && engine.marioState === 'castle_walk'; i++) {
      engine.update(16.67);
    }
    assert.equal(engine.marioState, 'castle_entered');

    engine.stats.time = 0;
    for (let i = 0; i < 120 && !completedId; i++) {
      engine.update(16.67);
    }
    assert.ok(engine.smwCastleBannerProgress > 0.5, 'Bandeira de vitória no castelo deve subir');
    assert.ok(engine.smwCastleIrisProgress > 0.5, 'Transição circular iris-out deve fechar antes do retorno ao mapa');
    assert.equal(completedId, 'wiki-1-overworld');
  });

  await test('R1.16.1B0.4: Campanha personalizada de múltiplos mapas do editor avança por fase até vitória final', () => {
    const engine = new GameEngine();
    const map1 = createBlankCustomLevel('MAPA UM', 'overworld', 60);
    map1.id = 'custom-camp-1';
    for (let i = 0; i < 80; i++) {
      map1.enemies.push({ type: 'goomba', x: (i % 40) * 16 + 32, y: 192 });
    }
    const map2 = createBlankCustomLevel('MAPA DOIS', 'underground', 60);
    map2.id = 'custom-camp-2';
    const map3 = createBlankCustomLevel('MAPA TRES', 'castle', 60);
    map3.id = 'custom-camp-3';

    engine.startCustomCampaign([map1, map2, map3], false);
    assert.equal(engine.isGameStarted, true);
    assert.equal(engine.isPlayingCustomCampaign(), true);
    assert.equal(engine.level.id, 'custom-camp-1');
    assert.equal(engine.stats.world, '1/3');
    assert.equal(engine.isCampaignVictory, false);
    assert.ok(engine.enemies.length <= EDITOR_MAX_ENEMIES);

    // Conclui fase 1 -> avança automaticamente para fase 2 preservando pontos
    engine.stats.score = 1500;
    engine.stats.coins = 7;
    engine.advanceToNextLevel();
    assert.equal(engine.level.id, 'custom-camp-2');
    assert.equal(engine.stats.world, '2/3');
    assert.equal(engine.stats.score, 1500);
    assert.equal(engine.stats.coins, 7);
    assert.equal(engine.isCampaignVictory, false);

    // Conclui fase 2 -> avança para fase 3
    engine.advanceToNextLevel();
    assert.equal(engine.level.id, 'custom-camp-3');
    assert.equal(engine.stats.world, '3/3');
    assert.equal(engine.isCampaignVictory, false);

    // Conclui última fase -> ativa vitória da campanha personalizada
    engine.advanceToNextLevel();
    assert.equal(engine.isCampaignVictory, true);
    assert.equal(engine.isStageClear, false);

    // Reiniciar campanha personalizada volta ao mapa 1/3 e limpa vitória
    engine.restartGame();
    assert.equal(engine.level.id, 'custom-camp-1');
    assert.equal(engine.stats.world, '1/3');
    assert.equal(engine.isCampaignVictory, false);
    assert.equal(engine.stats.score, 0);

    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    assert.ok(canvasSrc.includes('startCustomCampaign('));
    assert.ok(canvasSrc.includes('CAMPANHA CONCLUÍDA!'));
  });

  await test('R1.16.FH.4: Editor suporta atalhos Ctrl+Z (Desfazer) e Ctrl+Y (Refazer) com histórico limitado', () => {
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    assert.ok(editorSrc.includes('EDITOR_MAX_HISTORY = 35'));
    assert.ok(editorSrc.includes("lower === 'z' && !e.shiftKey"));
    assert.ok(editorSrc.includes("lower === 'y' || (lower === 'z' && e.shiftKey)"));
    assert.ok(editorSrc.includes('handleUndo'));
    assert.ok(editorSrc.includes('handleRedo'));
    assert.ok(editorSrc.includes('Ctrl+Z'));
    assert.ok(editorSrc.includes('Ctrl+Y'));
  });

  await test('R1.16.MV.4 & R1.16.SL.4: Modo World dispara conclusão apenas 1x (sem softlock ao salvar), libera movimentação pós-fase e expõe Carregar Progresso', () => {
    const engine = createFreshEngine();
    let completionCount = 0;
    let lastCompletedId = '';
    engine.onSmwStageCompleted = id => {
      completionCount++;
      lastCompletedId = id;
    };

    // 1. Concluir W-1 no Modo World deve disparar onSmwStageCompleted exatamente 1 vez
    engine.startSmwStage(createStandardSmwW1Fixture(), true);
    engine.intermissionTimer = 0;
    engine.enemies = [];
    engine.marioX = engine.level.flagX;
    engine.marioY = 176;
    engine.update(16.67);

    for (let i = 0; i < 180 && engine.marioState !== 'castle_entered'; i++) {
      engine.update(16.67);
    }
    assert.equal(engine.marioState, 'castle_entered');
    engine.stats.time = 0;
    for (let i = 0; i < 120 && completionCount === 0; i++) {
      engine.update(16.67);
    }
    assert.equal(completionCount, 1);
    assert.equal(lastCompletedId, 'wiki-1-overworld');

    // Frames subsequentes NÃO podem re-disparar conclusão (evita reset de seleção no mapa e softlock do modal de save)
    stepEngine(engine, 30);
    assert.equal(completionCount, 1, 'onSmwStageCompleted não pode disparar em loop após retorno ao mapa');
    assert.equal(engine.isGameStarted, false);
    assert.equal(engine.marioState, 'idle');
    assert.equal(engine.localStageCleared, false);

    // 2. Após vencer W-1, jogador consegue andar no mapa (W-2 <-> W-1) e mover Mario livremente na próxima fase (W-2)
    const afterW1Progress: SmwBetaProgress = {
      clearedNodeIds: ['wiki-1-overworld'],
      selectedNodeId: 'wiki-2-caverna',
      selectedIslandId: 'wikiworld',
      storySeen: true,
      yellowSwitchUnlocked: false,
    };
    assert.equal(resolveSmwDirectionalStep('wiki-2-caverna', 'left', afterW1Progress, 'wikiworld')?.id, 'wiki-1-overworld');
    assert.equal(resolveSmwDirectionalStep('wiki-1-overworld', 'up', afterW1Progress, 'wikiworld')?.id, 'wiki-2-caverna');

    engine.startSmwStage(createSmwWikiWorldStage('wiki-2-caverna'), false);
    engine.intermissionTimer = 0;
    engine.enemies = [];
    stepEngine(engine, 10);
    const startX = engine.marioX;
    engine.controls.right = true;
    stepEngine(engine, 20);
    assert.ok(engine.marioX > startX + 10, 'Mario deve se mover normalmente na próxima fase após concluir uma fase no Modo World');
    engine.controls.right = false;

    // 3. UI de Carregar Progresso & fechamento seguro sem softlock ao salvar no Modo World
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SmwOverworldMap.tsx'), 'utf8');
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    assert.ok(mapSrc.includes('CARREGAR PROGRESSO'));
    assert.ok(mapSrc.includes('Carregar Progresso'));
    assert.ok(mapSrc.includes('onDismissCastleSave?.()'));
    assert.ok(canvasSrc.includes('handleOpenSmwLoadProgress'));
    assert.ok(canvasSrc.includes('Carregar World'));
    assert.ok(canvasSrc.includes('if (!isSmwMapOpen)'));
    assert.ok(settingsSrc.includes('Carregar Progresso (Modo World)'));
  });

  await test('R1.16.AC.4: Sistema de Conquistas rastreia Goombas, speedrun < 60s, concede recompensas e persiste', () => {
    const engine = createFreshEngine();
    engine.resetAchievements();
    engine.enemies = [];
    engine.items = [];

    const unlockedEvents: string[] = [];
    engine.onAchievementUnlocked = evt => {
      unlockedEvents.push(evt.achievement.id);
    };

    const yGround = 12 * GameEngine.TILE_SIZE;
    // Derrotar 9 Goombas -> conquista ainda não desbloqueada
    for (let i = 0; i < 9; i++) {
      const g = makeEnemy(9800 + i, 'goomba', 120, yGround);
      g.vx = 0;
      engine.enemies = [g];
      engine.marioX = 120;
      engine.marioY = yGround - 18;
      engine.marioVx = 0;
      engine.marioVy = 4;
      engine.marioGrounded = false;
      engine.update(16.67);
    }
    let goombaAch = engine.getAchievements().find(a => a.id === 'defeat_10_goombas')!;
    assert.equal(goombaAch.progress, 9);
    assert.equal(goombaAch.unlocked, false);

    // 10º Goomba -> desbloqueia "defeat_10_goombas" e concede +1000 pts e +1 vida
    const scoreBefore10 = engine.stats.score;
    const livesBefore10 = engine.stats.lives;
    const g10 = makeEnemy(9810, 'goomba', 120, yGround);
    g10.vx = 0;
    engine.enemies = [g10];
    engine.marioX = 120;
    engine.marioY = yGround - 18;
    engine.marioVx = 0;
    engine.marioVy = 4;
    engine.marioGrounded = false;
    engine.update(16.67);

    goombaAch = engine.getAchievements().find(a => a.id === 'defeat_10_goombas')!;
    assert.equal(goombaAch.progress, 10);
    assert.equal(goombaAch.unlocked, true);
    assert.ok(unlockedEvents.includes('defeat_10_goombas'));
    assert.equal(engine.stats.lives, livesBefore10 + 1);
    assert.ok(engine.stats.score >= scoreBefore10 + 1000);

    // 11º Goomba NÃO pode desbloquear novamente nem conceder vida duplicada (zera stompCombo ao pisar no chão antes)
    const livesAfter10 = engine.stats.lives;
    engine.enemies = [];
    engine.marioY = yGround;
    engine.marioVy = 0;
    engine.marioGrounded = true;
    engine.update(16.67);

    const g11 = makeEnemy(9811, 'goomba', 120, yGround);
    g11.vx = 0;
    engine.enemies = [g11];
    engine.marioX = 120;
    engine.marioY = yGround - 18;
    engine.marioVx = 0;
    engine.marioVy = 4;
    engine.marioGrounded = false;
    engine.update(16.67);
    assert.equal(engine.stats.lives, livesAfter10);
    assert.equal(unlockedEvents.filter(id => id === 'defeat_10_goombas').length, 1);

    // Speedrun >= 60s NÃO desbloqueia "clear_under_60s"
    engine.enemies = [];
    engine.stageElapsedMs = 65000;
    engine.marioX = engine.level.flagX;
    engine.marioY = 176;
    engine.update(16.67);
    for (let i = 0; i < 160 && engine.marioState !== 'castle_entered'; i++) {
      engine.update(16.67);
    }
    assert.equal(engine.marioState, 'castle_entered');
    let speedAch = engine.getAchievements().find(a => a.id === 'clear_under_60s')!;
    assert.equal(speedAch.unlocked, false);

    // Speedrun < 60s DESBLOQUEIA "clear_under_60s" e concede +1500 pts e +1 vida
    engine.loadLevel(createWorld1_1(), false, false);
    engine.intermissionTimer = 0;
    engine.enemies = [];
    assert.equal(engine.stageElapsedMs, 0);
    stepEngine(engine, 60, 16.67); // ~1 segundo de fase
    assert.ok(engine.getStageElapsedSeconds() > 0 && engine.getStageElapsedSeconds() < 60);

    const livesBeforeSpeed = engine.stats.lives;
    engine.marioX = engine.level.flagX;
    engine.marioY = 176;
    engine.update(16.67);
    for (let i = 0; i < 160 && engine.marioState !== 'castle_entered'; i++) {
      engine.update(16.67);
    }
    assert.equal(engine.marioState, 'castle_entered');
    speedAch = engine.getAchievements().find(a => a.id === 'clear_under_60s')!;
    assert.equal(speedAch.unlocked, true);
    assert.equal(engine.stats.lives, livesBeforeSpeed + 1);

    // Persistência do AchievementManager com Storage
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    };
    const mgr1 = new AchievementManager(mockStorage);
    const evts = mgr1.recordMetric('goombas_defeated', 10, 123456);
    assert.equal(evts.length, 1);
    assert.equal(evts[0].achievement.id, 'defeat_10_goombas');

    const mgr2 = new AchievementManager(mockStorage);
    const persisted = mgr2.getViews().find(a => a.id === 'defeat_10_goombas')!;
    assert.equal(persisted.unlocked, true);
    assert.equal(persisted.unlockedAt, 123456);
  });

  await test('R1.16.PX.4: Todas as caixas de power-up removidas exceto caixas [!] (exclam_yellow) do Modo Super Mario World', () => {
    const collectNonSmwPowerUpBoxes = (lvl: ReturnType<typeof createWorld1_1>) => {
      const found: { tx: number; ty: number; type: string; content: string }[] = [];
      for (let ty = 0; ty < lvl.height; ty++) {
        for (let tx = 0; tx < lvl.width; tx++) {
          const tile = lvl.tiles[ty]?.[tx];
          if (tile && tile.type !== 'exclam_yellow' && isPowerUpBoxContent(tile.content)) {
            found.push({ tx, ty, type: tile.type, content: tile.content });
          }
        }
      }
      return found;
    };

    const builtInStages = [
      createWorld1_1(),
      createSecretVault(),
      createWorld1_2(),
      createWorld2_2(),
      createWorldGhostHouse(),
      createWorld1_4(),
      createEndlessLevel(111, 5),
      createEndlessLevel(222, 6),
      createEndlessLevel(333, 7),
      createEndlessLevel(444, 8),
    ];
    for (let w = 1; w <= 7; w++) {
      for (let s = 1; s <= 5; s++) {
        builtInStages.push(createSingleplayerLevel(w, s));
      }
    }
    for (const node of SMW_WIKIWORLD_NODES) {
      builtInStages.push(createSmwWikiWorldStage(node.id));
    }

    for (const stage of builtInStages) {
      const invalid = collectNonSmwPowerUpBoxes(stage);
      assert.equal(
        invalid.length,
        0,
        `${stage.id} não deve conter caixas de power-up além de exclam_yellow: ${JSON.stringify(invalid)}`
      );
    }

    // Verifica que caixas [!] do Modo Super Mario World permanecem presentes
    const smwMain = createSmwWikiWorldStage('wiki-1-overworld');
    let smwExclamCount = 0;
    for (let ty = 0; ty < smwMain.height; ty++) {
      for (let tx = 0; tx < smwMain.width; tx++) {
        if (smwMain.tiles[ty]?.[tx]?.type === 'exclam_yellow') smwExclamCount++;
      }
    }
    assert.ok(smwExclamCount >= 2, 'Modo Super Mario World deve manter suas caixas [!]');

    // Importação de fase JSON remove power-up de blocos ? mas preserva exclam_yellow
    const legacyLevel = createBlankCustomLevel('LEGADO', 'overworld', 60);
    legacyLevel.tiles[9][6] = { type: 'question', content: 'mushroom', bumpOffset: 0, bumpVel: 0 };
    legacyLevel.tiles[9][7] = { type: 'brick', content: 'fireflower', bumpOffset: 0, bumpVel: 0 };
    legacyLevel.tiles[9][8] = { type: 'exclam_yellow', content: 'mushroom', bumpOffset: 0, bumpVel: 0 };
    const imported = parseImportedLevelFile(JSON.stringify(legacyLevel));
    assert.equal(imported.tiles[9][6]?.content, 'coin');
    assert.equal(imported.tiles[9][7]?.content, 'none');
    assert.equal(imported.tiles[9][8]?.type, 'exclam_yellow');
    assert.equal(imported.tiles[9][8]?.content, 'mushroom');

    // Debug Placeables e Editor: inclui exclam_yellow e catálogo completo do Editor (R1.08.H1.02)
    assert.ok(GameEngine.DEBUG_PLACEABLES.some(p => p.id === 'exclam_yellow'));
    assert.ok(GameEngine.DEBUG_PLACEABLES.some(p => p.id === 'question_coin'));
  });

  await test('R1.16.GT.4: Poste de pontos só concede pontuação quando o personagem acerta o cursor móvel (fita) no lugar exato', () => {
    // 1. Cálculo direto: só pontua se marioCenterY tocar a posição do cursor (tapeY)
    const calcEngine = createFreshEngine();
    assert.equal(calcEngine.computeGoalGatePoints(56, 178, 16), 0, 'Mario no topo com cursor embaixo não ganha pontos');
    assert.equal(calcEngine.computeGoalGatePoints(184, 48, 16), 0, 'Mario embaixo com cursor no topo não ganha pontos');
    assert.equal(calcEngine.computeGoalGatePoints(110, 110, 16), 30, 'Mario acertando o cursor no meio ganha 30 pontos');
    assert.equal(calcEngine.computeGoalGatePoints(52, 52, 16), 50, 'Mario acertando o cursor no topo ganha 50 pontos');

    // 2. Cruzar o poste no topo quando o cursor está lá embaixo -> passa de fase sem cortar a fita e com 0 pontos
    const highMissEngine = createFreshEngine();
    highMissEngine.enemies = [];
    highMissEngine.goalTapeY = 178;
    highMissEngine.goalTapeDir = -1;
    const scoreBeforeHighMiss = highMissEngine.stats.score;
    const livesBeforeHighMiss = highMissEngine.stats.lives;
    highMissEngine.marioX = highMissEngine.level.flagX;
    highMissEngine.marioY = 48;
    highMissEngine.update(16.67);
    assert.equal(highMissEngine.marioState, 'castle_walk');
    assert.equal(highMissEngine.lastGoalGatePoints, 0);
    assert.equal(highMissEngine.goalPointsWallet, 0);
    assert.equal(highMissEngine.goalTapeCut, false);
    assert.equal(highMissEngine.stats.score, scoreBeforeHighMiss);
    assert.equal(highMissEngine.stats.lives, livesBeforeHighMiss);

    // 3. Cruzar o poste embaixo quando o cursor está no topo -> 0 pontos e fita intacta
    const lowMissEngine = createFreshEngine();
    lowMissEngine.enemies = [];
    lowMissEngine.goalTapeY = 46;
    lowMissEngine.goalTapeDir = 1;
    const scoreBeforeLowMiss = lowMissEngine.stats.score;
    lowMissEngine.marioX = lowMissEngine.level.flagX;
    lowMissEngine.marioY = 176;
    lowMissEngine.update(16.67);
    assert.equal(lowMissEngine.marioState, 'castle_walk');
    assert.equal(lowMissEngine.lastGoalGatePoints, 0);
    assert.equal(lowMissEngine.goalPointsWallet, 0);
    assert.equal(lowMissEngine.goalTapeCut, false);
    assert.equal(lowMissEngine.stats.score, scoreBeforeLowMiss);

    // 4. Cruzar exatamente na altura do cursor no meio (y=109 -> 30 pts) -> corta a fita, soma 30 na carteira e +3000 no placar
    const hitMidEngine = createFreshEngine();
    hitMidEngine.enemies = [];
    hitMidEngine.goalTapeY = 109;
    hitMidEngine.goalTapeDir = 1;
    const scoreBeforeHit = hitMidEngine.stats.score;
    hitMidEngine.marioX = hitMidEngine.level.flagX;
    hitMidEngine.marioY = 102;
    hitMidEngine.update(16.67);
    assert.equal(hitMidEngine.marioState, 'castle_walk');
    assert.equal(hitMidEngine.goalTapeCut, true);
    assert.equal(hitMidEngine.lastGoalGatePoints, 30);
    assert.equal(hitMidEngine.goalPointsWallet, 30);
    assert.equal(hitMidEngine.stats.score, scoreBeforeHit + 3000);
  });

  await test('R1.16.21Z.4: Palácios Switchers Verde, Vermelho, Rosa e Azul só acessíveis via Modo Dev e liberam blocos [!] com power-ups corretos', () => {
    // 1. Não aparecem no mapa comum (SMW_WIKIWORLD_NODES), apenas no registro exclusivo de expansão Dev
    assert.equal(SMW_DEV_ONLY_SWITCH_PALACES.length, 4);
    for (const palace of SMW_DEV_ONLY_SWITCH_PALACES) {
      assert.equal(
        SMW_WIKIWORLD_NODES.some(n => n.id === palace.id),
        false,
        `${palace.id} não pode aparecer no mapa normal antes da expansão`
      );
    }

    // 2. Mapeamento exato de recompensas e ativação de cada interruptor colorido:
    // Verde -> Pena (feather), Vermelho -> Flor de Fogo (fireflower), Rosa -> Laço Femboy (femboy), Azul -> Tanooki (leaf)
    const cases: {
      nodeId: string;
      color: 'green' | 'red' | 'pink' | 'blue';
      exclamTile: 'exclam_green' | 'exclam_red' | 'exclam_pink' | 'exclam_blue';
      switchTile: 'green_switch' | 'red_switch' | 'pink_switch' | 'blue_switch';
      switchPressedTile:
        | 'green_switch_pressed'
        | 'red_switch_pressed'
        | 'pink_switch_pressed'
        | 'blue_switch_pressed';
      expectedItem: 'feather' | 'fireflower' | 'femboy' | 'leaf';
    }[] = [
      {
        nodeId: 'wiki-switch-green',
        color: 'green',
        exclamTile: 'exclam_green',
        switchTile: 'green_switch',
        switchPressedTile: 'green_switch_pressed',
        expectedItem: 'feather',
      },
      {
        nodeId: 'wiki-switch-red',
        color: 'red',
        exclamTile: 'exclam_red',
        switchTile: 'red_switch',
        switchPressedTile: 'red_switch_pressed',
        expectedItem: 'fireflower',
      },
      {
        nodeId: 'wiki-switch-pink',
        color: 'pink',
        exclamTile: 'exclam_pink',
        switchTile: 'pink_switch',
        switchPressedTile: 'pink_switch_pressed',
        expectedItem: 'femboy',
      },
      {
        nodeId: 'wiki-switch-blue',
        color: 'blue',
        exclamTile: 'exclam_blue',
        switchTile: 'blue_switch',
        switchPressedTile: 'blue_switch_pressed',
        expectedItem: 'leaf',
      },
    ];

    for (const c of cases) {
      // a) Bloco [!] bloqueado antes do Switch é intangível; após ativar, fica sólido e gera o item exato
      const testEngine = createFreshEngine();
      testEngine.enemies = [];
      const tx = 5;
      const ty = 9;
      testEngine.level.tiles[ty][tx] = {
        type: c.exclamTile,
        content: c.expectedItem,
        bumpOffset: 0,
        bumpVel: 0,
      };

      testEngine.setSwitchUnlocked(c.color, false);
      testEngine.items = [];
      testEngine.marioX = tx * 16;
      testEngine.marioY = ty * 16 + 14;
      testEngine.marioVy = -5.5;
      testEngine.marioGrounded = false;
      stepEngine(testEngine, 3);
      assert.ok(testEngine.marioY < ty * 16 + 8 || testEngine.items.length === 0);
      assert.equal(testEngine.items.length, 0, `${c.exclamTile} bloqueado não deve gerar item`);

      testEngine.setSwitchUnlocked(c.color, true);
      testEngine.items = [];
      testEngine.marioX = tx * 16;
      testEngine.marioY = ty * 16 + 17;
      testEngine.marioVy = -5.5;
      testEngine.marioGrounded = false;
      stepEngine(testEngine, 3);
      assert.equal(
        testEngine.items[0]?.type,
        c.expectedItem,
        `${c.exclamTile} ativo deve gerar exatamente ${c.expectedItem}`
      );

      // b) Entrar no palácio, pisar no interruptor gigante e concluir ativa a cor correspondente
      const palaceEngine = createFreshEngine();
      const stage = createSmwWikiWorldStage(c.nodeId);
      palaceEngine.startSmwStage(stage, true);
      palaceEngine.intermissionTimer = 0;
      palaceEngine.enemies = [];
      assert.equal(palaceEngine.isSwitchUnlocked(c.color), false);

      let swTx = -1;
      let swTy = -1;
      for (let y = 0; y < palaceEngine.level.height; y++) {
        for (let x = 0; x < palaceEngine.level.width; x++) {
          if (palaceEngine.level.tiles[y]?.[x]?.type === c.switchTile) {
            swTx = x;
            swTy = y;
          }
        }
      }
      assert.ok(swTx > 0 && swTy > 0, `${c.nodeId} deve conter tile ${c.switchTile}`);

      let activatedColor = '';
      palaceEngine.onSmwSwitchActivated = col => {
        activatedColor = col;
      };
      palaceEngine.marioX = swTx * 16;
      palaceEngine.marioY = swTy * 16 - 18;
      palaceEngine.marioVy = 4.0;
      palaceEngine.marioGrounded = false;
      stepEngine(palaceEngine, 3);

      assert.equal(palaceEngine.level.tiles[swTy][swTx]?.type, c.switchPressedTile);
      assert.equal(palaceEngine.isSwitchUnlocked(c.color), true);
      assert.equal(activatedColor, c.color);
      assert.equal(palaceEngine.isStageClear, true);
    }

    // 3. UI do Modo Desenvolvedor expõe "IR ATÉ A FASE ESPECÍFICA" com acesso aos 4 palácios
    const cheatSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CheatMenuModal.tsx'), 'utf8');
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    assert.ok(cheatSrc.includes('IR ATÉ A FASE ESPECÍFICA'));
    assert.ok(cheatSrc.includes('SMW_DEV_ONLY_SWITCH_PALACES'));
    assert.ok(canvasSrc.includes('handleWarpToSpecificStage'));
  });

  await test('R1.16.1RZ.4: Yoshi disponível apenas no Modo Debug e Editor de Fases, e nunca spawna dentro de castelos', () => {
    // 1. Nenhuma fase padrão ou do mapa SMW possui Yoshi spawnado naturalmente
    const builtInStages = [
      createWorld1_1(),
      createWorld1_2(),
      createWorld2_2(),
      createWorldGhostHouse(),
      createWorld1_4(),
      createSmwWikiWorldStage('wiki-1-overworld'),
      createSmwWikiWorldStage('wiki-2-caverna'),
      createSmwWikiWorldStage('wiki-3-agua'),
      createSmwWikiWorldStage('wiki-4-mansao'),
      createSmwWikiWorldStage('wiki-5-castelo'),
    ];
    for (const st of builtInStages) {
      assert.equal(st.yoshis?.length ?? 0, 0, `${st.id} não deve spawnar Yoshi naturalmente`);
    }

    // 2. Modo Debug permite inserir Yoshi fora de castelos, montar, usar língua e absorver dano
    const overworldEngine = createFreshEngine();
    overworldEngine.enemies = [];
    overworldEngine.toggleDebugMode(true);
    const yoshiIdx = GameEngine.DEBUG_PLACEABLES.findIndex(p => p.id === 'yoshi');
    assert.ok(yoshiIdx >= 0, 'Yoshi deve constar em DEBUG_PLACEABLES');
    overworldEngine.debugPlaceIndex = yoshiIdx;

    const placed = overworldEngine.placeDebugItemAt(120, 12 * 16 - 4);
    assert.equal(placed, true);
    assert.equal(overworldEngine.yoshis.length, 1);

    // Montar no Yoshi
    overworldEngine.marioX = 120;
    overworldEngine.marioY = 12 * 16 - 4;
    overworldEngine.update(16.67);
    assert.equal(overworldEngine.marioOnYoshi, true);
    assert.equal(overworldEngine.yoshis.length, 0);

    // Língua do Yoshi come Goomba à frente
    const goomba = makeEnemy(9801, 'goomba', overworldEngine.marioX + 22, overworldEngine.marioY);
    goomba.vx = 0;
    overworldEngine.enemies.push(goomba);
    overworldEngine.controls.run = true;
    stepEngine(overworldEngine, 3);
    overworldEngine.controls.run = false;
    assert.equal(goomba.alive, false, 'Língua do Yoshi deve derrotar inimigo comum à frente');

    // Dano em cima do Yoshi desmonta e preserva vida/power-up do Mario
    overworldEngine.yoshiTongueTimer = 0;
    overworldEngine.yoshiTongueCooldown = 0;
    overworldEngine.marioPower = 'fire';
    overworldEngine.marioY = 13 * 16 - 30;
    overworldEngine.marioVy = 0;
    overworldEngine.marioGrounded = true;
    overworldEngine.marioInvulnerableTimer = 0;
    const hitEnemy = makeEnemy(9802, 'goomba', overworldEngine.marioX + 2, 13 * 16 - 16);
    hitEnemy.vx = 0;
    overworldEngine.enemies.push(hitEnemy);
    overworldEngine.update(16.67);
    assert.equal(overworldEngine.marioOnYoshi, false);
    assert.equal(overworldEngine.marioPower, 'fire');
    assert.equal(overworldEngine.yoshis.length, 1);
    assert.equal(overworldEngine.yoshis[0].state, 'runaway');

    // 3. Editor customizado fora de castelo carrega Yoshi normalmente
    const customOverworld = createBlankCustomLevel('FASE YOSHI', 'overworld', 60);
    customOverworld.yoshis = [{ x: 96, y: 12 * 16 - 4 }];
    const customEngine = createFreshEngine();
    customEngine.loadLevel(customOverworld, false, false, false);
    customEngine.intermissionTimer = 0;
    assert.equal(customEngine.yoshis.length, 1);

    // 4. Castelo bloqueia Yoshi em TODAS as camadas (Debug, Sanitize, Import JSON e loadLevel)
    const castleDebugEngine = createFreshEngine();
    castleDebugEngine.loadLevel(createWorld1_4(), false, false, false);
    castleDebugEngine.intermissionTimer = 0;
    castleDebugEngine.toggleDebugMode(true);
    castleDebugEngine.debugPlaceIndex = yoshiIdx;
    assert.equal(castleDebugEngine.placeDebugItemAt(96, 128), false);
    assert.equal(castleDebugEngine.yoshis.length, 0);
    assert.equal(castleDebugEngine.spawnYoshiAt(96, 128), null);
    assert.equal(castleDebugEngine.yoshis.length, 0);

    const castleCustom = createBlankCustomLevel('CASTELO TESTE', 'castle', 60);
    castleCustom.yoshis = [{ x: 80, y: 160 }];
    const sanitizedCastle = sanitizeCustomLevelEntities(castleCustom);
    assert.equal(sanitizedCastle.truncated, true);
    assert.equal(sanitizedCastle.level.yoshis, undefined);

    const importedCastle = parseImportedLevelFile(JSON.stringify(castleCustom));
    assert.equal(importedCastle.yoshis, undefined);

    castleDebugEngine.loadLevel(castleCustom, false, false, false);
    assert.equal(castleDebugEngine.yoshis.length, 0);
    assert.equal(castleDebugEngine.marioOnYoshi, false);

    // 5. Editor de Fases bloqueia pincel do Yoshi em tema castelo
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    assert.ok(editorSrc.includes("id: 'yoshi_mount'"));
    assert.ok(editorSrc.includes('isCastleStageForYoshi'));
  });

  await test('R1.19.F5.6: Primeiro boss do primeiro castelo de Johannnnes89 devidamente nomeado', () => {
    assert.ok(JOHANNNNES_CASTLE_1_BOSS_NAME.length > 0);
    assert.notEqual(JOHANNNNES_CASTLE_1_BOSS_NAME.toUpperCase(), 'BOWSER');

    // 1. Nó do mapa SMW nomeia explicitamente o chefe do Castelo de Johannnnes89
    const castleNode = SMW_WIKIWORLD_NODES.find(n => n.id === 'wiki-5-castelo');
    assert.ok(castleNode);
    assert.equal(castleNode.title, 'Castelo de Johannnnes89');
    assert.equal(castleNode.bossName, JOHANNNNES_CASTLE_1_BOSS_NAME);
    assert.ok(castleNode.subtitle.includes(JOHANNNNES_CASTLE_1_BOSS_NAME));

    // 2. Fase carregada no motor atribui o nome do chefe à entidade boss no castelo
    const stage = createSmwWikiWorldStage('wiki-5-castelo');
    assert.equal(stage.bossName, JOHANNNNES_CASTLE_1_BOSS_NAME);

    const engine = createFreshEngine();
    engine.startSmwStage(stage, false);
    engine.intermissionTimer = 0;
    const bossEnemy = engine.enemies.find(e => e.type === 'bowser');
    assert.ok(bossEnemy, 'Castelo de Johannnnes89 deve spawnar o chefe');
    assert.equal(bossEnemy.bossName, JOHANNNNES_CASTLE_1_BOSS_NAME);

    // 3. UI do Overworld e diálogo de vitória usam o nome oficial do chefe
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SmwOverworldMap.tsx'), 'utf8');
    const engineSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/engine.ts'), 'utf8');
    assert.ok(mapSrc.includes('JOHANNNNES_CASTLE_1_BOSS_NAME'));
    assert.ok(engineSrc.includes('getBossDisplayName'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.19.F5.6'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.16.1RZ.4'));
  });

  await test('R1.19.SQ.6: Poste de fim de fase refinado estilo SMW 2.5D com pedestal apoiado no chão', () => {
    const engineSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/engine.ts'), 'utf8');
    const spritesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/sprites.ts'), 'utf8');
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');

    // 1. Camada frontal do poste renderizada após o Mario para efeito 2.5D fiel ao SMW
    const renderMarioIdx = engineSrc.indexOf('this.renderMario(ctx);');
    const renderFgIdx = engineSrc.indexOf('this.renderFlagpoleForeground(ctx);');
    assert.ok(renderMarioIdx > 0 && renderFgIdx > renderMarioIdx, 'Pilar frontal deve renderizar após o Mario');
    assert.ok(engineSrc.includes('getGoalFrontPostGroundY'), 'Pilar frontal deve detectar o chão abaixo para não flutuar');

    // 2. Sprites refinados no SpriteAtlas (cúpula metálica com colar dourado, haste segmentada, fita xadrez)
    assert.ok(spritesSrc.includes('Golden collar ring at the base of the dome'));
    assert.ok(spritesSrc.includes('Subtle SMW cylindrical ring seams'));
    assert.ok(spritesSrc.includes('White & gold checkered tape stripe'));

    // 3. Preview do Editor atualizado e registro no histórico de atualizações
    assert.ok(editorSrc.includes('Grounded pedestal base under front pillar'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.19.SQ.6'));

    // 4. Renderização próxima ao poste executa sem erros (inclusive com fita inteira e fita cortada)
    const engine = createFreshEngine();
    engine.loadLevel(createWorld1_1(), false, false, false);
    engine.intermissionTimer = 0;
    engine.marioX = engine.level.flagX - 12;
    engine.camera.snapTo(Math.max(0, engine.level.flagX - 100), engine.level.width * 16);
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 240;
    const ctx = canvas.getContext('2d')!;
    engine.render(ctx);
    engine.goalTapeCut = true;
    engine.render(ctx);
  });

  await test('R1.19.1GX.5: Chaves, Buraco de Chave, Botões Móveis (Azul/Ciano) e carregamento de cascos com Corrida', () => {
    // 1. Carregar casco de Koopa mantendo Corrida pressionado, soltar chutando ou depositar com Baixo
    const shellEngine = createFreshEngine();
    shellEngine.enemies = [];
    shellEngine.items = [];
    stepEngine(shellEngine, 5);
    const yGround = 13 * GameEngine.TILE_SIZE - 16;
    const koopaShell = makeEnemy(9910, 'koopa', shellEngine.marioX + 12, yGround);
    koopaShell.height = 16;
    koopaShell.state = 'shell_idle';
    koopaShell.stateTimer = 300;
    koopaShell.vx = 0;
    shellEngine.enemies.push(koopaShell);

    shellEngine.controls.run = true;
    shellEngine.marioFacing = 'right';
    shellEngine.update(16.67);
    assert.equal(shellEngine.heldShellEnemyId, koopaShell.id, 'Segurar Corrida deve pegar o casco parado');
    assert.equal(shellEngine.isCarryingAnything(), true);

    // Enquanto segura Corrida, o casco acompanha a frente do personagem
    shellEngine.marioX += 16;
    shellEngine.update(16.67);
    assert.equal(shellEngine.heldShellEnemyId, koopaShell.id);
    assert.ok(Math.abs(koopaShell.x - (shellEngine.marioX + 10)) <= 1);

    // Soltar Corrida com Baixo pressionado deposita o casco parado; sem Baixo chuta o casco
    shellEngine.controls.down = true;
    shellEngine.controls.run = false;
    shellEngine.update(16.67);
    assert.equal(shellEngine.heldShellEnemyId, null);
    assert.equal(koopaShell.state, 'shell_idle', 'Soltar com Baixo deve depositar o casco suavemente');

    shellEngine.controls.down = false;
    shellEngine.controls.run = true;
    shellEngine.marioX = koopaShell.x - 10;
    shellEngine.marioY = koopaShell.y;
    shellEngine.update(16.67);
    assert.equal(shellEngine.heldShellEnemyId, koopaShell.id);
    shellEngine.controls.run = false;
    shellEngine.update(16.67);
    assert.equal(shellEngine.heldShellEnemyId, null);
    assert.equal(koopaShell.state, 'shell_moving', 'Soltar Corrida deve chutar o casco');
    assert.ok(Math.abs(koopaShell.vx) > 3);

    // 2. Botão Móvel Azul: pode ser carregado e ao ser pisado transforma moedas em blocos temporários e depois reverte
    const blueEngine = createFreshEngine();
    blueEngine.enemies = [];
    blueEngine.items = [];
    stepEngine(blueEngine, 5);
    const coinTx = 10;
    const coinTy = 10;
    blueEngine.level.tiles[coinTy][coinTx] = null;
    blueEngine.items.push(makeItem(9911, 'coin', coinTx * 16, coinTy * 16));
    const blueSwitch = blueEngine.spawnCarryableObject('p_switch_blue', blueEngine.marioX + 14, yGround)!;

    // Segurar Corrida carrega o botão azul
    blueEngine.controls.run = true;
    blueEngine.marioX = blueSwitch.x - 6;
    blueEngine.marioY = blueSwitch.y;
    blueEngine.update(16.67);
    assert.equal(blueEngine.heldCarryableId, blueSwitch.id, 'Botão Azul deve ser carregável com Corrida');
    blueEngine.controls.down = true;
    blueEngine.controls.run = false;
    blueEngine.update(16.67);
    blueEngine.controls.down = false;

    // Pisar de cima no Botão Azul ativa conversão moedas -> blocos
    stepEngine(blueEngine, 16);
    blueEngine.marioX = blueSwitch.x;
    blueEngine.marioY = blueSwitch.y - 18;
    blueEngine.marioVy = 4.0;
    blueEngine.update(16.67);
    assert.equal(blueSwitch.pressed, true);
    assert.ok(blueEngine.pSwitchBlueTimer > 500);
    const transformedTile = blueEngine.level.tiles[coinTy][coinTx] as { type: string } | null;
    assert.equal(transformedTile?.type, 'brick', 'Moeda deve virar bloco sólido');
    assert.equal(blueEngine.items.filter(i => i.type === 'coin').length, 0);

    // Quando o temporizador zera, o bloco volta a ser moeda coletável
    blueEngine.pSwitchBlueTimer = 1;
    blueEngine.update(16.67);
    assert.equal(blueEngine.pSwitchBlueTimer, 0);
    assert.equal(blueEngine.level.tiles[coinTy][coinTx] as unknown, null, 'Bloco temporário deve sumir após o tempo');
    assert.equal(blueEngine.items.filter(i => i.type === 'coin').length, 1, 'Moeda original deve retornar');

    // 3. Botão Móvel Ciano: transforma inimigos comuns em moedas, mas preserva o boss final do castelo (bowser)
    const cyanEngine = createFreshEngine();
    cyanEngine.enemies = [];
    cyanEngine.items = [];
    stepEngine(cyanEngine, 5);
    const goombaTarget = makeEnemy(9912, 'goomba', 140, yGround);
    goombaTarget.vx = 0;
    const koopaTarget = makeEnemy(9913, 'koopa', 172, yGround - 8);
    koopaTarget.vx = 0;
    const bossTarget = makeEnemy(9914, 'bowser', 210, yGround - 16);
    bossTarget.vx = 0;
    cyanEngine.enemies.push(goombaTarget, koopaTarget, bossTarget);

    const cyanSwitch = cyanEngine.spawnCarryableObject('p_switch_cyan', 96, yGround)!;
    cyanEngine.marioX = cyanSwitch.x;
    cyanEngine.marioY = cyanSwitch.y - 18;
    cyanEngine.marioVy = 4.0;
    cyanEngine.update(16.67);

    assert.equal(cyanSwitch.pressed, true);
    assert.equal(goombaTarget.alive, false, 'Goomba deve ser convertido em moeda pelo botão ciano');
    assert.equal(koopaTarget.alive, false, 'Koopa deve ser convertido em moeda pelo botão ciano');
    assert.equal(bossTarget.alive, true, 'Boss final do castelo NÃO pode ser transformado em moeda');
    assert.equal(cyanEngine.items.filter(i => i.type === 'coin').length, 2);

    // 4. Chave + Buraco de Chave: carregar a chave até o buraco conclui a fase
    const keyEngine = createFreshEngine();
    keyEngine.enemies = [];
    keyEngine.items = [];
    stepEngine(keyEngine, 5);
    const keyObj = keyEngine.spawnCarryableObject('key', keyEngine.marioX + 10, yGround)!;
    const keyholeObj = keyEngine.spawnKeyhole(keyEngine.marioX + 64, yGround);

    keyEngine.controls.run = true;
    keyEngine.marioX = keyObj.x - 4;
    keyEngine.marioY = keyObj.y;
    keyEngine.update(16.67);
    assert.equal(keyEngine.heldCarryableId, keyObj.id, 'Chave deve ser carregada com Corrida');

    keyEngine.marioX = keyholeObj.x - 10;
    keyEngine.marioY = keyholeObj.y;
    keyEngine.update(16.67);
    assert.equal(keyholeObj.activated, true);
    assert.ok(keyEngine.keyholeClearTimer > 0);
    for (let i = 0; i < 48 && !keyEngine.isStageClear; i++) {
      keyEngine.update(16.67);
    }
    assert.equal(keyEngine.isStageClear, true, 'Destravar buraco de chave deve concluir a fase');

    // 5. Debug Mode, Editor de Fases, Sanitização/Importação e Notas de Atualização
    for (const id of ['key', 'keyhole', 'p_switch_blue', 'p_switch_cyan'] as const) {
      assert.ok(
        GameEngine.DEBUG_PLACEABLES.some(p => p.id === id),
        `${id} deve estar disponível em DEBUG_PLACEABLES`
      );
    }
    const debugEngine = createFreshEngine();
    debugEngine.toggleDebugMode(true);
    debugEngine.debugPlaceIndex = GameEngine.DEBUG_PLACEABLES.findIndex(p => p.id === 'p_switch_blue');
    assert.equal(debugEngine.placeDebugItemAt(110, 140), true);
    assert.equal(debugEngine.carryables[0]?.kind, 'p_switch_blue');

    const customPuzzle = createBlankCustomLevel('CHAVE TESTE', 'ghost_house', 60);
    customPuzzle.carryables = [
      { kind: 'key', x: 80, y: 176 },
      { kind: 'p_switch_blue', x: 112, y: 176 },
      { kind: 'p_switch_cyan', x: 144, y: 176 },
    ];
    customPuzzle.keyholes = [{ x: 192, y: 176 }];
    const importedPuzzle = parseImportedLevelFile(JSON.stringify(customPuzzle));
    assert.equal(importedPuzzle.carryables?.length, 3);
    assert.equal(importedPuzzle.keyholes?.length, 1);

    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    assert.ok(editorSrc.includes("id: 'key_item'"));
    assert.ok(editorSrc.includes("id: 'keyhole_goal'"));
    assert.ok(editorSrc.includes("id: 'p_switch_blue'"));
    assert.ok(editorSrc.includes("id: 'p_switch_cyan'"));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.19.1GX.5'));
  });

  await test('R1.19.14C.5: Bonus Stage dos 100 pontos concede power-up escolhido no lugar da vida e preserva ao sair', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    engine.marioPower = 'small';
    engine.reservePowerUp = null;
    engine.goalPointsWallet = 50;
    engine.applyGoalPointsReward(50, engine.level.flagX, 48);
    assert.equal(engine.pendingBonusStage, true);
    engine.startSmwBonusStage();
    assert.equal(engine.isBonusStageActive, true);
    assert.equal(engine.bonusStageBlocks.length, 9);

    const livesStart = engine.stats.lives;

    // 1. Selecionar Cogumelo no 1º bloco -> Small vira Super sem ganhar vida
    const mushroomIdx = GameEngine.BONUS_BLOCK_FACES.indexOf('mushroom');
    assert.ok(mushroomIdx >= 0);
    engine.bonusStageBlocks[0].faceIndex = mushroomIdx;
    assert.equal(engine.resolveBonusStageBlock(engine.bonusStageBlocks[0].tx, engine.bonusStageBlocks[0].ty), true);
    assert.equal(engine.marioPower, 'super');
    assert.equal(engine.stats.lives, livesStart);
    assert.equal(engine.bonusStageLivesWon, 0);

    // 2. Selecionar Flor de Fogo no 2º bloco -> vira Fire e guarda Cogumelo na reserva
    const flowerIdx = GameEngine.BONUS_BLOCK_FACES.indexOf('flower');
    assert.ok(flowerIdx >= 0);
    engine.bonusStageBlocks[1].faceIndex = flowerIdx;
    assert.equal(engine.resolveBonusStageBlock(engine.bonusStageBlocks[1].tx, engine.bonusStageBlocks[1].ty), true);
    assert.equal(engine.marioPower, 'fire');
    assert.equal(engine.reservePowerUp, 'mushroom');

    // 3. Selecionar Pena, Tanooki e Laço Femboy concede cada poder correspondente
    const featherIdx = GameEngine.BONUS_BLOCK_FACES.indexOf('feather');
    const leafIdx = GameEngine.BONUS_BLOCK_FACES.indexOf('leaf');
    const femboyIdx = GameEngine.BONUS_BLOCK_FACES.indexOf('femboy');
    assert.ok(featherIdx >= 0 && leafIdx >= 0 && femboyIdx >= 0);

    engine.bonusStageBlocks[2].faceIndex = featherIdx;
    engine.resolveBonusStageBlock(engine.bonusStageBlocks[2].tx, engine.bonusStageBlocks[2].ty);
    assert.equal(engine.marioPower, 'cape');

    engine.bonusStageBlocks[3].faceIndex = leafIdx;
    engine.resolveBonusStageBlock(engine.bonusStageBlocks[3].tx, engine.bonusStageBlocks[3].ty);
    assert.equal(engine.marioPower, 'tanooki');

    engine.bonusStageBlocks[4].faceIndex = femboyIdx;
    engine.resolveBonusStageBlock(engine.bonusStageBlocks[4].tx, engine.bonusStageBlocks[4].ty);
    assert.equal(engine.marioPower, 'femboy');

    // 4. Completar os blocos restantes alternando entre power-up e 1-UP -> preserva 'femboy' na próxima fase
    for (let i = 5; i < engine.bonusStageBlocks.length; i++) {
      engine.bonusStageBlocks[i].faceIndex = i === 8 ? flowerIdx : 0; // último bloco seleciona Flor de Fogo -> 'fire'
      engine.resolveBonusStageBlock(engine.bonusStageBlocks[i].tx, engine.bonusStageBlocks[i].ty);
    }
    assert.equal(engine.marioPower, 'fire');
    assert.equal(engine.reservePowerUp, 'femboy');
    assert.equal(engine.bonusStageLivesWon, 3);
    assert.equal(engine.stats.lives, livesStart + 3);
    assert.ok(engine.bonusStageFinishDelay > 0);

    // Renderização durante Bonus Stage funciona sem erros para blocos resolvidos e ativos
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 240;
    const ctx = canvas.getContext('2d')!;
    engine.render(ctx);

    // Finaliza Bonus Stage e garante que power-up e reserva continuam equipados na fase seguinte
    stepEngine(engine, engine.bonusStageFinishDelay + 2);
    assert.equal(engine.isBonusStageActive, false);
    assert.equal(engine.level.id, 'world-1-2');
    assert.equal(engine.marioPower, 'fire');
    assert.equal(engine.reservePowerUp, 'femboy');
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.19.14C.5'));
  });

  await test('R1.19.29D.5: Cano secreto de W-1 leva ao subsolo com Chave + Fechadura e abre caminho ao Palácio Amarelo', () => {
    // 1. Progressão no mapa: saída normal de W-1 abre W-2, mas NÃO abre Palácio Amarelo
    const base: SmwBetaProgress = {
      clearedNodeIds: [],
      secretClearedNodeIds: [],
      selectedNodeId: 'wiki-1-overworld',
      selectedIslandId: 'wikiworld',
      storySeen: true,
      yellowSwitchUnlocked: false,
    };
    assert.equal(isSmwNodeUnlocked('wiki-switch-yellow', base), false);

    const onlyNormal: SmwBetaProgress = { ...base, clearedNodeIds: ['wiki-1-overworld'] };
    assert.equal(isSmwNodeUnlocked('wiki-2-caverna', onlyNormal), true);
    assert.equal(isSmwNodeUnlocked('wiki-switch-yellow', onlyNormal), false);

    // 2. Entrar no cano secreto de W-1 (x=33*16) pressionando Baixo teleporta ao subsolo
    const engine = createFreshEngine();
    let completedEvent: { nodeId: string; secretExit?: boolean } | null = null;
    engine.onSmwStageCompleted = (nodeId, meta) => {
      completedEvent = { nodeId, secretExit: meta?.secretExit };
    };
    const w1Stage = createStandardSmwW1Fixture();
    engine.startSmwStage(w1Stage, false);
    engine.intermissionTimer = 0;

    // Posiciona Mario sobre o cano secreto (x=33*16, topo em row 11 => y=176)
    engine.marioX = 33 * 16 + 8;
    engine.marioY = 11 * 16 - 16;
    engine.marioGrounded = true;
    engine.controls.down = true;
    stepEngine(engine, 3);
    assert.equal(engine.marioState, 'pipe_entering');

    // Avança animação de entrada no cano até concluir o warp para o subsolo
    engine.controls.down = false;
    stepEngine(engine, 40);
    assert.equal(engine.level.id, 'smw-wiki-1-secret');
    assert.equal(engine.level.theme, 'underground');
    assert.equal(engine.level.smwNodeId, 'wiki-1-overworld');
    assert.ok(engine.carryables.some(c => c.kind === 'key'), 'Subsolo deve conter uma Chave');
    assert.ok(engine.keyholes.length >= 1, 'Subsolo deve conter um Buraco de Chave');
    assert.ok((engine.level.pipeWarps ?? []).some(pw => pw.toLevel === 'wiki-1-overworld'));

    // 3. Testar também o cano de retorno do subsolo voltando para W-1
    const returnEngine = createFreshEngine();
    returnEngine.startSmwStage(createStandardSmwW1Fixture(), false);
    returnEngine.intermissionTimer = 0;
    returnEngine.marioX = 33 * 16 + 8;
    returnEngine.marioY = 11 * 16 - 16;
    returnEngine.marioGrounded = true;
    returnEngine.controls.down = true;
    stepEngine(returnEngine, 40);
    returnEngine.controls.down = false;
    assert.equal(returnEngine.level.id, 'smw-wiki-1-secret');
    returnEngine.marioX = 28 * 16 + 8;
    returnEngine.marioY = 9 * 16 - 16;
    returnEngine.marioGrounded = true;
    returnEngine.controls.down = true;
    stepEngine(returnEngine, 40);
    returnEngine.controls.down = false;
    assert.equal(returnEngine.level.id, 'smw-wiki-1');
    assert.equal(returnEngine.level.smwNodeId, 'wiki-1-overworld');

    // 4. No subsolo, segurar Corrida pega a Chave e levá-la ao Buraco de Chave conclui com secretExit: true
    engine.enemies = [];
    const keyObj = engine.carryables.find(c => c.kind === 'key')!;
    const keyhole = engine.keyholes[0];
    engine.marioX = keyObj.x;
    engine.marioY = keyObj.y;
    engine.controls.run = true;
    stepEngine(engine, 3);
    assert.equal(engine.heldCarryableId, keyObj.id, 'Segurar Corrida deve pegar a Chave no subsolo');

    engine.marioX = keyhole.x - 4;
    engine.marioY = keyhole.y;
    stepEngine(engine, 3);
    assert.equal(keyhole.activated, true);
    assert.equal(engine.lastClearWasSecretExit, true);

    // Avança animação de fechadura até disparar onSmwStageCompleted
    stepEngine(engine, 50);
    assert.equal(engine.isStageClear, true);
    engine.stats.time = 0;
    stepEngine(engine, 90);
    assert.deepEqual(completedEvent, { nodeId: 'wiki-1-overworld', secretExit: true });

    // 5. Saída secreta libera Palácio Amarelo e preserva em Save/Load Slot
    const secretProgress: SmwBetaProgress = {
      ...base,
      secretClearedNodeIds: ['wiki-1-overworld'],
    };
    assert.equal(isSmwNodeUnlocked('wiki-switch-yellow', secretProgress), true);
    assert.equal(isSmwNodeUnlocked('wiki-2-caverna', secretProgress), false);

    const store = new Map<string, string>();
    const memoryStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    saveSmwToSlot(0, secretProgress, { stageName: 'Subsolo W-1', lives: 5, score: 2500 }, memoryStorage);
    const loadedSlots = loadSmwSaveSlots(memoryStorage);
    assert.ok(loadedSlots[0]);
    const restored = applySmwSlotToProgress(loadedSlots[0]!);
    assert.deepEqual(restored.secretClearedNodeIds, ['wiki-1-overworld']);
    assert.equal(isSmwNodeUnlocked('wiki-switch-yellow', restored), true);
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.19.29D.5'));
  });

  await test('R1.19.1CU.5: Pulo Carpado (Spin Jump) em tecla dedicada quica em Boos/espinhos e desmonta do Yoshi', () => {
    // 1. Mapeamento dedicado em smartTv.ts (KeyC e KeyQ -> spinJump, sem disparar jump/run)
    const keyC = resolveTvRemoteAction({ code: 'KeyC', key: 'c', keyCode: 67 }, { smartTvMode: false });
    const keyQ = resolveTvRemoteAction({ code: 'KeyQ', key: 'q', keyCode: 81 }, { smartTvMode: false });
    assert.ok(keyC.actions.includes('spinJump'));
    assert.equal(keyC.actions.includes('jump'), false);
    assert.equal(keyC.actions.includes('run'), false);
    assert.ok(keyQ.actions.includes('spinJump'));

    // 2. Pulo Carpado no chão ativa isSpinJumping, gira no ar, renderiza em múltiplos power-ups e reseta ao pousar
    const engine = createFreshEngine();
    engine.enemies = [];
    engine.items = [];
    stepEngine(engine, 10);
    assert.equal(engine.marioGrounded, true);
    assert.equal(engine.isSpinJumping, false);

    engine.controls.spinJump = true;
    stepEngine(engine, 2);
    assert.equal(engine.isSpinJumping, true);
    assert.equal(engine.marioGrounded, false);
    assert.ok(engine.marioVy < 0);
    stepEngine(engine, 5);
    assert.ok(engine.spinJumpTimer > 0);

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 240;
    const ctx = canvas.getContext('2d')!;
    for (const power of ['small', 'super', 'fire', 'tanooki', 'femboy', 'cape'] as const) {
      engine.marioPower = power;
      engine.render(ctx);
    }

    engine.controls.spinJump = false;
    for (let i = 0; i < 120 && !engine.marioGrounded; i++) {
      engine.update(16.67);
    }
    assert.equal(engine.marioGrounded, true);
    assert.equal(engine.isSpinJumping, false);

    // 3. Sair do Yoshi com a tecla de Pulo Carpado (tanto no chão quanto no ar)
    for (const startGrounded of [true, false]) {
      const yoshiEngine = createFreshEngine();
      yoshiEngine.enemies = [];
      yoshiEngine.items = [];
      stepEngine(yoshiEngine, 10);
      yoshiEngine.marioOnYoshi = true;
      yoshiEngine.yoshis = [];
      if (!startGrounded) {
        yoshiEngine.marioGrounded = false;
        yoshiEngine.marioY -= 24;
        yoshiEngine.marioVy = 0.5;
      }

      yoshiEngine.controls.spinJump = true;
      stepEngine(yoshiEngine, 2);
      assert.equal(yoshiEngine.marioOnYoshi, false, `Deve desmontar do Yoshi (grounded=${startGrounded})`);
      assert.ok(yoshiEngine.yoshis.length >= 1, 'Yoshi desmontado deve aparecer no cenário');
      assert.equal(yoshiEngine.isSpinJumping, true, 'Desmontar com Pulo Carpado deve entrar em isSpinJumping');
      assert.ok(yoshiEngine.marioVy < 0);
      yoshiEngine.controls.spinJump = false;
    }

    // 4. Lista de inimigos protegidos para quique no Pulo Carpado (fantasmas, espinhosos e futuros espinhos)
    assert.equal(engine.isSpinBounceProtectedEnemy('boo'), true);
    assert.equal(engine.isSpinBounceProtectedEnemy('piranha'), true);
    assert.equal(engine.isSpinBounceProtectedEnemy('dry_bones'), true);
    assert.equal(engine.isSpinBounceProtectedEnemy('bowser'), true);
    assert.equal(engine.isSpinBounceProtectedEnemy('spiny'), true);
    assert.equal(engine.isSpinBounceProtectedEnemy('spike_top'), true);
    assert.equal(engine.isSpinBounceProtectedEnemy('thwomp'), true);
    assert.equal(engine.isSpinBounceProtectedEnemy('goomba'), false);

    // 5. Quicar com Pulo Carpado em Boo, Piranha, Dry Bones e Bowser sem tomar dano
    for (const enemyType of ['boo', 'piranha', 'dry_bones', 'bowser'] as const) {
      const bounceEngine = createFreshEngine();
      bounceEngine.enemies = [];
      bounceEngine.items = [];
      stepEngine(bounceEngine, 10);
      bounceEngine.marioPower = 'super';
      bounceEngine.marioInvulnerableTimer = 0;

      const enemyX = 160;
      const enemyY = 144;
      const enemy = makeEnemy(9800, enemyType, enemyX, enemyY);
      enemy.vx = 0;
      enemy.vy = 0;
      if (enemyType === 'bowser') {
        enemy.width = 28;
        enemy.height = 32;
      } else if (enemyType === 'piranha') {
        enemy.x = enemyX + 8;
        enemy.pipeOriginY = enemyY + 24;
      }
      bounceEngine.enemies.push(enemy);

      bounceEngine.marioX = enemyX + 2;
      bounceEngine.marioY = enemyY - 26;
      bounceEngine.marioVx = 0;
      bounceEngine.marioVy = 2.5;
      bounceEngine.marioGrounded = false;
      bounceEngine.isSpinJumping = true;
      bounceEngine.controls.spinJump = true;

      stepEngine(bounceEngine, 4);
      assert.equal(bounceEngine.marioPower, 'super', `Não deve sofrer dano ao quicar com Pulo Carpado em ${enemyType}`);
      assert.equal(bounceEngine.isSpinJumping, true, `Deve manter Pulo Carpado após quicar em ${enemyType}`);
      assert.ok(bounceEngine.marioVy < 0, `Deve quicar para cima sobre ${enemyType}`);
    }

    // 6. Pulo normal (sem carpado) sobre Boo continua causando dano
    const dmgEngine = createFreshEngine();
    dmgEngine.enemies = [];
    dmgEngine.items = [];
    stepEngine(dmgEngine, 10);
    dmgEngine.marioPower = 'super';
    dmgEngine.marioInvulnerableTimer = 0;
    const booDmg = makeEnemy(9810, 'boo', 160, 144);
    booDmg.vx = 0;
    booDmg.vy = 0;
    dmgEngine.enemies.push(booDmg);
    dmgEngine.marioX = 162;
    dmgEngine.marioY = 118;
    dmgEngine.marioVx = 0;
    dmgEngine.marioVy = 2.5;
    dmgEngine.marioGrounded = false;
    dmgEngine.isSpinJumping = false;
    stepEngine(dmgEngine, 4);
    assert.equal(dmgEngine.marioPower, 'small', 'Pular normalmente sobre Boo sem Pulo Carpado deve causar dano');

    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.19.1CU.5'));
  });

  await test('R1.19.KH.6: Animação de fim de fase na fechadura segue estilo SMW sem flash claro', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    engine.items = [];
    stepEngine(engine, 5);

    const yGround = 12 * GameEngine.TILE_SIZE;
    const keyObj = engine.spawnCarryableObject('key', engine.marioX + 12, yGround)!;
    const keyhole = engine.spawnKeyhole(engine.marioX + 64, yGround);
    engine.controls.run = true;
    engine.marioX = keyObj.x;
    engine.marioY = keyObj.y;
    stepEngine(engine, 2);
    assert.equal(engine.heldCarryableId, keyObj.id);

    engine.marioX = keyhole.x - 4;
    engine.marioY = keyhole.y;
    stepEngine(engine, 2);
    assert.equal(keyhole.activated, true);
    assert.equal(engine.keyholeTransitionActive, true);
    assert.ok(engine.keyholeClearTimer > 0);
    assert.ok(engine.keyholeTotalTimer > 0);

    const canvas = document.createElement('canvas');
    canvas.width = GameEngine.NES_WIDTH;
    canvas.height = GameEngine.NES_HEIGHT;
    const ctx = canvas.getContext('2d')!;

    // Espiona chamadas Canvas2D para validar a abertura em fechadura ('evenodd') e o blackout sólido final
    let evenOddCount = 0;
    let blackFullScreenFill = false;
    const origFill = ctx.fill;
    const origFillRect = ctx.fillRect;
    ctx.fill = ((...args: unknown[]) => {
      if (args[0] === 'evenodd') evenOddCount++;
      return (origFill as (...a: unknown[]) => void).apply(ctx, args);
    }) as typeof ctx.fill;
    ctx.fillRect = ((x: number, y: number, w: number, h: number) => {
      if (ctx.fillStyle === '#000000' && x === 0 && y === 0 && w === GameEngine.NES_WIDTH && h === GameEngine.NES_HEIGHT) {
        blackFullScreenFill = true;
      }
      return origFillRect.call(ctx, x, y, w, h);
    }) as typeof ctx.fillRect;

    try {
      // Fase 1 (encaixe da chave) e Fase 2 (abertura em formato de fechadura fechando): usa 'evenodd'
      stepEngine(engine, 16);
      engine.render(ctx);
      assert.equal(engine.keyholeTransitionActive, true);
      assert.ok(evenOddCount >= 1, 'Deve desenhar a máscara de fechadura com fill("evenodd")');

      // Após finishStage (~frame 45), keyholeTransitionActive permanece ativo e smwCastleIrisProgress nunca é usado
      stepEngine(engine, 30);
      assert.equal(engine.isStageClear, true);
      assert.equal(engine.keyholeTransitionActive, true);
      assert.equal(engine.smwCastleIrisProgress, 0);

      // Após fechar completamente (>= frame 78), a tela inteira recebe blackout sólido preto sem flash claro
      stepEngine(engine, 32);
      assert.ok(engine.keyholeTotalTimer >= 78);
      engine.render(ctx);
      assert.equal(blackFullScreenFill, true, 'Deve manter preenchimento sólido preto ao concluir o fechamento');
    } finally {
      ctx.fill = origFill;
      ctx.fillRect = origFillRect;
    }

    // Concluir / avançar limpa os flags de transição da fechadura
    engine.advanceToNextLevel();
    assert.equal(engine.keyholeTransitionActive, false);
    assert.equal(engine.keyholeTotalTimer, 0);
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.19.KH.6'));
  });

  await test('Screen shake ao atingir bloco de tijolo (pequeno, moeda e quebra) e quando boss pisa no chão', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    engine.items = [];
    stepEngine(engine, 5);

    const tx = 6;
    const ty = 10;
    engine.level.tiles[ty][tx] = {
      type: 'brick',
      content: 'none',
      bumpOffset: 0,
      bumpVel: 0,
    };

    // 1. Small Mario bate no tijolo por baixo -> dispara screen shake
    engine.marioPower = 'small';
    engine.marioX = tx * GameEngine.TILE_SIZE + 2;
    engine.marioY = (ty + 1) * GameEngine.TILE_SIZE + 1;
    engine.marioVx = 0;
    engine.marioVy = -5;
    engine.marioGrounded = false;
    engine.screenShakeTimer = 0;
    engine.screenShakeIntensity = 0;
    engine.update(16.67);
    assert.ok(engine.screenShakeTimer > 0, 'Bater no tijolo pequeno deve ativar screen shake');
    assert.ok(engine.screenShakeIntensity >= 2.0);
    assert.ok(engine.level.tiles[ty][tx], 'Small Mario não deve quebrar o tijolo');

    // Aguarda bump do bloco zerar e shake decair
    stepEngine(engine, 16);
    assert.equal(engine.screenShakeTimer, 0);

    // 2. Tijolo com moeda -> dispara screen shake ao ser atingido
    engine.level.tiles[ty][tx] = {
      type: 'brick',
      content: 'none',
      coinsLeft: 2,
      bumpOffset: 0,
      bumpVel: 0,
    };
    engine.marioX = tx * GameEngine.TILE_SIZE + 2;
    engine.marioY = (ty + 1) * GameEngine.TILE_SIZE + 1;
    engine.marioVy = -5;
    engine.marioGrounded = false;
    engine.screenShakeTimer = 0;
    engine.screenShakeIntensity = 0;
    engine.update(16.67);
    assert.ok(engine.screenShakeTimer > 0, 'Tijolo com moeda deve ativar screen shake');
    stepEngine(engine, 16);

    // 3. Super Mario quebra tijolo -> dispara screen shake mais forte
    engine.level.tiles[ty][tx] = {
      type: 'brick',
      content: 'none',
      bumpOffset: 0,
      bumpVel: 0,
    };
    engine.marioPower = 'super';
    engine.marioX = tx * GameEngine.TILE_SIZE + 2;
    engine.marioY = (ty + 1) * GameEngine.TILE_SIZE + 1;
    engine.marioVy = -5;
    engine.marioGrounded = false;
    engine.screenShakeTimer = 0;
    engine.screenShakeIntensity = 0;
    engine.update(16.67);
    assert.equal(engine.level.tiles[ty][tx], null, 'Super Mario deve quebrar o tijolo');
    assert.ok(engine.screenShakeTimer > 0);
    assert.ok(engine.screenShakeIntensity >= 3.0);

    // 4. Boss (Bowser / Johannnnes89): parado no chão não treme a tela, mas ao cair de um salto (stomp) treme
    const bossEngine = createFreshEngine();
    bossEngine.items = [];
    stepEngine(bossEngine, 5);
    const bossX = 160;
    const floorY = 13 * GameEngine.TILE_SIZE;
    const boss = makeEnemy(9950, 'bowser', bossX, floorY - 32);
    boss.originX = bossX;
    boss.width = 28;
    boss.height = 32;
    boss.vx = 0;
    boss.vy = 0;
    boss.fireTimer = 9999;
    boss.stateTimer = 1;
    bossEngine.enemies = [boss];
    bossEngine.screenShakeTimer = 0;
    bossEngine.screenShakeIntensity = 0;

    // Parado no chão -> sem screen shake espúrio
    bossEngine.update(16.67);
    assert.equal(bossEngine.screenShakeTimer, 0, 'Boss parado no chão não deve gerar screen shake');

    // Boss caindo de um salto sobre o chão -> impacto gera screen shake forte
    boss.y = floorY - 32 - 3;
    boss.vy = 4.5;
    bossEngine.update(16.67);
    assert.equal(boss.vy, 0);
    assert.ok(bossEngine.screenShakeTimer > 0, 'Pouso/pisão do boss no chão deve ativar screen shake');
    assert.ok(bossEngine.screenShakeIntensity >= 3.5);
  });

  await test('R1.19.BS.6: Finalização suave no Bonus Stage (pouso no chão, timeout, íris, mapa SMW e espera multiplayer)', () => {
    // 1. Bater o 9º bloco no ar faz Mario pousar suavemente, anima íris-out e bloqueia cliques extras
    const engine = createFreshEngine();
    engine.enemies = [];
    engine.startSmwBonusStage();
    assert.equal(engine.isBonusStageActive, true);

    for (let i = 0; i < 8; i++) {
      const b = engine.bonusStageBlocks[i];
      b.faceIndex = 0;
      assert.equal(engine.resolveBonusStageBlock(b.tx, b.ty), true);
    }

    // Posiciona Mario no ar longe do chão antes do 9º bloco (sobre área aberta sem bloco abaixo)
    const lastBlock = engine.bonusStageBlocks[8];
    lastBlock.faceIndex = 0;
    engine.marioX = 24;
    engine.marioY = 110;
    engine.marioVy = -2.0;
    engine.marioGrounded = false;
    assert.equal(engine.resolveBonusStageBlock(lastBlock.tx, lastBlock.ty), true);
    assert.ok(engine.bonusStageFinishDelay > 0);

    // Tentativa tardia de resolver bloco durante bonusStageFinishDelay deve ser ignorada
    assert.equal(engine.resolveBonusStageBlock(lastBlock.tx, lastBlock.ty), false);

    // Durante o delay, Mario deve cair suavemente até o chão e a íris deve fechar nos frames finais
    stepEngine(engine, 40);
    assert.equal(engine.isBonusStageActive, true);
    assert.equal(engine.marioGrounded, true, 'Mario deve pousar durante a finalização do Bonus Stage');
    assert.equal(engine.marioState, 'idle');

    // Render durante finalização com íris não gera erros
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 240;
    const ctx = canvas.getContext('2d')!;
    stepEngine(engine, 30);
    assert.ok(engine.bonusStageIrisProgress > 0, 'Íris circular deve fechar ao fim do Bonus Stage');
    engine.render(ctx);

    // Concluir restante do delay avança para 1-2 e zera estado do Bonus Stage
    stepEngine(engine, engine.bonusStageFinishDelay + 2);
    assert.equal(engine.isBonusStageActive, false);
    assert.equal(engine.bonusStageIrisProgress, 0);
    assert.equal(engine.level.id, 'world-1-2');

    // 2. Timeout do Bonus Stage inicia sequência de finalização em vez de cortar abruptamente
    const timeoutEngine = createFreshEngine();
    timeoutEngine.enemies = [];
    timeoutEngine.startSmwBonusStage();
    timeoutEngine.bonusStageTimeFrames = 2;
    stepEngine(timeoutEngine, 3);
    assert.equal(timeoutEngine.isBonusStageActive, true, 'Timeout deve entrar no delay de finalização antes de sair');
    assert.ok(timeoutEngine.bonusStageFinishDelay > 0);
    stepEngine(timeoutEngine, timeoutEngine.bonusStageFinishDelay + 2);
    assert.equal(timeoutEngine.isBonusStageActive, false);
    assert.equal(timeoutEngine.level.id, 'world-1-2');

    // 3. No modo Mapa SMW, concluir Bonus Stage dispara onSmwStageCompleted e restartGame dentro do Bonus reinicia a fase SMW
    const smwEngine = createFreshEngine();
    smwEngine.startSmwStage(createSmwWikiWorldStage('wiki-1-overworld'), true);
    smwEngine.intermissionTimer = 0;
    smwEngine.startSmwBonusStage();
    smwEngine.restartGame();
    assert.equal(smwEngine.isBonusStageActive, false);
    assert.equal(smwEngine.gameMode, 'smw_world_map');
    assert.equal(smwEngine.level.smwNodeId, 'wiki-1-overworld');

    let completedNode: string | null = null;
    smwEngine.intermissionTimer = 0;
    smwEngine.onSmwStageCompleted = (nodeId) => {
      completedNode = nodeId;
    };
    smwEngine.startSmwBonusStage();
    smwEngine.bonusStageTimeFrames = 1;
    stepEngine(smwEngine, 2);
    stepEngine(smwEngine, smwEngine.bonusStageFinishDelay + 2);
    assert.equal(completedNode, 'wiki-1-overworld');
    assert.equal(smwEngine.isBonusStageActive, false);
    assert.equal(smwEngine.bonusStageIrisProgress, 0);

    // 4. Multiplayer: se colega ainda está jogando a fase, entra em espera segura com blackout e isStageClear=true
    const mpEngine = createFreshEngine();
    mpEngine.isMultiplayerConnected = true;
    mpEngine.isMultiplayerFirebase = true;
    mpEngine.isMultiplayerHost = true;
    mpEngine.remotePlayers.set('p2', {
      id: 'p2',
      name: 'Luigi',
      character: 'mario',
      x: 120,
      y: 176,
      vx: 0,
      vy: 0,
      power: 'small',
      state: 'running',
      facing: 'right',
      animFrame: 0,
      score: 0,
      coins: 0,
      lives: 3,
      levelId: 'world-1-1',
      stageCleared: false,
      lastUpdated: Date.now(),
    });
    mpEngine.startSmwBonusStage();
    mpEngine.finishSmwBonusStage();
    assert.equal(mpEngine.isBonusStageActive, false);
    assert.equal(mpEngine.isStageClear, true);
    assert.equal(mpEngine.marioState, 'castle_entered');
    assert.equal(mpEngine.waitingForPlayersFinish, true);
    assert.equal(mpEngine.bonusStageIrisProgress, 1);

    // Colega conclui a fase -> countdown avança e muda para world-1-2 limpando o blackout
    mpEngine.remotePlayers.get('p2')!.stageCleared = true;
    stepEngine(mpEngine, 120);
    assert.equal(mpEngine.level.id, 'world-1-2');
    assert.equal(mpEngine.waitingForPlayersFinish, false);
    assert.equal(mpEngine.bonusStageIrisProgress, 0);
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.19.BS.6'));
  });

  await test('R1.19.BM.6: Música de Bonus Stage aplicada no Bonus Stage e nos Palácios de Botão com fundo de fase bônus', () => {
    const engine = createFreshEngine();

    // 1. Bonus Stage ativa trilha 'bonus' e fundo '#0c1230' com useBonusBackdrop
    engine.startSmwBonusStage();
    assert.equal(SoundEngine.get().getStatus().currentTrack, 'bonus');
    assert.equal(engine.level.bgColor, '#0c1230');
    assert.equal(engine.level.useBonusBackdrop, true);

    // 2. Todos os Palácios de Botão (Amarelo, Verde, Vermelho, Rosa, Azul) usam música 'bonus' e fundo da sala bônus
    const palaceIds = [
      'wiki-switch-yellow',
      'wiki-switch-green',
      'wiki-switch-red',
      'wiki-switch-pink',
      'wiki-switch-blue',
    ];
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 240;
    const ctx = canvas.getContext('2d')!;

    for (const palaceId of palaceIds) {
      const palaceEngine = createFreshEngine();
      const palaceStage = createSmwWikiWorldStage(palaceId);
      palaceEngine.startSmwStage(palaceStage, true);
      palaceEngine.intermissionTimer = 0;

      assert.equal(palaceEngine.level.musicTrack, 'bonus', `${palaceId} deve definir musicTrack='bonus'`);
      assert.equal(palaceEngine.level.useBonusBackdrop, true, `${palaceId} deve usar useBonusBackdrop=true`);
      assert.equal(palaceEngine.level.bgColor, '#0c1230', `${palaceId} deve usar cor de fundo #0c1230 da fase bônus`);
      assert.equal(SoundEngine.get().getStatus().currentTrack, 'bonus', `${palaceId} deve tocar trilha 'bonus'`);

      // Renderizar o Palácio garante uso do renderBonusBackdrop sem erros
      palaceEngine.render(ctx);

      // Após Starman expirar no Palácio, a música deve voltar para 'bonus' (e não underground)
      palaceEngine.marioStarTimer = 1;
      palaceEngine.update(16.67);
      assert.equal(SoundEngine.get().getStatus().currentTrack, 'bonus', `${palaceId} deve restaurar trilha 'bonus' após Starman`);
    }

    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.19.BM.6'));
  });

  await test('R1.19.ML.6: Bloqueio de troca de modo e Editor de Fases após iniciar partida (com exceções para Dev e Editor)', () => {
    // 1. Antes de iniciar (!hasStarted), é permitido escolher modo e abrir Editor de Fases
    const beforeStart = {
      hasStarted: false,
      isDeveloperMode: false,
      isUsingEditor: false,
    };
    assert.equal(isModeAndEditorLocked(beforeStart), false);
    assert.equal(canSwitchGameMode(beforeStart), true);
    assert.equal(canOpenLevelEditor(beforeStart), true);
    assert.equal(canExitToMainMenu(beforeStart), true);

    // 2. Após iniciar partida (Normal, World ou 7 Fases) sem Modo Dev e sem Editor, troca de modo e Editor ficam bloqueados
    const activeMatch = {
      hasStarted: true,
      isDeveloperMode: false,
      isUsingEditor: false,
    };
    assert.equal(isModeAndEditorLocked(activeMatch), true);
    assert.equal(canSwitchGameMode(activeMatch), false);
    assert.equal(canOpenLevelEditor(activeMatch), false);
    assert.equal(canExitToMainMenu(activeMatch), false);

    // 3. Exceção: Modo Desenvolvedor ativo libera troca de modo, retorno ao menu e Editor de Fases
    const devMatch = {
      hasStarted: true,
      isDeveloperMode: true,
      isUsingEditor: false,
    };
    assert.equal(isModeAndEditorLocked(devMatch), false);
    assert.equal(canSwitchGameMode(devMatch), true);
    assert.equal(canOpenLevelEditor(devMatch), true);
    assert.equal(canExitToMainMenu(devMatch), true);

    // 4. Exceção: Usuário utilizando/testando o Editor de Fases mantém acesso ao Editor e troca de modo
    const editorMatch = {
      hasStarted: true,
      isDeveloperMode: false,
      isUsingEditor: true,
    };
    assert.equal(isModeAndEditorLocked(editorMatch), false);
    assert.equal(canSwitchGameMode(editorMatch), true);
    assert.equal(canOpenLevelEditor(editorMatch), true);
    assert.equal(canExitToMainMenu(editorMatch), true);

    // 5. Após vitória na campanha 7 Mundos, botão Menu Inicial é liberado na tela de vitória sem liberar troca no Pause/Editor
    assert.equal(
      canExitToMainMenu({
        hasStarted: true,
        isDeveloperMode: false,
        isUsingEditor: false,
        isCampaignVictory: true,
      }),
      true
    );

    // 6. Garantir integração nos componentes UI (GameCanvas, SettingsModal, SmwOverworldMap) e UpdatesModal
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SmwOverworldMap.tsx'), 'utf8');

    assert.ok(canvasSrc.includes('canOpenLevelEditor(getModePolicyInput())'));
    assert.ok(canvasSrc.includes('canSwitchGameMode(getModePolicyInput())'));
    assert.ok(canvasSrc.includes('canExitToMainMenu(getModePolicyInput())'));
    assert.ok(canvasSrc.includes('isModeAndEditorLocked={isModeAndEditorLocked}'));
    assert.ok(canvasSrc.includes('isReturnToMenuLocked={isModeAndEditorLocked}'));
    assert.ok(settingsSrc.includes('disabled={isModeAndEditorLocked}'));
    assert.ok(mapSrc.includes('disabled={isReturnToMenuLocked}'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.19.ML.6'));
  });

  await test('R1.19.SB.6: Botão Select usa Power-Up da carteira e sai apenas de fases já passadas no Modo World', () => {
    // 1. Teclas V e Tab mapeiam para a ação 'select'
    const keyV = resolveTvRemoteAction({ code: 'KeyV', key: 'v' }, { smartTvMode: false });
    assert.equal(keyV.isSelect, true);
    assert.ok(keyV.actions.includes('select'));

    const keyTab = resolveTvRemoteAction({ code: 'Tab', key: 'Tab' }, { smartTvMode: false });
    assert.equal(keyTab.isSelect, true);
    assert.ok(keyTab.actions.includes('select'));

    // 2. Pressionar Select durante o jogo solta o Power-Up armazenado na Carteira (Reserve Box)
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 10);
    engine.marioPower = 'fire';
    engine.reservePowerUp = 'feather';
    engine.stats.reservePowerUp = 'feather';

    engine.controls.select = true;
    engine.update(16.67);
    assert.equal(engine.reservePowerUp, null);
    assert.equal(engine.stats.reservePowerUp, null);
    const released = engine.items.find(it => it.fromReserveBox && it.type === 'feather');
    assert.ok(released, 'Select deve soltar o Power-Up armazenado na carteira');

    // Segurar Select não solta repetidamente se outro item entrar até soltar e apertar de novo
    engine.reservePowerUp = 'mushroom';
    engine.stats.reservePowerUp = 'mushroom';
    engine.update(16.67);
    assert.equal(engine.reservePowerUp, 'mushroom');
    engine.controls.select = false;
    engine.update(16.67);
    engine.controls.select = true;
    engine.update(16.67);
    assert.equal(engine.reservePowerUp, null);

    // 3. No Modo World, Select permite sair apenas de fases já passadas (normal ou saída secreta)
    const freshProgress = loadSmwBetaProgress();
    assert.equal(isSmwNodeCleared('wiki-1-overworld', freshProgress), false);
    assert.equal(
      canExitSmwStageWithSelect({
        isSmwModeActive: true,
        activeNodeId: 'wiki-1-overworld',
        progress: freshProgress,
      }),
      false
    );

    const normalCleared: SmwBetaProgress = {
      ...freshProgress,
      clearedNodeIds: ['wiki-1-overworld'],
    };
    assert.equal(isSmwNodeCleared('wiki-1-overworld', normalCleared), true);
    assert.equal(
      canExitSmwStageWithSelect({
        isSmwModeActive: true,
        activeNodeId: 'wiki-1-overworld',
        progress: normalCleared,
      }),
      true
    );
    assert.equal(
      canExitSmwStageWithSelect({
        isSmwModeActive: true,
        activeNodeId: 'wiki-2-caverna',
        progress: normalCleared,
      }),
      false
    );
    assert.equal(
      canExitSmwStageWithSelect({
        isSmwModeActive: false,
        activeNodeId: 'wiki-1-overworld',
        progress: normalCleared,
      }),
      false
    );

    const secretCleared: SmwBetaProgress = {
      ...freshProgress,
      secretClearedNodeIds: ['wiki-1-overworld'],
    };
    assert.equal(
      canExitSmwStageWithSelect({
        isSmwModeActive: true,
        activeNodeId: 'wiki-1-overworld',
        progress: secretCleared,
      }),
      true
    );

    // 4. Verificação de UI nos componentes (TouchControls, GameCanvas e UpdatesModal)
    const touchSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TouchControls.tsx'), 'utf8');
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    assert.ok(touchSrc.includes('aria-label="Botão Select"'));
    assert.ok(touchSrc.includes('onSelectAction'));
    assert.ok(canvasSrc.includes('handleSelectAction'));
    assert.ok(canvasSrc.includes('canExitSmwStageWithSelect'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.19.SB.6'));
  });

  await test('Comercial pré-jogo WazzimaGiygg (WikiMaker): 15 segundos de espera e botão Pular comercial', () => {
    assert.equal(COMMERCIAL_SKIP_DELAY_SECONDS, 15);
    assert.ok(WAZZIMAGIYGG_COMMERCIALS.length >= 1);

    const primary = getPrimaryWazzimaCommercial();
    assert.equal(primary.ecosystem, 'WazzimaGiygg');
    assert.equal(primary.siteUrl, 'https://wikimaker.wazzimagiygg.com/');
    assert.equal(primary.durationSeconds, 15);
    assert.equal(primary.skipDelaySeconds, 15);

    // Antes dos 15s não permite pular; após 15s libera o botão Pular comercial
    assert.equal(canSkipCommercial(0), false);
    assert.equal(canSkipCommercial(14.9), false);
    assert.equal(canSkipCommercial(15), true);
    assert.equal(getCommercialRemainingSeconds(0), 15);
    assert.equal(getCommercialRemainingSeconds(10.2), 5);
    assert.equal(getCommercialRemainingSeconds(15), 0);

    // Cenas do comercial progridem corretamente ao longo dos 15 segundos
    assert.equal(getActiveCommercialScene(primary, 1).id, 'wikimaker-intro');
    assert.equal(getActiveCommercialScene(primary, 6).id, 'wikimaker-editor');
    assert.equal(getActiveCommercialScene(primary, 12).id, 'wikimaker-cta');

    // Verificação de integração na UI do comercial e GameCanvas
    const adOverlaySrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/WazzimaCommercialOverlay.tsx'),
      'utf8'
    );
    const canvasSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'),
      'utf8'
    );
    assert.ok(adOverlaySrc.includes('Pular comercial'));
    assert.ok(adOverlaySrc.includes('commercial.siteUrl'));
    assert.ok(canvasSrc.includes('WazzimaCommercialOverlay'));
    assert.ok(canvasSrc.includes('isCommercialOpen'));
  });

  await test('Comercial Dossiê Wikipédia (averdade), áudio de fundo, narração e suspensão do som do jogo', () => {
    assert.ok(WAZZIMAGIYGG_COMMERCIALS.length >= 2);

    const dossier = getDossierWazzimaCommercial();
    assert.equal(dossier.id, 'wazzimagiygg-averdade-02');
    assert.equal(dossier.ecosystem, 'WazzimaGiygg');
    assert.equal(dossier.siteUrl, 'https://wazzimagiygg.com/averdade/');
    assert.equal(dossier.audioTheme, 'investigative');
    assert.equal(dossier.durationSeconds, 15);
    assert.equal(dossier.skipDelaySeconds, 15);
    assert.equal(dossier.scenes.length, 3);

    // Todas as cenas possuem narração falada (spokenText) sincronizada
    for (const scene of dossier.scenes) {
      assert.ok(scene.spokenText.trim().length >= 20);
    }
    assert.equal(getActiveCommercialScene(dossier, 1).id, 'averdade-intro');
    assert.equal(getActiveCommercialScene(dossier, 6).id, 'averdade-evidencias');
    assert.equal(getActiveCommercialScene(dossier, 12).id, 'averdade-cta');

    // Rotação alterna entre WikiMaker e Dossiê A Verdade
    assert.equal(getNextCommercialInRotation(null).id, 'wazzimagiygg-wikimaker-01');
    assert.equal(
      getNextCommercialInRotation('wazzimagiygg-wikimaker-01').id,
      'wazzimagiygg-averdade-02'
    );
    assert.equal(
      getNextCommercialInRotation('wazzimagiygg-averdade-02').id,
      'wazzimagiygg-wikimaker-01'
    );
    assert.equal(getCommercialById('wazzimagiygg-averdade-02').id, 'wazzimagiygg-averdade-02');

    // SoundEngine suspende som e música do jogo durante o comercial e restaura ao encerrar
    const sound = SoundEngine.get();
    sound.setCommercialSuspended(true);
    assert.equal(sound.isCommercialSuspended(), true);
    assert.equal(sound.getStatus().commercialSuspended, true);

    sound.playMusic('overworld');
    assert.equal(sound.isCommercialSuspended(), true);
    assert.equal(sound.getStatus().currentTrack, 'overworld');

    sound.setCommercialSuspended(false);
    assert.equal(sound.isCommercialSuspended(), false);
    assert.equal(sound.getStatus().commercialSuspended, false);
    sound.stopMusic();

    // Verificação de integração na UI: som de fundo, fala de texto e suspensão no GameCanvas
    const adOverlaySrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/WazzimaCommercialOverlay.tsx'),
      'utf8'
    );
    const canvasSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'),
      'utf8'
    );
    assert.ok(adOverlaySrc.includes('SpeechSynthesisUtterance'));
    assert.ok(adOverlaySrc.includes('playUnderscoreSlice'));
    assert.ok(adOverlaySrc.includes('Som do jogo suspenso durante o comercial'));
    assert.ok(canvasSrc.includes('setCommercialSuspended(isCommercialOpen)'));
    assert.ok(canvasSrc.includes('getNextCommercialInRotation'));
  });

  await test('Trilha sonora pós-comercial, Game Over sem loop de som e opção Tela Inicial no Game Over', () => {
    const sound = SoundEngine.get();
    sound.setCommercialSuspended(false);
    sound.stopMusic();

    // 1. Antes de iniciar partida (após comercial), trilha de fase não dispara na tela inicial
    const menuEngine = new GameEngine();
    assert.equal(menuEngine.isGameStarted, false);
    assert.equal(sound.getStatus().currentTrack, 'none');

    // Ao iniciar partida, trilha da fase inicia normalmente
    menuEngine.restartGame();
    assert.equal(menuEngine.isGameStarted, true);
    assert.equal(sound.getStatus().currentTrack, 'overworld');

    // 2. No Game Over, playGameOver() dispara apenas 1 vez (nunca em loop 60fps)
    let gameOverCalls = 0;
    const origPlayGameOver = sound.playGameOver.bind(sound);
    sound.playGameOver = () => {
      gameOverCalls++;
      origPlayGameOver();
    };
    try {
      menuEngine.intermissionTimer = 0;
      menuEngine.stats.lives = 1;
      menuEngine.marioState = 'dead';
      menuEngine.marioDeathTimer = 136;
      stepEngine(menuEngine, 15);
      assert.equal(menuEngine.isGameOver, true);
      assert.equal(sound.getStatus().currentTrack, 'none');
      assert.equal(gameOverCalls, 1, 'playGameOver deve ser chamado exatamente 1 vez ao perder a última vida');
    } finally {
      sound.playGameOver = origPlayGameOver;
      sound.stopMusic();
    }

    // 3. Política permite sair para Tela Inicial durante Game Over mantendo bloqueio durante partida ativa
    assert.equal(
      canExitToMainMenu({
        hasStarted: true,
        isDeveloperMode: false,
        isUsingEditor: false,
        isGameOver: false,
      }),
      false
    );
    assert.equal(
      canExitToMainMenu({
        hasStarted: true,
        isDeveloperMode: false,
        isUsingEditor: false,
        isGameOver: true,
      }),
      true
    );

    const canvasSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'),
      'utf8'
    );
    const gameOverIdx = canvasSrc.indexOf('Solo Game Over Overlay');
    const victoryIdx = canvasSrc.indexOf('Final Campaign Victory Overlay');
    assert.ok(gameOverIdx > 0 && victoryIdx > gameOverIdx);
    const gameOverBlock = canvasSrc.slice(gameOverIdx, victoryIdx);
    assert.ok(gameOverBlock.includes('handleReturnToMainMenu'));
    assert.ok(gameOverBlock.includes('TELA INICIAL'));
  });

  await test('W-1 (wiki-1-overworld) fiel à primeira fase do Super Mario World preservando cano secreto da chave', () => {
    const w1 = createSmwWikiWorldStage('wiki-1-overworld');
    assert.equal(w1.smwNodeId, 'wiki-1-overworld');
    assert.ok(w1.biomeLabel?.includes("YOSHI'S ISLAND"), 'biomeLabel deve referenciar Yoshi\'s Island');

    if (w1.flagX < 99000 && w1.tiles[11]?.[33]?.type === 'pipe_warp_top_left') {
      assert.equal(w1.id, 'smw-wiki-1');
      // Platôs elevados característicos de Yoshi's Island 2
      assert.equal(w1.tiles[11][25]?.type, 'ground');
      assert.equal(w1.tiles[11][50]?.type, 'ground');
      assert.equal(w1.tiles[10][113]?.type, 'ground');

      // Blocos [!] amarelos SMW (>= 4) e zero caixas de power-up não-SMW
      let exclamCount = 0;
      for (const row of w1.tiles) {
        for (const tile of row) {
          if (tile?.type === 'exclam_yellow') exclamCount++;
        }
      }
      assert.ok(exclamCount >= 4, `Esperado >= 4 blocos [!] amarelos em W-1, obtido ${exclamCount}`);

      // Elenco clássico SMW (Koopa verde, Red Koopa em platôs, Paratroopa e Piranha)
      assert.ok(w1.enemies.some((e) => e.type === 'koopa'));
      assert.ok(w1.enemies.some((e) => e.type === 'red_koopa'));
      assert.ok(w1.enemies.some((e) => e.type === 'paratroopa'));
      assert.ok(w1.enemies.some((e) => e.type === 'piranha'));

      // P-Switch azul, plataforma móvel, checkpoint intermediário, 4 Dragon/W-Coins e sem Yoshi natural
      assert.ok(w1.carryables?.some((c) => c.kind === 'p_switch_blue'));
      assert.ok((w1.floatingPlatforms?.length ?? 0) >= 1);
      assert.ok((w1.checkpoints?.length ?? 0) >= 1);
      assert.equal(w1.wCoins?.length, 4);
      assert.equal(w1.yoshis?.length ?? 0, 0);

      // Cano secreto da caverna da chave preservado exatamente em x=33 e desobstruído acima
      assert.equal(w1.tiles[11][33]?.type, 'pipe_warp_top_left');
      assert.equal(w1.tiles[11][34]?.type, 'pipe_warp_top_right');
      assert.equal(w1.tiles[9][33], null);
      assert.equal(w1.tiles[9][34], null);
      const keyCaveWarp = w1.pipeWarps?.find((pw) => pw.toLevel === 'smw-wiki-1-secret');
      assert.ok(keyCaveWarp, 'Cano secreto para smw-wiki-1-secret deve estar presente');
      assert.equal(keyCaveWarp.from.x, 33 * 16);
      assert.equal(keyCaveWarp.from.y, 10 * 16);
      assert.equal(keyCaveWarp.type, 'down');
    } else {
      assert.ok((w1.pipeWarps?.length ?? 0) >= 1, 'W-1 customizado preserva warps de entrada/saída');
      assert.ok(w1.wCoins?.length === 4, 'W-1 mantém 4 Moedas W');
    }
  });

  await test('Cano exclusivo para entrar na caverna da chave no editor de fases', () => {
    const editorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'),
      'utf8'
    );
    assert.ok(editorSrc.includes("id: 'pipe_key_cave'"));
    assert.ok(editorSrc.includes("label: 'Cano Caverna Chave'"));
    assert.ok(editorSrc.includes('placeKeyCavePipeInLevel'));
    assert.ok(editorSrc.includes('pruneKeyCavePipeWarps'));

    // 1. Posicionar o cano exclusivo gera tiles de warp + entrada para smw-wiki-1-secret
    const customStage = createBlankCustomLevel('CAVERNA CUSTOM', 'overworld', 60);
    customStage.id = 'custom-keycave-1';
    const placed = placeKeyCavePipeInLevel(customStage, 20, 12, 2);
    assert.equal(placed, true);
    assert.equal(customStage.tiles[11][20]?.type, 'pipe_warp_top_left');
    assert.equal(customStage.tiles[11][21]?.type, 'pipe_warp_top_right');
    assert.equal(customStage.tiles[12][20]?.type, 'pipe_body_left');
    assert.equal(customStage.tiles[12][21]?.type, 'pipe_body_right');
    assert.equal(customStage.pipeWarps?.length, 1);
    assert.equal(customStage.pipeWarps?.[0].toLevel, KEY_CAVE_PIPE_TARGET);
    assert.equal(customStage.pipeWarps?.[0].from.x, 20 * 16);
    assert.equal(customStage.pipeWarps?.[0].from.y, 10 * 16);

    // 2. Exportação e importação preservam o cano exclusivo e seu warp
    const exportedJson = serializeLevelToFileJson(customStage);
    const reimported = parseImportedLevelFile(exportedJson);
    assert.equal(reimported.tiles[11][20]?.type, 'pipe_warp_top_left');
    assert.equal(reimported.pipeWarps?.length, 1);
    assert.equal(reimported.pipeWarps?.[0].toLevel, KEY_CAVE_PIPE_TARGET);

    // 3. Apagar a boca do cano limpa o warp órfão automaticamente
    const erasedDraft = parseImportedLevelFile(exportedJson);
    erasedDraft.tiles[11][20] = null;
    pruneKeyCavePipeWarps(erasedDraft);
    assert.equal(erasedDraft.pipeWarps, undefined);

    // 4. Em partida da fase customizada: entra na caverna da chave e retorna ao cano de origem
    const engine = createFreshEngine();
    engine.playCustomLevel(customStage, false);
    engine.intermissionTimer = 0;
    engine.marioX = 20 * 16 + 8;
    engine.marioY = 11 * 16 - 16;
    engine.marioGrounded = true;
    engine.controls.down = true;
    stepEngine(engine, 3);
    assert.equal(engine.marioState, 'pipe_entering');
    engine.controls.down = false;
    stepEngine(engine, 40);
    assert.equal(engine.level.id, KEY_CAVE_PIPE_TARGET);
    assert.ok(engine.carryables.some(c => c.kind === 'key'));
    assert.ok(engine.keyholes.length >= 1);

    // Retorna pelo cano de saída da caverna para o cano exato da fase customizada
    engine.marioX = 28 * 16 + 8;
    engine.marioY = 9 * 16 - 16;
    engine.marioGrounded = true;
    engine.controls.down = true;
    stepEngine(engine, 40);
    engine.controls.down = false;
    assert.equal(engine.level.id, 'custom-keycave-1');
    assert.equal(engine.level.isCustom, true);
    assert.equal(engine.marioX, 20 * 16 + 8);

    // 5. Em campanha personalizada, destravar a fechadura dentro da caverna avança para a próxima fase
    const secondStage = createBlankCustomLevel('FASE DOIS', 'underground', 60);
    secondStage.id = 'custom-keycave-2';
    const campEngine = createFreshEngine();
    campEngine.startCustomCampaign([customStage, secondStage], false);
    campEngine.intermissionTimer = 0;
    campEngine.marioX = 20 * 16 + 8;
    campEngine.marioY = 11 * 16 - 16;
    campEngine.marioGrounded = true;
    campEngine.controls.down = true;
    stepEngine(campEngine, 40);
    campEngine.controls.down = false;
    assert.equal(campEngine.level.id, KEY_CAVE_PIPE_TARGET);

    campEngine.enemies = [];
    const caveKey = campEngine.carryables.find(c => c.kind === 'key')!;
    const caveKeyhole = campEngine.keyholes[0];
    campEngine.marioX = caveKey.x;
    campEngine.marioY = caveKey.y;
    campEngine.controls.run = true;
    stepEngine(campEngine, 3);
    campEngine.marioX = caveKeyhole.x - 4;
    campEngine.marioY = caveKeyhole.y;
    stepEngine(campEngine, 3);
    assert.equal(caveKeyhole.activated, true);
    stepEngine(campEngine, 50);
    campEngine.stats.time = 0;
    stepEngine(campEngine, 90);
    assert.equal(campEngine.level.id, 'custom-keycave-2');
    assert.equal(campEngine.customCampaignIndex, 1);
  });

  await test('Fases do Modo World em JSON individuais com suporte a edição, exportação e substituição manual', () => {
    assert.equal(WORLD_STAGE_JSON_REGISTRY.length, 11);

    const worldLevelsDir = path.resolve(process.cwd(), 'src/game/worldLevels');
    for (const entry of WORLD_STAGE_JSON_REGISTRY) {
      const jsonPath = path.join(worldLevelsDir, entry.filename);
      assert.ok(fs.existsSync(jsonPath), `Arquivo JSON ausente: ${entry.filename}`);
      const rawText = fs.readFileSync(jsonPath, 'utf8');
      const parsedPayload = JSON.parse(rawText);
      assert.equal(parsedPayload.format, 'smb-custom-level');
      assert.equal(parsedPayload.version, 1);

      const loaded =
        entry.key === 'smw-wiki-1-secret'
          ? createSmwWiki1SecretRoom()
          : createSmwWikiWorldStage(entry.key);
      assert.equal(loaded.isCustom, false);
      assert.equal(loaded.smwNodeId, entry.defaults.smwNodeId);
      assert.equal(getWorldStageFilename(loaded), entry.filename);

      // Round-trip via Editor upload + export mantém filename exato para substituição manual
      const editorImported = parseImportedLevelFile(rawText);
      assert.equal(editorImported.isCustom, true);
      assert.equal(getWorldStageFilename(editorImported), entry.filename);
    }

    // smw-wiki-1-secret preserva o retorno exato para W-1 (536px mesmo tendo largura de 32 tiles)
    const secretRoom = createSmwWiki1SecretRoom();
    assert.equal(secretRoom.width, 32);
    assert.equal(secretRoom.pipeWarps?.[0].toLevel, 'wiki-1-overworld');
    assert.equal(secretRoom.pipeWarps?.[0].toPos.x, 33 * 16 + 8);

    // Simula edição de W-1 no editor, exportação JSON e substituição manual do arquivo
    const w1Raw = fs.readFileSync(path.join(worldLevelsDir, 'wiki-1-overworld.json'), 'utf8');
    const editedW1 = parseImportedLevelFile(w1Raw);
    editedW1.coins.push({ x: 18 * 16, y: 10 * 16 });
    const exportedEditedW1Json = serializeLevelToFileJson(editedW1);
    const w1Entry = WORLD_STAGE_JSON_REGISTRY.find(e => e.key === 'wiki-1-overworld')!;
    const replacedStage = parseWorldStageFromJson(JSON.parse(exportedEditedW1Json), w1Entry.defaults);
    assert.equal(replacedStage.isCustom, false);
    assert.equal(replacedStage.smwNodeId, 'wiki-1-overworld');
    assert.ok(replacedStage.coins.some(c => c.x === 18 * 16 && c.y === 10 * 16));
    assert.equal(replacedStage.wCoins?.length, STAGE_W_COINS_COUNT);
    assert.ok((replacedStage.checkpoints?.length ?? 0) >= 1);

    // Não-World não recebe filename de World Mode
    const blankCustom = createBlankCustomLevel('FASE LIVRE', 'overworld', 60);
    assert.equal(getWorldStageFilename(blankCustom), null);

    // LevelEditorModal expõe as fases do Modo World e usa getWorldStageFilename na exportação
    const editorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'),
      'utf8'
    );
    assert.ok(editorSrc.includes('WORLD_STAGE_JSON_REGISTRY'));
    assert.ok(editorSrc.includes('getWorldStageFilename'));
    assert.ok(editorSrc.includes('Modo World (JSON)'));
  });

  await test('Sistema de partículas para quebra de tijolos, coleta de itens e derrota de inimigos', () => {
    const engine = createFreshEngine();
    engine.loadLevel(createWorld1_1());
    engine.intermissionTimer = 0;

    // 1. Quebra de tijolo emite brick_piece, debris, impact_ring, star_burst e dust temáticos
    engine.particleSystem.clear();
    engine.particleSystem.emitBrickBreak(80, 144, 'underwater');
    assert.ok(engine.particles.some(p => p.type === 'brick_piece'));
    assert.ok(engine.particles.some(p => p.type === 'debris' && p.color === '#98e0ff'));
    assert.ok(engine.particles.some(p => p.type === 'impact_ring'));
    assert.ok(engine.particles.some(p => p.type === 'star_burst'));
    assert.ok(engine.particles.some(p => p.type === 'dust'));

    // Mario pequeno batendo em tijolo emite poeira de impacto sem quebrar
    engine.particleSystem.clear();
    engine.marioPower = 'small';
    engine.level.tiles[9][10] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    engine.marioX = 10 * 16;
    engine.marioY = 10 * 16;
    engine.marioVy = -4;
    (engine as any).hitBlock(10, 9, engine.level.tiles[9][10]!);
    assert.ok(engine.level.tiles[9][10] !== null);
    assert.ok(engine.particles.some(p => p.type === 'dust'));

    // 2. Coleta de itens (incluindo 1-UP, estrela, cogumelo, pena, laço femboy e W-coin) emite partículas dedicadas
    const itemTypes = ['mushroom', 'fireflower', 'leaf', 'feather', 'femboy', 'star', '1up', 'w_coin', 'coin'] as const;
    for (const itemType of itemTypes) {
      engine.particleSystem.clear();
      engine.spawnItemCollectParticles(100, 120, itemType);
      assert.ok(engine.particles.length >= 4, `Item ${itemType} deve emitir partículas`);
      assert.ok(engine.particles.some(p => p.type === 'impact_ring'));
    }

    // Coleta real de 1-UP via GameEngine agora emite partículas de item
    engine.particleSystem.clear();
    engine.items = [{
      id: 9001,
      type: '1up',
      x: 112,
      y: 192,
      vx: 0,
      vy: 0,
      width: 16,
      height: 16,
      grounded: true,
      collected: false,
      emerging: false,
      emergeY: 192,
    }];
    engine.marioX = 112;
    engine.marioY = 192 - (engine as any).getMarioHeight() + 16;
    stepEngine(engine, 1);
    assert.ok(engine.particles.some(p => p.type === 'impact_ring' && p.color === '#78f858'));
    assert.ok(engine.particles.some(p => p.type === 'star_burst' || p.type === 'coin_glint'));

    // 3. Derrota de inimigos (squash, fire, boss e língua do Yoshi na altura real)
    engine.particleSystem.clear();
    engine.particleSystem.emitEnemyDefeat(120, 176, 'goomba', 'squash');
    assert.ok(engine.particles.some(p => p.type === 'enemy_poof'));
    assert.ok(engine.particles.some(p => p.type === 'debris'));
    assert.ok(engine.particles.some(p => p.type === 'star_burst'));

    engine.particleSystem.clear();
    engine.particleSystem.emitEnemyDefeat(140, 176, 'koopa', 'fire');
    assert.ok(engine.particles.some(p => p.type === 'enemy_poof' && p.color === '#fce078'));

    engine.particleSystem.clear();
    engine.particleSystem.emitEnemyDefeat(200, 150, 'bowser', 'boss');
    assert.ok(engine.particles.filter(p => p.type === 'impact_ring').length >= 2);
    assert.ok(engine.particles.filter(p => p.type === 'debris').length >= 16);

    // Yoshi comendo inimigo deve gerar partículas na posição real do inimigo (não fora da tela)
    engine.particleSystem.clear();
    engine.marioOnYoshi = true;
    engine.marioFacing = 'right';
    engine.yoshiTongueTimer = 7;
    engine.marioX = 100;
    engine.marioY = 176;
    engine.enemies = [{
      id: 9002,
      type: 'goomba',
      x: 120,
      y: 176,
      vx: 0,
      vy: 0,
      width: 16,
      height: 16,
      alive: true,
      state: 'walk',
      stateTimer: 0,
      facing: 'left',
      animFrame: 0,
      animTimer: 0,
    }];
    (engine as any).checkYoshiTongueCollisions();
    assert.equal(engine.enemies[0].alive, false);
    const defeatRing = engine.particles.find(p => p.type === 'impact_ring');
    assert.ok(defeatRing, 'Yoshi comendo inimigo deve emitir impact_ring');
    assert.ok(defeatRing.y < 220, `Partícula não pode nascer fora da tela (y=${defeatRing.y})`);
  });

  await test('R1.19.1KI.7: Fases aquáticas isolam tela da superfície no cano final e editor possui Cano Superfície (Fim)', () => {
    // 1. CameraSystem respeita limites de zona (sub-área aquática vs superfície seca)
    const cam = new CameraSystem();
    const levelPx = 220 * 16;
    const dryX = 165 * 16;
    cam.centerOn(dryX - 24, levelPx, { minX: 0, maxX: dryX });
    assert.ok(cam.x + 256 <= dryX, `Câmera subaquática não pode vazar para superfície seca (cam.x=${cam.x})`);
    cam.centerOn(dryX + 64, levelPx, { minX: dryX, maxX: levelPx });
    assert.ok(cam.x >= dryX, `Câmera na superfície após sair do cano não pode vazar para área aquática (cam.x=${cam.x})`);
    // Mesmo em pátio externo mais estreito que 256px, a câmera nunca volta para < dryX
    const narrowLevelPx = dryX + 160;
    cam.centerOn(dryX + 16, narrowLevelPx, { minX: dryX, maxX: narrowLevelPx });
    assert.ok(cam.x >= dryX, `Câmera em saída estreita não pode vazar para esquerda de dryX (cam.x=${cam.x})`);
    cam.follow(dryX + 4, -3, narrowLevelPx, { minX: dryX, maxX: narrowLevelPx });
    assert.ok(cam.x >= dryX, `Camera follow em saída estreita não pode vazar para esquerda de dryX (cam.x=${cam.x})`);

    // 2. World 2-2 e Wiki-3 (Fase da Água) isolam a câmera e transitam para superfície com fade e overworld
    for (const waterLevel of [createWorld2_2(), createSmwWikiWorldStage('wiki-3-agua')]) {
      assert.ok(
        waterLevel.dryFinishStartX !== undefined && waterLevel.dryFinishStartX > 0,
        `${waterLevel.id} deve definir dryFinishStartX`
      );
      const dryStart = waterLevel.dryFinishStartX!;
      const surfaceWarp = waterLevel.pipeWarps?.find(pw => isSurfaceExitPipeWarp(waterLevel, pw));
      assert.ok(surfaceWarp, `${waterLevel.id} deve ter pipeWarp de retorno à superfície`);
      assert.ok(surfaceWarp!.toPos.x >= dryStart, `${waterLevel.id} warp deve levar à zona seca >= ${dryStart}`);

      const engine = createFreshEngine();
      engine.loadLevel(waterLevel, false, false, false);
      engine.intermissionTimer = 0;

      // Antes do cano final: câmera travada à esquerda de dryFinishStartX
      engine.marioX = dryStart - 48;
      engine.marioY = 160;
      engine.camera.centerOn(engine.marioX, waterLevel.width * 16, (engine as any).getActiveCameraBounds());
      assert.ok(engine.camera.x + GameEngine.NES_WIDTH <= dryStart);

      // Entra no cano de saída e emerge na outra tela (superfície)
      engine.warpTarget = surfaceWarp!;
      engine.marioX = surfaceWarp!.from.x + 4;
      engine.marioY = surfaceWarp!.from.y + 8;
      (engine as any).finishPipeWarp();
      assert.equal(engine.marioState, 'pipe_exiting');
      assert.equal(engine.pipeExitDir, 'up');
      assert.equal(engine.hasExitedToDryFinish, true);
      assert.ok(engine.marioX >= dryStart);
      assert.ok(engine.camera.x >= dryStart);
      assert.ok(engine.warpScreenFadeTimer > 0);

      // Conclui saída do cano e tenta andar/pular para a esquerda: não pode voltar nem ver a tela da água
      for (let i = 0; i < 40 && engine.marioState === 'pipe_exiting'; i++) {
        engine.update(0.016);
      }
      assert.notEqual(engine.marioState, 'pipe_exiting');
      engine.controls.left = true;
      engine.controls.right = false;
      for (let i = 0; i < 90; i++) {
        engine.update(0.016);
      }
      assert.ok(
        engine.marioX >= dryStart,
        `${waterLevel.id}: Mario não pode voltar à esquerda de dryStart=${dryStart} (marioX=${engine.marioX})`
      );
      assert.ok(
        engine.camera.x >= dryStart && engine.camera.renderX >= dryStart,
        `${waterLevel.id}: câmera não pode mostrar fase aquática anterior (cam.x=${engine.camera.x}, renderX=${engine.camera.renderX}, dryStart=${dryStart})`
      );
    }

    // 3. Editor possui pincel 'pipe_surface_exit' ('Cano Superfície (Fim)') e sprites horizontais
    const editorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'),
      'utf8'
    );
    assert.ok(editorSrc.includes("id: 'pipe_surface_exit'"));
    assert.ok(editorSrc.includes("label: 'Cano Superfície (Fim)'"));
    assert.ok(editorSrc.includes('placeSurfaceExitPipeInLevel'));
    assert.ok(editorSrc.includes("pipe_horiz_top"));

    // 4. Colocar Cano Superfície (Fim) em fase aquática em branco cria saída próxima à bandeira, dryFinishStartX e remapeia ID ao importar
    const customWater = createBlankCustomLevel('AGUA EDITOR', 'underwater', 90);
    customWater.id = 'custom-water-test';
    const placed = placeSurfaceExitPipeInLevel(customWater, 58, 12, 2);
    assert.equal(placed, true);
    assert.equal(customWater.tiles[11][58]?.type, 'pipe_warp_top_left');
    assert.equal(customWater.tiles[11][59]?.type, 'pipe_warp_top_right');
    assert.ok(customWater.dryFinishStartX !== undefined && customWater.dryFinishStartX > 59 * 16);
    assert.ok(customWater.flagX < 999999 && customWater.flagX > customWater.dryFinishStartX!);
    assert.equal(customWater.pipeWarps?.length, 1);
    assert.equal(customWater.pipeWarps?.[0].toLevel, customWater.id);
    assert.ok(customWater.pipeWarps![0].toPos.x >= customWater.dryFinishStartX!);
    assert.ok(customWater.pipeWarps![0].toPos.x < customWater.flagX);

    // Exporta e reimporta: novo ID gerado remapeia auto-warp para continuar funcionando
    const exportedJson = serializeLevelToFileJson(customWater);
    const reimported = parseImportedLevelFile(exportedJson);
    assert.notEqual(reimported.id, customWater.id);
    assert.equal(reimported.pipeWarps?.length, 1);
    assert.equal(reimported.pipeWarps?.[0].toLevel, reimported.id);

    // Apagar boca do cano remove warp órfão automaticamente
    reimported.tiles[11][58] = null;
    pruneSurfaceExitPipeWarps(reimported);
    assert.equal(reimported.pipeWarps, undefined);

    // 5. UpdatesModal registra correção R1.19.1KI.7
    assert.ok(GAME_UPDATES.some(u => u.version === 'R1.19.1KI.7' || u.uid === 'R1.19.1KI.7'));
  });

  await test('Suporte Smartphone PWA, ícones e overlay D-Pad touchscreen (Left, Right, Jump, Duck)', () => {
    const touchSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TouchControls.tsx'), 'utf8');
    const gameCanvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    const viteCfgSrc = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
    const indexHtmlSrc = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    const mainSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/main.tsx'), 'utf8');

    // Overlay D-Pad com posicionamento absoluto sobre o canvas e handlers de toque completos
    assert.ok(touchSrc.includes("variant?: 'canvas-overlay' | 'docked'"));
    assert.ok(touchSrc.includes('absolute inset-0'));
    assert.ok(touchSrc.includes('onTouchStart'));
    assert.ok(touchSrc.includes('onTouchMove'));
    assert.ok(touchSrc.includes('onTouchEnd'));
    assert.ok(touchSrc.includes('onTouchCancel'));
    assert.ok(touchSrc.includes('data-direction="left"'));
    assert.ok(touchSrc.includes('data-direction="right"'));
    assert.ok(touchSrc.includes('data-direction="down"'));
    assert.ok(touchSrc.includes("onControlChange('left', nextLeft)"));
    assert.ok(touchSrc.includes("onControlChange('right', nextRight)"));
    assert.ok(touchSrc.includes("onControlChange('down', nextDown)"));
    assert.ok(touchSrc.includes("onControlChange('jump', nextJump)"));
    assert.ok(touchSrc.includes('safe-area-inset'));
    assert.ok(gameCanvasSrc.includes('variant="canvas-overlay"'));
    assert.ok(gameCanvasSrc.includes('min-h-[100dvh]'));

    // PWA configurado com vite-plugin-pwa, registro SW, banner offline, botão de instalação e ícones no /public
    assert.ok(viteCfgSrc.includes('VitePWA('));
    assert.ok(viteCfgSrc.includes('navigateFallbackDenylist'));
    assert.ok(mainSrc.includes('registerSW({immediate: true})'));
    assert.ok(indexHtmlSrc.includes('apple-touch-icon.png'));
    assert.ok(gameCanvasSrc.includes('<PWAInstallButton'));
    assert.ok(gameCanvasSrc.includes('<OfflineIndicator'));

    for (const iconFile of [
      'public/icon.svg',
      'public/pwa-192x192.png',
      'public/pwa-512x512.png',
      'public/pwa-maskable-512x512.png',
      'public/apple-touch-icon.png',
    ]) {
      const fullPath = path.resolve(process.cwd(), iconFile);
      assert.ok(fs.existsSync(fullPath), `Ícone PWA ausente: ${iconFile}`);
      assert.ok(fs.statSync(fullPath).size > 100, `Ícone PWA inválido/vazio: ${iconFile}`);
    }
  });

  await test('Correção R1.19.1BM.7 — Portas exclusivas de Mansões Fantasmas para outros mapas e saída "fora da mansão"', () => {
    // 1. Exclusividade de tema: recusar colocação fora de ghost_house e limpar portas órfãs/proibidas
    for (const nonGhostTheme of ['overworld', 'underground', 'underwater', 'castle'] as const) {
      const lvl = createBlankCustomLevel(`TEMA-${nonGhostTheme}`, nonGhostTheme, 80);
      assert.equal(placeGhostDoorInLevel(lvl, 20, 12, { mode: 'outside_exit' }), false);
      assert.equal(placeGhostDoorInLevel(lvl, 20, 12, { mode: 'map', toLevel: 'secret-vault' }), false);

      // Mesmo que alguém injete tiles/warps de porta manualmente, a sanitização remove tudo fora de ghost_house
      lvl.tiles[11][20] = { type: 'ghost_door_top', content: 'none', bumpOffset: 0, bumpVel: 0 };
      lvl.tiles[12][20] = { type: 'ghost_door_bottom', content: 'none', bumpOffset: 0, bumpVel: 0 };
      lvl.pipeWarps = [
        { from: { x: 20 * 16, y: 11 * 16, width: 16, height: 32 }, toLevel: 'secret-vault', toPos: { x: 48, y: 160 }, type: 'door' },
      ];
      const sanitized = sanitizeCustomLevelEntities(lvl).level;
      assert.equal(isGhostDoorTile(sanitized.tiles[11][20]?.type), false);
      assert.equal(isGhostDoorTile(sanitized.tiles[12][20]?.type), false);
      assert.equal(sanitized.pipeWarps, undefined);

      // Em runtime, GameEngine.checkPipeWarp ignora warps do tipo 'door' se o tema não for ghost_house
      lvl.pipeWarps = [
        { from: { x: 20 * 16, y: 11 * 16, width: 16, height: 32 }, toLevel: 'secret-vault', toPos: { x: 48, y: 160 }, type: 'door' },
      ];
      const guardEngine = createFreshEngine();
      guardEngine.loadLevel(lvl, false, false, false);
      guardEngine.intermissionTimer = 0;
      guardEngine.marioX = 20 * 16;
      guardEngine.marioY = 12 * 16;
      guardEngine.marioGrounded = true;
      guardEngine.controls.up = true;
      guardEngine.update(0.016);
      assert.notEqual(guardEngine.marioState, 'pipe_entering');
    }

    // 2. Mansões Fantasmas oficiais (World 1-3 e W-4 do Modo World) possuem porta de saída para "fora da mansão"
    for (const ghostLevel of [createWorldGhostHouse(), createSmwWikiWorldStage('wiki-4-mansao')]) {
      assert.equal(ghostLevel.theme, 'ghost_house');
      assert.ok(ghostLevel.dryFinishStartX !== undefined && ghostLevel.dryFinishStartX > 160 * 16);
      const exitWarp = ghostLevel.pipeWarps?.find(w => w.type === 'door' && isGhostOutsideExitDoorWarp(ghostLevel, w));
      assert.ok(exitWarp, `Falta warp de saída fora da mansão em ${ghostLevel.id}`);
      assert.ok(exitWarp!.toPos.x >= ghostLevel.dryFinishStartX!);
      assert.ok(exitWarp!.toPos.x < ghostLevel.flagX);

      const engine = createFreshEngine();
      engine.loadLevel(ghostLevel, false, false, false);
      engine.intermissionTimer = 0;
      const dryStart = ghostLevel.dryFinishStartX!;

      // Enquanto estiver dentro da mansão, a câmera não vaza para a área externa
      engine.marioX = dryStart - 80;
      engine.camera.centerOn(engine.marioX, ghostLevel.width * 16, (engine as any).getActiveCameraBounds());
      assert.ok(engine.camera.x + GameEngine.NES_WIDTH <= dryStart);

      // Posicionar na porta e pressionar Cima aciona a transição 'door' para fora da mansão
      engine.marioX = exitWarp!.from.x;
      engine.marioY = exitWarp!.from.y + 16;
      engine.marioGrounded = true;
      engine.controls.up = true;
      engine.controls.down = false;
      engine.update(0.016);
      assert.equal(engine.marioState, 'pipe_entering');
      assert.equal((engine as any).warpDir, 'door');

      engine.controls.up = false;
      for (let i = 0; i < 30 && engine.marioState === 'pipe_entering'; i++) {
        engine.update(0.016);
      }

      assert.notEqual(engine.marioState, 'pipe_entering');
      assert.equal(engine.level.id, ghostLevel.id);
      assert.equal(engine.hasExitedToDryFinish, true);
      assert.ok(engine.marioX >= dryStart);
      assert.ok(engine.camera.x >= dryStart);
      assert.ok(engine.warpScreenFadeTimer > 0);

      // Ao tentar andar para a esquerda fora da mansão, não pode voltar nem revelar a mansão fantasma
      engine.controls.left = true;
      engine.controls.right = false;
      for (let i = 0; i < 90; i++) {
        engine.update(0.016);
      }
      assert.ok(
        engine.marioX >= dryStart,
        `${ghostLevel.id}: Mario não pode voltar à esquerda da saída dryStart=${dryStart} (marioX=${engine.marioX})`
      );
      assert.ok(
        engine.camera.x >= dryStart && engine.camera.renderX >= dryStart,
        `${ghostLevel.id}: câmera não pode mostrar mansão fantasma anterior (cam.x=${engine.camera.x}, renderX=${engine.camera.renderX}, dryStart=${dryStart})`
      );
    }

    // 3. Editor: colocar Porta Fora da Mansão (Fim) e Porta Para Outro Mapa, importar/exportar e transição real entre mapas customizados
    const customGhost = createBlankCustomLevel('MANSAO EDITOR', 'ghost_house', 90);
    customGhost.id = 'custom-ghost-src';
    assert.equal(placeGhostDoorInLevel(customGhost, 45, 12, { mode: 'outside_exit' }), true);
    assert.equal(customGhost.tiles[11][45]?.type, 'ghost_door_top');
    assert.equal(customGhost.tiles[12][45]?.type, 'ghost_door_bottom');
    assert.ok(customGhost.dryFinishStartX !== undefined && customGhost.dryFinishStartX > 45 * 16);
    assert.ok(customGhost.flagX > customGhost.dryFinishStartX! && customGhost.flagX < 999999);
    assert.equal(customGhost.pipeWarps?.length, 1);
    assert.equal(customGhost.pipeWarps?.[0].type, 'door');
    assert.equal(customGhost.pipeWarps?.[0].toLevel, customGhost.id);

    // Exportação/importação JSON remapeia ID e mantém auto-warp funcional
    const reimportedGhost = parseImportedLevelFile(serializeLevelToFileJson(customGhost));
    assert.notEqual(reimportedGhost.id, customGhost.id);
    assert.equal(reimportedGhost.pipeWarps?.length, 1);
    assert.equal(reimportedGhost.pipeWarps?.[0].type, 'door');
    assert.equal(reimportedGhost.pipeWarps?.[0].toLevel, reimportedGhost.id);

    // Apagar a porta remove o warp órfão automaticamente
    reimportedGhost.tiles[11][45] = null;
    pruneGhostDoorWarps(reimportedGhost);
    assert.equal(reimportedGhost.pipeWarps, undefined);

    // Porta para acessar outro mapa customizado registrado
    const targetCustomMap = createBlankCustomLevel('MAPA DESTINO', 'overworld', 60);
    targetCustomMap.id = 'custom-target-map';
    const customGhostToMap = createBlankCustomLevel('MANSAO WARP', 'ghost_house', 70);
    customGhostToMap.id = 'custom-ghost-warp';
    assert.equal(placeGhostDoorInLevel(customGhostToMap, 18, 12, { mode: 'map', toLevel: targetCustomMap.id }), true);
    assert.equal(customGhostToMap.pipeWarps?.[0].type, 'door');
    assert.equal(customGhostToMap.pipeWarps?.[0].toLevel, targetCustomMap.id);

    const mapSwapEngine = createFreshEngine();
    mapSwapEngine.registerCustomLevels([customGhostToMap, targetCustomMap]);
    mapSwapEngine.loadLevel(customGhostToMap, false, false, false);
    mapSwapEngine.intermissionTimer = 0;
    mapSwapEngine.marioX = 18 * 16;
    mapSwapEngine.marioY = 12 * 16;
    mapSwapEngine.marioGrounded = true;
    mapSwapEngine.controls.up = true;
    mapSwapEngine.update(0.016);
    assert.equal(mapSwapEngine.marioState, 'pipe_entering');
    mapSwapEngine.controls.up = false;
    for (let i = 0; i < 30 && mapSwapEngine.marioState === 'pipe_entering'; i++) {
      mapSwapEngine.update(0.016);
    }
    assert.notEqual(mapSwapEngine.marioState, 'pipe_entering');
    assert.equal(mapSwapEngine.level.id, targetCustomMap.id);

    // 4. Editor e UpdatesModal contêm os pincéis exclusivos e a nota R1.19.1BM.7
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    assert.ok(editorSrc.includes("id: 'ghost_door_outside'"));
    assert.ok(editorSrc.includes("id: 'ghost_door_map'"));
    assert.ok(editorSrc.includes("requiresTheme: 'ghost_house'"));
    assert.ok(editorSrc.includes('Só Mansão'));
    assert.ok(GAME_UPDATES.some(u => u.version === 'R1.19.1BM.7' || u.uid === 'R1.19.1BM.7'));
  });

  await test('R1.19.1BM.7: Editor de Fases Lunar Magic (Warp Pipes ↓/→, Moedas W, Midway Gate, Colunas +Col/-Col, Presets, Header e Ferramentas)', () => {
    // 1. Canos Warp genéricos (↓ e →) conectam mapas customizados e chegam com segurança em solo ou boca de cano
    const destLevel = createBlankCustomLevel('DESTINO LM', 'underground', 60);
    destLevel.id = 'lm-dest-map';
    const srcLevel = createBlankCustomLevel('ORIGEM LM', 'overworld', 80);
    srcLevel.id = 'lm-src-map';
    srcLevel.musicTrack = 'bonus';
    srcLevel.useBonusBackdrop = true;
    srcLevel.bgColor = '#0c1438';
    srcLevel.enemySpeedMultiplier = 1.4;
    srcLevel.timeLimit = 420;

    assert.equal(
      placeWarpPipeInLevel(srcLevel, 16, 12, { dir: 'down', height: 2, toLevel: destLevel.id, toPos: { x: 48, y: 192 } }),
      true
    );
    assert.equal(srcLevel.tiles[11][16]?.type, 'pipe_warp_top_left');
    assert.equal(srcLevel.tiles[11][17]?.type, 'pipe_warp_top_right');
    assert.equal(
      placeWarpPipeInLevel(srcLevel, 24, 12, { dir: 'right', height: 2, toLevel: 'secret-vault', toPos: { x: 32, y: 176 } }),
      true
    );
    assert.equal(srcLevel.tiles[11][24]?.type, 'pipe_horiz_top');
    assert.equal(srcLevel.tiles[12][24]?.type, 'pipe_horiz_bottom');
    assert.equal(srcLevel.pipeWarps?.length, 2);

    // Transição real no GameEngine pelo Cano Warp ↓ para outro mapa sem boca de cano no destino -> pouso limpo sem ficar preso em pipe_exiting
    const lmEngine = createFreshEngine();
    lmEngine.registerCustomLevels([srcLevel, destLevel]);
    lmEngine.loadLevel(srcLevel, false, false, false);
    lmEngine.intermissionTimer = 0;
    lmEngine.marioX = 16 * 16 + 4;
    lmEngine.marioY = 11 * 16 - 16;
    lmEngine.marioGrounded = true;
    lmEngine.controls.down = true;
    lmEngine.update(0.016);
    assert.equal(lmEngine.marioState, 'pipe_entering');
    lmEngine.controls.down = false;
    for (let i = 0; i < 45 && lmEngine.marioState === 'pipe_entering'; i++) {
      lmEngine.update(0.016);
    }
    assert.equal(lmEngine.level.id, destLevel.id);
    assert.notEqual(lmEngine.marioState, 'pipe_exiting');
    assert.ok(lmEngine.warpScreenFadeTimer > 0);

    // Remover os tiles do cano genérico poda o warp órfão automaticamente
    srcLevel.tiles[11][16] = null;
    srcLevel.tiles[11][24] = null;
    pruneKeyCavePipeWarps(srcLevel);
    assert.equal(srcLevel.pipeWarps, undefined);

    // 2. Moedas W (máximo 4 por fase) e Midway Checkpoint (visible: true + ativação in-game)
    assert.equal(placeWCoinInLevel(srcLevel, 10, 8), true);
    assert.equal(placeWCoinInLevel(srcLevel, 20, 8), true);
    assert.equal(placeWCoinInLevel(srcLevel, 30, 8), true);
    assert.equal(placeWCoinInLevel(srcLevel, 40, 8), true);
    assert.equal(placeWCoinInLevel(srcLevel, 50, 8), false, 'Não deve exceder 4 Moedas W na mesma fase');
    assert.equal(srcLevel.wCoins?.length, 4);

    assert.equal(placeMidwayCheckpointInLevel(srcLevel, 35, 12), true);
    assert.equal(srcLevel.checkpoints?.length, 1);
    assert.equal(srcLevel.checkpoints?.[0].visible, true);

    const cpEngine = createFreshEngine();
    cpEngine.loadLevel(srcLevel, false, false, false);
    cpEngine.intermissionTimer = 0;
    cpEngine.marioX = srcLevel.checkpoints![0].x + 2;
    cpEngine.marioY = srcLevel.checkpoints![0].respawnPos.y;
    cpEngine.update(0.016);
    assert.equal(cpEngine.activatedCheckpointIndices.has(0), true);

    // 3. Round-trip JSON preserva música, Layer 2 bonus backdrop, bgColor, enemySpeedMultiplier, wCoins e checkpoints visíveis
    const exportedJson = serializeLevelToFileJson(srcLevel);
    const reimported = parseImportedLevelFile(exportedJson);
    assert.equal(reimported.musicTrack, 'bonus');
    assert.equal(reimported.useBonusBackdrop, true);
    assert.equal(reimported.bgColor, '#0c1438');
    assert.equal(reimported.enemySpeedMultiplier, 1.4);
    assert.equal(reimported.timeLimit, 420);
    assert.equal(reimported.wCoins?.length, 4);
    assert.equal(reimported.checkpoints?.[0]?.visible, true);

    // 4. Inserção e remoção de colunas (+Col / -Col) deslocam tiles, moedas, flagX e checkpoints
    const widthBefore = reimported.width;
    const flagBefore = reimported.flagX;
    const cpXBefore = reimported.checkpoints![0].x;
    insertLevelColumnAt(reimported, 15);
    assert.equal(reimported.width, widthBefore + 1);
    assert.equal(reimported.flagX, flagBefore + 16);
    assert.equal(reimported.checkpoints![0].x, cpXBefore + 16);
    deleteLevelColumnAt(reimported, 15);
    assert.equal(reimported.width, widthBefore);
    assert.equal(reimported.flagX, flagBefore);
    assert.equal(reimported.checkpoints![0].x, cpXBefore);

    // 5. Presets de terreno aplicam blocos e estruturas características corretamente
    const presetLevel = createBlankCustomLevel('PRESET', 'castle', 60);
    applyTerrainPresetToLevel(presetLevel, 'castle_lava');
    assert.ok(presetLevel.tiles.some(r => r.some(t => t?.type === 'lava')));
    assert.ok(presetLevel.tiles.some(r => r.some(t => t?.type === 'axe')));
    applyTerrainPresetToLevel(presetLevel, 'hills_pits');
    assert.ok(presetLevel.tiles.some(r => r.some(t => t?.type === 'question')));

    // 6. Verificação estrutural das ferramentas Lunar Magic na UI do LevelEditorModal e nota no UpdatesModal
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    for (const token of [
      'applyRectBrush',
      'applyFloodFillAtCell',
      'pickBrushAtCell',
      'copyRegionToClipboard',
      'pasteClipboardAtCell',
      'showScreenGuides',
      'showSpritesLayer',
      'showExitsOverlay',
      'showHeaderPanel',
      'showExitsPanel',
      'minimapCanvasRef',
      'insertLevelColumnAt',
      'deleteLevelColumnAt',
      'applyTerrainPresetToLevel',
      "id: 'pipe_warp_map'",
      "id: 'pipe_warp_horiz'",
      "id: 'w_coin'",
      "id: 'midway_checkpoint'",
      "id: 'tile_bonus_block'",
      "id: 'tile_castle_crenel'",
      "id: 'tile_castle_window'",
      "id: 'switch_yellow'",
      "id: 'switch_blue'",
    ]) {
      assert.ok(editorSrc.includes(token), `Token Lunar Magic ausente em LevelEditorModal: ${token}`);
    }
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.19.1BM.7-lunar-magic'));
  });

  await test('R1.19.5RT.7: Lista Hexadecimal, Multi-Mapa JSON, Canos Laterais/Verticais, Entrada Normal/Cano e Fallback Overworld', () => {
    // 1. Conversores hexadecimais e coordenadas
    assert.equal(normalizeHexLevelCode('0105'), '0105');
    assert.equal(normalizeHexLevelCode('0x00d0'), '00D0');
    assert.equal(normalizeHexLevelCode('$d2.json'), '00D2');
    assert.equal(normalizeHexLevelCode('ZZZZ'), null);
    assert.equal(formatHexCoord(20), '14');
    assert.equal(parseHexCoord('0x14', 240), 20);
    assert.equal(parseHexCoord('FF', 14), null);

    // 2. Catálogo hexadecimal + arquivo multi-mapa world-hex-maps.json + arquivo standalone 00D2.json
    assert.ok(HEX_LEVEL_LIST.length >= 14, 'Catálogo Hex deve conter fases World e mapas 00D0..00D2');
    assert.ok(WORLD_STAGE_JSON_REGISTRY.every(e => Boolean(e.hexId)));

    const res00D0 = resolveHexLevelTarget('00D0');
    assert.equal(res00D0.valid, true);
    assert.equal(res00D0.redirectedToOverworld, false);
    assert.equal(res00D0.isEmbeddedMultiMap, true);
    assert.equal(res00D0.sourceFile, 'world-hex-maps.json');
    assert.equal(res00D0.level.hexId, '00D0');
    assert.equal(res00D0.level.entryType, 'pipe');
    assert.equal(res00D0.level.entryPipeDir, 'right');

    const res00D1 = resolveHexLevelTarget('00D1');
    assert.equal(res00D1.valid, true);
    assert.equal(res00D1.sourceFile, 'world-hex-maps.json');
    assert.equal(res00D1.level.entryType, 'pipe');
    assert.equal(res00D1.level.entryPipeDir, 'down');

    const res00D2 = resolveHexLevelTarget('00D2');
    assert.equal(res00D2.valid, true);
    assert.equal(res00D2.sourceFile, '00D2.json');
    assert.equal(res00D2.level.theme, 'ghost_house');
    assert.equal(getWorldStageFilename(res00D2.level), '00D2.json');

    // Hex inválido ou inexistente -> redireciona automaticamente para Overworld W-1 (0105)
    const badInspect = inspectHexLevelTarget('ZZZZ');
    assert.equal(badInspect.valid, false);
    assert.equal(badInspect.redirectedToOverworld, true);
    const badResolve = resolveHexLevelTarget('0999');
    assert.equal(badResolve.valid, false);
    assert.equal(badResolve.redirectedToOverworld, true);
    assert.equal(badResolve.level.id, 'smw-wiki-1');
    assert.equal(badResolve.level.hexId, '0105');

    // 3. Entrada na fase: normal vs entrando por cano (entryType + entryPipeDir)
    const pipeEntryEngine = createFreshEngine();
    pipeEntryEngine.loadLevel(res00D0.level, false, false, false);
    assert.equal(pipeEntryEngine.marioState, 'pipe_exiting');
    assert.equal(pipeEntryEngine.pipeExitDir, 'right');

    const normalEntryEngine = createFreshEngine();
    normalEntryEngine.loadLevel(res00D2.level, false, false, false);
    assert.notEqual(normalEntryEngine.marioState, 'pipe_exiting');

    // 4. Canos laterais esquerda/direita (← e →) e warp por Hex JSON no GameEngine
    const lateralSrc = createBlankCustomLevel('LATERAL HEX', 'overworld', 60);
    lateralSrc.id = 'lateral-src';
    lateralSrc.hexId = '00A1';
    assert.equal(
      placeWarpPipeInLevel(lateralSrc, 14, 12, {
        dir: 'right',
        toLevel: 'hex:00D0',
        targetHex: '00D0',
        toPos: { x: 3 * 16, y: 11 * 16 },
        entryMode: 'pipe',
        destPipeDir: 'right',
      }),
      true
    );
    assert.equal(lateralSrc.tiles[11][14]?.type, 'pipe_horiz_top');
    assert.equal(lateralSrc.tiles[12][14]?.type, 'pipe_horiz_bottom');

    assert.equal(
      placeWarpPipeInLevel(lateralSrc, 24, 12, {
        dir: 'left',
        toLevel: 'hex:9999',
        targetHex: '9999',
        toPos: { x: 48, y: 192 },
        entryMode: 'normal',
      }),
      true
    );
    assert.equal(lateralSrc.tiles[11][24]?.type, 'pipe_horiz_right_top');
    assert.equal(lateralSrc.tiles[12][24]?.type, 'pipe_horiz_right_bottom');
    assert.equal(lateralSrc.pipeWarps?.length, 2);

    // Entra no cano lateral → para chegar em 00D0 saindo horizontalmente por cano
    const hexEngine = createFreshEngine();
    hexEngine.loadLevel(lateralSrc, false, false, false);
    hexEngine.intermissionTimer = 0;
    hexEngine.marioX = 13 * 16 + 4;
    hexEngine.marioY = 12 * 16;
    hexEngine.marioGrounded = true;
    hexEngine.controls.right = true;
    hexEngine.update(0.016);
    assert.equal(hexEngine.marioState, 'pipe_entering');
    assert.equal(hexEngine.warpDir, 'right');
    hexEngine.controls.right = false;
    for (let i = 0; i < 60 && hexEngine.marioState === 'pipe_entering'; i++) {
      hexEngine.update(0.016);
    }
    assert.equal(hexEngine.level.hexId, '00D0');
    assert.equal(hexEngine.marioState, 'pipe_exiting');
    assert.equal(hexEngine.pipeExitDir, 'right');

    // Entra no cano lateral ← com Hex inválido '9999' -> redireciona para W-1 Overworld ('0105') em modo normal
    const fallbackEngine = createFreshEngine();
    fallbackEngine.loadLevel(lateralSrc, false, false, false);
    fallbackEngine.intermissionTimer = 0;
    fallbackEngine.marioX = 25 * 16;
    fallbackEngine.marioY = 12 * 16;
    fallbackEngine.marioGrounded = true;
    fallbackEngine.controls.left = true;
    fallbackEngine.update(0.016);
    assert.equal(fallbackEngine.marioState, 'pipe_entering');
    assert.equal(fallbackEngine.warpDir, 'left');
    fallbackEngine.controls.left = false;
    for (let i = 0; i < 60 && fallbackEngine.marioState === 'pipe_entering'; i++) {
      fallbackEngine.update(0.016);
    }
    assert.equal(fallbackEngine.level.id, 'smw-wiki-1');
    assert.equal(fallbackEngine.level.hexId, '0105');
    assert.notEqual(fallbackEngine.marioState, 'pipe_exiting');

    // 5. Round-trip JSON preserva hexId, entryType, entryPipeDir, targetHex, entryMode, destPipeDir e cano lateral 'left'
    lateralSrc.entryType = 'pipe';
    lateralSrc.entryPipeDir = 'left';
    const reimported = parseImportedLevelFile(serializeLevelToFileJson(lateralSrc));
    assert.equal(reimported.hexId, '00A1');
    assert.equal(reimported.entryType, 'pipe');
    assert.equal(reimported.entryPipeDir, 'left');
    assert.equal(reimported.pipeWarps?.[0].targetHex, '00D0');
    assert.equal(reimported.pipeWarps?.[0].entryMode, 'pipe');
    assert.equal(reimported.pipeWarps?.[0].destPipeDir, 'right');
    assert.equal(reimported.pipeWarps?.[1].type, 'left');
    assert.equal(reimported.pipeWarps?.[1].entryMode, 'normal');

    // 6. Verificação estrutural do Editor e UpdatesModal
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    for (const token of [
      'HEX_LEVEL_LIST',
      'inspectHexLevelTarget',
      'resolveHexLevelTarget',
      'handleLoadHexLevelIntoEditor',
      "id: 'pipe_warp_horiz_left'",
      "id: 'tile_pipe_horiz_right_top'",
      'entryPipeDir',
    ]) {
      assert.ok(editorSrc.includes(token), `Token R1.19.5RT.7 ausente em LevelEditorModal: ${token}`);
    }
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.19.5RT.7'));
  });

  await test('Catálogo Hex: 255 arquivos JSON mapa exemplos (0200..02FE) válidos para Editor e Modo World', () => {
    const exampleItems = HEX_LEVEL_LIST.filter(item => item.isExampleMap);
    assert.equal(exampleItems.length, 255, 'Deve conter exatamente 255 mapas exemplo hexadecimais (0200..02FE)');
    assert.ok(HEX_LEVEL_LIST.length >= 269, 'Catálogo Hex total deve incluir as 14 fases base + 255 mapas exemplo');

    const seenHex = new Set<string>();
    for (let i = 0; i < 255; i++) {
      const expectedHex = (0x0200 + i).toString(16).toUpperCase().padStart(4, '0');
      const res = resolveHexLevelTarget(expectedHex);
      assert.equal(res.valid, true, `Mapa exemplo ${expectedHex} deve ser válido`);
      assert.equal(res.redirectedToOverworld, false);
      assert.equal(res.sourceFile, `${expectedHex}.json`);
      assert.equal(res.level.hexId, expectedHex);
      assert.equal(res.level.tiles.length, 15, `Altura da grade de ${expectedHex} deve ser 15`);
      assert.equal(res.level.tiles[0].length, res.level.width, `Largura da grade de ${expectedHex} deve bater`);
      seenHex.add(expectedHex);

      // Amostragem de carregamento no motor + verificação R1.16.PX.4 em todos
      for (const row of res.level.tiles) {
        for (const tile of row) {
          if (tile && (tile.type === 'question' || tile.type === 'brick')) {
            assert.ok(
              tile.content === 'none' || tile.content === 'coin',
              `Bloco ${tile.type} em ${expectedHex} não deve conter power-up`
            );
          }
        }
      }
      for (const pw of res.level.pipeWarps || []) {
        if (pw.targetHex) {
          const targetInfo = inspectHexLevelTarget(pw.targetHex);
          assert.equal(targetInfo.valid, true, `Destino warp ${pw.targetHex} em ${expectedHex} deve existir`);
        }
      }
      if (i % 51 === 0) {
        const sampleEngine = createFreshEngine();
        sampleEngine.loadLevel(res.level, false, false, false);
        assert.equal(sampleEngine.level.hexId, expectedHex);
      }
    }
    assert.equal(seenHex.size, 255);
  });

  await test('R1.19.35S.7: Modo Infinito com 5 biomas (incl. Mansão), Seed repetível, Streaming sob demanda por Chunks e dificuldade progressiva', () => {
    // 1. Ciclo de 5 biomas: Overworld -> Caverna -> Água -> Mansão dos Fantasmas -> Castelo
    assert.deepEqual(
      [...ENDLESS_BIOME_CYCLE],
      ['overworld', 'underground', 'underwater', 'ghost_house', 'castle']
    );
    const seedNum = normalizeEndlessSeed('MARIO-77');
    assert.equal(seedNum, normalizeEndlessSeed('mario-77'));
    assert.equal(formatEndlessSeed(12345), '0012345');

    const cycle1Themes = [1, 2, 3, 4, 5].map(s => createEndlessLevel(seedNum, s).theme);
    assert.deepEqual(cycle1Themes, ['overworld', 'underground', 'underwater', 'ghost_house', 'castle']);
    const cycle2Themes = [6, 7, 8, 9, 10].map(s => createEndlessLevel(seedNum, s).theme);
    assert.deepEqual(cycle2Themes, ['overworld', 'underground', 'underwater', 'ghost_house', 'castle']);
    assert.equal(EnemySpawnManager.getCycleNumber(1), 1);
    assert.equal(EnemySpawnManager.getCycleNumber(5), 1);
    assert.equal(EnemySpawnManager.getCycleNumber(6), 2);
    assert.equal(EnemySpawnManager.getCycleNumber(10), 2);

    // 2. Streaming sob demanda: ao criar a fase, apenas os chunks iniciais (0..2) estão materializados;
    // chunks posteriores ficam vazios até o jogador se aproximar
    const lazyStage1 = createEndlessLevel(seedNum, 1);
    assert.equal(lazyStage1.isChunkStreamed, true);
    assert.equal(lazyStage1.chunkWidth, ENDLESS_CHUNK_WIDTH);
    assert.deepEqual(lazyStage1.generatedChunkIndices, [0, 1, 2]);
    assert.ok(lazyStage1.tiles[13][0] !== null, 'Chunk 0 deve estar materializado inicialmente');
    assert.equal(lazyStage1.tiles[13][ENDLESS_INITIAL_CHUNKS * ENDLESS_CHUNK_WIDTH], null, 'Chunk 3 não deve estar pré-gerado antes de o jogador se aproximar');
    assert.equal(lazyStage1.tiles[13][(lazyStage1.totalChunks! - 1) * ENDLESS_CHUNK_WIDTH], null, 'Chunk final não deve estar pré-armazenado na inicialização');

    // 3. Mesmo seed gera mundo idêntico; seed diferente gera mundo diferente (mesmo sob streaming)
    const eagerA = createEndlessLevel('MARIO-77', 1, { eagerAllChunks: true });
    const eagerB = createEndlessLevel('MARIO-77', 1, { eagerAllChunks: true });
    const eagerDiff = createEndlessLevel('LUIGI-99', 1, { eagerAllChunks: true });
    assert.equal(eagerA.seed, eagerB.seed);
    assert.notEqual(eagerA.seed, eagerDiff.seed);
    assert.deepEqual(eagerA.enemies, eagerB.enemies);
    assert.deepEqual(eagerA.coins, eagerB.coins);
    let tileDiffsSame = 0;
    let tileDiffsOther = 0;
    for (let tx = 0; tx < eagerA.width; tx++) {
      for (let ty = 0; ty < eagerA.height; ty++) {
        if (eagerA.tiles[ty][tx]?.type !== eagerB.tiles[ty][tx]?.type) tileDiffsSame++;
        if (eagerA.tiles[ty][tx]?.type !== eagerDiff.tiles[ty][tx]?.type) tileDiffsOther++;
      }
    }
    assert.equal(tileDiffsSame, 0, 'Mesma seed deve produzir exatamente os mesmos tiles em todos os chunks');
    assert.ok(tileDiffsOther > 0, 'Seeds diferentes devem gerar layouts distintos');

    // 4. Motor calcula cada chunk conforme o jogador avança e iguala a versão determinística completa
    const streamEngine = createFreshEngine();
    streamEngine.loadLevel(createEndlessLevel('MARIO-77', 1), true, false, false);
    assert.equal(streamEngine.endlessSeed, seedNum);
    assert.equal(streamEngine.stats.endlessSeed, seedNum);
    assert.equal(streamEngine.level.generatedChunkIndices?.length, ENDLESS_INITIAL_CHUNKS);
    const initialEnemyCount = streamEngine.enemies.length;

    // Simula aproximação do Mario até o chunk 6 (col 96 -> x = 1536)
    streamEngine.intermissionTimer = 0;
    streamEngine.marioX = 6 * ENDLESS_CHUNK_WIDTH * 16;
    streamEngine.camera.x = streamEngine.marioX - 80;
    streamEngine.cameraX = streamEngine.camera.x;
    streamEngine.update(16.67);

    assert.ok((streamEngine.level.generatedChunkIndices?.length ?? 0) >= 7, 'Chunks até a aproximação devem ter sido calculados sob demanda');
    assert.ok(streamEngine.level.tiles[13][6 * ENDLESS_CHUNK_WIDTH] !== null, 'Tile de chão do chunk 6 deve existir após aproximação');
    assert.ok(streamEngine.enemies.length >= initialEnemyCount, 'Inimigos dos novos chunks devem ser injetados dinamicamente');

    // Avança até o final e confirma que os tiles streamados coincidem 100% com eagerA
    streamEngine.marioX = (streamEngine.level.width - 10) * 16;
    streamEngine.camera.x = streamEngine.marioX - 160;
    streamEngine.cameraX = streamEngine.camera.x;
    streamEngine.update(16.67);
    assert.equal(streamEngine.level.generatedChunkIndices?.length, streamEngine.level.totalChunks);
    for (let tx = 0; tx < eagerA.width; tx++) {
      for (let ty = 0; ty < eagerA.height; ty++) {
        assert.equal(
          streamEngine.level.tiles[ty][tx]?.type ?? null,
          eagerA.tiles[ty][tx]?.type ?? null,
          `Tile (${tx},${ty}) streamado deve coincidir exatamente com o determinístico da seed`
        );
      }
    }

    // 5. Todos os 5 biomas suportam seed + streaming + saída própria (Água -> cano superfície, Mansão -> porta externa, Castelo -> Bowser + Machado)
    for (let s = 1; s <= 5; s++) {
      const lvl = createEndlessLevel(777123, s, { eagerAllChunks: true });
      assert.equal(lvl.seed, 777123);
      // Conformidade R1.16.PX.4 em todos os 5 biomas
      for (const row of lvl.tiles) {
        for (const tile of row) {
          if (tile && tile.type !== 'exclam_yellow') {
            assert.equal(isPowerUpBoxContent(tile.content), false, `Bioma ${lvl.theme} não deve ter power-up em bloco não-[!]`);
          }
        }
      }
      if (lvl.theme === 'underwater') {
        assert.ok(lvl.dryFinishStartX !== undefined && lvl.dryFinishStartX > 0, 'Água infinita deve ter transição de superfície');
        assert.ok(lvl.pipeWarps?.some(pw => pw.type === 'down'), 'Água infinita deve ter cano de saída');
      } else if (lvl.theme === 'ghost_house') {
        assert.ok(lvl.dryFinishStartX !== undefined && lvl.dryFinishStartX > 0, 'Mansão infinita deve ter pátio externo');
        assert.ok(lvl.pipeWarps?.some(pw => pw.type === 'door'), 'Mansão infinita deve ter porta de saída para fora da mansão');
        assert.ok(lvl.enemies.some(e => e.type === 'boo' || e.type === 'dry_bones'), 'Mansão infinita deve gerar Boos/Dry Bones');
      } else if (lvl.theme === 'castle') {
        assert.ok(lvl.enemies.some(e => e.type === 'bowser'), 'Castelo infinito deve gerar Bowser na ponte');
      }
    }

    // 6. Dificuldade progressiva entre ciclos e preservação da mesma seed ao avançar estágios
    const p1 = EnemySpawnManager.getProfile(1, 'overworld');
    const p6 = EnemySpawnManager.getProfile(6, 'overworld');
    const p11 = EnemySpawnManager.getProfile(11, 'overworld');
    assert.ok(p6.speedMultiplier > p1.speedMultiplier && p11.speedMultiplier > p6.speedMultiplier);
    assert.ok(p6.baseSpawnChance > p1.baseSpawnChance);
    assert.ok(p6.dynamicIntervalFrames < p1.dynamicIntervalFrames);

    const chainEngine = createFreshEngine();
    chainEngine.loadLevel(createEndlessLevel('SEED-CHAIN-55', 1), true, false, false);
    const fixedSeed = chainEngine.endlessSeed;
    for (const expectedTheme of ['underground', 'underwater', 'ghost_house', 'castle', 'overworld'] as const) {
      chainEngine.advanceToNextLevel();
      assert.equal(chainEngine.endlessSeed, fixedSeed, 'Seed deve permanecer igual entre os 5 biomas do Modo Infinito');
      assert.equal(chainEngine.level.seed, fixedSeed);
      assert.equal(chainEngine.level.theme, expectedTheme);
    }

    // 7. Garante também que materialização manual extra em qualquer chunk é idempotente
    const idemp = createEndlessLevel(424242, 4); // ghost_house lazy
    const firstMat = materializeEndlessChunk(idemp, 4);
    const secondMat = materializeEndlessChunk(idemp, 4);
    assert.ok(firstMat !== null);
    assert.equal(secondMat, null, 'Re-materializar chunk já calculado deve ser idempotente (null)');
    materializeAllEndlessChunks(idemp);
    assert.equal(idemp.generatedChunkIndices?.length, idemp.totalChunks);

    // 8. UI & UpdatesModal contêm seletor de Seed, 5 biomas e changelog R1.19.35S.7
    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    assert.ok(settingsSrc.includes('endless-seed-input'));
    assert.ok(settingsSrc.includes('4 Mansão'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.19.35S.7'));

    // 9. Modo das 7 Fases (Singleplayer 7 Mundos): usa o mesmo sistema Seed+PRNG nos 5 biomas e nunca repete mapas entre jogos/entradas
    const spCallA = createSingleplayerLevel(1, 1);
    const spCallB = createSingleplayerLevel(1, 1);
    assert.notEqual(spCallA.seed, spCallB.seed, 'Entrar em um mapa do Modo 7 Fases sem seed fixa deve gerar seed diferente a cada vez');
    let spTileDiffs = 0;
    const minSpW = Math.min(spCallA.width, spCallB.width);
    for (let tx = 0; tx < minSpW; tx++) {
      for (let ty = 0; ty < 15; ty++) {
        if (spCallA.tiles[ty][tx]?.type !== spCallB.tiles[ty][tx]?.type) spTileDiffs++;
      }
    }
    assert.ok(spTileDiffs > 0 || spCallA.width !== spCallB.width, 'Nenhuma vez os mapas de createSingleplayerLevel serão iguais');

    // Mesma seed explícita continua reproduzindo exatamente o mesmo mundo nos 5 biomas (Overworld, Caverna, Água, Mansão, Castelo)
    const seededW2A = [1, 2, 3, 4, 5].map(st => createSingleplayerLevel(2, st, { seedOverride: 'W7-SEED-99' }));
    const seededW2B = [1, 2, 3, 4, 5].map(st => createSingleplayerLevel(2, st, { seedOverride: 'W7-SEED-99' }));
    assert.deepEqual(
      seededW2A.map(l => l.theme),
      ['overworld', 'underwater', 'underground', 'overworld', 'castle']
    );
    assert.equal(seededW2A[0].seed, seededW2B[0].seed);
    assert.deepEqual(seededW2A[1].pipeWarps, seededW2B[1].pipeWarps);
    assert.deepEqual(seededW2A[4].enemies, seededW2B[4].enemies);

    // Mansão (1-4) e Água (2-2) do Modo 7 Fases herdam porta externa e cano de superfície do sistema R1.19.35S.7
    const spGhost = createSingleplayerLevel(1, 4, { seedOverride: 'GHOST-77' });
    assert.equal(spGhost.theme, 'ghost_house');
    assert.ok(spGhost.dryFinishStartX !== undefined && spGhost.dryFinishStartX > 0);
    assert.ok(spGhost.pipeWarps?.some(pw => pw.type === 'door'));
    assert.equal(spGhost.wCoins?.length, 4);

    // Iniciar um novo jogo ou reiniciar no Modo 7 Fases gera nova seed inicial que alimenta todo o mundo
    const spGameEngine = createFreshEngine();
    spGameEngine.startSingleplayerCampaign(1, 1);
    const run1Seed = spGameEngine.singleplayerSeed;
    assert.ok(run1Seed > 0);
    assert.equal(spGameEngine.stats.endlessSeed, run1Seed);
    spGameEngine.advanceToNextLevel(); // 1-2 Caverna
    assert.equal(spGameEngine.singleplayerSeed, run1Seed);
    assert.equal(spGameEngine.level.theme, 'underground');
    assert.equal(spGameEngine.level.seed, run1Seed);

    spGameEngine.restartGame(); // Novo jogo gera seed totalmente diferente
    const run2Seed = spGameEngine.singleplayerSeed;
    assert.notEqual(run2Seed, run1Seed, 'Novo jogo no Modo 7 Fases deve gerar nova Seed');
  });

  await test('R1.24.12X.8: Botões Azul e Ciano usados não reaparecem antes de morrer, exceto nos Palácios dos Botões', () => {
    // 1. Fase comum: usar Botão Azul bloqueia novo spawn antes de morrer, mas preserva Ciano não usado
    const stageEngine = createFreshEngine();
    stageEngine.enemies = [];
    stageEngine.items = [];
    stageEngine.toggleDebugMode(true);
    stepEngine(stageEngine, 5);
    const yGround = stageEngine.marioY;

    const blue1 = stageEngine.spawnCarryableObject('p_switch_blue', stageEngine.marioX + 12, yGround);
    assert.ok(blue1, 'Botão Azul inicial deve aparecer na fase');
    stageEngine.marioX = blue1!.x;
    stageEngine.marioY = blue1!.y - 18;
    stageEngine.marioVy = 4.0;
    stageEngine.update(16.67);
    assert.equal(blue1!.pressed, true);
    assert.equal(stageEngine.usedPSwitchKindsBeforeDeath.has('p_switch_blue'), true);

    // Tentar criar outro Botão Azul antes de morrer deve ser bloqueado
    assert.equal(stageEngine.spawnCarryableObject('p_switch_blue', 120, yGround), null);
    stageEngine.debugPlaceIndex = GameEngine.DEBUG_PLACEABLES.findIndex(p => p.id === 'p_switch_blue');
    assert.equal(stageEngine.placeDebugItemAt(120, yGround), false);

    // Botão Ciano ainda não foi usado -> pode aparecer normalmente até ser usado
    const cyan1 = stageEngine.spawnCarryableObject('p_switch_cyan', 140, yGround);
    assert.ok(cyan1, 'Botão Ciano ainda não usado deve poder aparecer');
    stageEngine.marioX = cyan1!.x;
    stageEngine.marioY = cyan1!.y - 18;
    stageEngine.marioVy = 4.0;
    stageEngine.update(16.67);
    assert.equal(cyan1!.pressed, true);
    assert.equal(stageEngine.usedPSwitchKindsBeforeDeath.has('p_switch_cyan'), true);
    assert.equal(stageEngine.spawnCarryableObject('p_switch_cyan', 150, yGround), null);

    // 2. Retornar de subárea/warp sem morrer NÃO faz o botão usado reaparecer na fase
    const warpEngine = createFreshEngine();
    const w1Stage = createStandardSmwW1Fixture();
    warpEngine.startSmwStage(w1Stage, true);
    warpEngine.intermissionTimer = 0;
    warpEngine.enemies = [];
    stepEngine(warpEngine, 5);
    const w1Blue = warpEngine.carryables.find(c => c.kind === 'p_switch_blue');
    assert.ok(w1Blue, 'W-1 deve iniciar com seu Botão Azul');
    warpEngine.marioX = w1Blue!.x;
    warpEngine.marioY = w1Blue!.y - 18;
    warpEngine.marioVy = 4.0;
    warpEngine.update(16.67);
    assert.equal(w1Blue!.pressed, true);

    // Simula entrada e saída por cano de subárea sem morrer
    const toSecret = w1Stage.pipeWarps?.find(pw => pw.toLevel === 'smw-wiki-1-secret');
    assert.ok(toSecret, 'W-1 deve possuir warp para subárea secreta');
    (warpEngine as any).warpTarget = {
      toLevel: toSecret!.toLevel,
      toPos: { ...toSecret!.toPos },
    };
    (warpEngine as any).warpDir = 'down';
    (warpEngine as any).finishPipeWarp();
    assert.equal(warpEngine.level.id, 'smw-wiki-1-secret');

    const backToW1 = warpEngine.level.pipeWarps?.[0];
    assert.ok(backToW1, 'Subárea secreta deve possuir warp de volta para W-1');
    (warpEngine as any).warpTarget = {
      toLevel: backToW1!.toLevel,
      toPos: { ...backToW1!.toPos },
      targetHex: backToW1!.targetHex,
    };
    (warpEngine as any).warpDir = 'up';
    (warpEngine as any).finishPipeWarp();
    assert.equal(warpEngine.level.smwNodeId, 'wiki-1-overworld');
    assert.equal(
      warpEngine.carryables.some(c => c.kind === 'p_switch_blue'),
      false,
      'Botão Azul já usado não pode reaparecer ao retornar de subárea antes de morrer'
    );

    // 3. R1.02.1L4.4: Após morrer na fase, Botão Azul permanece desaparecido (uso único no cenário), enquanto o Ciano pode voltar
    const cySpawn = warpEngine.spawnCarryableObject('p_switch_cyan', w1Blue!.x + 24, w1Blue!.y);
    assert.ok(cySpawn);
    warpEngine.marioX = cySpawn!.x;
    warpEngine.marioY = cySpawn!.y - 18;
    warpEngine.marioVy = 4.0;
    warpEngine.update(16.67);
    assert.equal(warpEngine.usedPSwitchKindsBeforeDeath.has('p_switch_blue'), true);
    assert.equal(warpEngine.usedPSwitchKindsBeforeDeath.has('p_switch_cyan'), true);

    warpEngine.killMario(false);
    assert.equal(
      warpEngine.usedPSwitchKindsBeforeDeath.has('p_switch_blue'),
      true,
      'R1.02.1L4.4: Botão Azul já utilizado no cenário deve permanecer consumido após morrer'
    );
    assert.equal(
      warpEngine.usedPSwitchKindsBeforeDeath.has('p_switch_cyan'),
      false,
      'Botão Ciano deve resetar ao morrer na fase'
    );
    warpEngine.loadLevel(createStandardSmwW1Fixture(), false, true, false);
    assert.equal(
      warpEngine.carryables.some(c => c.kind === 'p_switch_blue'),
      false,
      'R1.02.1L4.4: Após morrer na fase, o Botão Azul usado na primeira vez não deve reaparecer no cenário'
    );

    // 4. Exceção: nos Palácios dos Botões, Azul e Ciano podem reaparecer mesmo antes de morrer
    for (const palaceId of [
      'wiki-switch-yellow',
      'wiki-switch-green',
      'wiki-switch-red',
      'wiki-switch-pink',
      'wiki-switch-blue',
    ] as const) {
      const palaceEngine = createFreshEngine();
      palaceEngine.startSmwStage(createSmwWikiWorldStage(palaceId), true);
      palaceEngine.intermissionTimer = 0;
      palaceEngine.enemies = [];
      palaceEngine.items = [];
      stepEngine(palaceEngine, 25);
      const palaceStartX = palaceEngine.marioX;
      const palaceGroundY = palaceEngine.marioY;
      assert.equal(palaceEngine.isSwitchPalaceLevel(), true, `${palaceId} deve ser reconhecido como Palácio dos Botões`);

      const pBlue = palaceEngine.spawnCarryableObject('p_switch_blue', palaceStartX + 12, palaceGroundY);
      assert.ok(pBlue);
      palaceEngine.marioX = pBlue!.x;
      palaceEngine.marioY = pBlue!.y - 18;
      palaceEngine.marioVy = 4.0;
      palaceEngine.update(16.67);
      assert.equal(pBlue!.pressed, true);
      assert.equal(palaceEngine.usedPSwitchKindsBeforeDeath.size, 0, `${palaceId} não deve bloquear botão azul`);
      assert.ok(
        palaceEngine.spawnCarryableObject('p_switch_blue', palaceStartX + 40, palaceGroundY),
        `${palaceId} deve permitir novo Botão Azul antes de morrer`
      );

      const pCyan = palaceEngine.spawnCarryableObject('p_switch_cyan', palaceStartX + 72, palaceGroundY);
      assert.ok(pCyan);
      palaceEngine.marioX = pCyan!.x;
      palaceEngine.marioY = pCyan!.y - 18;
      palaceEngine.marioVy = 4.0;
      palaceEngine.update(16.67);
      assert.equal(pCyan!.pressed, true);
      assert.ok(
        palaceEngine.spawnCarryableObject('p_switch_cyan', palaceStartX + 104, palaceGroundY),
        `${palaceId} deve permitir novo Botão Ciano antes de morrer`
      );
    }

    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.24.12X.8'));
  });

  await test('R1.25.145.9: Bullet Bill desaparece após passar pela tela e não fica congelado ao voltar a câmera', () => {
    // 1. Bullet Bill vindo da direita atravessa a tela, desaparece ao sair à esquerda e não reaparece congelado ao voltar a câmera
    const engine = createFreshEngine();
    const level = createBlankCustomLevel('BULLET-TEST', 'overworld', 90);
    engine.loadLevel(level, false, false, false);
    engine.intermissionTimer = 0;
    engine.items = [];
    engine.marioX = 340;
    engine.marioY = 176;
    engine.camera.snapTo(220, level.width * 16);
    engine.cameraX = engine.camera.x;

    const billLeft: Enemy = {
      id: 9501,
      type: 'bullet_bill',
      x: engine.cameraX + GameEngine.NES_WIDTH + 10,
      y: 96,
      vx: -2.2,
      vy: 0,
      width: 16,
      height: 16,
      alive: true,
      state: 'walk',
      stateTimer: 0,
      facing: 'left',
      animFrame: 0,
      animTimer: 0,
    };
    engine.enemies = [billLeft];

    // Avança frames enquanto Mario está parado; Bullet Bill entra e atravessa toda a tela para a esquerda
    let sawOnScreen = false;
    for (let i = 0; i < 160; i++) {
      engine.update(16.67);
      if (engine.enemies.some(e => e.id === billLeft.id && e.stateTimer > 0)) {
        sawOnScreen = true;
      }
      if (!engine.enemies.some(e => e.id === billLeft.id)) break;
    }
    assert.equal(sawOnScreen, true, 'Bullet Bill deve atravessar a tela antes de desaparecer');
    assert.equal(
      engine.enemies.some(e => e.id === billLeft.id),
      false,
      'Bullet Bill deve desaparecer da lista de inimigos após passar pela tela à esquerda'
    );

    // Volta a câmera para a esquerda: nenhum Bullet Bill congelado deve existir nem ser desenhado no canvas
    engine.controls.left = true;
    for (let i = 0; i < 80; i++) {
      engine.update(16.67);
    }
    engine.controls.left = false;
    assert.equal(engine.enemies.filter(e => e.type === 'bullet_bill').length, 0);

    let drawnBulletCount = 0;
    const mockCtx = {
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      rotate: () => {},
      drawImage: (img: unknown) => {
        if (img === (engine as any).atlas.bulletBill) drawnBulletCount++;
      },
    } as unknown as CanvasRenderingContext2D;
    (engine as any).renderEnemies(mockCtx);
    assert.equal(drawnBulletCount, 0, 'Bullet Bill já passado não pode ser desenhado congelado ao voltar a tela');

    // 2. Bullet Bill que já entrou na tela e sai pela direita (ex.: vx > 0 ou jogador recuando rápido) também desaparece
    engine.marioX = 420;
    engine.camera.snapTo(300, level.width * 16);
    engine.cameraX = engine.camera.x;
    const billRight: Enemy = {
      id: 9502,
      type: 'bullet_bill',
      x: engine.cameraX + 120,
      y: 96,
      vx: 2.2,
      vy: 0,
      width: 16,
      height: 16,
      alive: true,
      state: 'walk',
      stateTimer: 0,
      facing: 'right',
      animFrame: 0,
      animTimer: 0,
    };
    engine.enemies = [billRight];
    for (let i = 0; i < 100; i++) {
      engine.update(16.67);
      if (engine.enemies.length === 0) break;
    }
    assert.equal(
      engine.enemies.length,
      0,
      'Bullet Bill que passa pela direita da tela também deve desaparecer sem congelar'
    );

    // 3. Mesmo um inimigo morto sem estado flipped/squashed nunca é desenhado em renderEnemies
    const deadZombieBill: Enemy = {
      id: 9503,
      type: 'bullet_bill',
      x: engine.camera.renderX + 64,
      y: 96,
      vx: -2.2,
      vy: 0,
      width: 16,
      height: 16,
      alive: false,
      state: 'walk',
      stateTimer: 10,
      facing: 'left',
      animFrame: 0,
      animTimer: 0,
    };
    engine.enemies = [deadZombieBill];
    drawnBulletCount = 0;
    (engine as any).renderEnemies(mockCtx);
    assert.equal(drawnBulletCount, 0, 'renderEnemies não deve desenhar Bullet Bill com alive=false');

    // 4. Bullet Bill ainda distante à frente aguarda aproximação antes de disparar
    engine.marioX = 64;
    engine.camera.snapTo(0, level.width * 16);
    engine.cameraX = 0;
    const farBill: Enemy = {
      id: 9504,
      type: 'bullet_bill',
      x: 700,
      y: 96,
      vx: -2.2,
      vy: 0,
      width: 16,
      height: 16,
      alive: true,
      state: 'walk',
      stateTimer: 0,
      facing: 'left',
      animFrame: 0,
      animTimer: 0,
    };
    engine.enemies = [farBill];
    engine.update(16.67);
    assert.equal(engine.enemies.length, 1);
    assert.equal(engine.enemies[0].alive, true);
    assert.equal(engine.enemies[0].x, 700);

    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.25.145.9'));
  });

  await test('R1.25..1O7.9: Upload de fases JSON no Firebase com Login Google e Novo Modo Comunidade', () => {
    // 1. Constrói fase customizada completa no editor e verifica serialização nativa para Firestore + round-trip
    const customStage = createBlankCustomLevel('FASE NUVEM TESTE COMUNIDADE LONGA', 'ghost_house', 70);
    customStage.hexId = '00D7';
    customStage.entryType = 'pipe';
    customStage.entryPipeDir = 'right';
    customStage.useBonusBackdrop = true;
    customStage.musicTrack = 'ghost_house';
    customStage.enemySpeedMultiplier = 1.3;
    customStage.tiles[9][10] = { type: 'question', content: 'coin', coinsLeft: 3, bumpOffset: 0, bumpVel: 0 };
    customStage.tiles[9][12] = { type: 'question', content: '1up', bumpOffset: 0, bumpVel: 0, invisible: true };
    customStage.enemies.push({ type: 'boo', x: 240, y: 120 });
    customStage.coins.push({ x: 160, y: 140 });
    assert.equal(placeWCoinInLevel(customStage, 15, 8), true);
    assert.equal(placeMidwayCheckpointInLevel(customStage, 30, 12), true);
    assert.equal(
      placeWarpPipeInLevel(customStage, 20, 12, {
        dir: 'right',
        toLevel: 'hex:00D0',
        targetHex: '00D0',
        toPos: { x: 48, y: 176 },
        entryMode: 'pipe',
        destPipeDir: 'right',
      }),
      true
    );
    customStage.keyholes = [{ x: 35 * 16, y: 12 * 16 }];
    customStage.carryables = [{ kind: 'key', x: 32 * 16, y: 12 * 16 }];

    // Simula upload após exportação/reimportação JSON do editor
    const exportedJson = serializeLevelToFileJson(customStage);
    const parsedFromJson = parseImportedLevelFile(exportedJson);

    const docPayload = buildCommunityLevelDocument(
      parsedFromJson,
      { uid: 'google_uid_123', displayName: 'Criador Teste', photoUrl: 'https://example.com/avatar.png' },
      { levelId: 'lvl_test_001', description: 'Desafio feito no editor para comunidade!' }
    );

    assert.equal(docPayload.levelId, 'lvl_test_001');
    assert.equal(docPayload.authorUid, 'google_uid_123');
    assert.equal(docPayload.authorName, 'Criador Teste');
    assert.ok(docPayload.title.length <= COMMUNITY_TITLE_MAX_LEN);
    assert.ok(docPayload.description.length <= COMMUNITY_DESC_MAX_LEN);
    assert.equal(docPayload.theme, 'ghost_house');
    assert.equal(docPayload.playsCount, 0);
    assert.equal(docPayload.clearsCount, 0);
    assert.equal(docPayload.published, true);
    assert.ok(docPayload.levelPayload.blocks.length > 0 && docPayload.levelPayload.blocks.length <= COMMUNITY_MAX_BLOCKS);

    // Nenhum valor undefined pode vazar para o Firestore (setDoc/updateDoc rejeitaria)
    const assertNoUndefined = (obj: unknown, pathLabel: string) => {
      if (obj === undefined) {
        assert.fail(`Valor undefined encontrado em ${pathLabel}`);
      }
      if (Array.isArray(obj)) {
        obj.forEach((item, idx) => assertNoUndefined(item, `${pathLabel}[${idx}]`));
      } else if (obj && typeof obj === 'object') {
        for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
          assertNoUndefined(v, `${pathLabel}.${k}`);
        }
      }
    };
    assertNoUndefined(docPayload, 'CommunityLevelDocument');

    // Reconstrói registro como vindo do Firestore e valida fidelidade dos tiles/entidades
    const record = firestoreDocToCommunityLevel('lvl_test_001', docPayload as unknown as Record<string, unknown>);
    assert.equal(record.docId, 'lvl_test_001');
    assert.equal(record.level.isCustom, true);
    assert.equal(record.level.hexId, '00D7');
    assert.equal(record.level.entryType, 'pipe');
    assert.equal(record.level.entryPipeDir, 'right');
    assert.equal(record.level.useBonusBackdrop, true);
    assert.equal(record.level.tiles[9][10]?.coinsLeft, 3);
    assert.equal(record.level.tiles[9][12]?.invisible, true);
    assert.equal(record.level.wCoins?.length, 1);
    assert.equal(record.level.checkpoints?.length, 1);
    assert.equal(record.level.pipeWarps?.[0].targetHex, '00D0');
    assert.equal(record.level.keyholes?.length, 1);
    assert.equal(record.level.carryables?.length, 1);

    // 2. Motor executa fase da comunidade em modo 'community', registra vitória no callback e reinicia no mesmo modo
    const commEngine = createFreshEngine();
    let clearedDocId = '';
    commEngine.onCommunityStageCompleted = (docId) => {
      clearedDocId = docId;
    };
    commEngine.playCommunityLevel(record.level, {
      docId: record.docId,
      authorName: record.authorName,
    });
    assert.equal(commEngine.gameMode, 'community');
    assert.equal(commEngine.communityLevelId, 'lvl_test_001');
    assert.equal(commEngine.communityLevelAuthor, 'Criador Teste');
    assert.equal(commEngine.level.isCustom, true);
    assert.equal(commEngine.isGameStarted, true);

    commEngine.advanceToNextLevel();
    assert.equal(commEngine.isCampaignVictory, true);
    assert.equal(clearedDocId, 'lvl_test_001');

    commEngine.restartGame();
    assert.equal(commEngine.gameMode, 'community');
    assert.equal(commEngine.communityLevelId, 'lvl_test_001');
    assert.equal(commEngine.isCampaignVictory, false);

    // 3. Verifica integração na UI (CommunityLevelsModal, Editor upload em nuvem, GameCanvas, SettingsModal e UpdatesModal)
    const commModalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CommunityLevelsModal.tsx'), 'utf8');
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');

    assert.ok(commModalSrc.includes('signInWithGoogle'));
    assert.ok(commModalSrc.includes('uploadJsonLevelToFirebase'));
    assert.ok(commModalSrc.includes('MODO COMUNIDADE'));
    assert.ok(editorSrc.includes('uploadLevelToFirebase'));
    assert.ok(editorSrc.includes('Publicar Nuvem'));
    assert.ok(editorSrc.includes('signInWithGoogle'));
    assert.ok(canvasSrc.includes('CommunityLevelsModal'));
    assert.ok(canvasSrc.includes('COMUNIDADE'));
    assert.ok(canvasSrc.includes('recordCommunityLevelClear'));
    assert.ok(settingsSrc.includes('Modo Comunidade'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.25..1O7.9'));
  });

  await test('R1.25.21X.9: Cano da Caverna (e qualquer troca de tela no Modo World) mantém o Modo World, abre próximo caminho e chaves abrem rotas alternativas', () => {
    // 1. Caverna (W-2) possui cano para hex:0200 mantendo suas configurações originais
    const cavernaStage = createSmwWikiWorldStage('wiki-2-caverna');
    assert.equal(cavernaStage.smwNodeId, 'wiki-2-caverna');
    const exitPipe = cavernaStage.pipeWarps?.find(pw => pw.targetHex === '0200' || pw.toLevel === 'hex:0200');
    assert.ok(exitPipe, 'Caverna (W-2) deve manter o cano original para hex:0200');

    const engine = createFreshEngine();
    let completedEvent: { nodeId: string; secretExit?: boolean } | null = null;
    engine.onSmwStageCompleted = (nodeId, meta) => {
      completedEvent = { nodeId, secretExit: meta?.secretExit };
    };
    engine.startSmwStage(cavernaStage, true);
    engine.intermissionTimer = 0;
    engine.enemies = [];

    // Simula entrada no cano da Caverna -> tela hex:0200
    (engine as any).warpTarget = {
      toLevel: exitPipe!.toLevel,
      targetHex: exitPipe!.targetHex,
      toPos: { ...exitPipe!.toPos },
      entryMode: exitPipe!.entryMode,
      destPipeDir: exitPipe!.destPipeDir,
    };
    (engine as any).warpDir = exitPipe!.type;
    (engine as any).finishPipeWarp();

    assert.equal(engine.level.hexId, '0200', 'Deve carregar a tela de destino hex:0200');
    assert.equal(engine.gameMode, 'smw_world_map', 'Trocar de tela pelo cano NÃO pode sair do Modo World para o modo tradicional');
    assert.equal(engine.getActiveSmwNodeId(), 'wiki-2-caverna', 'Tela hex:0200 deve permanecer vinculada ao nó wiki-2-caverna');
    assert.equal(engine.level.smwNodeId, 'wiki-2-caverna');
    assert.equal(engine.level.isCustom, false);
    assert.equal(engine.endlessStage, 0);

    // Cruza o Goal Gate e entra no castelo da tela 0200 -> conclui W-2 no Modo World em vez de ir para createEndlessLevel
    engine.enemies = [];
    engine.marioState = 'idle';
    engine.marioGrounded = true;
    engine.marioX = engine.level.flagX;
    engine.marioY = 176;
    stepEngine(engine, 2);
    assert.equal(engine.marioState, 'castle_walk', 'Deve ativar o Goal Gate da tela 0200 normalmente');
    engine.stats.time = 0;
    stepEngine(engine, 260);

    assert.deepEqual(
      completedEvent,
      { nodeId: 'wiki-2-caverna', secretExit: false },
      'Finalizar a fase pela segunda tela (0200) deve concluir wiki-2-caverna no Modo World'
    );
    assert.equal(engine.gameMode, 'smw_world_map');
    assert.equal(engine.endlessStage, 0);

    // 2. Reiniciar após entrar na segunda tela (0200) também permanece no Modo World (wiki-2-caverna)
    const restartEngine = createFreshEngine();
    restartEngine.startSmwStage(createSmwWikiWorldStage('wiki-2-caverna'), true);
    (restartEngine as any).warpTarget = {
      toLevel: exitPipe!.toLevel,
      targetHex: exitPipe!.targetHex,
      toPos: { ...exitPipe!.toPos },
      entryMode: exitPipe!.entryMode,
      destPipeDir: exitPipe!.destPipeDir,
    };
    (restartEngine as any).warpDir = exitPipe!.type;
    (restartEngine as any).finishPipeWarp();
    assert.equal(restartEngine.level.hexId, '0200');
    restartEngine.restartGame();
    assert.equal(restartEngine.gameMode, 'smw_world_map');
    assert.equal(restartEngine.getActiveSmwNodeId(), 'wiki-2-caverna');
    assert.equal(restartEngine.level.smwNodeId, 'wiki-2-caverna');

    // 3. Qualquer fase passada no Modo World abre o caminho para a próxima e chaves abrem rotas alternativas
    let progress: SmwBetaProgress = {
      clearedNodeIds: [],
      secretClearedNodeIds: [],
      selectedNodeId: 'wiki-1-overworld',
      storySeen: true,
      yellowSwitchUnlocked: false,
    };

    // Chave + fechadura em W-1 abre rota alternativa (Palácio Amarelo) mantendo W-2 bloqueada até saída normal
    progress = applySmwStageCompletion(progress, 'wiki-1-overworld', { secretExit: true });
    assert.equal(isSmwNodeUnlocked('wiki-switch-yellow', progress), true);
    assert.equal(isSmwNodeUnlocked('wiki-2-caverna', progress), false);
    assert.equal(progress.selectedNodeId, 'wiki-switch-yellow');

    // Palácio Amarelo concluído
    progress = applySmwStageCompletion(progress, 'wiki-switch-yellow', { secretExit: false });
    assert.equal(progress.yellowSwitchUnlocked, true);

    // Passando W-1..W-4 abre o caminho sequencial para W-2 -> W-3 -> W-4 -> W-5
    progress = applySmwStageCompletion(progress, 'wiki-1-overworld', { secretExit: false });
    assert.equal(isSmwNodeUnlocked('wiki-2-caverna', progress), true);
    assert.equal(progress.selectedNodeId, 'wiki-2-caverna');

    progress = applySmwStageCompletion(progress, 'wiki-2-caverna', { secretExit: false });
    assert.equal(isSmwNodeUnlocked('wiki-3-agua', progress), true);
    assert.equal(progress.selectedNodeId, 'wiki-3-agua');

    progress = applySmwStageCompletion(progress, 'wiki-3-agua', { secretExit: false });
    assert.equal(isSmwNodeUnlocked('wiki-4-mansao', progress), true);
    assert.equal(progress.selectedNodeId, 'wiki-4-mansao');

    // Mansão (W-4) mantém chave/fechadura funcionando e libera caminho para W-5
    progress = applySmwStageCompletion(progress, 'wiki-4-mansao', { secretExit: true });
    assert.ok(progress.secretClearedNodeIds?.includes('wiki-4-mansao'));
    assert.equal(isSmwNodeUnlocked('wiki-5-castelo', progress), true);
    assert.equal(progress.selectedNodeId, 'wiki-5-castelo');

    progress = applySmwStageCompletion(progress, 'wiki-5-castelo', { secretExit: false });
    assert.ok(progress.clearedNodeIds.includes('wiki-5-castelo'));

    // 4. Testar fase personalizada no Editor com cano para hex:0200 também mantém o fluxo personalizado ao finalizar
    const editorStage = createBlankCustomLevel('EDITOR-WARP-PIPE', 'underground', 80);
    editorStage.pipeWarps = [
      {
        from: { x: 160, y: 160, width: 32, height: 16 },
        toLevel: 'hex:0200',
        targetHex: '0200',
        toPos: { x: 32, y: 0 },
        type: 'down',
        entryMode: 'pipe',
        destPipeDir: 'up',
      },
    ];
    const editorEngine = createFreshEngine();
    editorEngine.playCustomLevel(editorStage, true);
    (editorEngine as any).warpTarget = {
      toLevel: 'hex:0200',
      targetHex: '0200',
      toPos: { x: 32, y: 0 },
      entryMode: 'pipe',
      destPipeDir: 'up',
    };
    (editorEngine as any).warpDir = 'down';
    (editorEngine as any).finishPipeWarp();
    assert.equal(editorEngine.level.hexId, '0200');
    editorEngine.advanceToNextLevel();
    assert.equal(editorEngine.endlessStage, 0, 'Ao vencer fase do Editor via cano hex:0200 não pode cair no modo infinito/tradicional');
    assert.equal(editorEngine.level.id, editorStage.id, 'Deve retornar à fase personalizada em edição');

    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.25.21X.9'));
  });

  await test('R1.26.280.0: World Editor SMB3 (JSON editável e carregável com linhas retas) e funções Lunar Magic ausentes no Editor', () => {
    // 1. world-map.json padrão carrega corretamente com design SMB3 e caminhos em linha reta
    const defaultWorld = getDefaultWorldMapJson();
    assert.equal(defaultWorld.format, 'smb-world-map');
    assert.equal(defaultWorld.design, 'smb3');
    assert.ok(defaultWorld.islands.length >= 2);
    assert.ok(SMW_PATH_SEGMENTS.length >= 5);
    assert.ok(SMW_ISLAND2_PATH_SEGMENTS.length >= 2);

    for (const seg of [...SMW_PATH_SEGMENTS, ...SMW_ISLAND2_PATH_SEGMENTS]) {
      assert.ok(
        seg.waypoints && seg.waypoints.length >= 2,
        'Caminho SMB3 deve possuir pelo menos 2 waypoints'
      );
      const d = buildStraightPathSvgData(seg);
      assert.ok(
        d.startsWith('M ') && d.includes(' L '),
        `Caminho ${seg.fromId}->${seg.toId} deve usar comandos retos M/L`
      );
      assert.ok(!d.includes(' C ') && !d.includes(' Q '), 'Caminho SMB3 não pode usar curvas Bezier');
    }

    const orth = buildOrthogonalWaypoints([10, 20], [50, 70], 'hv');
    assert.equal(orth.length, 3);
    assert.deepEqual(orth[1], [50, 20]);
    const midPt = evaluateSmwPathSegment(
      {
        fromId: 'a',
        toId: 'b',
        fromOrder: 0,
        toOrder: 1,
        p0: [10, 20],
        c1: [50, 20],
        c2: [50, 20],
        p1: [50, 70],
        waypoints: orth,
        lineStyle: 'orthogonal',
      },
      0.5
    );
    assert.ok(midPt.x >= 40 && Math.abs(midPt.y - 20) < 12, 'Interpolação linear deve seguir a linha reta');

    // 2. Roundtrip JSON editável do Mundo + resolução de estágios customizados / hex
    const customStage = createBlankCustomLevel('MUNDO-CUSTOM', 'overworld', 80);
    customStage.id = 'custom-world-stage-1';
    defaultWorld.islands[0].nodes.push({
      id: 'wiki-custom-branch',
      order: 6,
      code: 'X1',
      title: 'Rota Editada',
      subtitle: 'Via Editor do Mundo',
      theme: 'overworld',
      nodeKind: 'stage',
      stageKey: `custom:${customStage.id}`,
      mapX: 88,
      mapY: 78,
      unlocksAfterSecretNodeId: 'wiki-2-caverna',
    });
    const branchWp = buildOrthogonalWaypoints([40, 50], [88, 78], 'vh');
    defaultWorld.islands[0].paths.push({
      fromId: 'wiki-2-caverna',
      toId: 'wiki-custom-branch',
      fromOrder: 2,
      toOrder: 6,
      p0: [40, 50],
      c1: branchWp[1],
      c2: branchWp[1],
      p1: [88, 78],
      isSecretRoute: true,
      waypoints: branchWp,
      lineStyle: 'orthogonal',
    });

    const serializedWorld = serializeWorldMapToJson(defaultWorld);
    const parsedWorld = parseWorldMapJson(serializedWorld);
    assert.equal(parsedWorld.design, 'smb3');
    const customBranchNode = parsedWorld.islands[0].nodes.find(n => n.id === 'wiki-custom-branch');
    assert.ok(customBranchNode);

    const resolvedCustomStage = resolveWorldStageForNode(
      customBranchNode!,
      [customStage],
      parsedWorld.islands[0].name
    );
    assert.equal(resolvedCustomStage.name, 'MUNDO-CUSTOM');
    assert.equal(resolvedCustomStage.smwNodeId, 'wiki-custom-branch');

    const resolvedHexNodeStage = resolveWorldStageForNode(
      {
        id: 'hex-node-test',
        order: 1,
        code: 'H1',
        title: 'Hex Stage',
        subtitle: 'Teste',
        theme: 'underground',
        stageKey: 'hex:0200',
        mapX: 20,
        mapY: 50,
      },
      [],
      'Mundo Teste'
    );
    assert.equal(resolvedHexNodeStage.hexId, '0200');
    assert.equal(resolvedHexNodeStage.smwNodeId, 'hex-node-test');

    let customProgress: SmwBetaProgress = {
      clearedNodeIds: ['wiki-1-overworld'],
      secretClearedNodeIds: [],
      selectedNodeId: 'wiki-2-caverna',
      storySeen: true,
      yellowSwitchUnlocked: false,
    };
    assert.equal(isSmwNodeUnlocked('wiki-custom-branch', customProgress, parsedWorld.islands[0].nodes), false);
    customProgress = applySmwStageCompletion(
      customProgress,
      'wiki-2-caverna',
      { secretExit: true },
      parsedWorld.islands[0].nodes
    );
    assert.equal(isSmwNodeUnlocked('wiki-custom-branch', customProgress, parsedWorld.islands[0].nodes), true);

    assert.throws(() => parseWorldMapJson('{"invalid": true}'));

    // 3. Funções Lunar Magic: Shift, Replace Block, Mirror, Clear Screen
    const lmLevel = createBlankCustomLevel('LUNAR-TOOLS', 'overworld', 64);
    lmLevel.tiles[10][4] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    lmLevel.tiles[10][5] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    lmLevel.coins.push({ x: 4 * 16 + 8, y: 9 * 16 });
    lmLevel.enemies.push({ type: 'goomba', x: 6 * 16, y: 12 * 16, facing: 'right' });

    shiftLevelTiles(lmLevel, 2, -1);
    assert.equal(lmLevel.tiles[9][6]?.type, 'brick', 'Shift +2,-1 deve mover tijolo de (4,10) para (6,9)');
    assert.equal(lmLevel.tiles[10][4], null);
    assert.equal(lmLevel.coins[0].x, 6 * 16 + 8);
    assert.equal(lmLevel.coins[0].y, 8 * 16);

    const replaced = replaceTileTypeInLevel(lmLevel, 'brick', 'hard_block');
    assert.equal(replaced, 2);
    assert.equal(lmLevel.tiles[9][6]?.type, 'hard_block');

    mirrorLevelHorizontally(lmLevel);
    assert.equal(
      lmLevel.tiles[9][lmLevel.width - 1 - 6]?.type,
      'hard_block',
      'Espelhamento deve refletir o bloco para X = width - 1 - 6'
    );

    clearLevelScreenAt(lmLevel, 0, true);
    assert.ok(lmLevel.tiles[13][2]?.type === 'ground', 'Limpar tela preservando chão deve manter linha 13');
    assert.equal(lmLevel.tiles[9][2], null);

    // 4. Comportamento na engine: enemy.facing, lowGravity e lockLeftScroll
    const lmStage = createBlankCustomLevel('LM-ENGINE', 'overworld', 80);
    lmStage.lowGravity = true;
    lmStage.lockLeftScroll = true;
    lmStage.enemies = [
      { type: 'goomba', x: 160, y: 192, facing: 'right' },
      { type: 'goomba', x: 224, y: 192, facing: 'left' },
    ];

    const lmEngine = createFreshEngine();
    lmEngine.playCustomLevel(lmStage, true);
    assert.ok(lmEngine.enemies[0].vx > 0, 'Inimigo com facing="right" deve iniciar andando para a direita');
    assert.ok(lmEngine.enemies[1].vx < 0, 'Inimigo com facing="left" deve iniciar andando para a esquerda');

    // Testa lowGravity vs gravidade padrão
    const normalStage = createBlankCustomLevel('NORMAL-GRAV', 'overworld', 80);
    const normalEngine = createFreshEngine();
    normalEngine.playCustomLevel(normalStage, true);
    normalEngine.intermissionTimer = 0;
    lmEngine.intermissionTimer = 0;
    normalEngine.marioY = 40;
    normalEngine.marioVy = 0;
    normalEngine.marioGrounded = false;
    lmEngine.marioY = 40;
    lmEngine.marioVy = 0;
    lmEngine.marioGrounded = false;
    stepEngine(normalEngine, 12);
    stepEngine(lmEngine, 12);
    assert.ok(
      lmEngine.marioVy < normalEngine.marioVy,
      'Gravidade Lunar (lowGravity) deve resultar em velocidade de queda menor'
    );

    // Testa lockLeftScroll
    lmEngine.cameraX = 240;
    lmEngine.marioX = 240;
    lmEngine.marioGrounded = true;
    lmEngine.controls.left = true;
    stepEngine(lmEngine, 20);
    assert.ok(lmEngine.cameraX >= 240, 'lockLeftScroll não deve permitir que a câmera recue para a esquerda');
    assert.ok(lmEngine.marioX >= 240, 'lockLeftScroll impede Mario de sair pela esquerda da câmera travada');

    // Roundtrip de serialização de nível preserva facing, lowGravity e lockLeftScroll
    const exportedJson = serializeLevelToFileJson(lmStage);
    const reimported = parseImportedLevelFile(exportedJson);
    assert.equal(reimported.lowGravity, true);
    assert.equal(reimported.lockLeftScroll, true);
    assert.equal(reimported.enemies[0].facing, 'right');

    // 5. Verificações de UI e integração
    const boardSvgSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/Smb3WorldBoardSvg.tsx'), 'utf8');
    const worldEditorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/WorldEditorPanel.tsx'), 'utf8');
    const smwMapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SmwOverworldMap.tsx'), 'utf8');
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');

    assert.ok(boardSvgSrc.includes('buildStraightPathSvgData'));
    assert.ok(worldEditorSrc.includes('Smb3WorldBoardSvg'));
    assert.ok(worldEditorSrc.includes('Exportar Mundo JSON'));
    assert.ok(worldEditorSrc.includes('Aplicar &amp; Jogar Mundo') || worldEditorSrc.includes('Aplicar & Jogar Mundo'));
    assert.ok(smwMapSrc.includes('Smb3WorldBoardSvg'));
    assert.ok(smwMapSrc.includes('Mundo JSON'));
    assert.ok(editorSrc.includes('EDITOR DO MUNDO (SMB3)'));
    assert.ok(editorSrc.includes('shiftLevelTiles'));
    assert.ok(editorSrc.includes('mirrorLevelHorizontally'));
    assert.ok(editorSrc.includes('replaceTileTypeInLevel'));
    assert.ok(editorSrc.includes('clearLevelScreenAt'));
    assert.ok(editorSrc.includes('Gravidade Lunar (Baixa)'));
    assert.ok(editorSrc.includes('Travar Retorno da Câmera'));
    assert.ok(editorSrc.includes('Testar Desta Tela'));
    assert.ok(canvasSrc.includes('resolveWorldStageForNode'));
    assert.ok(canvasSrc.includes('worldMapConfig'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.26.280.0'));
  });

  await test('R1.26.1J9.0 + R1.08.OM.02: 9 Mundos + 9 Submundos (18 mapas) em JSON de coordenadas e edição estilo Lunar Magic', () => {
    // 1. Verificar arquivos JSON individuais em src/game/worldLevels/worlds/
    const worldsDir = path.resolve(process.cwd(), 'src/game/worldLevels/worlds');
    for (let i = 1; i <= 9; i++) {
      assert.ok(fs.existsSync(path.join(worldsDir, `world-${i}.json`)), `Falta world-${i}.json`);
      assert.ok(fs.existsSync(path.join(worldsDir, `subworld-${i}.json`)), `Falta subworld-${i}.json`);
    }
    assert.equal(Object.keys(WORLD_JSON_FILES_REGISTRY).length, 18);

    // 2. Verificar pacote padrão completo: 9 Mundos Principais + 9 Submundos vinculados
    const worldPack = getDefaultWorldMapJson();
    assert.equal(worldPack.islands.length, 18);
    const mainWorlds = getMainWorlds(worldPack);
    const subworlds = getSubworlds(worldPack);
    assert.equal(mainWorlds.length, 9);
    assert.equal(subworlds.length, 9);
    assert.equal(LM_OVERWORLD_GRID_COLS, 25);
    assert.equal(LM_OVERWORLD_GRID_ROWS, 20);

    for (const mainWorld of mainWorlds) {
      assert.equal(mainWorld.playable, true);
      assert.ok(mainWorld.nodes.length >= 5);
      const linkedSub = getLinkedSubworld(worldPack, mainWorld.id);
      assert.ok(linkedSub, `Submundo vinculado ausente para ${mainWorld.id}`);
      assert.equal(linkedSub.playable, true);
      assert.equal(linkedSub.parentWorldId, mainWorld.id);
      const backParent = getLinkedParentWorld(worldPack, linkedSub.id);
      assert.equal(backParent?.id, mainWorld.id);

      // Cada mundo principal e submundo deve conter portal bidirecional e coordenadas LM (gridX, gridY)
      const mainPortal = mainWorld.nodes.find(n => isSmwPortalNode(n));
      const subPortal = linkedSub.nodes.find(n => isSmwPortalNode(n));
      assert.ok(mainPortal && mainPortal.targetIslandId === linkedSub.id, `Portal para submundo ausente em ${mainWorld.id}`);
      assert.ok(subPortal && subPortal.targetIslandId === mainWorld.id, `Portal de retorno ausente em ${linkedSub.id}`);

      for (const node of [...mainWorld.nodes, ...linkedSub.nodes]) {
        assert.ok(node.mapX >= 0 && node.mapX <= 100);
        assert.ok(node.mapY >= 0 && node.mapY <= 100);
        assert.ok(typeof node.gridX === 'number' && node.gridX >= 0 && node.gridX <= LM_OVERWORLD_GRID_COLS);
        assert.ok(typeof node.gridY === 'number' && node.gridY >= 0 && node.gridY <= LM_OVERWORLD_GRID_ROWS);
      }
    }

    // 3. Conversão bidirecional de coordenadas LM Grid <-> % e JSON individual editável
    const pct = gridCoordToPercent(12, 10);
    assert.equal(pct.mapX, 48);
    assert.equal(pct.mapY, 50);
    const grid = percentToGridCoord(48, 50);
    assert.equal(grid.gridX, 12);
    assert.equal(grid.gridY, 10);

    const world3 = mainWorlds.find(w => w.id === 'world-3')!;
    const singleJsonText = serializeSingleWorldToJson(world3);
    const parsedSingle = parseSingleWorldJson(singleJsonText);
    assert.equal(parsedSingle.id, 'world-3');
    assert.equal(parsedSingle.worldType, 'main');

    // Editar coordenadas no JSON individual e mesclar de volta no pacote
    const parsedRawSingle = JSON.parse(singleJsonText);
    const editedSingle = parseSingleWorldJson(
      JSON.stringify({
        ...parsedRawSingle,
        nodes: world3.nodes.map((n, idx) =>
          idx === 0 ? { ...n, gridX: 5, gridY: 14, mapX: undefined, mapY: undefined } : n,
        ),
      }),
    );
    assert.equal(editedSingle.nodes[0].gridX, 5);
    assert.equal(editedSingle.nodes[0].gridY, 14);
    assert.equal(editedSingle.nodes[0].mapX, 20);
    assert.equal(editedSingle.nodes[0].mapY, 70);

    const mergedPack = mergeSingleWorldIntoPack(worldPack, editedSingle);
    assert.equal(mergedPack.islands.length, 18);
    assert.equal(mergedPack.islands.find(i => i.id === 'world-3')?.nodes[0].mapX, 20);

    // parseWorldMapJson também deve aceitar diretamente um JSON individual de mundo
    const wrappedFromSingle = parseWorldMapJson(singleJsonText);
    assert.equal(wrappedFromSingle.islands.length, 1);
    assert.equal(wrappedFromSingle.defaultIslandId, 'world-3');

    // 4. Verificações de UI para camadas estilo Lunar Magic, grade e portais Mundo <-> Submundo
    const boardSvgSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/Smb3WorldBoardSvg.tsx'), 'utf8');
    const worldEditorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/WorldEditorPanel.tsx'), 'utf8');
    const smwMapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SmwOverworldMap.tsx'), 'utf8');
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');

    assert.ok(boardSvgSrc.includes('showCoordinateGrid'));
    assert.ok(boardSvgSrc.includes('onDecorPointerDown'));
    assert.ok(worldEditorSrc.includes('Camada 1 · Terreno & Cenário'));
    assert.ok(worldEditorSrc.includes('Camada 2 · Rotas & Eventos'));
    assert.ok(worldEditorSrc.includes('Grade LM (25×20)'));
    assert.ok(worldEditorSrc.includes('JSON Mapa'));
    assert.ok(worldEditorSrc.includes('Exportar Mundo JSON'));
    assert.ok(smwMapSrc.includes('Ir para Submundo'));
    assert.ok(smwMapSrc.includes('Voltar ao Mundo'));
    assert.ok(smwMapSrc.includes('ENTRAR NO PORTAL'));
    assert.ok(canvasSrc.includes('targetNodeId'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.26.1J9.0'));
  });

  await test('R1.24.AE.8: Novos blocos (grama, terra e biomas), 5 novos temas no Modo World e atribuição de fase por Hexadecimal (SMB3)', () => {
    const newTiles: TileType[] = [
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
    ];

    // 1. Todos os 11 novos blocos existem no SpriteAtlas, são sólidos e sobrevivem ao round-trip JSON
    const atlas = SpriteAtlas.get();
    const spriteFields: (keyof SpriteAtlas)[] = [
      'tileGrassGround',
      'tileDirt',
      'tileSandGround',
      'tileSandstoneBrick',
      'tileSnowGround',
      'tileIceBlock',
      'tileWoodPlank',
      'tileMossStone',
      'tileCloudBlock',
      'tileObsidianBrick',
      'tileNoteBlock',
    ];
    for (const field of spriteFields) {
      assert.ok(atlas[field], `SpriteAtlas deve possuir ${String(field)}`);
    }

    const customStage = createBlankCustomLevel('BLOCOS NOVOS', 'forest', 40);
    const tileMap = new TileMap(customStage);
    newTiles.forEach((tileType, idx) => {
      assert.equal(tileMap.isSolidTile(tileType), true, `TileMap deve tratar ${tileType} como sólido`);
      customStage.tiles[10][4 + idx] = { type: tileType, content: 'none', bumpOffset: 0, bumpVel: 0 };
    });
    const reimported = parseImportedLevelFile(serializeLevelToFileJson(customStage));
    assert.equal(reimported.theme, 'forest');
    newTiles.forEach((tileType, idx) => {
      assert.equal(reimported.tiles[10][4 + idx]?.type, tileType);
    });

    // 2. Física do note_block (quique vertical) e ice_block (atrito baixo escorregadio)
    const noteLevel = createBlankCustomLevel('TESTE NOTA', 'sky', 40);
    noteLevel.tiles[12][6] = { type: 'note_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    const noteEngine = createFreshEngine();
    noteEngine.playCustomLevel(noteLevel, false);
    noteEngine.intermissionTimer = 0;
    noteEngine.enemies = [];
    noteEngine.marioX = 6 * 16 + 2;
    noteEngine.marioY = 12 * 16 - 18;
    noteEngine.marioVy = 4;
    stepEngine(noteEngine, 1);
    assert.ok(noteEngine.marioVy <= -5.0, `note_block deve quicar Mario para cima, vy=${noteEngine.marioVy}`);

    noteEngine.marioX = 6 * 16 + 2;
    noteEngine.marioY = 12 * 16 - 18;
    noteEngine.marioVy = 4;
    noteEngine.controls.jump = true;
    stepEngine(noteEngine, 1);
    assert.ok(noteEngine.marioVy <= -8.0, `note_block com salto deve quicar ainda mais alto, vy=${noteEngine.marioVy}`);
    noteEngine.controls.jump = false;

    const iceLevel = createBlankCustomLevel('TESTE GELO', 'snow', 40);
    for (let x = 0; x < 20; x++) {
      iceLevel.tiles[13][x] = { type: 'ice_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    const iceEngine = createFreshEngine();
    iceEngine.playCustomLevel(iceLevel, false);
    iceEngine.intermissionTimer = 0;
    iceEngine.enemies = [];
    iceEngine.marioX = 48;
    iceEngine.marioY = 13 * 16 - 16;
    iceEngine.marioGrounded = true;
    iceEngine.marioVx = 2.0;
    stepEngine(iceEngine, 5);
    const iceVx = iceEngine.marioVx;

    const normalLevel = createBlankCustomLevel('TESTE TERRA', 'forest', 40);
    for (let x = 0; x < 20; x++) {
      normalLevel.tiles[13][x] = { type: 'grass_ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
    }
    const normalEngine = createFreshEngine();
    normalEngine.playCustomLevel(normalLevel, false);
    normalEngine.intermissionTimer = 0;
    normalEngine.enemies = [];
    normalEngine.marioX = 48;
    normalEngine.marioY = 13 * 16 - 16;
    normalEngine.marioGrounded = true;
    normalEngine.marioVx = 2.0;
    stepEngine(normalEngine, 5);
    assert.ok(iceVx > normalEngine.marioVx + 0.3, 'Gelo deve deslizar mais que grama comum');

    // 3. Os 5 novos biomas e fases do Modo World (0115..0119), bgColor, música e conformidade R1.16.PX.4
    const newThemes: { theme: LevelTheme; hex: string; factory: () => LevelData }[] = [
      { theme: 'desert', hex: '0115', factory: createWorldDesertStage },
      { theme: 'snow', hex: '0116', factory: createWorldSnowStage },
      { theme: 'sky', hex: '0117', factory: createWorldSkyStage },
      { theme: 'forest', hex: '0118', factory: createWorldForestStage },
      { theme: 'volcano', hex: '0119', factory: createWorldVolcanoStage },
    ];
    for (const item of newThemes) {
      assert.ok(THEME_DEFAULT_BG[item.theme], `THEME_DEFAULT_BG deve incluir ${item.theme}`);
      SoundEngine.get().playMusic(item.theme);
      const stage = item.factory();
      assert.equal(stage.theme, item.theme);
      assert.equal(stage.hexId, item.hex);
      assert.equal(hasValidStageGoal(stage), true);
      assert.equal(stage.wCoins?.length, STAGE_W_COINS_COUNT);
      assert.ok((stage.checkpoints?.length ?? 0) >= 1);
      for (const row of stage.tiles) {
        for (const t of row) {
          if (t && !isSmwExclamTileType(t.type)) {
            assert.ok(t.content === 'none' || t.content === 'coin', `${item.hex} não deve conter item não-SMW em ${t.type}`);
          }
        }
      }
      const hexResolved = resolveHexLevelTarget(item.hex);
      assert.equal(hexResolved.valid, true);
      assert.equal(hexResolved.redirectedToOverworld, false);
      assert.equal(hexResolved.level.theme, item.theme);
    }

    // 4. Mundos/Submundos enriquecidos e atribuição SMB3 por código Hexadecimal
    const worldPack = getDefaultWorldMapJson();
    assert.equal(worldPack.islands.find(i => i.id === 'world-4')?.boardPalette, 'forest');
    assert.equal(worldPack.islands.find(i => i.id === 'world-5')?.boardPalette, 'sky');
    assert.equal(worldPack.islands.find(i => i.id === 'subworld-5')?.boardPalette, 'snow');

    const desertNode = worldPack.islands.find(i => i.id === 'island2')!.nodes[0];
    assert.equal(desertNode.hexId, '0115');
    assert.equal(resolveWorldStageForNode(desertNode).theme, 'desert');

    // Atribuir fase personalizada pelo Hexadecimal em um nó do Modo World
    const customHexStage = createBlankCustomLevel('FASE HEX SMB3', 'volcano', 50);
    customHexStage.id = 'custom-smb3-hex';
    customHexStage.hexId = '02AB';
    const assignedNode = { ...desertNode, stageKey: 'hex:02AB', hexId: '02AB' };
    const resolvedCustom = resolveWorldStageForNode(assignedNode, [customHexStage], 'Mundo Teste');
    assert.equal(resolvedCustom.hexId, '02AB');
    assert.equal(resolvedCustom.theme, 'volcano');

    // 5. Presença dos novos blocos, biomas e seletor SMB3 por Hexadecimal na UI do Editor e Mapa
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    const worldEditorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/WorldEditorPanel.tsx'), 'utf8');
    const boardSvgSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/Smb3WorldBoardSvg.tsx'), 'utf8');

    for (const tileType of newTiles) {
      assert.ok(editorSrc.includes(`'${tileType}'`), `LevelEditorModal deve conter bloco ${tileType}`);
    }
    assert.ok(editorSrc.includes('INSERIR NO MODO WORLD (SMB3 POR HEX)'));
    assert.ok(worldEditorSrc.includes('HEX SMB3:'));
    assert.ok(worldEditorSrc.includes('Biomas Novos do Modo World (R1.24.AE.8 + R1.26.2LH.0)'));
    assert.ok(boardSvgSrc.includes('snow:') && boardSvgSrc.includes('sky:') && boardSvgSrc.includes('forest:'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.24.AE.8'));
  });
}

async function runWorldOnlineAndLunarMagicTests() {
  console.log('\n[10] World Online (R1.26.2LH.0 / R1.26.1PJ.0), Biomas, 6 Inimigos SMW & Privacidade...');

  await test('R1.26.2E.0 — 6 novos inimigos SMW (spiny, buzzy_beetle, monty_mole, chargin_chuck, rex, thwomp)', async () => {
    const newEnemyTypes: ('spiny' | 'buzzy_beetle' | 'monty_mole' | 'chargin_chuck' | 'rex' | 'thwomp')[] = [
      'spiny',
      'buzzy_beetle',
      'monty_mole',
      'chargin_chuck',
      'rex',
      'thwomp',
    ];

    for (const et of newEnemyTypes) {
      const lvl = createBlankCustomLevel(`TEST ${et}`, 'overworld', 40);
      lvl.enemies = [{ type: et, x: 160, y: et === 'thwomp' ? 80 : 192, facing: 'left' }];
      const eng = createFreshEngine();
      eng.playCustomLevel(lvl, false);
      eng.intermissionTimer = 0;
      const spawned = eng.enemies.find(e => e.type === et);
      assert.ok(spawned, `${et} deve spawnar via EnemySpawnManager`);
      assert.equal(spawned!.alive, true);
      if (et === 'chargin_chuck') {
        assert.equal(spawned!.hp, 3, 'Chargin Chuck deve iniciar com 3 HP');
      }
      if (et === 'rex') {
        assert.equal(spawned!.hp, 2, 'Rex deve iniciar com 2 HP');
        assert.equal(spawned!.height, 24, 'Rex alto deve ter altura 24px');
      }
    }

    // Spiny: pulo normal machuca; Spin Jump quica sem dano
    const spinyLvl = createBlankCustomLevel('SPINY TEST', 'overworld', 40);
    spinyLvl.enemies = [];
    const spinyEng = createFreshEngine();
    spinyEng.playCustomLevel(spinyLvl, false);
    spinyEng.intermissionTimer = 0;
    spinyEng.marioPower = 'super';
    spinyEng.enemies = [
      {
        id: 7001,
        type: 'spiny',
        x: 160,
        y: 192,
        vx: -0.6,
        vy: 0,
        width: 16,
        height: 16,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
      },
    ];
    spinyEng.marioX = 160;
    spinyEng.marioY = 160;
    spinyEng.marioGrounded = false;
    spinyEng.marioVy = 2.5;
    spinyEng.isSpinJumping = true;
    stepEngine(spinyEng, 3);
    assert.equal(spinyEng.marioPower, 'super', 'Spin Jump em cima do Spiny não deve causar dano');
    assert.ok(spinyEng.marioVy < 0, 'Spin Jump deve quicar no Spiny');

    // Buzzy Beetle: imune a fireball
    const buzzyEng = createFreshEngine();
    buzzyEng.playCustomLevel(createBlankCustomLevel('BUZZY TEST', 'underground', 40), false);
    buzzyEng.intermissionTimer = 0;
    buzzyEng.enemies = [
      {
        id: 7002,
        type: 'buzzy_beetle',
        x: 160,
        y: 192,
        vx: -0.6,
        vy: 0,
        width: 16,
        height: 16,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
      },
    ];
    buzzyEng.fireballs = [
      { id: 1, x: 158, y: 196, vx: 3, vy: 0, alive: true, exploding: false, explodeTimer: 0 },
    ];
    stepEngine(buzzyEng, 3);
    assert.equal(buzzyEng.enemies[0].alive, true, 'Buzzy Beetle deve ser imune a bolas de fogo');

    // Rex: 1o pisão reduz altura e dobra velocidade; 2o pisão derrota
    const rexEng = createFreshEngine();
    rexEng.playCustomLevel(createBlankCustomLevel('REX TEST', 'overworld', 40), false);
    rexEng.intermissionTimer = 0;
    rexEng.enemies = [
      {
        id: 7003,
        type: 'rex',
        x: 160,
        y: 184,
        vx: -0.6,
        vy: 0,
        width: 16,
        height: 24,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
        hp: 2,
      },
    ];
    rexEng.marioX = 160;
    rexEng.marioY = 170;
    rexEng.marioVy = 2.5;
    stepEngine(rexEng, 2);
    assert.equal(rexEng.enemies[0].hp, 1, 'Rex deve ir para 1 HP após 1o pisão');
    assert.equal(rexEng.enemies[0].height, 16, 'Rex esmagado deve ter altura 16px');
  });

  await test('R1.26.2E.0 — 3 novos biomas (night, sunset, star_world), paletas SMB3 e conformidade R1.16.PX.4', async () => {
    const latestBiomes: { theme: LevelTheme; hex: string; factory: () => LevelData }[] = [
      { theme: 'night', hex: '011A', factory: createWorldNightStage },
      { theme: 'sunset', hex: '011B', factory: createWorldSunsetStage },
      { theme: 'star_world', hex: '011C', factory: createWorldStarWorldStage },
    ];
    for (const item of latestBiomes) {
      assert.ok(THEME_DEFAULT_BG[item.theme], `THEME_DEFAULT_BG deve incluir ${item.theme}`);
      SoundEngine.get().playMusic(item.theme);
      const stage = item.factory();
      assert.equal(stage.theme, item.theme);
      assert.equal(stage.hexId, item.hex);
      assert.equal(hasValidStageGoal(stage), true);
      assert.equal(stage.wCoins?.length, STAGE_W_COINS_COUNT);
      const hexRes = resolveHexLevelTarget(item.hex);
      assert.equal(hexRes.valid, true);
      assert.equal(hexRes.level.theme, item.theme);
    }

    const boardSvgSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/Smb3WorldBoardSvg.tsx'), 'utf8');
    assert.ok(boardSvgSrc.includes('night:') && boardSvgSrc.includes('star:'));
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    assert.ok(editorSrc.includes("'line'") && editorSrc.includes('Carimbo Lunar Magic') && editorSrc.includes('Copiar Tela'));
  });

  await test('R1.26.2LH.0 & R1.26.1PJ.0 — World Online chaves, resolução de mapas, regras e auditoria de privacidade', async () => {
    assert.equal(normalizeWorldOnlineKey('wiki-1-overworld'), 'wiki-1-overworld');
    assert.equal(normalizeWorldOnlineKey('0200.json'), '0200-json');
    assert.equal(getWorldSuggestedFilename('wikiworld'), 'worlds/world-1.json');
    assert.equal(getWorldSuggestedFilename('subworld-3'), 'worlds/subworld-3.json');

    const refNode = resolveWorldOnlineStageRef({
      node: { id: 'wiki-2-caverna', stageKey: 'wiki-2-caverna', hexId: '0106' },
    });
    assert.equal(refNode.mapKey, 'wiki-2-caverna');
    assert.equal(refNode.suggestedFilename, 'wiki-2-caverna.json');

    const refHex = resolveWorldOnlineStageRef({ toLevel: 'hex:0200', targetHex: '0200' });
    assert.equal(refHex.mapKey, 'hex-0200');
    assert.equal(refHex.suggestedFilename, '0200.json');

    const refStar = resolveWorldOnlineStageRef({ toLevel: 'theme:star_world' });
    assert.equal(refStar.mapKey, 'hex-011C');

    assert.ok(getLocalRepositoryStageTemplate('wiki-1-overworld'));
    assert.ok(getLocalRepositoryStageTemplate('hex-011C'));
    assert.ok(getLocalRepositoryWorldTemplate('wikiworld'));
    assert.ok(getCanonicalWorldOnlineStageChoices().length >= 12);

    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.26.2LH.0'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.26.1PJ.0'));

    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    assert.ok(canvasSrc.includes('WORLD ONLINE') && canvasSrc.includes('EM TESTES'));
    assert.ok(canvasSrc.includes('WORLD ONLINE · MAPA AUSENTE'));

    const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.ok(rulesSrc.includes('function isBureaucrat()'));
    assert.ok(rulesSrc.includes('match /world_online_stages/{mapKey}'));
    assert.ok(rulesSrc.includes('match /world_online_worlds/{worldKey}'));
    assert.ok(rulesSrc.includes('match /bureaucrat_gate/{uid}'));

    const worldOnlineSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/worldOnline.ts'), 'utf8');
    assert.equal(worldOnlineSrc.includes('getDocsFromServer'), false);
    assert.ok(worldOnlineSrc.includes('getDocFromServer(doc(db, WORLD_ONLINE_WORLDS_COLLECTION, reg.id))'));

    // Preservação de sentinels Firestore (serverTimestamp / FieldValue) e Timestamp em stripUndefinedDeep
    const stSentinel = serverTimestamp();
    const tsNow = Timestamp.now();
    const strippedObj = stripUndefinedDeep({
      createdAt: stSentinel,
      updatedAt: tsNow,
      optionalDropped: undefined,
      nested: [{ a: 1, b: undefined }],
    });
    assert.equal(strippedObj.createdAt, stSentinel, 'stripUndefinedDeep deve preservar serverTimestamp() sem converter em mapa');
    assert.ok(strippedObj.createdAt instanceof FieldValue, 'createdAt deve permanecer FieldValue');
    assert.equal(strippedObj.updatedAt, tsNow, 'stripUndefinedDeep deve preservar instância Timestamp');
    assert.ok(strippedObj.updatedAt instanceof Timestamp, 'updatedAt deve permanecer Timestamp');
    assert.equal('optionalDropped' in strippedObj, false);
    assert.equal('b' in strippedObj.nested[0], false);

    // Verificação anti-nested-arrays + contrato completo de firestore.rules para todos os 14 mundos e submundos
    assert.ok(findNestedArrayPath({ a: [[1, 2]] }) !== null, 'findNestedArrayPath deve detectar array aninhado');
    assert.equal(findNestedArrayPath({ a: [{ x: 1, y: 2 }] }), null);

    const validPalettes = new Set(['grass', 'desert', 'ocean', 'haunted', 'volcano', 'snow', 'sky', 'forest', 'night', 'star']);
    const idRegex = /^[a-zA-Z0-9_-]+$/;
    for (const reg of WORLD_JSON_FILES_REGISTRY) {
      const tpl = getLocalRepositoryWorldTemplate(reg.id);
      assert.ok(tpl, `Template ausente para mundo ${reg.id}`);
      const docPayload = buildWorldOnlineWorldDocData(reg.id, tpl!, {
        uploadedByUid: 'test-bureaucrat-uid',
        createdAt: stSentinel,
        updatedAt: stSentinel,
      });
      assert.equal(docPayload.createdAt, stSentinel, `Mundo ${reg.id}: createdAt deve preservar FieldValue`);
      assert.equal(docPayload.updatedAt, stSentinel, `Mundo ${reg.id}: updatedAt deve preservar FieldValue`);
      assert.ok(idRegex.test(docPayload.worldKey) && docPayload.worldKey.length <= 128);
      assert.ok(idRegex.test(docPayload.id) && docPayload.id.length <= 128);
      assert.ok(Number.isInteger(docPayload.number) && docPayload.number >= 1 && docPayload.number <= 99);
      assert.ok(docPayload.worldType === 'main' || docPayload.worldType === 'subworld');
      assert.ok(docPayload.parentWorldId.length <= 64);
      assert.ok(docPayload.subworldId.length <= 64);
      assert.ok(Number.isInteger(docPayload.overworldGrid.cols) && docPayload.overworldGrid.cols >= 10 && docPayload.overworldGrid.cols <= 60);
      assert.ok(Number.isInteger(docPayload.overworldGrid.rows) && docPayload.overworldGrid.rows >= 10 && docPayload.overworldGrid.rows <= 60);
      assert.ok(docPayload.name.length >= 1 && docPayload.name.length <= 64);
      assert.ok(docPayload.subtitle.length <= 120);
      assert.ok(validPalettes.has(docPayload.boardPalette));
      assert.ok(docPayload.introStory.length <= 400);
      assert.ok(docPayload.sourceFilename.length >= 1 && docPayload.sourceFilename.length <= 96);
      const nestedAt = findNestedArrayPath(docPayload);
      assert.equal(nestedAt, null, `Mundo ${reg.id} não pode conter array aninhado no Firestore (${nestedAt})`);
      assert.ok(docPayload.nodes.length <= 64);
      assert.ok(docPayload.paths.length <= 128);
      assert.ok(docPayload.decorations.length <= 128);
      // Round-trip de leitura do documento Firestore de volta para SmwWorldIslandConfig
      const restored = parseSingleWorldJson(docPayload);
      assert.equal(restored.id, tpl!.id);
      assert.equal(restored.nodes.length, tpl!.nodes.length);
      assert.equal(restored.paths.length, tpl!.paths.length);
      for (let pi = 0; pi < tpl!.paths.length; pi++) {
        assert.deepEqual(restored.paths[pi].waypoints, tpl!.paths[pi].waypoints);
      }
    }

    for (const choice of getCanonicalWorldOnlineStageChoices()) {
      const stageTpl = getLocalRepositoryStageTemplate(choice.mapKey);
      if (!stageTpl) continue;
      const stagePayload = levelDataToFirestorePayload(stageTpl);
      const nestedStageAt = findNestedArrayPath(stagePayload);
      assert.equal(nestedStageAt, null, `Fase ${choice.mapKey} não pode conter array aninhado no Firestore (${nestedStageAt})`);
      assert.ok(stageTpl.width <= 720);
      assert.ok(stagePayload.blocks.length <= 6400);
    }

    // Verifica regras sincronizadas com biomeLabel, entryConditions e largura triplicada
    assert.ok(rulesSrc.includes("'biomeLabel'"));
    assert.ok(rulesSrc.includes("'entryConditions'"));
    assert.ok(rulesSrc.includes('data.width <= 720'));
    assert.ok(rulesSrc.includes('payload.blocks.size() <= 6400'));
    assert.ok(worldOnlineSrc.includes('isPlainObject'));
    assert.ok(worldOnlineSrc.includes('instanceof Timestamp'));

    // Alternância entre Desenvolvedor e Jogador para contas de burocratas no menu de Opções
    const devEng = createFreshEngine();
    devEng.loadLevel(createWorld1_1(), true, false);
    devEng.activateCheatMode();
    devEng.toggleDebugMode(true);
    assert.equal(devEng.isCheatActive, true);
    assert.equal(devEng.isDebugMode, true);
    assert.equal(devEng.stats.lives, 99);
    devEng.deactivateCheatMode();
    assert.equal(devEng.isCheatActive, false);
    assert.equal(devEng.isDebugMode, false);
    assert.equal(devEng.infiniteLives, false);
    assert.equal(devEng.stats.lives, 3);

    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    assert.ok(settingsSrc.includes('isBureaucrat && onSetDeveloperMode'));
    assert.ok(settingsSrc.includes('Não (Jogador)'));
    assert.ok(settingsSrc.includes('Desenvolvedor'));
    assert.ok(canvasSrc.includes('handleSetBureaucratDeveloperMode'));
    assert.ok(canvasSrc.includes('isBureaucrat={Boolean(authUser && isBureaucrat)}'));

    // Auditoria estrita de privacidade: nenhum e-mail pessoal ou de burocrata deve existir em src/ ou scripts/
    const sensitiveDomains = ['@' + 'gmail.com', '@' + 'googlemail.com'];
    const walkFiles = (dir: string): string[] => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      const out: string[] = [];
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          out.push(...walkFiles(full));
        } else if (/\.(ts|tsx|js|jsx|json)$/.test(entry.name)) {
          out.push(full);
        }
      }
      return out;
    };
    const scanRoots = [
      path.resolve(process.cwd(), 'src'),
      path.resolve(process.cwd(), 'scripts'),
    ];
    for (const root of scanRoots) {
      for (const file of walkFiles(root)) {
        const content = fs.readFileSync(file, 'utf8').toLowerCase();
        for (const domain of sensitiveDomains) {
          assert.equal(
            content.includes(domain),
            false,
            `Privacidade violada: domínio sensível encontrado em ${path.relative(process.cwd(), file)}`
          );
        }
      }
    }
  });

  await test('Modo World JSONs completos — biomas alinhados, 6 inimigos SMW, blocos [!], palácios por mundo e travamento por castelo (+ Dev Mode)', async () => {
    const pack = getDefaultWorldMapJson();
    const seenThemes = new Set<string>();
    const seenEnemies = new Set<string>();
    const seenExclams = new Set<string>();

    for (const island of pack.islands) {
      for (const node of island.nodes) {
        if (isSmwPortalNode(node)) continue;
        const stage = resolveWorldStageForNode(node, [], island.name);
        assert.equal(stage.theme, node.theme, `${island.id}/${node.code}: tema da fase (${stage.theme}) deve coincidir com o nó (${node.theme})`);
        const isWiki2PipeExit =
          node.id === 'wiki-2-caverna' &&
          (stage.pipeWarps ?? []).some(pw => pw.toLevel === 'hex:0200' || pw.targetHex === '0200');
        assert.equal(
          hasValidStageGoal(stage) || isWiki2PipeExit,
          true,
          `${island.id}/${node.code}: meta válida obrigatória`
        );
        assert.equal((stage.yoshis?.length ?? 0), 0, `${island.id}/${node.code}: R1.16.1RZ.4 sem Yoshi nativo`);

        for (const row of stage.tiles) {
          for (const t of row) {
            if (!t) continue;
            if (isSmwExclamTileType(t.type)) {
              seenExclams.add(t.type);
            } else {
              assert.ok(
                t.content === 'none' || t.content === 'coin',
                `${island.id}/${node.code}: R1.16.PX.4 bloco ${t.type} não pode conter ${t.content}`
              );
            }
          }
        }

        for (const enemy of stage.enemies) {
          seenEnemies.add(enemy.type);
        }
        seenThemes.add(stage.theme);

        if (node.id === 'wiki-2-caverna') {
          assert.ok(
            isWiki2PipeExit,
            'wiki-2-caverna deve preservar o cano para hex:0200 (R1.25.21X.9)'
          );
          const target0200 = resolveHexLevelTarget('0200');
          assert.equal(target0200.valid, true);
          assert.equal(hasValidStageGoal(target0200.level), true);
        } else if (node.id === 'wiki-1-overworld') {
          assert.ok(
            (stage.pipeWarps ?? []).some(pw => pw.toLevel === 'smw-wiki-1-secret'),
            'wiki-1-overworld deve preservar a passagem para smw-wiki-1-secret (R1.19.29D.5)'
          );
        } else {
          for (const pw of stage.pipeWarps ?? []) {
            assert.ok(
              pw.toLevel === stage.id || pw.toLevel === KEY_CAVE_PIPE_TARGET || pw.targetHex === stage.hexId,
              `${island.id}/${node.code}: warp não pode vazar para outra fase (${pw.toLevel})`
            );
          }
        }
      }
    }

    // Cobertura global dos novos biomas, 6 inimigos SMW e 5 cores de blocos [!]
    for (const reqTheme of ['desert', 'snow', 'sky', 'forest', 'volcano', 'night', 'sunset', 'star_world']) {
      assert.ok(seenThemes.has(reqTheme), `Modo World deve incluir o bioma ${reqTheme}`);
    }
    for (const reqEnemy of ['spiny', 'buzzy_beetle', 'monty_mole', 'chargin_chuck', 'rex', 'thwomp']) {
      assert.ok(seenEnemies.has(reqEnemy), `Modo World deve incluir o inimigo SMW ${reqEnemy}`);
    }
    for (const reqExclam of ['exclam_yellow', 'exclam_green', 'exclam_red', 'exclam_pink', 'exclam_blue']) {
      assert.ok(seenExclams.has(reqExclam), `Modo World deve incluir o bloco ${reqExclam}`);
    }

    // Palácios de Botão nos Mundos 2..5 (PV, PR, PP, PB) + Chave & Fechadura nas fases secretas correspondentes
    const palaceLinks = [
      { islandId: 'island2', secretSrcId: 'island2-2-ruinas', palaceId: 'wiki-switch-green', color: 'green' as const },
      { islandId: 'world-3', secretSrcId: 'w3-3-corais', palaceId: 'wiki-switch-red', color: 'red' as const },
      { islandId: 'world-4', secretSrcId: 'w4-3-bosque', palaceId: 'wiki-switch-pink', color: 'pink' as const },
      { islandId: 'world-5', secretSrcId: 'w5-3-ponte', palaceId: 'wiki-switch-blue', color: 'blue' as const },
    ];
    for (const link of palaceLinks) {
      const isl = pack.islands.find(i => i.id === link.islandId)!;
      const srcNode = isl.nodes.find(n => n.id === link.secretSrcId)!;
      const palaceNode = isl.nodes.find(n => n.id === link.palaceId)!;
      assert.ok(palaceNode && palaceNode.isSwitchPalace && palaceNode.switchColor === link.color);
      assert.equal(palaceNode.unlocksAfterSecretNodeId, link.secretSrcId);

      const srcStage = resolveWorldStageForNode(srcNode, [], isl.name);
      assert.ok((srcStage.carryables ?? []).some(c => c.kind === 'key'), `${link.secretSrcId} deve ter Chave (key)`);
      assert.ok((srcStage.keyholes?.length ?? 0) > 0, `${link.secretSrcId} deve ter Fechadura (keyhole)`);

      let prog: SmwBetaProgress = {
        clearedNodeIds: [],
        secretClearedNodeIds: [],
        yellowSwitchUnlocked: false,
        storySeen: true,
        selectedNodeId: srcNode.id,
      };
      assert.equal(isSmwNodeUnlocked(palaceNode.id, prog, isl.nodes, false), false);
      prog = applySmwStageCompletion(prog, srcNode.id, { secretExit: true }, isl.nodes);
      assert.equal(isSmwNodeUnlocked(palaceNode.id, prog, isl.nodes, false), true);
      prog = applySmwStageCompletion(prog, palaceNode.id, { secretExit: false }, isl.nodes);
      assert.equal(isSmwSwitchColorUnlocked(link.color, prog), true);
    }

    // Travamento sequencial de Mundos/Submundos por Castelo e liberação total no Modo Desenvolvedor
    let seqProg: SmwBetaProgress = {
      clearedNodeIds: [],
      secretClearedNodeIds: [],
      yellowSwitchUnlocked: false,
      storySeen: true,
      selectedNodeId: 'wiki-1-overworld',
    };
    assert.equal(isSmwIslandUnlocked('wikiworld', seqProg, pack, false), true);
    assert.equal(isSmwIslandUnlocked('island2', seqProg, pack, false), false);
    assert.equal(isSmwIslandUnlocked('subworld-1', seqProg, pack, false), false);
    assert.equal(isSmwIslandUnlocked('world-7', seqProg, pack, false), false);
    assert.equal(isSmwIslandUnlocked('subworld-7', seqProg, pack, false), false);

    // Modo Desenvolvedor libera todos os mundos, submundos e nós imediatamente
    for (const isl of pack.islands) {
      assert.equal(isSmwIslandUnlocked(isl.id, seqProg, pack, true), true, `Dev Mode deve liberar ${isl.id}`);
      for (const n of isl.nodes) {
        assert.equal(isSmwNodeUnlocked(n.id, seqProg, isl.nodes, true), true, `Dev Mode deve liberar nó ${n.id}`);
      }
    }

    // Passando o Castelo do Mundo N libera o Mundo N+1 (1 -> 2 -> 3 -> ... -> 7)
    const mainWorlds = getMainWorlds(pack);
    for (let i = 0; i < mainWorlds.length - 1; i++) {
      const curr = mainWorlds[i];
      const next = mainWorlds[i + 1];
      const castle = getWorldCastleNode(curr);
      assert.ok(castle, `${curr.id} precisa de nó isCastle`);
      assert.equal(getNextUnlockedWorldAfterCastle(curr.id, pack)?.id, next.id);
      seqProg = applySmwStageCompletion(seqProg, castle!.id, { secretExit: false }, curr.nodes);
      assert.equal(isSmwIslandUnlocked(next.id, seqProg, pack, false), true, `Castelo de ${curr.id} deve liberar ${next.id}`);
    }

    // Portal do Submundo 1 só abre após passar wiki-2-caverna
    assert.equal(isSmwIslandUnlocked('subworld-1', seqProg, pack, false), false);
    seqProg = applySmwStageCompletion(seqProg, 'wiki-2-caverna', { secretExit: false }, mainWorlds[0].nodes);
    assert.equal(isSmwIslandUnlocked('subworld-1', seqProg, pack, false), true);

    // Todos os 5 interruptores liberáveis
    const allProg: SmwBetaProgress = {
      clearedNodeIds: [],
      secretClearedNodeIds: [],
      yellowSwitchUnlocked: true,
      greenSwitchUnlocked: true,
      redSwitchUnlocked: true,
      pinkSwitchUnlocked: true,
      blueSwitchUnlocked: true,
      storySeen: true,
      selectedNodeId: 'wiki-1-overworld',
    };
    assert.equal(getUnlockedSmwSwitchColors(allProg).length, 5);
  });
}

async function runR124Rv8AndR12622m0Tests() {
  console.log('\n[11] Blocos Giratórios SMW (R1.24.RV.8) & Condições de Entrada de Fases (R1.26.22M.0)...');

  await test('R1.24.RV.8: turn_block é sólido inicialmente, gira no ar ao ser batido por baixo (com proteção anti-prisão) e quebra com Pulo Carpado', async () => {
    const lvl = createBlankCustomLevel('TURN BLOCK TEST', 'overworld', 40);
    lvl.enemies = [];
    // Coloca bloco giratório em tx=10, ty=10 (x=160, y=160)
    lvl.tiles[10][10] = { type: 'turn_block', content: 'none', bumpOffset: 0, bumpVel: 0 };

    const eng = createFreshEngine();
    eng.playCustomLevel(lvl, false);
    eng.intermissionTimer = 0;

    // 1. Pousar em cima normalmente (sem spinJump) -> sólido, sustenta Mario
    eng.marioX = 160;
    eng.marioY = 144;
    eng.marioVy = 2.0;
    eng.marioGrounded = false;
    eng.isSpinJumping = false;
    stepEngine(eng, 2);
    assert.equal(eng.marioGrounded, true, 'turn_block deve ser sólido quando não está girando');
    assert.equal(eng.level.tiles[10][10]?.type, 'turn_block');

    // 2. Bater por baixo -> ativa spinTimer = 240 e fica atravessável enquanto gira
    eng.marioX = 160;
    eng.marioY = 177;
    eng.marioVy = -4.0;
    eng.marioGrounded = false;
    stepEngine(eng, 2);
    const spinningTile = eng.level.tiles[10][10];
    assert.ok(spinningTile && (spinningTile.spinTimer ?? 0) > 200, 'Bater por baixo deve iniciar giro do turn_block');

    // Enquanto gira, Mario passando pela célula do bloco NÃO colide verticalmente (atravessável)
    eng.marioX = 160;
    eng.marioY = 160;
    eng.marioVy = 2.0;
    eng.marioGrounded = false;
    stepEngine(eng, 1);
    assert.equal(eng.marioGrounded, false, 'turn_block girando deve ser atravessável');

    // Se spinTimer chegar a 1 enquanto Mario ainda sobrepõe a célula (160,160), o bloco continua girando (spinTimer=4) sem prender Mario
    eng.level.tiles[10][10]!.spinTimer = 1;
    eng.marioX = 160;
    eng.marioY = 160;
    stepEngine(eng, 1);
    assert.ok((eng.level.tiles[10][10]?.spinTimer ?? 0) > 0, 'Não deve re-solidificar enquanto Mario sobrepõe o bloco');

    // Quando Mario sai da célula, o bloco volta a ficar sólido após terminar o giro
    eng.marioX = 64;
    eng.marioY = 192;
    stepEngine(eng, 10);
    assert.equal(eng.level.tiles[10][10]?.spinTimer ?? 0, 0, 'turn_block deve voltar a ficar sólido após Mario sair');

    // 3. Pulo Carpado (isSpinJumping = true) em cima do turn_block sólido -> quebra o bloco e quica mantendo Spin Jump
    eng.marioX = 160;
    eng.marioY = 143;
    eng.marioVy = 3.0;
    eng.marioGrounded = false;
    eng.isSpinJumping = true;
    eng.spinJumpTimer = 30;
    const scoreBeforeBreak = eng.stats.score;
    stepEngine(eng, 2);
    assert.equal(eng.level.tiles[10][10], null, 'Pulo Carpado em cima do turn_block deve quebrar o bloco');
    assert.ok(eng.marioVy < 0, 'Quebrar turn_block com Pulo Carpado deve rebater Mario para cima');
    assert.equal(eng.isSpinJumping, true, 'Mario deve permanecer em Pulo Carpado após quebrar turn_block');
    assert.ok(eng.stats.score >= scoreBeforeBreak + 50, 'Quebrar turn_block deve conceder 50 pontos');

    // 4. Serialização JSON preserva turn_block sem estado transitório spinTimer
    const serialized = serializeLevelToFileJson(lvl);
    const reimported = parseImportedLevelFile(serialized);
    assert.equal(reimported.tiles[10]?.[10]?.type, 'turn_block');
    assert.equal(reimported.tiles[10]?.[10]?.spinTimer, undefined);
  });

  await test('R1.26.22M.0: Avaliação de condições de entrada e transformação pura de fases (Yoshi, Power-Up, [!] Amarelo e Moedas)', async () => {
    const baseCtx: StageEntryContext = {
      onYoshi: false,
      power: 'small',
      coins: 0,
      yellowSwitchUnlocked: false,
    };

    // Regra 1: Se entrar com Yoshi -> sem moedas
    const yoshiLvl = createBlankCustomLevel('COND YOSHI', 'overworld', 35);
    yoshiLvl.coins = [
      { x: 96, y: 160 },
      { x: 112, y: 160 },
    ];
    yoshiLvl.tiles[9][8] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0 };
    yoshiLvl.tiles[9][9] = { type: 'brick', content: 'coin', coinsLeft: 5, bumpOffset: 0, bumpVel: 0 };
    yoshiLvl.entryConditions = [
      { id: 'r-yoshi', condition: 'with_yoshi', effects: ['no_coins'] },
    ];

    const noYoshiRes = applyStageEntryConditionsToLevel(yoshiLvl, baseCtx);
    assert.equal(noYoshiRes.matchedRules.length, 0);
    assert.equal(noYoshiRes.level.coins.length, 2);
    assert.equal(noYoshiRes.level.tiles[9][8]?.content, 'coin');

    const withYoshiRes = applyStageEntryConditionsToLevel(yoshiLvl, { ...baseCtx, onYoshi: true });
    assert.equal(withYoshiRes.matchedRules.length, 1);
    assert.equal(withYoshiRes.level.coins.length, 0, 'with_yoshi -> no_coins deve remover todas as moedas soltas');
    assert.equal(withYoshiRes.level.tiles[9][8]?.content, 'none', 'with_yoshi -> no_coins deve limpar blocos de moeda');
    assert.equal(withYoshiRes.level.tiles[9][9]?.coinsLeft, undefined, 'with_yoshi -> no_coins deve zerar multi-moedas');

    // Regra 2: Se entrar com Fire -> todas as moedas viram Turn Blocks
    const fireLvl = createBlankCustomLevel('COND FIRE', 'overworld', 35);
    fireLvl.coins = [{ x: 128, y: 144 }, { x: 144, y: 144 }];
    fireLvl.entryConditions = [
      {
        id: 'r-fire',
        condition: 'power_is',
        power: 'fire',
        effects: ['coins_to_blocks'],
        blockTypeForCoins: 'turn_block',
      },
    ];
    const fireApplied = applyStageEntryConditionsToLevel(fireLvl, { ...baseCtx, power: 'fire' });
    assert.equal(fireApplied.level.coins.length, 0);
    assert.equal(fireApplied.level.tiles[9][8]?.type, 'turn_block');
    assert.equal(fireApplied.level.tiles[9][9]?.type, 'turn_block');

    // Regra 3: Se entrar sem o [!] Amarelo acionado -> sem presença de power-up (inclusive blocos [!])
    const switchLvl = createBlankCustomLevel('COND SWITCH', 'overworld', 35);
    switchLvl.tiles[9][6] = { type: 'question', content: 'mushroom', bumpOffset: 0, bumpVel: 0 };
    switchLvl.tiles[9][7] = { type: 'exclam_yellow', content: 'mushroom', bumpOffset: 0, bumpVel: 0 };
    switchLvl.entryConditions = [
      { id: 'r-sw', condition: 'without_yellow_switch', effects: ['no_powerups'] },
    ];
    const withoutSwitchRes = applyStageEntryConditionsToLevel(switchLvl, { ...baseCtx, yellowSwitchUnlocked: false });
    assert.equal(withoutSwitchRes.level.disablePowerUps, true);
    assert.equal(withoutSwitchRes.level.tiles[9][6]?.content, 'coin', 'Bloco ? de power-up cai para moeda quando no_powerups está ativo');
    assert.equal(withoutSwitchRes.level.tiles[9][7]?.type, 'question_empty', 'Bloco [!] deve ser desativado quando no_powerups está ativo');

    const withSwitchRes = applyStageEntryConditionsToLevel(switchLvl, { ...baseCtx, yellowSwitchUnlocked: true });
    assert.equal(withSwitchRes.matchedRules.length, 0);
    assert.equal(withSwitchRes.level.tiles[9][6]?.content, 'mushroom');
    assert.equal(withSwitchRes.level.tiles[9][7]?.type, 'exclam_yellow');

    // Regra 4: Com >= 20 moedas -> inimigos mais rápidos + gravidade lunar
    const coinsRule = { id: 'r-coins', condition: 'coins_at_least' as const, coinThreshold: 20, effects: ['enemies_faster' as const, 'low_gravity' as const] };
    assert.equal(evaluateStageEntryCondition(coinsRule, { ...baseCtx, coins: 19 }), false);
    assert.equal(evaluateStageEntryCondition(coinsRule, { ...baseCtx, coins: 20 }), true);
    const coinsLvl = createBlankCustomLevel('COND COINS', 'overworld', 35);
    coinsLvl.entryConditions = [coinsRule];
    const coinsApplied = applyStageEntryConditionsToLevel(coinsLvl, { ...baseCtx, coins: 25 });
    assert.equal(coinsApplied.level.lowGravity, true);
    assert.ok((coinsApplied.level.enemySpeedMultiplier ?? 1) >= 1.45);
  });

  await test('R1.26.22M.0: GameEngine aplica condições na entrada, preserva snapshot em respawn e UI/JSON preservam regras', async () => {
    const lvl = createBlankCustomLevel('ENGINE ENTRY COND', 'overworld', 40);
    lvl.enemies = [];
    lvl.coins = [
      { x: 160, y: 160 },
      { x: 176, y: 160 },
    ];
    lvl.entryConditions = [
      {
        id: 'eng-rule-1',
        condition: 'with_yoshi',
        effects: ['coins_to_blocks', 'no_powerups'],
        blockTypeForCoins: 'hard_block',
      },
    ];

    // Round-trip JSON deve preservar entryConditions
    const exported = serializeLevelToFileJson(lvl);
    const imported = parseImportedLevelFile(exported);
    assert.equal(imported.entryConditions?.length, 1);
    assert.equal(imported.entryConditions?.[0].condition, 'with_yoshi');
    assert.equal(imported.entryConditions?.[0].blockTypeForCoins, 'hard_block');

    // Entrada sem Yoshi -> moedas continuam como itens coletáveis
    const engNormal = createFreshEngine();
    engNormal.playCustomLevel(imported, false, { onYoshi: false });
    engNormal.intermissionTimer = 0;
    assert.equal(engNormal.items.filter(it => it.type === 'coin').length, 2);
    assert.equal(engNormal.activeEntryConditionNotices.length, 0);

    // Entrada COM Yoshi -> moedas viram hard_block e snapshot persiste após respawn
    const engYoshi = createFreshEngine();
    engYoshi.playCustomLevel(imported, false, { onYoshi: true });
    engYoshi.intermissionTimer = 0;
    assert.equal(engYoshi.items.filter(it => it.type === 'coin').length, 0);
    assert.equal(engYoshi.level.tiles[10]?.[10]?.type, 'hard_block');
    assert.equal(engYoshi.level.tiles[10]?.[11]?.type, 'hard_block');
    assert.ok(engYoshi.activeEntryConditionNotices.length > 0);
    assert.equal(engYoshi.level.disablePowerUps, true);

    // Simular respawn na mesma fase (marioOnYoshi passa a false no respawn, mas efeito de entrada deve permanecer!)
    engYoshi.marioOnYoshi = false;
    engYoshi.loadLevel(imported, true, true);
    assert.equal(engYoshi.items.filter(it => it.type === 'coin').length, 0, 'Respawn na fase deve preservar efeito condicional da entrada');
    assert.equal(engYoshi.level.tiles[10]?.[10]?.type, 'hard_block');

    // Verificação de presença na UI do Editor e Changelog
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    assert.ok(editorSrc.includes('tile_turn_block'));
    assert.ok(editorSrc.includes('CONDIÇÕES DE ENTRADA DA FASE (R1.26.22M.0)'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.24.RV.8'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.26.22M.0'));
  });
}

async function runR130AndR124Mg8Tests() {
  console.log('\n[12] Caixa de Mensagem (R1.24.MG.8), Mapas 3x (R1.30.TD.1), Penúltima Fase 7-4 (R1.30.FV.1) & Editor Lunar Magic World (R1.30.U7.1)...');

  await test('R1.24.MG.8: Caixa de Mensagem (message_block) suporta até 127 caracteres, pausa ação ao bater por baixo e persiste em JSON/Nuvem', async () => {
    assert.equal(MESSAGE_BLOCK_MAX_LEN, 127);

    const longText = 'A'.repeat(150);
    const sanitized = sanitizeMessageBlockText(longText);
    assert.equal(sanitized.length, 127);

    const lvl = createBlankCustomLevel('MSG BLOCK TEST', 'overworld', 40);
    lvl.enemies = [];
    const exact127 =
      'MENSAGEM DE TESTE DO SUPER MARIO WORLD TYPESCRIPT ATE CENTO E VINTE E SETE CARACTERES PARA VALIDAR QUEBRA E PAUSA NO JOGO!12345'.slice(
        0,
        127
      );
    assert.equal(exact127.length, 127);
    lvl.tiles[10][8] = {
      type: 'message_block',
      content: 'none',
      bumpOffset: 0,
      bumpVel: 0,
      message: `${exact127}EXTRA`,
    };

    // Round-trip JSON e Nuvem preservam e aplicam limite de 127 caracteres
    const reimported = parseImportedLevelFile(serializeLevelToFileJson(lvl));
    assert.equal(reimported.tiles[10]?.[8]?.type, 'message_block');
    assert.equal(reimported.tiles[10]?.[8]?.message?.length, 127);
    assert.equal(reimported.tiles[10]?.[8]?.message, exact127);

    const cloudDoc = buildCommunityLevelDocument(
      lvl,
      { uid: 'uid-test', displayName: 'Autor Teste' },
      { levelId: 'doc-msg-test', description: 'Teste mensagem' }
    );
    const fromCloud = firestoreDocToCommunityLevel('doc-msg-test', cloudDoc as unknown as Record<string, unknown>);
    assert.equal(fromCloud.level.tiles[10]?.[8]?.type, 'message_block');
    assert.equal(fromCloud.level.tiles[10]?.[8]?.message, exact127);

    // No motor: é sólido por cima e abre diálogo ao bater por baixo pausando timer/movimento
    const eng = createFreshEngine();
    eng.playCustomLevel(reimported, false);
    eng.intermissionTimer = 0;

    // 1. Pousar em cima -> sólido
    eng.marioX = 8 * 16;
    eng.marioY = 9 * 16 - 2;
    eng.marioVy = 2.5;
    eng.marioGrounded = false;
    stepEngine(eng, 2);
    assert.equal(eng.marioGrounded, true, 'message_block deve ser sólido quando Mario pousa em cima');
    assert.equal(eng.activeMessageBoxText, null);

    // 2. Bater por baixo -> abre caixa de mensagem com 127 chars e pausa o tempo
    eng.marioX = 8 * 16;
    eng.marioY = 11 * 16 + 1;
    eng.marioVy = -4.5;
    eng.marioGrounded = false;
    stepEngine(eng, 2);
    assert.equal(eng.activeMessageBoxText, exact127);

    const timeFrozen = eng.stats.time;
    const xFrozen = eng.marioX;
    eng.controls.right = true;
    stepEngine(eng, 16);
    assert.equal(eng.stats.time, timeFrozen, 'Relógio deve permanecer pausado enquanto a Caixa de Mensagem está aberta');
    assert.equal(eng.marioX, xFrozen, 'Mario não deve se mover enquanto lê a Caixa de Mensagem');

    // 3. Fechar após cooldown -> retoma gameplay
    eng.dismissMessageBox();
    assert.equal(eng.activeMessageBoxText, null);
    stepEngine(eng, 4);
    assert.ok(eng.marioX > xFrozen, 'Mario deve retomar movimento após fechar a Caixa de Mensagem');

    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    assert.ok(editorSrc.includes('tile_message_block'));
    assert.ok(editorSrc.includes('MESSAGE_BLOCK_MAX_LEN'));
  });

  await test('R1.30.TD.1: Editor, JSON e Nuvem aceitam mapas com o triplo do tamanho (até 720 colunas / 45 telas)', async () => {
    assert.equal(EDITOR_MAX_LEVEL_WIDTH, 720);

    const wide = createBlankCustomLevel('MAPA 3X 720', 'overworld', 720);
    assert.equal(wide.width, 720);
    assert.equal(wide.tiles[0].length, 720);

    // Inserção além de 720 bloqueada, inserção até 720 permitida
    const wide719 = createBlankCustomLevel('MAPA 719', 'overworld', 719);
    assert.equal(insertLevelColumnAt(wide719, 100), true);
    assert.equal(wide719.width, 720);
    assert.equal(insertLevelColumnAt(wide719, 100), false);

    // Bloco e início próximos ao fim do mapa de 720 colunas sobrevivem ao round-trip JSON e Nuvem
    wide.marioStart = { x: 700 * 16, y: 12 * 16 };
    wide.tiles[11][715] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    const reimported = parseImportedLevelFile(serializeLevelToFileJson(wide));
    assert.equal(reimported.width, 720);
    assert.equal(reimported.marioStart?.x, 700 * 16);
    assert.equal(reimported.tiles[11]?.[715]?.type, 'brick');

    const cloudDoc = buildCommunityLevelDocument(
      wide,
      { uid: 'uid-wide', displayName: 'Criador 3x' },
      { levelId: 'doc-wide', description: 'Teste 3x' }
    );
    assert.equal(cloudDoc.width, 720);
    const fromCloud = firestoreDocToCommunityLevel('doc-wide', cloudDoc as unknown as Record<string, unknown>);
    assert.equal(fromCloud.level.width, 720);
    assert.equal(fromCloud.level.marioStart?.x, 700 * 16);
    assert.equal(fromCloud.level.tiles[11]?.[715]?.type, 'brick');

    assert.equal(parseHexCoord('02CF', 720), 719);

    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    assert.ok(editorSrc.includes('EDITOR_MAX_LEVEL_WIDTH'));
    assert.ok(editorSrc.includes('overflow-x-auto flex-nowrap'));
  });

  await test('R1.30.FV.1: Penúltima fase 7-4 (w7-4-trono) exibe estandarte de finalização enquanto castelos de chefe com axe permanecem sem poste', async () => {
    const pack = parseWorldMapJson(getDefaultWorldMapJson());
    const world7 = pack.islands.find(isl => isl.id === 'world-7');
    const w74Node = world7?.nodes.find(n => n.id === 'w7-4-trono');
    assert.ok(w74Node, 'Nó w7-4-trono deve existir no Mundo 7');
    const penultimate = resolveWorldStageForNode(w74Node!, [], world7?.name);
    assert.equal(penultimate.theme, 'castle');
    assert.ok(penultimate.flagX > 0 && penultimate.flagX < 99000, '7-4 deve possuir flagX válido');

    const eng = createFreshEngine();
    eng.startSmwStage(penultimate, true);
    eng.intermissionTimer = 0;
    eng.enemies = [];

    assert.equal(eng.hasGoalPointsPost(), true, 'w7-4-trono sem axe deve exibir estandarte de finalização');

    eng.marioX = penultimate.flagX;
    eng.marioY = eng.goalTapeY - 8;
    eng.update(16.67);
    assert.equal(eng.marioState, 'castle_walk', 'Atravessar flagX em w7-4-trono deve iniciar caminhada final');
    assert.ok(eng.lastGoalGatePoints >= 1, 'Estandarte da fase 7-4 deve computar pontos ao acertar a fita');
    for (let i = 0; i < 200 && !eng.isStageClear; i++) {
      eng.update(16.67);
    }
    assert.equal(eng.isStageClear, true, 'w7-4-trono deve concluir a fase ao cruzar o estandarte e entrar no castelo');

    // Castelos de chefe reais com axe continuam sem Goal Points Post
    const world1Boss = createFreshEngine();
    world1Boss.loadLevel(createWorld1_4(), false, false, false);
    world1Boss.intermissionTimer = 0;
    assert.equal(world1Boss.hasGoalPointsPost(), false);

    const wikiBoss = createFreshEngine();
    wikiBoss.startSmwStage(createSmwWikiWorldStage('wiki-5-castelo'), true);
    wikiBoss.intermissionTimer = 0;
    assert.equal(wikiBoss.hasGoalPointsPost(), false);
  });

  await test('R1.30.U7.1: Editor Lunar Magic possui diagnóstico p/ Modo World, biomeLabel, carimbos extras e exportação dedicada', async () => {
    const incomplete = createBlankCustomLevel('FASE INCOMPLETA', 'overworld', 60);
    incomplete.flagX = 999999;
    incomplete.hexId = undefined;
    incomplete.biomeLabel = undefined;
    const badReport = inspectLevelForWorldMode(incomplete);
    assert.equal(badReport.isReady, false);
    assert.ok(badReport.issues.length >= 2);
    assert.equal(badReport.hasGoal, false);
    assert.equal(badReport.hasHex, false);
    assert.equal(badReport.hasBiomeLabel, false);

    const readyLvl = createBlankCustomLevel('FASE PRONTA WORLD', 'forest', 120);
    readyLvl.hexId = '012F';
    readyLvl.biomeLabel = 'Floresta Lunar Magic';
    readyLvl.flagX = 110 * 16;
    readyLvl.tiles[12][110] = { type: 'pole', content: 'none', bumpOffset: 0, bumpVel: 0 };
    const goodReport = inspectLevelForWorldMode(readyLvl);
    assert.equal(goodReport.isReady, true);
    assert.equal(goodReport.issues.length, 0);
    assert.equal(goodReport.hasGoal, true);
    assert.equal(goodReport.hasHex, true);
    assert.equal(goodReport.hasBiomeLabel, true);

    // biomeLabel sobrevive ao JSON
    const reimported = parseImportedLevelFile(serializeLevelToFileJson(readyLvl));
    assert.equal(reimported.biomeLabel, 'Floresta Lunar Magic');

    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    assert.ok(editorSrc.includes('inspectLevelForWorldMode'));
    assert.ok(editorSrc.includes('handleExportWorldModeJson'));
    assert.ok(editorSrc.includes('Exportar JSON p/ Modo World'));
    assert.ok(editorSrc.includes('turn_bridge'));
    assert.ok(editorSrc.includes('message_checkpoint'));
    assert.ok(editorSrc.includes('smw_goal_castle'));

    for (const uid of ['R1.30.U7.1', 'R1.30.FV.1', 'R1.30.TD.1', 'R1.24.MG.8']) {
      assert.ok(GAME_UPDATES.some(u => u.uid === uid), `UID ausente em UpdatesModal: ${uid}`);
    }
  });
}

async function runEndingCreditsTests() {
  console.log('\n[13] Créditos Finais após Resgatar a Princesa Femboy (PDF Oficial)');

  await test('Créditos contêm todas as 13 seções e nomes exatos do PDF oficial', () => {
    assert.equal(CREDITS_SECTIONS.length, 13);
    const flatText = CREDITS_SECTIONS.flatMap(s => [s.title, ...s.entries]).join('\n');

    const requiredNames = [
      'Diretor Geral',
      'WazzimaGiygg',
      'Natasha Ivanovich Legasov',
      'Direção de Mapa e área',
      'Collei "Grigory" Ludwig',
      'Diretor de programação',
      'Programador geral e sistemas',
      'Ferramentas de programação',
      'DeepSeek',
      'Google AI Studio',
      'Google DOCS',
      'Equipe de programação de background',
      '"Mafersão" Fantasma da Série 1100',
      'Equipe de informação',
      '"RTG"',
      'Colaboração assistida',
      'Ecossistema WazzimaGiygg',
      'GESPAI (Gestão de Soluções e Projetos na Área da Informação)',
      'MASPIA (Manager in Solution and Projects in Information area)',
      'NukePhoenix Developer',
      'Quatro dois mil e um',
      'Parcerias',
      'WikiWorldWeb',
      'Testadores beta',
      '99X',
      'Corobeiniki',
      'Homenagem e tributo à',
      'Cida (2023)',
      'Geraldina Maria (2012)',
      'Hermelinda (2008)',
      'Iracema (2013)',
      'José Carlos (2009)',
      'Luciano (2024)',
      'Pedro (1987)',
      'Roberto (2026)',
      'Agradecimentos ao principal patrocinador',
      'Pedro Henrique "WazzimaGiygg" Cardona Peres',
      'Agradecimentos à',
      'Você que jogou este jogo',
    ];
    for (const token of requiredNames) {
      assert.ok(flatText.includes(token), `Crédito obrigatório ausente: ${token}`);
    }

    assert.equal(CREDITS_CASTLE_NAME, 'WikiWorldWeb');
    assert.equal(CREDITS_BANNER_TEXT, 'OBRIGADO!');
    assert.equal(CREDITS_FINAL_WORD, 'Fim');
  });

  await test('Cenas dos créditos cobrem todos os 13 biomas, jogadores variados, 40 monstros e tela Fim', () => {
    assert.equal(CREDITS_JOURNEY_BIOMES.length, 13);
    assert.equal(CREDITS_MONSTER_CAST.length, 40);
    const castTypes = new Set(CREDITS_MONSTER_CAST.map(m => m.type));
    assert.equal(castTypes.size, 40, 'Todos os 40 monstros do jogo devem estar sem duplicidade no elenco');
    for (const expectedMonster of [
      'goomba', 'para_goomba', 'galoomba', 'koopa', 'red_koopa', 'paratroopa', 'koopatrol',
      'shy_guy', 'piranha', 'blooper', 'cheep_cheep', 'fast_cheep', 'urchin', 'torpedo_ted',
      'bullet_bill', 'bob_omb', 'boo', 'swoop', 'dry_bones', 'hammer_bro', 'fire_bro',
      'boomerang_bro', 'sumo_bro', 'spiny', 'buzzy_beetle', 'spike_top', 'monty_mole',
      'pokey', 'wiggler', 'lakitu', 'chargin_chuck', 'rex', 'fuzzy', 'chain_chomp',
      'thwomp', 'magikoopa', 'lava_bubble', 'boom_boom', 'bowser_jr', 'bowser',
    ] as const) {
      assert.ok(castTypes.has(expectedMonster), `Monstro ausente nos créditos: ${expectedMonster}`);
    }
    assert.equal(CREDITS_MONSTER_CAST[CREDITS_MONSTER_CAST.length - 1].type, 'bowser');
    assert.ok(CREDITS_CELEBRATION_PLAYERS.length >= 6);

    const uniqueSizes = new Set(CREDITS_CELEBRATION_PLAYERS.map(p => p.size));
    const uniqueScales = new Set(CREDITS_CELEBRATION_PLAYERS.map(p => p.scale));
    assert.ok(uniqueSizes.has('small') && uniqueSizes.has('super'), 'Jogadores comemorando devem variar em tamanho');
    assert.ok(uniqueScales.size >= 4, 'Jogadores comemorando devem ter escalas variadas');

    const p1 = resolveCreditsPhase(0);
    assert.equal(p1.phase, 'journey');
    assert.equal(p1.biomeIndex, 0);

    const p2 = resolveCreditsPhase(CREDITS_TIMING.journeyDurationSec + 1);
    assert.equal(p2.phase, 'castle_arrival');

    const p3 = resolveCreditsPhase(
      CREDITS_TIMING.journeyDurationSec + CREDITS_TIMING.castleArrivalDurationSec + 1.5
    );
    assert.equal(p3.phase, 'monsters');
    assert.equal(p3.monsterIndex, 1);

    const p4 = resolveCreditsPhase(
      CREDITS_TIMING.journeyDurationSec +
        CREDITS_TIMING.castleArrivalDurationSec +
        CREDITS_TIMING.monstersDurationSec +
        1
    );
    assert.equal(p4.phase, 'fim');
  });

  await test('Singleplayer (7-5) e Modo World (w7-5-castelo) ativam Créditos Finais após resgatar Princesa Femboy', () => {
    // 1. Singleplayer 7-5
    const spEngine = createFreshEngine();
    spEngine.loadLevel(createSingleplayerLevel(7, 5), false, false, false);
    spEngine.intermissionTimer = 0;
    assert.equal(spEngine.isEndingCreditsActive, false);
    assert.equal(spEngine.isCampaignVictory, false);

    spEngine.advanceToNextLevel();
    assert.equal(spEngine.isEndingCreditsActive, true);
    assert.equal(spEngine.endingCreditsSource, 'singleplayer');
    assert.equal(spEngine.isCampaignVictory, false);

    // Enquanto créditos rodam, update não avança física de jogo
    const prevElapsedMs = spEngine.stageElapsedMs;
    spEngine.update(16.67);
    assert.equal(spEngine.stageElapsedMs, prevElapsedMs);

    // Finalizar créditos libera tela Campaign Victory
    spEngine.finishEndingCredits();
    assert.equal(spEngine.isEndingCreditsActive, false);
    assert.equal(spEngine.endingCreditsSource, null);
    assert.equal(spEngine.isCampaignVictory, true);

    // 2. Modo World castelo final (w7-5-castelo)
    const worldCfg = getDefaultWorldMapJson();
    const w7Island = worldCfg.islands.find(i => i.nodes.some(n => n.id === 'w7-5-castelo'));
    assert.ok(w7Island);
    const w7BossNode = w7Island!.nodes.find(n => n.id === 'w7-5-castelo');
    assert.ok(w7BossNode);
    const resolvedFinalStage = resolveWorldStageForNode(w7BossNode!, []);
    assert.equal(resolvedFinalStage.isFinalCastle, true);

    const smwEngine = createFreshEngine();
    let completedWorldNode = '';
    smwEngine.onSmwStageCompleted = nodeId => {
      completedWorldNode = nodeId;
    };
    smwEngine.startSmwStage(resolvedFinalStage, false);
    smwEngine.intermissionTimer = 0;
    smwEngine.advanceToNextLevel();

    assert.equal(completedWorldNode, 'w7-5-castelo');
    assert.equal(smwEngine.isEndingCreditsActive, true);
    assert.equal(smwEngine.endingCreditsSource, 'smw_world_map');
    assert.equal(smwEngine.isCampaignVictory, false);

    smwEngine.finishEndingCredits();
    assert.equal(smwEngine.isEndingCreditsActive, false);
    assert.equal(smwEngine.endingCreditsSource, null);
  });

  await test('SpriteAtlas recoloriza jogadores e GameCanvas/Overlay integram os Créditos Finais', () => {
    const atlas = SpriteAtlas.get();
    const recoloredA = atlas.getRecoloredMarioSprite(atlas.marioSmallIdle, [0, 168, 0], [24, 96, 24]);
    const recoloredB = atlas.getRecoloredMarioSprite(atlas.marioSmallIdle, [0, 168, 0], [24, 96, 24]);
    assert.equal(recoloredA, recoloredB, 'Cache do recolor deve reaproveitar o mesmo canvas');

    const overlaySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EndingCreditsOverlay.tsx'), 'utf8');
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    assert.ok(overlaySrc.includes('CREDITS_SECTIONS'));
    assert.ok(overlaySrc.includes('CREDITS_CASTLE_NAME'));
    assert.ok(overlaySrc.includes('CREDITS_BANNER_TEXT'));
    assert.ok(overlaySrc.includes('CREDITS_MONSTER_CAST'));
    assert.ok(overlaySrc.includes('CREDITS_FINAL_WORD'));
    assert.ok(overlaySrc.includes('getRecoloredMarioSprite'));
    assert.ok(canvasSrc.includes('EndingCreditsOverlay'));
    assert.ok(canvasSrc.includes('handleCompleteEndingCredits'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.31.CR.1'));
  });

  await test('Tempo dos créditos acompanha a duração de credits.mid e adapta dinamicamente com fallback seguro', () => {
    const creditsMidi = getRepositoryDefaultMidiBgm('credits');
    assert.ok(creditsMidi && creditsMidi.durationSec > 90, 'credits.mid deve estar carregado do repositório');
    assert.equal(CREDITS_TIMING.targetMidiDurationSec, creditsMidi!.durationSec);
    assert.ok(
      CREDITS_TIMING.totalDurationSec <= creditsMidi!.durationSec &&
        CREDITS_TIMING.totalDurationSec >= creditsMidi!.durationSec - 4,
      `Duração ativa dos créditos (${CREDITS_TIMING.totalDurationSec}s) deve acompanhar credits.mid (${creditsMidi!.durationSec}s)`
    );

    const beforeEnd = resolveCreditsPhase(CREDITS_TIMING.totalDurationSec - 0.1, CREDITS_TIMING);
    assert.equal(beforeEnd.phase, 'monsters');
    const atTrackEnd = resolveCreditsPhase(creditsMidi!.durationSec, CREDITS_TIMING);
    assert.equal(atTrackEnd.phase, 'fim');

    // Escala dinâmica para diferentes durações de MIDI (curta, média e longa)
    for (const dur of [24, 90, 200]) {
      const scaled = getCreditsTimingForDuration(dur);
      assert.equal(scaled.targetMidiDurationSec, dur);
      assert.ok(scaled.totalDurationSec < dur && scaled.totalDurationSec >= dur - 4);
      assert.equal(resolveCreditsPhase(0, scaled).phase, 'journey');
      assert.equal(resolveCreditsPhase(dur, scaled).phase, 'fim');
    }

    // Fallback seguro quando credits.mid está ausente/desabilitado
    setRepositoryMidiDisabledForTest(true);
    try {
      const fallback = getCreditsTiming();
      assert.equal(fallback.targetMidiDurationSec, null);
      assert.equal(fallback.totalDurationSec, DEFAULT_CREDITS_FALLBACK_DURATION_SEC);
      assert.equal(resolveCreditsPhase(fallback.totalDurationSec + 0.5, fallback).phase, 'fim');
    } finally {
      setRepositoryMidiDisabledForTest(false);
    }

    const playback = SoundEngine.get().getCreditsPlaybackState();
    assert.equal(playback.durationSec, creditsMidi!.durationSec);
    const overlaySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EndingCreditsOverlay.tsx'), 'utf8');
    assert.ok(overlaySrc.includes('getCreditsPlaybackState'));
    assert.ok(overlaySrc.includes('getCreditsTimingForDuration'));
  });

  await test('Fases do Modo World (Mundos 1-7, Submundos 1-7, Biomas 0115..011C e Palácios) são maiores e estruturalmente distintas entre si', () => {
    const pack = getDefaultWorldMapJson();
    const layoutFingerprints = new Map<string, string>();
    let checkedWorldStages = 0;

    const fingerprintStage = (lvl: LevelData) => {
      const cols: string[] = [];
      for (let x = 0; x < lvl.width; x++) {
        let colBits = '';
        for (let y = 0; y < lvl.height; y++) {
          const t = lvl.tiles[y]?.[x];
          colBits += t ? t.type[0] : '.';
        }
        cols.push(colBits);
      }
      const fpSig = (lvl.floatingPlatforms || []).map(f => `${f.x},${f.y},${f.axis}`).join(';');
      return `${lvl.width}|${cols.join('')}|${fpSig}`;
    };

    for (const island of pack.islands) {
      for (const node of island.nodes) {
        if (isSmwPortalNode(node)) continue;
        const stage = resolveWorldStageForNode(node, [], island.name);
        if (node.isSwitchPalace) {
          assert.equal(
            stage.width,
            720,
            `${island.id}/${node.code}: palácio de botão deve estar maximizado em 720 colunas (atual: ${stage.width})`
          );
        } else {
          assert.equal(
            stage.width,
            720,
            `${island.id}/${node.code}: fase do Modo World deve estar maximizada em 720 colunas (atual: ${stage.width})`
          );
        }
        assert.equal(hasValidStageGoal(stage) || node.id === 'wiki-2-caverna', true);

        const fp = fingerprintStage(stage);
        const collision = layoutFingerprints.get(fp);
        assert.equal(
          collision,
          undefined,
          `${island.id}/${node.code} não pode repetir o mesmo layout de ${collision}`
        );
        layoutFingerprints.set(fp, `${island.id}/${node.code}`);
        checkedWorldStages++;
      }
    }
    assert.ok(checkedWorldStages >= 50, `Esperado >= 50 nós jogáveis no Modo World (encontrados: ${checkedWorldStages})`);

    // Todos os 8 biomas (0115..011C) devem estar em 720 colunas e únicos entre si
    const biomeFactories = [
      createWorldDesertStage,
      createWorldSnowStage,
      createWorldSkyStage,
      createWorldForestStage,
      createWorldVolcanoStage,
      createWorldNightStage,
      createWorldSunsetStage,
      createWorldStarWorldStage,
    ];
    const biomeFps = new Set<string>();
    for (const factory of biomeFactories) {
      const bStage = factory();
      assert.equal(bStage.width, 720, `${bStage.hexId} deve estar maximizado em 720 colunas (atual: ${bStage.width})`);
      const bFp = fingerprintStage(bStage);
      assert.equal(biomeFps.has(bFp), false, `${bStage.hexId} não pode compartilhar layout idêntico com outro bioma`);
      biomeFps.add(bFp);
    }

    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.31.MW.1'));
  });
}

async function runLunarMagicEnrichmentAndSecurityTests() {
  console.log('\n[13/13] Enriquecimento Lunar Magic no Editor e Endurecimento de Regras/Servidor');

  await test('mirrorLevelScreenAt, adaptLevelTilesToTheme e clearLevelSprites funcionam com integridade', () => {
    const lvl = createBlankCustomLevel('LM ENRICH', 'overworld', 48);
    // Colocar bloco em T00 (tx=2) para garantir isolamento de tela
    lvl.tiles[10][2] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 };
    // Em T01 (tx=16..31), colocar cano em tx=18..19 e tijolo em tx=17
    lvl.tiles[10][17] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    lvl.tiles[11][18] = { type: 'pipe_top_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
    lvl.tiles[11][19] = { type: 'pipe_top_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
    lvl.enemies.push({ x: 18 * 16, y: 10 * 16, type: 'goomba', facing: 'left' });
    lvl.coins.push({ x: 20 * 16, y: 8 * 16 });
    lvl.floatingPlatforms = [{ x: 22 * 16, y: 9 * 16, width: 48, height: 10, axis: 'horizontal', range: 24, speed: 0.035 }];

    mirrorLevelScreenAt(lvl, 1);
    assert.equal(lvl.tiles[10][2]?.type, 'ground', 'Tela T00 não deve ser alterada ao espelhar T01');
    // tx=17 -> 16 + (15 - 1) = 30
    assert.equal(lvl.tiles[10][30]?.type, 'brick');
    // tx=18 (pipe_top_left) -> tx=29 (pipe_top_right), tx=19 (pipe_top_right) -> tx=28 (pipe_top_left)
    assert.equal(lvl.tiles[11][28]?.type, 'pipe_top_left');
    assert.equal(lvl.tiles[11][29]?.type, 'pipe_top_right');
    assert.equal(lvl.enemies[0].facing, 'right');

    const converted = adaptLevelTilesToTheme(lvl, 'castle');
    assert.ok(converted >= 2, 'adaptLevelTilesToTheme deve converter ground/brick para castle_stone/castle_brick');
    assert.equal(lvl.tiles[10][2]?.type, 'castle_stone');
    assert.equal(lvl.tiles[10][30]?.type, 'castle_brick');
    assert.equal(lvl.theme, 'castle');
    assert.equal(lvl.bgColor, THEME_DEFAULT_BG.castle);

    const removed = clearLevelSprites(lvl);
    assert.equal(removed, 3);
    assert.equal(lvl.enemies.length, 0);
    assert.equal(lvl.coins.length, 0);
    assert.equal(lvl.floatingPlatforms, undefined);
    assert.equal(lvl.tiles[10][2]?.type, 'castle_stone', 'Blocos devem ser preservados após limpar sprites');
  });

  await test('LevelEditorModal expõe novas ferramentas do Lunar Magic (Moldura, Inspecionar, Sprites, Carimbos e Map16)', () => {
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    for (const token of [
      'applyFrameBrush',
      'mirrorLevelScreenAt',
      'adaptLevelTilesToTheme',
      'clearLevelSprites',
      'showSpritesPanel',
      'coinsLeft',
      'piranha_pipe',
      'lava_bridge',
      'platform_chasm',
      'secret_key_alcove',
      'switch_palace_altar',
      'Telas:',
    ]) {
      assert.ok(editorSrc.includes(token), `LevelEditorModal.tsx deve conter ${token}`);
    }
  });

  await test('firestore.rules, firebase-blueprint.json e server.ts aplicam validação endurecida', () => {
    const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    const blueprint = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'));

    assert.ok(rulesSrc.includes('function isSafePhotoUrl(url)'));
    assert.ok(rulesSrc.includes('function isValidHexColor(color)'));
    assert.ok(rulesSrc.includes('data.x is number && data.x >= -100 && data.x <= 20000'));
    assert.ok(rulesSrc.includes('data.y is number && data.y >= -200 && data.y <= 1000'));
    assert.ok(rulesSrc.includes('data.seed is int && data.seed >= 0 && data.seed <= 2147483647'));
    assert.ok(rulesSrc.includes('data.score is int && data.score >= 0 && data.score <= 999999999'));
    assert.ok(rulesSrc.includes('data.playsCount is int && data.playsCount >= 0 && data.playsCount <= 10000000'));
    assert.ok(rulesSrc.includes('incoming().email.lower() == request.auth.token.email.lower()'));
    assert.ok(rulesSrc.includes('resource != null'));

    assert.ok(serverSrc.includes("express.json({ limit: '16kb' })"));
    assert.ok(serverSrc.includes('Number.isFinite(rawData.x)'));
    assert.ok(serverSrc.includes('Number.isFinite(ev.x)'));
    assert.ok(serverSrc.includes('Number.isFinite(payload.t)'));

    assert.equal(blueprint.entities.CommunityLevel.properties.bgColor.pattern, '^#[0-9a-fA-F]{3,8}$');
    assert.equal(blueprint.entities.UserProfile.properties.photoUrl.pattern, '^(|https://.*)$');
    assert.equal(fs.existsSync(path.resolve(process.cwd(), 'DRAFT_firestore.rules')), false);
  });
}

async function runR126N90PipeEntryAndMidiTests() {
  console.log('\n[14/14] Correção R1.26.N9.0 — Entrada no Mapa (Início Mário) e BGM .MIDI (Em fase de testes)');

  await test('parseMidiFileToCustomBgm converte arquivo .midi binário em CustomMidiBgm válido e rejeita buffers inválidos', () => {
    const midiBytes = buildTestStandardMidiBytes(
      [
        { deltaTicks: 0, midiNote: 60, durationTicks: 120, velocity: 100, channel: 0 },
        { deltaTicks: 120, midiNote: 64, durationTicks: 120, velocity: 92, channel: 0 },
        { deltaTicks: 120, midiNote: 48, durationTicks: 240, velocity: 85, channel: 1 },
      ],
      140,
      120
    );
    const parsed = parseMidiFileToCustomBgm(midiBytes, 'tema_teste.midi');
    assert.equal(parsed.name, 'tema_teste');
    assert.equal(parsed.bpm, 140);
    assert.equal(parsed.experimental, true);
    assert.equal(parsed.notes.length, 3);
    assert.ok(parsed.durationSec >= 0.5);
    assert.equal(parsed.notes[0].m, 60);
    assert.equal(parsed.notes[2].r, 1, 'Notas graves (<52) devem mapear para voz de baixo');

    assert.throws(() => parseMidiFileToCustomBgm(new Uint8Array([1, 2, 3, 4]), 'bad.mid'));
    const badMagic = new Uint8Array(24);
    assert.throws(() => parseMidiFileToCustomBgm(badMagic, 'invalid.midi'));
  });

  await test('serializeLevelToFileJson, parseImportedLevelFile e Firestore round-trip preservam customMidiBgm e entryType/entryPipeDir', () => {
    const midiBytes = buildTestStandardMidiBytes(
      [
        { deltaTicks: 0, midiNote: 67, durationTicks: 120, velocity: 100, channel: 0 },
        { deltaTicks: 120, midiNote: 72, durationTicks: 240, velocity: 100, channel: 0 },
      ],
      125,
      120
    );
    const parsedMidi = parseMidiFileToCustomBgm(midiBytes, 'overworld_remix.mid');

    const lvl = createBlankCustomLevel('FASE MIDI CANO', 'overworld', 60);
    lvl.entryType = 'pipe';
    lvl.entryPipeDir = 'right';
    lvl.customMidiBgm = parsedMidi;
    lvl.flagX = 50 * 16;

    const jsonText = serializeLevelToFileJson(lvl);
    const reimported = parseImportedLevelFile(jsonText);
    assert.equal(reimported.entryType, 'pipe');
    assert.equal(reimported.entryPipeDir, 'right');
    assert.ok(reimported.customMidiBgm);
    assert.equal(reimported.customMidiBgm?.name, 'overworld_remix');
    assert.equal(reimported.customMidiBgm?.bpm, 125);
    assert.equal(reimported.customMidiBgm?.notes.length, 2);

    const cloudDoc = buildCommunityLevelDocument(
      reimported,
      { uid: 'user_test_1', displayName: 'Criador' },
      { levelId: 'lvl_midi_1', description: 'Teste MIDI' }
    );
    assert.equal(findNestedArrayPath(cloudDoc), null, 'Documento Firestore não pode ter arrays aninhados');
    assert.ok(cloudDoc.customMidiBgm);
    const restored = firestoreDocToCommunityLevel('lvl_midi_1', cloudDoc as unknown as Record<string, unknown>);
    assert.equal(restored.level.entryType, 'pipe');
    assert.equal(restored.level.entryPipeDir, 'right');
    assert.equal(restored.level.customMidiBgm?.name, 'overworld_remix');
    assert.equal(sanitizeCustomMidiBgm({ name: 'x', notes: [] }), undefined);
  });

  await test('GameEngine aplica saída de cano (up/down/right/left) ou entrada normal e inicia MIDI BGM customizada', () => {
    const engine = new GameEngine();
    engine.isGameStarted = true;

    for (const dir of ['up', 'down', 'right', 'left'] as const) {
      const pipeLevel = createBlankCustomLevel(`PIPE ${dir}`, 'overworld', 60);
      pipeLevel.marioStart = { x: 48, y: 176 };
      pipeLevel.entryType = 'pipe';
      pipeLevel.entryPipeDir = dir;
      engine.loadLevel(pipeLevel, false);
      assert.equal(engine.marioState, 'pipe_exiting', `Direção ${dir} deve iniciar em pipe_exiting`);
    }

    const normalLevel = createBlankCustomLevel('NORMAL', 'overworld', 60);
    normalLevel.entryType = 'normal';
    normalLevel.customMidiBgm = parseMidiFileToCustomBgm(
      buildTestStandardMidiBytes([{ deltaTicks: 0, midiNote: 60, durationTicks: 120 }], 120),
      'fase_custom.mid'
    );
    engine.loadLevel(normalLevel, false);
    assert.equal(engine.marioState, 'idle');
    assert.equal((engine as unknown as { sound: { currentTrack: string; stopMusic: () => void } }).sound.currentTrack, 'custom_midi');

    // Simula fluxo exato de teste do Editor (playCustomLevel) desde a 1ª execução
    const playtestEngine = new GameEngine();
    playtestEngine.playCustomLevel(normalLevel, false);
    assert.equal(
      (playtestEngine as unknown as { sound: { currentTrack: string } }).sound.currentTrack,
      'custom_midi',
      'MIDI importada deve tocar imediatamente na primeira tentativa de teste no editor'
    );
    (playtestEngine as unknown as { sound: { stopMusic: () => void } }).sound.stopMusic();
  });

  await test('LevelEditorModal, UpdatesModal e firestore.rules expõem R1.26.N9.0 completamente e fechamento para teste preserva BGM MIDI', () => {
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

    for (const token of [
      'Início (Mário) — Entrada no Mapa:',
      'Saída de Cano',
      'Criar Cano no Início',
      'parseMidiFileToCustomBgm',
      'Em fase de testes',
      'Importar .MIDI',
      'CANO ',
      'isPreviewingMidiRef',
    ]) {
      assert.ok(editorSrc.includes(token), `LevelEditorModal.tsx deve conter "${token}"`);
    }

    // Garante que o efeito de isOpen não chama SoundEngine.get().stopMusic() incondicionalmente no cleanup ao fechar para testar a fase
    const isOpenEffectMatch = editorSrc.match(/useEffect\(\(\)\s*=>\s*\{\s*if\s*\(!isOpen\)\s*\{\s*stopMidiPreview\(\);\s*\}([\s\S]*?)\},\s*\[isOpen,\s*stopMidiPreview\]\);/);
    assert.ok(isOpenEffectMatch, 'useEffect([isOpen, stopMidiPreview]) deve existir');
    assert.equal(
      isOpenEffectMatch![1].includes('stopMusic'),
      false,
      'Fechar o editor ao clicar em JOGAR FASE não pode chamar SoundEngine.get().stopMusic() no cleanup'
    );

    assert.ok(rulesSrc.includes('function isValidCustomMidiBgm(bgm)'));
    assert.ok(rulesSrc.includes("'customMidiBgm'"));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.26.N9.0'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.26.N9.1'));
  });

  await test('Vincular fase JSON + arquivo .midi reproduz a trilha durante execução e reinício no Modo World e protege Firestore contra arrays aninhados', () => {
    const midiBytes = buildTestStandardMidiBytes(
      [
        { deltaTicks: 0, midiNote: 64, durationTicks: 120, velocity: 100, channel: 0 },
        { deltaTicks: 120, midiNote: 67, durationTicks: 120, velocity: 100, channel: 0 },
        { deltaTicks: 120, midiNote: 72, durationTicks: 240, velocity: 96, channel: 0 },
      ],
      138,
      120
    );

    const baseStage = createBlankCustomLevel('WORLD JSON MIDI', 'desert', 80);
    baseStage.hexId = '0115';
    baseStage.flagX = 70 * 16;
    const rawJson = serializeLevelToFileJson(baseStage);

    // 1. Vincula JSON da fase com o arquivo MIDI
    const bound = bindMidiToStageJsonText(rawJson, midiBytes, 'deserto_tema.mid');
    assert.ok(bound.level.customMidiBgm);
    assert.equal(bound.level.customMidiBgm?.name, 'deserto_tema');
    const reimportedStage = parseImportedLevelFile(bound.updatedJsonText);
    assert.equal(reimportedStage.customMidiBgm?.name, 'deserto_tema');

    // 2. Vincula ao nó do Modo World via custom:<id> e executa no motor do Modo World
    const world = getDefaultWorldMapJson();
    const targetNode = world.islands[0].nodes[0];
    targetNode.stageKey = `custom:${reimportedStage.id}`;
    targetNode.hexId = reimportedStage.hexId;
    targetNode.customMidiBgm = reimportedStage.customMidiBgm;

    const roundTripWorld = parseWorldMapJson(serializeWorldMapToJson(world));
    const resolvedNode = roundTripWorld.islands[0].nodes[0];
    assert.equal(resolvedNode.customMidiBgm?.name, 'deserto_tema');

    const resolvedStage = resolveWorldStageForNode(
      resolvedNode,
      [reimportedStage],
      roundTripWorld.islands[0].name
    );
    assert.equal(resolvedStage.customMidiBgm?.name, 'deserto_tema');

    const worldEngine = new GameEngine();
    worldEngine.registerCustomLevels([reimportedStage]);
    worldEngine.startSmwStage(resolvedStage, true);
    assert.equal(
      (worldEngine as unknown as { sound: { currentTrack: string } }).sound.currentTrack,
      'custom_midi',
      'Fase JSON vinculada a MIDI deve tocar custom_midi ao iniciar no Modo World'
    );

    // 3. Reiniciar fase no Modo World deve preservar a fase JSON e sua música MIDI
    worldEngine.restartGame();
    assert.equal(
      (worldEngine as unknown as { sound: { currentTrack: string } }).sound.currentTrack,
      'custom_midi',
      'Reiniciar fase no Modo World deve manter a música MIDI vinculada'
    );
    (worldEngine as unknown as { sound: { stopMusic: () => void } }).sound.stopMusic();

    // 4. Palácio Interruptor no Modo World com MIDI vinculada também deve reproduzir custom_midi
    const switchStage = resolveWorldStageForNode(
      {
        id: 'wiki-switch-yellow',
        order: 99,
        code: 'PA',
        title: 'Palácio MIDI',
        subtitle: '',
        theme: 'overworld',
        isSwitchPalace: true,
        switchColor: 'yellow',
        mapX: 50,
        mapY: 50,
        customMidiBgm: bound.midi,
      },
      [],
      'Ilha Teste'
    );
    const palaceEngine = new GameEngine();
    palaceEngine.startSmwStage(switchStage, true);
    assert.equal(
      (palaceEngine as unknown as { sound: { currentTrack: string } }).sound.currentTrack,
      'custom_midi'
    );
    (palaceEngine as unknown as { sound: { stopMusic: () => void } }).sound.stopMusic();

    // 5. buildWorldOnlineWorldDocData deve remover customMidiBgm dos nós (sem arrays aninhados no Firestore)
    const onlineDoc = buildWorldOnlineWorldDocData(
      roundTripWorld.islands[0].id,
      roundTripWorld.islands[0],
      {
        uploadedByUid: 'bureaucrat_uid_1',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
    assert.equal(
      findNestedArrayPath(onlineDoc),
      null,
      'Documento world_online_worlds não pode conter arrays aninhados vindos de customMidiBgm nos nós'
    );

    // 6. Controles de UI devem existir no Editor de Fases e Editor do Mundo
    const editorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'),
      'utf8'
    );
    const worldEditorSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/WorldEditorPanel.tsx'),
      'utf8'
    );
    const overworldMapSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/SmwOverworldMap.tsx'),
      'utf8'
    );
    assert.ok(editorSrc.includes('Vincular Fase JSON'));
    assert.ok(editorSrc.includes('Executar no Modo World'));
    assert.ok(editorSrc.includes('Exportar JSON c/ MIDI'));
    assert.ok(worldEditorSrc.includes('FASE JSON + BGM .MIDI (MODO WORLD)'));
    assert.ok(worldEditorSrc.includes('Importar Fase .JSON p/ Nó'));
    assert.ok(worldEditorSrc.includes('Vincular .MID / .MIDI'));
    assert.ok(overworldMapSrc.includes('MIDI: {nodeMidi.name}'));
  });
}

async function runR1021L44AndMidiTests() {
  console.log('\n[16] Correção R1.02.1L4.4 (Switch Azul), MIDIs Padrão do Repositório e R1.02.18D.4 (Nuvem MIDI JSON -> .midi)...');

  await test('R1.02.1L4.4: Switch Azul desaparece após 1o uso e reverte blocos ao morrer sem prender moedas', () => {
    const engine = createFreshEngine();
    const base = createWorld1_1();
    const blueX = 64;
    const blueY = 192;
    const coinPositions = [
      { x: 112, y: 176 },
      { x: 128, y: 176 },
      { x: 144, y: 176 },
    ];
    base.enemies = [];
    base.coins = coinPositions.map(c => ({ ...c }));
    base.carryables = [{ kind: 'p_switch_blue', x: blueX, y: blueY }];
    // Garante vazio nos tiles das moedas antes do switch
    for (const c of coinPositions) {
      base.tiles[Math.floor(c.y / 16)][Math.floor(c.x / 16)] = null;
    }

    engine.playCustomLevel(base, false);
    engine.intermissionTimer = 0;
    engine.enemies = [];
    stepEngine(engine, 5);
    assert.equal(engine.carryables.filter(c => c.kind === 'p_switch_blue').length, 1);

    // Mario pisa no Switch Azul móvel
    const blueObj = engine.carryables.find(c => c.kind === 'p_switch_blue')!;
    engine.marioX = blueObj.x;
    engine.marioY = blueObj.y - 18;
    engine.marioVy = 4.5;
    engine.marioGrounded = false;
    engine.update(16.67);

    assert.equal(blueObj.pressed, true, 'Switch Azul deve marcar como pressionado');
    assert.ok(engine.pSwitchBlueTimer > 0, 'Temporizador do Switch Azul deve estar ativo');
    assert.equal(
      engine.items.filter(i => i.type === 'coin').length,
      0,
      'Moedas devem virar blocos enquanto Switch Azul está ativo'
    );
    for (const c of coinPositions) {
      const tile = engine.level.tiles[Math.floor(c.y / 16)][Math.floor(c.x / 16)];
      assert.equal(tile?.type, 'brick', 'Cada moeda deve virar um tile brick enquanto ativo');
    }

    // Avança 20 frames -> Switch Azul desaparece após uso no cenário
    stepEngine(engine, 20);
    assert.equal(
      engine.carryables.some(c => c.kind === 'p_switch_blue'),
      false,
      'Switch Azul deve desaparecer do cenário após usado pela primeira vez'
    );

    // Mario morre com o Switch Azul ainda ativo
    engine.killMario(false);
    // Imediatamente após killMario, os tiles brick temporários não podem mais existir na level mutada
    for (const c of coinPositions) {
      const tile = engine.level.tiles[Math.floor(c.y / 16)][Math.floor(c.x / 16)];
      assert.equal(tile, null, 'Tiles brick temporários devem ser revertidos imediatamente na morte');
    }

    // Simula respawn na mesma fase (isRespawn = true)
    engine.loadLevel(engine.level, false, true, false);
    assert.equal(
      engine.items.filter(i => i.type === 'coin').length,
      coinPositions.length,
      'Todas as moedas originais devem retornar no respawn'
    );
    for (const c of coinPositions) {
      const tile = engine.level.tiles[Math.floor(c.y / 16)][Math.floor(c.x / 16)];
      assert.equal(
        tile,
        null,
        'CRÍTICO: Nenhuma moeda pode ficar presa dentro de bloco brick após morrer com Switch Azul ativo'
      );
    }
    assert.equal(
      engine.carryables.some(c => c.kind === 'p_switch_blue'),
      false,
      'Switch Azul já usado na primeira vez não pode reaparecer no mesmo cenário após respawn'
    );

    // Entrar novamente do zero (não-respawn) reinicia normalmente o cenário
    engine.playCustomLevel(base, false);
    assert.equal(
      engine.carryables.filter(c => c.kind === 'p_switch_blue').length,
      1,
      'Entrada nova na fase deve permitir usar o Switch Azul na primeira vez novamente'
    );
  });

  await test('Arquivos MIDI padrão do repositório representam fases do jogo e fazem fallback sem arquivos', () => {
    const sound = SoundEngine.get();
    try {
      setRepositoryMidiDisabledForTest(false);
      const loadedKeys = listLoadedRepositoryMidiTracks();
      for (const track of REPO_MIDI_TRACKS) {
        assert.ok(loadedKeys.includes(track), `Track padrão .mid deve existir no repositório: ${track}`);
        const bgm = getRepositoryDefaultMidiBgm(track);
        assert.ok(bgm && bgm.notes.length >= 16, `MIDI padrão "${track}.mid" deve compilar notas válidas`);
      }

      sound.playMusic('overworld');
      const statusWithRepo = sound.getStatus();
      assert.equal(statusWithRepo.currentTrack, 'overworld', 'currentTrack deve manter overworld');
      assert.equal(statusWithRepo.activeMidiSource, 'repo_midi', 'Deve reproduzir arquivo MIDI padrão do repositório');

      // Simula ausência de arquivos .mid/.seq no repositório -> passa a música padrão sintetizada do projeto
      setRepositoryMidiDisabledForTest(true);
      setRepositoryDigitalDisabledForTest(true);
      sound.playMusic('overworld');
      const statusFallback = sound.getStatus();
      assert.equal(statusFallback.currentTrack, 'overworld');
      assert.equal(
        statusFallback.activeMidiSource,
        'none',
        'Na ausência de arquivos MIDI no repositório, deve executar a música sintetizada padrão'
      );
      assert.ok(
        (sound as unknown as { currentScore: unknown[] }).currentScore.length > 0,
        'Partitura sintetizada padrão do projeto deve estar ativa no fallback'
      );
    } finally {
      setRepositoryMidiDisabledForTest(false);
      setRepositoryDigitalDisabledForTest(false);
      sound.stopMusic();
    }
  });

  await test('R1.02.18D.4: Nuvem MIDI (JSON -> compila .midi) + seleção em mapas + fallback padrão', async () => {
    const sampleBytes = buildTestStandardMidiBytes([
      { deltaTicks: 0, durationTicks: 120, midiNote: 60 },
      { deltaTicks: 120, durationTicks: 120, midiNote: 64 },
      { deltaTicks: 120, durationTicks: 120, midiNote: 67 },
      { deltaTicks: 120, durationTicks: 120, midiNote: 72 },
    ]);
    const parsedMidi = parseMidiFileToCustomBgm(sampleBytes, 'tema_nuvem.mid');
    const cloudDoc = buildCloudMidiTrackDocument(
      parsedMidi,
      { uid: 'creator_uid_1', displayName: 'Criador Nuvem' },
      { trackId: 'midi_tema_nuvem_1', titleOverride: 'Tema Nuvem' }
    );
    assert.equal(findNestedArrayPath(cloudDoc), null, 'Documento midi_tracks JSON não pode ter arrays aninhados');
    assert.equal(cloudDoc.notesCount, cloudDoc.notes.length);

    // Simula download do JSON da nuvem + compilação em binário .midi
    const cloudStore = new Map<string, Record<string, unknown>>([
      [
        cloudDoc.trackId,
        {
          ...cloudDoc,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ],
    ]);
    const mockFetcher = async (trackId: string) => cloudStore.get(trackId) ?? null;

    const compiledBinary = compileCustomMidiBgmToStandardMidiBytes(parsedMidi);
    assert.equal(
      String.fromCharCode(compiledBinary[0], compiledBinary[1], compiledBinary[2], compiledBinary[3]),
      'MThd',
      'Compilador deve gerar cabeçalho SMF MThd válido'
    );
    const compiledFromJson = compileCloudMidiJsonToMidiExecution(cloudDoc, 'tema_nuvem.mid');
    assert.ok(compiledFromJson && compiledFromJson.bgm.notes.length > 0);

    const dlResult = await downloadAndCompileCloudMidiTrack(cloudDoc.trackId, {
      fetcher: mockFetcher,
    });
    assert.ok(dlResult, 'Download + compilação da nuvem deve retornar resultado válido');
    assert.equal(
      String.fromCharCode(
        dlResult!.compiledMidiBytes[0],
        dlResult!.compiledMidiBytes[1],
        dlResult!.compiledMidiBytes[2],
        dlResult!.compiledMidiBytes[3]
      ),
      'MThd'
    );

    // Fase editada selecionando MIDI por nuvem (preservado em JSON, Comunidade e Modo World)
    const edited = createBlankCustomLevel('MAPA NUVEM MIDI', 'overworld', 60);
    edited.cloudMidiTrackId = cloudDoc.trackId;
    edited.cloudMidiTrackName = cloudDoc.title;
    edited.customMidiBgm = undefined;

    const jsonText = serializeLevelToFileJson(edited);
    const reimported = parseImportedLevelFile(jsonText);
    assert.equal(reimported.cloudMidiTrackId, cloudDoc.trackId);
    assert.equal(reimported.cloudMidiTrackName, cloudDoc.title);

    const communityDoc = buildCommunityLevelDocument(
      reimported,
      { uid: 'creator_uid_1', displayName: 'Criador' },
      { levelId: 'lvl_cloud_midi_1' }
    );
    assert.equal(findNestedArrayPath(communityDoc), null);
    const communityRec = firestoreDocToCommunityLevel('lvl_cloud_midi_1', communityDoc as unknown as Record<string, unknown>);
    assert.equal(communityRec.level.cloudMidiTrackId, cloudDoc.trackId);

    const worldNodeStage = resolveWorldStageForNode(
      {
        id: 'wiki-1-overworld',
        order: 0,
        code: '1-1',
        title: 'Nó Nuvem MIDI',
        subtitle: '',
        theme: 'overworld',
        mapX: 20,
        mapY: 50,
        stageKey: `custom:${reimported.id}`,
        cloudMidiTrackId: cloudDoc.trackId,
        cloudMidiTrackName: cloudDoc.title,
      },
      [reimported],
      'Mundo 1'
    );
    assert.equal(worldNodeStage.cloudMidiTrackId, cloudDoc.trackId);

    // Execução com Nuvem disponível -> compila .mid e reproduz custom_midi
    const resolvedAvailable = await resolveLevelCloudMidiForExecution(worldNodeStage, {
      fetcher: mockFetcher,
    });
    assert.equal(resolvedAvailable.source, 'cloud_midi_compiled');
    assert.ok(resolvedAvailable.compiledMidiBytes && resolvedAvailable.compiledMidiBytes.byteLength > 20);
    assert.ok(resolvedAvailable.level.customMidiBgm && resolvedAvailable.level.customMidiBgm.notes.length > 0);

    const sound = SoundEngine.get();
    try {
      const execEngine = createFreshEngine();
      execEngine.startSmwStage(resolvedAvailable.level, true);
      assert.equal(sound.getStatus().currentTrack, 'custom_midi');
      assert.equal(sound.getStatus().activeMidiSource, 'custom_midi');

      // Ausência/indisponibilidade do MIDI na nuvem -> executa som padrão sem erro
      const resolvedMissing = await resolveLevelCloudMidiForExecution(
        { ...worldNodeStage, cloudMidiTrackId: 'midi_inexistente_offline' },
        { fetcher: mockFetcher }
      );
      assert.equal(resolvedMissing.source, 'fallback_default');
      assert.equal(resolvedMissing.level.customMidiBgm, undefined);

      const fallbackEngine = createFreshEngine();
      fallbackEngine.startSmwStage(resolvedMissing.level, true);
      assert.equal(sound.getStatus().currentTrack, 'overworld');

      // Indisponibilidade por erro de rede no hook assíncrono do engine também faz fallback para som padrão
      let asyncCbDone = false;
      const hookEngine = createFreshEngine();
      hookEngine.onCloudMidiResolveNeeded = (_trackId, cb) => {
        cb(null);
        asyncCbDone = true;
      };
      hookEngine.playCustomLevel(resolvedAvailable.level, false);
      assert.equal(asyncCbDone, true);
      assert.equal(sound.getStatus().currentTrack, 'overworld');
    } finally {
      sound.stopMusic();
    }

    // Regras de segurança e blueprint devem conter midi_tracks + cloudMidiTrackId
    const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    const blueprintText = fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8');
    assert.ok(rulesText.includes('match /midi_tracks/{trackId}'));
    assert.ok(rulesText.includes('cloudMidiTrackId'));
    assert.ok(blueprintText.includes('"CloudMidiTrack"'));
    assert.ok(blueprintText.includes('"/midi_tracks/{trackId}"'));
  });
}

async function main() {
  console.log('=== Super Mario TypeScript — Suíte de Testes de Regressão (R0.15.6J.3 + R0.15.0.6L.4 + RW0.15.0.1DM.4 + RW0.15.0.PW.4 + R1.16.*) ===');
  await runPhysicsTests();
  await runPowerUpTests();
  await runScoringLivesAndGuardsTests();
  await runModesAndLevelsTests();
  await runFirebaseAndPolicyIntegrityTests();
  await runMultiplayerCompatibilityTests();
  await runSmartTvAdaptationTests();
  await runYellowSwitchPalaceTests();
  await runR116FixesTests();
  await runWorldOnlineAndLunarMagicTests();
  await runR124Rv8AndR12622m0Tests();
  await runR130AndR124Mg8Tests();
  await runEndingCreditsTests();
  await runLunarMagicEnrichmentAndSecurityTests();
  await runR126N90PipeEntryAndMidiTests();
  await runR1021L44AndMidiTests();
  console.log('\n[17] Correção R1.03.OP.5 — Enriquecimento Completo Lunar Magic no Editor...');

  await test('R1.03.OP.5: insertLevelScreenAt, deleteLevelScreenAt, swapLevelScreens, fillScreenStructure, replaceTileTypeInScreen e computeLevelStatistics', () => {
    const lvl = createBlankCustomLevel('LM SCREENS TEST', 'overworld', 48); // 3 telas: T00, T01, T02
    lvl.marioStart = { x: 2 * 16, y: 12 * 16 };
    lvl.flagX = 44 * 16;
    lvl.tiles[10][44] = { type: 'pole', content: 'none', bumpOffset: 0, bumpVel: 0 };
    lvl.tiles[10][4] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    lvl.tiles[10][20] = { type: 'question', content: 'coin', bumpOffset: 0, bumpVel: 0 };
    lvl.enemies.push({ type: 'goomba', x: 20 * 16, y: 12 * 16, facing: 'left' });
    lvl.coins.push({ x: 21 * 16, y: 9 * 16 });
    placeSecondaryEntranceInLevel(lvl, 22, 11, { name: 'SaidaT01', entryMode: 'pipe', pipeDir: 'down' });

    // 1. Inserir tela em T01 (+16 colunas) -> T00 permanece e antiga T01 vira T02
    assert.equal(insertLevelScreenAt(lvl, 1), true);
    assert.equal(lvl.width, 64);
    assert.equal(lvl.tiles[10][36]?.type, 'question', 'Bloco da antiga T01 (x=20) deve ir para x=36');
    assert.equal(lvl.flagX, 60 * 16, 'flagX deve deslocar +16 colunas');
    assert.equal(lvl.secondaryEntrances?.[0].x, 38 * 16, 'Entrada Secundária deve deslocar +16 colunas');

    // 2. Trocar T00 <-> T02
    assert.equal(swapLevelScreens(lvl, 0, 2), true);
    assert.equal(lvl.tiles[10][4]?.type, 'question', 'T00 após swap deve receber bloco de T02');
    assert.equal(lvl.tiles[10][36]?.type, 'brick', 'T02 após swap deve receber tijolo de T00');
    assert.equal(lvl.secondaryEntrances?.[0].x, 6 * 16, 'Entrada Secundária deve acompanhar swap T02 -> T00');

    // 3. fillScreenStructure (floor, ceiling, walls) na T01 (x=16..31)
    const floorChanged = fillScreenStructure(lvl, 1, 'floor');
    assert.equal(floorChanged, 32);
    assert.equal(lvl.tiles[13][16]?.type, 'ground');
    const ceilChanged = fillScreenStructure(lvl, 1, 'ceiling');
    assert.equal(ceilChanged, 32);
    assert.equal(lvl.tiles[0][16]?.type, 'underground_brick');
    const wallChanged = fillScreenStructure(lvl, 1, 'walls');
    assert.equal(wallChanged, 22);
    assert.equal(lvl.tiles[6][16]?.type, 'hard_block');
    assert.equal(lvl.tiles[6][31]?.type, 'hard_block');

    // 4. replaceTileTypeInScreen escopado apenas na T02
    lvl.tiles[9][36] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    lvl.tiles[9][3] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    const replacedT02 = replaceTileTypeInScreen(lvl, 2, 'brick', 'turn_block');
    assert.equal(replacedT02, 2);
    assert.equal(lvl.tiles[9][36]?.type, 'turn_block');
    assert.equal(lvl.tiles[9][3]?.type, 'brick', 'replaceTileTypeInScreen não pode alterar outra tela');

    // 5. deleteLevelScreenAt(lvl, 1) -> volta para 48 colunas
    assert.equal(deleteLevelScreenAt(lvl, 1), true);
    assert.equal(lvl.width, 48);
    assert.equal(lvl.tiles[9][20]?.type, 'turn_block', 'T02 deve recuar para T01 após remover T01');

    // 6. computeLevelStatistics
    const stats = computeLevelStatistics(lvl);
    assert.equal(stats.width, 48);
    assert.equal(stats.totalScreens, 3);
    assert.equal(stats.secondaryEntrancesCount, 1);
    assert.equal(stats.enemiesCount, 1);
    assert.equal(stats.coinsCount, 1);
    assert.equal(stats.hasGoal, true);
    assert.equal(stats.screens.length, 3);
    assert.equal(stats.screens[0].code, 'T00');
  });

  await test('R1.03.OP.5: Entradas Secundárias (#01..#32), novas propriedades em JSON e Firestore sem arrays aninhados', () => {
    const lvl = createBlankCustomLevel('LUNAR RICH ROUNDTRIP', 'night', 64);
    lvl.bgColorTop = '#050816';
    lvl.bgColor = '#1e1b4b';
    lvl.autoScroll = 'medium';
    lvl.windMode = 'right';
    lvl.slipperyFloor = true;
    lvl.darknessMode = true;

    for (let i = 1; i <= EDITOR_MAX_SECONDARY_ENTRANCES; i++) {
      const se = placeSecondaryEntranceInLevel(lvl, (i % 30) + 1, Math.floor(i / 4) + 2, {
        name: `Sec ${i}`,
        entryMode: i % 2 === 0 ? 'pipe' : 'normal',
        ...(i % 2 === 0 ? { pipeDir: 'right' } : {}),
      });
      assert.ok(se, `Deve permitir cadastrar Entrada Secundária #${i}`);
    }
    const overflow = placeSecondaryEntranceInLevel(lvl, 35, 5, { entryMode: 'normal' });
    assert.equal(overflow, null, 'Não deve ultrapassar limite de 32 Entradas Secundárias');

    // Shift + Mirror preservam entradas secundárias e atributos Lunar Magic
    shiftLevelTiles(lvl, 1, 0);
    assert.equal(lvl.secondaryEntrances?.length, EDITOR_MAX_SECONDARY_ENTRANCES);
    mirrorLevelHorizontally(lvl);
    assert.equal(lvl.autoScroll, 'medium');
    assert.equal(lvl.windMode, 'right');

    // Round-trip JSON
    const jsonText = serializeLevelToFileJson(lvl);
    const reimported = parseImportedLevelFile(jsonText);
    assert.equal(reimported.bgColorTop, '#050816');
    assert.equal(reimported.autoScroll, 'medium');
    assert.equal(reimported.windMode, 'right');
    assert.equal(reimported.slipperyFloor, true);
    assert.equal(reimported.darknessMode, true);
    assert.equal(reimported.secondaryEntrances?.length, EDITOR_MAX_SECONDARY_ENTRANCES);

    // Round-trip Firestore Community Level (sem arrays aninhados)
    const cloudDoc = buildCommunityLevelDocument(
      reimported,
      { uid: 'uid-lm-rich', displayName: 'Criador LM' },
      { levelId: 'lvl_lm_rich_1' }
    );
    assert.equal(findNestedArrayPath(cloudDoc), null, 'Documento Firestore não pode ter arrays aninhados');
    const restored = firestoreDocToCommunityLevel('lvl_lm_rich_1', cloudDoc as unknown as Record<string, unknown>);
    assert.equal(restored.level.bgColorTop, '#050816');
    assert.equal(restored.level.autoScroll, 'medium');
    assert.equal(restored.level.windMode, 'right');
    assert.equal(restored.level.slipperyFloor, true);
    assert.equal(restored.level.darknessMode, true);
    assert.equal(restored.level.secondaryEntrances?.length, EDITOR_MAX_SECONDARY_ENTRANCES);
  });

  await test('R1.03.OP.5: GameEngine executa Auto-Scroll, Vento Contínuo e Chão Escorregadio (Gelo)', () => {
    // 1. Auto-Scroll avança cameraX automaticamente e empurra/limita Mario na tela
    const autoLvl = createBlankCustomLevel('AUTO SCROLL', 'overworld', 60);
    autoLvl.enemies = [];
    autoLvl.autoScroll = 'fast';
    const autoEng = createFreshEngine();
    autoEng.playCustomLevel(autoLvl, false);
    autoEng.intermissionTimer = 0;
    autoEng.marioX = 16;
    const camBefore = autoEng.cameraX;
    stepEngine(autoEng, 40);
    assert.ok(autoEng.cameraX > camBefore + 30, 'Auto-scroll rápido deve avançar cameraX automaticamente');
    assert.ok(autoEng.marioX >= autoEng.cameraX, 'Mario não pode ficar para trás fora da câmera no auto-scroll');

    // 2. Vento contínuo para direita empurra Mario parado quando ativo
    const windLvl = createBlankCustomLevel('WIND RIGHT', 'desert', 40);
    windLvl.enemies = [];
    windLvl.windMode = 'right';
    const windEng = createFreshEngine();
    windEng.playCustomLevel(windLvl, false);
    windEng.intermissionTimer = 0;
    const xStartWind = windEng.marioX;
    stepEngine(windEng, 40);
    assert.ok(windEng.marioX > xStartWind + 3, 'Vento para direita deve deslocar Mario gradualmente');

    // 3. Chão Escorregadio global mantém mais inércia após soltar o direcional em solo comum
    const normalLvl = createBlankCustomLevel('NORMAL FRICTION', 'overworld', 40);
    normalLvl.enemies = [];
    const iceLvl = createBlankCustomLevel('GLOBAL ICE', 'overworld', 40);
    iceLvl.enemies = [];
    iceLvl.slipperyFloor = true;

    const engNorm = createFreshEngine();
    engNorm.playCustomLevel(normalLvl, false);
    engNorm.intermissionTimer = 0;
    engNorm.marioVx = 2.4;
    engNorm.marioGrounded = true;
    stepEngine(engNorm, 10);

    const engIce = createFreshEngine();
    engIce.playCustomLevel(iceLvl, false);
    engIce.intermissionTimer = 0;
    engIce.marioVx = 2.4;
    engIce.marioGrounded = true;
    stepEngine(engIce, 10);

    assert.ok(engIce.marioVx > engNorm.marioVx, 'slipperyFloor deve conservar muito mais deslize horizontal que chão normal');
  });

  await test('R1.03.OP.5: Editor, UpdatesModal, Blueprint e firestore.rules integram todas as novidades Lunar Magic', () => {
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    const blueprintSrc = fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8');

    for (const token of [
      'secondary_entrance',
      'placeSecondaryEntranceInLevel',
      'insertLevelScreenAt',
      'deleteLevelScreenAt',
      'swapLevelScreens',
      'fillScreenStructure',
      'replaceTileTypeInScreen',
      'computeLevelStatistics',
      'ESTATÍSTICAS & ORÇAMENTO (LUNAR MAGIC)',
      'INSPETOR POR TELA (HEX) & JSON BRUTO',
      'Auto-Scroll:',
      'Chão Escorregadio (Gelo)',
      'Modo Escuro (Lanterna)',
      'Topo Gradiente:',
      'Espelhar Região',
      'Trocar Bloco',
    ]) {
      assert.ok(editorSrc.includes(token), `LevelEditorModal.tsx deve conter "${token}"`);
    }

    for (const field of ['secondaryEntrances', 'bgColorTop', 'autoScroll', 'windMode', 'slipperyFloor', 'darknessMode']) {
      assert.ok(rulesSrc.includes(field), `firestore.rules deve validar "${field}"`);
    }
    for (const bpField of ['bgColorTop', 'autoScroll', 'windMode', 'slipperyFloor', 'darknessMode']) {
      assert.ok(blueprintSrc.includes(`"${bpField}"`), `firebase-blueprint.json deve definir "${bpField}"`);
    }
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.03.OP.5'));
  });

  console.log('\n[18] Correção R1.03.I0.5 & R1.03.OP.5 (Rodada 2) — Fim do Bug de Vida Infinita e Validador/Paralaxe/Água Lunar Magic...');

  await test('R1.03.I0.5: Modo Infinito e Modo das 7 Fases bloqueiam vida infinita, imortalidade e bug de 99 vidas', () => {
    // 1. Modo Infinito inicia com vidas finitas da dificuldade e bloqueia trapaças/imortalidade de editor
    const endlessEng = createFreshEngine();
    endlessEng.difficulty = 'normal';
    endlessEng.infiniteLives = true;
    endlessEng.isEditorImmortality = true;
    endlessEng.stats.lives = 99;
    const endlessLv = createEndlessLevel('SEED123', 1);
    endlessEng.loadLevel(endlessLv, true);

    assert.equal(endlessEng.isFiniteLivesEnforcedMode(), true);
    assert.equal(endlessEng.infiniteLives, false, 'Modo Infinito deve limpar infiniteLives ao carregar');
    assert.equal(endlessEng.isEditorImmortality, false, 'Modo Infinito deve limpar imortalidade de editor');
    assert.equal(endlessEng.stats.lives, 3, 'Modo Infinito em dificuldade Normal deve iniciar com 3 vidas e não 99');

    // Tentativas de ligar trapaça/imortalidade devem ser bloqueadas
    assert.equal(endlessEng.toggleInfiniteLives(), false);
    assert.equal(endlessEng.infiniteLives, false);
    endlessEng.setEditorImmortality(true);
    assert.equal(endlessEng.isEditorImmortality, false);
    endlessEng.activateCheatMode();
    assert.equal(endlessEng.infiniteLives, false);
    assert.equal(endlessEng.stats.lives, 3);

    // 1UP em modo finito tem teto de 98 vidas (nunca 99 pseudo-infinito)
    endlessEng.stats.lives = 98;
    (endlessEng as any).awardLives(5);
    assert.equal(endlessEng.stats.lives, 98, 'awardLives não pode passar de 98 em modo finito');

    // Ao perder todas as vidas no Modo Infinito, deve acionar Game Over
    endlessEng.stats.lives = 1;
    (endlessEng as any).handleLifeLost();
    assert.equal(endlessEng.stats.lives, 0);
    assert.equal(endlessEng.isGameOver, true, 'Modo Infinito deve terminar em Game Over quando vidas chegam a 0');

    // 2. Modo das 7 Fases (Singleplayer) também bloqueia vida infinita e imortalidade
    const spEng = createFreshEngine();
    spEng.difficulty = 'hard';
    spEng.infiniteLives = true;
    spEng.isEditorImmortality = true;
    spEng.stats.lives = 99;
    spEng.startSingleplayerCampaign(1, 1);

    assert.equal(spEng.isFiniteLivesEnforcedMode(), true);
    assert.equal(spEng.infiniteLives, false);
    assert.equal(spEng.isEditorImmortality, false);
    assert.equal(spEng.stats.lives, 1, 'Modo das 7 Fases no Difícil deve iniciar com 1 vida');
    assert.equal(spEng.toggleInfiniteLives(), false);
    spEng.activateCheatMode();
    assert.equal(spEng.infiniteLives, false);
    spEng.setEditorImmortality(true);
    assert.equal(spEng.isEditorImmortality, false);

    spEng.stats.lives = 97;
    (spEng as any).awardLives(10);
    assert.equal(spEng.stats.lives, 98);

    spEng.stats.lives = 1;
    (spEng as any).handleLifeLost();
    assert.equal(spEng.stats.lives, 0);
    assert.equal(spEng.isGameOver, true, 'Modo das 7 Fases deve dar Game Over quando vidas chegam a 0');

    // 3. Modo Clássico continua permitindo Cheat de Vida Infinita normalmente
    const classicEng = createFreshEngine();
    assert.equal(classicEng.isFiniteLivesEnforcedMode(), false);
    classicEng.activateCheatMode();
    assert.equal(classicEng.infiniteLives, true);
    assert.equal(classicEng.stats.lives, 99);

    // 4. UI (CheatMenuModal e GameCanvas) bloqueiam e limpam vida infinita nos modos restritos
    const cheatSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CheatMenuModal.tsx'), 'utf8');
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    assert.ok(cheatSrc.includes('isInfiniteLivesDisabled'));
    assert.ok(cheatSrc.includes('Indisponível no Modo Infinito e no Modo das 7 Fases'));
    assert.ok(canvasSrc.includes('isFiniteLivesEnforcedMode()'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.03.I0.5'));
  });

  await test('R1.03.OP.5 (Rodada 2): flipScreenEnemiesFacing, convertScreenCoinsAndBlocks, Validador, Modo Água, Sem Tempo, Olhar Inicial e Paralaxe', () => {
    // 1. flipScreenEnemiesFacing inverte apenas inimigos da tela selecionada
    const lvl = createBlankCustomLevel('LM R2 TEST', 'overworld', 48);
    lvl.marioStart = { x: 2 * 16, y: 12 * 16 };
    lvl.flagX = 44 * 16;
    lvl.tiles[10][44] = { type: 'pole', content: 'none', bumpOffset: 0, bumpVel: 0 };
    lvl.enemies = [
      { type: 'goomba', x: 5 * 16, y: 12 * 16, facing: 'left' },
      { type: 'koopa', x: 20 * 16, y: 12 * 16, facing: 'right' },
    ];
    const flippedCount = flipScreenEnemiesFacing(lvl, 0);
    assert.equal(flippedCount, 1);
    assert.equal(lvl.enemies[0].facing, 'right');
    assert.equal(lvl.enemies[1].facing, 'right', 'Inimigo da T01 deve permanecer inalterado');

    // 2. convertScreenCoinsAndBlocks alterna moedas <-> blocos brick somente na tela selecionada
    lvl.coins = [
      { x: 4 * 16, y: 9 * 16 },
      { x: 22 * 16, y: 9 * 16 },
    ];
    const toBlocks = convertScreenCoinsAndBlocks(lvl, 0, 'coins_to_blocks');
    assert.deepEqual(toBlocks, { converted: 1, direction: 'coins_to_blocks' });
    assert.equal(lvl.tiles[9][4]?.type, 'brick');
    assert.equal(lvl.coins.length, 1, 'Moeda da T01 deve permanecer intacta');
    const toCoins = convertScreenCoinsAndBlocks(lvl, 0, 'blocks_to_coins');
    assert.deepEqual(toCoins, { converted: 1, direction: 'blocks_to_coins' });
    assert.equal(lvl.tiles[9][4], null);
    assert.equal(lvl.coins.length, 2);

    // 3. validateLevelPlayability detecta problemas estruturais e aceita fase válida
    const validIssues = validateLevelPlayability(lvl);
    assert.equal(validIssues.filter(i => i.severity === 'error').length, 0, 'Fase válida não deve ter erros críticos');

    const brokenLvl = createBlankCustomLevel('BROKEN STAGE', 'castle', 48);
    brokenLvl.flagX = 99 * 16;
    for (let y = 0; y < brokenLvl.height; y++) {
      for (let x = 0; x < brokenLvl.width; x++) {
        const t = brokenLvl.tiles[y]?.[x]?.type;
        if (t === 'axe' || t === 'pole' || t === 'pole_top') {
          brokenLvl.tiles[y][x] = null;
        }
      }
    }
    brokenLvl.keyholes = [];
    brokenLvl.marioStart = { x: 2 * 16, y: 12 * 16 };
    brokenLvl.tiles[12][2] = { type: 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 }; // Bloqueia spawn (2,12)
    brokenLvl.enemies.push({ type: 'bowser', x: 18 * 16, y: 11 * 16, facing: 'left' }); // Bowser sem machado
    brokenLvl.carryables = [{ kind: 'key', x: 6 * 16, y: 10 * 16 }]; // Chave sem fechadura
    brokenLvl.pipeWarps = [
      { from: { x: 8 * 16, y: 11 * 16, width: 32, height: 16 }, toPos: { x: 10 * 16, y: 10 * 16 }, type: 'down', toLevel: '', targetHex: 'FFFF' },
    ];
    const brokenIssues = validateLevelPlayability(brokenLvl, () => false);
    assert.ok(brokenIssues.some(i => i.code === 'NO_GOAL'), 'Deve acusar ausência de bandeira/objetivo');
    assert.ok(brokenIssues.some(i => i.code === 'SPAWN_BLOCKED'), 'Deve acusar spawn bloqueado');
    assert.ok(brokenIssues.some(i => i.code === 'BOWSER_NO_AXE'), 'Deve acusar Bowser sem machado');
    assert.ok(brokenIssues.some(i => i.code === 'KEY_WITHOUT_KEYHOLE'), 'Deve acusar chave sem fechadura');
    assert.ok(brokenIssues.some(i => i.code === 'WARP_UNKNOWN_HEX'), 'Deve acusar destino HEX desconhecido');

    // 4. entryFacing, isWaterLevel, noTimeLimit e bgParallaxMode no JSON + Firestore + Engine
    lvl.entryFacing = 'left';
    lvl.isWaterLevel = true;
    lvl.noTimeLimit = true;
    lvl.bgParallaxMode = 'fast';

    const reimported = parseImportedLevelFile(serializeLevelToFileJson(lvl));
    assert.equal(reimported.entryFacing, 'left');
    assert.equal(reimported.isWaterLevel, true);
    assert.equal(reimported.noTimeLimit, true);
    assert.equal(reimported.bgParallaxMode, 'fast');

    const cloudDoc = buildCommunityLevelDocument(
      reimported,
      { uid: 'uid-lm-r2', displayName: 'Criador LM R2' },
      { levelId: 'lvl_lm_r2' }
    );
    const restored = firestoreDocToCommunityLevel('lvl_lm_r2', cloudDoc as unknown as Record<string, unknown>);
    assert.equal(restored.level.entryFacing, 'left');
    assert.equal(restored.level.isWaterLevel, true);
    assert.equal(restored.level.noTimeLimit, true);
    assert.equal(restored.level.bgParallaxMode, 'fast');

    const eng = createFreshEngine();
    eng.playCustomLevel(restored.level, false);
    eng.intermissionTimer = 0;
    assert.equal(eng.marioFacing, 'left', 'entryFacing = left deve fazer Mario iniciar olhando para esquerda');
    assert.equal((eng as any).isMarioUnderwater(), true, 'isWaterLevel = true deve ativar física de nado mesmo no tema overworld');
    const timeBefore = eng.stats.time;
    stepEngine(eng, 45);
    assert.equal(eng.stats.time, timeBefore, 'noTimeLimit = true deve congelar a contagem regressiva');

    // 5. Editor, Rules e Blueprint contêm todos os novos campos e atalhos
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    const blueprintSrc = fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8');
    for (const token of [
      'validateLevelPlayability',
      'flipScreenEnemiesFacing',
      'convertScreenCoinsAndBlocks',
      'showHexCoordsOverlay',
      'showShortcutsHelp',
      'paletteSearch',
      'Modo Água Global',
      'Sem Tempo (---)',
      'bgParallaxMode',
      'entryFacing',
    ]) {
      assert.ok(editorSrc.includes(token), `LevelEditorModal.tsx deve conter "${token}"`);
    }
    for (const field of ['bgParallaxMode', 'isWaterLevel', 'noTimeLimit', 'entryFacing']) {
      assert.ok(rulesSrc.includes(field), `firestore.rules deve validar "${field}"`);
      assert.ok(blueprintSrc.includes(`"${field}"`), `firebase-blueprint.json deve definir "${field}"`);
    }

    // 6. Blindagem de buildCommunityLevelDocument contra bordas que quebrariam firestore.rules
    const edgeLvl = createBlankCustomLevel('EDGE CLOUD TEST', 'overworld', 48);
    edgeLvl.musicTrack = '   ' as unknown as LevelData['musicTrack'];
    edgeLvl.dryFinishStartX = -1;
    edgeLvl.entryConditions = [
      { id: 'cond-1', condition: 'with_yoshi', effects: ['remove_yoshis'], label: '' },
    ];
    const edgeDoc = buildCommunityLevelDocument(
      edgeLvl,
      { uid: 'uid-edge', displayName: 'Tester', photoUrl: 'HTTPS://example.com/a.png' },
      { levelId: 'lvl_edge_check' }
    );
    assert.equal(edgeDoc.musicTrack, 'auto');
    assert.equal(edgeDoc.dryFinishStartX, -1);
    assert.equal(edgeDoc.authorPhotoUrl, 'https://example.com/a.png');
    assert.equal('label' in (edgeDoc.entryConditions?.[0] ?? {}), false);
  });

  console.log('\n[19] Animações do Personagem (Carregar, Yoshi, Morte, Skid/Mastro) e Boos pós-morte...');

  await test('Boos congelam imediatamente e param de perseguir o jogador após morrer (mesmo de costas)', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 5);

    engine.marioFacing = 'right';
    const boo = makeEnemy(99501, 'boo', engine.marioX - 48, engine.marioY - 8);
    boo.vx = 0;
    boo.vy = 0;
    engine.enemies.push(boo);

    // Enquanto vivo e de costas, o Boo persegue Mario
    engine.update(16.67);
    assert.ok(boo.vx > 0, 'Boo deve perseguir jogador vivo quando ele está de costas');
    const chasingX = boo.x;

    // Ao morrer, o Boo deve congelar na posição atual durante todo o arco de morte
    engine.killMario(false);
    assert.equal(engine.marioState, 'dead');
    engine.update(16.67);
    assert.equal(boo.vx, 0, 'Boo não pode manter velocidade X após morte do jogador');
    assert.equal(boo.vy, 0, 'Boo não pode manter velocidade Y após morte do jogador');
    const frozenX = boo.x;
    const frozenY = boo.y;
    assert.ok(frozenX >= chasingX, 'Boo deve congelar no último ponto antes da morte');

    stepEngine(engine, 60);
    assert.equal(boo.x, frozenX, 'Boo não deve se mover horizontalmente durante animação de morte');
    assert.equal(boo.y, frozenY, 'Boo não deve se mover verticalmente durante animação de morte');
    assert.equal(boo.vx, 0);
    assert.equal(boo.vy, 0);
  });

  await test('Morte limpa timers de pisca/transição, centraliza sprite 16x16 e mantém personagem visível ao morrer', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 5);

    engine.marioPower = 'super';
    engine.marioY = 13 * 16 - 30;
    const prevY = engine.marioY;
    engine.marioInvulnerableTimer = 42;
    engine.marioGrowthTimer = 8;
    engine.marioShrinkTimer = 6;
    engine.tailWhipTimer = 5;
    engine.isStatue = true;
    engine.isFluttering = true;

    engine.killMario(false);
    assert.equal(engine.marioState, 'dead');
    assert.equal(engine.marioPower, 'small');
    assert.equal(engine.marioY, prevY + 12, 'Sprite pequeno de morte deve ficar centralizado no corpo ao morrer grande');
    assert.equal(engine.marioInvulnerableTimer, 0, 'Pisca de dano deve ser limpo na morte para não invisibilizar o sprite');
    assert.equal(engine.marioGrowthTimer, 0);
    assert.equal(engine.marioShrinkTimer, 0);
    assert.equal(engine.tailWhipTimer, 0);
    assert.equal(engine.isStatue, false);
    assert.equal(engine.isFluttering, false);
  });

  await test('SpriteAtlas fornece poses dedicadas para carregar objetos, montar no Yoshi, skid, mastro e morte em todos os poderes', () => {
    const engine = createFreshEngine();
    const atlas = (engine as any).atlas as import('../src/game/sprites').SpriteAtlas;
    assert.ok(atlas.yoshiIdle, 'yoshiIdle deve existir');
    assert.ok(atlas.yoshiWalk, 'yoshiWalk deve existir');
    assert.ok(atlas.yoshiJump, 'yoshiJump deve existir');
    assert.ok(atlas.yoshiTongue, 'yoshiTongue deve existir');
    assert.notEqual(atlas.yoshiJump, atlas.yoshiIdle);
    assert.notEqual(atlas.yoshiWalk, atlas.yoshiIdle);

    const characters = ['mario', 'wazzima'] as const;
    const powers = ['small', 'super', 'fire', 'tanooki', 'femboy', 'cape'] as const;

    for (const char of characters) {
      for (const power of powers) {
        const normalRun = atlas.getCharacterSprite(char, power, 'running', 1, { marioVx: 2.0 });
        const carryRun = atlas.getCharacterSprite(char, power, 'running', 1, { marioVx: 2.0, isCarrying: true });
        const normalJump = atlas.getCharacterSprite(char, power, 'jumping', 0);
        const carryJump = atlas.getCharacterSprite(char, power, 'jumping', 0, { isCarrying: true });
        assert.notEqual(carryRun, normalRun, `${char}/${power}: correr carregando deve usar pose dedicada`);
        assert.notEqual(carryJump, normalJump, `${char}/${power}: pular carregando deve usar pose dedicada`);

        const normalIdle = atlas.getCharacterSprite(char, power, 'idle', 0);
        const yoshiRide = atlas.getCharacterSprite(char, power, 'idle', 0, { onYoshi: true });
        const yoshiDuck = atlas.getCharacterSprite(char, power, 'crouching', 0, {
          onYoshi: true,
          isCrouchingOnYoshi: true,
        });
        assert.notEqual(yoshiRide, normalIdle, `${char}/${power}: montado no Yoshi deve usar pose sentada`);
        assert.notEqual(yoshiDuck, yoshiRide, `${char}/${power}: agachar no Yoshi deve usar pose abaixada`);

        const skidSprite = atlas.getCharacterSprite(char, power, 'skidding', 0, { marioVx: -1.5 });
        const slideSprite = atlas.getCharacterSprite(char, power, 'pole_slide', 0);
        assert.notEqual(skidSprite, normalRun, `${char}/${power}: derrapagem deve ter sprite dedicado`);
        assert.notEqual(slideSprite, normalRun, `${char}/${power}: descida no mastro deve ter sprite dedicado`);
      }
    }
  });

  await test('Renderização segura de casco segurado à frente do personagem, Yoshi montado, agachamento e morte', () => {
    const engine = createFreshEngine();
    engine.enemies = [];
    stepEngine(engine, 5);
    const atlas = (engine as any).atlas as import('../src/game/sprites').SpriteAtlas;

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 240;
    const rawCtx = canvas.getContext('2d')!;
    const drawnSprites: unknown[] = [];
    const trackingCtx = new Proxy(rawCtx, {
      get(target, prop, receiver) {
        if (prop === 'drawImage') {
          return (img: unknown, ...rest: unknown[]) => {
            drawnSprites.push(img);
            return (target.drawImage as (...args: unknown[]) => void)(img, ...rest);
          };
        }
        return Reflect.get(target, prop, receiver);
      },
    }) as CanvasRenderingContext2D;

    // 1. Casco segurado deve ser desenhado DEPOIS do Mario (na frente das mãos)
    const shell = makeEnemy(99510, 'koopa', engine.marioX + 10, engine.marioY);
    shell.height = 16;
    shell.state = 'shell_idle';
    shell.stateTimer = 300;
    engine.enemies.push(shell);
    engine.controls.run = true;
    engine.update(16.67);
    assert.equal(engine.heldShellEnemyId, shell.id);

    drawnSprites.length = 0;
    engine.render(trackingCtx);
    const carryIdx = drawnSprites.indexOf(
      atlas.getCharacterSprite(engine.playerCharacter, engine.marioPower, engine.marioState, engine.marioAnimFrame, {
        isCarrying: true,
        marioVx: engine.marioVx,
      })
    );
    const shellIdx = drawnSprites.lastIndexOf(atlas.koopaShell);
    assert.ok(carryIdx !== -1, 'Sprite carregando deve ser desenhado');
    assert.ok(shellIdx > carryIdx, 'Casco segurado deve renderizar à frente do personagem');

    // 2. Montado no Yoshi + agachado + morto executam render sem erros
    engine.controls.run = false;
    engine.update(16.67);
    engine.marioOnYoshi = true;
    engine.marioPower = 'super';
    engine.controls.down = true;
    engine.update(16.67);
    engine.render(trackingCtx);

    engine.controls.down = false;
    engine.killMario(false);
    engine.render(trackingCtx);
  });

  await test('R1.04.LG.1: Catálogo de Regras da LGPD e Marco Civil da Internet + Inventário de Dados completos', () => {
    assert.ok(LEGAL_POLICY_VERSION.length >= 4);
    const lgpdRules = LEGAL_COMPLIANCE_RULES.filter(r => r.law === 'LGPD');
    const marcoRules = LEGAL_COMPLIANCE_RULES.filter(r => r.law === 'Marco Civil');
    assert.ok(lgpdRules.length >= 4, 'Deve documentar princípios, consentimento, direitos e segurança da LGPD');
    assert.ok(marcoRules.length >= 4, 'Deve documentar transparência, sigilo, neutralidade e moderação do Marco Civil');

    const allArticles = LEGAL_COMPLIANCE_RULES.map(r => r.article).join(' | ');
    for (const expectedRef of ['Art. 6º', 'Art. 7º', 'Art. 18', 'Art. 46', 'Art. 9º', 'Arts. 19 e 21']) {
      assert.ok(allArticles.includes(expectedRef), `Referência legal obrigatória ausente: ${expectedRef}`);
    }

    assert.ok(GAME_DATA_INVENTORY.some(e => e.location.includes('localStorage')));
    assert.ok(GAME_DATA_INVENTORY.some(e => e.location.includes('Firestore')));
    assert.ok(GAME_DATA_INVENTORY.some(e => e.location.includes('WebSocket')));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.04.LG.1'));
  });

  await test('R1.04.LG.1: Mascaramento de e-mail, anonimização e sanitização contra vazamento de PII (e-mail/CPF/HTML)', () => {
    resetLegalPrivacyPreferencesForTest();

    assert.equal(maskEmailForDisplay('natasha@example.com'), 'na***@example.com');
    assert.equal(maskEmailForDisplay('a@b.com'), 'a***@b.com');
    assert.equal(maskEmailForDisplay(null), '');

    assert.equal(
      getSafePublicDisplayName({ displayName: 'usuario@dominio.com', anonymize: false }),
      'usuario',
      'Nunca deve expor o domínio de e-mail como nome público'
    );
    assert.equal(
      getSafePublicDisplayName({ displayName: 'WazzimaPlayer', anonymize: true }),
      'Jogador Anônimo'
    );

    assert.equal(getSafePublicPhotoUrl('https://example.com/avatar.png', false), '');
    assert.equal(
      getSafePublicPhotoUrl('https://example.com/avatar.png', true),
      'https://example.com/avatar.png'
    );
    assert.equal(getSafePublicPhotoUrl('javascript:alert(1)', true), '');

    const dirtyText = 'Contato: fulano.teste@example.org | CPF 123.456.789-00 <script>alert(1)</script>';
    const cleanText = sanitizePublicTextForLgpdAndMarcoCivil(dirtyText, 140);
    assert.ok(!cleanText.includes('fulano.teste@example.org'));
    assert.ok(!cleanText.includes('123.456.789-00'));
    assert.ok(!cleanText.includes('<script>'));
    assert.ok(cleanText.includes('[e-mail ocultado]'));
    assert.ok(cleanText.includes('[cpf ocultado]'));

    // Publicação de fase comunitária e MIDI respeitam sanitização e anonimato por padrão
    saveLegalPrivacyPreferences({
      consentStatus: 'essential_only',
      allowLocalPersistence: true,
      allowPublicProfilePhoto: false,
      anonymizePublicName: true,
    });
    const lvl = createBlankCustomLevel('Fase fulano@example.org <ok>', 'overworld', 60);
    const docData = buildCommunityLevelDocument(
      lvl,
      { uid: 'u1', displayName: 'Pessoa Real', photoUrl: 'https://example.com/a.png' },
      { levelId: 'lvl_lgpd_test_1', description: 'CPF 111.222.333-44' }
    );
    assert.equal(docData.authorName, 'Jogador Anônimo');
    assert.equal(docData.authorPhotoUrl, '');
    assert.ok(!docData.title.includes('fulano@example.org'));
    assert.ok(!docData.description.includes('111.222.333-44'));

    const midiDoc = buildCloudMidiTrackDocument(
      {
        name: 'Track',
        bpm: 120,
        durationSec: 4,
        experimental: true,
        notes: [{ t: 0, d: 0.2, m: 60, v: 0.7, r: 0 }],
      },
      { uid: 'u1', displayName: 'secret@example.com' },
      { trackId: 'midi_lgpd_test_1', titleOverride: 'Tema 999.888.777-66' }
    );
    assert.equal(midiDoc.ownerName, 'Jogador Anônimo');
    assert.ok(!midiDoc.title.includes('999.888.777-66'));

    resetLegalPrivacyPreferencesForTest();
  });

  await test('R1.04.LG.1: Bloqueio por Consentimento "Apenas Essencial", Portabilidade JSON e Eliminação Local', () => {
    const storeMap = new Map<string, string>();
    const memoryStorage: Storage = {
      get length() {
        return storeMap.size;
      },
      clear: () => storeMap.clear(),
      getItem: (k: string) => (storeMap.has(k) ? storeMap.get(k)! : null),
      key: (i: number) => Array.from(storeMap.keys())[i] ?? null,
      removeItem: (k: string) => {
        storeMap.delete(k);
      },
      setItem: (k: string, v: string) => {
        storeMap.set(k, String(v));
      },
    };

    const prevGlobalStorage = (globalThis as any).localStorage;
    const prevWindow = (globalThis as any).window;
    (globalThis as any).localStorage = memoryStorage;
    (globalThis as any).window = { ...(prevWindow || {}), localStorage: memoryStorage };

    try {
      resetLegalPrivacyPreferencesForTest();

      // 1. Com consentimento aceito, dados opcionais persistem normalmente
      saveLegalPrivacyPreferences(
        {
          consentStatus: 'accepted_all',
          allowLocalPersistence: true,
          allowPublicProfilePhoto: true,
          anonymizePublicName: false,
        },
        memoryStorage
      );
      assert.equal(canPersistOptionalLocalData(memoryStorage), true);

      const saved = saveNewScore(2500, 12, '1-1', 'WAZZIMA');
      assert.ok(saved.scores.length === 1);
      assert.equal(getHighScores().length, 1);

      const slots = saveSmwToSlot(0, {
        selectedIslandId: 'wikiworld',
        selectedNodeId: 'wiki-1-overworld',
        clearedNodeIds: ['wiki-1-overworld'],
        storySeen: true,
        yellowSwitchUnlocked: false,
      });
      assert.ok(slots[0] !== null);

      const am = new AchievementManager();
      am.recordMetric('coins_collected', 10);
      assert.ok(storeMap.has('smb_achievements_v1'));

      // 2. Portabilidade JSON inclui preferências e snapshot local antes da limpeza
      const exportRaw = buildPortableUserDataExportBundle({ storage: memoryStorage });
      const exportJson = JSON.parse(exportRaw);
      assert.equal(exportJson.schema, 'super-mario-typescript-lgpd-portabilidade-v1');
      assert.equal(exportJson.privacyPreferences.consentStatus, 'accepted_all');
      assert.ok(exportJson.localData.smb_high_scores_v1);
      assert.ok(exportJson.localData.smb_smw_save_slots_v1);

      // 3. Trocar para "Apenas Essencial" remove chaves opcionais e bloqueia futuras gravações
      const minPrefs = saveLegalPrivacyPreferences(
        {
          consentStatus: 'essential_only',
          allowLocalPersistence: false,
          allowPublicProfilePhoto: false,
          anonymizePublicName: true,
        },
        memoryStorage
      );
      assert.equal(minPrefs.allowLocalPersistence, false);
      assert.equal(canPersistOptionalLocalData(memoryStorage), false);
      for (const optKey of OPTIONAL_GAME_LOCAL_STORAGE_KEYS) {
        assert.equal(storeMap.has(optKey), false, `Chave opcional deveria ter sido removida: ${optKey}`);
      }
      assert.equal(storeMap.has(LEGAL_PRIVACY_STORAGE_KEY), true);

      // Tentativas posteriores de gravar score/slots/conquistas não persistem no navegador
      saveNewScore(9999, 50, '1-4', 'TESTE');
      assert.equal(getHighScores().length, 0);
      assert.equal(storeMap.has('smb_high_scores_v1'), false);

      saveSmwToSlot(1, {
        selectedIslandId: 'wikiworld',
        selectedNodeId: 'wiki-2-caverna',
        clearedNodeIds: [],
        storySeen: true,
        yellowSwitchUnlocked: false,
      });
      assert.equal(storeMap.has('smb_smw_save_slots_v1'), false);

      am.recordMetric('coins_collected', 99);
      assert.equal(storeMap.has('smb_achievements_v1'), false);

      // 4. Limpeza total remove inclusive preferências e restaura estado inicial
      clearHighScores();
      purgeAllLocalGameData(memoryStorage);
      for (const k of ALL_GAME_LOCAL_STORAGE_KEYS) {
        assert.equal(storeMap.has(k), false);
      }
      assert.equal(getLegalPrivacyPreferences(memoryStorage).consentStatus, 'pending');
    } finally {
      resetLegalPrivacyPreferencesForTest();
      if (prevGlobalStorage === undefined) delete (globalThis as any).localStorage;
      else (globalThis as any).localStorage = prevGlobalStorage;
      if (prevWindow === undefined) delete (globalThis as any).window;
      else (globalThis as any).window = prevWindow;
    }
  });

  await test('R1.04.LG.1: Integração completa em Firestore Rules, Blueprint, Client SDK, Servidor e UI', () => {
    const blueprint = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
    );
    const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    const firebaseSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/firebase.ts'), 'utf8');
    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    const modalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LegalComplianceModal.tsx'), 'utf8');
    const communityUiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CommunityLevelsModal.tsx'), 'utf8');
    const mpUiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MultiplayerModal.tsx'), 'utf8');
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');

    assert.ok(blueprint.entities?.ContentReport);
    assert.ok(blueprint.firestore?.['/content_reports/{reportId}']);
    assert.ok(blueprint.entities?.UserProfile?.properties?.lgpdConsentStatus);

    assert.ok(rulesSrc.includes('function isValidContentReport(data)'));
    assert.ok(rulesSrc.includes('match /content_reports/{reportId}'));

    assert.ok(firebaseSrc.includes('emailMasked:'));
    assert.ok(!firebaseSrc.includes('provider.email'));
    assert.ok(firebaseSrc.includes('syncUserPrivacyConsentToCloud'));

    assert.ok(serverSrc.includes('Referrer-Policy'));
    assert.ok(serverSrc.includes('Permissions-Policy'));
    assert.ok(serverSrc.includes('/api/legal-notice'));
    assert.ok(serverSrc.includes('sanitizeWsPublicText'));

    assert.ok(modalSrc.includes('buildPortableUserDataExportBundle'));
    assert.ok(modalSrc.includes('purgeAllUserCloudData'));
    assert.ok(communityUiSrc.includes('submitContentReport'));
    assert.ok(mpUiSrc.includes('maskEmailForDisplay'));
    assert.ok(canvasSrc.includes('LegalComplianceModal'));
    assert.ok(canvasSrc.includes('Apenas Essencial'));
  });

  await test('World Online: payload de smw-wiki-1-secret e mapas canônicos aderem estritamente a firestore.rules e firebase-blueprint.json', () => {
    const blueprint = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
    );
    const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    const schema = blueprint.entities?.WorldOnlineStage;
    assert.ok(schema, 'WorldOnlineStage deve existir em firebase-blueprint.json');
    const requiredKeys: string[] = schema.required || [];
    const allowedKeys = new Set<string>(Object.keys(schema.properties || {}));
    const validThemes = new Set<string>(schema.properties?.theme?.enum || []);

    const secretTpl = getLocalRepositoryStageTemplate('smw-wiki-1-secret');
    assert.ok(secretTpl, 'Template local smw-wiki-1-secret deve existir');
    const secretDoc = buildWorldOnlineStageDocData('smw-wiki-1-secret', secretTpl, {
      sourceFilename: 'smw-wiki-1-secret.json',
      uploadedByUid: 'test-bureaucrat-uid',
      createdAt: { _sentinel: 'serverTimestamp' },
      updatedAt: { _sentinel: 'serverTimestamp' },
    }) as Record<string, any>;

    for (const reqKey of requiredKeys) {
      assert.ok(reqKey in secretDoc, `Campo obrigatório ausente em smw-wiki-1-secret: ${reqKey}`);
    }
    for (const k of Object.keys(secretDoc)) {
      assert.ok(allowedKeys.has(k), `Campo não permitido em smw-wiki-1-secret: ${k}`);
    }
    assert.equal(secretDoc.mapKey, 'smw-wiki-1-secret');
    assert.equal(secretDoc.height, 15);
    assert.ok(secretDoc.width >= 20 && secretDoc.width <= 720);
    assert.ok(validThemes.has(secretDoc.theme));
    assert.ok(secretDoc.musicTrack.length >= 1 && secretDoc.musicTrack.length <= 24);
    assert.ok(secretDoc.levelPayload.blocks.length <= 6400);

    // Garante sanitização defensiva de musicTrack em branco e tema desconhecido
    const edgeStage = createSmwWiki1SecretRoom();
    (edgeStage as any).musicTrack = '   ';
    (edgeStage as any).theme = 'tema_desconhecido';
    const edgeDoc = buildWorldOnlineStageDocData('smw-wiki-1-secret', edgeStage, {
      uploadedByUid: 'test-bureaucrat-uid',
      createdAt: 1,
      updatedAt: 1,
    }) as Record<string, any>;
    assert.equal(edgeDoc.musicTrack, 'auto');
    assert.equal(edgeDoc.theme, 'overworld');

    // Valida todos os estágios do registro oficial World Online
    for (const reg of WORLD_STAGE_JSON_REGISTRY) {
      const key = normalizeWorldOnlineKey(reg.key);
      const tpl = getLocalRepositoryStageTemplate(key);
      assert.ok(tpl, `Template ausente para ${key}`);
      const doc = buildWorldOnlineStageDocData(key, tpl, {
        sourceFilename: reg.filename,
        uploadedByUid: 'test-bureaucrat-uid',
        createdAt: 1,
        updatedAt: 1,
      }) as Record<string, any>;
      for (const reqKey of requiredKeys) {
        assert.ok(reqKey in doc, `${key}: campo obrigatório ausente ${reqKey}`);
      }
      for (const k of Object.keys(doc)) {
        assert.ok(allowedKeys.has(k), `${key}: campo extra ${k}`);
      }
      assert.ok(rulesSrc.includes("match /world_online_stages/{mapKey}"));
    }
  });

  await test('R1.05.EN.10: 10 novos inimigos e oponentes no jogo, editor, sprites e JSON round-trip', async () => {
    const tenNewEnemies: (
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
    )[] = [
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
    ];

    // 1. SpriteAtlas possui todos os novos sprites (27 canvases)
    const atlas = SpriteAtlas.get();
    const expectedSpriteFields: (keyof SpriteAtlas)[] = [
      'spikeTop1',
      'spikeTop2',
      'bobOmb1',
      'bobOmb2',
      'bobOmbLit1',
      'bobOmbLit2',
      'paraGoomba1',
      'paraGoomba2',
      'swoopHang',
      'swoopFly1',
      'swoopFly2',
      'pokey1',
      'pokey2',
      'lakitu1',
      'lakitu2',
      'magikoopa1',
      'magikoopaCast',
      'wiggler1',
      'wiggler2',
      'wigglerAngry1',
      'wigglerAngry2',
      'torpedoTed1',
      'torpedoTed2',
      'boomBoom1',
      'boomBoom2',
      'boomBoomSpin',
    ];
    for (const field of expectedSpriteFields) {
      assert.ok(atlas[field], `SpriteAtlas deve possuir ${String(field)}`);
    }

    // 2. Dimensões, DEBUG_PLACEABLES, LevelEditorModal, EndingCreditsOverlay, UpdatesModal & JSON round-trip
    const debugIds = new Set(GameEngine.DEBUG_PLACEABLES.map(p => p.id));
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    const creditsOverlaySrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/EndingCreditsOverlay.tsx'),
      'utf8'
    );
    const updatesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/UpdatesModal.tsx'), 'utf8');
    assert.ok(updatesSrc.includes('R1.05.EN.10'));

    const levelWithAllTen = createBlankCustomLevel('DEZ INIMIGOS', 'castle', 50);
    levelWithAllTen.enemies = tenNewEnemies.map((type, idx) => ({
      type,
      x: 120 + idx * 32,
      y: type === 'pokey' ? 176 : type === 'lakitu' || type === 'swoop' ? 48 : 192,
      facing: 'left' as const,
    }));

    const roundTripped = parseImportedLevelFile(serializeLevelToFileJson(levelWithAllTen));
    assert.equal(roundTripped.enemies.length, 10, 'Todos os 10 novos inimigos devem sobreviver ao export/import JSON');

    const worldDoc = buildWorldOnlineStageDocData('custom-10-enemies', levelWithAllTen, {
      uploadedByUid: 'test-uid',
      createdAt: 1,
      updatedAt: 1,
    }) as Record<string, any>;
    assert.equal(worldDoc.levelPayload.enemies.length, 10);

    for (const et of tenNewEnemies) {
      assert.ok(debugIds.has(et), `DEBUG_PLACEABLES deve conter ${et}`);
      assert.ok(editorSrc.includes(`'${et}'`), `LevelEditorModal deve conter ${et}`);
      assert.ok(creditsOverlaySrc.includes(`case '${et}':`), `EndingCreditsOverlay deve mapear ${et}`);
      assert.ok(roundTripped.enemies.some(e => e.type === et), `JSON round-trip deve preservar ${et}`);

      const dims = EnemySpawnManager.getEnemyDimensions(et);
      const lvl = createBlankCustomLevel(`SPAWN ${et}`, et === 'torpedo_ted' ? 'underwater' : 'overworld', 40);
      lvl.enemies = [{ type: et, x: 160, y: 192, facing: 'left' }];
      const eng = createFreshEngine();
      eng.playCustomLevel(lvl, false);
      eng.intermissionTimer = 0;
      const spawned = eng.enemies.find(e => e.type === et);
      assert.ok(spawned, `${et} deve spawnar corretamente na engine`);
      assert.equal(spawned!.width, dims.width);
      assert.equal(spawned!.height, dims.height);
      if (et === 'boom_boom') {
        assert.equal(spawned!.hp, 3, 'Boom Boom deve iniciar com 3 HP');
      }
      if (et === 'swoop') {
        assert.equal(spawned!.swoopPhase, 'hanging');
      }
    }

    // 3. Spike Top, Pokey e Torpedo Ted: Spin Jump quica seguro, pulo normal machuca; fireball só derrota Pokey
    for (const spinyLike of ['spike_top', 'pokey', 'torpedo_ted'] as const) {
      const eng = createFreshEngine();
      eng.playCustomLevel(createBlankCustomLevel(`SPIN ${spinyLike}`, 'overworld', 40), false);
      eng.intermissionTimer = 0;
      assert.equal(eng.isSpinBounceProtectedEnemy(spinyLike), true);
      const dims = EnemySpawnManager.getEnemyDimensions(spinyLike);
      eng.marioPower = 'super';
      eng.enemies = [
        {
          id: 8001,
          type: spinyLike,
          x: 160,
          y: 208 - dims.height,
          vx: -0.6,
          vy: 0,
          width: dims.width,
          height: dims.height,
          alive: true,
          state: 'walk',
          stateTimer: 0,
          facing: 'left',
          animFrame: 0,
          animTimer: 0,
        },
      ];
      eng.marioX = 160;
      eng.marioY = 208 - dims.height - 32;
      eng.marioGrounded = false;
      eng.marioVy = 2.6;
      eng.isSpinJumping = true;
      stepEngine(eng, 3);
      assert.equal(eng.marioPower, 'super', `Spin Jump em ${spinyLike} não deve dar dano`);
      assert.ok(eng.marioVy < 0, `Spin Jump em ${spinyLike} deve quicar para cima`);

      // Teste de fireball
      const fbEng = createFreshEngine();
      fbEng.playCustomLevel(createBlankCustomLevel(`FB ${spinyLike}`, 'overworld', 40), false);
      fbEng.intermissionTimer = 0;
      fbEng.enemies = [
        {
          id: 8002,
          type: spinyLike,
          x: 160,
          y: 208 - dims.height,
          vx: 0,
          vy: 0,
          width: dims.width,
          height: dims.height,
          alive: true,
          state: 'walk',
          stateTimer: 0,
          facing: 'left',
          animFrame: 0,
          animTimer: 0,
        },
      ];
      fbEng.fireballs = [
        { id: 1, x: 158, y: 208 - Math.floor(dims.height / 2), vx: 3, vy: 0, alive: true, exploding: false, explodeTimer: 0 },
      ];
      stepEngine(fbEng, 3);
      if (spinyLike === 'pokey') {
        assert.equal(fbEng.enemies.filter(e => e.alive).length, 0, 'Pokey deve ser derrotado por fireball');
      } else {
        assert.equal(fbEng.enemies[0].alive, true, `${spinyLike} deve ser imune a fireball`);
      }
    }

    // 4. Bob-omb: pisão acende pavio (120 frames); ao zerar detona quebrando tijolo próximo e derrotando inimigo
    const bobLvl = createBlankCustomLevel('BOB TEST', 'overworld', 40);
    // Coloca tijolo em tx=11, ty=12 (x=176..192, y=192..208) adjacente ao Bob-omb
    bobLvl.tiles[12][11] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    const bobEng = createFreshEngine();
    bobEng.playCustomLevel(bobLvl, false);
    bobEng.intermissionTimer = 0;
    bobEng.enemies = [
      {
        id: 8010,
        type: 'bob_omb',
        x: 160,
        y: 192,
        vx: -0.5,
        vy: 0,
        width: 16,
        height: 16,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
      },
      {
        id: 8011,
        type: 'goomba',
        x: 140,
        y: 192,
        vx: 0,
        vy: 0,
        width: 16,
        height: 16,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
      },
    ];
    bobEng.marioX = 160;
    bobEng.marioY = 174;
    bobEng.marioGrounded = false;
    bobEng.marioVy = 2.6;
    stepEngine(bobEng, 3);
    const litBomb = bobEng.enemies.find(e => e.id === 8010);
    assert.ok(litBomb && litBomb.state === 'shell_idle', 'Pisão deve acender o pavio do Bob-omb');
    // Afasta o Mario para não interferir e avança até o fim do pavio
    bobEng.marioX = 48;
    bobEng.marioY = 176;
    litBomb!.stateTimer = 2;
    stepEngine(bobEng, 4);
    assert.equal(bobEng.level.tiles[12][11], null, 'Explosão do Bob-omb deve quebrar bloco brick adjacente');
    assert.equal(bobEng.enemies.some(e => e.id === 8011 && e.alive), false, 'Explosão do Bob-omb deve derrotar inimigo no raio');

    // 5. Para-Goomba perde as asas e vira Goomba no 1º pisão
    const pgEng = createFreshEngine();
    pgEng.playCustomLevel(createBlankCustomLevel('PARA GOOMBA', 'overworld', 40), false);
    pgEng.intermissionTimer = 0;
    pgEng.enemies = [
      {
        id: 8020,
        type: 'para_goomba',
        x: 160,
        y: 192,
        vx: -0.6,
        vy: 0,
        width: 16,
        height: 16,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
      },
    ];
    pgEng.marioX = 160;
    pgEng.marioY = 174;
    pgEng.marioGrounded = false;
    pgEng.marioVy = 2.6;
    stepEngine(pgEng, 3);
    assert.equal(pgEng.enemies[0].type, 'goomba', '1º pisão no Para-Goomba deve transformá-lo em Goomba comum');

    // 6. Wiggler fica furioso após 1º pisão e não machuca em pisões seguintes
    const wigEng = createFreshEngine();
    wigEng.playCustomLevel(createBlankCustomLevel('WIGGLER TEST', 'overworld', 40), false);
    wigEng.intermissionTimer = 0;
    wigEng.marioPower = 'super';
    wigEng.enemies = [
      {
        id: 8030,
        type: 'wiggler',
        x: 160,
        y: 192,
        vx: -0.5,
        vy: 0,
        width: 24,
        height: 16,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
      },
    ];
    wigEng.marioX = 160;
    wigEng.marioY = 158;
    wigEng.marioGrounded = false;
    wigEng.marioVy = 2.6;
    stepEngine(wigEng, 3);
    assert.equal(wigEng.enemies[0].enraged, true, 'Wiggler deve ficar furioso após pisão');
    assert.ok(Math.abs(wigEng.enemies[0].vx) >= 1.8, 'Wiggler furioso deve acelerar');
    assert.equal(wigEng.marioPower, 'super');

    // 7. Swoop: sai de 'hanging' para 'diving' quando Mario se aproxima e depois para 'gliding'
    const swoopEng = createFreshEngine();
    swoopEng.playCustomLevel(createBlankCustomLevel('SWOOP TEST', 'underground', 40), false);
    swoopEng.intermissionTimer = 0;
    swoopEng.enemies = [
      {
        id: 8040,
        type: 'swoop',
        x: 160,
        y: 48,
        vx: 0,
        vy: 0,
        width: 16,
        height: 16,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
        swoopPhase: 'hanging',
      },
    ];
    swoopEng.marioX = 136;
    swoopEng.marioY = 176;
    stepEngine(swoopEng, 2);
    assert.equal(swoopEng.enemies[0].swoopPhase, 'diving');
    stepEngine(swoopEng, 45);
    assert.equal(swoopEng.enemies[0].swoopPhase, 'gliding');

    // 8. Lakitu: arremessa Spiny quando fireTimer chega a zero
    const lakEng = createFreshEngine();
    lakEng.playCustomLevel(createBlankCustomLevel('LAKITU TEST', 'overworld', 40), false);
    lakEng.intermissionTimer = 0;
    lakEng.enemies = [
      {
        id: 8050,
        type: 'lakitu',
        x: 160,
        y: 36,
        vx: 0.8,
        vy: 0,
        width: 16,
        height: 24,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
        homeY: 36,
        fireTimer: 1,
      },
    ];
    lakEng.marioX = 120;
    stepEngine(lakEng, 2);
    assert.ok(lakEng.enemies.some(e => e.type === 'spiny' && e.alive), 'Lakitu deve arremessar Spiny real');

    // 9. Magikoopa: lança projétil mágico e Capa deflete magicProjectiles
    const magiEng = createFreshEngine();
    magiEng.playCustomLevel(createBlankCustomLevel('MAGI TEST', 'castle', 40), false);
    magiEng.intermissionTimer = 0;
    magiEng.enemies = [
      {
        id: 8060,
        type: 'magikoopa',
        x: 160,
        y: 184,
        vx: 0.5,
        vy: 0,
        width: 16,
        height: 24,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
        originX: 160,
        fireTimer: 1,
      },
    ];
    magiEng.marioX = 110;
    magiEng.marioY = 176;
    stepEngine(magiEng, 2);
    assert.ok(magiEng.magicProjectiles.length >= 1, 'Magikoopa deve disparar magia direcionada');
    magiEng.marioPower = 'cape';
    magiEng.marioY = 176;
    magiEng.magicProjectiles[0].x = magiEng.marioX - 10;
    magiEng.magicProjectiles[0].y = magiEng.marioY + 10;
    magiEng.magicProjectiles[0].vx = -0.15;
    magiEng.magicProjectiles[0].vy = 0;
    magiEng.controls.run = true;
    stepEngine(magiEng, 2);
    assert.equal(magiEng.magicProjectiles.length, 0, 'Giro de Capa deve rebater magia do Magikoopa');

    // 10. Boom Boom: mini-chefe de 3 HP derrotado após 3 acertos e concede +2500 pts
    const boomEng = createFreshEngine();
    boomEng.playCustomLevel(createBlankCustomLevel('BOOM BOOM', 'castle', 40), false);
    boomEng.intermissionTimer = 0;
    boomEng.enemies = [
      {
        id: 8070,
        type: 'boom_boom',
        x: 160,
        y: 184,
        vx: -1.1,
        vy: 0,
        width: 24,
        height: 24,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
        hp: 3,
      },
    ];
    const scoreBefore = boomEng.stats.score;
    for (let hit = 0; hit < 3; hit++) {
      boomEng.enemies[0].hitFlashTimer = 0;
      boomEng.marioX = boomEng.enemies[0].x + 4;
      boomEng.marioY = boomEng.enemies[0].y - 18;
      boomEng.marioGrounded = false;
      boomEng.marioVy = 2.8;
      stepEngine(boomEng, 3);
    }
    assert.equal(boomEng.enemies.filter(e => e.type === 'boom_boom' && e.alive).length, 0, 'Boom Boom deve morrer no 3º pisão');
    assert.equal(boomEng.stats.score - scoreBefore, 3100, 'Boom Boom deve somar 300+300+2500 = 3100 pts');
  });

  await test('Expansão R1.06.EN.20: 10 mais inimigos (Galoomba, Chain Chomp, Shy Guy, Koopatrol, Fire/Boomerang/Sumo Bro, Fuzzy, Urchin, Bowser Jr.) no jogo e editor', async () => {
    const newTenEnemies = [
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
    ] as const;

    // 1. SpriteAtlas e dimensões
    const atlas = SpriteAtlas.get();
    const expectedSpriteFields: (keyof SpriteAtlas)[] = [
      'galoomba1',
      'galoomba2',
      'galoombaFlipped',
      'chainChomp1',
      'chainChomp2',
      'shyGuy1',
      'shyGuy2',
      'koopatrol1',
      'koopatrol2',
      'koopatrolShell',
      'fireBro1',
      'fireBro2',
      'boomerangBro1',
      'boomerangBro2',
      'fuzzy1',
      'fuzzy2',
      'sumoBro1',
      'sumoBro2',
      'urchin1',
      'urchin2',
      'bowserJr1',
      'bowserJr2',
      'bowserJrShell',
    ];
    for (const field of expectedSpriteFields) {
      assert.ok(atlas[field], `SpriteAtlas deve possuir ${String(field)}`);
    }

    // 2. DEBUG_PLACEABLES, Editor, Créditos, UpdatesModal, JSON round-trip & World Online
    const debugIds = new Set(GameEngine.DEBUG_PLACEABLES.map(p => p.id));
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    const creditsOverlaySrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/EndingCreditsOverlay.tsx'),
      'utf8'
    );
    const updatesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/UpdatesModal.tsx'), 'utf8');
    assert.ok(updatesSrc.includes('R1.06.EN.20'));

    const levelWithAll = createBlankCustomLevel('MAIS 10 INIMIGOS', 'castle', 55);
    levelWithAll.enemies = newTenEnemies.map((type, idx) => ({
      type,
      x: 112 + idx * 32,
      y: type === 'fuzzy' || type === 'urchin' ? 128 : 192,
      facing: 'left' as const,
    }));

    const roundTripped = parseImportedLevelFile(serializeLevelToFileJson(levelWithAll));
    assert.equal(roundTripped.enemies.length, 10, 'JSON round-trip deve preservar todos os 10 novos inimigos');

    const worldDoc = buildWorldOnlineStageDocData('custom-20-enemies', levelWithAll, {
      uploadedByUid: 'test-uid',
      createdAt: 1,
      updatedAt: 1,
    }) as Record<string, any>;
    assert.equal(worldDoc.levelPayload.enemies.length, 10);

    for (const et of newTenEnemies) {
      assert.ok(debugIds.has(et), `DEBUG_PLACEABLES deve conter ${et}`);
      assert.ok(editorSrc.includes(`'${et}'`), `LevelEditorModal deve conter ${et}`);
      assert.ok(creditsOverlaySrc.includes(`case '${et}':`), `EndingCreditsOverlay deve mapear ${et}`);
      assert.ok(roundTripped.enemies.some(e => e.type === et), `JSON deve manter ${et}`);

      const dims = EnemySpawnManager.getEnemyDimensions(et);
      const lvl = createBlankCustomLevel(`SPAWN ${et}`, et === 'urchin' ? 'underwater' : 'overworld', 40);
      lvl.enemies = [{ type: et, x: 160, y: 184, facing: 'left' }];
      const eng = createFreshEngine();
      eng.playCustomLevel(lvl, false);
      eng.intermissionTimer = 0;
      const spawned = eng.enemies.find(e => e.type === et);
      assert.ok(spawned, `${et} deve spawnar na engine`);
      assert.equal(spawned!.width, dims.width);
      assert.equal(spawned!.height, dims.height);
      if (et === 'bowser_jr') assert.equal(spawned!.hp, 4, 'Bowser Jr. deve iniciar com 4 HP');
      if (et === 'sumo_bro') assert.equal(spawned!.hp, 2, 'Sumo Bro deve iniciar com 2 HP');
    }

    // 3. Galoomba: pisão comum vira shell_idle carregável/chutável; Spin Jump derrota direto
    const galEng = createFreshEngine();
    galEng.playCustomLevel(createBlankCustomLevel('GALOOMBA', 'overworld', 40), false);
    galEng.intermissionTimer = 0;
    galEng.enemies = [
      {
        id: 8100,
        type: 'galoomba',
        x: 160,
        y: 192,
        vx: -0.55,
        vy: 0,
        width: 16,
        height: 16,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
      },
    ];
    galEng.marioX = 160;
    galEng.marioY = 172;
    galEng.marioGrounded = false;
    galEng.marioVy = 2.6;
    stepEngine(galEng, 3);
    assert.equal(galEng.enemies[0].alive, true);
    assert.equal(galEng.enemies[0].state, 'shell_idle', 'Pisão no Galoomba deve virá-lo em shell_idle');
    // Chuta Galoomba virado
    galEng.marioX = 148;
    galEng.marioY = 192;
    galEng.marioVx = 1.5;
    stepEngine(galEng, 2);
    assert.equal(galEng.enemies[0].state, 'shell_moving', 'Encostar em Galoomba virado deve chutá-lo');

    // 4. Chain Chomp: investida dentro do alcance de corrente (~38px), imune a fireball, Spin Jump quica seguro, Yoshi não engole
    const chompEng = createFreshEngine();
    chompEng.playCustomLevel(createBlankCustomLevel('CHOMP', 'overworld', 40), false);
    chompEng.intermissionTimer = 0;
    chompEng.marioPower = 'super';
    chompEng.enemies = [
      {
        id: 8110,
        type: 'chain_chomp',
        x: 160,
        y: 188,
        vx: 0,
        vy: 0,
        width: 20,
        height: 20,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
        originX: 160,
        homeY: 188,
      },
    ];
    chompEng.marioX = 80;
    chompEng.marioY = 176;
    stepEngine(chompEng, 25);
    assert.ok(chompEng.enemies[0].x < 160, 'Chain Chomp deve investir para perto do Mario');
    assert.ok(chompEng.enemies[0].x >= 160 - 40, 'Chain Chomp não deve soltar além do limite da corrente');
    chompEng.fireballs = [{ id: 10, x: chompEng.enemies[0].x - 2, y: 194, vx: 3, vy: 0, alive: true, exploding: false, explodeTimer: 0 }];
    stepEngine(chompEng, 2);
    assert.equal(chompEng.enemies[0].alive, true, 'Chain Chomp deve ser imune a fireball');
    assert.equal(chompEng.isSpinBounceProtectedEnemy('chain_chomp'), true);
    chompEng.marioPower = 'super';
    chompEng.marioInvulnerableTimer = 0;
    chompEng.marioShrinkTimer = 0;
    chompEng.marioX = chompEng.enemies[0].x + 2;
    chompEng.marioY = chompEng.enemies[0].y - 32;
    chompEng.marioGrounded = false;
    chompEng.marioVy = 2.6;
    chompEng.isSpinJumping = true;
    stepEngine(chompEng, 3);
    assert.equal(chompEng.marioPower, 'super', 'Spin Jump no Chain Chomp não deve dar dano');
    assert.ok(chompEng.marioVy < 0, 'Spin Jump no Chain Chomp deve quicar');

    // 5. Shy Guy: derrotado no pisão comum e vira na beirada
    const shyEng = createFreshEngine();
    shyEng.playCustomLevel(createBlankCustomLevel('SHY GUY', 'overworld', 40), false);
    shyEng.intermissionTimer = 0;
    shyEng.enemies = [
      {
        id: 8120,
        type: 'shy_guy',
        x: 160,
        y: 192,
        vx: -0.88,
        vy: 0,
        width: 16,
        height: 16,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
      },
    ];
    shyEng.marioX = 160;
    shyEng.marioY = 172;
    shyEng.marioGrounded = false;
    shyEng.marioVy = 2.6;
    stepEngine(shyEng, 3);
    assert.equal(shyEng.enemies[0].alive, false, 'Pisão comum deve derrotar Shy Guy');

    // 6. Koopatrol: protegido contra pisão/fireball, Spin Jump quica e Capa (Tail Whip) vira em casco
    const kpatEng = createFreshEngine();
    kpatEng.playCustomLevel(createBlankCustomLevel('KOOPATROL', 'castle', 40), false);
    kpatEng.intermissionTimer = 0;
    assert.equal(kpatEng.isSpinBounceProtectedEnemy('koopatrol'), true);
    kpatEng.enemies = [
      {
        id: 8130,
        type: 'koopatrol',
        x: 160,
        y: 184,
        vx: -0.78,
        vy: 0,
        width: 16,
        height: 24,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
      },
    ];
    kpatEng.fireballs = [{ id: 11, x: 158, y: 192, vx: 3, vy: 0, alive: true, exploding: false, explodeTimer: 0 }];
    stepEngine(kpatEng, 2);
    assert.equal(kpatEng.enemies[0].alive, true, 'Koopatrol deve ser imune a fireball');
    kpatEng.marioPower = 'cape';
    kpatEng.marioX = 140;
    kpatEng.marioY = 180;
    kpatEng.marioFacing = 'right';
    kpatEng.controls.run = true;
    stepEngine(kpatEng, 2);
    assert.equal(kpatEng.enemies[0].state, 'shell_idle', 'Golpe de Capa deve virar o Koopatrol em casco');

    // 7. Fire Bro & Boomerang Bro: lançam projéteis bouncing fire / boomerang e Capa rebate
    const broEng = createFreshEngine();
    broEng.playCustomLevel(createBlankCustomLevel('BROS', 'overworld', 40), false);
    broEng.intermissionTimer = 0;
    broEng.enemies = [
      {
        id: 8140,
        type: 'fire_bro',
        x: 170,
        y: 184,
        vx: 0.45,
        vy: 0,
        width: 16,
        height: 24,
        alive: true,
        state: 'walk',
        stateTimer: 1,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
        originX: 170,
        fireTimer: 1,
      },
      {
        id: 8141,
        type: 'boomerang_bro',
        x: 205,
        y: 184,
        vx: 0.45,
        vy: 0,
        width: 16,
        height: 24,
        alive: true,
        state: 'walk',
        stateTimer: 1,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
        originX: 205,
        fireTimer: 1,
      },
    ];
    broEng.marioX = 80;
    broEng.marioY = 176;
    stepEngine(broEng, 2);
    const fireProj = broEng.magicProjectiles.find(p => p.kind === 'fire');
    const boomProj = broEng.magicProjectiles.find(p => p.kind === 'boomerang');
    assert.ok(fireProj, 'Fire Bro deve lançar fireball inimigo');
    assert.ok(boomProj, 'Boomerang Bro deve lançar bumerangue');
    const initialBoomVx = boomProj!.vx;
    stepEngine(broEng, 30);
    assert.ok(boomProj!.vx > initialBoomVx, 'Bumerangue deve desacelerar e inverter para retornar');
    // Rebater com Capa
    broEng.marioPower = 'cape';
    broEng.magicProjectiles[0].x = broEng.marioX - 10;
    broEng.magicProjectiles[0].y = broEng.marioY + 10;
    broEng.controls.run = true;
    const countBeforeCape = broEng.magicProjectiles.length;
    stepEngine(broEng, 2);
    assert.ok(broEng.magicProjectiles.length < countBeforeCape, 'Giro de Capa deve rebater projéteis de Fire/Boomerang Bro');

    // 8. Sumo Bro (2 HP + ondas duplas flame) & Urchin (Spin Bounce + órbita marinha) & Fuzzy
    const sumoEng = createFreshEngine();
    sumoEng.playCustomLevel(createBlankCustomLevel('SUMO', 'castle', 40), false);
    sumoEng.intermissionTimer = 0;
    sumoEng.enemies = [
      {
        id: 8150,
        type: 'sumo_bro',
        x: 160,
        y: 184,
        vx: 0.3,
        vy: 0,
        width: 18,
        height: 24,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
        originX: 160,
        hp: 2,
        fireTimer: 1,
      },
    ];
    sumoEng.marioX = 80;
    sumoEng.marioY = 176;
    stepEngine(sumoEng, 2);
    assert.equal(sumoEng.magicProjectiles.filter(p => p.kind === 'flame').length, 2, 'Sumo Bro deve gerar 2 ondas de fogo');
    sumoEng.magicProjectiles = [];
    for (let hit = 0; hit < 2; hit++) {
      sumoEng.enemies[0].hitFlashTimer = 0;
      sumoEng.marioX = sumoEng.enemies[0].x + 2;
      sumoEng.marioY = sumoEng.enemies[0].y - 18;
      sumoEng.marioGrounded = false;
      sumoEng.marioVy = 2.6;
      stepEngine(sumoEng, 3);
    }
    assert.equal(sumoEng.enemies[0].alive, false, 'Sumo Bro deve morrer no 2º pisão');

    const orbEng = createFreshEngine();
    orbEng.playCustomLevel(createBlankCustomLevel('FUZZY URCHIN', 'underwater', 40), false);
    orbEng.intermissionTimer = 0;
    orbEng.marioPower = 'super';
    orbEng.enemies = [
      {
        id: 8160,
        type: 'fuzzy',
        x: 160,
        y: 120,
        vx: 0,
        vy: 0,
        width: 16,
        height: 16,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
        originX: 160,
        homeY: 120,
      },
      {
        id: 8161,
        type: 'urchin',
        x: 220,
        y: 120,
        vx: 0,
        vy: 0,
        width: 16,
        height: 16,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
        homeY: 120,
      },
    ];
    assert.equal(orbEng.isSpinBounceProtectedEnemy('fuzzy'), true);
    assert.equal(orbEng.isSpinBounceProtectedEnemy('urchin'), true);
    stepEngine(orbEng, 12);
    assert.notEqual(orbEng.enemies[0].x, 160, 'Fuzzy deve orbitar em volta do centro');
    assert.notEqual(orbEng.enemies[1].y, 120, 'Urchin deve flutuar verticalmente');

    // 9. Bowser Jr.: 4 HP, contra-ataque giratório protege contra pisão normal durante hitFlashTimer, +3500 pts no 4º pisão
    const jrEng = createFreshEngine();
    jrEng.playCustomLevel(createBlankCustomLevel('BOWSER JR', 'castle', 40), false);
    jrEng.intermissionTimer = 0;
    jrEng.enemies = [
      {
        id: 8170,
        type: 'bowser_jr',
        x: 160,
        y: 184,
        vx: -1.2,
        vy: 0,
        width: 20,
        height: 24,
        alive: true,
        state: 'walk',
        stateTimer: 0,
        facing: 'left',
        animFrame: 0,
        animTimer: 0,
        hp: 4,
      },
    ];
    const jrScoreBefore = jrEng.stats.score;
    for (let hit = 0; hit < 4; hit++) {
      jrEng.enemies[0].hitFlashTimer = 0;
      jrEng.marioX = jrEng.enemies[0].x + 2;
      jrEng.marioY = jrEng.enemies[0].y - 18;
      jrEng.marioGrounded = false;
      jrEng.marioVy = 2.8;
      stepEngine(jrEng, 3);
      if (hit === 0) {
        assert.ok((jrEng.enemies[0].hitFlashTimer ?? 0) > 0, 'Bowser Jr. deve girar no casco após sofrer dano');
        // Testar que pisão comum durante giro dá dano no Mario
        jrEng.marioPower = 'super';
        jrEng.marioInvulnerableTimer = 0;
        jrEng.marioShrinkTimer = 0;
        jrEng.marioX = jrEng.enemies[0].x + 2;
        jrEng.marioY = jrEng.enemies[0].y - 32;
        jrEng.marioGrounded = false;
        jrEng.marioVy = 2.8;
        jrEng.isSpinJumping = false;
        stepEngine(jrEng, 2);
        assert.equal(jrEng.marioPower, 'small', 'Casco giratório de Bowser Jr. deve repelir pisão normal');
        jrEng.marioInvulnerableTimer = 0;
        jrEng.marioShrinkTimer = 0;
      }
    }
    assert.equal(jrEng.enemies.filter(e => e.type === 'bowser_jr' && e.alive).length, 0, 'Bowser Jr. deve ser derrotado no 4º pisão');
    assert.equal(jrEng.stats.score - jrScoreBefore, 4700, 'Bowser Jr. deve somar 400*3 + 3500 = 4700 pts');
  });

  await test('R1.07.WM.720: Todos os mapas do Modo World maximizados (720 colunas), dentro dos limites Firestore e populados com os 20 novos inimigos', () => {
    const pack = getDefaultWorldMapJson();
    const seenNewEnemies = new Set<string>();

    const checkBudget = (stage: LevelData, label: string) => {
      assert.equal(stage.width, 720, `${label}: largura deve ser exatamente 720 colunas`);
      let blockCount = 0;
      for (const row of stage.tiles) {
        for (const t of row) {
          if (t) blockCount++;
        }
      }
      assert.ok(blockCount <= 6400, `${label}: blocos (${blockCount}) excede limite Firestore 6400`);
      assert.ok(stage.enemies.length <= 200, `${label}: inimigos (${stage.enemies.length}) excede limite 200`);
      assert.ok(stage.coins.length <= 300, `${label}: moedas (${stage.coins.length}) excede limite 300`);
      assert.ok((stage.floatingPlatforms?.length ?? 0) <= 40, `${label}: plataformas excede limite 40`);
      assert.ok((stage.checkpoints?.length ?? 0) <= 10, `${label}: checkpoints excede limite 10`);
      assert.ok((stage.wCoins?.length ?? 0) <= 8, `${label}: wCoins excede limite 8`);
      for (const e of stage.enemies) {
        seenNewEnemies.add(e.type);
      }
    };

    for (const island of pack.islands) {
      for (const node of island.nodes) {
        if (isSmwPortalNode(node)) continue;
        const stage = resolveWorldStageForNode(node, [], island.name);
        checkBudget(stage, `${island.id}/${node.code}`);
      }
    }

    // 0200 (saída da Caverna) e 8 biomas hex também maximizados em 720 colunas
    const res0200 = resolveHexLevelTarget('0200');
    assert.equal(res0200.valid, true);
    checkBudget(res0200.level, 'hex:0200');

    for (const fn of [
      createWorldDesertStage,
      createWorldSnowStage,
      createWorldSkyStage,
      createWorldForestStage,
      createWorldVolcanoStage,
      createWorldNightStage,
      createWorldSunsetStage,
      createWorldStarWorldStage,
    ]) {
      const bStage = fn();
      checkBudget(bStage, `biome:${bStage.hexId}`);
    }

    // Sub-área secreta W-1 mantém 32 colunas conforme contrato R1.19.29D.5
    assert.equal(createSmwWiki1SecretRoom().width, 32);

    const requiredNewRoster = [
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
    ];
    for (const enemyType of requiredNewRoster) {
      assert.ok(seenNewEnemies.has(enemyType), `Modo World deve incluir o novo inimigo/oponente ${enemyType}`);
    }

    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.07.WM.720'));
  });

  await test('R1.08.UP.MIDI: Serialização compacta de uploads (Comunidade e Burocrata), regras Firestore legadas e formatFirebaseUploadError', () => {
    // 1. Compactação de content: 'none' na ida e reconstrução na volta
    const sampleStage = createWorld1_1();
    sampleStage.floatingPlatforms = [
      ...(sampleStage.floatingPlatforms ?? []),
      {
        x: 320,
        y: 120,
        width: Number.NaN,
        height: 10,
        axis: 'horizontal',
        range: Number.POSITIVE_INFINITY,
        speed: Number.NaN,
        phase: Number.NaN,
      },
    ];
    const communityPayload = levelDataToFirestorePayload(sampleStage);
    assert.equal(findNestedArrayPath(communityPayload), null, 'Payload não deve conter arrays aninhados');
    assert.ok(communityPayload.blocks.length > 0 && communityPayload.blocks.length <= COMMUNITY_MAX_BLOCKS);
    assert.ok(
      communityPayload.blocks.some(b => b.content === undefined),
      'Blocos comuns sem item devem omitir content para economizar bytes no Firestore'
    );
    const restoredStage = firestoreDocToCommunityLevel('test-id', {
      title: 'Teste',
      description: 'Desc',
      authorUid: 'u1',
      authorName: 'Autor',
      authorPhotoUrl: '',
      theme: sampleStage.theme,
      width: sampleStage.width,
      playsCount: 0,
      clearsCount: 0,
      levelPayload: communityPayload,
    } as Record<string, unknown>);
    assert.equal(restoredStage.width, sampleStage.width);
    assert.ok(
      restoredStage.level.tiles.some(row => row.some(cell => cell && cell.content === 'none')),
      'firestoreDocToCommunityLevel deve restaurar content="none" quando omitido'
    );
    for (const plat of communityPayload.floatingPlatforms ?? []) {
      assert.equal(Number.isFinite(plat.width), true);
      assert.equal(Number.isFinite(plat.range), true);
      assert.equal(Number.isFinite(plat.speed), true);
      assert.equal(Number.isFinite(plat.phase), true);
    }

    // 2. Mapas máximos de 720 colunas do Modo World ficam abaixo da margem segura de 950 KB
    const maxStage = createWorldDesertStage();
    const worldStageDoc = buildWorldOnlineStageDocData('smw-world-desert', maxStage, {
      uploadedByUid: 'uid-burocrata',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    assert.equal(findNestedArrayPath(worldStageDoc), null);
    assert.ok(
      estimateFirestoreDocumentBytes(worldStageDoc) < FIRESTORE_SAFE_DOC_BYTES,
      'Documento World Online maximizado deve ficar abaixo de 950 KB'
    );

    // 3. Regras do Firestore permitem atualização de documentos World Online legados por burocratas
    const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.ok(
      rulesSrc.includes('!existing().keys().hasOnly('),
      'firestore.rules deve permitir sobrescrever documentos World Online legados com campos antigos'
    );

    // 4. Formatação clara de erros de upload sem expor PII
    const permJsonErr = new Error(
      JSON.stringify({
        error: 'Missing or insufficient permissions.',
        operationType: OperationType.WRITE,
        path: 'world_online_stages/smw-wiki-1-secret',
        authInfo: { userId: 'uid123', emailMasked: 'bu***@example.com', emailVerified: true },
      })
    );
    const formattedWorldErr = formatFirebaseUploadError(permJsonErr, 'world_online');
    assert.ok(formattedWorldErr.includes('World Online') && formattedWorldErr.includes('burocrata'));

    const unverifiedErr = new Error(
      JSON.stringify({
        error: 'permission-denied',
        operationType: OperationType.WRITE,
        path: 'community_levels/lvl1',
        authInfo: { userId: 'uid123', emailVerified: false },
      })
    );
    assert.ok(formatFirebaseUploadError(unverifiedErr, 'community').includes('e-mail verificado'));
    assert.ok(formatFirebaseUploadError(new Error('Document exceeds the maximum allowed size 1048576'), 'community').includes('1 MB'));
  });

  await test('R1.08.UP.MIDI: Parser MIDI avançado (Program Change, Canal 9 bateria, Pan CC10, Sustain CC64) e classificação GM', () => {
    // Monta SMF Format 0 com Program Change (Piano 0 e Strings 48), Pan CC10, Sustain Pedal CC64 e Bateria Canal 9
    const vlq = (v: number): number[] => {
      const out: number[] = [v & 0x7f];
      let rem = v >> 7;
      while (rem > 0) {
        out.unshift((rem & 0x7f) | 0x80);
        rem >>= 7;
      }
      return out;
    };
    const trackEvents: number[] = [
      // Tempo 120 BPM (500000 us)
      0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20,
      // Ch 0: Program 48 (Strings), Pan CC10 = 96 (+0.5)
      0x00, 0xc0, 48,
      0x00, 0xb0, 10, 96,
      // Ch 0: Sustain Pedal ON (CC64 = 127)
      0x00, 0xb0, 64, 127,
      // Ch 0: Note On C5 (72) vel 100
      0x00, 0x90, 72, 100,
      // Ch 9: Percussion Note On Kick (36) vel 110 at +240 ticks
      ...vlq(240), 0x99, 36, 110,
      // Ch 0: Note Off C5 at +240 ticks (tick 480) - deve ser estendido pelo pedal até tick 960
      ...vlq(240), 0x80, 72, 0,
      // Ch 9: Percussion Note Off Kick at tick 480
      0x00, 0x89, 36, 0,
      // Ch 0: Sustain Pedal OFF (CC64 = 0) at +480 ticks (tick 960 = 1.0s)
      ...vlq(480), 0xb0, 64, 0,
      // End of Track
      0x00, 0xff, 0x2f, 0x00,
    ];
    const smf = new Uint8Array(14 + 8 + trackEvents.length);
    smf.set([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0], 0); // TPQ = 480
    smf.set([0x4d, 0x54, 0x72, 0x6b], 14);
    const len = trackEvents.length;
    smf[18] = (len >>> 24) & 0xff;
    smf[19] = (len >>> 16) & 0xff;
    smf[20] = (len >>> 8) & 0xff;
    smf[21] = len & 0xff;
    smf.set(trackEvents, 22);

    const parsedRich = parseMidiFileRichBgm(smf, 'poly_test.mid');
    assert.equal(MIDI_RICH_MAX_NOTES, 10000);
    const stringNote = parsedRich.notes.find(n => n.r !== 3 && n.m === 72);
    const drumNote = parsedRich.notes.find(n => n.r === 3 && n.m === 36);
    assert.ok(stringNote, 'Nota melódica deve estar presente');
    assert.ok(drumNote, 'Bateria do canal 9 (r=3) deve ser preservada');
    assert.equal(stringNote!.p, 48, 'Program Change 48 (Strings) deve ser preservado');
    assert.ok(stringNote!.d >= 0.9, `Pedal de Sustain CC64 deve segurar a nota (~1.0s, obtido ${stringNote!.d}s)`);
    assert.ok(typeof stringNote!.pan === 'number' && stringNote!.pan > 0.3, 'Pan estéreos CC10 devem ser preservados');

    // Round-trip compilação -> parse mantém canal 9 e programas GM
    const recompiledBytes = compileCustomMidiBgmToStandardMidiBytes(parsedRich);
    const reparsed = parseMidiFileToCustomBgm(recompiledBytes, 'roundtrip.mid');
    assert.ok(reparsed.notes.some(n => n.r === 3 && n.m === 36), 'Round-trip deve preservar percussão canal 9');
    assert.ok(reparsed.notes.some(n => n.r !== 3 && n.p === 48), 'Round-trip deve preservar programa GM 48');

    // Classificação GM de famílias timbrais
    assert.equal(classifyGmInstrumentPatch(0, 0), 'piano');
    assert.equal(classifyGmInstrumentPatch(11, 2), 'bell_fm');
    assert.equal(classifyGmInstrumentPatch(19, 2), 'organ');
    assert.equal(classifyGmInstrumentPatch(25, 2), 'pluck');
    assert.equal(classifyGmInstrumentPatch(34, 1), 'bass');
    assert.equal(classifyGmInstrumentPatch(48, 2), 'strings_pad');
    assert.equal(classifyGmInstrumentPatch(60, 0), 'brass_reed');
    assert.equal(classifyGmInstrumentPatch(73, 0), 'flute_pipe');
    assert.equal(classifyGmInstrumentPatch(81, 0), 'synth_lead');
    assert.equal(classifyGmInstrumentPatch(0, 3), 'drums');

    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.08.UP.MIDI'));
  });

  await test('R1.09.ST.2: Sound Test estilo Sonic 2 nas Opções cobre todas as 16 músicas + 4 fanfarras e integra áudio/UI', () => {
    assert.equal(SOUND_TEST_ENTRIES.length, REPO_MIDI_TRACKS.length + 4);
    const seenCodes = new Set<string>();
    const seenTracks = new Set<string>();
    for (const entry of SOUND_TEST_ENTRIES) {
      assert.match(entry.code, /^[0-9A-F]{2}$/, `Código ${entry.code} deve ser hexadecimal de 2 dígitos`);
      assert.equal(seenCodes.has(entry.code), false);
      seenCodes.add(entry.code);
      if (entry.kind === 'music') {
        seenTracks.add(entry.track);
      }
    }
    for (const track of REPO_MIDI_TRACKS) {
      assert.ok(seenTracks.has(track), `Sound Test deve incluir a trilha ${track}`);
    }

    // Wrap-around de navegação ◀ / ▶ como no Sonic 2
    assert.equal(stepSoundTestIndex(0, -1), SOUND_TEST_ENTRIES.length - 1);
    assert.equal(stepSoundTestIndex(SOUND_TEST_ENTRIES.length - 1, 1), 0);
    assert.equal(formatSoundTestDuration(102), '1:42');

    // Catálogo detecta .mid quando presente e cai para chiptune quando MIDI desabilitado
    const catalogWithMidi = getSoundTestCatalog();
    assert.ok(catalogWithMidi.some(item => item.source === 'midi' && item.bpm !== null && item.durationSec !== null));
    setRepositoryMidiDisabledForTest(true);
    try {
      const catalogFallback = getSoundTestCatalog();
      assert.equal(
        catalogFallback.filter(item => item.entry.kind === 'music').every(item => item.source === 'chiptune'),
        true
      );
    } finally {
      setRepositoryMidiDisabledForTest(false);
    }

    // SoundEngine preserva musicEnabled=false ao pré-visualizar e restaura ao parar
    const snd = SoundEngine.get();
    if (snd.getStatus().musicEnabled) {
      snd.toggleMusic();
    }
    assert.equal(snd.getStatus().musicEnabled, false);
    snd.playSoundTestMusic('overworld');
    assert.equal(snd.getStatus().currentTrack, 'overworld');
    assert.equal(snd.getStatus().musicEnabled, false, 'Sound Test não deve mutar toggle permanente do usuário');
    snd.stopSoundTest();
    assert.equal(snd.getStatus().currentTrack, 'none');
    snd.toggleMusic();

    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    assert.ok(settingsSrc.includes('SOUND TEST'));
    assert.ok(settingsSrc.includes('ESTILO SONIC 2'));
    assert.ok(settingsSrc.includes('TOCAR'));
    assert.ok(settingsSrc.includes('PARAR'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.09.ST.2'));
  });

  await test('R1.10.SP.1: Todos os sprites do jogo estão exportados em arquivos PNG válidos e indexados no SpriteAtlas', () => {
    const atlas = SpriteAtlas.get();
    const namedSprites = atlas.getNamedSprites();
    assert.ok(namedSprites.length >= 488, `Esperados >= 488 sprites nomeados, obtidos ${namedSprites.length}`);

    const manifest = getSpriteManifest();
    assert.ok(manifest, 'manifest.json de sprites deve existir e ser carregável');
    assert.equal(manifest.totalSprites, namedSprites.length);
    assert.equal(manifest.sprites.length, namedSprites.length);

    const assetsDir = path.resolve(process.cwd(), 'src/game/spriteAssets');
    const pngMagic = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

    // Verifica spritesheet composto
    const sheetPath = path.join(assetsDir, manifest.sheetFile);
    assert.ok(fs.existsSync(sheetPath), 'spritesheet.png composto deve existir');
    const sheetBuf = fs.readFileSync(sheetPath);
    assert.ok(sheetBuf.subarray(0, 8).equals(pngMagic), 'spritesheet.png deve ter assinatura PNG válida');
    assert.equal(sheetBuf.subarray(12, 16).toString('ascii'), 'IHDR');
    assert.equal(sheetBuf.readUInt32BE(16), manifest.sheetWidth);
    assert.equal(sheetBuf.readUInt32BE(20), manifest.sheetHeight);
    assert.ok(getSpriteSheetUrl()?.startsWith('data:image/png;base64,'));

    // Verifica todas as categorias e cada PNG individual
    const categories = new Set<string>();
    for (const entry of manifest.sprites) {
      categories.add(entry.category);
      const filePath = path.join(assetsDir, entry.file);
      assert.ok(fs.existsSync(filePath), `Arquivo PNG ausente: ${entry.file}`);
      const buf = fs.readFileSync(filePath);
      assert.ok(buf.length > 32, `PNG muito pequeno/vazio: ${entry.file}`);
      assert.ok(buf.subarray(0, 8).equals(pngMagic), `Assinatura PNG inválida em ${entry.file}`);
      assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR');
      assert.equal(buf.readUInt32BE(16), entry.width, `Largura divergente em ${entry.file}`);
      assert.equal(buf.readUInt32BE(20), entry.height, `Altura divergente em ${entry.file}`);

      assert.ok(atlas.getSpriteByKey(entry.key), `SpriteAtlas deve retornar canvas para ${entry.key}`);
      const dataUrl = getSpriteAssetUrl(entry.key);
      assert.ok(dataUrl && dataUrl.startsWith('data:image/png;base64,'), `URL PNG ausente para ${entry.key}`);
    }

    for (const reqCat of ['characters', 'characters_derived', 'enemies', 'tiles', 'items', 'scenery', 'particles']) {
      assert.ok(categories.has(reqCat), `Categoria de sprite ausente: ${reqCat}`);
    }
    assert.equal(getLoadedSpriteAssetCount(), manifest.totalSprites);
  });

  await test('R1.11.SNES.MIDI: Sintetizador SNES S-DSP / SPC700 cobre 27 timbres, wavetables BRR, CC1/CC91, eco estéreo e seletor nas Opções', () => {
    // 1. Classificação completa dos 27 presets SNES (GM 0..127 + fallback por papel)
    const presetChecks: [number | undefined, 0 | 1 | 2 | 3, SnesInstrumentPreset][] = [
      [0, 0, 'grand_piano'],
      [4, 2, 'electric_piano'],
      [6, 2, 'harpsichord_clav'],
      [11, 2, 'chromatic_bell'],
      [19, 2, 'drawbar_organ'],
      [25, 2, 'acoustic_guitar'],
      [27, 2, 'clean_guitar'],
      [30, 0, 'overdrive_guitar'],
      [33, 1, 'finger_bass'],
      [36, 1, 'slap_bass'],
      [38, 1, 'synth_bass'],
      [48, 2, 'strings_ensemble'],
      [45, 2, 'pizzicato'],
      [46, 2, 'orchestral_harp'],
      [47, 1, 'timpani'],
      [52, 2, 'choir_pad'],
      [55, 0, 'orchestra_hit'],
      [61, 0, 'brass_section'],
      [66, 0, 'sax_reed'],
      [73, 0, 'flute_ocarina'],
      [80, 0, 'pulse_lead_25'],
      [81, 0, 'saw_lead'],
      [82, 0, 'pulse_lead_12'],
      [88, 2, 'fantasia_pad'],
      [98, 2, 'fx_synth'],
      [105, 2, 'ethnic_pluck'],
      [114, 2, 'steel_perc'],
      [undefined, 1, 'synth_bass'],
      [undefined, 2, 'strings_ensemble'],
      [undefined, 0, 'pulse_lead_25'],
    ];

    const seenPresets = new Set<SnesInstrumentPreset>();
    for (const [prog, role, expected] of presetChecks) {
      const actual = classifySnesInstrument(prog, role);
      assert.equal(actual, expected, `Programa ${String(prog)} papel ${role} deve mapear para ${expected}`);
      seenPresets.add(actual);
      const spec = getSnesInstrumentSpec(actual);
      assert.equal(spec.preset, actual);
      assert.ok(spec.baseAmp > 0 && spec.baseAmp <= 0.35);
      assert.ok(spec.filterMaxHz >= spec.filterMinHz);
      assert.ok(spec.echoSend >= 0 && spec.echoSend <= 1);
    }
    assert.equal(seenPresets.size, 27, 'Todos os 27 presets SNES devem estar acessíveis');

    // Confirma características S-DSP específicas (FM 2-op, overdrive, breath noise, pitch drop)
    assert.ok((getSnesInstrumentSpec('chromatic_bell').fmIndexHz ?? 0) > 0);
    assert.ok((getSnesInstrumentSpec('electric_piano').fmRatio ?? 0) >= 7);
    assert.equal(getSnesInstrumentSpec('overdrive_guitar').overdrive, true);
    assert.ok((getSnesInstrumentSpec('flute_ocarina').breathNoiseAmp ?? 0) > 0);
    assert.ok((getSnesInstrumentSpec('timpani').pitchDropRatio ?? 1) > 1);

    // 2. Banco de wavetables BRR & curva de saturação DAC
    const createdWaves: Array<{ real: Float32Array; imag: Float32Array }> = [];
    const fakeParam = () => ({
      setValueAtTime: () => {},
      linearRampToValueAtTime: () => {},
      exponentialRampToValueAtTime: () => {},
    });
    const fakeNode = () => ({
      connect: () => {},
      gain: fakeParam(),
      frequency: fakeParam(),
      Q: fakeParam(),
      delayTime: fakeParam(),
      threshold: fakeParam(),
      knee: fakeParam(),
      ratio: fakeParam(),
      attack: fakeParam(),
      release: fakeParam(),
      type: 'lowpass',
      curve: null as Float32Array | null,
      oversample: 'none',
    });
    const fakeCtx = {
      currentTime: 0,
      createPeriodicWave: (real: Float32Array, imag: Float32Array) => {
        createdWaves.push({ real, imag });
        return { real, imag };
      },
      createGain: fakeNode,
      createBiquadFilter: fakeNode,
      createWaveShaper: fakeNode,
      createDynamicsCompressor: fakeNode,
      createDelay: fakeNode,
      createChannelSplitter: fakeNode,
      createChannelMerger: fakeNode,
    } as unknown as AudioContext;

    const bank = new SnesWavetableBank(fakeCtx);
    const waveIds: SnesWavetableId[] = [
      'pulse50', 'pulse25', 'pulse12', 'warmSaw', 'snesPiano', 'snesHarpsi',
      'snesOrgan', 'snesGuitar', 'snesBass', 'snesStrings', 'snesBrass',
      'snesReed', 'snesFlute', 'snesChoir', 'snesEthnic', 'metallicHat',
    ];
    for (const id of waveIds) {
      const wave = bank.getWave(id);
      assert.ok(wave, `Wavetable SNES '${id}' deve ser gerada`);
    }
    assert.equal(createdWaves.length, 16);

    const clipCurve = createSnesSoftClipCurve(256, 1.55);
    assert.equal(clipCurve.length, 256);
    assert.ok(Math.abs(clipCurve[0] + 1) < 0.02);
    assert.ok(Math.abs(clipCurve[255] - 1) < 0.02);

    const dspBus = buildSnesDspBus(fakeCtx, fakeNode() as unknown as GainNode, 'classic');
    assert.ok(dspBus, 'Bus SNES S-DSP deve construir cadeia dry + eco cruzado estéreo');
    dspBus.setEchoMode('cavern');
    dspBus.setEchoMode('off');
    dspBus.setEchoMode('classic');

    // 3. Round-trip de CC 1 (Modulação) e CC 91 (Eco S-DSP) em midiBgm.ts
    const richWithCc = sanitizeCustomMidiBgm({
      name: 'SNES Echo & Vibrato Test',
      bpm: 132,
      durationSec: 2.0,
      notes: [
        { t: 0, d: 0.45, m: 72, v: 0.9, r: 0, p: 73, pan: -0.25, mod: 0.65, echo: 0.85 },
        { t: 0.5, d: 0.45, m: 48, v: 0.85, r: 1, p: 36, mod: 0 },
      ],
    });
    assert.ok(richWithCc);
    assert.equal(richWithCc.notes[0].mod, 0.65);
    assert.equal(richWithCc.notes[0].echo, 0.85);
    assert.equal(richWithCc.notes[1].mod, undefined, 'Modulação zero padrão não deve inflar JSON');
    assert.equal(richWithCc.notes[1].echo, undefined, 'Eco não especificado deve permanecer omitido no JSON');

    const smfBytes = compileCustomMidiBgmToStandardMidiBytes(richWithCc);
    const reparsed = parseMidiFileRichBgm(smfBytes, 'snes_test.mid');
    assert.ok(reparsed.notes.length >= 2);
    assert.ok((reparsed.notes[0].mod ?? 0) > 0.5, 'CC 1 Modulação deve sobreviver round-trip em SMF');
    assert.ok((reparsed.notes[0].echo ?? 0) > 0.7, 'CC 91 Eco Send deve sobreviver round-trip em SMF');

    // 4. SoundEngine estado SNES (512 vozes + seletor de eco + UI)
    const snd = SoundEngine.get();
    assert.equal(snd.getStatus().snesMaxPolyphony, 512);
    const prevEcho = snd.getSnesEchoMode();
    snd.setSnesEchoMode('cavern');
    assert.equal(snd.getSnesEchoMode(), 'cavern');
    assert.equal(snd.getStatus().snesEchoMode, 'cavern');
    snd.setSnesEchoMode('off');
    assert.equal(snd.getSnesEchoMode(), 'off');
    snd.setSnesEchoMode(prevEcho);

    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    assert.ok(settingsSrc.includes('Eco S-DSP (Super Nintendo)'));
    assert.ok(settingsSrc.includes('SNES CLÁSSICO'));
    assert.ok(settingsSrc.includes('CAVERNA'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.11.SNES.MIDI'));
  });

  await test('R1.12.SNES.SP: Sprites e arquivos PNG possuem paleta 16-bit Super Nintendo, contornos escuros e múltiplos tons sombreados', () => {
    assert.strictEqual(SNES_COLORS, NES_COLORS);
    assert.equal(SNES_COLORS.MARIO_RED, '#d82018');
    assert.equal(SNES_COLORS.PIPE_LIGHT, '#80f048');

    const manifest = getSpriteManifest();
    assert.ok(manifest && manifest.totalSprites >= 488);
    const assetsDir = path.resolve(process.cwd(), 'src/game/spriteAssets');

    // Decodifica scanlines RGBA do PNG para validar cores reais geradas pelo SpriteAtlas
    const decodePngRgba = (
      fileRel: string
    ): { w: number; h: number; minY: number; maxY: number; colors: Set<string>; hasDarkOutline: boolean } => {
      const buf = fs.readFileSync(path.join(assetsDir, fileRel));
      let offset = 8;
      let w = 0;
      let h = 0;
      const idatChunks: Buffer[] = [];
      while (offset < buf.length) {
        const len = buf.readUInt32BE(offset);
        const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
        const data = buf.subarray(offset + 8, offset + 8 + len);
        if (type === 'IHDR') {
          w = data.readUInt32BE(0);
          h = data.readUInt32BE(4);
        } else if (type === 'IDAT') {
          idatChunks.push(data);
        } else if (type === 'IEND') {
          break;
        }
        offset += 12 + len;
      }
      const raw = zlib.inflateSync(Buffer.concat(idatChunks));
      const stride = 1 + w * 4;
      const colors = new Set<string>();
      let hasDarkOutline = false;
      let minY = h;
      let maxY = -1;
      for (let y = 0; y < h; y++) {
        assert.equal(raw[y * stride], 0, `Filtro PNG inesperado em ${fileRel}`);
        for (let x = 0; x < w; x++) {
          const i = y * stride + 1 + x * 4;
          const r = raw[i];
          const g = raw[i + 1];
          const b = raw[i + 2];
          const a = raw[i + 3];
          if (a >= 128) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            colors.add(`${r},${g},${b}`);
            if (r <= 44 && g <= 48 && b <= 58) {
              hasDarkOutline = true;
            }
          }
        }
      }
      return { w, h, minY, maxY, colors, hasDarkOutline };
    };

    const snesSpriteExpectations: Array<[string, number]> = [
      ['marioSuperIdle', 6],
      ['marioCapeIdle', 6],
      ['wazzimaSuperIdle', 6],
      ['goombaWalk1', 5],
      ['koopaWalk1', 6],
      ['redKoopaWalk1', 6],
      ['piranha1', 5],
      ['blooper1', 4],
      ['cheepCheep1', 5],
      ['bulletBill', 4],
      ['bowser1', 6],
      ['tileGround', 4],
      ['tileBrick', 4],
      ['tileQuestionFrames_0', 5],
      ['pipeTopLeft', 5],
      ['itemMushroomSuper', 6],
      ['itemCoinFrames_0', 4],
      ['castleBrick', 4],
    ];

    for (const [key, minColors] of snesSpriteExpectations) {
      const entry = manifest.sprites.find(s => s.key === key);
      assert.ok(entry, `Manifesto deve conter sprite SNES '${key}'`);
      const stats = decodePngRgba(entry.file);
      assert.ok(
        stats.colors.size >= minColors,
        `Sprite SNES '${key}' deve possuir sombreamento multi-tom (>= ${minColors} cores, obtido ${stats.colors.size})`
      );
      assert.ok(stats.hasDarkOutline, `Sprite SNES '${key}' deve possuir contorno/sombra escura padrão 16-bit`);
    }

    // Garante que nenhum sprite maior que 16x16 foi cortado pela metade ou ficou sem pés no PNG exportado
    const fullBodyFloorChecks: Array<[string, number]> = [
      ['koopaWalk1', 21],
      ['koopaWalk2', 21],
      ['redKoopaWalk1', 21],
      ['redKoopaWalk2', 21],
      ['paratroopa1', 21],
      ['paratroopa2', 21],
      ['hammerBroWalk1', 21],
      ['hammerBroThrow', 21],
      ['fireBro1', 21],
      ['boomerangBro1', 21],
      ['dryBonesWalk1', 21],
      ['koopatrol1', 21],
      ['rexTall1', 20],
      ['charginChuck1', 21],
      ['sumoBro1', 20],
      ['bowser1', 21],
      ['boomBoom1', 21],
      ['bowserJr1', 20],
      ['bowserJrShell', 20],
      ['pokey1', 29],
      ['wiggler1', 13],
      ['yoshiIdle', 18],
      ['yoshiWalk', 18],
      ['toodleSprite', 21],
      ['princessFemboySprite', 25],
      ['marioSuperIdle', 28],
      ['marioFireIdle', 28],
      ['marioCapeIdle', 28],
      ['marioFemboyIdle', 28],
      ['marioTanookiIdle', 30],
      ['wazzimaSuperIdle', 28],
      ['wazzimaCapeIdle', 28],
      ['wazzimaTanookiIdle', 30],
      ['carry_mario_super_idle', 28],
      ['carry_wazzima_cape_idle', 28],
    ];
    for (const [key, minMaxY] of fullBodyFloorChecks) {
      const entry = manifest.sprites.find(s => s.key === key);
      assert.ok(entry, `Manifesto deve conter sprite completo '${key}'`);
      const stats = decodePngRgba(entry.file);
      assert.ok(
        stats.maxY >= minMaxY,
        `Sprite '${key}' (${stats.w}x${stats.h}) não pode ter pés/metade inferior cortados (maxY=${stats.maxY}, esperado >=${minMaxY})`
      );
    }

    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.12.SNES.SP'));
  });

  await test('Fases de castelo e mundos possuem plataformas móveis em velocidade jogável e pisos fixos sólidos', () => {
    const worldLevelsDir = path.resolve(process.cwd(), 'src/game/worldLevels');
    const jsonFiles = fs.readdirSync(worldLevelsDir).filter(f => f.endsWith('.json')).sort();
    for (const fileName of jsonFiles) {
      const parsed = JSON.parse(fs.readFileSync(path.join(worldLevelsDir, fileName), 'utf8'));
      const lvl = parsed?.tiles ? parsed : parsed?.level?.tiles ? parsed.level : null;
      if (!lvl) continue;

      for (const fp of lvl.floatingPlatforms ?? []) {
        assert.ok(
          typeof fp.speed === 'number' && fp.speed > 0 && fp.speed <= 0.12,
          `${fileName}: plataforma móvel com velocidade fora da faixa segura (${fp.speed})`
        );
      }

      if (lvl.theme === 'castle') {
        for (let y = 0; y < lvl.height; y++) {
          for (let x = 0; x < lvl.width; x++) {
            const tile = lvl.tiles[y]?.[x];
            if (!tile || tile.type !== 'castle_brick') continue;
            const isDecorativeExit = x >= lvl.width - 10 && y >= 7 && y <= 12;
            assert.ok(
              isDecorativeExit,
              `${fileName}: bloco não sólido castle_brick em (${x}, ${y}) fora do castelo de saída`
            );
          }
        }
      }
    }

    for (const stageFn of [
      createWorld1_4,
      createWorldDesertStage,
      createWorldSnowStage,
      createWorldSkyStage,
      createWorldForestStage,
      createWorldVolcanoStage,
      createWorldNightStage,
      createWorldSunsetStage,
      createWorldStarWorldStage,
    ]) {
      const stage = stageFn();
      for (const fp of stage.floatingPlatforms ?? []) {
        assert.ok(
          fp.speed > 0 && fp.speed <= 0.12,
          `${stage.id}: plataforma móvel com velocidade excessiva (${fp.speed})`
        );
      }
    }

    // Normalização defensiva no GameEngine mesmo para fases customizadas com speed legado alto
    const engine = new GameEngine();
    const legacyCastle = createWorld1_4();
    legacyCastle.floatingPlatforms = [
      { x: 320, y: 160, width: 48, axis: 'horizontal', range: 48, speed: 1.4 },
      { x: 400, y: 144, width: 48, axis: 'vertical', range: 40, speed: 1.25 },
    ];
    engine.loadLevel(legacyCastle, false, false, false);
    assert.equal(engine.floatingPlatforms.length, 2);
    for (const plat of engine.floatingPlatforms) {
      assert.ok(plat.speed > 0 && plat.speed <= 0.06, `Velocidade normalizada deve ser suave (${plat.speed})`);
    }
  });

  await test('R1.07X.76.00 (R1.07.SJ.00 + R1.07.LD.00 + R1.07.1D9.00): MIDIs 16-bit, +255 Mapas Secundários Hex e Compositor MIDI Mario Paint', () => {
    // 1. R1.07.SJ.00: Todas as 18 trilhas .mid em midiLevels têm qualidade multi-timbral 16-bit
    const midiDir = path.resolve(process.cwd(), 'src/game/midiLevels');
    const midiFiles = fs.readdirSync(midiDir).filter(f => /\.(mid|midi)$/i.test(f)).sort();
    assert.ok(midiFiles.length >= 18, `Esperado >= 18 arquivos MIDI em midiLevels (encontrado ${midiFiles.length})`);
    let tracksWithPercussion = 0;
    let tracksWithPrograms = 0;
    for (const f of midiFiles) {
      const buf = fs.readFileSync(path.join(midiDir, f));
      const parsed = parseMidiFileRichBgm(buf, f);
      assert.ok(parsed.notes.length > 0 && parsed.notes.length <= MIDI_RICH_MAX_NOTES, `${f}: notas válidas (${parsed.notes.length})`);
      assert.ok(parsed.durationSec >= 0.5, `${f}: duração válida (${parsed.durationSec}s)`);
      if (parsed.notes.some(n => n.r === 3)) tracksWithPercussion++;
      if (parsed.notes.some(n => typeof n.p === 'number' && n.p > 0)) tracksWithPrograms++;
    }
    assert.ok(tracksWithPercussion >= 12, `Repositório MIDI deve manter maioria das trilhas com bateria SPC700 (${tracksWithPercussion})`);
    assert.ok(tracksWithPrograms >= 12, `Repositório MIDI deve manter maioria das trilhas com Program Change GM/SNES (${tracksWithPrograms})`);

    // 2. R1.07.LD.00: +255 mapas secundários hexadecimais (0300..03FE) preservando os 255 de exemplo (0200..02FE)
    const exampleItems = HEX_LEVEL_LIST.filter(item => item.isExampleMap);
    const secondaryItems = HEX_LEVEL_LIST.filter(item => item.isSecondaryMap);
    assert.equal(exampleItems.length, 255, 'Mapas exemplo 0200..02FE devem permanecer em 255');
    assert.equal(secondaryItems.length, 255, 'Mapas secundários 0300..03FE devem somar exatamente 255');
    assert.ok(HEX_LEVEL_LIST.length >= 524, 'Catálogo Hex total deve incluir base + 255 exemplo + 255 secundários');

    for (let i = 0; i < 255; i++) {
      const expectedHex = (0x0300 + i).toString(16).toUpperCase().padStart(4, '0');
      const res = resolveHexLevelTarget(expectedHex);
      assert.equal(res.valid, true, `Mapa secundário ${expectedHex} deve existir e ser válido`);
      assert.equal(res.sourceFile, `${expectedHex}.json`);
      assert.equal(res.level.hexId, expectedHex);
      assert.equal(res.level.tiles.length, 15);
      assert.equal(res.level.tiles[0].length, res.level.width);
      assert.ok(hasValidStageGoal(res.level), `Mapa secundário ${expectedHex} deve ter meta válida`);

      for (const row of res.level.tiles) {
        for (const tile of row) {
          if (tile && (tile.type === 'question' || tile.type === 'brick')) {
            assert.ok(
              tile.content === 'none' || tile.content === 'coin',
              `Mapa secundário ${expectedHex}: bloco ${tile.type} respeita R1.16.PX.4`
            );
          }
        }
      }

      if (i % 51 === 0) {
        const eng = createFreshEngine();
        eng.loadLevel(res.level, false, false, false);
        assert.equal(eng.level.hexId, expectedHex);
      }
    }

    // 3. R1.07.1D9.00: Compositor MIDI estilo Mario Paint (criar do zero, converter, exportar .mid e reimportar)
    assert.equal(MARIO_PAINT_STAMPS.length, 12);
    assert.ok(COMPOSER_DRUM_LANES.length >= 5);

    const blankProj = createEmptyComposerProject('Trilha Do Zero', 132, 64);
    assert.equal(blankProj.notes.length, 0);
    blankProj.notes.push(
      { id: makeComposerNoteId(0, 72, false), step: 0, midiNote: 72, durationSteps: 2, stampId: 'yoshi', velocity: 0.9, isDrum: false },
      { id: makeComposerNoteId(4, 48, false), step: 4, midiNote: 48, durationSteps: 2, stampId: 'blue_shell', velocity: 0.85, isDrum: false },
      { id: makeComposerNoteId(0, 36, true), step: 0, midiNote: 36, durationSteps: 1, stampId: 'bob_omb', velocity: 0.88, isDrum: true }
    );
    const compiledBgm = composerProjectToCustomMidiBgm(blankProj);
    assert.equal(compiledBgm.bpm, 132);
    assert.equal(compiledBgm.notes.length, 3);

    const smfBytes = exportComposerProjectToStandardMidiBytes(blankProj);
    assert.equal(String.fromCharCode(smfBytes[0], smfBytes[1], smfBytes[2], smfBytes[3]), 'MThd');
    const reimportedProj = importStandardMidiBytesToComposerProject(smfBytes, 'trilha_do_zero.mid');
    assert.equal(reimportedProj.bpm, 132);
    assert.ok(reimportedProj.notes.some(n => !n.isDrum && n.midiNote === 72));
    assert.ok(reimportedProj.notes.some(n => n.isDrum && n.midiNote === 36));

    // Importar arquivo .mid existente do repositório no editor estilo Mario Paint e reexportar
    const overworldMidiBuf = fs.readFileSync(path.join(midiDir, 'overworld.mid'));
    const importedRepoProj = importStandardMidiBytesToComposerProject(overworldMidiBuf, 'overworld.mid');
    assert.ok(importedRepoProj.notes.length > 0, 'Deve importar notas da trilha do repositório para o compositor');
    const reexportedRepoBytes = exportComposerProjectToStandardMidiBytes(importedRepoProj);
    assert.equal(String.fromCharCode(reexportedRepoBytes[0], reexportedRepoBytes[1], reexportedRepoBytes[2], reexportedRepoBytes[3]), 'MThd');

    const editorSource = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    assert.ok(editorSource.includes('MidiComposerModal'), 'LevelEditorModal deve integrar o MidiComposerModal');
    assert.ok(editorSource.includes('Compositor MIDI'), 'LevelEditorModal deve expor o botão Compositor MIDI');

    // 4. R1.07X.76.00: Registro completo no histórico de atualizações
    for (const uid of ['R1.07.SJ.00', 'R1.07.LD.00', 'R1.07.1D9.00', 'R1.07X.76.00']) {
      assert.ok(GAME_UPDATES.some(u => u.uid === uid), `GAME_UPDATES deve registrar ${uid}`);
    }
  });

  await test('R1.13.SNES.ULTRA: Sintetizador MIDI Ultra S-DSP (128 vozes, 48 harmônicos, Chorus Estéreo, CC 93/74, RPN & Modo Sinfônico)', () => {
    // 1. Limite rico de notas ampliado para 10.000
    assert.equal(MIDI_RICH_MAX_NOTES, 10000);

    // 2. Parser SMF suporta CC 93 (Chorus), CC 74 (Brightness), Aftertouch (0xD0) e RPN 00/00 Pitch Bend Range (±7 semitons)
    const header = [
      0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06,
      0x00, 0x00, 0x00, 0x01, 0x01, 0xe0, // 480 TPQN
    ];
    const trackEvents: number[] = [
      // Tempo 120 BPM (500000 us = 0x07A120)
      0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20,
      // RPN 00/00 Pitch Bend Range = 7 semitons (CC 101=0, CC 100=0, CC 6=7)
      0x00, 0xb0, 101, 0,
      0x00, 0xb0, 100, 0,
      0x00, 0xb0, 6, 7,
      // CC 93 Chorus = 110 (~0.866) e CC 74 Brightness = 112 (~+0.76)
      0x00, 0xb0, 93, 110,
      0x00, 0xb0, 74, 112,
      // Note On C5 (72) vel 100
      0x00, 0x90, 72, 100,
      // Pitch Bend full up (0x7F 0x7F -> +1.0 => +7 semitones com RPN 7) + Channel Aftertouch 96
      0x81, 0x70, 0xe0, 0x7f, 0x7f, // delta 240 ticks
      0x00, 0xd0, 96,
      // Note Off C5 após mais 240 ticks
      0x81, 0x70, 0x80, 72, 0x00,
      // End of Track
      0x00, 0xff, 0x2f, 0x00,
    ];
    const mtrkLen = trackEvents.length;
    const smfBuf = new Uint8Array([
      ...header,
      0x4d, 0x54, 0x72, 0x6b,
      (mtrkLen >> 24) & 0xff, (mtrkLen >> 16) & 0xff, (mtrkLen >> 8) & 0xff, mtrkLen & 0xff,
      ...trackEvents,
    ]);
    const parsedUltra = parseMidiFileRichBgm(smfBuf, 'ultra_synth_test.mid');
    assert.ok(parsedUltra.notes.length >= 1, 'Deve extrair nota MIDI com expressividade Ultra');
    const n0 = parsedUltra.notes[0];
    assert.ok((n0.chorus ?? 0) > 0.8, `CC 93 Chorus esperado > 0.8, obtido ${n0.chorus}`);
    assert.ok((n0.bright ?? 0) > 0.65, `CC 74 Brightness esperado > 0.65, obtido ${n0.bright}`);
    assert.ok((n0.bend ?? 0) > 6.5, `RPN 00/00 Pitch Bend ±7 esperado > 6.5, obtido ${n0.bend}`);
    assert.ok((n0.mod ?? 0) > 0.4, `Channel Aftertouch deve elevar modulação, obtido ${n0.mod}`);

    // Round-trip via compileCustomMidiBgmToStandardMidiBytes + sanitizeCustomMidiBgm
    const sanitizedUltra = sanitizeCustomMidiBgm({
      name: 'Ultra Roundtrip',
      bpm: 120,
      durationSec: 2,
      notes: [
        { t: 0, d: 0.5, m: 72, v: 0.9, r: 0, p: 48, chorus: 0.82, bright: 0.64 },
        { t: 0.5, d: 0.5, m: 60, v: 0.8, r: 2, p: 48, chorus: 0, bright: 0 },
      ],
    });
    assert.ok(sanitizedUltra);
    assert.equal(sanitizedUltra.notes[0].chorus, 0.82);
    assert.equal(sanitizedUltra.notes[0].bright, 0.64);
    assert.equal(sanitizedUltra.notes[1].chorus, undefined, 'Chorus zero não deve inflar JSON');
    assert.equal(sanitizedUltra.notes[1].bright, undefined, 'Brightness neutro não deve inflar JSON');
    const recompiledBytes = compileCustomMidiBgmToStandardMidiBytes(sanitizedUltra);
    const reParsedUltra = parseMidiFileRichBgm(recompiledBytes, 'ultra_roundtrip.mid');
    assert.ok((reParsedUltra.notes[0].chorus ?? 0) > 0.7, 'CC 93 deve sobreviver round-trip em SMF');
    assert.ok((reParsedUltra.notes[0].bright ?? 0) > 0.5, 'CC 74 deve sobreviver round-trip em SMF');

    // 3. Bus S-DSP com Matriz de Chorus Dual-LFO, Wavetables 48 harmônicos e modo 'orchestral'
    const waveSizes: number[] = [];
    const fakeParam = () => ({
      value: 0,
      setValueAtTime: () => {},
      linearRampToValueAtTime: () => {},
      exponentialRampToValueAtTime: () => {},
      setTargetAtTime: () => {},
    });
    const fakeAudioNode = () => ({
      connect: () => {},
      disconnect: () => {},
      start: () => {},
      stop: () => {},
      gain: fakeParam(),
      frequency: fakeParam(),
      Q: fakeParam(),
      delayTime: fakeParam(),
      threshold: fakeParam(),
      knee: fakeParam(),
      ratio: fakeParam(),
      attack: fakeParam(),
      release: fakeParam(),
      type: 'lowpass',
      curve: null as Float32Array | null,
      oversample: 'none',
    });
    const fullFakeCtx = {
      currentTime: 0,
      createPeriodicWave: (real: Float32Array, imag: Float32Array) => {
        waveSizes.push(real.length);
        return { real, imag };
      },
      createGain: fakeAudioNode,
      createBiquadFilter: fakeAudioNode,
      createWaveShaper: fakeAudioNode,
      createDynamicsCompressor: fakeAudioNode,
      createDelay: fakeAudioNode,
      createChannelSplitter: fakeAudioNode,
      createChannelMerger: fakeAudioNode,
      createOscillator: fakeAudioNode,
    } as unknown as AudioContext;

    const ultraBank = new SnesWavetableBank(fullFakeCtx);
    const waveIdsUltra: SnesWavetableId[] = [
      'pulse50', 'pulse25', 'pulse12', 'warmSaw', 'snesPiano', 'snesHarpsi',
      'snesOrgan', 'snesGuitar', 'snesBass', 'snesStrings', 'snesBrass',
      'snesReed', 'snesFlute', 'snesChoir', 'snesEthnic', 'metallicHat',
    ];
    for (const id of waveIdsUltra) {
      assert.ok(ultraBank.getWave(id), `Wavetable Ultra '${id}' deve ser criada`);
    }
    assert.equal(waveSizes.length, 16);
    assert.ok(waveSizes.every(len => len === 49), 'Cada wavetable BRR deve ter 48 harmônicos (+DC = length 49)');

    const dspUltra = buildSnesDspBus(fullFakeCtx, fakeAudioNode() as unknown as GainNode, 'orchestral');
    assert.ok(dspUltra, 'Bus S-DSP deve ser construído no modo sinfônico');
    assert.ok(dspUltra.chorusSendInput, 'Bus S-DSP deve expor entrada dedicada chorusSendInput');
    dspUltra.setUltraChorusEnabled(false);
    dspUltra.setUltraChorusEnabled(true);
    dspUltra.setEchoMode('classic');
    dspUltra.setEchoMode('orchestral');

    // 4. SoundEngine Ultra Synth + 192 vozes + SettingsModal + GAME_UPDATES
    const snd = SoundEngine.get();
    const prevUltra = snd.isUltraSynthEnabled();
    const prevEcho = snd.getSnesEchoMode();
    snd.setUltraSynthEnabled(false);
    assert.equal(snd.isUltraSynthEnabled(), false);
    assert.equal(snd.getStatus().ultraSynthEnabled, false);
    snd.setUltraSynthEnabled(true);
    assert.equal(snd.isUltraSynthEnabled(), true);
    assert.equal(snd.getStatus().ultraSynthEnabled, true);
    assert.equal(snd.getStatus().snesMaxPolyphony, 512);
    snd.setSnesEchoMode('orchestral');
    assert.equal(snd.getSnesEchoMode(), 'orchestral');
    snd.setUltraSynthEnabled(prevUltra);
    snd.setSnesEchoMode(prevEcho);

    const specStrings = getSnesInstrumentSpec(classifySnesInstrument(48, 2));
    assert.ok((specStrings.chorusSend ?? 0) > 0 && (specStrings.stereoWidth ?? 0) > 0);
    const specFantasia = getSnesInstrumentSpec(classifySnesInstrument(88, 2));
    assert.ok((specFantasia.fmShimmerRatio ?? 0) > 1 && (specFantasia.fmShimmerIndexHz ?? 0) > 0);

    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    assert.ok(settingsSrc.includes('ULTRA SYNTH'), 'SettingsModal deve conter toggle ULTRA SYNTH');
    assert.ok(settingsSrc.includes('SINFÔNICO'), 'SettingsModal deve conter modo SINFÔNICO');
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.13.SNES.ULTRA'), 'GAME_UPDATES deve registrar R1.13.SNES.ULTRA');
  });

  await test('Menu de Desenvolvedor: Exibe animação dos créditos finais em modo dev_preview sem alterar campanha/placar', () => {
    const cheatSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CheatMenuModal.tsx'), 'utf8');
    assert.ok(cheatSrc.includes('ANIMAÇÃO DOS CRÉDITOS'), 'CheatMenuModal deve ter seção ANIMAÇÃO DOS CRÉDITOS');
    assert.ok(cheatSrc.includes('EXIBIR CRÉDITOS'), 'CheatMenuModal deve ter botão EXIBIR CRÉDITOS');
    assert.ok(cheatSrc.includes('onShowEndingCredits'), 'CheatMenuModal deve receber prop onShowEndingCredits');

    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    assert.ok(canvasSrc.includes("startEndingCredits('dev_preview')"), 'GameCanvas deve conectar botão do desenvolvedor ao startEndingCredits(dev_preview)');

    const eng = createFreshEngine();
    eng.isCampaignVictory = false;
    eng.startEndingCredits('dev_preview');
    assert.equal(eng.isEndingCreditsActive, true);
    assert.equal(eng.endingCreditsSource, 'dev_preview');
    eng.finishEndingCredits();
    assert.equal(eng.isEndingCreditsActive, false);
    assert.equal(eng.endingCreditsSource, null);
    assert.equal(eng.isCampaignVictory, false, 'Prévia dos créditos no menu dev não deve marcar vitória de campanha');
  });

  await test('Menu Principal: Atalho do repositório GitHub e frase de efeito WazzimaGiygg presentes', () => {
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    assert.ok(
      canvasSrc.includes('https://github.com/natashaivanovichlegasov-cpu/Super-Mario-TypeScript-Beta'),
      'Menu principal deve conter atalho para o repositório GitHub'
    );
    assert.ok(
      canvasSrc.includes('Este jogo pertence ao ecossistema WazzimaGiygg, wazzimagiygg.com.'),
      'Menu principal deve exibir a frase de efeito do ecossistema WazzimaGiygg'
    );
    assert.ok(
      canvasSrc.includes("Don&apos;t Play Fool, Chronus!") || canvasSrc.includes("Don't Play Fool, Chronus!"),
      'Menu principal deve exibir a citação "Don\'t Play Fool, Chronus!"'
    );
  });

  await test('R1.08.OM.02: Novos Mundos 8 e 9, saídas secretas e entradas secundárias / toEntranceId no Modo World', () => {
    const pack = getDefaultWorldMapJson();
    assert.equal(pack.islands.length, 18);
    assert.ok(pack.islands.some(i => i.id === 'world-8' && i.playable));
    assert.ok(pack.islands.some(i => i.id === 'subworld-8' && i.parentWorldId === 'world-8'));
    assert.ok(pack.islands.some(i => i.id === 'world-9' && i.playable));
    assert.ok(pack.islands.some(i => i.id === 'subworld-9' && i.parentWorldId === 'world-9'));

    const w6 = pack.islands.find(i => i.id === 'world-6')!;
    const w7 = pack.islands.find(i => i.id === 'world-7')!;
    const w8 = pack.islands.find(i => i.id === 'world-8')!;
    const w9 = pack.islands.find(i => i.id === 'world-9')!;
    assert.ok(w6.nodes.some(n => n.id === 'w6-secret-cripta'), 'Mundo 6 deve ter saída secreta para Submundo 6');
    assert.ok(w7.nodes.some(n => n.id === 'w7-secret-fornalha'), 'Mundo 7 deve ter saída secreta para Submundo 7');
    assert.ok(w8.nodes.some(n => n.id === 'w8-secret-cometa'), 'Mundo 8 deve ter saída secreta para 8-S');
    assert.ok(w9.nodes.some(n => n.id === 'w9-secret-santuario'), 'Mundo 9 deve ter saída secreta para 9-S');

    // Verificar fases secretas com key + keyhole e entradas secundárias + toEntranceId
    for (const hex of ['0224', '022E', '0348', '0320']) {
      const stage = resolveHexLevelTarget(hex).level;
      assert.ok((stage.keyholes?.length ?? 0) >= 1, `Mapa ${hex} deve ter fechadura secreta`);
      assert.ok(stage.carryables?.some(c => c.kind === 'key'), `Mapa ${hex} deve ter chave`);
    }

    const stageWithAltEntrance = resolveHexLevelTarget('0105').level;
    assert.ok((stageWithAltEntrance.secondaryEntrances?.length ?? 0) >= 1, 'Fase 0105 deve ter entrada secundária');
    const warpWithEntrance = (stageWithAltEntrance.pipeWarps || []).find(pw => pw.toEntranceId !== undefined);
    assert.ok(warpWithEntrance, 'Fase 0105 deve possuir pipeWarp com toEntranceId');

    // Testar resolução de toEntranceId na GameEngine
    const eng = createFreshEngine();
    const srcLevel = createBlankCustomLevel('ORIGEM ENTRADA ALT', 'overworld', 40);
    const dstLevel = createBlankCustomLevel('DESTINO ENTRADA ALT', 'underground', 40);
    dstLevel.id = 'custom-dest-alt';
    dstLevel.secondaryEntrances = [
      { id: 2, name: 'Cano Secundário #02', x: 18 * 16, y: 9 * 16, entryMode: 'pipe', pipeDir: 'right' },
    ];
    srcLevel.pipeWarps = [
      {
        type: 'down',
        from: { x: 10 * 16, y: 11 * 16, width: 32, height: 16 },
        toLevel: dstLevel.id,
        toPos: { x: 48, y: 192 },
        toEntranceId: 2,
        entryMode: 'normal',
      },
    ];
    const firstWarp = srcLevel.pipeWarps[0];
    eng.playCustomLevel(srcLevel, false);
    eng.intermissionTimer = 0;
    eng.marioX = firstWarp.from.x;
    eng.marioY = firstWarp.from.y;
    eng.registerCustomLevels([srcLevel, dstLevel]);
    (eng as any).warpDir = 'down';
    (eng as any).warpTarget = {
      toLevel: dstLevel.id,
      toPos: { ...firstWarp.toPos },
      toEntranceId: 2,
      entryMode: 'normal',
    };
    (eng as any).finishPipeWarp();
    assert.equal(eng.level.id, dstLevel.id);
    assert.equal(eng.marioState, 'pipe_exiting');
    assert.equal((eng as any).pipeExitDir, 'right');
    assert.equal((eng as any).pipeClipLipX, 18 * 16);
    assert.equal(eng.marioX, 17 * 16);
  });

  await test('R1.08.H1.02: Todos os itens, blocos, canos, portas, 40 inimigos e ferramentas do Editor no Modo Debug', () => {
    const placeables = GameEngine.DEBUG_PLACEABLES;
    assert.ok(placeables.length >= 115, `Esperado >= 115 itens no Debug Mode, obtido ${placeables.length}`);
    for (const id of [
      'coin',
      'w_coin',
      'mushroom',
      'fireflower',
      'leaf',
      'feather',
      'femboy',
      'star',
      '1up',
      'key',
      'brick',
      'question_coin',
      'message_block',
      'note_block',
      'turn_block',
      'pipe_2',
      'pipe_4_piranha',
      'pipe_warp_down',
      'ghost_door_map',
      'floating_plat_horiz',
      'mario_start',
      'secondary_entrance',
      'checkpoint',
      'flagpole_goal',
      'erase',
    ] as const) {
      assert.ok(placeables.some(p => p.id === id), `DEBUG_PLACEABLES deve conter ${id}`);
    }

    const eng = createFreshEngine();
    eng.playCustomLevel(createBlankCustomLevel('DEBUG TOTAL TEST', 'ghost_house', 60), false);
    eng.intermissionTimer = 0;
    eng.toggleDebugMode(true);
    eng.toggleDebugPlacementCursor(true);
    eng.marioX = 12 * 16;
    eng.marioY = 10 * 16;

    eng.setDebugPlaceableById('w_coin');
    assert.equal(eng.placeDebugItemAt(12 * 16, 10 * 16), true);
    assert.ok(eng.wCoinsTotal >= 1 && eng.items.some(i => i.type === 'w_coin'), 'Debug Mode deve inserir Moeda W');

    eng.setDebugPlaceableById('ghost_door_map');
    assert.equal(eng.placeDebugItemAt(12 * 16, 10 * 16), true);
    assert.ok((eng.level.pipeWarps || []).some(pw => pw.type === 'door'), 'Debug Mode deve inserir Porta Warp em Mansão Fantasma');

    eng.setDebugPlaceableById('floating_plat_horiz');
    assert.equal(eng.placeDebugItemAt(12 * 16, 10 * 16), true);
    assert.ok(eng.floatingPlatforms.length >= 1, 'Debug Mode deve inserir Plataforma Horizontal');

    eng.setDebugPlaceableById('checkpoint');
    assert.equal(eng.placeDebugItemAt(12 * 16, 10 * 16), true);
    assert.ok((eng.level.checkpoints?.length ?? 0) >= 1, 'Debug Mode deve inserir Midway Checkpoint');

    eng.setDebugPlaceableById('erase');
    eng.marioX = 12 * 16;
    eng.marioY = 10 * 16;
    assert.equal(eng.placeDebugItemAt(12 * 16, 10 * 16), true);
  });

  await test('R1.08.1N2.02 & R1.08.6I.02: Modo Livre (-18 / Princesa Peach), desativação do Femboy e registro do Ciclo R1.08', () => {
    // 1. Storage & helpers de classificação etária
    const memMap = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => memMap.get(k) ?? null,
      setItem: (k: string, v: string) => { memMap.set(k, v); },
      removeItem: (k: string) => { memMap.delete(k); },
    };
    const u18 = setAgeRatingChoice('under18', fakeStorage);
    assert.equal(u18.ageChoice, 'under18');
    assert.equal(u18.replaceFemboyWithPeach, true);
    assert.equal(isFamilySafeModeEnabled(u18), true);
    assert.equal(getAgeRatingSettings(fakeStorage).replaceFemboyWithPeach, true);
    assert.equal(getPrincessDisplayTitle(true), 'Princesa Peach');
    assert.equal(getPrincessDisplayTitle(false), 'Princesa Femboy');
    assert.equal(getPrincessSpeakerLabel(true), 'PRINCESA PEACH');
    assert.equal(getAgeRatingBadgeLabel(true), 'LIVRE · Modo Família');
    assert.equal(isFemboyPowerDisabled(true), true);
    assert.equal(sanitizeMarioPowerForAgeRating('femboy', true), 'cape');
    assert.equal(sanitizeItemTypeForAgeRating('femboy', true), 'feather');
    assert.equal(sanitizeItemContentForAgeRating('femboy', true), 'feather');
    assert.equal(
      sanitizeTextForAgeRating('Resgate a Princesa Femboy e ganhe Love Points com Laço Femboy!', true),
      'Resgate a Princesa Peach e ganhe Pontos com Capa Especial!'
    );

    const a18 = setAgeRatingChoice('adult18plus', fakeStorage);
    assert.equal(isFamilySafeModeEnabled(a18), false);
    const manualPeach = setReplaceFemboyWithPeach(true, fakeStorage);
    assert.equal(isFamilySafeModeEnabled(manualPeach), true);

    // 2. Engine bloqueia completamente o power-up femboy quando isFamilySafeMode = true
    const safeEngine = createFreshEngine();
    safeEngine.setFamilySafeMode(true);
    safeEngine.setPowerUp('femboy');
    assert.notEqual(safeEngine.marioPower, 'femboy', 'setPowerUp(femboy) não pode ativar femboy em modo -18');
    (safeEngine as any).collectItem({
      id: 999,
      type: 'femboy',
      x: 80,
      y: 120,
      vx: 0,
      vy: 0,
      width: 16,
      height: 16,
      grounded: true,
      collected: false,
      emerging: false,
      emergeY: 120,
    });
    assert.notEqual(safeEngine.marioPower, 'femboy', 'collectItem(femboy) não pode ativar femboy em modo -18');
    assert.equal((safeEngine as any).getExclamRewardItem('pink'), 'feather', 'Bloco [!] rosa deve entregar pena em modo -18');
    assert.ok(!safeEngine.getAvailableDebugPlaceables().some(p => p.id === 'femboy'), 'Debug Mode deve ocultar Femboy em modo -18');
    assert.ok(!(safeEngine as any).getActiveBonusFaces().includes('femboy'), 'Fases bônus não devem sortear Femboy em modo -18');

    (safeEngine as any).spawnBlockContent(6, 8, 'femboy');
    assert.ok(safeEngine.items.every(i => i.type !== 'femboy'), 'spawnBlockContent não deve gerar item femboy em modo -18');

    // 3. Verificação nos componentes e UpdatesModal (R1.08.6I.02)
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    const creditsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EndingCreditsOverlay.tsx'), 'utf8');
    const cheatSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/CheatMenuModal.tsx'), 'utf8');
    assert.ok(canvasSrc.includes('VERIFICAÇÃO DE IDADE'), 'GameCanvas deve oferecer verificação de idade ao iniciar');
    assert.ok(
      settingsSrc.includes('onToggleReplaceFemboyWithPeach') && settingsSrc.includes('Princesa Peach'),
      'SettingsModal deve permitir alternar Princesa Peach manualmente'
    );
    assert.ok(creditsSrc.includes('getPrincessDisplayTitle'), 'EndingCreditsOverlay deve usar título dinâmico da princesa');
    assert.ok(
      cheatSrc.includes('isFamilySafeMode') && cheatSrc.includes('!safeMode'),
      'CheatMenuModal deve ocultar opções Femboy quando em modo seguro'
    );

    for (const uid of ['R1.08.6I.02', 'R1.08.OM.02', 'R1.08.H1.02', 'R1.08.1N2.02']) {
      assert.ok(GAME_UPDATES.some(u => u.uid === uid), `GAME_UPDATES deve registrar ${uid}`);
    }
  });

  await test('Prefixo https://wazzimagiygg.com/rv/?uid= em todos os links externos', () => {
    assert.equal(WAZZIMA_EXTERNAL_LINK_PREFIX, 'https://wazzimagiygg.com/rv/?uid=');
    assert.equal(
      formatExternalLink('https://github.com/natashaivanovichlegasov-cpu/Super-Mario-TypeScript-Beta'),
      'https://wazzimagiygg.com/rv/?uid=https://github.com/natashaivanovichlegasov-cpu/Super-Mario-TypeScript-Beta'
    );
    assert.equal(
      formatExternalLink('https://wazzimagiygg.com/rv/?uid=https://wikimaker.wazzimagiygg.com/'),
      'https://wazzimagiygg.com/rv/?uid=https://wikimaker.wazzimagiygg.com/',
      'Não deve duplicar o prefixo caso o link já esteja formatado'
    );

    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    const adOverlaySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/WazzimaCommercialOverlay.tsx'), 'utf8');
    assert.ok(
      canvasSrc.includes('href="https://wazzimagiygg.com/rv/?uid=https://github.com/natashaivanovichlegasov-cpu/Super-Mario-TypeScript-Beta"'),
      'Atalho do GitHub no menu principal deve iniciar com https://wazzimagiygg.com/rv/?uid='
    );
    const adHrefMatches = adOverlaySrc.match(/href=\{formatExternalLink\(commercial\.siteUrl\)\}/g) ?? [];
    assert.equal(adHrefMatches.length, 2, 'Todos os links externos do comercial WazzimaGiygg devem usar formatExternalLink');
  });

  await test('Sugestão de Modo Fácil após mais de 6 mortes na mesma fase (Médio/Difícil)', () => {
    // 1. Modo Médio (normal): 6 mortes não sugerem; na 7ª morte (> 6) ativa a sugestão e acumula através de Game Over
    const normalEngine = createFreshEngine();
    normalEngine.setDifficulty('normal');
    normalEngine.restartGame();
    normalEngine.intermissionTimer = 0;

    for (let i = 1; i <= 6; i++) {
      (normalEngine as any).killMario(true);
      assert.equal(normalEngine.stageDeaths, i);
      assert.equal(normalEngine.shouldSuggestEasyMode(), false, `Morte ${i} (<= 6) não deve sugerir Modo Fácil`);
      assert.equal(normalEngine.isEasyModeSuggestionActive, false);
      if (normalEngine.marioState === 'dead') {
        (normalEngine as any).handleLifeLost();
      }
      if (normalEngine.isGameOver) {
        normalEngine.restartGame();
      }
      normalEngine.intermissionTimer = 0;
    }

    (normalEngine as any).killMario(true);
    assert.equal(normalEngine.stageDeaths, 7);
    assert.equal(normalEngine.shouldSuggestEasyMode(), true);
    assert.equal(normalEngine.isEasyModeSuggestionActive, true);
    assert.equal(normalEngine.stats.stageDeaths, 7);
    assert.equal(normalEngine.stats.suggestEasyMode, true);

    // Aceitar sugestão muda para easy, garante >= 5 vidas, Super Mario e +80s no tempo
    normalEngine.acceptEasyModeSuggestion();
    assert.equal(normalEngine.difficulty, 'easy');
    assert.equal(normalEngine.isEasyModeSuggestionActive, false);
    assert.equal(normalEngine.stats.suggestEasyMode, false);
    assert.ok(normalEngine.stats.lives >= 5);
    assert.notEqual(normalEngine.marioPower, 'small');
    assert.ok(normalEngine.stats.time >= 480);

    // 2. Modo Difícil (hard): cada morte leva a Game Over, mas contador persiste ao tentar novamente a mesma fase
    const hardEngine = createFreshEngine();
    hardEngine.setDifficulty('hard');
    hardEngine.restartGame();
    hardEngine.intermissionTimer = 0;

    for (let i = 1; i <= 7; i++) {
      (hardEngine as any).killMario(true);
      assert.equal(hardEngine.stageDeaths, i);
      if (i <= 6) {
        assert.equal(hardEngine.shouldSuggestEasyMode(), false);
        hardEngine.restartGame();
        hardEngine.intermissionTimer = 0;
      }
    }
    assert.equal(hardEngine.shouldSuggestEasyMode(), true);
    assert.equal(hardEngine.isEasyModeSuggestionActive, true);

    // Recusar sugestão mantém a escolha e não reabre na mesma fase; trocar de fase ou concluir zera o contador
    hardEngine.dismissEasyModeSuggestion();
    assert.equal(hardEngine.isEasyModeSuggestionActive, false);
    assert.equal(hardEngine.shouldSuggestEasyMode(), false);

    hardEngine.resetStageDeathTracker('campaign:world-1-2');
    assert.equal(hardEngine.stageDeaths, 0);
    assert.equal(hardEngine.stats.stageDeaths, 0);

    // 3. Modo Fácil nunca sugere troca para Modo Fácil mesmo com > 6 mortes
    const easyEngine = createFreshEngine();
    easyEngine.setDifficulty('easy');
    easyEngine.restartGame();
    easyEngine.intermissionTimer = 0;
    for (let i = 1; i <= 8; i++) {
      (easyEngine as any).killMario(true);
      if (easyEngine.marioState === 'dead') (easyEngine as any).handleLifeLost();
      if (easyEngine.isGameOver) easyEngine.restartGame();
      easyEngine.intermissionTimer = 0;
    }
    assert.equal(easyEngine.stageDeaths, 8);
    assert.equal(easyEngine.shouldSuggestEasyMode(), false);
    assert.equal(easyEngine.isEasyModeSuggestionActive, false);

    // 4. UI em GameCanvas possui diálogo de sugestão e ação de troca para Modo Fácil
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    assert.ok(canvasSrc.includes('Sugestão de Modo Fácil'), 'GameCanvas deve renderizar o diálogo de sugestão do Modo Fácil');
    assert.ok(canvasSrc.includes('Trocar para o Modo Fácil'), 'Modal deve oferecer botão para trocar para o Modo Fácil');
    assert.ok(canvasSrc.includes('TROCAR PARA MODO FÁCIL'), 'Tela de Game Over deve oferecer atalho para Modo Fácil após > 6 mortes');
  });

  await test('Estabilidade do Editor MIDI: limpeza de vozes Web Audio, agendador lookahead e ciclos de abrir/fechar', async () => {
    const composerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MidiComposerModal.tsx'), 'utf8');
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');
    const audioSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/audio.ts'), 'utf8');

    // 1. SoundEngine oferece stopActiveVoices, ensureAudioRunning, getAudioCurrentTime, disconnect por voz e bypassMusicDisabled
    for (const token of [
      'public stopActiveVoices()',
      'public async ensureAudioRunning(): Promise<boolean>',
      'public getAudioCurrentTime(): number | null',
      'bypassMusicDisabled?: boolean',
      'disconnectOut',
      'disconnectMain',
      'primaryNode.onended',
    ]) {
      assert.ok(audioSrc.includes(token), `audio.ts deve incluir "${token}" para evitar acúmulo de nós/vozes`);
    }

    // 2. Comportamento do SoundEngine ao tocar prévia MIDI customizada com música desativada e parada limpa
    const snd = SoundEngine.get();
    const wasMusicEnabled = snd.getStatus().musicEnabled;
    if (wasMusicEnabled) {
      snd.toggleMusic();
    }
    try {
      const sampleBgm = getRepositoryDefaultMidiBgm('overworld')!;
      snd.playCustomMidi(sampleBgm, { bypassMusicDisabled: true });
      assert.equal(snd.getStatus().currentTrack, 'custom_midi');
      assert.equal(snd.getStatus().musicEnabled, false, 'Prévia no editor não deve alterar toggle permanente de música');
      snd.stopActiveVoices();
      snd.stopMusic();
      assert.equal(snd.getStatus().currentTrack, 'none');
    } finally {
      if (wasMusicEnabled && !snd.getStatus().musicEnabled) {
        snd.toggleMusic();
      }
    }

    // 3. MidiComposerModal usa React.memo, virtualização horizontal, playhead via GPU (translate3d), lookahead AudioContext e token de sessão
    for (const token of [
      'ComposerPitchRow = React.memo<ComposerPitchRowProps>(',
      'ComposerDrumRow = React.memo<ComposerDrumRowProps>(',
      'VerticalGridOverlay = React.memo<VerticalGridOverlayProps>(',
      'playbackSessionIdRef',
      'ensureAudioRunning()',
      'getAudioCurrentTime()',
      'SoundEngine.get().stopActiveVoices()',
      'translate3d(',
      'playheadBarRef',
      'recomputeVisibleWindow',
    ]) {
      assert.ok(composerSrc.includes(token), `MidiComposerModal.tsx deve conter "${token}"`);
    }
    assert.equal(
      composerSrc.includes('useState<number | null>(null); // playhead'),
      false,
      'Não deve re-renderizar toda a grade via estado React a cada semicolcheia'
    );

    // 4. Capacidade ampliada para caber MIDIs longos importados sem cortar em 256 passos
    const midiDir = path.resolve(process.cwd(), 'src/game/midiLevels');
    const longMidiBuf = fs.readFileSync(path.join(midiDir, 'ice-cap-zone-act-1-18-.mid'));
    const longProject = importStandardMidiBytesToComposerProject(longMidiBuf, 'ice-cap-zone-act-1-18-.mid');
    assert.ok(
      longProject.totalSteps > 1024 && longProject.totalSteps <= 4096,
      `Editor MIDI deve acomodar faixas importadas longas sem truncar em 256 passos (obtido ${longProject.totalSteps})`
    );
    const maxStepInProj = longProject.notes.reduce((acc, n) => Math.max(acc, n.step), 0);
    assert.ok(maxStepInProj > 1024, `Notas finais do MIDI importado devem permanecer editáveis (maxStep=${maxStepInProj})`);

    // 5. LevelEditorModal usa bypassMusicDisabled na prévia e fecha o compositor ao fechar/trocar de fase
    assert.ok(editorSrc.includes('bypassMusicDisabled: true'), 'Prévia do LevelEditorModal deve contornar música desligada');
    assert.ok(editorSrc.includes('setShowMidiComposerModal(false)'), 'LevelEditorModal deve fechar o compositor ao sair/trocar fase');
  });

  await test('SMT.B.C.FA.0846: Definição de novos IDs de updates "Super Mario TypeScript"', () => {
    // 1. Geração conforme especificação: SMT + (Dia em hex) + (Mês em hex) + Frase + Horário (HHMM)
    assert.equal(SMT_CURRENT_UPDATE_ID, 'SMT.12.C.1631.7EA');
    assert.equal(
      formatSmtUpdateId({ day: 11, month: 12, phrase: 'FA', hours: 8, minutes: 46 }),
      'SMT.B.C.FA.0846'
    );
    assert.equal(
      formatSmtUpdateId({ day: 10, month: 12, phrase: 'midi', hours: 21, minutes: 5 }),
      'SMT.A.C.MIDI.2105'
    );
    assert.equal(
      formatSmtUpdateIdFromDate(new Date(2026, 11, 11, 8, 46), 'FA'),
      'SMT.B.C.FA.0846'
    );

    // 2. Parsing e validação
    const parsed = parseSmtUpdateId('SMT.B.C.FA.0846');
    assert.ok(parsed, 'SMT.B.C.FA.0846 deve ser um ID SMT válido');
    assert.equal(parsed?.version, 'SMT.B.C');
    assert.equal(parsed?.day, 11);
    assert.equal(parsed?.dayHex, 'B');
    assert.equal(parsed?.month, 12);
    assert.equal(parsed?.monthHex, 'C');
    assert.equal(parsed?.phrase, 'FA');
    assert.equal(parsed?.time, '0846');
    assert.equal(parsed?.formattedTime, '08:46');

    assert.equal(isValidSmtUpdateId('SMT.B.C.FA.0846'), true);
    assert.equal(isValidSmtUpdateId('SMT.0B.C.FA.0846'), false, 'Dia em hex não deve ter zero à esquerda');
    assert.equal(isValidSmtUpdateId('SMT.B.D.FA.0846'), false, 'Mês 13 (D) é inválido');
    assert.equal(isValidSmtUpdateId('SMT.B.C.FA.2561'), false, 'Horário 25:61 é inválido');
    assert.equal(isValidSmtUpdateId('R1.08.6I.02'), false, 'IDs legados R1 não devem casar como padrão SMT');
    assert.equal(SMT_UPDATE_ID_SPEC.example, 'SMT.B.C.FA.0846');

    // 3. Registro em GAME_UPDATES com UIDs únicos e exibição na UI
    const uids = GAME_UPDATES.map(u => u.uid);
    assert.equal(new Set(uids).size, uids.length, 'Todas as UIDs em GAME_UPDATES devem permanecer únicas');
    const smtEntry = GAME_UPDATES.find(u => u.uid === 'SMT.B.C.FA.0846');
    assert.ok(smtEntry, 'GAME_UPDATES deve registrar SMT.B.C.FA.0846');
    assert.ok(GAME_UPDATES.some(u => u.uid === 'SMT.C.C.2204.7EA'), 'GAME_UPDATES deve registrar SMT.C.C.2204.7EA');
    assert.equal(GAME_UPDATES[0]?.uid, 'GEW.12.C.1634.7EA', 'GEW.12.C.1634.7EA deve ser a atualização mais recente do relatório');
    assert.equal(GAME_UPDATES[1]?.uid, 'SMT.12.C.1631.7EA', 'SMT.12.C.1631.7EA deve constar como atualização SMT mais recente');
    assert.ok(GAME_UPDATES.some(u => u.uid === 'GEW.10.C.1043.7EA'), 'GEW.10.C.1043.7EA deve permanecer no histórico');
    assert.ok(GAME_UPDATES.some(u => u.uid === 'SMT.10.C.1040.7EA'), 'SMT.10.C.1040.7EA deve permanecer no histórico');
    assert.equal(smtEntry?.title, 'Definição de novos ID de updates "Super Mario TypeScript"');
    assert.ok(GAME_UPDATES.some(u => u.uid === 'R1.08.MIDI.ED'), 'Log anterior de 10/12/2026 do Editor MIDI deve constar no histórico');

    const updatesSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/UpdatesModal.tsx'), 'utf8');
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    assert.ok(updatesSrc.includes('parseSmtUpdateId'), 'UpdatesModal deve decodificar e exibir metadados do padrão SMT');
    assert.ok(canvasSrc.includes('SMT_CURRENT_UPDATE_ID'), 'GameCanvas deve exibir o ID atual SMT na tela inicial');
  });

  await test('Animação de entrada estilo Super Mario World ao abrir o Modo World', () => {
    // 1. Quadro inicial (t=0): íris preta fechada, herói elevado pronto para cair no nó inicial e banner oculto
    const startFrame = computeSmwWorldEntryFrame(0);
    assert.equal(startFrame.isComplete, false);
    assert.equal(startFrame.irisProgress, 0);
    assert.equal(startFrame.irisRadiusPx, 0);
    assert.equal(startFrame.heroDropOffsetPx, -96);
    assert.equal(startFrame.walkUnlocked, false);

    // 2. Meio da queda / aterrissagem (~44% de 1350ms = 594ms): íris abrindo, esmagamento suave e faíscas no nó
    const landFrame = computeSmwWorldEntryFrame(Math.round(SMW_WORLD_ENTRY_DURATION_MS * 0.45));
    assert.ok(landFrame.irisProgress > 0.7 && landFrame.irisProgress < 1, 'Íris circular deve estar abrindo suavemente');
    assert.ok(landFrame.irisRadiusPx > 900);
    assert.ok(landFrame.heroScaleX > 1 && landFrame.heroScaleY < 1, 'Aterrissagem deve aplicar squash retrô');
    assert.ok(landFrame.sparkleProgress > 0, 'Deve emitir faíscas douradas ao pousar no nó inicial');
    assert.ok(landFrame.bannerOpacity > 0.8, 'Placa SUPER MARIO WORLD deve estar visível');
    assert.equal(landFrame.walkUnlocked, true, 'Caminhada pós-fase é liberada após abertura da íris');

    // 3. Retorno de fase concluída: íris abre centrada no nó e herói faz salto de comemoração menor
    const returnFrame = computeSmwWorldEntryFrame(Math.round(SMW_WORLD_ENTRY_DURATION_MS * 0.38), {
      isStageReturn: true,
    });
    assert.ok(returnFrame.heroDropOffsetPx < 0 && returnFrame.heroDropOffsetPx >= -24);

    // 4. Conclusão e prefers-reduced-motion
    const endFrame = computeSmwWorldEntryFrame(SMW_WORLD_ENTRY_DURATION_MS);
    assert.equal(endFrame.isComplete, true);
    assert.equal(endFrame.irisProgress, 1);
    assert.equal(endFrame.heroDropOffsetPx, 0);

    const reducedFrame = computeSmwWorldEntryFrame(0, { reducedMotion: true });
    assert.equal(reducedFrame.isComplete, true);
    assert.equal(reducedFrame.walkUnlocked, true);

    // 5. SoundEngine e SmwOverworldMap integrados corretamente
    assert.equal(typeof SoundEngine.get().playSmwWorldEntry, 'function');
    SoundEngine.get().playSmwWorldEntry();

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SmwOverworldMap.tsx'), 'utf8');
    assert.ok(mapSrc.includes('smw-world-entry-iris-mask'), 'SmwOverworldMap deve renderizar cortina íris circular preta');
    assert.ok(mapSrc.includes('computeSmwWorldEntryFrame'), 'SmwOverworldMap deve animar abertura do Modo World');
    assert.ok(mapSrc.includes('playSmwWorldEntry'), 'SmwOverworldMap deve tocar fanfarra curta ao entrar no Modo World');
    assert.ok(mapSrc.includes('pendingStoryAfterEntryRef'), 'História inicial deve aguardar a abertura da animação de entrada');
  });

  await test('Modo World: morrer em fase volta ao Modo World e perder a última vida reinicia do último ponto salvo', () => {
    // 1. Morrer em uma fase do Modo World com vidas > 1 decrementa a vida e retorna ao World (não renasce na fase)
    const engine = createFreshEngine();
    const deathEvents: { livesRemaining: number; isGameOver: boolean; nodeId: string | null }[] = [];
    let restartToWorldCount = 0;
    engine.onSmwReturnToWorldOnDeath = info => {
      deathEvents.push(info);
    };
    engine.onSmwGameOverRestartToSavedWorld = () => {
      restartToWorldCount++;
    };

    const w1Stage = createSmwWikiWorldStage('wiki-1-overworld');
    engine.startSmwStage(w1Stage, true);
    engine.intermissionTimer = 0;
    engine.stats.lives = 3;
    engine.activeCheckpoint = { x: 160, y: 176 };

    engine.killMario(false);
    engine.marioDeathTimer = 140;
    engine.update(16.67);

    assert.equal(engine.stats.lives, 2);
    assert.equal(engine.isGameOver, false);
    assert.equal(engine.gameMode, 'smw_world_map');
    assert.equal(engine.isGameStarted, false, 'Morrer em fase do Modo World deve sair da fase e voltar ao mapa World');
    assert.equal(engine.activeCheckpoint, null, 'No mapa World, checkpoint ativo interno fica limpo até reentrar na fase');
    assert.equal(engine.stageDeaths, 1, 'Contador de mortes da fase deve ser preservado ao voltar ao World');
    assert.deepEqual(deathEvents[0], {
      livesRemaining: 2,
      isGameOver: false,
      nodeId: 'wiki-1-overworld',
    });

    // Reentrar na mesma fase preserva o acumulador de mortes e restaura o checkpoint acionado
    engine.startSmwStage(createSmwWikiWorldStage('wiki-1-overworld'), false);
    assert.equal(engine.stageDeaths, 1);
    assert.deepEqual(engine.activeCheckpoint, { x: 160, y: 176 }, 'Reentrar na mesma fase deve restaurar o checkpoint acionado');
    assert.equal(engine.marioX, 160);
    assert.equal(engine.marioY, 176);

    // Mesmo com vidas infinitas no Modo World, morrer na fase volta ao Modo World e mantém o checkpoint
    engine.infiniteLives = true;
    engine.intermissionTimer = 0;
    engine.killMario(false);
    engine.marioDeathTimer = 140;
    engine.update(16.67);
    assert.equal(engine.stats.lives, 99);
    assert.equal(engine.isGameStarted, false);
    assert.equal(engine.gameMode, 'smw_world_map');
    assert.equal(deathEvents.length, 2);

    // Reentrar novamente na mesma fase após morte com vidas infinitas ainda volta ao checkpoint
    engine.startSmwStage(createSmwWikiWorldStage('wiki-1-overworld'), false);
    assert.deepEqual(engine.activeCheckpoint, { x: 160, y: 176 }, 'Checkpoint deve permanecer após morte com vidas infinitas');

    // Sair da fase manualmente para o mapa e ir para OUTRA fase zera o checkpoint
    engine.returnToSmwOverworldState({ preserveCheckpoint: true });
    engine.infiniteLives = false;
    engine.startSmwStage(createSmwWikiWorldStage('wiki-2-caverna'), false);
    assert.equal(engine.activeCheckpoint, null, 'Entrar em outra fase deve zerar o checkpoint anterior');

    // Voltar para wiki-1-overworld após ir em outra fase começa do início (checkpoint foi zerado)
    engine.returnToSmwOverworldState({ preserveCheckpoint: true });
    engine.startSmwStage(createSmwWikiWorldStage('wiki-1-overworld'), false);
    assert.equal(engine.activeCheckpoint, null, 'Após visitar outra fase, checkpoint da fase antiga deve permanecer zerado');

    // 2. Perder a última vida entra em Game Over, zera o checkpoint e reiniciar NUNCA renasce na mesma fase
    engine.infiniteLives = false;
    engine.startSmwStage(createSmwWikiWorldStage('wiki-2-caverna'), false);
    engine.intermissionTimer = 0;
    engine.activeCheckpoint = { x: 192, y: 176 };
    engine.stats.lives = 1;
    engine.killMario(false);
    engine.marioDeathTimer = 140;
    engine.update(16.67);

    assert.equal(engine.stats.lives, 0);
    assert.equal(engine.isGameOver, true);
    assert.equal(engine.activeCheckpoint, null, 'Game Over deve zerar o checkpoint');
    assert.deepEqual(deathEvents[2], {
      livesRemaining: 0,
      isGameOver: true,
      nodeId: 'wiki-2-caverna',
    });

    engine.restartGame();
    assert.equal(restartToWorldCount, 1, 'restartGame em Game Over no Modo World deve reiniciar no último ponto salvo do World');
    assert.equal(engine.gameMode, 'smw_world_map');
    assert.equal(engine.isGameStarted, false, 'Não deve renascer dentro da mesma fase após perder a última vida');
    assert.equal(engine.isGameOver, false);
    assert.equal(engine.getActiveSmwNodeId(), null);

    // Após Game Over, entrar novamente na fase começa sem checkpoint
    engine.stats.lives = 3;
    engine.startSmwStage(createSmwWikiWorldStage('wiki-2-caverna'), false);
    assert.equal(engine.activeCheckpoint, null, 'Após Game Over, reentrar na fase deve começar sem checkpoint');

    // 3. Resolução do último ponto salvo (com slots salvos vs início limpo sem save)
    const memMap = new Map<string, string>();
    const memStorage = {
      getItem: (k: string) => memMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memMap.set(k, v);
      },
      removeItem: (k: string) => {
        memMap.delete(k);
      },
    };

    const emptyReset = resolveSmwGameOverResetProgress(loadSmwSaveSlots(memStorage), null);
    assert.equal(emptyReset.loadedFromSlot, null);
    assert.deepEqual(emptyReset.progress.clearedNodeIds, []);
    assert.equal(emptyReset.progress.selectedNodeId, 'wiki-1-overworld');
    assert.equal(emptyReset.progress.storySeen, true);

    const savedProgress: SmwBetaProgress = {
      ...createFreshSmwProgress(),
      clearedNodeIds: ['wiki-1-overworld', 'wiki-2-caverna', 'wiki-castle'],
      selectedNodeId: 'wiki-castle',
      selectedIslandId: 'wikiworld',
      storySeen: true,
      yellowSwitchUnlocked: true,
      goalPointsWallet: 42,
    };
    const slotsAfterSave0 = saveSmwToSlot(
      0,
      savedProgress,
      { stageName: 'Castelo 1', lives: 4, score: 12500 },
      memStorage
    );
    const savedReset = resolveSmwGameOverResetProgress(slotsAfterSave0, 0);
    assert.ok(savedReset.loadedFromSlot);
    assert.equal(savedReset.loadedFromSlot?.slotIndex, 0);
    assert.equal(savedReset.loadedFromSlot?.lives, 4);
    assert.equal(savedReset.loadedFromSlot?.score, 12500);
    assert.equal(savedReset.progress.selectedNodeId, 'wiki-castle');
    assert.deepEqual(savedReset.progress.clearedNodeIds, [
      'wiki-1-overworld',
      'wiki-2-caverna',
      'wiki-castle',
    ]);
    assert.equal(savedReset.progress.yellowSwitchUnlocked, true);
    assert.equal(savedReset.progress.goalPointsWallet, 42);
    assert.equal(getLatestSmwSaveSlot(slotsAfterSave0)?.slotIndex, 0);

    // 4. GameCanvas deve rotear Game Over e retorno por morte corretamente
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    assert.ok(canvasSrc.includes('onSmwReturnToWorldOnDeath'));
    assert.ok(canvasSrc.includes('onSmwGameOverRestartToSavedWorld'));
    assert.ok(canvasSrc.includes('handleResetSmwToLastSavedPoint'));
    assert.ok(canvasSrc.includes('REINICIAR NO WORLD'));
  });

  await test('Sintetizador MIDI SNES expandido: 64 instrumentais S-DSP, wavetables 48h, bateria Ch9 ampliada e suporte no Compositor MIDI', () => {
    // 1. Catálogo com 112 presets distintos e cobertura dos instrumentais
    assert.equal(SNES_INSTRUMENT_CATALOG.length, 112, 'SNES_INSTRUMENT_CATALOG deve possuir 112 instrumentais');
    const uniquePresets = new Set(SNES_INSTRUMENT_CATALOG.map(e => e.preset));
    assert.equal(uniquePresets.size, 112, 'Todos os 112 presets do catálogo devem ser únicos');

    const newProgramChecks: Array<[number, 0 | 1 | 2, string]> = [
      [3, 2, 'honky_tonk_piano'],
      [10, 0, 'music_box'],
      [12, 0, 'marimba_xylophone'],
      [14, 0, 'tubular_bells'],
      [21, 0, 'accordion_bandoneon'],
      [24, 2, 'nylon_guitar'],
      [28, 2, 'muted_guitar'],
      [32, 1, 'acoustic_upright_bass'],
      [35, 1, 'fretless_bass'],
      [40, 0, 'violin_solo'],
      [42, 2, 'cello_contrabass'],
      [56, 0, 'trumpet_horn'],
      [58, 1, 'tuba_low_brass'],
      [62, 0, 'synth_brass'],
      [68, 0, 'oboe_clarinet'],
      [75, 0, 'pan_flute_whistle'],
      [89, 2, 'warm_pad'],
      [96, 2, 'crystal_celesta'],
      [104, 0, 'sitar_koto'],
      [109, 0, 'bagpipe_folk'],
      [116, 1, 'taiko_melodic_drum'],
    ];
    for (const [program, role, expected] of newProgramChecks) {
      assert.equal(
        classifySnesInstrument(program, role),
        expected,
        `GM ${program} (role ${role}) deve classificar para ${expected}`
      );
      const entry = getSnesInstrumentCatalogEntry(program, role);
      assert.equal(entry.preset, expected);
    }

    // 2. Articulações expressivas nos novos timbres
    assert.ok((getSnesInstrumentSpec('marimba_xylophone').attackClickAmp ?? 0) > 0);
    assert.ok((getSnesInstrumentSpec('honky_tonk_piano').attackClickAmp ?? 0) > 0);
    assert.ok((getSnesInstrumentSpec('fretless_bass').pitchScoopCents ?? 0) !== 0);
    assert.ok((getSnesInstrumentSpec('violin_solo').pitchScoopCents ?? 0) !== 0);
    assert.ok((getSnesInstrumentSpec('accordion_bandoneon').harmonicFifthMix ?? 0) > 0);
    assert.ok((getSnesInstrumentSpec('warm_pad').harmonicFifthMix ?? 0) > 0);

    // 3. Todas as 24 wavetables BRR geradas com 48 harmônicos (length 49)
    const createdWaveLengths: number[] = [];
    const fakeCtx = {
      createPeriodicWave: (real: Float32Array) => {
        createdWaveLengths.push(real.length);
        return { length: real.length };
      },
    } as unknown as AudioContext;
    const bank = new SnesWavetableBank(fakeCtx);
    const all24Waves: SnesWavetableId[] = [
      'pulse50', 'pulse25', 'pulse12', 'warmSaw', 'snesPiano', 'snesHarpsi',
      'snesOrgan', 'snesGuitar', 'snesBass', 'snesStrings', 'snesBrass',
      'snesReed', 'snesFlute', 'snesChoir', 'snesEthnic', 'metallicHat',
      'snesMarimba', 'snesAccordion', 'snesSoloViolin', 'snesCello',
      'snesTrumpet', 'snesClarinet', 'snesWarmPad', 'snesSitar',
    ];
    for (const w of all24Waves) {
      assert.ok(bank.getWave(w), `Wavetable '${w}' deve ser gerada`);
    }
    assert.equal(createdWaveLengths.length, 24);
    assert.ok(createdWaveLengths.every(l => l === 49), 'Todas as 24 wavetables devem possuir 48 harmônicos (+DC = 49)');

    // 4. Compositor MIDI: 10 raias de bateria Ch9 + round-trip preservando customProgram dos 48 timbres
    assert.equal(MARIO_PAINT_STAMPS.length, 12);
    assert.equal(COMPOSER_DRUM_LANES.length, 10, 'COMPOSER_DRUM_LANES deve expor 10 raias SPC700');
    for (const drumNote of [36, 38, 39, 42, 45, 56, 60, 67, 81, 49]) {
      assert.ok(COMPOSER_DRUM_LANES.some(l => l.midiNote === drumNote), `Raia de bateria Ch9 ${drumNote} ausente`);
    }

    const proj = createEmptyComposerProject('Teste 48 Timbres', 128, 32);
    proj.notes.push(
      { id: makeComposerNoteId(0, 64, false), step: 0, midiNote: 64, durationSteps: 2, stampId: 'yoshi', velocity: 0.9, isDrum: false, customProgram: 12 }, // Marimba
      { id: makeComposerNoteId(2, 69, false), step: 2, midiNote: 69, durationSteps: 2, stampId: 'flower', velocity: 0.88, isDrum: false, customProgram: 21 }, // Accordion
      { id: makeComposerNoteId(4, 48, false), step: 4, midiNote: 48, durationSteps: 2, stampId: 'blue_shell', velocity: 0.9, isDrum: false, customProgram: 35 }, // Fretless Bass
      { id: makeComposerNoteId(6, 67, true), step: 6, midiNote: 67, durationSteps: 1, stampId: 'bob_omb', velocity: 0.85, isDrum: true } // Agogo
    );
    const bgm = composerProjectToCustomMidiBgm(proj);
    assert.equal(bgm.notes.find(n => n.r !== 3 && n.m === 64)?.p, 12);
    assert.equal(bgm.notes.find(n => n.r !== 3 && n.m === 69)?.p, 21);
    assert.equal(bgm.notes.find(n => n.r !== 3 && n.m === 48)?.p, 35);
    assert.equal(bgm.notes.find(n => n.r === 3 && n.m === 67)?.r, 3);

    const reimported = customMidiBgmToComposerProject(bgm);
    assert.equal(reimported.notes.find(n => !n.isDrum && n.step === 0)?.customProgram, 12);
    assert.equal(reimported.notes.find(n => !n.isDrum && n.step === 2)?.customProgram, 21);
    assert.equal(reimported.notes.find(n => !n.isDrum && n.step === 4)?.customProgram, 35);
    assert.equal(reimported.notes.find(n => n.isDrum && n.step === 6)?.midiNote, 67);

    const smfBytes = exportComposerProjectToStandardMidiBytes(proj);
    const reparsedFromSmf = importStandardMidiBytesToComposerProject(smfBytes, 'timbres48.mid');
    assert.ok(reparsedFromSmf.notes.some(n => !n.isDrum && n.customProgram === 12), 'Marimba #12 deve sobreviver export/import .mid');
    assert.ok(reparsedFromSmf.notes.some(n => !n.isDrum && n.customProgram === 21), 'Acordeão #21 deve sobreviver export/import .mid');
    assert.ok(reparsedFromSmf.notes.some(n => n.isDrum && n.midiNote === 67), 'Agogô #67 deve sobreviver export/import .mid');

    // 5. SoundEngine preview + UI checks
    const snd = SoundEngine.get();
    for (const prog of [3, 12, 21, 35, 40, 56, 68, 89, 104, 116]) {
      snd.previewSingleMidiNote({ t: 0, d: 0.15, m: 64, v: 0.85, r: 0, p: prog });
    }
    for (const drum of [39, 45, 53, 67, 73, 81]) {
      snd.previewSingleMidiNote({ t: 0, d: 0.12, m: drum, v: 0.85, r: 3 });
    }

    const composerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MidiComposerModal.tsx'), 'utf8');
    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    assert.ok(composerSrc.includes('SNES_INSTRUMENT_CATALOG'), 'MidiComposerModal deve importar SNES_INSTRUMENT_CATALOG');
    assert.ok(composerSrc.includes('S-DSP (112):'), 'MidiComposerModal deve exibir seletor S-DSP (112)');
    assert.ok(settingsSrc.includes('112 instrumentais'), 'SettingsModal deve indicar os 112 instrumentais S-DSP');
  });

  await test('Tradutor Universal de Interface (gemini-4-hydrogen), Canvas 60fps e Tradutor de Voz ao Vivo (gemini-4-live-translate)', () => {
    // 1. Catálogo global ampliado (85+ idiomas), suporte RTL e idioma padrão pt-BR
    assert.equal(DEFAULT_SOURCE_LANGUAGE, 'pt-BR');
    assert.ok(SUPPORTED_LANGUAGES.length >= 80, `Esperado >= 80 idiomas globais, obtidos ${SUPPORTED_LANGUAGES.length}`);
    assert.equal(getLanguageMeta('pt-BR').nativeName, 'Português (BR)');
    assert.equal(getLanguageMeta('en').nativeName, 'English');
    assert.equal(getLanguageMeta('ja').nativeName, '日本語');
    assert.equal(getLanguageMeta('sw').nativeName, 'Kiswahili');
    assert.equal(isRtlLanguage('ar'), true);
    assert.equal(isRtlLanguage('he'), true);
    assert.equal(isRtlLanguage('fa'), true);
    assert.equal(isRtlLanguage('en'), false);
    assert.ok(getLanguageMeta('eo').code === 'eo');
    assert.ok(CORE_GAME_CANVAS_STRINGS.includes('BONUS STAGE · VIDAS & POWER-UPS'));

    // 2. Filtro de strings não traduzíveis (números, timers, SMT IDs, URLs) vs textos reais
    assert.equal(shouldSkipTranslatableText(''), true);
    assert.equal(shouldSkipTranslatableText('000400'), true);
    assert.equal(shouldSkipTranslatableText('x03'), true);
    assert.equal(shouldSkipTranslatableText('1-1'), true);
    assert.equal(shouldSkipTranslatableText('0x1A4F'), true);
    assert.equal(shouldSkipTranslatableText('SMT.B.C.FA.0846'), true);
    assert.equal(shouldSkipTranslatableText('https://example.com/map'), true);
    assert.equal(shouldSkipTranslatableText('JOGAR CLÁSSICO'), false);
    assert.equal(shouldSkipTranslatableText('Tradutor de Voz'), false);
    assert.equal(shouldSkipTranslatableText('スーパーマリオ'), false);

    // 3. Ponte síncrona de tradução no Canvas (tGame) com fila automática e retorno ao pt-BR
    const prevLang = getActiveUiLanguage();
    try {
      setActiveUiLanguage('pt-BR');
      assert.equal(tGame('CAIXA MENSAGEM'), 'CAIXA MENSAGEM');

      setActiveUiLanguage('en');
      const cache = getLanguageCache('en');
      cache.set('CAIXA MENSAGEM', 'MESSAGE BOX');
      assert.equal(tGame('  CAIXA MENSAGEM  '), '  MESSAGE BOX  ');

      const missingCanvasLabel = 'TEXTO_CANVAS_TESTE_UNICO';
      assert.equal(tGame(missingCanvasLabel), missingCanvasLabel);
      const drained = drainPendingCanvasTexts('en');
      assert.ok(drained.includes(missingCanvasLabel), 'Texto ausente no canvas deve entrar na fila de tradução');
    } finally {
      setActiveUiLanguage(prevLang);
    }

    // 4. Configuração server-side e permissões em metadata.json / package.json / server
    const metadata = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'metadata.json'), 'utf8'));
    assert.ok(Array.isArray(metadata.requestFramePermissions) && metadata.requestFramePermissions.includes('microphone'));
    assert.ok(
      Array.isArray(metadata.majorCapabilities) &&
        metadata.majorCapabilities.includes('MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API')
    );

    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
    assert.ok(pkg.dependencies['@google/genai'], '@google/genai deve estar listado em package.json');

    const geminiServerSrc = fs.readFileSync(path.resolve(process.cwd(), 'server/geminiTranslate.ts'), 'utf8');
    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    assert.ok(geminiServerSrc.includes("'gemini-4-hydrogen'"));
    assert.ok(geminiServerSrc.includes("'gemini-4-live-translate'"));
    assert.ok(geminiServerSrc.includes("apiVersion: 'v1beta'"));
    assert.ok(geminiServerSrc.includes("'audio/pcm;rate=16000'"));
    assert.ok(serverSrc.includes('/api/translate-batch'));
    assert.ok(serverSrc.includes('/api/live-translate/voices'));
    assert.ok(serverSrc.includes('/ws/live-translate'));

    // 5. Integração cliente DOM, <option>, Canvas (engine/créditos/editor), busca e idioma customizado
    const universalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/UniversalTranslator.tsx'), 'utf8');
    const liveModalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LiveTranslatorModal.tsx'), 'utf8');
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    const hudSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/RetroHUD.tsx'), 'utf8');
    const engineSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/engine.ts'), 'utf8');
    const creditsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/EndingCreditsOverlay.tsx'), 'utf8');
    const editorSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/LevelEditorModal.tsx'), 'utf8');

    assert.equal(universalSrc.includes('@google/genai'), false, 'Cliente não deve importar @google/genai diretamente');
    assert.equal(liveModalSrc.includes('@google/genai'), false, 'LiveTranslatorModal não deve importar @google/genai diretamente');
    assert.ok(universalSrc.includes('MutationObserver'));
    assert.ok(universalSrc.includes('CORE_GAME_CANVAS_STRINGS'));
    assert.ok(universalSrc.includes('drainPendingCanvasTexts'));
    assert.ok(liveModalSrc.includes('resampleFloat32To16kHz'));
    assert.ok(liveModalSrc.includes('sampleRate: 24000'));
    assert.ok(liveModalSrc.includes('/ws/live-translate'));
    assert.ok(liveModalSrc.includes('/api/live-translate/voices'));
    assert.ok(appSrc.includes('UniversalTranslatorProvider'));
    assert.ok(canvasSrc.includes('LiveTranslatorModal'));
    assert.ok(canvasSrc.includes('useUiTranslation'));
    assert.ok(settingsSrc.includes('onOpenLiveTranslator'));
    assert.ok(settingsSrc.includes('detectAndSetBrowserLanguage'));
    assert.ok(settingsSrc.includes('customLanguageInput'));
    assert.ok(settingsSrc.includes('data-no-translate="true"'));
    assert.ok(hudSrc.includes('data-no-translate="true"'));
    assert.ok(engineSrc.includes("tGame('WORLD')"));
    assert.ok(engineSrc.includes("tGame('CAIXA MENSAGEM')"));
    assert.ok(creditsSrc.includes("tGame('ELENCO DE MONSTROS')"));
    assert.ok(editorSrc.includes("tGame('MODO ESCURO (LANTERNA)')"));
  });

  await test('Central de Updates (12/12/2026): Castelo destruído/bloqueado, Gráficos HD/ULTRAHD, Tela Cheia do Cenário e Editor MIDI Pro (SMT.C.C.*)', () => {
    // 1. Registro e parsing dos 6 IDs da Central de Updates (HHMM e HHMMSS)
    const reportIds: Array<[string, string, string]> = [
      ['SMT.C.C.2204.7EA', 'Deixar editor MIDI mais poderoso', '12/12/2026, 22:09'],
      ['SMT.C.C.2120.7EA', 'Implementação de tela cheia, para apenas o cenário do jogo', '12/12/2026, 21:25'],
      ['SMT.C.C.2117.7EA', 'Implementação de aprimoramento dos gráficos para HD e ULTRAHD', '12/12/2026, 21:22'],
      ['SMT.C.C.210852.7EA', 'Impedir que o personagem entre no castelo depois de ter passado', '12/12/2026, 21:14'],
      ['SMT.C.C.2108.7EA', 'Implementação de animação do personagem destruindo o castelo depois de passar por ele', '12/12/2026, 21:13'],
      ['SMT.C.C.2107.7EA', 'Implementação de animação de entrada no jogo no modo World', '12/12/2026, 21:12'],
    ];

    assert.equal(SMT_CURRENT_UPDATE_ID, 'SMT.12.C.1631.7EA');
    assert.equal(
      formatSmtUpdateId({ day: 12, month: 12, hours: 22, minutes: 4, phrase: '7EA', style: 'central' }),
      'SMT.C.C.2204.7EA'
    );
    assert.equal(
      formatSmtUpdateId({ day: 12, month: 12, hours: 21, minutes: 8, seconds: 52, phrase: '7EA', style: 'central' }),
      'SMT.C.C.210852.7EA'
    );

    const parsedSec = parseSmtUpdateId('SMT.C.C.210852.7EA');
    assert.ok(parsedSec);
    assert.equal(parsedSec?.format, 'central');
    assert.equal(parsedSec?.day, 12);
    assert.equal(parsedSec?.month, 12);
    assert.equal(parsedSec?.formattedTime, '21:08:52');
    assert.equal(parsedSec?.phrase, '7EA');

    for (const [uid, title, registeredAt] of reportIds) {
      assert.equal(isValidSmtUpdateId(uid), true, `${uid} deve ser válido`);
      const entry = GAME_UPDATES.find(u => u.uid === uid);
      assert.ok(entry, `GAME_UPDATES deve conter ${uid}`);
      assert.equal(entry?.title, title);
      assert.equal(entry?.category, 'Sistema');
      assert.equal(entry?.statusLabel, 'Publicado');
      assert.equal(entry?.registeredAt, registeredAt);
    }

    // 2. SMT.C.C.210852.7EA: Impedir que o personagem entre no castelo depois de passar
    const beatenCastleProgress: SmwBetaProgress = {
      ...createFreshSmwProgress(),
      clearedNodeIds: ['wiki-1-overworld', 'wiki-2-caverna', 'wiki-3-agua', 'wiki-4-mansao', 'wiki-5-castelo'],
      selectedNodeId: 'wiki-5-castelo',
      storySeen: true,
    };
    assert.equal(
      isSmwNodeCompletedAndLocked('wiki-5-castelo', beatenCastleProgress, SMW_WIKIWORLD_NODES),
      true,
      'Castelo concluído deve ficar bloqueado contra reentrada'
    );
    assert.equal(
      canEnterSmwNode('wiki-5-castelo', beatenCastleProgress, SMW_WIKIWORLD_NODES),
      false,
      'canEnterSmwNode deve impedir entrada no castelo após ser derrotado'
    );
    assert.equal(
      canEnterSmwNode('wiki-1-overworld', beatenCastleProgress, SMW_WIKIWORLD_NODES),
      true,
      'Fases comuns já concluídas continuam rejogáveis'
    );
    assert.equal(
      isSmwNodeUnlocked('island2-1-entrada', beatenCastleProgress, [...SMW_WIKIWORLD_NODES, ...SMW_ISLAND2_NODES]),
      true,
      'Passar do castelo continua desbloqueando as fases posteriores'
    );

    // 3. SMT.C.C.2108.7EA: Animação do personagem destruindo o castelo no Modo World
    assert.equal(SMW_CASTLE_DESTROY_DURATION_MS, 2400);
    const dApproach = computeSmwCastleDestructionFrame(150);
    assert.equal(dApproach.phase, 'approach');
    assert.equal(dApproach.castleCollapseProgress, 0);
    assert.equal(dApproach.castleScaleY, 1);

    const dDetonate = computeSmwCastleDestructionFrame(Math.round(SMW_CASTLE_DESTROY_DURATION_MS * 0.3));
    assert.equal(dDetonate.phase, 'detonate');
    assert.ok(dDetonate.flashOpacity > 0.2);
    assert.ok(Math.abs(dDetonate.shakeX) + Math.abs(dDetonate.shakeY) > 0);
    assert.ok(dDetonate.debrisChunks.length >= 6);

    const dCrumble = computeSmwCastleDestructionFrame(Math.round(SMW_CASTLE_DESTROY_DURATION_MS * 0.58));
    assert.equal(dCrumble.phase, 'crumble');
    assert.ok(dCrumble.castleScaleY < 1);
    assert.ok(dCrumble.smokePuffs.length >= 3);

    const dDone = computeSmwCastleDestructionFrame(SMW_CASTLE_DESTROY_DURATION_MS);
    assert.equal(dDone.isComplete, true);
    assert.equal(dDone.phase, 'complete');
    assert.equal(dDone.castleCollapseProgress, 1);

    const dReduced = computeSmwCastleDestructionFrame(0, { reducedMotion: true });
    assert.equal(dReduced.isComplete, true);
    assert.equal(dReduced.castleCollapseProgress, 1);

    assert.equal(typeof SoundEngine.get().playSmwCastleDestroy, 'function');
    SoundEngine.get().playSmwCastleDestroy();

    const mapSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SmwOverworldMap.tsx'), 'utf8');
    assert.ok(mapSrc.includes('computeSmwCastleDestructionFrame'));
    assert.ok(mapSrc.includes('playSmwCastleDestroy'));
    assert.ok(mapSrc.includes('CASTELO DESTRUÍDO'));

    // 4. SMT.C.C.2117.7EA: Gráficos HD e ULTRA HD
    assert.equal(GameEngine.getGraphicsQualityScale('classic'), 1);
    assert.equal(GameEngine.getGraphicsQualityScale('hd'), 4);
    assert.equal(GameEngine.getGraphicsQualityScale('ultrahd'), 8);

    const hdEngine = createFreshEngine();
    for (const q of ['classic', 'hd', 'ultrahd'] as const) {
      hdEngine.setGraphicsQuality(q);
      assert.equal(hdEngine.graphicsQuality, q);
      const scale = GameEngine.getGraphicsQualityScale(q);
      const mockCanvas = {
        width: GameEngine.NES_WIDTH * scale,
        height: GameEngine.NES_HEIGHT * scale,
      };
      const mockCtx = {
        canvas: mockCanvas,
        imageSmoothingEnabled: true,
        fillStyle: '#000',
        strokeStyle: '#000',
        font: '8px monospace',
        textAlign: 'left',
        lineWidth: 1,
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
        save() {},
        restore() {},
        setTransform() {},
        translate() {},
        scale() {},
        rotate() {},
        fillRect() {},
        clearRect() {},
        strokeRect() {},
        fillText() {},
        measureText: (txt: string) => ({ width: txt.length * 6 }),
        drawImage() {},
        beginPath() {},
        rect() {},
        arc() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
        stroke() {},
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }),
      } as unknown as CanvasRenderingContext2D;
      hdEngine.render(mockCtx);
    }

    const canvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    assert.ok(canvasSrc.includes('graphicsBackingScale'));
    assert.ok(canvasSrc.includes('handleSelectGraphicsQuality'));
    assert.ok(settingsSrc.includes('ULTRA HD (2048×1920'));

    // 5. SMT.C.C.2120.7EA: Tela cheia exclusiva do cenário do jogo
    assert.ok(canvasSrc.includes('stageContainerRef'));
    assert.ok(canvasSrc.includes('{!isFullscreen && (\n        <RetroHUD'));
    assert.ok(canvasSrc.includes('Sair Tela Cheia'));
    assert.ok(settingsSrc.includes('Tela Cheia (Apenas Cenário do Jogo)'));

    // 6. SMT.C.C.2204.7EA: Editor MIDI mais poderoso
    const composerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MidiComposerModal.tsx'), 'utf8');
    for (const token of [
      'handleUndo',
      'handleRedo',
      'CHORD_INTERVALS',
      'SCALE_PITCH_CLASSES',
      'getNoteMixerChannel',
      'handleDuplicateActiveMeasure',
      'handleCopyActiveMeasure',
      'handlePasteActiveMeasure',
      'handleStampDrumGroove',
      'handleHumanizeVelocities',
      'metronomeEnabled',
      'setCellW',
    ]) {
      assert.ok(composerSrc.includes(token), `MidiComposerModal deve implementar ${token}`);
    }
  });

  await test('Sintetizador MIDI Ultra S-DSP+: 64 timbres, 32 wavetables 48h, 4 Perfis DSP, Early Reflections, 192 vozes e envelopes contínuos CC/Portamento', () => {
    // 1. Cobertura exata dos 16 novos instrumentais e suas wavetables/articulações
    const new16Checks: Array<[number, 0 | 1 | 2, SnesInstrumentPreset]> = [
      [1, 2, 'bright_acoustic_piano'],
      [9, 0, 'celesta_glockenspiel'],
      [18, 2, 'rock_organ'],
      [22, 0, 'harmonica_blues'],
      [29, 0, 'distortion_guitar'],
      [34, 1, 'picked_bass'],
      [39, 1, 'synth_bass_acid'],
      [44, 2, 'tremolo_strings'],
      [54, 2, 'synth_choir_vox'],
      [57, 0, 'trombone_slide'],
      [60, 0, 'french_horn'],
      [70, 1, 'bassoon_double_reed'],
      [72, 0, 'piccolo_high'],
      [86, 0, 'supersaw_fifth_lead'],
      [90, 2, 'polysynth_sweep'],
      [108, 0, 'kalimba_thumb_piano'],
    ];
    for (const [program, role, expected] of new16Checks) {
      assert.equal(classifySnesInstrument(program, role), expected);
      assert.equal(getSnesInstrumentCatalogEntry(program, role).preset, expected);
    }
    assert.ok((getSnesInstrumentSpec('rock_organ').tremoloRateHz ?? 0) > 4);
    assert.ok((getSnesInstrumentSpec('tremolo_strings').tremoloDepth ?? 0) > 0.2);

    // 2. Todas as 32 wavetables com 48 harmônicos (+DC = 49)
    const createdWaveLengths: number[] = [];
    const fakeWaveCtx = {
      createPeriodicWave: (real: Float32Array) => {
        createdWaveLengths.push(real.length);
        return { length: real.length };
      },
    } as unknown as AudioContext;
    const bank32 = new SnesWavetableBank(fakeWaveCtx);
    const all32Waves: SnesWavetableId[] = [
      'pulse50', 'pulse25', 'pulse12', 'warmSaw', 'snesPiano', 'snesHarpsi',
      'snesOrgan', 'snesGuitar', 'snesBass', 'snesStrings', 'snesBrass',
      'snesReed', 'snesFlute', 'snesChoir', 'snesEthnic', 'metallicHat',
      'snesMarimba', 'snesAccordion', 'snesSoloViolin', 'snesCello',
      'snesTrumpet', 'snesClarinet', 'snesWarmPad', 'snesSitar',
      'snesBrightPiano', 'snesPipeOrgan', 'snesDistGuitar', 'snesTrombone',
      'snesFrenchHorn', 'snesAcidBass', 'snesSupersaw', 'snesKalimba',
    ];
    for (const waveId of all32Waves) {
      assert.ok(bank32.getWave(waveId), `Wavetable '${waveId}' deve ser gerada`);
    }
    assert.equal(createdWaveLengths.length, 32);
    assert.ok(createdWaveLengths.every(len => len === 49), 'Todas as 32 wavetables devem ter 48 harmônicos (+DC = 49)');

    // 3. Perfis de Masterização DSP (4 modos) e status de 64 instrumentais + 192 vozes
    const snd = SoundEngine.get();
    const prevProfile = snd.getSnesSynthProfile();
    const profiles: SnesSynthProfile[] = ['studio_hd', 'snes_classic', 'arcade_fm', 'symphonic_ultra'];
    for (const profile of profiles) {
      snd.setSnesSynthProfile(profile);
      assert.equal(snd.getSnesSynthProfile(), profile);
      assert.equal(snd.getStatus().snesSynthProfile, profile);
    }
    assert.equal(snd.getStatus().snesInstrumentCount, 112);
    assert.equal((SoundEngine as any).MAX_ACTIVE_MUSIC_VOICES, 512);

    // Verifica criação do SnesDspBus com 3-tap Early Reflections e troca de perfil
    const createdNodesCount = { delays: 0, filters: 0, gains: 0 };
    const makeParam = (init = 0) => ({
      value: init,
      setValueAtTime() {},
      setTargetAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      cancelScheduledValues() {},
    });
    const fakeDspCtx = {
      currentTime: 0,
      createGain: () => {
        createdNodesCount.gains++;
        return { gain: makeParam(1), connect() {}, disconnect() {} };
      },
      createBiquadFilter: () => {
        createdNodesCount.filters++;
        return { type: 'lowpass', frequency: makeParam(1000), gain: makeParam(0), Q: makeParam(1), connect() {}, disconnect() {} };
      },
      createDelay: () => {
        createdNodesCount.delays++;
        return { delayTime: makeParam(0.1), connect() {}, disconnect() {} };
      },
      createChannelMerger: () => ({ connect() {}, disconnect() {} }),
      createChannelSplitter: () => ({ connect() {}, disconnect() {} }),
      createWaveShaper: () => ({ curve: null, oversample: 'none', connect() {}, disconnect() {} }),
      createOscillator: () => ({ type: 'sine', frequency: makeParam(1), connect() {}, start() {}, stop() {}, disconnect() {} }),
    } as unknown as AudioContext;
    const dspOut = fakeDspCtx.createGain();
    const dspBus = buildSnesDspBus(fakeDspCtx, dspOut, 'classic', 'studio_hd');
    assert.ok(dspBus, 'buildSnesDspBus deve retornar instância válida');
    assert.ok(createdNodesCount.delays >= 7, 'SnesDspBus deve instanciar Echo + Chorus + Early Reflections (7+ delays)');
    for (const p of profiles) {
      dspBus.setSynthProfile(p);
      assert.equal(dspBus.getSynthProfile(), p);
    }

    // 4. Parser SMF expressivo: Portamento (CC 5 / CC 65), Celeste/Detune (CC 94) e envelopes contínuos (bendEnd / brightEnd / modEnd)
    const vlq = (n: number): number[] => {
      let val = n >>> 0;
      const bytes = [val & 0x7f];
      while ((val >>= 7) > 0) bytes.unshift((val & 0x7f) | 0x80);
      return bytes;
    };
    const trackEvents: number[] = [
      ...vlq(0), 0xc0, 57, // Program 57 Trombone
      ...vlq(0), 0xb0, 101, 0, // RPN MSB 0
      ...vlq(0), 0xb0, 100, 0, // RPN LSB 0
      ...vlq(0), 0xb0, 6, 12, // Bend range +/-12 semitones
      ...vlq(0), 0xb0, 94, 96, // CC 94 Celeste -> envia chorus
      ...vlq(0), 0x90, 60, 100, // Note 1: C4
      ...vlq(120), 0x80, 60, 0, // NoteOff C4
      ...vlq(10), 0xb0, 65, 127, // Portamento ON
      ...vlq(0), 0xb0, 5, 45, // Portamento time ~45ms
      ...vlq(0), 0xb0, 74, 48, // Bright start (~ -0.25)
      ...vlq(0), 0xe0, 0x00, 0x40, // Pitch bend center (0)
      ...vlq(0), 0x90, 67, 108, // Note 2: G4 (glideFrom ≈ -7 semitons)
      ...vlq(240), 0xe0, 0x00, 0x60, // Pitch bend sweep up (~ +6 semitones)
      ...vlq(0), 0xb0, 74, 118, // Cutoff sweep up (~ +0.86)
      ...vlq(0), 0xb0, 1, 90, // Mod wheel swell (~ 0.71)
      ...vlq(240), 0x80, 67, 0, // NoteOff G4
      ...vlq(0), 0xff, 0x2f, 0x00,
    ];
    const smfBuf = new Uint8Array(14 + 8 + trackEvents.length);
    smfBuf.set([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xe0], 0); // 480 TPQ
    smfBuf.set([0x4d, 0x54, 0x72, 0x6b], 14);
    const tlen = trackEvents.length;
    smfBuf[18] = (tlen >>> 24) & 0xff;
    smfBuf[19] = (tlen >>> 16) & 0xff;
    smfBuf[20] = (tlen >>> 8) & 0xff;
    smfBuf[21] = tlen & 0xff;
    smfBuf.set(trackEvents, 22);

    const parsedExpressive = parseMidiFileToCustomBgm(smfBuf, 'expressivo.mid');
    assert.equal(parsedExpressive.notes.length, 2);
    const noteG4 = parsedExpressive.notes[1];
    assert.ok((noteG4.chorus ?? 0) >= 0.45, 'CC 94 Celeste deve enriquecer o envio de chorus');
    assert.ok((noteG4.glideFrom ?? 0) <= -6, 'Portamento CC 5/65 deve capturar glideFrom da nota anterior');
    assert.ok((noteG4.glideSec ?? 0) > 0.02, 'Portamento CC 5/65 deve capturar glideSec');
    assert.ok((noteG4.bendEnd ?? 0) > 5, 'Pitch bend em meio de nota deve popular bendEnd');
    assert.ok((noteG4.brightEnd ?? 0) > (noteG4.bright ?? 0) + 0.5, 'CC 74 em meio de nota deve popular brightEnd');
    assert.ok((noteG4.modEnd ?? 0) > 0.5, 'CC 1 em meio de nota deve popular modEnd');

    // Round-trip via compileCustomMidiBgmToStandardMidiBytes + sanitizeCustomMidiBgm
    const sanitizedExpressive = sanitizeCustomMidiBgm(parsedExpressive);
    assert.ok(sanitizedExpressive);
    assert.ok((sanitizedExpressive.notes[1].glideFrom ?? 0) <= -6);
    assert.ok((sanitizedExpressive.notes[1].bendEnd ?? 0) > 5);
    const recompiledBytes = compileCustomMidiBgmToStandardMidiBytes(sanitizedExpressive);
    const reparsedExpressive = parseMidiFileToCustomBgm(recompiledBytes, 'roundtrip_expressivo.mid');
    assert.ok((reparsedExpressive.notes[1].bendEnd ?? 0) > 4.5, 'bendEnd deve sobreviver round-trip binário .mid');

    // 5. Preview sonoro dos 16 novos presets + controles de UI
    for (const [program, role] of new16Checks) {
      snd.previewSingleMidiNote({ t: 0, d: 0.14, m: 64, v: 0.85, r: role, p: program, bendEnd: 2, brightEnd: 0.5 });
    }
    snd.setSnesSynthProfile(prevProfile);

    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    const composerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MidiComposerModal.tsx'), 'utf8');
    assert.ok(settingsSrc.includes('112 instrumentais · 64 wavetables 512h · 512 vozes'), 'SettingsModal deve exibir novas specs S-DSP');
    assert.ok(settingsSrc.includes('Perfil de Masterização S-DSP'), 'SettingsModal deve exibir seletor de perfis DSP');
    assert.ok(composerSrc.includes('S-DSP (112):'), 'MidiComposerModal deve exibir seletor S-DSP (112)');
    assert.ok(composerSrc.includes('Perfil de Masterização S-DSP no Compositor'), 'MidiComposerModal deve exibir seletor de perfil DSP');
  });

  await test('Sintetizador MIDI Workstation 32-Bit Float Ultra: 80 timbres, 40 wavetables de 128 harmônicos, saturador 4x, brickwall limiter e 256 vozes', () => {
    // 1. Cobertura dos 16 novos timbres da expansão 32-bit
    const new32Bit16Checks: Array<[number, 0 | 1 | 2, SnesInstrumentPreset]> = [
      [5, 0, 'rhodes_tine_ep'],
      [7, 0, 'clavinet_funk'],
      [13, 0, 'xylophone_bright'],
      [15, 0, 'dulcimer_santoor'],
      [17, 2, 'percussive_organ'],
      [20, 2, 'cathedral_pipe_organ'],
      [26, 2, 'jazz_guitar_hollow'],
      [43, 1, 'contrabass_arco'],
      [50, 2, 'synth_strings_warm'],
      [53, 2, 'voice_ooh_pad'],
      [65, 0, 'alto_sax_smooth'],
      [69, 0, 'english_horn_cor'],
      [79, 0, 'ocarina_celestial'],
      [84, 0, 'chiffer_lead_32bit'],
      [92, 2, 'bowed_glass_pad'],
      [117, 1, 'melodic_tom_concert'],
    ];
    for (const [program, role, expected] of new32Bit16Checks) {
      assert.equal(classifySnesInstrument(program, role), expected, `GM ${program} deve classificar para ${expected}`);
      assert.equal(getSnesInstrumentCatalogEntry(program, role).preset, expected);
    }
    assert.equal(SNES_INSTRUMENT_CATALOG.length, 112);

    // 2. Todas as 40 wavetables em resolução padrão (48h -> 49) e Workstation 32-Bit (128h -> 129)
    const all40Waves: SnesWavetableId[] = [
      'pulse50', 'pulse25', 'pulse12', 'warmSaw', 'snesPiano', 'snesHarpsi',
      'snesOrgan', 'snesGuitar', 'snesBass', 'snesStrings', 'snesBrass',
      'snesReed', 'snesFlute', 'snesChoir', 'snesEthnic', 'metallicHat',
      'snesMarimba', 'snesAccordion', 'snesSoloViolin', 'snesCello',
      'snesTrumpet', 'snesClarinet', 'snesWarmPad', 'snesSitar',
      'snesBrightPiano', 'snesPipeOrgan', 'snesDistGuitar', 'snesTrombone',
      'snesFrenchHorn', 'snesAcidBass', 'snesSupersaw', 'snesKalimba',
      'snesClavinet', 'snesPercOrgan', 'snesJazzGuitar', 'snesContrabass',
      'snesSynthStrings', 'snesAltoSax', 'snesBowedGlass', 'snesLeadWire',
    ];
    const lengths48: number[] = [];
    const fakeWaveCtx48 = {
      createPeriodicWave: (real: Float32Array) => {
        lengths48.push(real.length);
        return { length: real.length };
      },
    } as unknown as AudioContext;
    const bank40Std = new SnesWavetableBank(fakeWaveCtx48);
    assert.equal(bank40Std.getHarmonicCount(), 48);
    for (const waveId of all40Waves) {
      assert.ok(bank40Std.getWave(waveId), `Wavetable 48h '${waveId}' deve existir`);
    }
    assert.equal(lengths48.length, 40);
    assert.ok(lengths48.every(l => l === 49), 'Todas as 40 wavetables 48h devem ter length 49');

    const lengths128: number[] = [];
    const fakeWaveCtx128 = {
      createPeriodicWave: (real: Float32Array) => {
        lengths128.push(real.length);
        return { length: real.length };
      },
    } as unknown as AudioContext;
    const bank40Ultra32 = new SnesWavetableBank(fakeWaveCtx128, 128);
    assert.equal(bank40Ultra32.getHarmonicCount(), 128);
    for (const waveId of all40Waves) {
      assert.ok(bank40Ultra32.getWave(waveId), `Wavetable 32-bit 128h '${waveId}' deve existir`);
    }
    assert.equal(lengths128.length, 40);
    assert.ok(lengths128.every(l => l === 129), 'Todas as 40 wavetables 32-bit devem ter 128 harmônicos (+DC = 129)');

    // 3. Curva de saturação 32-bit de 2048 pontos + Bus S-DSP 'workstation_32bit' com 4x oversample, brickwall limiter e 4-tap ER
    const clipCurve2048 = createSnesSoftClipCurve(2048, 1.32);
    assert.equal(clipCurve2048.length, 2048);
    assert.ok(clipCurve2048[0] < 0 && clipCurve2048[2047] > 0);

    const dspNodes = { delays: 0, filters: 0, compressors: 0, shapers: [] as Array<{ oversample: string; curveLen: number }> };
    const makeParam32 = (init = 0) => ({
      value: init,
      setValueAtTime() {},
      setTargetAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      cancelScheduledValues() {},
    });
    const fake32Ctx = {
      currentTime: 0,
      createGain: () => ({ gain: makeParam32(1), connect() {}, disconnect() {} }),
      createBiquadFilter: () => {
        dspNodes.filters++;
        return { type: 'lowpass', frequency: makeParam32(1000), gain: makeParam32(0), Q: makeParam32(1), connect() {}, disconnect() {} };
      },
      createDelay: () => {
        dspNodes.delays++;
        return { delayTime: makeParam32(0.1), connect() {}, disconnect() {} };
      },
      createDynamicsCompressor: () => {
        dspNodes.compressors++;
        return {
          threshold: makeParam32(-12),
          knee: makeParam32(6),
          ratio: makeParam32(4),
          attack: makeParam32(0.005),
          release: makeParam32(0.15),
          connect() {},
          disconnect() {},
        };
      },
      createChannelMerger: () => ({ connect() {}, disconnect() {} }),
      createChannelSplitter: () => ({ connect() {}, disconnect() {} }),
      createWaveShaper: () => {
        const node = {
          curve: null as Float32Array | null,
          oversample: 'none',
          connect() {},
          disconnect() {},
          get curveLen() {
            return node.curve ? node.curve.length : 0;
          },
        };
        dspNodes.shapers.push(node as unknown as { oversample: string; curveLen: number });
        return node;
      },
      createOscillator: () => ({ type: 'sine', frequency: makeParam32(1), connect() {}, start() {}, stop() {}, disconnect() {} }),
    } as unknown as AudioContext;

    const bus32 = buildSnesDspBus(fake32Ctx, fake32Ctx.createGain(), 'classic', 'workstation_32bit');
    assert.ok(bus32, 'buildSnesDspBus deve construir cadeia 32-bit com sucesso');
    assert.equal(bus32.getSynthProfile(), 'workstation_32bit');
    assert.ok(dspNodes.delays >= 8, 'Deve criar 4-tap Early Reflections + 2 chorus + 2 echo delays (8+ delays)');
    assert.ok(dspNodes.compressors >= 2, 'Deve incluir bus compressor + brickwall safety limiter');
    assert.ok(dspNodes.shapers.some(s => s.oversample === '4x'), 'WaveShaper saturator deve operar em oversampling 4x');

    const profiles5: SnesSynthProfile[] = ['workstation_32bit', 'studio_hd', 'snes_classic', 'arcade_fm', 'symphonic_ultra'];
    for (const p of profiles5) {
      bus32.setSynthProfile(p);
      assert.equal(bus32.getSynthProfile(), p);
    }

    // 4. SoundEngine 32-bit status (256 vozes, 32-bit, 128 harmônicos), preview dos 16 novos timbres e UI
    const snd = SoundEngine.get();
    const prevProfile = snd.getSnesSynthProfile();
    for (const p of profiles5) {
      snd.setSnesSynthProfile(p);
      assert.equal(snd.getStatus().snesSynthProfile, p);
    }
    const status = snd.getStatus();
    assert.equal(status.snesInstrumentCount, 112);
    assert.equal(status.snesMaxPolyphony, 512);
    assert.equal(status.snesBitDepth, 128);
    assert.equal(status.snesHarmonicResolution, 512);

    snd.setSnesSynthProfile('workstation_32bit');
    for (const [program, role] of new32Bit16Checks) {
      snd.previewSingleMidiNote({ t: 0, d: 0.14, m: role === 1 ? 45 : 67, v: 0.9, r: role, p: program });
    }
    snd.previewSingleMidiNote({ t: 0, d: 0.12, m: 36, v: 0.92, r: 3 });
    snd.setSnesSynthProfile(prevProfile);

    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    const composerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MidiComposerModal.tsx'), 'utf8');
    assert.ok(settingsSrc.includes('32-BIT ULTRA'), 'SettingsModal deve expor botão 32-BIT ULTRA');
    assert.ok(settingsSrc.includes('workstation_32bit'), 'SettingsModal deve suportar perfil workstation_32bit');
    assert.ok(settingsSrc.includes('Motor 128-Bit Quad + Full HD · 112 instrumentais · 64 wavetables 512h · 512 vozes · 7 Perfis DSP'));
    assert.ok(composerSrc.includes('32-Bit Float Ultra'), 'MidiComposerModal deve expor opção 32-Bit Float Ultra');
    assert.ok(composerSrc.includes('S-DSP (112):'), 'MidiComposerModal deve exibir seletor S-DSP (112)');
  });

  await test('Sintetizador 64-Bit Double Precision Ultra e Masterização de Mídia/SFX: 96 timbres, 48 wavetables 256h, bus SFX 4x, 6 Perfis DSP e 384 vozes', () => {
    // 1. Cobertura dos 16 novos timbres da expansão 64-bit sem colisões
    const new64Bit16Checks: Array<[number, 0 | 1 | 2, SnesInstrumentPreset]> = [
      [2, 2, 'electric_grand_cp80'],
      [8, 0, 'celesta_pure_64bit'],
      [16, 0, 'hammond_b3_jazz'],
      [23, 0, 'tango_bandoneon'],
      [31, 2, 'guitar_harmonics_64bit'],
      [37, 1, 'slap_bass_synth_64bit'],
      [41, 2, 'viola_chamber'],
      [49, 2, 'slow_strings_cinema'],
      [51, 2, 'synth_strings_analog'],
      [59, 0, 'muted_trumpet_jazz'],
      [63, 2, 'analog_brass_64bit'],
      [64, 0, 'soprano_sax_expressive'],
      [71, 0, 'clarinet_wood_64bit'],
      [85, 0, 'voice_lead_solo'],
      [95, 2, 'sweep_pad_64bit'],
      [107, 0, 'koto_japanese_64bit'],
    ];
    for (const [program, role, expected] of new64Bit16Checks) {
      assert.equal(classifySnesInstrument(program, role), expected, `GM ${program} deve classificar para ${expected}`);
      assert.equal(getSnesInstrumentCatalogEntry(program, role).preset, expected);
    }
    assert.equal(SNES_INSTRUMENT_CATALOG.length, 112);
    assert.equal(new Set(SNES_INSTRUMENT_CATALOG.map(e => e.preset)).size, 112);

    // 2. Todas as 48 wavetables em resolução 48h (49), 128h (129) e 64-bit Ultra 256h (257)
    const all48Waves: SnesWavetableId[] = [
      'pulse50', 'pulse25', 'pulse12', 'warmSaw', 'snesPiano', 'snesHarpsi',
      'snesOrgan', 'snesGuitar', 'snesBass', 'snesStrings', 'snesBrass',
      'snesReed', 'snesFlute', 'snesChoir', 'snesEthnic', 'metallicHat',
      'snesMarimba', 'snesAccordion', 'snesSoloViolin', 'snesCello',
      'snesTrumpet', 'snesClarinet', 'snesWarmPad', 'snesSitar',
      'snesBrightPiano', 'snesPipeOrgan', 'snesDistGuitar', 'snesTrombone',
      'snesFrenchHorn', 'snesAcidBass', 'snesSupersaw', 'snesKalimba',
      'snesClavinet', 'snesPercOrgan', 'snesJazzGuitar', 'snesContrabass',
      'snesSynthStrings', 'snesAltoSax', 'snesBowedGlass', 'snesLeadWire',
      'snesCp80', 'snesHammondB3', 'snesSlapSynth', 'snesChamberViola',
      'snesMutedTrumpet', 'snesSopranoSax', 'snesVoiceLead', 'snesKoto',
    ];

    const runBankTest = (harmonics?: 48 | 128 | 256) => {
      const lens: number[] = [];
      const ctxMock = {
        createPeriodicWave: (real: Float32Array) => {
          lens.push(real.length);
          return { length: real.length };
        },
      } as unknown as AudioContext;
      const bank = harmonics ? new SnesWavetableBank(ctxMock, harmonics) : new SnesWavetableBank(ctxMock);
      const expectedHarmonics = harmonics ?? 48;
      assert.equal(bank.getHarmonicCount(), expectedHarmonics);
      for (const w of all48Waves) {
        assert.ok(bank.getWave(w), `Wavetable ${expectedHarmonics}h '${w}' deve existir`);
      }
      assert.equal(lens.length, 48);
      assert.ok(lens.every(l => l === expectedHarmonics + 1), `Todas as 48 wavetables ${expectedHarmonics}h devem ter length ${expectedHarmonics + 1}`);
    };
    runBankTest();
    runBankTest(128);
    runBankTest(256);

    // 3. Curva Float64 4096 pts + Bus S-DSP 'workstation_64bit' (6-tap ER, 4x oversample, brickwall limiter) + Bus SFX Mídia
    const clip4096 = createSnesSoftClipCurve(4096, 1.26);
    assert.equal(clip4096.length, 4096);
    assert.ok(clip4096[0] < 0 && clip4096[4095] > 0);

    const makeParam64 = (init = 0) => ({
      value: init,
      setValueAtTime() {},
      setTargetAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      cancelScheduledValues() {},
    });
    const dspStats = { delays: 0, filters: 0, compressors: 0, shapers: [] as Array<{ oversample: string; len: number }> };
    const sfxStats = { delays: 0, filters: 0, compressors: 0, shapers: [] as Array<{ oversample: string; len: number }> };
    const makeFake64Ctx = (stats: typeof dspStats) => ({
      currentTime: 0,
      createGain: () => ({ gain: makeParam64(1), connect() {}, disconnect() {} }),
      createBiquadFilter: () => {
        stats.filters++;
        return { type: 'lowpass', frequency: makeParam64(1000), gain: makeParam64(0), Q: makeParam64(1), connect() {}, disconnect() {} };
      },
      createDelay: () => {
        stats.delays++;
        return { delayTime: makeParam64(0.1), connect() {}, disconnect() {} };
      },
      createDynamicsCompressor: () => {
        stats.compressors++;
        return {
          threshold: makeParam64(-12),
          knee: makeParam64(6),
          ratio: makeParam64(4),
          attack: makeParam64(0.005),
          release: makeParam64(0.15),
          connect() {},
          disconnect() {},
        };
      },
      createChannelMerger: () => ({ connect() {}, disconnect() {} }),
      createChannelSplitter: () => ({ connect() {}, disconnect() {} }),
      createWaveShaper: () => {
        const node = {
          curve: null as Float32Array | null,
          oversample: 'none',
          connect() {},
          disconnect() {},
        };
        const entry = { oversample: 'none', len: 0 };
        stats.shapers.push(entry);
        return new Proxy(node, {
          set(target, prop, val) {
            (target as any)[prop] = val;
            if (prop === 'oversample') entry.oversample = String(val);
            if (prop === 'curve' && val) entry.len = val.length;
            return true;
          },
        });
      },
      createOscillator: () => ({ type: 'sine', frequency: makeParam64(1), connect() {}, start() {}, stop() {}, disconnect() {} }),
    }) as unknown as AudioContext;

    const fakeDspCtx = makeFake64Ctx(dspStats);
    const bus64 = buildSnesDspBus(fakeDspCtx, fakeDspCtx.createGain(), 'classic', 'workstation_64bit');
    assert.ok(bus64, 'buildSnesDspBus deve construir cadeia 64-bit com sucesso');
    assert.equal(bus64.getSynthProfile(), 'workstation_64bit');
    assert.ok(dspStats.delays >= 12, 'Deve criar 8-tap Early Reflections + 2 chorus + 2 echo delays (12+ delays)');
    assert.ok(dspStats.compressors >= 2, 'Deve incluir compressor de bus + brickwall safety limiter');
    assert.ok(dspStats.shapers.some(s => s.oversample === '4x' && s.len === 4096), 'Saturador MIDI workstation_64bit deve operar com curva 4096 pts em oversample 4x');

    const profiles6: SnesSynthProfile[] = ['workstation_64bit', 'workstation_32bit', 'studio_hd', 'snes_classic', 'arcade_fm', 'symphonic_ultra'];
    for (const p of profiles6) {
      bus64.setSynthProfile(p);
      assert.equal(bus64.getSynthProfile(), p);
    }

    const fakeSfxCtx = makeFake64Ctx(sfxStats);
    const sfxBus = buildSnesSfxMasterBus(fakeSfxCtx, fakeSfxCtx.createGain());
    assert.ok(sfxBus, 'buildSnesSfxMasterBus deve construir bus de masterização de mídia/SFX');
    assert.ok(sfxStats.filters >= 4, 'Bus SFX deve incluir HPF, Punch, Clarity e Air Sparkle (4+ filtros)');
    assert.ok(sfxStats.compressors >= 1, 'Bus SFX deve incluir brickwall limiter');
    assert.ok(sfxStats.delays >= 2, 'Bus SFX deve incluir espacialização Haas estéreo (2+ delays)');
    assert.ok(sfxStats.shapers.some(s => s.oversample === '4x' && s.len === 8192), 'Bus SFX deve usar clipper 8192 pts em 4x oversample');
    sfxBus.setStereoDepth(false);
    sfxBus.setStereoDepth(true);

    // 4. SoundEngine 64-bit status, 16 novos timbres, SFX enriquecidos e UI
    const snd = SoundEngine.get();
    const prevProfile = snd.getSnesSynthProfile();
    for (const p of profiles6) {
      snd.setSnesSynthProfile(p);
      assert.equal(snd.getStatus().snesSynthProfile, p);
    }
    const status64 = snd.getStatus();
    assert.equal(status64.snesInstrumentCount, 112);
    assert.equal(status64.snesMaxPolyphony, 512);
    assert.equal(status64.snesBitDepth, 128);
    assert.equal(status64.snesHarmonicResolution, 512);

    snd.setSnesSynthProfile('workstation_64bit');
    for (const [program, role] of new64Bit16Checks) {
      snd.previewSingleMidiNote({ t: 0, d: 0.14, m: role === 1 ? 45 : 67, v: 0.9, r: role, p: program });
    }
    snd.playJumpSmall();
    snd.playCoin();
    snd.playPowerUpAppear();
    snd.playPowerUpEat();
    snd.play1Up();
    snd.playStageClear();
    snd.setSnesSynthProfile(prevProfile);

    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    const composerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MidiComposerModal.tsx'), 'utf8');
    assert.ok(settingsSrc.includes('64-BIT ULTRA'), 'SettingsModal deve expor botão 64-BIT ULTRA');
    assert.ok(settingsSrc.includes('workstation_64bit'), 'SettingsModal deve suportar perfil workstation_64bit');
    assert.ok(settingsSrc.includes('Motor 128-Bit Quad + Full HD · 112 instrumentais · 64 wavetables 512h · 512 vozes · 7 Perfis DSP'));
    assert.ok(composerSrc.includes('64-Bit Double Ultra'), 'MidiComposerModal deve expor opção 64-Bit Double Ultra');
    assert.ok(composerSrc.includes('S-DSP (112):'), 'MidiComposerModal deve exibir seletor S-DSP (112)');
  });

  await test('Arquivos MIDI padrão de Finalização, Chave, Perca de Vida, Game Over e Vida Extra (.mid) + Sound Test e fallback', () => {
    const midiDir = path.resolve(process.cwd(), 'src/game/midiLevels');
    const jingleFiles: Array<[typeof REPO_MIDI_JINGLES[number], string]> = [
      ['stage_clear', 'stage_clear.mid'],
      ['keyhole_clear', 'keyhole_clear.mid'],
      ['death', 'death.mid'],
      ['game_over', 'game_over.mid'],
      ['1up', '1up.mid'],
    ];

    try {
      setRepositoryMidiDisabledForTest(false);
      const loadedJingles = listLoadedRepositoryMidiJingles();
      assert.equal(loadedJingles.length, 5, 'Devem estar carregados os 5 jingles MIDI');

      for (const [id, filename] of jingleFiles) {
        const fullPath = path.join(midiDir, filename);
        assert.ok(fs.existsSync(fullPath), `Arquivo MIDI ausente em midiLevels: ${filename}`);
        const rawBytes = fs.readFileSync(fullPath);
        assert.equal(rawBytes.subarray(0, 4).toString('ascii'), 'MThd', `${filename} deve iniciar com header SMF MThd`);

        const parsedDirect = parseMidiFileRichBgm(rawBytes, filename);
        assert.ok(parsedDirect.notes.length >= 12, `${filename} deve ter arranjo multi-timbral`);
        assert.ok(parsedDirect.durationSec >= 0.5, `${filename} deve ter duração >= 0.5s`);
        assert.ok(parsedDirect.notes.some(n => n.r === 3), `${filename} deve incluir percussão Canal 9`);
        assert.ok(parsedDirect.notes.some(n => typeof n.p === 'number' && n.p > 0), `${filename} deve incluir Program Change`);

        assert.ok(loadedJingles.includes(id), `listLoadedRepositoryMidiJingles deve incluir '${id}'`);
        const repoJingle = getRepositoryDefaultMidiJingle(id);
        assert.ok(repoJingle && repoJingle.notes.length === parsedDirect.notes.length);
        const rawRepoBytes = getRepositoryMidiJingleRawBytes(id);
        assert.ok(rawRepoBytes && rawRepoBytes.byteLength === rawBytes.byteLength);
      }

      // Sound Test catalog identifica todas as 4 fanfarras com metadados .MID
      const catalogWithMidi = getSoundTestCatalog();
      for (const jId of ['jingle_stage_clear', 'jingle_keyhole_clear', 'jingle_death', 'jingle_game_over'] as const) {
        const item = catalogWithMidi.find(i => i.entry.kind === 'jingle' && i.entry.jingleId === jId);
        assert.equal(item?.source, 'midi', `${jId} deve aparecer como fonte .MID no Sound Test`);
        assert.ok((item?.noteCount ?? 0) >= 20 && (item?.bpm ?? 0) > 0, `${jId} deve expor BPM e notas`);
      }

      // SoundEngine toca play1Up preservando música ativa, e playStageClear / playKeyholeClear / playDeath / playGameOver sem falhas
      const snd = SoundEngine.get();
      snd.playMusic('overworld');
      assert.equal(snd.getStatus().currentTrack, 'overworld');
      snd.play1Up();
      assert.equal(snd.getStatus().currentTrack, 'overworld', 'play1Up MIDI não deve interromper a BGM atual');
      snd.playStageClear();
      assert.equal(snd.getStatus().currentTrack, 'none', 'playStageClear deve interromper BGM antes da fanfarra');
      snd.playKeyholeClear();
      assert.equal(snd.getStatus().currentTrack, 'none', 'playKeyholeClear deve interromper BGM antes da fanfarra da chave');
      snd.playDeath();
      assert.equal(snd.getStatus().currentTrack, 'none', 'playDeath deve interromper BGM antes do tema de perda de vida');
      snd.playGameOver();
      assert.equal(snd.getStatus().currentTrack, 'none', 'playGameOver deve interromper BGM antes do tema');

      // Simulação de ausência/desativação -> fallback limpo para jingle sintetizado e catálogo 'jingle'
      setRepositoryMidiDisabledForTest(true);
      assert.equal(listLoadedRepositoryMidiJingles().length, 0);
      for (const [id] of jingleFiles) {
        assert.equal(getRepositoryDefaultMidiJingle(id), null);
      }
      const catalogFallback = getSoundTestCatalog();
      for (const jId of ['jingle_stage_clear', 'jingle_keyhole_clear', 'jingle_death', 'jingle_game_over'] as const) {
        assert.equal(
          catalogFallback.find(i => i.entry.kind === 'jingle' && i.entry.jingleId === jId)?.source,
          'jingle'
        );
      }
      snd.play1Up();
      snd.playStageClear();
      snd.playKeyholeClear();
      snd.playDeath();
      snd.playGameOver();
      assert.equal(snd.getStatus().lastPlayedMidiJingle, null);
    } finally {
      setRepositoryMidiDisabledForTest(false);
      SoundEngine.get().stopMusic();
    }
  });

  await test('Controles mobile ergonômicos: tamanhos normal/large/xl, bridge B+A, anti-agachamento acidental e alvos confortáveis', () => {
    const touchSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/TouchControls.tsx'), 'utf8');
    const gameCanvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');

    // Escala de 3 tamanhos persistida e rótulos amigáveis
    assert.ok(touchSrc.includes("useState<'normal' | 'large' | 'xl'>"));
    assert.ok(touchSrc.includes("localStorage.setItem('smb_mobile_size'"));
    assert.ok(touchSrc.includes("isXl ? 'EXTRA' : isLarge ? 'GRANDE' : 'NORMAL'"));

    // D-pad com proteção contra agachamento acidental durante corrida lateral
    assert.ok(touchSrc.includes('strongHorizontalRun'));
    assert.ok(touchSrc.includes('effectiveVertThreshold'));
    assert.ok(touchSrc.includes('vertThreshold = Math.max(12, radius * 0.31)'));

    // Bridge suave B+A (deslizar polegar entre Correr e Pular) e expansão de hitboxes
    assert.ok(touchSrc.includes('hitA.dist <= hitA.radius + 14 &&'));
    assert.ok(touchSrc.includes('hitB.dist <= hitB.radius + 14'));
    assert.ok(touchSrc.includes('checkCircle(btnARef.current, 10)'));
    assert.ok(touchSrc.includes('checkCircle(btnBRef.current, 10)'));

    // Botões secundários (>= 44px via w-11 h-11 ou maior) e botões docked top (>= 44px via min-h-[44px])
    assert.ok(touchSrc.includes("'w-11 h-11 text-[8px]'"));
    assert.ok(touchSrc.includes('min-h-[44px]'));
    assert.ok(touchSrc.includes('aria-label="Botão A Pular"'));
    assert.ok(touchSrc.includes('aria-label="Botão B Correr"'));

    // Barra utilitária mobile do GameCanvas com alvos confortáveis (>= 40px)
    assert.ok(gameCanvasSrc.includes('min-h-[40px] min-w-[40px]'));
    assert.ok(gameCanvasSrc.includes('min-h-[40px] px-3 py-1.5'));
  });

  await test('Extensões gerenciadas por burocrata: catálogo, schema Firestore, alerta de falha ao entrar e bloqueio nos subsistemas', async () => {
    // 1) Catálogo com 8 extensões válidas e estados padrão
    assert.equal(GAME_EXTENSIONS_CATALOG.length, 8);
    assert.equal(GAME_EXTENSION_IDS.length, 8);
    assert.equal(GAME_EXTENSIONS_REGISTRY_DOC_ID, 'registry');
    assert.equal(GAME_EXTENSIONS_SCHEMA_VERSION, 1);
    for (const id of GAME_EXTENSION_IDS) {
      assert.equal(DEFAULT_GAME_EXTENSION_STATES[id], true, `Extensão ${id} deve iniciar habilitada por padrão`);
    }

    // 2) Validação estrita e sanitização do mapa de estados
    assert.equal(isValidExtensionStatesMap(DEFAULT_GAME_EXTENSION_STATES), true);
    assert.equal(isValidExtensionStatesMap(null), false);
    assert.equal(isValidExtensionStatesMap([]), false);
    assert.equal(isValidExtensionStatesMap({ ...DEFAULT_GAME_EXTENSION_STATES, snes_dsp_64bit: 'yes' }), false);
    const missingKeyCopy = { ...DEFAULT_GAME_EXTENSION_STATES } as Record<string, unknown>;
    delete missingKeyCopy.pwa_offline_cache;
    assert.equal(isValidExtensionStatesMap(missingKeyCopy), false);

    const sanitized = sanitizeExtensionStates({ snes_dsp_64bit: false, hd_ultrahd_render: false, extra_bogus: 123 });
    assert.equal(sanitized.snes_dsp_64bit, false);
    assert.equal(sanitized.hd_ultrahd_render, false);
    assert.equal(sanitized.world_online_cloud, true);
    assert.equal('extra_bogus' in (sanitized as Record<string, unknown>), false);
    assert.equal(isExtensionEnabled(sanitized, 'snes_dsp_64bit'), false);
    assert.equal(isExtensionEnabled(sanitized, 'multiplayer_sync'), true);
    assert.equal(getDisabledExtensions(sanitized).length, 2);
    assert.equal(getDisabledCriticalExtensions(sanitized).length, 2);

    // 3) Alinhamento com firebase-blueprint.json & firestore.rules
    const blueprint = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'));
    const regEntity = blueprint.entities?.GameExtensionsRegistry;
    assert.ok(regEntity, 'firebase-blueprint.json deve conter entidade GameExtensionsRegistry');
    assert.ok(blueprint.firestore?.['/game_extensions/{registryId}'], 'firebase-blueprint.json deve mapear /game_extensions/{registryId}');

    const longNotes = 'A'.repeat(GAME_EXTENSIONS_NOTES_MAX_LEN + 80);
    const writePayload = buildGameExtensionsRegistryWritePayload({
      states: sanitized,
      notes: longNotes,
      updatedByUid: 'bureaucrat-uid-123',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    assert.equal(writePayload.registryId, 'registry');
    assert.equal(writePayload.schemaVersion, 1);
    assert.equal(writePayload.notes.length, GAME_EXTENSIONS_NOTES_MAX_LEN);
    assert.equal(findNestedArrayPath(writePayload), null, 'Payload de extensões não pode ter arrays aninhados');
    for (const reqField of regEntity.required as string[]) {
      assert.ok(reqField in writePayload, `Payload deve incluir campo obrigatório '${reqField}'`);
    }
    assert.ok(writePayload.createdAt instanceof FieldValue);
    assert.ok(writePayload.updatedAt instanceof FieldValue);

    const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.ok(rulesSrc.includes('function isValidGameExtensionsRegistry(data)'));
    assert.ok(rulesSrc.includes('match /game_extensions/{registryId}'));
    assert.ok(rulesSrc.includes("allow get: if isValidId(registryId) && registryId == 'registry'"));
    assert.ok(rulesSrc.includes('allow create: if isBureaucrat() && isValidId(registryId)'));
    assert.ok(rulesSrc.includes('allow update: if isBureaucrat() && isValidId(registryId)'));
    assert.ok(rulesSrc.includes('allow delete: if isBureaucrat() && isValidId(registryId)'));

    // 4) Falha ao carregar na inicialização -> aviso explícito de que o jogo pode não funcionar corretamente
    const missingWarn = buildExtensionsLoadWarning('missing');
    assert.ok(missingWarn.message.toLowerCase().includes('não foram carregadas'));
    assert.ok(missingWarn.message.toLowerCase().includes('o jogo pode não funcionar corretamente'));

    const failLoad = await loadGameExtensionsAtStartup({ simulateFailure: true });
    assert.equal(failLoad.loaded, false);
    assert.equal(failLoad.status, 'error');
    assert.equal(failLoad.source, 'fallback');
    assert.ok(failLoad.warningMessage && failLoad.warningMessage.toLowerCase().includes('o jogo pode não funcionar corretamente'));
    assert.equal(isExtensionEnabled(failLoad.states, 'snes_dsp_64bit'), true);

    // 5) Controle real em runtime no SoundEngine (S-DSP 64-Bit)
    const snd = SoundEngine.get();
    const prevSnesExt = snd.isExtensionSnesDspAllowed();
    try {
      snd.setUltraSynthEnabled(true);
      snd.setExtensionSnesDspAllowed(false);
      assert.equal(snd.isExtensionSnesDspAllowed(), false);
      assert.equal(snd.isEffectiveUltraSynth(), false);
      assert.equal(snd.isUltraSynthEnabled(), false);
      assert.equal(snd.getStatus().snesDspExtensionActive, false);

      snd.setExtensionSnesDspAllowed(true);
      assert.equal(snd.isExtensionSnesDspAllowed(), true);
      assert.equal(snd.isEffectiveUltraSynth(), true);
      assert.equal(snd.getStatus().snesDspExtensionActive, true);
    } finally {
      snd.setExtensionSnesDspAllowed(prevSnesExt);
    }

    // 6) Integração UI/Engine (carregamento na entrada, banner role="alert", bloqueio de subsistemas e painel do burocrata)
    const gameCanvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    const modalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ExtensionsManagerModal.tsx'), 'utf8');

    assert.ok(gameCanvasSrc.includes('loadGameExtensionsAtStartup'));
    assert.ok(gameCanvasSrc.includes('effectiveGraphicsQuality'));
    assert.ok(gameCanvasSrc.includes('role="alert"'));
    assert.ok(gameCanvasSrc.includes('ExtensionsManagerModal'));
    assert.ok(gameCanvasSrc.includes("isExtensionEnabled(extensionsState.states, 'multiplayer_sync')"));
    assert.ok(gameCanvasSrc.includes("isExtensionEnabled(extensionsState.states, 'voice_ui_translator')"));
    assert.ok(gameCanvasSrc.includes("isExtensionEnabled(extensionsState.states, 'lunar_magic_editor')"));
    assert.ok(gameCanvasSrc.includes("isExtensionEnabled(extensionsState.states, 'world_online_cloud')"));
    assert.ok(gameCanvasSrc.includes("isExtensionEnabled(extensionsState.states, 'smw_castle_fx')"));
    assert.ok(settingsSrc.includes('onOpenExtensionsManager'));
    assert.ok(modalSrc.includes('saveGameExtensionsByBureaucrat'));

    // 7) Carregamento público (sem login), assinatura em tempo real, guarda de AudioContext e clamping Nyquist
    const extModuleSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/extensions.ts'), 'utf8');
    const commercialSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/WazzimaCommercialOverlay.tsx'), 'utf8');
    const audioSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/audio.ts'), 'utf8');
    const dspSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/snesDsp.ts'), 'utf8');

    assert.ok(extModuleSrc.includes('export function subscribeGameExtensions'));
    assert.ok(extModuleSrc.includes("source: 'default'") && extModuleSrc.includes('publishedOnServer: false'));
    assert.ok(extModuleSrc.includes('snap.metadata?.fromCache'));
    assert.ok(gameCanvasSrc.includes('subscribeGameExtensions'));
    assert.ok(gameCanvasSrc.includes('saveGameExtensionsByBureaucrat'));
    assert.ok(commercialSrc.includes('userActivation') && commercialSrc.includes('handleUnlockAudioGesture'));
    assert.ok(audioSrc.includes('userActivation'));
    assert.ok(audioSrc.includes('nyquistSafeMax'));
    assert.ok(dspSrc.includes('function clampBiquadFrequency'));
    assert.ok(dspSrc.includes('clampBiquadFrequency(ctx, 23500)') && dspSrc.includes('clampBiquadFrequency(ctx, 23800)'));
  });

  await test('Página Exclusiva dos Administradores Burocratas & Bots Anti-Trapaça (Usuários, Extensões, Pontuações e Tempos Suspeitos)', async () => {
    // 1) Catálogo de bots e configuração padrão
    assert.equal(PATROL_BOT_CATALOG.length, 3);
    const botIds = PATROL_BOT_CATALOG.map((b) => b.id);
    assert.ok(botIds.includes('score_sentinel'));
    assert.ok(botIds.includes('stage_time_watchdog'));
    assert.ok(botIds.includes('integrity_patrol_bot'));
    assert.equal(DEFAULT_ANTI_CHEAT_BOT_CONFIG.configId, 'registry');
    assert.equal(DEFAULT_ANTI_CHEAT_BOT_CONFIG.schemaVersion, 1);

    const sanitizedCfg = sanitizeAntiCheatBotConfig({
      patrolActive: true,
      patrolIntervalSec: 3, // clamp min 15
      maxSingleRunScore: 999999999, // clamp max 10000000
      minStageClearSec: 0, // clamp min 1
      lastPatrolSummary: 'X'.repeat(400),
    });
    assert.equal(sanitizedCfg.patrolIntervalSec, 15);
    assert.equal(sanitizedCfg.maxSingleRunScore, 10000000);
    assert.equal(sanitizedCfg.minStageClearSec, 1);
    assert.equal(sanitizedCfg.lastPatrolSummary.length, 240);

    // 2) Blueprint & Firestore Rules sincronizados (UserModerationRecord, AntiCheatBotRegistry, AntiCheatIncident)
    const blueprint = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'));
    assert.ok(blueprint.entities?.UserModerationRecord, 'Blueprint deve conter UserModerationRecord');
    assert.ok(blueprint.entities?.AntiCheatBotRegistry, 'Blueprint deve conter AntiCheatBotRegistry');
    assert.ok(blueprint.entities?.AntiCheatIncident, 'Blueprint deve conter AntiCheatIncident');
    assert.ok(blueprint.firestore?.['/user_moderation/{userId}']);
    assert.ok(blueprint.firestore?.['/anti_cheat_bots/{configId}']);
    assert.ok(blueprint.firestore?.['/anti_cheat_incidents/{incidentId}']);

    const botPayload = buildAntiCheatBotRegistryPayload({
      config: { ...DEFAULT_ANTI_CHEAT_BOT_CONFIG, lastPatrolSummary: 'S'.repeat(350) },
      updatedByUid: 'bureaucrat_01',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    assert.equal(botPayload.lastPatrolSummary.length, 240);
    assert.equal(findNestedArrayPath(botPayload), null);
    for (const reqField of blueprint.entities.AntiCheatBotRegistry.required as string[]) {
      assert.ok(reqField in botPayload, `Bot registry payload deve incluir '${reqField}'`);
    }

    const modPayload = buildUserModerationPayload({
      uid: 'target_user_1',
      displayName: 'N'.repeat(90),
      status: 'suspended',
      flagsCount: 3,
      lastIncidentReason: 'R'.repeat(300),
      note: 'O'.repeat(400),
      moderatedByUid: 'bureaucrat_01',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    assert.equal(modPayload.displayName.length, 50);
    assert.equal(modPayload.lastIncidentReason.length, 240);
    assert.equal(modPayload.note.length, 300);
    assert.equal(findNestedArrayPath(modPayload), null);
    for (const reqField of blueprint.entities.UserModerationRecord.required as string[]) {
      assert.ok(reqField in modPayload, `User moderation payload deve incluir '${reqField}'`);
    }

    const incPayload = buildAntiCheatIncidentPayload({
      incidentId: 'inc_test_1',
      reporterUid: 'player_1',
      targetUid: 'player_1',
      targetName: 'T'.repeat(80),
      botId: 'stage_time_watchdog',
      category: 'suspicious_clear_time',
      severity: 'critical',
      status: 'open',
      stageId: '1-1_'.repeat(30),
      stageTitle: 'World 1-1 '.repeat(15),
      score: 12000,
      scoreDelta: 4500,
      clearDurationSec: 1.2,
      minExpectedSec: 7.5,
      pointsPerSec: 3750,
      details: 'D'.repeat(450),
      reviewedByUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    assert.equal(incPayload.targetName.length, 50);
    assert.equal(incPayload.stageId.length, 64);
    assert.equal(incPayload.stageTitle.length, 64);
    assert.equal(incPayload.details.length, 300);
    assert.equal(findNestedArrayPath(incPayload), null);
    for (const reqField of blueprint.entities.AntiCheatIncident.required as string[]) {
      assert.ok(reqField in incPayload, `Incident payload deve incluir '${reqField}'`);
    }

    const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.ok(rulesSrc.includes('function isValidUserModeration(data)'));
    assert.ok(rulesSrc.includes('function isValidAntiCheatBotRegistry(data)'));
    assert.ok(rulesSrc.includes('function isValidAntiCheatIncident(data)'));
    assert.ok(rulesSrc.includes('match /user_moderation/{userId}'));
    assert.ok(rulesSrc.includes('match /anti_cheat_bots/{configId}'));
    assert.ok(rulesSrc.includes('match /anti_cheat_incidents/{incidentId}'));
    assert.ok(rulesSrc.includes('allow get: if isVerified() && isValidId(userId) && (isOwner(userId) || isBureaucrat());'));
    assert.ok(/match \/user_moderation\/\{userId\}[\s\S]*?allow list:\s*if isBureaucrat\(\);/.test(rulesSrc));

    // 3) Detecção de tempo suspeito, manipulação de relógio e pontuação suspeita
    const minExp = computeExpectedMinClearSeconds(200, DEFAULT_ANTI_CHEAT_BOT_CONFIG, false);
    assert.ok(minExp >= 7, `Mínimo esperado para fase de 200 blocos deve ser >= 7s (obtido: ${minExp})`);

    const normalRunFindings = analyzeStageClearForCheats({
      stageId: '1-1',
      stageTitle: 'World 1-1',
      stageWidthTiles: 160,
      stageTimeLimitSec: 300,
      remainingTimeSec: 255,
      clearDurationSec: 45,
      scoreBefore: 1000,
      scoreAfter: 4200,
      usedDebugMode: false,
    }, DEFAULT_ANTI_CHEAT_BOT_CONFIG);
    assert.equal(normalRunFindings.length, 0, 'Partida normal não deve gerar alertas');

    const speedhackFindings = analyzeStageClearForCheats({
      stageId: '1-1',
      stageTitle: 'World 1-1',
      stageWidthTiles: 200,
      stageTimeLimitSec: 300,
      remainingTimeSec: 298,
      clearDurationSec: 1.2,
      scoreBefore: 0,
      scoreAfter: 1800,
      usedDebugMode: false,
      recordedAtMs: 123456,
    }, DEFAULT_ANTI_CHEAT_BOT_CONFIG);
    assert.ok(
      speedhackFindings.some((f) => f.botId === 'stage_time_watchdog' && f.category === 'suspicious_clear_time' && f.severity === 'critical'),
      'Conclusão em 1.2s em fase longa deve disparar stage_time_watchdog crítico'
    );

    const clockTamperFindings = analyzeStageClearForCheats({
      stageId: '1-2',
      stageTitle: 'World 1-2',
      stageWidthTiles: 160,
      stageTimeLimitSec: 300,
      remainingTimeSec: 450,
      clearDurationSec: 30,
      scoreBefore: 0,
      scoreAfter: 2400,
      usedDebugMode: false,
    }, DEFAULT_ANTI_CHEAT_BOT_CONFIG);
    assert.ok(
      clockTamperFindings.some((f) => f.botId === 'stage_time_watchdog' && f.category === 'suspicious_clear_time'),
      'Tempo restante acima do limite original deve ser detectado'
    );

    const scoreCheatFindings = analyzeStageClearForCheats({
      stageId: '1-3',
      stageTitle: 'World 1-3',
      stageWidthTiles: 160,
      stageTimeLimitSec: 300,
      remainingTimeSec: 280,
      clearDurationSec: 15,
      scoreBefore: 1000,
      scoreAfter: 350000,
      usedDebugMode: false,
    }, DEFAULT_ANTI_CHEAT_BOT_CONFIG);
    assert.ok(
      scoreCheatFindings.some((f) => f.botId === 'score_sentinel' && f.category === 'suspicious_score' && f.severity === 'critical'),
      'Delta/total de pontuação anômalo deve disparar score_sentinel crítico'
    );

    const debugModeFindings = analyzeStageClearForCheats({
      stageId: '1-1',
      stageTitle: 'World 1-1',
      stageWidthTiles: 200,
      stageTimeLimitSec: 300,
      remainingTimeSec: 299,
      clearDurationSec: 0.5,
      scoreBefore: 0,
      scoreAfter: 900000,
      usedDebugMode: true,
    }, DEFAULT_ANTI_CHEAT_BOT_CONFIG);
    assert.equal(debugModeFindings.length, 0, 'Modo Dev oficial não deve acionar bots de tempo/pontuação');

    // 4) Varredura automática (recordStageClearTelemetryAndAudit + runAutomatedBotPatrolSweep)
    const auditRes = await recordStageClearTelemetryAndAudit({
      telemetryId: 'tel_reg_1',
      targetUid: 'suspect_player_99',
      targetName: 'SuspectRunner',
      stageId: '4-1',
      stageTitle: 'World 4-1',
      stageWidthTiles: 200,
      stageTimeLimitSec: 300,
      remainingTimeSec: 299,
      clearDurationSec: 1.0,
      scoreBefore: 0,
      scoreAfter: 120000,
      usedDebugMode: false,
      recordedAtMs: 777777,
    }, DEFAULT_ANTI_CHEAT_BOT_CONFIG);
    assert.ok(auditRes.findings.length >= 2, 'Deve detectar tempo e pontuação suspeitos juntos');
    assert.equal(auditRes.criticalDetected, true);
    assert.ok(auditRes.noticeMessage && auditRes.noticeMessage.includes('Patrulha Anti-Trapaça'));

    const sweepRes = await runAutomatedBotPatrolSweep({
      config: DEFAULT_ANTI_CHEAT_BOT_CONFIG,
      multiplayerPlayers: [
        { id: 'mp_cheater_1', name: 'MpGlitch', score: 980000, lives: 5, levelId: '1-1' },
      ],
      persistSummaryToFirestore: false,
    });
    assert.ok(sweepRes.scannedItemsCount >= 2);
    assert.ok(sweepRes.newFindingsCount >= 1);
    assert.ok(getLocalAntiCheatIncidents().some((i) => i.targetName === 'MpGlitch'));

    // 5) Telemetria real no GameEngine.finishStage()
    const telEngine = createFreshEngine();
    let capturedTelemetry: any = null;
    telEngine.onStageClearTelemetry = (ev) => {
      capturedTelemetry = ev;
    };
    telEngine.stageElapsedMs = 1500;
    telEngine.stats.score = 12340;
    (telEngine as any).finishStage();
    assert.ok(capturedTelemetry, 'GameEngine.finishStage deve emitir evento onStageClearTelemetry');
    assert.ok(capturedTelemetry.scoreAfter >= 12340, `Esperado scoreAfter >= 12340, obtido ${capturedTelemetry.scoreAfter}`);
    assert.ok(typeof capturedTelemetry.clearDurationSec === 'number' && capturedTelemetry.clearDurationSec >= 1.4);
    assert.ok(capturedTelemetry.stageWidthTiles >= 20);

    // 6) Integração UI exclusiva para Burocratas (4 abas, Configurações e GameCanvas)
    const adminPageSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/BureaucratAdminPage.tsx'), 'utf8');
    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    const gameCanvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');

    assert.ok(adminPageSrc.includes("'overview'") && adminPageSrc.includes("'users'") && adminPageSrc.includes("'extensions'") && adminPageSrc.includes("'bots'"));
    assert.ok(adminPageSrc.includes('isBureaucrat'));
    assert.ok(adminPageSrc.includes('runAutomatedBotPatrolSweep') || adminPageSrc.includes('onRunBotPatrolNow'));
    assert.ok(adminPageSrc.includes('updateUserModerationByBureaucrat'));
    assert.ok(adminPageSrc.includes('saveGameExtensionsByBureaucrat'));
    assert.ok(settingsSrc.includes('onOpenBureaucratAdmin'));
    assert.ok(gameCanvasSrc.includes('BureaucratAdminPage'));
    assert.ok(gameCanvasSrc.includes('checkIsBureaucrat'));
    assert.ok(gameCanvasSrc.includes('runBotPatrolNow'));
    assert.ok(gameCanvasSrc.includes('onStageClearTelemetry'));
    assert.ok(gameCanvasSrc.includes('ownModerationStatus'));
  });

  await test('Sintetizador 128-Bit Quad Precision Full HD: 112 instrumentais, 64 wavetables 512h Two-Sum, 8-tap ER, saturador 8192pt e 512 vozes', () => {
    // 1. Cobertura dos 16 novos timbres Full HD (GM 67..110) sem colisões
    const fullHd16Checks: Array<[number, 0 | 1 | 2, SnesInstrumentPreset]> = [
      [67, 0, 'baritone_sax_fullhd'],
      [74, 0, 'recorder_wood_fullhd'],
      [76, 0, 'bottle_chime_fullhd'],
      [77, 0, 'shakuhachi_zen_fullhd'],
      [78, 0, 'whistle_lyric_fullhd'],
      [83, 0, 'chiff_crystal_fullhd'],
      [87, 0, 'bass_lead_fullhd'],
      [91, 2, 'choir_halo_fullhd'],
      [93, 2, 'metallic_halo_fullhd'],
      [94, 2, 'sweep_cinema_fullhd'],
      [97, 2, 'soundtrack_fullhd'],
      [99, 2, 'atmosphere_hd_fullhd'],
      [100, 0, 'brightness_bell_fullhd'],
      [101, 2, 'goblins_synth_fullhd'],
      [106, 0, 'shamisen_master_fullhd'],
      [110, 0, 'fiddle_concert_fullhd'],
    ];
    for (const [program, role, expected] of fullHd16Checks) {
      assert.equal(classifySnesInstrument(program, role), expected, `GM ${program} deve classificar para ${expected}`);
      assert.equal(getSnesInstrumentCatalogEntry(program, role).preset, expected);
    }
    assert.equal(SNES_INSTRUMENT_CATALOG.length, 112);
    assert.equal(new Set(SNES_INSTRUMENT_CATALOG.map(e => e.preset)).size, 112);

    // 2. Especificações acústicas Full HD nos novos instrumentos
    assert.ok((getSnesInstrumentSpec('baritone_sax_fullhd').bodyResonanceHz ?? 0) > 0);
    assert.ok((getSnesInstrumentSpec('brightness_bell_fullhd').airSparkleDb ?? 0) > 0);
    assert.ok((getSnesInstrumentSpec('choir_halo_fullhd').sympatheticOvertones ?? 0) > 0);

    // 3. Todas as 64 wavetables em resolução 48h, 128h, 256h e 128-Bit Full HD 512h (length 513)
    const all64Waves: SnesWavetableId[] = [
      'pulse50', 'pulse25', 'pulse12', 'warmSaw', 'snesPiano', 'snesHarpsi',
      'snesOrgan', 'snesGuitar', 'snesBass', 'snesStrings', 'snesBrass',
      'snesReed', 'snesFlute', 'snesChoir', 'snesEthnic', 'metallicHat',
      'snesMarimba', 'snesAccordion', 'snesSoloViolin', 'snesCello',
      'snesTrumpet', 'snesClarinet', 'snesWarmPad', 'snesSitar',
      'snesBrightPiano', 'snesPipeOrgan', 'snesDistGuitar', 'snesTrombone',
      'snesFrenchHorn', 'snesAcidBass', 'snesSupersaw', 'snesKalimba',
      'snesClavinet', 'snesPercOrgan', 'snesJazzGuitar', 'snesContrabass',
      'snesSynthStrings', 'snesAltoSax', 'snesBowedGlass', 'snesLeadWire',
      'snesCp80', 'snesHammondB3', 'snesSlapSynth', 'snesChamberViola',
      'snesMutedTrumpet', 'snesSopranoSax', 'snesVoiceLead', 'snesKoto',
      'snesSteinwayD', 'snesRhodesMk1', 'snesHarpsichordHD', 'snesMarimbaConcert',
      'snesNylonConcert', 'snesStratClean', 'snesPrecisionBass', 'snesViennaStrings',
      'snesStudioHarp', 'snesAngelChoir', 'snesRoyalBrass', 'snesConcertFlute',
      'snesSuperLeadHD', 'snesCinemaPadHD', 'snesOcarinaTime', 'snesShamisenHD',
    ];
    assert.equal(all64Waves.length, 64);

    const runBankTest128 = (harmonics: 48 | 128 | 256 | 512) => {
      const lens: number[] = [];
      const ctxMock = {
        createPeriodicWave: (real: Float32Array) => {
          lens.push(real.length);
          return { length: real.length };
        },
      } as unknown as AudioContext;
      const bank = new SnesWavetableBank(ctxMock, harmonics);
      assert.equal(bank.getHarmonicCount(), harmonics);
      for (const w of all64Waves) {
        assert.ok(bank.getWave(w), `Wavetable ${harmonics}h '${w}' deve existir`);
      }
      assert.equal(lens.length, 64);
      assert.ok(lens.every(l => l === harmonics + 1), `Todas as 64 wavetables ${harmonics}h devem ter length ${harmonics + 1}`);
    };
    runBankTest128(256);
    runBankTest128(512);

    // 4. Curva Quad-Precision 8192 pts + Bus S-DSP 'workstation_128bit' (8-tap ER, 4x oversample, brickwall limiter)
    const clip8192 = createSnesSoftClipCurve(8192, 1.22);
    assert.equal(clip8192.length, 8192);
    assert.ok(clip8192[0] < 0 && clip8192[8191] > 0);

    const makeParam128 = (init = 0) => ({
      value: init,
      setValueAtTime() {},
      setTargetAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      cancelScheduledValues() {},
    });
    const dspStats = { delays: 0, filters: 0, compressors: 0, shapers: [] as Array<{ oversample: string; len: number }> };
    const fake128Ctx = {
      currentTime: 0,
      createGain: () => ({ gain: makeParam128(1), connect() {}, disconnect() {} }),
      createBiquadFilter: () => {
        dspStats.filters++;
        return { type: 'lowpass', frequency: makeParam128(1000), gain: makeParam128(0), Q: makeParam128(1), connect() {}, disconnect() {} };
      },
      createDelay: () => {
        dspStats.delays++;
        return { delayTime: makeParam128(0.1), connect() {}, disconnect() {} };
      },
      createDynamicsCompressor: () => {
        dspStats.compressors++;
        return {
          threshold: makeParam128(-12),
          knee: makeParam128(6),
          ratio: makeParam128(4),
          attack: makeParam128(0.005),
          release: makeParam128(0.15),
          connect() {},
          disconnect() {},
        };
      },
      createChannelMerger: () => ({ connect() {}, disconnect() {} }),
      createChannelSplitter: () => ({ connect() {}, disconnect() {} }),
      createWaveShaper: () => {
        const node = { curve: null as Float32Array | null, oversample: 'none', connect() {}, disconnect() {} };
        const entry = { oversample: 'none', len: 0 };
        dspStats.shapers.push(entry);
        return new Proxy(node, {
          set(target, prop, val) {
            (target as any)[prop] = val;
            if (prop === 'oversample') entry.oversample = String(val);
            if (prop === 'curve' && val) entry.len = val.length;
            return true;
          },
        });
      },
      createOscillator: () => ({ type: 'sine', frequency: makeParam128(1), connect() {}, start() {}, stop() {}, disconnect() {} }),
    } as unknown as AudioContext;

    const bus128 = buildSnesDspBus(fake128Ctx, fake128Ctx.createGain(), 'classic', 'workstation_128bit');
    assert.ok(bus128, 'buildSnesDspBus deve construir cadeia 128-bit Full HD com sucesso');
    assert.equal(bus128.getSynthProfile(), 'workstation_128bit');
    assert.ok(dspStats.delays >= 12, 'Deve criar 8-tap Early Reflections + 2 chorus + 2 echo delays (12+ delays)');
    assert.ok(dspStats.compressors >= 2, 'Deve incluir bus compressor + brickwall limiter');
    assert.ok(dspStats.shapers.some(s => s.oversample === '4x' && s.len === 8192), 'Saturador MIDI deve operar com curva 8192 pts em oversample 4x');

    const profiles7: SnesSynthProfile[] = [
      'workstation_128bit',
      'workstation_64bit',
      'workstation_32bit',
      'studio_hd',
      'snes_classic',
      'arcade_fm',
      'symphonic_ultra',
    ];
    for (const p of profiles7) {
      bus128.setSynthProfile(p);
      assert.equal(bus128.getSynthProfile(), p);
    }

    // 5. SoundEngine status 128-bit Full HD + preview dos 16 novos timbres + UI
    const snd = SoundEngine.get();
    const prevProfile = snd.getSnesSynthProfile();
    for (const p of profiles7) {
      snd.setSnesSynthProfile(p);
      assert.equal(snd.getStatus().snesSynthProfile, p);
    }
    const status128 = snd.getStatus();
    assert.equal(status128.snesInstrumentCount, 112);
    assert.equal(status128.snesMaxPolyphony, 512);
    assert.equal(status128.snesBitDepth, 128);
    assert.equal(status128.snesHarmonicResolution, 512);

    snd.setSnesSynthProfile('workstation_128bit');
    for (const [program, role] of fullHd16Checks) {
      snd.previewSingleMidiNote({ t: 0, d: 0.14, m: role === 1 ? 45 : 67, v: 0.9, r: role, p: program });
    }
    snd.setSnesSynthProfile(prevProfile);

    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    const composerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MidiComposerModal.tsx'), 'utf8');
    const extSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/game/extensions.ts'), 'utf8');
    assert.ok(settingsSrc.includes('128-BIT FULL HD'), 'SettingsModal deve expor botão 128-BIT FULL HD');
    assert.ok(settingsSrc.includes('workstation_128bit'), 'SettingsModal deve suportar perfil workstation_128bit');
    assert.ok(settingsSrc.includes('Motor 128-Bit Quad + Full HD · 112 instrumentais · 64 wavetables 512h · 512 vozes · 7 Perfis DSP'));
    assert.ok(composerSrc.includes('128-Bit Quad Full HD'), 'MidiComposerModal deve expor opção 128-Bit Quad Full HD');
    assert.ok(composerSrc.includes('S-DSP (112):'), 'MidiComposerModal deve exibir seletor S-DSP (112)');
    assert.ok(extSrc.includes('128-Bit Full HD'), 'extensions.ts deve documentar S-DSP 128-Bit Full HD');
  });

  await test('GEW.10.C.1043.7EA & SMT.10.C.1040.7EA: Dados Digitais Ultra HD (.spc/.brr/.sf2 e .xa/.str/.dat/.pak/.iso/.vb/.seq/.vh) com ou sem .MIDI', () => {
    // 1. Catálogo completo de formatos e bancos internos SMT & GEW
    assert.deepEqual([...SMT_DIGITAL_FORMATS], ['.spc', '.brr', '.sf2']);
    assert.deepEqual([...GEW_DIGITAL_FORMATS], ['.xa', '.str', '.dat', '.pak', '.iso', '.vb', '.seq', '.vh']);
    assert.equal(ALL_DIGITAL_AUDIO_FORMATS.length, 11);

    const smtBank = buildSmtStudioDigitalBank();
    const gewBank = buildGewEcosystemDigitalBank();
    assert.ok(smtBank.some(s => s.sourceFormat === '.spc' && s.pcm.length > 0));
    assert.ok(smtBank.some(s => s.sourceFormat === '.brr' && s.pcm.length > 0));
    assert.ok(smtBank.some(s => s.sourceFormat === '.sf2' && s.pcm.length > 0));
    for (const fmt of ['.xa', '.str', '.dat', '.pak', '.iso', '.vb', '.vh'] as const) {
      assert.ok(gewBank.some(s => s.sourceFormat === fmt && s.pcm.length > 0), `Banco GEW deve conter amostra ${fmt}`);
    }

    // 2. Round-trip BRR 9 bytes (SMT) + interpolação gaussiana
    const sine = new Float32Array(128);
    for (let i = 0; i < sine.length; i++) sine[i] = Math.sin((2 * Math.PI * i) / 32) * 0.6;
    const brrEncoded = encodeBrrBlocks(sine, { loop: true, filter: 1 });
    assert.equal(brrEncoded.length % 9, 0);
    const brrDecoded = decodeBrrSample(brrEncoded, { applyGaussian: true });
    assert.equal(brrDecoded.endedCleanly, true);
    assert.equal(brrDecoded.pcm.length, 128);

    // 3. Round-trip VAG 16 bytes (GEW .vb / .vh)
    const vagEncoded = encodeVagBlocks(sine, true);
    assert.equal(vagEncoded.length % 16, 0);
    const vagDecoded = decodeVagSample(vagEncoded, 44100);
    assert.ok(vagDecoded.pcm.length >= 112);

    // 4. Parser .SPC (SNES-SPC700), .SF2 (RIFF/sfbk), .XA/.STR, .SEQ (pQES) e .PAK/.DAT/.ISO
    const spcBuf = new Uint8Array(0x10200);
    const spcSig = 'SNES-SPC700 Sound File Data v0.30';
    for (let i = 0; i < spcSig.length; i++) spcBuf[i] = spcSig.charCodeAt(i);
    const songTitle = 'Yoshi Island Theme';
    for (let i = 0; i < songTitle.length; i++) spcBuf[0x2e + i] = songTitle.charCodeAt(i);
    spcBuf[0x1015d] = 0x02; // DIR page = 0x0200
    spcBuf[0x100 + 0x200] = 0x00;
    spcBuf[0x100 + 0x201] = 0x04; // Sample 0 @ 0x0400
    spcBuf.set(brrEncoded, 0x100 + 0x400);
    const spcRes = parseSpcFile(spcBuf, 'yoshi.spc');
    assert.equal(spcRes.format, '.spc');
    assert.equal(spcRes.ecosystem, 'SMT');
    assert.equal(spcRes.spcMeta?.songTitle, 'Yoshi Island Theme');
    assert.ok(spcRes.samples.length >= 1);

    // Minimal valid .SF2 RIFF/sfbk check + fallback
    const sf2Fallback = parseSf2File(new Uint8Array(16), 'studio.sf2');
    assert.equal(sf2Fallback.format, '.sf2');
    assert.ok(sf2Fallback.samples.length > 0);

    // Minimal CD-XA 128-byte sound group check
    const xaBytes = new Uint8Array(256);
    xaBytes[0] = 0x14;
    xaBytes[1] = 0x14;
    for (let i = 16; i < 128; i++) xaBytes[i] = 0x35;
    const xaRes = decodeXaAdpcmSector(xaBytes, 37800);
    assert.ok(xaRes.pcmLeft.length > 0 && xaRes.pcmRight.length > 0);

    // Minimal pQES .SEQ binary parser
    const seqBytes = new Uint8Array([
      0x70, 0x51, 0x45, 0x53, 0, 0, 0, 1,
      0x01, 0xe0, // resolution = 480
      0x07, 0xa1, 0x20, // tempo = 500000 us (120 BPM)
      0, 0,
      0x00, 0x90, 60, 100, // Note on C4
      0x83, 0x60, 0x80, 60, 0, // Delta 480, Note off C4
      0x00, 0xff, 0x2f, 0x00, // End of track
    ]);
    const parsedSeq = parseSeqToCustomMidi(seqBytes, 'stage.seq');
    assert.ok(parsedSeq && parsedSeq.notes.length === 1);
    assert.equal(parsedSeq?.bpm, 120);
    assert.equal(parsedSeq?.notes[0].m, 60);

    // Unified loader across all 11 extensions
    for (const ext of ALL_DIGITAL_AUDIO_FORMATS) {
      const payload = ext === '.seq' ? seqBytes : ext === '.spc' ? spcBuf : vagEncoded;
      const loaded = loadDigitalAudioPayload(payload, `sample${ext}`);
      assert.equal(loaded.format, ext);
      assert.ok(loaded.samples.length > 0);
    }

    // 5. SoundEngine Ultra HD Digital Toggle (combinado com .midi / sem .midi / desativado apenas .midi)
    const snd = SoundEngine.get();
    const prevMode = snd.getDigitalAudioMode();
    try {
      snd.setDigitalAudioMode('hybrid');
      assert.equal(snd.isDigitalAudioUltraHdEnabled(), true);
      assert.equal(snd.isDigitalCombinedWithMidi(), true);

      snd.setDigitalCombineWithMidi(false);
      assert.equal(snd.getDigitalAudioMode(), 'digital_only');
      assert.equal(snd.isDigitalAudioUltraHdEnabled(), true);
      assert.equal(snd.isDigitalCombinedWithMidi(), false);

      snd.setDigitalAudioUltraHdEnabled(false);
      assert.equal(snd.getDigitalAudioMode(), 'midi_only');
      assert.equal(snd.isDigitalAudioUltraHdEnabled(), false);

      const imported = snd.importDigitalAudioFile(brrEncoded, 'custom_lead.brr');
      assert.equal(imported.format, '.brr');
      assert.equal(snd.getStatus().loadedDigitalAsset?.format, '.brr');
      assert.equal(snd.getStatus().digitalAudioUltraHdEnabled, true);
      snd.clearImportedDigitalAudio();
      assert.equal(snd.getStatus().loadedDigitalAsset, null);
    } finally {
      snd.setDigitalAudioMode(prevMode);
    }

    // 6. Central de Updates IDs (GEW.10.C.1043.7EA & SMT.10.C.1040.7EA) + SettingsModal UI
    const gewParsed = parseCentralReportUpdateId('GEW.10.C.1043.7EA');
    const smtParsed = parseCentralReportUpdateId('SMT.10.C.1040.7EA');
    assert.equal(gewParsed?.prefix, 'GEW');
    assert.equal(gewParsed?.day, 16);
    assert.equal(gewParsed?.month, 12);
    assert.equal(gewParsed?.formattedTime, '10:43');
    assert.equal(smtParsed?.prefix, 'SMT');
    assert.equal(smtParsed?.formattedTime, '10:40');
    assert.ok(GAME_UPDATES.some(u => u.uid === 'GEW.10.C.1043.7EA'));
    assert.ok(GAME_UPDATES.some(u => u.uid === 'SMT.10.C.1040.7EA'));

    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsModal.tsx'), 'utf8');
    assert.ok(settingsSrc.includes('Dados Digitais de Som (Ultra HD)'));
    assert.ok(settingsSrc.includes('Ultra HD + .MIDI'));
    assert.ok(settingsSrc.includes('Digital Sem .MIDI'));
    assert.ok(settingsSrc.includes('Apenas .MIDI'));
    assert.ok(settingsSrc.includes('importDigitalAudioFile'));
  });

  await test('Pastas spcLevels, brrLevels e irmãs ativam Modo HD automaticamente pelo mesmo nome do .midi', () => {
    const viteCfg = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
    for (const [ext, folder] of Object.entries(DIGITAL_AUDIO_LEVEL_DIRS)) {
      const folderPath = path.resolve(process.cwd(), 'src/game', folder);
      assert.equal(fs.existsSync(folderPath), true, `Pasta src/game/${folder} deve existir para ${ext}`);
      assert.ok(viteCfg.includes(`**/*${ext}`), `vite.config.ts assetsInclude deve conter **/*${ext}`);
    }

    const sine = new Float32Array(256);
    for (let i = 0; i < sine.length; i++) {
      sine[i] = Math.sin((2 * Math.PI * 220 * i) / 32000) * 0.5;
    }
    const brrEncoded = encodeBrrBlocks(sine, { loop: true });
    const spcBuf = new Uint8Array(0x10200);
    const spcSig = 'SNES-SPC700 Sound File Data v0.30';
    for (let i = 0; i < spcSig.length; i++) spcBuf[i] = spcSig.charCodeAt(i);
    const songTitle = 'Overworld SPC HD';
    for (let i = 0; i < songTitle.length; i++) spcBuf[0x2e + i] = songTitle.charCodeAt(i);
    spcBuf[0x1015d] = 0x02;
    spcBuf[0x100 + 0x200] = 0x00;
    spcBuf[0x100 + 0x201] = 0x04;
    spcBuf.set(brrEncoded, 0x100 + 0x400);

    const vagEncoded = encodeVagBlocks(sine, true);
    const seqBytes = new Uint8Array([
      0x70, 0x51, 0x45, 0x53, 0, 0, 0, 1,
      0x01, 0xe0, 0x07, 0xa1, 0x20, 0, 0,
      0x00, 0x90, 64, 100,
      0x83, 0x60, 0x80, 64, 0,
      0x00, 0xff, 0x2f, 0x00,
    ]);

    const snd = SoundEngine.get();
    const prevMode = snd.getDigitalAudioMode();
    const prevUltra = snd.isUltraSynthEnabled();
    const prevProfile = snd.getSnesSynthProfile();

    try {
      snd.setDigitalAudioMode('hybrid');
      snd.setUltraSynthEnabled(false);
      snd.setSnesSynthProfile('snes_classic');
      clearRepositoryDigitalAssetsForTest();
      setRepositoryDigitalDisabledForTest(false);

      // Com repositório digital desabilitado, faixa sem SPC -> HD auto desativado
      setRepositoryDigitalDisabledForTest(true);
      snd.playMusic('overworld');
      assert.equal(snd.getStatus().hdActivatedByRepoFile, false);
      assert.equal(snd.isUltraSynthEnabled(), false);

      // Reabilitado: arquivo real 11a Overworld.spc (ou overworld.spc) em spcLevels ativa HD automaticamente
      setRepositoryDigitalDisabledForTest(false);
      assert.equal(hasRepositoryDigitalAssetForStem('overworld'), true);
      snd.playMusic('overworld');
      const statusOverworld = snd.getStatus();
      assert.equal(statusOverworld.hdActivatedByRepoFile, true);
      assert.equal(snd.isUltraSynthEnabled(), true);
      assert.ok(
        statusOverworld.activeRepoDigitalAssets.some(
          (a) => a.folder === 'spcLevels' && a.fileName === '11a Overworld.spc'
        )
      );

      // Faixa sem arquivo digital correspondente reverte HD auto
      snd.playMusic('sunset');
      assert.equal(snd.getStatus().hdActivatedByRepoFile, false);
      assert.equal(snd.isUltraSynthEnabled(), false);

      // Desativado (Apenas .MIDI) respeita o desligamento mesmo com 11a Overworld.spc presente
      snd.setDigitalAudioMode('midi_only');
      snd.playMusic('overworld');
      assert.equal(snd.getStatus().hdActivatedByRepoFile, false);

      // Reativa e valida todas as 11 pastas/extensões (.spc, .brr, .sf2, .xa, .str, .dat, .pak, .iso, .vb, .seq, .vh)
      snd.setDigitalAudioMode('hybrid');
      for (const ext of ALL_DIGITAL_AUDIO_FORMATS) {
        const payload = ext === '.spc' ? spcBuf : ext === '.seq' ? seqBytes : ext === '.brr' ? brrEncoded : vagEncoded;
        registerRepositoryDigitalAssetForTest('castle', ext, payload, `castle${ext}`);
      }
      const castleEntries = getRepositoryDigitalAssetsForStem('castle');
      assert.equal(castleEntries.length, ALL_DIGITAL_AUDIO_FORMATS.length);
      snd.playMusic('castle');
      const castleStatus = snd.getStatus();
      assert.equal(castleStatus.hdActivatedByRepoFile, true);
      assert.ok(
        ALL_DIGITAL_AUDIO_FORMATS.every((ext) =>
          castleStatus.activeRepoDigitalAssets.some(
            (a) => a.ext === ext && a.folder === DIGITAL_AUDIO_LEVEL_DIRS[ext]
          )
        )
      );

      // Jingle com arquivo digital correspondente (stage_clear.spc -> stage_clear.mid) também ativa HD
      registerRepositoryDigitalAssetForTest('stage_clear', '.spc', spcBuf, 'stage_clear.spc');
      snd.playStageClear();
      assert.equal(snd.getStatus().hdActivatedByRepoFile, true);
    } finally {
      clearRepositoryDigitalAssetsForTest();
      setRepositoryDigitalDisabledForTest(false);
      snd.stopMusic();
      snd.setUltraSynthEnabled(prevUltra);
      snd.setSnesSynthProfile(prevProfile);
      snd.setDigitalAudioMode(prevMode);
    }
  });

  await test('11a Overworld.spc, teste de reprodução digital nas Opções e carregamento de sons no jogo', () => {
    // 1. Confirma o arquivo real src/game/spcLevels/11a Overworld.spc carregado no catálogo e vinculado a overworld
    const overworldDigital = getRepositoryDigitalAssetsForStem('overworld');
    const realSpc = overworldDigital.find((a) => a.fileName === '11a Overworld.spc');
    assert.ok(realSpc, '11a Overworld.spc deve ser mapeado para overworld automaticamente');
    assert.equal(realSpc?.folder, 'spcLevels');
    assert.equal(realSpc?.parsed.spcMeta?.songTitle, 'Overworld');
    assert.ok((realSpc?.parsed.samples.length ?? 0) >= 8);

    const soundTestCatalog = getSoundTestCatalog();
    const overworldSt = soundTestCatalog.find((c) => c.entry.kind === 'music' && c.entry.track === 'overworld');
    assert.ok(overworldSt?.hasDigitalHd, 'Sound Test de Overworld deve sinalizar suporte Digital HD');
    assert.ok(overworldSt?.digitalFormats.includes('.spc'));

    const digitalCatalog = getDigitalRepoSoundTestCatalog();
    const realSpcItem = digitalCatalog.find((d) => d.fileName === '11a Overworld.spc');
    assert.ok(realSpcItem, 'getDigitalRepoSoundTestCatalog() deve listar 11a Overworld.spc');
    assert.equal(realSpcItem?.mappedTrack, 'overworld');

    // 2. Testa reprodução no Sound Test das Opções (mapeado e avulso)
    const snd = SoundEngine.get();
    const prevMode = snd.getDigitalAudioMode();

    const audioMetrics = {
      bufferSourcesCreated: 0,
      oscillatorsCreated: 0,
      buffersCreated: 0,
      resumes: 0,
    };

    const makeParam = () => ({
      value: 0,
      setValueAtTime: () => {},
      linearRampToValueAtTime: () => {},
      exponentialRampToValueAtTime: () => {},
      cancelScheduledValues: () => {},
    });
    const mockNode = () => ({
      connect: () => {},
      disconnect: () => {},
      gain: makeParam(),
      frequency: makeParam(),
      detune: makeParam(),
      Q: makeParam(),
      delayTime: makeParam(),
      threshold: makeParam(),
      knee: makeParam(),
      ratio: makeParam(),
      attack: makeParam(),
      release: makeParam(),
      pan: makeParam(),
      type: 'sine',
      curve: null,
      oversample: 'none',
      buffer: null,
      channelCount: 2,
      setPeriodicWave: () => {},
      start: () => {},
      stop: () => {},
      onended: null,
    });
    class MockAudioContext {
      public state: 'suspended' | 'running' = 'running';
      public currentTime = 1.0;
      public sampleRate = 44100;
      public destination = mockNode();
      public createGain() { return mockNode(); }
      public createOscillator() { audioMetrics.oscillatorsCreated++; return mockNode(); }
      public createBiquadFilter() { return mockNode(); }
      public createDynamicsCompressor() { return mockNode(); }
      public createDelay() { return mockNode(); }
      public createWaveShaper() { return mockNode(); }
      public createStereoPanner() { return mockNode(); }
      public createConvolver() { return mockNode(); }
      public createPeriodicWave() { return {}; }
      public createBuffer(channels: number, len: number, sr: number) {
        audioMetrics.buffersCreated++;
        return {
          numberOfChannels: channels,
          length: len,
          sampleRate: sr,
          duration: len / sr,
          getChannelData: () => new Float32Array(len),
        };
      }
      public createBufferSource() {
        audioMetrics.bufferSourcesCreated++;
        return mockNode();
      }
      public resume() {
        audioMetrics.resumes++;
        this.state = 'running';
        return Promise.resolve();
      }
      public suspend() {
        this.state = 'suspended';
        return Promise.resolve();
      }
    }

    const prevWindow = (globalThis as any).window;
    const prevAudioCtx = prevWindow?.AudioContext;
    try {
      if (typeof (globalThis as any).window !== 'object' || !(globalThis as any).window) {
        (globalThis as any).window = {
          setInterval: globalThis.setInterval.bind(globalThis),
          clearInterval: globalThis.clearInterval.bind(globalThis),
          setTimeout: globalThis.setTimeout.bind(globalThis),
          clearTimeout: globalThis.clearTimeout.bind(globalThis),
        };
      } else {
        if (typeof (globalThis as any).window.setInterval !== 'function') {
          (globalThis as any).window.setInterval = globalThis.setInterval.bind(globalThis);
          (globalThis as any).window.clearInterval = globalThis.clearInterval.bind(globalThis);
        }
        if (typeof (globalThis as any).window.setTimeout !== 'function') {
          (globalThis as any).window.setTimeout = globalThis.setTimeout.bind(globalThis);
          (globalThis as any).window.clearTimeout = globalThis.clearTimeout.bind(globalThis);
        }
      }
      (globalThis as any).window.AudioContext = MockAudioContext;
      // Garante instância limpa de contexto para inspecionar métricas de carregamento em jogo
      (snd as any).ctx = null;

      snd.setDigitalAudioMode('hybrid');
      const brrSolo = encodeBrrBlocks(new Float32Array(128).fill(0.25), { loop: true });
      const customEntry = registerRepositoryDigitalAssetForTest(
        'custom_solo_track',
        '.brr',
        brrSolo,
        'custom_solo_track.brr'
      )!;

      // Teste direto do arquivo avulso .brr/.spc nas Opções -> Sound Test
      snd.playSoundTestDigitalFile(customEntry);
      assert.equal(snd.getStatus().hdActivatedByRepoFile, true);
      assert.equal(snd.getStatus().currentTrack, 'custom_midi');
      assert.ok(audioMetrics.bufferSourcesCreated > 0, 'Deve reproduzir camadas PCM digitais no teste');

      // Teste direto do 11a Overworld.spc nas Opções -> Sound Test
      snd.playSoundTestDigitalFile(realSpcItem!.entry);
      assert.equal(snd.getStatus().currentTrack, 'overworld');
      assert.equal(snd.getStatus().hdActivatedByRepoFile, true);
      assert.ok(snd.previewRepoDigitalAssetSample(realSpcItem!.entry, 0));

      // 3. Verifica carregamento completo de sons (.mid + .spc + banco digital) durante o jogo
      const engine = createFreshEngine();
      engine.restartGame();
      snd.resume();
      const gameAudioStatus = snd.getStatus();
      assert.equal(gameAudioStatus.audioContextState, 'running');
      assert.ok(gameAudioStatus.loadedMidiTracksCount >= 16, 'Todas as faixas MIDI devem estar carregadas no jogo');
      assert.ok(gameAudioStatus.loadedMidiJinglesCount >= 5, 'Todos os jingles MIDI devem estar carregados no jogo');
      assert.ok(gameAudioStatus.loadedRepoSpcCount >= 1, 'Pelo menos 11a Overworld.spc deve estar carregado no jogo');
      assert.equal(gameAudioStatus.hdActivatedByRepoFile, true);
      assert.ok(gameAudioStatus.digitalSampleCount > 0, 'Banco de amostras PCM digitais deve estar carregado');

      const prevBufSources = audioMetrics.bufferSourcesCreated;
      snd.playCoin();
      snd.playJumpSmall();
      assert.ok(audioMetrics.oscillatorsCreated > 0, 'SFX em jogo devem disparar normalmente');
      assert.ok(prevBufSources > 0);
    } finally {
      clearRepositoryDigitalAssetsForTest();
      snd.stopSoundTest();
      (snd as any).ctx = null;
      (snd as any).digitalBufferBank = null;
      if (prevWindow === undefined) {
        delete (globalThis as any).window;
      } else {
        (globalThis as any).window.AudioContext = prevAudioCtx;
      }
      snd.setDigitalAudioMode(prevMode);
    }
  });

  await test('Multi-Folder Sound Test: detecta MIDI extra, todos os SPC em spcLevels, .nsf/.m3u em src/game e pastas locais escaneadas', () => {
    // 1. MIDIs detectados recursivamente (incluindo extras fora das 16 faixas padrão)
    const allMidis = listAllDetectedRepositoryMidiFiles();
    assert.ok(allMidis.length >= 21, 'Deve detectar faixas padrão + MIDIs extras do repositório');
    const iceCap = allMidis.find((m) => m.fileName === 'ice-cap-zone-act-1-18-.mid');
    assert.ok(iceCap, 'Deve detectar MIDI extra ice-cap-zone-act-1-18-.mid em midiLevels');

    // 2. Digitais/NSF/M3U detectados recursivamente (spcLevels + src/game root)
    const allDigital = listLoadedRepositoryDigitalAssets();
    const spcFiles = allDigital.filter((a) => a.ext === '.spc');
    assert.ok(spcFiles.length >= 7, 'Deve detectar os 7 arquivos .spc adicionados em spcLevels');
    assert.ok(allDigital.some((a) => a.fileName === 'starman.spc' && a.folder === 'spcLevels'));
    assert.ok(allDigital.some((a) => a.fileName === 'ghost_house.spc' && a.folder === 'spcLevels'));
    assert.ok(allDigital.some((a) => a.fileName === 'underwater.spc' && a.folder === 'spcLevels'));
    assert.ok(allDigital.some((a) => a.fileName === 'bonus.spc' && a.folder === 'spcLevels'));

    const nsfItem = allDigital.find((a) => a.ext === '.nsf');
    const m3uItem = allDigital.find((a) => a.ext === '.m3u');
    assert.ok(nsfItem, 'Deve detectar arquivo .nsf fora de midiLevels');
    assert.equal(nsfItem?.parsed.nsfMeta?.totalSongs, 25);
    assert.ok(m3uItem, 'Deve detectar arquivo .m3u fora de midiLevels');
    assert.ok((m3uItem?.parsed.containerEntries?.length ?? 0) >= 20);

    // 3. Catálogo unificado por pasta
    const unified = getMultiFolderAudioTestCatalog();
    const folders = getDetectedAudioFolders(unified);
    assert.ok(folders.includes('midiLevels'));
    assert.ok(folders.includes('spcLevels'));
    assert.ok(folders.some((f) => f === '' || f === 'src/game'));

    // 4. Parser de pasta local escaneada (.mid e .spc/.nsf de qualquer diretório)
    const scannedMidiBytes = buildTestStandardMidiBytes([
      { deltaTicks: 0, midiNote: 72, durationTicks: 240 },
      { deltaTicks: 240, midiNote: 76, durationTicks: 240 },
    ]);
    const scannedMidi = parseScannedAudioFileBytes(
      scannedMidiBytes,
      'custom_stage.mid',
      'minhaPasta/sons/custom_stage.mid'
    );
    assert.ok(scannedMidi && scannedMidi.kind === 'midi' && scannedMidi.folder === 'minhaPasta/sons');
    assert.ok((scannedMidi?.midiBgm?.notes.length ?? 0) > 0);

    const scannedBrr = parseScannedAudioFileBytes(
      encodeBrrBlocks(new Float32Array(64).fill(0.2), { loop: true }),
      'sfx_extra.brr',
      'brrCustom/sfx_extra.brr'
    );
    assert.ok(scannedBrr && scannedBrr.kind === 'digital' && scannedBrr.folder === 'brrCustom');

    // 5. Reprodução de MIDI extra, .nsf, .m3u e pasta escaneada no SoundEngine
    const snd = SoundEngine.get();
    const prevMode = snd.getDigitalAudioMode();
    const prevWindow = (globalThis as any).window;
    try {
      (globalThis as any).window = {
        setInterval: globalThis.setInterval.bind(globalThis),
        clearInterval: globalThis.clearInterval.bind(globalThis),
        setTimeout: globalThis.setTimeout.bind(globalThis),
        clearTimeout: globalThis.clearTimeout.bind(globalThis),
        AudioContext: class {
          state = 'running';
          currentTime = 0.5;
          sampleRate = 44100;
          destination = { connect: () => {} };
          private node = () => ({
            connect: () => {},
            disconnect: () => {},
            gain: { value: 0, setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, cancelScheduledValues: () => {} },
            frequency: { value: 0, setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, cancelScheduledValues: () => {} },
            detune: { value: 0, setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, cancelScheduledValues: () => {} },
            Q: { value: 0, setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, cancelScheduledValues: () => {} },
            delayTime: { value: 0, setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, cancelScheduledValues: () => {} },
            threshold: { value: 0, setValueAtTime: () => {} },
            knee: { value: 0, setValueAtTime: () => {} },
            ratio: { value: 0, setValueAtTime: () => {} },
            attack: { value: 0, setValueAtTime: () => {} },
            release: { value: 0, setValueAtTime: () => {} },
            pan: { value: 0, setValueAtTime: () => {} },
            type: 'sine',
            curve: null,
            oversample: 'none',
            buffer: null,
            channelCount: 2,
            setPeriodicWave: () => {},
            start: () => {},
            stop: () => {},
            onended: null,
          });
          createGain() { return this.node(); }
          createOscillator() { return this.node(); }
          createBiquadFilter() { return this.node(); }
          createDynamicsCompressor() { return this.node(); }
          createDelay() { return this.node(); }
          createWaveShaper() { return this.node(); }
          createStereoPanner() { return this.node(); }
          createConvolver() { return this.node(); }
          createPeriodicWave() { return {}; }
          createBuffer(c: number, l: number, s: number) { return { numberOfChannels: c, length: l, sampleRate: s, duration: l / s, getChannelData: () => new Float32Array(l) }; }
          createBufferSource() { return this.node(); }
          resume() { return Promise.resolve(); }
          suspend() { return Promise.resolve(); }
        },
      };
      (snd as any).ctx = null;

      snd.playSoundTestCustomMidi(iceCap!.bgm, iceCap!.stem);
      assert.equal(snd.getStatus().currentTrack, 'custom_midi');
      assert.equal(snd.getStatus().activeMidiName, iceCap!.bgm.name);

      snd.playSoundTestDigitalFile(nsfItem!);
      assert.equal(snd.getStatus().hdActivatedByRepoFile, true);
      assert.equal(snd.getStatus().currentTrack, 'custom_midi');

      snd.playSoundTestDigitalFile(m3uItem!);
      assert.equal(snd.getStatus().hdActivatedByRepoFile, true);

      snd.playSoundTestCustomMidi(scannedMidi!.midiBgm!);
      assert.equal(snd.getStatus().activeMidiName, 'custom_stage');

      // Garante ausência de recursão infinita entre playMusic -> resume -> maybeResumePendingMusic
      snd.resume();
      snd.playMusic('overworld');
      snd.playMusic('starman');
      snd.resume();
      assert.equal(snd.getStatus().currentTrack, 'starman');
    } finally {
      snd.stopSoundTest();
      (snd as any).ctx = null;
      (snd as any).digitalBufferBank = null;
      if (prevWindow === undefined) {
        delete (globalThis as any).window;
      } else {
        (globalThis as any).window = prevWindow;
      }
      snd.setDigitalAudioMode(prevMode);
    }
  });

  await test('Pacote completo Super Mario World: 13 formatos (.spc, .nsf, .m3u, .brr, .sf2, .xa, .str, .dat, .pak, .iso, .vb, .seq, .vh) nos repositórios e download', () => {
    const unified = getMultiFolderAudioTestCatalog();
    const expectedFormats = [
      '.spc', '.nsf', '.m3u', '.brr', '.sf2',
      '.xa', '.str', '.dat', '.pak', '.iso',
      '.vb', '.seq', '.vh',
    ];
    for (const ext of expectedFormats) {
      const matching = unified.filter((item) => item.ext === ext);
      assert.ok(matching.length >= 1, `Formato ${ext} deve possuir arquivos no repositório`);
      const firstBytes = getUnifiedAudioItemDownloadBytes(matching[0]);
      assert.ok(firstBytes && firstBytes.byteLength > 0, `Download bytes de ${matching[0].fileName} disponível`);
    }
    assert.ok(
      unified.some((item) => item.fileName === 'Super Mario World (1990)(Nintendo EAD)(Nintendo).nsf'),
      'Deve conter NSF de Super Mario World na raiz de src/game'
    );
    assert.ok(
      unified.some((item) => item.fileName === 'Super Mario World (1990)(Nintendo EAD)(Nintendo).m3u'),
      'Deve conter M3U de Super Mario World na raiz de src/game'
    );
    for (const [ext, dirName] of Object.entries(DIGITAL_AUDIO_LEVEL_DIRS)) {
      const dirItems = unified.filter((item) => item.folder === dirName && item.ext === ext);
      assert.ok(dirItems.length >= 16, `Pasta ${dirName} deve conter todas as 16 faixas SMW em ${ext}`);
    }
  });

  await test('Navegadores OS Admin (Banco Firebase: Pasta vs Arquivo de Texto; Sistema > Extensões > Extensões: Aplicação Editável) e Regras list burocrata', () => {
    // 1. Regras Firestore sem resource.data.uid is string bloqueando list de users/user_moderation
    const rulesSrc = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.ok(!rulesSrc.includes('isBureaucrat() && resource.data.uid is string'));
    assert.ok(/match \/users\/\{userId\}[\s\S]*?allow list:\s*if isBureaucrat\(\);/.test(rulesSrc));
    assert.ok(/match \/user_moderation\/\{userId\}[\s\S]*?allow list:\s*if isBureaucrat\(\);/.test(rulesSrc));
    assert.ok(/match \/world_online_stages\/\{mapKey\}[\s\S]*?allow list:\s*if isBureaucrat\(\);/.test(rulesSrc));
    assert.ok(/match \/world_online_worlds\/\{worldKey\}[\s\S]*?allow list:\s*if isBureaucrat\(\);/.test(rulesSrc));
    assert.ok(/match \/game_extensions\/\{registryId\}[\s\S]*?allow list:\s*if isBureaucrat\(\);/.test(rulesSrc));

    // 2. Classificação Firebase Explorer: coleções = Pasta, JSONs = Arquivo de Texto
    assert.equal(classifyFirebaseEntityKind('collection'), FIREBASE_FOLDER_CLASSIFICATION);
    assert.equal(classifyFirebaseEntityKind('subcollection'), FIREBASE_FOLDER_CLASSIFICATION);
    assert.equal(classifyFirebaseEntityKind('json_document'), FIREBASE_JSON_FILE_CLASSIFICATION);
    assert.equal(FIREBASE_FOLDER_CLASSIFICATION, 'Pasta');
    assert.equal(FIREBASE_JSON_FILE_CLASSIFICATION, 'Arquivo de Texto');
    assert.ok(FIREBASE_COLLECTIONS_CATALOG.some((c) => c.id === 'users' && c.classification === 'Pasta'));
    assert.ok(FIREBASE_COLLECTIONS_CATALOG.some((c) => c.id === 'user_moderation' && c.classification === 'Pasta'));
    assert.ok(FIREBASE_COLLECTIONS_CATALOG.some((c) => c.id === 'world_online_stages' && c.classification === 'Pasta'));

    const serialized = serializeFirestoreValueForJson({
      id: 'demo',
      createdAt: { toDate: () => new Date('2026-12-17T12:00:00.000Z') },
      nested: [{ flag: true }],
    }) as Record<string, unknown>;
    assert.equal(serialized.createdAt, '2026-12-17T12:00:00.000Z');

    // 3. Hierarquia Sistema > Extensões > Extensões e Extensões = Arquivo de Aplicação Editável
    const tree = buildSystemExtensionsFileTree({
      states: { ...DEFAULT_GAME_EXTENSION_STATES, multiplayer_sync: false },
      notes: 'Manutenção programada',
      updatedAtMs: 1700000000000,
    });
    assert.equal(tree.folders[SYSTEM_ROOT_FOLDER_ID].name, 'Sistema');
    assert.equal(tree.folders[SYSTEM_ROOT_FOLDER_ID].parentId, null);
    assert.equal(tree.folders[EXTENSIONS_PARENT_FOLDER_ID].name, 'Extensões');
    assert.equal(tree.folders[EXTENSIONS_PARENT_FOLDER_ID].parentId, SYSTEM_ROOT_FOLDER_ID);
    assert.equal(tree.folders[EXTENSIONS_INNER_FOLDER_ID].name, 'Extensões');
    assert.equal(tree.folders[EXTENSIONS_INNER_FOLDER_ID].parentId, EXTENSIONS_PARENT_FOLDER_ID);

    const crumbs = getSystemFolderBreadcrumbs(EXTENSIONS_INNER_FOLDER_ID, tree);
    assert.deepEqual(
      crumbs.map((c) => c.name),
      ['Sistema', 'Extensões', 'Extensões']
    );
    assert.equal(getSystemFolderDirectSubfolders(SYSTEM_ROOT_FOLDER_ID, tree)[0]?.name, 'Extensões');
    assert.equal(getSystemFolderDirectSubfolders(EXTENSIONS_PARENT_FOLDER_ID, tree)[0]?.name, 'Extensões');

    const appFiles = getSystemFolderApplicationFiles(EXTENSIONS_INNER_FOLDER_ID, tree);
    assert.equal(appFiles.length, GAME_EXTENSIONS_CATALOG.length);
    for (const file of appFiles) {
      assert.equal(file.classification, EXTENSION_APP_FILE_CLASSIFICATION);
      assert.equal(file.classification, 'Arquivo de Aplicação Editável');
      assert.ok(file.fullPath.startsWith('Sistema/Extensões/Extensões/'));
    }

    const editedParsed = parseEditableExtensionAppJson({
      rawJsonText: JSON.stringify({
        id: 'multiplayer_sync',
        enabled: true,
        adminNotes: 'Reativado via explorador',
      }),
      extensionId: 'multiplayer_sync',
      fallbackEnabled: false,
      fallbackNotes: '',
    });
    assert.equal(editedParsed.enabled, true);
    assert.equal(editedParsed.notes, 'Reativado via explorador');
    assert.throws(() =>
      parseEditableExtensionAppJson({
        rawJsonText: JSON.stringify({ id: 'outro_id', enabled: true }),
        extensionId: 'multiplayer_sync',
        fallbackEnabled: true,
        fallbackNotes: '',
      })
    );

    // 4. Componentes UI montam ambos os navegadores
    const adminPageSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/BureaucratAdminPage.tsx'), 'utf8');
    const extModalSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ExtensionsManagerModal.tsx'), 'utf8');
    assert.ok(adminPageSrc.includes('FirebaseDatabaseExplorer'));
    assert.ok(adminPageSrc.includes('ExtensionsOsExplorer'));
    assert.ok(adminPageSrc.includes("activeSection === 'database'"));
    assert.ok(extModalSrc.includes('ExtensionsOsExplorer'));
  });

  await test('GEW.12.C.1634.7EA & SMT.12.C.1631.7EA: Auditoria/Correção de Mapas (532 HEX + 18 Mundos) e Sandbox JSON', () => {
    // 1. Auditoria completa de todos os mapas HEX e mundos/submundos sem defeitos
    const report = auditAllGameMaps(HEX_LEVEL_LIST, getDefaultWorldMapJson());
    assert.equal(report.stagesChecked, HEX_LEVEL_LIST.length);
    assert.equal(report.stagesWithErrors, 0, 'Nenhum mapa HEX deve conter erros de configuração');
    assert.equal(report.stagesWithWarnings, 0, 'Nenhum mapa HEX deve conter avisos de configuração');
    assert.equal(report.islandsChecked, 18);
    assert.equal(report.islandsWithErrors, 0, 'Nenhum mundo/submundo deve conter erros de topologia');
    assert.equal(report.totalErrors, 0);
    assert.equal(report.totalWarnings, 0);
    assert.equal(report.autoFixableCount, 0);

    // 2. Parser preserva warps com hitbox deslocada em 1 bloco em vez de descartá-los
    const sampleWithOffsetPipe = createBlankCustomLevel('OFFSET PIPE', 'overworld', 40);
    sampleWithOffsetPipe.tiles[11][10] = { type: 'pipe_top_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
    sampleWithOffsetPipe.tiles[11][11] = { type: 'pipe_top_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
    sampleWithOffsetPipe.tiles[12][10] = { type: 'pipe_body_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
    sampleWithOffsetPipe.tiles[12][11] = { type: 'pipe_body_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
    sampleWithOffsetPipe.pipeWarps = [
      {
        from: { x: 160, y: 176, width: 32, height: 16 }, // colocado sobre a boca (row 11) em vez de acima (row 10)
        toLevel: 'hex:0105',
        targetHex: '0105',
        toPos: { x: 48, y: 192 },
        type: 'down',
      },
    ];
    const aligned = repairPipeWarpHitboxesInLevel(sampleWithOffsetPipe);
    assert.equal(aligned.repairedCount, 1);
    assert.equal(aligned.warps[0].from.y, 160);

    const reimported = parseImportedLevelFile(serializeLevelToFileJson(sampleWithOffsetPipe));
    assert.equal(reimported.pipeWarps?.length, 1, 'Parser deve realinhar e preservar warp deslocado em 1 bloco');
    assert.equal(reimported.pipeWarps?.[0].from.y, 160);

    // 3. Auto-reparo de configurações inválidas (timeLimit, bgColor, marioStart bloqueado e warp deslocado)
    const broken = structuredClone(sampleWithOffsetPipe);
    broken.timeLimit = 10;
    broken.bgColor = 'invalido';
    broken.tiles[12][3] = { type: 'brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
    broken.marioStart = { x: 48, y: 192 };
    const preAudit = auditLevelConfiguration(broken);
    assert.ok(preAudit.errorsCount >= 3, 'Auditoria deve detectar defeitos críticos');
    const repaired = repairLevelConfigurationDefects(broken);
    assert.ok(repaired.fixesApplied.length >= 4);
    assert.equal(repaired.level.timeLimit, 60);
    assert.match(repaired.level.bgColor, /^#[0-9a-fA-F]{6}$/);
    assert.equal(repaired.level.pipeWarps?.[0].from.y, 160);
    const postAudit = auditLevelConfiguration(repaired.level);
    assert.equal(postAudit.errorsCount, 0);

    // 4. Integração UI do Sandbox de Mapas, Diagnóstico Admin e Central de Updates
    const sandboxSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MapSandboxModal.tsx'), 'utf8');
    const auditPanelSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MapConfigAuditPanel.tsx'), 'utf8');
    const gameCanvasSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GameCanvas.tsx'), 'utf8');
    const adminPageSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/BureaucratAdminPage.tsx'), 'utf8');

    assert.ok(sandboxSrc.includes('serializeLevelToFileJson') && sandboxSrc.includes('Exportar JSON'));
    assert.ok(sandboxSrc.includes('auditLevelConfiguration') && sandboxSrc.includes('repairLevelConfigurationDefects'));
    assert.ok(auditPanelSrc.includes('auditAllGameMaps') && auditPanelSrc.includes('GEW.12.C.1634.7EA'));
    assert.ok(gameCanvasSrc.includes('MapSandboxModal') && gameCanvasSrc.includes('SANDBOX'));
    assert.ok(adminPageSrc.includes('MapConfigAuditPanel') && adminPageSrc.includes("activeSection === 'mapAudit'"));
    assert.ok(parseCentralReportUpdateId('GEW.12.C.1634.7EA'));
    assert.ok(parseCentralReportUpdateId('SMT.12.C.1631.7EA'));
  });

  console.log(`\nResultado final: ${passed} testes aprovados, 0 falhas.`);
}

main()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('\n[FAIL] Erro na suíte de regressão:', err);
    process.exit(1);
  });
