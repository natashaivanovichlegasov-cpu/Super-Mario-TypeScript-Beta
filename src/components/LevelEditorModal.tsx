/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Eraser,
  Flag,
  Grid,
  Hammer,
  Layers,
  Pencil,
  Play,
  Plus,
  Copy,
  Trash2,
  UserCheck,
  X,
  ZoomIn,
  ZoomOut,
  EyeOff,
  Sparkles,
  Download,
  Home,
  Shield,
  AlertTriangle,
  Upload,
  FileDown,
  Undo2,
  Redo2,
  ListOrdered,
  ArrowUp,
  ArrowDown,
  Crown,
  Square,
  PaintBucket,
  Pipette,
  ClipboardPaste,
  SlidersHorizontal,
  ArrowRightLeft,
  Columns,
  Eye,
  Music,
  Milestone,
  CloudUpload,
  Globe,
  LogIn,
  LogOut,
  Map as MapIcon,
  ArrowLeft,
  ArrowRight,
  FlipHorizontal,
  Replace,
  Slash,
  Stamp,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  List,
  Palette,
  Frame,
  BarChart3,
  Code2,
  Compass,
  Wind,
  Snowflake,
  Moon,
  MoveHorizontal,
  Waves,
  TimerOff,
  CheckCircle2,
  HelpCircle,
  Search,
  Coins,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  formatFirebaseUploadError,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuth,
} from '../firebase.ts';
import { tGame } from '../game/translator.ts';
import {
  COMMUNITY_DESC_MAX_LEN,
  COMMUNITY_TITLE_MAX_LEN,
  uploadJsonLevelToFirebase,
  uploadLevelToFirebase,
} from '../game/communityLevels.ts';
import {
  checkIsBureaucrat,
  getCanonicalWorldOnlineStageChoices,
  normalizeWorldOnlineKey,
  uploadWorldOnlineStage,
  uploadWorldOnlineStageFromJsonText,
  uploadWorldOnlineWorld,
} from '../game/worldOnline.ts';
import {
  AutoScrollMode,
  BgParallaxMode,
  BlockTile,
  CarryableKind,
  EDITOR_MAX_LEVEL_WIDTH,
  EnemyType,
  ItemContent,
  LevelData,
  MESSAGE_BLOCK_MAX_LEN,
  MarioPower,
  SecondaryEntrance,
  SmwSwitchColor,
  StageEntryConditionKind,
  StageEntryConditionRule,
  StageEntryContext,
  StageEntryEffectKind,
  TileType,
  WindMode,
} from '../game/types.ts';
import { EnemySpawnManager } from '../game/enemySpawnManager.ts';
import {
  EDITOR_MAX_CARRYABLES,
  EDITOR_MAX_COINS,
  EDITOR_MAX_CUSTOM_LEVELS,
  EDITOR_MAX_ENEMIES,
  EDITOR_MAX_FLOATING_PLATFORMS,
  EDITOR_MAX_KEYHOLES,
  EDITOR_MAX_SECONDARY_ENTRANCES,
  EDITOR_MAX_TOTAL_ENTITIES,
  EDITOR_MAX_YOSHIS,
  KEY_CAVE_PIPE_TARGET,
  STAGE_W_COINS_COUNT,
  TerrainPresetId,
  adaptLevelTilesToTheme,
  applyTerrainPresetToLevel,
  clearLevelScreenAt,
  clearLevelSprites,
  cloneLevelData,
  computeLevelStatistics,
  convertScreenCoinsAndBlocks,
  createBlankCustomLevel,
  createSecretVault,
  createWorld1_1,
  createWorld1_2,
  createWorld1_4,
  createWorld2_2,
  createWorldGhostHouse,
  deleteLevelColumnAt,
  deleteLevelScreenAt,
  describeStageEntryEffect,
  describeStageEntryRule,
  fillScreenStructure,
  flipScreenEnemiesFacing,
  getCustomLevelEntityCounts,
  getExportLevelFilename,
  insertLevelColumnAt,
  insertLevelScreenAt,
  inspectLevelForWorldMode,
  isCastleStageForYoshi,
  isGhostOutsideExitDoorWarp,
  isSurfaceExitPipeWarp,
  mirrorLevelHorizontally,
  mirrorLevelScreenAt,
  parseImportedLevelFile,
  placeGhostDoorInLevel,
  placeKeyCavePipeInLevel,
  placeMidwayCheckpointInLevel,
  placeSecondaryEntranceInLevel,
  placeSurfaceExitPipeInLevel,
  placeWCoinInLevel,
  placeWarpPipeInLevel,
  pruneGhostDoorWarps,
  pruneKeyCavePipeWarps,
  replaceTileTypeInLevel,
  replaceTileTypeInScreen,
  sanitizeCustomLevelEntities,
  sanitizeMessageBlockText,
  serializeLevelToFileJson,
  shiftLevelTiles,
  swapLevelScreens,
  validateLevelPlayability,
  normalizeHexLevelCode,
  formatHexCoord,
  parseHexCoord,
} from '../game/levels.ts';
import {
  WORLD_STAGE_JSON_REGISTRY,
  HEX_LEVEL_LIST,
  SmwWorldMapJson,
  cloneWorldMapJson,
  createSmwWiki1SecretRoom,
  createSmwWikiWorldStage,
  getDefaultWorldMapJson,
  getWorldStageFilename,
  inspectHexLevelTarget,
  resolveHexLevelTarget,
} from '../game/smwWorldMap.ts';
import { WorldEditorPanel } from './WorldEditorPanel.tsx';
import { MidiComposerModal } from './MidiComposerModal.tsx';
import { SpriteAtlas } from '../game/sprites.ts';
import { SoundEngine } from '../game/audio.ts';
import { MIDI_MAX_FILE_BYTES, parseMidiFileToCustomBgm } from '../game/midiBgm.ts';
import {
  CloudMidiTrackRecord,
  downloadAndCompileCloudMidiTrack,
  fetchPublishedCloudMidiTracks,
  subscribePublishedCloudMidiTracks,
  triggerDownloadCompiledMidiFile,
  uploadCustomMidiJsonToCloud,
  uploadMidiFileToCloud,
} from '../game/cloudMidi.ts';
import {
  isFamilySafeModeEnabled,
  sanitizeItemContentForAgeRating,
} from '../game/ageRating.ts';

export const EDITOR_MAX_HISTORY = 35;
const EDITOR_MAX_CANVAS_BACKING_WIDTH = 2048;
const CORE_HEX_LEVELS = HEX_LEVEL_LIST.filter(item => !item.isExampleMap && !item.isSecondaryMap);
const EXAMPLE_HEX_LEVELS = HEX_LEVEL_LIST.filter(item => Boolean(item.isExampleMap));
const SECONDARY_HEX_LEVELS = HEX_LEVEL_LIST.filter(item => Boolean(item.isSecondaryMap));

interface LevelEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  customLevels: LevelData[];
  activeCustomLevelId: string | null;
  onUpdateCustomLevels: (levels: LevelData[], activeId: string | null) => void;
  onPlayLevel: (
    level: LevelData,
    options?: { immortality?: boolean; entryOverrides?: Partial<StageEntryContext> }
  ) => void;
  customCampaignIds?: string[];
  onUpdateCustomCampaignIds?: (ids: string[]) => void;
  onPlayCampaign?: (levels: LevelData[], options?: { immortality?: boolean }) => void;
  onBackToMainMenu?: () => void;
  editorImmortality?: boolean;
  onToggleEditorImmortality?: (enabled: boolean) => void;
  onOpenCommunityMode?: () => void;
  worldMapConfig?: SmwWorldMapJson;
  onApplyWorldMapJson?: (
    world: SmwWorldMapJson,
    openWorldMode?: boolean,
    focusTarget?: { islandId?: string; nodeId?: string }
  ) => void;
  onResetWorldMapJson?: () => void;
  isFamilySafeMode?: boolean;
}

type EditorBrushKind =
  | { kind: 'erase' }
  | { kind: 'mario_start' }
  | { kind: 'secondary_entrance' }
  | { kind: 'yoshi' }
  | { kind: 'carryable'; carryKind: CarryableKind }
  | { kind: 'keyhole' }
  | { kind: 'coin' }
  | { kind: 'w_coin' }
  | { kind: 'checkpoint' }
  | { kind: 'tile'; tileType: TileType; content?: ItemContent; invisible?: boolean }
  | { kind: 'pipe'; height: 2 | 3 | 4; withPiranha?: boolean }
  | { kind: 'pipe_key_cave'; height: 2 | 3 | 4 }
  | { kind: 'pipe_surface_exit'; height: 2 | 3 | 4 }
  | { kind: 'pipe_warp_map'; dir: 'down' | 'right' | 'left'; height: 2 | 3 | 4 }
  | { kind: 'ghost_door'; mode: 'outside_exit' | 'map' }
  | { kind: 'flagpole_goal' }
  | { kind: 'floating_platform'; axis: 'horizontal' | 'vertical' | 'bob' }
  | { kind: 'enemy'; enemyType: EnemyType };

type EditorToolMode =
  | 'pencil'
  | 'rect'
  | 'frame'
  | 'line'
  | 'fill'
  | 'eyedropper'
  | 'inspect'
  | 'copy'
  | 'paste';
type EditorActiveLayer = 'all' | 'blocks' | 'entities';

function getBresenhamCells(x0: number, y0: number, x1: number, y1: number): { tx: number; ty: number }[] {
  const cells: { tx: number; ty: number }[] = [];
  let cx = x0;
  let cy = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let safety = 0;
  while (safety++ < 512) {
    cells.push({ tx: cx, ty: cy });
    if (cx === x1 && cy === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
  return cells;
}

interface RegionClipboard {
  width: number;
  height: number;
  tiles: (BlockTile | null)[][];
  coins: { dx: number; dy: number }[];
  enemies: { type: EnemyType; dx: number; dy: number }[];
}

type PaletteTab = 'blocks' | 'items' | 'enemies' | 'special';

interface PaletteOption {
  id: string;
  label: string;
  brush: EditorBrushKind;
  tab: PaletteTab;
  preview: () => HTMLCanvasElement | null;
  requiresTheme?: LevelData['theme'];
}

const SMW_PALETTE_SWATCHES: { label: string; color: string }[] = [
  { label: 'Dia SMW', color: '#5c94fc' },
  { label: 'Noite Estrelada', color: '#0c1438' },
  { label: 'Pôr-do-Sol', color: '#c85840' },
  { label: 'Deserto Dourado', color: '#f4a848' },
  { label: 'Neve / Geleira', color: '#74b8f8' },
  { label: 'Céu das Nuvens', color: '#58b4fc' },
  { label: 'Floresta Verde', color: '#1b5a38' },
  { label: 'Vulcão Carmesim', color: '#280a0c' },
  { label: 'Caverna', color: '#000000' },
  { label: 'Abismo Marinho', color: '#1840b8' },
  { label: 'Castelo', color: '#140406' },
  { label: 'Mansão', color: '#120822' },
];

const SpriteIcon: React.FC<{ getCanvas: () => HTMLCanvasElement | null; size?: number }> = ({
  getCanvas,
  size = 24,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const target = ref.current;
    const src = getCanvas();
    if (!target || !src) return;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, target.width, target.height);
    const scale = Math.min(target.width / src.width, target.height / src.height);
    const dw = src.width * scale;
    const dh = src.height * scale;
    const dx = (target.width - dw) / 2;
    const dy = (target.height - dh) / 2;
    ctx.drawImage(src, dx, dy, dw, dh);
  }, [getCanvas]);

  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      className="shrink-0"
      style={{ imageRendering: 'pixelated' }}
    />
  );
};

const THEME_BG_COLORS: Record<LevelData['theme'], string> = {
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
  star_world: '#140c40',
};

const ITEM_CONTENT_OPTIONS: { value: ItemContent; label: string }[] = [
  { value: 'coin', label: 'Moeda' },
];

const hasValidStageGoal = (level: LevelData): boolean => {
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
};

export const LevelEditorModal: React.FC<LevelEditorModalProps> = ({
  isOpen,
  onClose,
  customLevels,
  activeCustomLevelId,
  onUpdateCustomLevels,
  onPlayLevel,
  customCampaignIds,
  onUpdateCustomCampaignIds,
  onPlayCampaign,
  onBackToMainMenu,
  editorImmortality = false,
  onToggleEditorImmortality,
  onOpenCommunityMode,
  worldMapConfig,
  onApplyWorldMapJson,
  onResetWorldMapJson,
  isFamilySafeMode,
}) => {
  const safeMode = isFamilySafeMode ?? isFamilySafeModeEnabled();
  const atlas = useMemo(() => SpriteAtlas.get(), []);
  const keyCavePipePreview = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const cctx = c.getContext('2d');
    if (!cctx) return null;
    cctx.imageSmoothingEnabled = false;
    cctx.drawImage(atlas.pipeTopLeft, 0, 2, 16, 16);
    cctx.drawImage(atlas.pipeTopRight, 8, 2, 16, 16);
    cctx.drawImage(atlas.itemKey, 10, 10, 13, 13);
    return c;
  }, [atlas]);
  const surfaceExitPipePreview = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const cctx = c.getContext('2d');
    if (!cctx) return null;
    cctx.imageSmoothingEnabled = false;
    cctx.drawImage(atlas.pipeTopLeft, 0, 4, 16, 16);
    cctx.drawImage(atlas.pipeTopRight, 8, 4, 16, 16);
    cctx.fillStyle = '#38bdf8';
    cctx.fillRect(9, 1, 6, 6);
    cctx.fillStyle = '#ffffff';
    cctx.fillRect(11, 2, 2, 4);
    cctx.fillRect(10, 3, 4, 1);
    return c;
  }, [atlas]);
  const ghostDoorOutsidePreview = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const cctx = c.getContext('2d');
    if (!cctx) return null;
    cctx.imageSmoothingEnabled = false;
    cctx.drawImage(atlas.ghostDoorTop, 4, 0, 12, 12);
    cctx.drawImage(atlas.ghostDoorBottom, 4, 12, 12, 12);
    cctx.fillStyle = '#10b981';
    cctx.fillRect(15, 2, 8, 8);
    cctx.fillStyle = '#ffffff';
    cctx.fillRect(18, 4, 3, 2);
    cctx.fillRect(19, 3, 2, 4);
    return c;
  }, [atlas]);
  const ghostDoorMapPreview = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const cctx = c.getContext('2d');
    if (!cctx) return null;
    cctx.imageSmoothingEnabled = false;
    cctx.drawImage(atlas.ghostDoorTop, 4, 0, 12, 12);
    cctx.drawImage(atlas.ghostDoorBottom, 4, 12, 12, 12);
    cctx.fillStyle = '#9333ea';
    cctx.fillRect(15, 2, 8, 8);
    cctx.fillStyle = '#fde047';
    cctx.fillRect(17, 4, 4, 1);
    cctx.fillRect(17, 7, 4, 1);
    return c;
  }, [atlas]);
  const warpPipeMapPreview = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const cctx = c.getContext('2d');
    if (!cctx) return null;
    cctx.imageSmoothingEnabled = false;
    cctx.drawImage(atlas.pipeTopLeft, 0, 4, 16, 16);
    cctx.drawImage(atlas.pipeTopRight, 8, 4, 16, 16);
    cctx.fillStyle = '#a855f7';
    cctx.fillRect(8, 0, 8, 7);
    cctx.fillStyle = '#fde047';
    cctx.fillRect(10, 2, 4, 3);
    return c;
  }, [atlas]);
  const warpPipeHorizPreview = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const cctx = c.getContext('2d');
    if (!cctx) return null;
    cctx.imageSmoothingEnabled = false;
    cctx.drawImage(atlas.pipeHorizTop, 0, 2, 16, 12);
    cctx.drawImage(atlas.pipeHorizBottom, 0, 12, 16, 12);
    cctx.fillStyle = '#a855f7';
    cctx.fillRect(15, 7, 8, 8);
    cctx.fillStyle = '#fde047';
    cctx.fillRect(17, 10, 4, 2);
    return c;
  }, [atlas]);
  const secondaryEntrancePreview = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const cctx = c.getContext('2d');
    if (!cctx) return null;
    cctx.fillStyle = '#083344';
    cctx.fillRect(2, 2, 20, 20);
    cctx.strokeStyle = '#22d3ee';
    cctx.lineWidth = 2;
    cctx.strokeRect(2, 2, 20, 20);
    cctx.fillStyle = '#67e8f9';
    cctx.font = 'bold 10px monospace';
    cctx.textAlign = 'center';
    cctx.textBaseline = 'middle';
    cctx.fillText('E#', 12, 13);
    return c;
  }, []);
  const warpPipeHorizLeftPreview = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const cctx = c.getContext('2d');
    if (!cctx) return null;
    cctx.imageSmoothingEnabled = false;
    cctx.drawImage(atlas.pipeHorizRightTop, 8, 2, 16, 12);
    cctx.drawImage(atlas.pipeHorizRightBottom, 8, 12, 16, 12);
    cctx.fillStyle = '#a855f7';
    cctx.fillRect(1, 7, 8, 8);
    cctx.fillStyle = '#fde047';
    cctx.fillRect(3, 10, 4, 2);
    return c;
  }, [atlas]);
  const wCoinPreview = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const cctx = c.getContext('2d');
    if (!cctx) return null;
    cctx.fillStyle = '#f8d838';
    cctx.beginPath();
    cctx.arc(12, 12, 9, 0, Math.PI * 2);
    cctx.fill();
    cctx.strokeStyle = '#92400e';
    cctx.lineWidth = 2;
    cctx.stroke();
    cctx.fillStyle = '#78350f';
    cctx.font = 'bold 11px monospace';
    cctx.textAlign = 'center';
    cctx.fillText('W', 12, 16);
    return c;
  }, []);
  const midwayPreview = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const cctx = c.getContext('2d');
    if (!cctx) return null;
    cctx.fillStyle = '#dce4f2';
    cctx.fillRect(4, 3, 3, 19);
    cctx.fillRect(17, 3, 3, 19);
    cctx.fillStyle = '#f8d838';
    cctx.fillRect(3, 1, 5, 3);
    cctx.fillRect(16, 1, 5, 3);
    cctx.fillStyle = '#ffffff';
    cctx.fillRect(6, 11, 12, 3);
    cctx.fillStyle = '#ef4444';
    cctx.fillRect(8, 12, 8, 1);
    return c;
  }, []);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasWrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPaintedCellRef = useRef<string | null>(null);
  const dragEraseModeRef = useRef(false);
  const strokeSnapshotRef = useRef<LevelData | null>(null);
  const strokeCommittedRef = useRef(false);
  const nameUndoArmedRef = useRef(true);
  const rectDragStartRef = useRef<{ tx: number; ty: number } | null>(null);

  const undoStacksRef = useRef<Map<string, LevelData[]>>(new Map());
  const redoStacksRef = useRef<Map<string, LevelData[]>>(new Map());
  const [historyRevision, setHistoryRevision] = useState(0);
  const [internalCampaignIds, setInternalCampaignIds] = useState<string[]>([]);
  const [showCampaignPanel, setShowCampaignPanel] = useState(false);
  const [showHeaderPanel, setShowHeaderPanel] = useState(false);
  const [showExitsPanel, setShowExitsPanel] = useState(false);
  const [showSpritesPanel, setShowSpritesPanel] = useState(false);
  const [showStatsPanel, setShowStatsPanel] = useState(false);
  const [showJsonHexPanel, setShowJsonHexPanel] = useState(false);
  const [showValidatorPanel, setShowValidatorPanel] = useState(false);
  const [rawJsonDraft, setRawJsonDraft] = useState('');
  const [swapScreenTarget, setSwapScreenTarget] = useState<number>(1);
  const [scopedScreenReplace, setScopedScreenReplace] = useState(false);
  const [inspectorReplaceTile, setInspectorReplaceTile] = useState<TileType>('brick');
  const [lastCopiedRect, setLastCopiedRect] = useState<{
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  } | null>(null);
  const [terrainPreset, setTerrainPreset] = useState<TerrainPresetId>('flat');
  const [pendingCampaignStart, setPendingCampaignStart] = useState(false);

  const [toolMode, setToolMode] = useState<EditorToolMode>('pencil');
  const [activeLayer, setActiveLayer] = useState<EditorActiveLayer>('all');
  const [rectSelection, setRectSelection] = useState<{
    startTx: number;
    startTy: number;
    endTx: number;
    endTy: number;
    erase: boolean;
  } | null>(null);
  const [lineSelection, setLineSelection] = useState<{
    startTx: number;
    startTy: number;
    endTx: number;
    endTy: number;
    erase: boolean;
  } | null>(null);
  const [regionClipboard, setRegionClipboard] = useState<RegionClipboard | null>(null);

  const [selectedBrushId, setSelectedBrushId] = useState<string>('tile_brick');
  const [questionContent, setQuestionContent] = useState<ItemContent>('coin');
  const [invisibleBlock, setInvisibleBlock] = useState(false);
  const [messageBlockDraft, setMessageBlockDraft] = useState<string>(
    'BEM-VINDO AO SUPER MARIO WORLD! BOA SORTE NA FASE!'
  );
  const [selectedTileCoord, setSelectedTileCoord] = useState<{ tx: number; ty: number } | null>(null);
  const [doorTargetMapId, setDoorTargetMapId] = useState<string>('hex:00D2');
  const [doorTargetHex, setDoorTargetHex] = useState<string>('00D2');
  const [warpPipeTargetMapId, setWarpPipeTargetMapId] = useState<string>('hex:00D0');
  const [warpPipeTargetHex, setWarpPipeTargetHex] = useState<string>('00D0');
  const [warpPipeEntryMode, setWarpPipeEntryMode] = useState<'normal' | 'pipe'>('pipe');
  const [warpPipeDestDir, setWarpPipeDestDir] = useState<'up' | 'down' | 'left' | 'right'>('up');
  const [warpPipeDestX, setWarpPipeDestX] = useState<number>(3);
  const [warpPipeDestY, setWarpPipeDestY] = useState<number>(12);
  const [hexStageLoaderInput, setHexStageLoaderInput] = useState<string>('0105');
  const [activeTab, setActiveTab] = useState<PaletteTab>('blocks');
  const [cellSize, setCellSize] = useState<16 | 24 | 32>(24);
  const [showGrid, setShowGrid] = useState(true);
  const [showScreenGuides, setShowScreenGuides] = useState(true);
  const [showHexCoordsOverlay, setShowHexCoordsOverlay] = useState(false);
  const [showShortcutsHelp, setShowShortcutsHelp] = useState(false);
  const [showPaletteRail, setShowPaletteRail] = useState(true);
  const [paletteSearch, setPaletteSearch] = useState('');
  const [showSpritesLayer, setShowSpritesLayer] = useState(true);
  const [showExitsOverlay, setShowExitsOverlay] = useState(true);
  const [hoverCell, setHoverCell] = useState<{ tx: number; ty: number } | null>(null);
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [statusError, setStatusError] = useState<string>('');
  const [localImmortality, setLocalImmortality] = useState(editorImmortality);
  const [showMissingGoalAlert, setShowMissingGoalAlert] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isBureaucrat, setIsBureaucrat] = useState(false);
  const [showCloudPublishModal, setShowCloudPublishModal] = useState(false);
  const [cloudTitleInput, setCloudTitleInput] = useState('');
  const [cloudDescInput, setCloudDescInput] = useState('');
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudError, setCloudError] = useState('');
  const [cloudSuccess, setCloudSuccess] = useState('');
  const cloudFileInputRef = useRef<HTMLInputElement | null>(null);
  const worldOnlineFileInputRef = useRef<HTMLInputElement | null>(null);
  const worldOnlineMidiInputRef = useRef<HTMLInputElement | null>(null);
  const midiFileInputRef = useRef<HTMLInputElement | null>(null);
  const cloudMidiUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [isPreviewingMidi, setIsPreviewingMidi] = useState(false);
  const isPreviewingMidiRef = useRef(false);
  const [cloudMidiTracks, setCloudMidiTracks] = useState<CloudMidiTrackRecord[]>([]);
  const [cloudMidiBusy, setCloudMidiBusy] = useState(false);
  const [showMidiComposerModal, setShowMidiComposerModal] = useState(false);
  const [worldOnlineTargetKey, setWorldOnlineTargetKey] = useState('wiki-1-overworld');
  const [worldOnlinePendingMidi, setWorldOnlinePendingMidi] = useState<
    LevelData['customMidiBgm'] | null
  >(null);
  const [editorSurface, setEditorSurface] = useState<'level' | 'world'>('level');
  const [enemyFacing, setEnemyFacing] = useState<'left' | 'right'>('left');
  const [replaceFromTile, setReplaceFromTile] = useState<TileType>('brick');
  const [replaceToTile, setReplaceToTile] = useState<TileType>('hard_block');
  const [activeScreenIdx, setActiveScreenIdx] = useState<number>(0);
  const [worldDraft, setWorldDraft] = useState<SmwWorldMapJson>(() =>
    worldMapConfig ? cloneWorldMapJson(worldMapConfig) : getDefaultWorldMapJson()
  );
  const [smb3AssignIslandId, setSmb3AssignIslandId] = useState<string>('wikiworld');
  const [smb3AssignNodeId, setSmb3AssignNodeId] = useState<string>('wiki-1-overworld');
  const [smb3AssignHex, setSmb3AssignHex] = useState<string>('0105');
  const [entryCondKind, setEntryCondKind] = useState<StageEntryConditionKind>('with_yoshi');
  const [entryCondPower, setEntryCondPower] = useState<MarioPower>('fire');
  const [entryCondSwitchColor, setEntryCondSwitchColor] = useState<SmwSwitchColor>('yellow');
  const [entryCondCoins, setEntryCondCoins] = useState<number>(20);
  const [entryCondEffects, setEntryCondEffects] = useState<StageEntryEffectKind[]>(['no_coins']);
  const [entryCondBlockType, setEntryCondBlockType] = useState<'brick' | 'hard_block' | 'turn_block'>('brick');
  const [testEntryOnYoshi, setTestEntryOnYoshi] = useState<boolean>(false);
  const [testEntryPower, setTestEntryPower] = useState<'auto' | MarioPower>('auto');
  const [testEntryCoins, setTestEntryCoins] = useState<number>(0);
  const [testEntryYellowSwitch, setTestEntryYellowSwitch] = useState<'auto' | 'on' | 'off'>('auto');
  const worldUndoRef = useRef<SmwWorldMapJson[]>([]);
  const worldRedoRef = useRef<SmwWorldMapJson[]>([]);
  const [worldHistoryRev, setWorldHistoryRev] = useState(0);

  useEffect(() => {
    if (worldMapConfig) {
      setWorldDraft(cloneWorldMapJson(worldMapConfig));
    }
  }, [worldMapConfig]);

  useEffect(() => {
    let active = true;
    const unsub = subscribeAuth(user => {
      setAuthUser(user);
      if (!user) {
        setIsBureaucrat(false);
      } else {
        void checkIsBureaucrat().then(ok => {
          if (active) setIsBureaucrat(ok);
        });
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    void fetchPublishedCloudMidiTracks(50)
      .then(tracks => {
        if (active) setCloudMidiTracks(tracks);
      })
      .catch(() => {
        // Offline or unreachable: keep empty list so fallback works silently
      });
    const unsub = subscribePublishedCloudMidiTracks(
      tracks => {
        if (active) setCloudMidiTracks(tracks);
      },
      () => {
        // Ignore snapshot errors when offline; fallback plays default sound
      },
      50
    );
    return () => {
      active = false;
      unsub();
    };
  }, [isOpen]);

  const effectiveCampaignIds = customCampaignIds ?? internalCampaignIds;
  const setEffectiveCampaignIds = useCallback(
    (nextIds: string[]) => {
      if (onUpdateCustomCampaignIds) {
        onUpdateCustomCampaignIds(nextIds);
      } else {
        setInternalCampaignIds(nextIds);
      }
    },
    [onUpdateCustomCampaignIds]
  );

  const campaignLevels = useMemo(() => {
    const byId = new Map(customLevels.map(l => [l.id, l]));
    return effectiveCampaignIds
      .map(id => byId.get(id))
      .filter((lvl): lvl is LevelData => Boolean(lvl));
  }, [customLevels, effectiveCampaignIds]);

  useEffect(() => {
    setLocalImmortality(editorImmortality);
  }, [editorImmortality]);

  // Ensure at least one temporary in-memory level exists when opening the editor
  useEffect(() => {
    if (!isOpen) return;
    if (customLevels.length === 0) {
      const initial = createBlankCustomLevel('MINHA FASE 1', 'overworld', 100);
      onUpdateCustomLevels([initial], initial.id);
    } else if (!activeCustomLevelId || !customLevels.some(l => l.id === activeCustomLevelId)) {
      onUpdateCustomLevels(customLevels, customLevels[0].id);
    }
  }, [isOpen, customLevels, activeCustomLevelId, onUpdateCustomLevels]);

  const currentLevel = useMemo(() => {
    return customLevels.find(l => l.id === activeCustomLevelId) || customLevels[0] || null;
  }, [customLevels, activeCustomLevelId]);

  const currentLevelId = currentLevel?.id ?? '';
  const canUndo = useMemo(() => {
    void historyRevision;
    return currentLevelId ? (undoStacksRef.current.get(currentLevelId)?.length ?? 0) > 0 : false;
  }, [currentLevelId, historyRevision]);

  const canRedo = useMemo(() => {
    void historyRevision;
    return currentLevelId ? (redoStacksRef.current.get(currentLevelId)?.length ?? 0) > 0 : false;
  }, [currentLevelId, historyRevision]);

  const notify = useCallback((msg: string) => {
    setStatusError('');
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice(prev => (prev === msg ? '' : prev));
    }, 2600);
  }, []);

  const notifyError = useCallback((msg: string) => {
    setStatusNotice('');
    setStatusError(msg);
    setTimeout(() => {
      setStatusError(prev => (prev === msg ? '' : prev));
    }, 4000);
  }, []);

  const stopMidiPreview = useCallback(() => {
    if (isPreviewingMidiRef.current) {
      isPreviewingMidiRef.current = false;
      SoundEngine.get().stopMusic();
    }
    setIsPreviewingMidi(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopMidiPreview();
    }
  }, [isOpen, stopMidiPreview]);

  useEffect(() => {
    if (!isOpen) {
      setShowMidiComposerModal(false);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      stopMidiPreview();
    };
  }, [stopMidiPreview]);

  useEffect(() => {
    stopMidiPreview();
    setShowMidiComposerModal(false);
    setLastCopiedRect(null);
  }, [currentLevelId, stopMidiPreview]);

  const pushUndoSnapshot = useCallback((snapshot: LevelData) => {
    const stack = undoStacksRef.current.get(snapshot.id) || [];
    stack.push(cloneLevelData(snapshot));
    if (stack.length > EDITOR_MAX_HISTORY) {
      stack.splice(0, stack.length - EDITOR_MAX_HISTORY);
    }
    undoStacksRef.current.set(snapshot.id, stack);
    redoStacksRef.current.set(snapshot.id, []);
    setHistoryRevision(r => r + 1);
  }, []);

  const handleUndo = useCallback(() => {
    if (!currentLevel) return;
    const stack = undoStacksRef.current.get(currentLevel.id);
    if (!stack || stack.length === 0) return;
    const previous = stack.pop()!;
    const redoStack = redoStacksRef.current.get(currentLevel.id) || [];
    redoStack.push(cloneLevelData(currentLevel));
    if (redoStack.length > EDITOR_MAX_HISTORY) {
      redoStack.splice(0, redoStack.length - EDITOR_MAX_HISTORY);
    }
    redoStacksRef.current.set(currentLevel.id, redoStack);
    setHistoryRevision(r => r + 1);
    const nextList = customLevels.map(l => (l.id === currentLevel.id ? previous : l));
    onUpdateCustomLevels(nextList, currentLevel.id);
    notify('Desfeito (Ctrl+Z)');
  }, [currentLevel, customLevels, onUpdateCustomLevels, notify]);

  const handleRedo = useCallback(() => {
    if (!currentLevel) return;
    const redoStack = redoStacksRef.current.get(currentLevel.id);
    if (!redoStack || redoStack.length === 0) return;
    const restored = redoStack.pop()!;
    const undoStack = undoStacksRef.current.get(currentLevel.id) || [];
    undoStack.push(cloneLevelData(currentLevel));
    if (undoStack.length > EDITOR_MAX_HISTORY) {
      undoStack.splice(0, undoStack.length - EDITOR_MAX_HISTORY);
    }
    undoStacksRef.current.set(currentLevel.id, undoStack);
    setHistoryRevision(r => r + 1);
    const nextList = customLevels.map(l => (l.id === currentLevel.id ? restored : l));
    onUpdateCustomLevels(nextList, currentLevel.id);
    notify('Refeito (Ctrl+Y)');
  }, [currentLevel, customLevels, onUpdateCustomLevels, notify]);

  const handleChangeWorldDraft = useCallback(
    (updater: (draft: SmwWorldMapJson) => void, recordUndo = true) => {
      setWorldDraft(prev => {
        if (recordUndo) {
          worldUndoRef.current.push(cloneWorldMapJson(prev));
          if (worldUndoRef.current.length > EDITOR_MAX_HISTORY) {
            worldUndoRef.current.shift();
          }
          worldRedoRef.current = [];
          setWorldHistoryRev(r => r + 1);
        }
        const next = cloneWorldMapJson(prev);
        updater(next);
        return next;
      });
    },
    []
  );

  const handleWorldUndo = useCallback(() => {
    const prev = worldUndoRef.current.pop();
    if (!prev) return;
    setWorldDraft(curr => {
      worldRedoRef.current.push(cloneWorldMapJson(curr));
      return prev;
    });
    setWorldHistoryRev(r => r + 1);
    notify('Ação do mundo desfeita (Ctrl+Z)');
  }, [notify]);

  const handleWorldRedo = useCallback(() => {
    const next = worldRedoRef.current.pop();
    if (!next) return;
    setWorldDraft(curr => {
      worldUndoRef.current.push(cloneWorldMapJson(curr));
      return next;
    });
    setWorldHistoryRev(r => r + 1);
    notify('Ação do mundo refeita (Ctrl+Y)');
  }, [notify]);

  // Keyboard shortcuts: Ctrl+Z / Cmd+Z (Undo), Ctrl+Y / Cmd+Shift+Z (Redo), Escape (Pencil), B/R/G/I/M/V/E/+/- (Lunar Magic)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inputType = target?.tagName === 'INPUT' ? (target as HTMLInputElement).type.toLowerCase() : '';
      const isTextEntry = Boolean(
        target &&
          ((target.tagName === 'INPUT' &&
            !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color'].includes(inputType)) ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      if (isTextEntry) return;

      if (e.key === 'Escape' && toolMode !== 'pencil') {
        e.preventDefault();
        setToolMode('pencil');
        setRectSelection(null);
        setLineSelection(null);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'z' && !e.shiftKey) {
          e.preventDefault();
          e.stopPropagation();
          if (editorSurface === 'world') {
            handleWorldUndo();
          } else {
            handleUndo();
          }
        } else if (lower === 'y' || (lower === 'z' && e.shiftKey)) {
          e.preventDefault();
          e.stopPropagation();
          if (editorSurface === 'world') {
            handleWorldRedo();
          } else {
            handleRedo();
          }
        }
        return;
      }

      if (editorSurface === 'level' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'b') {
          setToolMode('pencil');
        } else if (lower === 'r') {
          setToolMode('rect');
        } else if (lower === 'f') {
          setToolMode('frame');
        } else if (lower === 'l') {
          setToolMode('line');
        } else if (lower === 'g') {
          setToolMode('fill');
        } else if (lower === 'i') {
          setToolMode('eyedropper');
        } else if (lower === 's') {
          setToolMode('inspect');
        } else if (lower === 'm') {
          setToolMode('copy');
        } else if (lower === 'v') {
          setToolMode('paste');
        } else if (lower === 'e') {
          setSelectedBrushId('erase');
        } else if (e.key === 'PageUp' || e.key === 'PageDown') {
          if (currentLevel) {
            e.preventDefault();
            const totalScreens = Math.max(1, Math.ceil(currentLevel.width / 16));
            const nextScr = Math.max(
              0,
              Math.min(totalScreens - 1, activeScreenIdx + (e.key === 'PageDown' ? 1 : -1))
            );
            setActiveScreenIdx(nextScr);
            const scrollEl = scrollContainerRef.current;
            if (scrollEl) {
              scrollEl.scrollTo({ left: Math.max(0, nextScr * 16 * cellSize), behavior: 'smooth' });
            }
          }
        } else if (e.key === '+' || e.key === '=') {
          setCellSize(s => (s === 16 ? 24 : 32));
        } else if (e.key === '-' || e.key === '_') {
          setCellSize(s => (s === 32 ? 24 : 16));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, editorSurface, toolMode, currentLevel, activeScreenIdx, cellSize, handleUndo, handleRedo, handleWorldUndo, handleWorldRedo]);

  const updateCurrentLevel = useCallback(
    (updater: (draft: LevelData) => LevelData, options?: { recordUndo?: boolean }) => {
      if (!currentLevel) return;
      if (options?.recordUndo) {
        if (isDrawingRef.current) {
          if (!strokeCommittedRef.current && strokeSnapshotRef.current) {
            pushUndoSnapshot(strokeSnapshotRef.current);
            strokeCommittedRef.current = true;
          }
        } else {
          pushUndoSnapshot(currentLevel);
        }
      }
      const cloned = cloneLevelData(currentLevel);
      const updated = updater(cloned);
      const nextList = customLevels.map(l => (l.id === currentLevel.id ? updated : l));
      onUpdateCustomLevels(nextList, currentLevel.id);
    },
    [currentLevel, customLevels, onUpdateCustomLevels, pushUndoSnapshot]
  );

  const paletteOptions: PaletteOption[] = useMemo(
    () => [
      // Blocks & Terrain
      {
        id: 'tile_ground',
        label: 'Chão',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'ground' },
        preview: () => atlas.tileGround,
      },
      {
        id: 'tile_grass_ground',
        label: 'Grama',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'grass_ground' },
        preview: () => atlas.tileGrassGround,
      },
      {
        id: 'tile_dirt',
        label: 'Terra',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'dirt' },
        preview: () => atlas.tileDirt,
      },
      {
        id: 'tile_sand_ground',
        label: 'Areia',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'sand_ground' },
        preview: () => atlas.tileSandGround,
      },
      {
        id: 'tile_sandstone_brick',
        label: 'Arenito',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'sandstone_brick' },
        preview: () => atlas.tileSandstoneBrick,
      },
      {
        id: 'tile_snow_ground',
        label: 'Neve',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'snow_ground' },
        preview: () => atlas.tileSnowGround,
      },
      {
        id: 'tile_ice_block',
        label: 'Gelo',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'ice_block' },
        preview: () => atlas.tileIceBlock,
      },
      {
        id: 'tile_wood_plank',
        label: 'Madeira',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'wood_plank' },
        preview: () => atlas.tileWoodPlank,
      },
      {
        id: 'tile_moss_stone',
        label: 'Pedra Musgo',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'moss_stone' },
        preview: () => atlas.tileMossStone,
      },
      {
        id: 'tile_cloud_block',
        label: 'Nuvem Sólida',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'cloud_block' },
        preview: () => atlas.tileCloudBlock,
      },
      {
        id: 'tile_obsidian_brick',
        label: 'Rocha Vulcânica',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'obsidian_brick' },
        preview: () => atlas.tileObsidianBrick,
      },
      {
        id: 'tile_note_block',
        label: 'Bloco Musical ♪',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'note_block', content: 'coin' },
        preview: () => atlas.tileNoteBlock,
      },
      {
        id: 'tile_turn_block',
        label: 'Bloco Giratório [SMW]',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'turn_block', invisible: invisibleBlock },
        preview: () => atlas.tileTurnBlock,
      },
      {
        id: 'tile_message_block',
        label: 'Caixa Mensagem [127]',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'message_block', invisible: invisibleBlock },
        preview: () => atlas.tileMessageBlock,
      },
      {
        id: 'tile_brick',
        label: 'Tijolo',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'brick', invisible: invisibleBlock },
        preview: () => atlas.tileBrick,
      },
      {
        id: 'tile_hard',
        label: 'Bloco Duro',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'hard_block' },
        preview: () => atlas.tileHardBlock,
      },
      {
        id: 'tile_ug_ground',
        label: 'Chão Caverna',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'underground_ground' },
        preview: () => atlas.tileGroundUnderground,
      },
      {
        id: 'tile_ug_brick',
        label: 'Tijolo Caverna',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'underground_brick', invisible: invisibleBlock },
        preview: () => atlas.tileBrickUnderground,
      },
      {
        id: 'tile_sea_ground',
        label: 'Fundo Marinho',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'sea_ground' },
        preview: () => atlas.tileSeaGround,
      },
      {
        id: 'tile_coral',
        label: 'Coral',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'coral' },
        preview: () => atlas.tileCoral,
      },
      {
        id: 'tile_castle_stone',
        label: 'Pedra Castelo',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'castle_stone' },
        preview: () => atlas.castleBrick,
      },
      {
        id: 'tile_castle_crenel',
        label: 'Ameia Castelo',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'castle_crenel' },
        preview: () => atlas.castleCrenel,
      },
      {
        id: 'tile_castle_window',
        label: 'Janela Castelo',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'castle_window' },
        preview: () => atlas.castleWindow,
      },
      {
        id: 'tile_bridge',
        label: 'Ponte Boss',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'bridge' },
        preview: () => atlas.tileBridge,
      },
      {
        id: 'tile_lava',
        label: 'Lava',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'lava' },
        preview: () => atlas.tileLavaFrames[0] || null,
      },
      {
        id: 'tile_ghost_floor',
        label: 'Piso Mansão',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'ghost_floor' },
        preview: () => atlas.tileGhostFloor,
      },
      {
        id: 'tile_ghost_brick',
        label: 'Tijolo Mansão',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'ghost_brick', invisible: invisibleBlock },
        preview: () => atlas.tileGhostBrick,
      },
      {
        id: 'tile_pipe_horiz_top',
        label: 'Cano Horiz. Esq. Cima',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'pipe_horiz_top' },
        preview: () => atlas.pipeHorizTop,
      },
      {
        id: 'tile_pipe_horiz_bottom',
        label: 'Cano Horiz. Esq. Baixo',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'pipe_horiz_bottom' },
        preview: () => atlas.pipeHorizBottom,
      },
      {
        id: 'tile_pipe_horiz_right_top',
        label: 'Cano Horiz. Dir. Cima',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'pipe_horiz_right_top' },
        preview: () => atlas.pipeHorizRightTop,
      },
      {
        id: 'tile_pipe_horiz_right_bottom',
        label: 'Cano Horiz. Dir. Baixo',
        tab: 'blocks',
        brush: { kind: 'tile', tileType: 'pipe_horiz_right_bottom' },
        preview: () => atlas.pipeHorizRightBottom,
      },
      {
        id: 'plat_horiz',
        label: 'Plat. Flut. Horiz.',
        tab: 'blocks',
        brush: { kind: 'floating_platform', axis: 'horizontal' },
        preview: () => atlas.tileBridge,
      },
      {
        id: 'plat_vert',
        label: 'Plat. Flut. Vert.',
        tab: 'blocks',
        brush: { kind: 'floating_platform', axis: 'vertical' },
        preview: () => atlas.tileBridge,
      },
      {
        id: 'plat_bob',
        label: 'Plat. Flut. Oscil.',
        tab: 'blocks',
        brush: { kind: 'floating_platform', axis: 'bob' },
        preview: () => atlas.tileBridge,
      },

      // Question Blocks, SMW [!] Box, Coins & Pipes
      {
        id: 'tile_question',
        label: `Bloco ? (${ITEM_CONTENT_OPTIONS.find(o => o.value === questionContent)?.label || 'Moeda'})`,
        tab: 'items',
        brush: {
          kind: 'tile',
          tileType: 'question',
          content: questionContent,
          invisible: invisibleBlock,
        },
        preview: () => atlas.tileQuestionFrames[0] || null,
      },
      {
        id: 'tile_exclam_yellow',
        label: 'Bloco [!] Amarelo',
        tab: 'items',
        brush: {
          kind: 'tile',
          tileType: 'exclam_yellow',
          content: 'mushroom',
        },
        preview: () => atlas.tileExclamYellowActive || null,
      },
      {
        id: 'tile_exclam_green',
        label: 'Bloco [!] Verde (Pena)',
        tab: 'items',
        brush: {
          kind: 'tile',
          tileType: 'exclam_green',
          content: 'feather',
        },
        preview: () => atlas.tileExclamGreenActive || null,
      },
      {
        id: 'tile_exclam_red',
        label: 'Bloco [!] Vermelho (Fogo)',
        tab: 'items',
        brush: {
          kind: 'tile',
          tileType: 'exclam_red',
          content: 'fireflower',
        },
        preview: () => atlas.tileExclamRedActive || null,
      },
      {
        id: 'tile_exclam_pink',
        label: safeMode ? 'Bloco [!] Rosa (Pena)' : 'Bloco [!] Rosa (Femboy)',
        tab: 'items',
        brush: {
          kind: 'tile',
          tileType: 'exclam_pink',
          content: safeMode ? 'feather' : 'femboy',
        },
        preview: () => atlas.tileExclamPinkActive || null,
      },
      {
        id: 'tile_exclam_blue',
        label: 'Bloco [!] Azul (Tanooki)',
        tab: 'items',
        brush: {
          kind: 'tile',
          tileType: 'exclam_blue',
          content: 'leaf',
        },
        preview: () => atlas.tileExclamBlueActive || null,
      },
      {
        id: 'tile_question_empty',
        label: 'Bloco Vazio',
        tab: 'items',
        brush: { kind: 'tile', tileType: 'question_empty' },
        preview: () => atlas.tileQuestionEmpty,
      },
      {
        id: 'tile_bonus_block',
        label: 'Bloco Bônus SMW',
        tab: 'items',
        brush: { kind: 'tile', tileType: 'bonus_block' },
        preview: () => atlas.tileExclamYellowActive || atlas.tileQuestionEmpty,
      },
      {
        id: 'coin',
        label: 'Moeda Solta',
        tab: 'items',
        brush: { kind: 'coin' },
        preview: () => atlas.itemCoinFrames[0] || null,
      },
      {
        id: 'w_coin',
        label: 'Moeda W (Dragão)',
        tab: 'items',
        brush: { kind: 'w_coin' },
        preview: () => wCoinPreview || atlas.itemCoinFrames[0] || null,
      },
      {
        id: 'pipe_2',
        label: 'Cano Alto 2',
        tab: 'items',
        brush: { kind: 'pipe', height: 2 },
        preview: () => atlas.pipeTopLeft,
      },
      {
        id: 'pipe_3',
        label: 'Cano Alto 3',
        tab: 'items',
        brush: { kind: 'pipe', height: 3 },
        preview: () => atlas.pipeTopLeft,
      },
      {
        id: 'pipe_4_piranha',
        label: 'Cano + Piranha',
        tab: 'items',
        brush: { kind: 'pipe', height: 4, withPiranha: true },
        preview: () => atlas.piranha1,
      },
      {
        id: 'pipe_warp_map',
        label: 'Cano Warp ↓ (Vertical)',
        tab: 'items',
        brush: { kind: 'pipe_warp_map', dir: 'down', height: 2 },
        preview: () => warpPipeMapPreview || atlas.pipeTopLeft,
      },
      {
        id: 'pipe_warp_horiz',
        label: 'Cano Warp → (Lateral Dir.)',
        tab: 'items',
        brush: { kind: 'pipe_warp_map', dir: 'right', height: 2 },
        preview: () => warpPipeHorizPreview || atlas.pipeHorizTop,
      },
      {
        id: 'pipe_warp_horiz_left',
        label: 'Cano Warp ← (Lateral Esq.)',
        tab: 'items',
        brush: { kind: 'pipe_warp_map', dir: 'left', height: 2 },
        preview: () => warpPipeHorizLeftPreview || atlas.pipeHorizRightTop,
      },
      {
        id: 'pipe_key_cave',
        label: 'Cano Caverna Chave',
        tab: 'items',
        brush: { kind: 'pipe_key_cave', height: 2 },
        preview: () => keyCavePipePreview || atlas.pipeTopLeft,
      },
      {
        id: 'pipe_surface_exit',
        label: 'Cano Superfície (Fim)',
        tab: 'items',
        brush: { kind: 'pipe_surface_exit', height: 2 },
        preview: () => surfaceExitPipePreview || atlas.pipeTopLeft,
      },
      {
        id: 'ghost_door_outside',
        label: 'Porta Fora da Mansão (Fim)',
        tab: 'items',
        brush: { kind: 'ghost_door', mode: 'outside_exit' },
        preview: () => ghostDoorOutsidePreview || atlas.ghostDoorTop,
        requiresTheme: 'ghost_house',
      },
      {
        id: 'ghost_door_map',
        label: 'Porta: Outro Mapa',
        tab: 'items',
        brush: { kind: 'ghost_door', mode: 'map' },
        preview: () => ghostDoorMapPreview || atlas.ghostDoorTop,
        requiresTheme: 'ghost_house',
      },

      // Enemies
      {
        id: 'enemy_goomba',
        label: 'Goomba',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'goomba' },
        preview: () => atlas.goombaWalk1,
      },
      {
        id: 'enemy_koopa',
        label: 'Koopa Verde',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'koopa' },
        preview: () => atlas.koopaWalk1,
      },
      {
        id: 'enemy_red_koopa',
        label: 'Koopa Vermelho',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'red_koopa' },
        preview: () => atlas.redKoopaWalk1,
      },
      {
        id: 'enemy_paratroopa',
        label: 'Paratroopa Alado',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'paratroopa' },
        preview: () => atlas.paratroopa1,
      },
      {
        id: 'enemy_hammer_bro',
        label: 'Hammer Bro',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'hammer_bro' },
        preview: () => atlas.hammerBroWalk1,
      },
      {
        id: 'enemy_piranha',
        label: 'Planta Piranha',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'piranha' },
        preview: () => atlas.piranha1,
      },
      {
        id: 'enemy_cheep',
        label: 'Cheep-Cheep',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'cheep_cheep' },
        preview: () => atlas.cheepCheep1,
      },
      {
        id: 'enemy_fast_cheep',
        label: 'Cheep Turbo',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'fast_cheep' },
        preview: () => atlas.fastCheep1,
      },
      {
        id: 'enemy_blooper',
        label: 'Blooper',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'blooper' },
        preview: () => atlas.blooper1,
      },
      {
        id: 'enemy_bullet',
        label: 'Bullet Bill',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'bullet_bill' },
        preview: () => atlas.bulletBill,
      },
      {
        id: 'enemy_lava_bubble',
        label: 'Bolha Lava',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'lava_bubble' },
        preview: () => atlas.lavaBubble1,
      },
      {
        id: 'enemy_boo',
        label: 'Boo (Fantasma)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'boo' },
        preview: () => atlas.booChase,
      },
      {
        id: 'enemy_dry_bones',
        label: 'Dry Bones',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'dry_bones' },
        preview: () => atlas.dryBonesWalk1,
      },
      {
        id: 'enemy_bowser',
        label: 'Bowser Boss',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'bowser' },
        preview: () => atlas.bowser1,
      },
      {
        id: 'enemy_spiny',
        label: 'Spiny (Espinhoso)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'spiny' },
        preview: () => atlas.spiny1,
      },
      {
        id: 'enemy_buzzy_beetle',
        label: 'Buzzy Beetle (Imune Fogo)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'buzzy_beetle' },
        preview: () => atlas.buzzyBeetle1,
      },
      {
        id: 'enemy_monty_mole',
        label: 'Monty Mole (Toupeira)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'monty_mole' },
        preview: () => atlas.montyMole1,
      },
      {
        id: 'enemy_chargin_chuck',
        label: "Chargin' Chuck (3 HP)",
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'chargin_chuck' },
        preview: () => atlas.charginChuck1,
      },
      {
        id: 'enemy_rex',
        label: 'Rex (2 Pisões)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'rex' },
        preview: () => atlas.rexTall1,
      },
      {
        id: 'enemy_thwomp',
        label: 'Thwomp (Esmagador)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'thwomp' },
        preview: () => atlas.thwompIdle,
      },
      {
        id: 'enemy_spike_top',
        label: 'Spike Top (Espinho + Fogo)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'spike_top' },
        preview: () => atlas.spikeTop1,
      },
      {
        id: 'enemy_bob_omb',
        label: 'Bob-omb (Explosivo)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'bob_omb' },
        preview: () => atlas.bobOmb1,
      },
      {
        id: 'enemy_para_goomba',
        label: 'Para-Goomba (Alado)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'para_goomba' },
        preview: () => atlas.paraGoomba1,
      },
      {
        id: 'enemy_swoop',
        label: 'Swoop (Morcego)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'swoop' },
        preview: () => atlas.swoopHang,
      },
      {
        id: 'enemy_pokey',
        label: 'Pokey (Cacto Alto)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'pokey' },
        preview: () => atlas.pokey1,
      },
      {
        id: 'enemy_lakitu',
        label: 'Lakitu (Nuvem Spiny)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'lakitu' },
        preview: () => atlas.lakitu1,
      },
      {
        id: 'enemy_magikoopa',
        label: 'Magikoopa (Mago)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'magikoopa' },
        preview: () => atlas.magikoopa1,
      },
      {
        id: 'enemy_wiggler',
        label: 'Wiggler (Fica Furiosa)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'wiggler' },
        preview: () => atlas.wiggler1,
      },
      {
        id: 'enemy_torpedo_ted',
        label: 'Torpedo Ted (Aquático)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'torpedo_ted' },
        preview: () => atlas.torpedoTed1,
      },
      {
        id: 'enemy_boom_boom',
        label: 'Boom Boom (Mini-Chefe 3HP)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'boom_boom' },
        preview: () => atlas.boomBoom1,
      },
      {
        id: 'enemy_galoomba',
        label: 'Galoomba (Vira Casco)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'galoomba' },
        preview: () => atlas.galoomba1,
      },
      {
        id: 'enemy_chain_chomp',
        label: 'Chain Chomp (Preso na Corrente)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'chain_chomp' },
        preview: () => atlas.chainChomp1,
      },
      {
        id: 'enemy_shy_guy',
        label: 'Shy Guy (Máscara)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'shy_guy' },
        preview: () => atlas.shyGuy1,
      },
      {
        id: 'enemy_koopatrol',
        label: 'Koopatrol (Armadura)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'koopatrol' },
        preview: () => atlas.koopatrol1,
      },
      {
        id: 'enemy_fire_bro',
        label: 'Fire Bro (Bolas de Fogo)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'fire_bro' },
        preview: () => atlas.fireBro1,
      },
      {
        id: 'enemy_boomerang_bro',
        label: 'Boomerang Bro (Bumerangue)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'boomerang_bro' },
        preview: () => atlas.boomerangBro1,
      },
      {
        id: 'enemy_fuzzy',
        label: 'Fuzzy (Espinho Orbital)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'fuzzy' },
        preview: () => atlas.fuzzy1,
      },
      {
        id: 'enemy_sumo_bro',
        label: 'Sumo Bro (Tremor + Chamas)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'sumo_bro' },
        preview: () => atlas.sumoBro1,
      },
      {
        id: 'enemy_urchin',
        label: 'Urchin (Ouriço Marinho)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'urchin' },
        preview: () => atlas.urchin1,
      },
      {
        id: 'enemy_bowser_jr',
        label: 'Bowser Jr. (Chefe 4HP)',
        tab: 'enemies',
        brush: { kind: 'enemy', enemyType: 'bowser_jr' },
        preview: () => atlas.bowserJr1,
      },

      // Special Tools: Spawn, Yoshi, Goals, Eraser
      {
        id: 'mario_start',
        label: 'Início (Mário)',
        tab: 'special',
        brush: { kind: 'mario_start' },
        preview: () => atlas.marioSmallIdle,
      },
      {
        id: 'secondary_entrance',
        label: 'Entrada Secundária (#01..#32)',
        tab: 'special',
        brush: { kind: 'secondary_entrance' },
        preview: () => secondaryEntrancePreview,
      },
      {
        id: 'yoshi_mount',
        label: 'Yoshi (Fora de Castelos)',
        tab: 'special',
        brush: { kind: 'yoshi' },
        preview: () => atlas.yoshiIdle,
      },
      {
        id: 'key_item',
        label: 'Chave SMW (Carregável)',
        tab: 'special',
        brush: { kind: 'carryable', carryKind: 'key' },
        preview: () => atlas.itemKey,
      },
      {
        id: 'keyhole_goal',
        label: 'Buraco de Chave (Saída)',
        tab: 'special',
        brush: { kind: 'keyhole' },
        preview: () => atlas.itemKeyhole,
      },
      {
        id: 'p_switch_blue',
        label: 'Botão Móvel Azul',
        tab: 'special',
        brush: { kind: 'carryable', carryKind: 'p_switch_blue' },
        preview: () => atlas.itemPSwitchBlue,
      },
      {
        id: 'p_switch_cyan',
        label: 'Botão Móvel Ciano',
        tab: 'special',
        brush: { kind: 'carryable', carryKind: 'p_switch_cyan' },
        preview: () => atlas.itemPSwitchCyan,
      },
      {
        id: 'midway_checkpoint',
        label: 'Checkpoint SMW (Fita)',
        tab: 'special',
        brush: { kind: 'checkpoint' },
        preview: () => midwayPreview || atlas.flagTriangle,
      },
      {
        id: 'flagpole_goal',
        label: 'Poste Pontos SMW',
        tab: 'special',
        brush: { kind: 'flagpole_goal' },
        preview: () => atlas.flagTriangle,
      },
      {
        id: 'tile_axe',
        label: 'Machado (Castelo)',
        tab: 'special',
        brush: { kind: 'tile', tileType: 'axe' },
        preview: () => atlas.tileAxeFrames[0] || null,
      },
      {
        id: 'switch_yellow',
        label: 'Switch Amarelo',
        tab: 'special',
        brush: { kind: 'tile', tileType: 'yellow_switch' },
        preview: () => atlas.tileYellowSwitch,
      },
      {
        id: 'switch_green',
        label: 'Switch Verde',
        tab: 'special',
        brush: { kind: 'tile', tileType: 'green_switch' },
        preview: () => atlas.tileGreenSwitch,
      },
      {
        id: 'switch_red',
        label: 'Switch Vermelho',
        tab: 'special',
        brush: { kind: 'tile', tileType: 'red_switch' },
        preview: () => atlas.tileRedSwitch,
      },
      {
        id: 'switch_pink',
        label: 'Switch Rosa',
        tab: 'special',
        brush: { kind: 'tile', tileType: 'pink_switch' },
        preview: () => atlas.tilePinkSwitch,
      },
      {
        id: 'switch_blue',
        label: 'Switch Azul',
        tab: 'special',
        brush: { kind: 'tile', tileType: 'blue_switch' },
        preview: () => atlas.tileBlueSwitch,
      },
      {
        id: 'erase',
        label: 'Borracha',
        tab: 'special',
        brush: { kind: 'erase' },
        preview: () => null,
      },
    ],
    [
      atlas,
      keyCavePipePreview,
      surfaceExitPipePreview,
      ghostDoorOutsidePreview,
      ghostDoorMapPreview,
      warpPipeMapPreview,
      warpPipeHorizPreview,
      wCoinPreview,
      midwayPreview,
      questionContent,
      invisibleBlock,
      secondaryEntrancePreview,
      safeMode,
    ]
  );

  const activeOption = useMemo(
    () => paletteOptions.find(p => p.id === selectedBrushId) || paletteOptions[0],
    [paletteOptions, selectedBrushId]
  );

  const applyBrushAtCell = useCallback(
    (tx: number, ty: number, forceErase: boolean = false) => {
      if (!currentLevel) return;
      if (tx < 0 || tx >= currentLevel.width || ty < 0 || ty >= currentLevel.height) return;

      const brush: EditorBrushKind = forceErase ? { kind: 'erase' } : activeOption.brush;
      const cellMinX = tx * 16;
      const cellMaxX = (tx + 1) * 16;
      const cellMinY = ty * 16;
      const cellMaxY = (ty + 1) * 16;
      const counts = getCustomLevelEntityCounts(currentLevel);

      // Avoid unnecessary state clones & enforce safe entity limits before cloning
      if (brush.kind === 'erase') {
        const hasTile = currentLevel.tiles[ty]?.[tx] !== null;
        const hasCoin = currentLevel.coins.some(
          c => c.x >= cellMinX && c.x < cellMaxX && c.y >= cellMinY && c.y < cellMaxY
        );
        const hasWCoin = (currentLevel.wCoins || []).some(
          wc => cellMaxX > wc.x && cellMinX < wc.x + 18 && cellMaxY > wc.y && cellMinY < wc.y + 18
        );
        const hasCheckpoint = (currentLevel.checkpoints || []).some(
          cp => cellMaxX > cp.x - 4 && cellMinX < cp.x + 20 && cellMaxY > cp.respawnPos.y - 16 && cellMinY < cp.respawnPos.y + 16
        );
        const hasEnemy = currentLevel.enemies.some(
          e => e.x >= cellMinX - 4 && e.x < cellMaxX + 4 && e.y >= cellMinY - 12 && e.y < cellMaxY
        );
        const hasPlatform = (currentLevel.floatingPlatforms || []).some(
          fp => cellMaxX > fp.x && cellMinX < fp.x + fp.width && cellMaxY > fp.y && cellMinY < fp.y + 16
        );
        const hasYoshi = (currentLevel.yoshis || []).some(
          y => cellMaxX > y.x && cellMinX < y.x + 20 && cellMaxY > y.y && cellMinY < y.y + 20
        );
        const hasCarryable = (currentLevel.carryables || []).some(
          c => cellMaxX > c.x && cellMinX < c.x + 16 && cellMaxY > c.y && cellMinY < c.y + 16
        );
        const hasKeyhole = (currentLevel.keyholes || []).some(
          k => cellMaxX > k.x && cellMinX < k.x + 16 && cellMaxY > k.y && cellMinY < k.y + 24
        );
        const hasSecondaryEntrance = (currentLevel.secondaryEntrances || []).some(
          se => cellMaxX > se.x && cellMinX < se.x + 16 && cellMaxY > se.y && cellMinY < se.y + 16
        );
        if (!hasTile && !hasCoin && !hasWCoin && !hasCheckpoint && !hasEnemy && !hasPlatform && !hasYoshi && !hasCarryable && !hasKeyhole && !hasSecondaryEntrance) return;
      }

      if (brush.kind === 'secondary_entrance') {
        const spawnX = tx * 16;
        const spawnY = ty * 16;
        const currentSE = currentLevel.secondaryEntrances || [];
        const replacingSameCell = currentSE.some(
          se => Math.abs(se.x - spawnX) < 12 && Math.abs(se.y - spawnY) < 12
        );
        if (!replacingSameCell && currentSE.length >= EDITOR_MAX_SECONDARY_ENTRANCES) {
          notifyError(`Limite de ${EDITOR_MAX_SECONDARY_ENTRANCES} Entradas Secundárias atingido!`);
          return;
        }
      }

      if (brush.kind === 'w_coin') {
        const wx = tx * 16 - 2;
        const wy = ty * 16 - 2;
        const currentW = currentLevel.wCoins || [];
        const remaining = currentW.filter(c => !(Math.abs(c.x - wx) < 16 && Math.abs(c.y - wy) < 16)).length;
        if (remaining >= STAGE_W_COINS_COUNT) {
          notifyError(`Cada fase comporta no máximo ${STAGE_W_COINS_COUNT} Moedas W!`);
          return;
        }
      }

      if (brush.kind === 'yoshi') {
        if (isCastleStageForYoshi(currentLevel)) {
          notifyError('Yoshi não pode ser inserido nem spawnado dentro do castelo!');
          return;
        }
        const spawnX = Math.max(0, Math.min((currentLevel.width - 2) * 16, tx * 16));
        const spawnY = Math.max(16, (ty + 1) * 16 - 20);
        const currentYoshis = currentLevel.yoshis || [];
        const remainingYoshis = currentYoshis.filter(
          y => !(Math.abs(y.x - spawnX) < 16 && Math.abs(y.y - spawnY) < 20)
        ).length;
        const netDelta = 1 - (currentYoshis.length - remainingYoshis);
        if (remainingYoshis + 1 > EDITOR_MAX_YOSHIS) {
          notifyError(`Limite seguro de Yoshis (${EDITOR_MAX_YOSHIS}) atingido!`);
          return;
        }
        if (counts.total + netDelta > EDITOR_MAX_TOTAL_ENTITIES) {
          notifyError(`Limite seguro de entidades (${EDITOR_MAX_TOTAL_ENTITIES}) atingido!`);
          return;
        }
      }

      if (brush.kind === 'carryable') {
        const spawnX = tx * 16;
        const spawnY = ty * 16;
        const currentCarryables = currentLevel.carryables || [];
        const remaining = currentCarryables.filter(
          c => !(Math.abs(c.x - spawnX) < 12 && Math.abs(c.y - spawnY) < 12)
        ).length;
        const netDelta = 1 - (currentCarryables.length - remaining);
        if (remaining + 1 > EDITOR_MAX_CARRYABLES) {
          notifyError(`Limite seguro de objetos carregáveis (${EDITOR_MAX_CARRYABLES}) atingido!`);
          return;
        }
        if (counts.total + netDelta > EDITOR_MAX_TOTAL_ENTITIES) {
          notifyError(`Limite seguro de entidades (${EDITOR_MAX_TOTAL_ENTITIES}) atingido!`);
          return;
        }
      }

      if (brush.kind === 'keyhole') {
        const spawnX = tx * 16;
        const spawnY = Math.max(16, (ty + 1) * 16 - 24);
        const currentKeyholes = currentLevel.keyholes || [];
        const remaining = currentKeyholes.filter(
          k => !(Math.abs(k.x - spawnX) < 12 && Math.abs(k.y - spawnY) < 20)
        ).length;
        const netDelta = 1 - (currentKeyholes.length - remaining);
        if (remaining + 1 > EDITOR_MAX_KEYHOLES) {
          notifyError(`Limite seguro de buracos de chave (${EDITOR_MAX_KEYHOLES}) atingido!`);
          return;
        }
        if (counts.total + netDelta > EDITOR_MAX_TOTAL_ENTITIES) {
          notifyError(`Limite seguro de entidades (${EDITOR_MAX_TOTAL_ENTITIES}) atingido!`);
          return;
        }
      }

      if (brush.kind === 'coin') {
        const exists = currentLevel.coins.some(
          c => Math.floor(c.x / 16) === tx && Math.floor(c.y / 16) === ty
        );
        if (exists && currentLevel.tiles[ty]?.[tx] === null) return;
        if (!exists) {
          if (counts.coins >= EDITOR_MAX_COINS) {
            notifyError(`Limite seguro de moedas (${EDITOR_MAX_COINS}) atingido!`);
            return;
          }
          if (counts.total >= EDITOR_MAX_TOTAL_ENTITIES) {
            notifyError(`Limite seguro de entidades (${EDITOR_MAX_TOTAL_ENTITIES}) atingido!`);
            return;
          }
        }
      }

      if (brush.kind === 'tile') {
        const existingTile = currentLevel.tiles[ty]?.[tx];
        const desiredContent =
          brush.tileType === 'question'
            ? brush.content || 'coin'
            : brush.tileType === 'exclam_yellow'
            ? brush.content || 'mushroom'
            : brush.tileType === 'exclam_green'
            ? brush.content || 'feather'
            : brush.tileType === 'exclam_red'
            ? brush.content || 'fireflower'
            : brush.tileType === 'exclam_pink'
            ? sanitizeItemContentForAgeRating(brush.content || 'femboy', safeMode)
            : brush.tileType === 'exclam_blue'
            ? brush.content || 'leaf'
            : 'none';
        const desiredInvisible = brush.invisible ? true : undefined;
        const desiredMessage =
          brush.tileType === 'message_block'
            ? sanitizeMessageBlockText(messageBlockDraft) ||
              'BEM-VINDO AO SUPER MARIO WORLD! BOA SORTE NA FASE!'
            : undefined;
        if (
          existingTile &&
          existingTile.type === 'message_block' &&
          brush.tileType === 'message_block'
        ) {
          setSelectedTileCoord({ tx, ty });
          setMessageBlockDraft(existingTile.message || '');
          notify(`Caixa de Mensagem (${tx}, ${ty}) selecionada para edição.`);
          return;
        }
        if (
          existingTile &&
          existingTile.type === brush.tileType &&
          existingTile.content === desiredContent &&
          existingTile.invisible === desiredInvisible &&
          (brush.tileType !== 'message_block' || existingTile.message === desiredMessage)
        ) {
          return;
        }
      }

      if (brush.kind === 'pipe_key_cave' || brush.kind === 'pipe_surface_exit') {
        if (tx + 1 >= currentLevel.width) return;
        const bottomY = Math.min(12, Math.max(3, ty));
        const topY = Math.max(2, bottomY - brush.height + 1);
        const expectedFromX = tx * 16;
        const expectedFromY = (topY - 1) * 16;
        const alreadyPlaced =
          currentLevel.tiles[topY]?.[tx]?.type === 'pipe_warp_top_left' &&
          currentLevel.tiles[topY]?.[tx + 1]?.type === 'pipe_warp_top_right' &&
          (currentLevel.pipeWarps || []).some(
            pw =>
              (brush.kind === 'pipe_key_cave'
                ? pw.toLevel === KEY_CAVE_PIPE_TARGET
                : isSurfaceExitPipeWarp(currentLevel, pw)) &&
              pw.from.x === expectedFromX &&
              pw.from.y === expectedFromY
          );
        if (alreadyPlaced) return;
      }

      if (brush.kind === 'ghost_door') {
        if (currentLevel.theme !== 'ghost_house') {
          notifyError('Portas são exclusivas de Mansões Fantasmas!');
          return;
        }
        const bottomY = Math.min(12, Math.max(2, ty));
        const topY = bottomY - 1;
        const expectedFromX = tx * 16;
        const expectedFromY = topY * 16;
        const expectedToLevel =
          brush.mode === 'outside_exit' ? currentLevel.id : doorTargetMapId;
        const alreadyPlaced =
          currentLevel.tiles[topY]?.[tx]?.type === 'ghost_door_top' &&
          currentLevel.tiles[bottomY]?.[tx]?.type === 'ghost_door_bottom' &&
          (currentLevel.pipeWarps || []).some(
            pw =>
              pw.type === 'door' &&
              pw.from.x === expectedFromX &&
              pw.from.y === expectedFromY &&
              pw.toLevel === expectedToLevel
          );
        if (alreadyPlaced) return;
      }

      if (brush.kind === 'pipe') {
        if (tx + 1 >= currentLevel.width) return;
        if (brush.withPiranha) {
          const remainingEnemies = currentLevel.enemies.filter(
            e => !(e.type === 'piranha' && Math.abs(e.x - (tx * 16 + 8)) < 16)
          ).length;
          const netEnemyDelta = 1 - (counts.enemies - remainingEnemies);
          if (remainingEnemies + 1 > EDITOR_MAX_ENEMIES) {
            notifyError(`Limite seguro de inimigos (${EDITOR_MAX_ENEMIES}) atingido!`);
            return;
          }
          if (counts.total + netEnemyDelta > EDITOR_MAX_TOTAL_ENTITIES) {
            notifyError(`Limite seguro de entidades (${EDITOR_MAX_TOTAL_ENTITIES}) atingido!`);
            return;
          }
        }
      }

      if (brush.kind === 'floating_platform') {
        const px = Math.min((currentLevel.width - 3) * 16, tx * 16);
        const py = ty * 16;
        const currentPlatforms = currentLevel.floatingPlatforms || [];
        const remainingPlatforms = currentPlatforms.filter(
          fp => !(Math.abs(fp.x - px) < 24 && Math.abs(fp.y - py) < 16)
        ).length;
        const netDelta = 1 - (currentPlatforms.length - remainingPlatforms);
        if (remainingPlatforms + 1 > EDITOR_MAX_FLOATING_PLATFORMS) {
          notifyError(`Limite seguro de plataformas (${EDITOR_MAX_FLOATING_PLATFORMS}) atingido!`);
          return;
        }
        if (counts.total + netDelta > EDITOR_MAX_TOTAL_ENTITIES) {
          notifyError(`Limite seguro de entidades (${EDITOR_MAX_TOTAL_ENTITIES}) atingido!`);
          return;
        }
      }

      if (brush.kind === 'enemy') {
        const { height: enemyHeight } = EnemySpawnManager.getEnemyDimensions(brush.enemyType);
        const spawnX = brush.enemyType === 'piranha' ? tx * 16 + 8 : tx * 16;
        const spawnY = enemyHeight > 16 ? (ty + 1) * 16 - enemyHeight : ty * 16;
        const remainingEnemies = currentLevel.enemies.filter(
          e => !(Math.abs(e.x - spawnX) < 12 && Math.abs(e.y - spawnY) < 16)
        ).length;
        const netEnemyDelta = 1 - (counts.enemies - remainingEnemies);
        if (remainingEnemies + 1 > EDITOR_MAX_ENEMIES) {
          notifyError(`Limite seguro de inimigos (${EDITOR_MAX_ENEMIES}) atingido!`);
          return;
        }
        if (counts.total + netEnemyDelta > EDITOR_MAX_TOTAL_ENTITIES) {
          notifyError(`Limite seguro de entidades (${EDITOR_MAX_TOTAL_ENTITIES}) atingido!`);
          return;
        }
      }

      updateCurrentLevel(draft => {
        const clearCoinsAndEnemiesAtCell = () => {
          draft.coins = draft.coins.filter(
            c => !(c.x >= cellMinX && c.x < cellMaxX && c.y >= cellMinY && c.y < cellMaxY)
          );
          if (draft.wCoins) {
            draft.wCoins = draft.wCoins.filter(
              wc => !(cellMaxX > wc.x && cellMinX < wc.x + 18 && cellMaxY > wc.y && cellMinY < wc.y + 18)
            );
            if (draft.wCoins.length === 0) draft.wCoins = undefined;
          }
          if (draft.checkpoints) {
            draft.checkpoints = draft.checkpoints.filter(
              cp => !(cellMaxX > cp.x - 4 && cellMinX < cp.x + 20 && cellMaxY > cp.respawnPos.y - 16 && cellMinY < cp.respawnPos.y + 16)
            );
            if (draft.checkpoints.length === 0) draft.checkpoints = undefined;
          }
          draft.enemies = draft.enemies.filter(
            e => !(e.x >= cellMinX - 4 && e.x < cellMaxX + 4 && e.y >= cellMinY - 12 && e.y < cellMaxY)
          );
          if (draft.floatingPlatforms) {
            draft.floatingPlatforms = draft.floatingPlatforms.filter(
              fp => !(cellMaxX > fp.x && cellMinX < fp.x + fp.width && cellMaxY > fp.y && cellMinY < fp.y + 16)
            );
          }
          if (draft.yoshis) {
            draft.yoshis = draft.yoshis.filter(
              y => !(cellMaxX > y.x && cellMinX < y.x + 20 && cellMaxY > y.y && cellMinY < y.y + 20)
            );
            if (draft.yoshis.length === 0) draft.yoshis = undefined;
          }
          if (draft.carryables) {
            draft.carryables = draft.carryables.filter(
              c => !(cellMaxX > c.x && cellMinX < c.x + 16 && cellMaxY > c.y && cellMinY < c.y + 16)
            );
            if (draft.carryables.length === 0) draft.carryables = undefined;
          }
          if (draft.keyholes) {
            draft.keyholes = draft.keyholes.filter(
              k => !(cellMaxX > k.x && cellMinX < k.x + 16 && cellMaxY > k.y && cellMinY < k.y + 24)
            );
            if (draft.keyholes.length === 0) draft.keyholes = undefined;
          }
          if (draft.secondaryEntrances) {
            draft.secondaryEntrances = draft.secondaryEntrances.filter(
              se => !(cellMaxX > se.x && cellMinX < se.x + 16 && cellMaxY > se.y && cellMinY < se.y + 16)
            );
            if (draft.secondaryEntrances.length === 0) draft.secondaryEntrances = undefined;
          }
        };

        if (brush.kind === 'erase') {
          const prevTile = draft.tiles[ty][tx];
          if (activeLayer !== 'entities') {
            draft.tiles[ty][tx] = null;
          }
          if (activeLayer !== 'blocks') {
            clearCoinsAndEnemiesAtCell();
          }
          pruneKeyCavePipeWarps(draft);
          if (activeLayer !== 'entities' && prevTile && (prevTile.type === 'pole' || prevTile.type === 'pole_top')) {
            const flagTx = Math.floor(draft.flagX / 16);
            if (flagTx === tx) {
              const hasRemainingPole = draft.tiles.some(
                row => row[tx]?.type === 'pole' || row[tx]?.type === 'pole_top'
              );
              if (!hasRemainingPole) {
                draft.flagX = 999999;
              }
            }
          }
          return draft;
        }

        if (brush.kind === 'mario_start') {
          draft.marioStart = { x: tx * 16, y: ty * 16 };
          return draft;
        }

        if (brush.kind === 'secondary_entrance') {
          const placed = placeSecondaryEntranceInLevel(draft, tx, ty, {
            entryMode: warpPipeEntryMode,
            ...(warpPipeEntryMode === 'pipe' ? { pipeDir: warpPipeDestDir } : {}),
          });
          if (placed) {
            notify(
              `Entrada Secundária #${String(placed.id).padStart(2, '0')} (${placed.entryMode === 'pipe' ? `Cano ${placed.pipeDir || 'up'}` : 'Normal'}) salva!`
            );
          }
          return draft;
        }

        if (brush.kind === 'yoshi') {
          if (isCastleStageForYoshi(draft)) return draft;
          const spawnX = Math.max(0, Math.min((draft.width - 2) * 16, tx * 16));
          const spawnY = Math.max(16, (ty + 1) * 16 - 20);
          const nextYoshis = (draft.yoshis || []).filter(
            y => !(Math.abs(y.x - spawnX) < 16 && Math.abs(y.y - spawnY) < 20)
          );
          nextYoshis.push({ x: spawnX, y: spawnY });
          draft.yoshis = nextYoshis;
          return draft;
        }

        if (brush.kind === 'carryable') {
          const spawnX = tx * 16;
          const spawnY = ty * 16;
          const nextCarryables = (draft.carryables || []).filter(
            c => !(Math.abs(c.x - spawnX) < 12 && Math.abs(c.y - spawnY) < 12)
          );
          nextCarryables.push({ kind: brush.carryKind, x: spawnX, y: spawnY });
          draft.carryables = nextCarryables;
          return draft;
        }

        if (brush.kind === 'keyhole') {
          const spawnX = tx * 16;
          const spawnY = Math.max(16, (ty + 1) * 16 - 24);
          const nextKeyholes = (draft.keyholes || []).filter(
            k => !(Math.abs(k.x - spawnX) < 12 && Math.abs(k.y - spawnY) < 20)
          );
          nextKeyholes.push({ x: spawnX, y: spawnY });
          draft.keyholes = nextKeyholes;
          return draft;
        }

        if (brush.kind === 'coin') {
          draft.tiles[ty][tx] = null;
          pruneKeyCavePipeWarps(draft);
          const exists = draft.coins.some(
            c => Math.floor(c.x / 16) === tx && Math.floor(c.y / 16) === ty
          );
          if (!exists) {
            draft.coins.push({ x: tx * 16 + 8, y: ty * 16 });
          }
          return draft;
        }

        if (brush.kind === 'w_coin') {
          placeWCoinInLevel(draft, tx, ty);
          return draft;
        }

        if (brush.kind === 'checkpoint') {
          placeMidwayCheckpointInLevel(draft, tx, ty);
          return draft;
        }

        if (brush.kind === 'tile') {
          const cleanMsg =
            brush.tileType === 'message_block'
              ? sanitizeMessageBlockText(messageBlockDraft) ||
                'BEM-VINDO AO SUPER MARIO WORLD! BOA SORTE NA FASE!'
              : undefined;
          draft.tiles[ty][tx] = {
            type: brush.tileType,
            content:
              brush.tileType === 'question'
                ? brush.content || 'coin'
                : brush.tileType === 'exclam_yellow'
                ? brush.content || 'mushroom'
                : brush.tileType === 'exclam_green'
                ? brush.content || 'feather'
                : brush.tileType === 'exclam_red'
                ? brush.content || 'fireflower'
                : brush.tileType === 'exclam_pink'
                ? sanitizeItemContentForAgeRating(brush.content || 'femboy', safeMode)
                : brush.tileType === 'exclam_blue'
                ? brush.content || 'leaf'
                : 'none',
            bumpOffset: 0,
            bumpVel: 0,
            invisible: brush.invisible ? true : undefined,
            ...(cleanMsg !== undefined ? { message: cleanMsg } : {}),
          };
          pruneKeyCavePipeWarps(draft);
          if (brush.tileType === 'axe') {
            draft.flagX = 999999;
            draft.castleX = Math.min(draft.width - 2, tx + 6) * 16;
          }
          return draft;
        }

        if (brush.kind === 'pipe_key_cave') {
          placeKeyCavePipeInLevel(draft, tx, ty, brush.height);
          return draft;
        }

        if (brush.kind === 'pipe_surface_exit') {
          placeSurfaceExitPipeInLevel(draft, tx, ty, brush.height);
          return draft;
        }

        if (brush.kind === 'pipe_warp_map') {
          const isHexMode =
            warpPipeTargetMapId === '__HEX__' || warpPipeTargetMapId.startsWith('hex:');
          const rawHexInput = (
            warpPipeTargetMapId.startsWith('hex:')
              ? warpPipeTargetMapId.slice(4)
              : warpPipeTargetHex
          )
            .trim()
            .toUpperCase();
          const targetCustom = customLevels.find(
            l => l.id === warpPipeTargetMapId && l.id !== draft.id
          );
          const resolvedToLevel = isHexMode
            ? `hex:${rawHexInput || '0105'}`
            : targetCustom
            ? targetCustom.id
            : warpPipeTargetMapId || 'secret-vault';
          const targetPos = {
            x: Math.max(0, Math.min(EDITOR_MAX_LEVEL_WIDTH, warpPipeDestX)) * 16,
            y: Math.max(0, Math.min(14, warpPipeDestY)) * 16,
          };
          placeWarpPipeInLevel(draft, tx, ty, {
            dir: brush.dir,
            height: brush.height,
            toLevel: resolvedToLevel,
            ...(isHexMode ? { targetHex: rawHexInput || '0105' } : {}),
            toPos: targetPos,
            entryMode: warpPipeEntryMode,
            ...(warpPipeEntryMode === 'pipe' ? { destPipeDir: warpPipeDestDir } : {}),
          });
          return draft;
        }

        if (brush.kind === 'ghost_door') {
          if (draft.theme !== 'ghost_house') {
            return draft;
          }
          if (brush.mode === 'outside_exit') {
            placeGhostDoorInLevel(draft, tx, ty, { mode: 'outside_exit' });
          } else {
            const isHexDoor =
              doorTargetMapId === '__HEX__' || doorTargetMapId.startsWith('hex:');
            const rawDoorHex = (
              doorTargetMapId.startsWith('hex:')
                ? doorTargetMapId.slice(4)
                : doorTargetHex
            )
              .trim()
              .toUpperCase();
            const targetCustom = customLevels.find(
              l => l.id === doorTargetMapId && l.id !== draft.id
            );
            const fallbackId = isHexDoor
              ? `hex:${rawDoorHex || '0105'}`
              : targetCustom
              ? targetCustom.id
              : doorTargetMapId || 'secret-vault';
            const targetPos = isHexDoor
              ? {
                  x: Math.max(0, Math.min(EDITOR_MAX_LEVEL_WIDTH, warpPipeDestX)) * 16,
                  y: Math.max(0, Math.min(14, warpPipeDestY)) * 16,
                }
              : targetCustom
              ? { ...targetCustom.marioStart }
              : fallbackId === 'smw-wiki-1-secret'
              ? { x: 2 * 16 + 8, y: 4 * 16 }
              : { x: 48, y: 192 };
            placeGhostDoorInLevel(draft, tx, ty, {
              mode: 'map',
              toLevel: fallbackId,
              ...(isHexDoor ? { targetHex: rawDoorHex || '0105' } : {}),
              toPos: targetPos,
            });
          }
          return draft;
        }

        if (brush.kind === 'pipe') {
          if (tx + 1 >= draft.width) return draft;
          const bottomY = Math.min(12, ty);
          const topY = Math.max(2, bottomY - brush.height + 1);
          draft.tiles[topY][tx] = { type: 'pipe_top_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
          draft.tiles[topY][tx + 1] = { type: 'pipe_top_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
          for (let py = topY + 1; py <= bottomY; py++) {
            draft.tiles[py][tx] = { type: 'pipe_body_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
            draft.tiles[py][tx + 1] = { type: 'pipe_body_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
          }
          pruneKeyCavePipeWarps(draft);
          if (brush.withPiranha) {
            draft.enemies = draft.enemies.filter(
              e => !(e.type === 'piranha' && Math.abs(e.x - (tx * 16 + 8)) < 16)
            );
            draft.enemies.push({ type: 'piranha', x: tx * 16 + 8, y: topY * 16 });
          }
          return draft;
        }

        if (brush.kind === 'flagpole_goal') {
          // Clear previous flagpole tiles
          for (let py = 0; py < draft.height; py++) {
            for (let px = 0; px < draft.width; px++) {
              const t = draft.tiles[py][px];
              if (t && (t.type === 'pole' || t.type === 'pole_top')) {
                draft.tiles[py][px] = null;
              }
            }
          }
          const flagTile = Math.max(4, Math.min(draft.width - 8, tx));
          draft.tiles[12][flagTile] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
          for (let y = 3; y <= 11; y++) {
            draft.tiles[y][flagTile] = { type: 'pole', content: 'none', bumpOffset: 0, bumpVel: 0 };
          }
          draft.tiles[2][flagTile] = { type: 'pole_top', content: 'none', bumpOffset: 0, bumpVel: 0 };
          draft.flagX = flagTile * 16;

          const cStart = Math.min(draft.width - 6, flagTile + 3);
          for (let cx = cStart; cx <= cStart + 4 && cx < draft.width - 1; cx++) {
            for (let cy = 8; cy <= 12; cy++) {
              draft.tiles[cy][cx] = { type: 'castle_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
            }
            if ((cx - cStart) % 2 === 0) {
              draft.tiles[7][cx] = { type: 'castle_crenel', content: 'none', bumpOffset: 0, bumpVel: 0 };
            }
          }
          if (cStart + 2 < draft.width - 1) {
            draft.tiles[11][cStart + 2] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
            draft.tiles[12][cStart + 2] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
            draft.castleX = (cStart + 2) * 16;
          }
          pruneKeyCavePipeWarps(draft);
          return draft;
        }

        if (brush.kind === 'floating_platform') {
          if (!draft.floatingPlatforms) draft.floatingPlatforms = [];
          const px = Math.min((draft.width - 3) * 16, tx * 16);
          const py = ty * 16;
          draft.floatingPlatforms = draft.floatingPlatforms.filter(
            fp => !(Math.abs(fp.x - px) < 24 && Math.abs(fp.y - py) < 16)
          );
          draft.floatingPlatforms.push({
            x: px,
            y: py,
            width: 48,
            axis: brush.axis,
            range: brush.axis === 'bob' ? 14 : 28,
            speed: 0.035,
            phase: 0,
          });
          return draft;
        }

        if (brush.kind === 'enemy') {
          const { height: enemyHeight } = EnemySpawnManager.getEnemyDimensions(brush.enemyType);
          let spawnX = tx * 16;
          let spawnY = ty * 16;
          if (brush.enemyType === 'piranha') {
            spawnX = tx * 16 + 8;
          } else if (enemyHeight > 16) {
            spawnY = Math.max(0, (ty + 1) * 16 - enemyHeight);
          }
          draft.enemies = draft.enemies.filter(
            e => !(Math.abs(e.x - spawnX) < 12 && Math.abs(e.y - spawnY) < 16)
          );
          draft.enemies.push({ type: brush.enemyType, x: spawnX, y: spawnY, facing: enemyFacing });
          return draft;
        }

        return draft;
      }, { recordUndo: true });
    },
    [
      currentLevel,
      activeOption,
      activeLayer,
      updateCurrentLevel,
      notifyError,
      customLevels,
      enemyFacing,
      doorTargetMapId,
      doorTargetHex,
      warpPipeTargetMapId,
      warpPipeTargetHex,
      warpPipeEntryMode,
      warpPipeDestDir,
      warpPipeDestX,
      warpPipeDestY,
      messageBlockDraft,
      notify,
      safeMode,
    ]
  );

  // Lunar Magic Tool 1: Box Fill / Rectangular Erase
  const applyRectBrush = useCallback(
    (startTx: number, startTy: number, endTx: number, endTy: number, forceErase: boolean) => {
      if (!currentLevel) return;
      const minX = Math.max(0, Math.min(startTx, endTx));
      const maxX = Math.min(currentLevel.width - 1, Math.max(startTx, endTx));
      const minY = Math.max(0, Math.min(startTy, endTy));
      const maxY = Math.min(currentLevel.height - 1, Math.max(startTy, endTy));
      const brush: EditorBrushKind = forceErase ? { kind: 'erase' } : activeOption.brush;

      if (brush.kind !== 'erase' && brush.kind !== 'tile' && brush.kind !== 'coin') {
        applyBrushAtCell(endTx, endTy, forceErase);
        return;
      }

      updateCurrentLevel(draft => {
        for (let y = minY; y <= maxY; y++) {
          for (let x = minX; x <= maxX; x++) {
            const cMinX = x * 16;
            const cMaxX = (x + 1) * 16;
            const cMinY = y * 16;
            const cMaxY = (y + 1) * 16;
            if (brush.kind === 'erase') {
              if (activeLayer !== 'entities') {
                draft.tiles[y][x] = null;
              }
              if (activeLayer !== 'blocks') {
                draft.coins = draft.coins.filter(
                  c => !(c.x >= cMinX && c.x < cMaxX && c.y >= cMinY && c.y < cMaxY)
                );
                draft.enemies = draft.enemies.filter(
                  e => !(e.x >= cMinX - 4 && e.x < cMaxX + 4 && e.y >= cMinY - 12 && e.y < cMaxY)
                );
                if (draft.wCoins) {
                  draft.wCoins = draft.wCoins.filter(
                    wc => !(cMaxX > wc.x && cMinX < wc.x + 18 && cMaxY > wc.y && cMinY < wc.y + 18)
                  );
                }
                if (draft.checkpoints) {
                  draft.checkpoints = draft.checkpoints.filter(
                    cp => !(cMaxX > cp.x - 4 && cMinX < cp.x + 20 && cMaxY > cp.respawnPos.y - 16 && cMinY < cp.respawnPos.y + 16)
                  );
                }
              }
            } else if (brush.kind === 'coin') {
              if (draft.coins.length >= EDITOR_MAX_COINS) continue;
              draft.tiles[y][x] = null;
              const exists = draft.coins.some(
                c => Math.floor(c.x / 16) === x && Math.floor(c.y / 16) === y
              );
              if (!exists) {
                draft.coins.push({ x: x * 16 + 8, y: y * 16 });
              }
            } else if (brush.kind === 'tile') {
              const cleanMsg =
                brush.tileType === 'message_block'
                  ? sanitizeMessageBlockText(messageBlockDraft) ||
                    'BEM-VINDO AO SUPER MARIO WORLD! BOA SORTE NA FASE!'
                  : undefined;
              draft.tiles[y][x] = {
                type: brush.tileType,
                content:
                  brush.tileType === 'question'
                    ? brush.content || 'coin'
                    : brush.tileType === 'exclam_yellow'
                    ? brush.content || 'mushroom'
                    : brush.tileType === 'exclam_green'
                    ? brush.content || 'feather'
                    : brush.tileType === 'exclam_red'
                    ? brush.content || 'fireflower'
                    : brush.tileType === 'exclam_pink'
                    ? sanitizeItemContentForAgeRating(brush.content || 'femboy', safeMode)
                    : brush.tileType === 'exclam_blue'
                    ? brush.content || 'leaf'
                    : 'none',
                bumpOffset: 0,
                bumpVel: 0,
                invisible: brush.invisible ? true : undefined,
                message: cleanMsg,
              };
            }
          }
        }
        if (draft.wCoins && draft.wCoins.length === 0) draft.wCoins = undefined;
        if (draft.checkpoints && draft.checkpoints.length === 0) draft.checkpoints = undefined;
        pruneKeyCavePipeWarps(draft);
        return draft;
      }, { recordUndo: true });
    },
    [currentLevel, activeOption, activeLayer, applyBrushAtCell, updateCurrentLevel, messageBlockDraft, safeMode]
  );

  // Lunar Magic Tool: Bresenham Straight Line Draw / Erase
  const applyLineBrush = useCallback(
    (startTx: number, startTy: number, endTx: number, endTy: number, forceErase: boolean) => {
      if (!currentLevel) return;
      const brush: EditorBrushKind = forceErase ? { kind: 'erase' } : activeOption.brush;
      if (brush.kind !== 'erase' && brush.kind !== 'tile' && brush.kind !== 'coin') {
        applyBrushAtCell(endTx, endTy, forceErase);
        return;
      }
      const cells = getBresenhamCells(startTx, startTy, endTx, endTy);
      updateCurrentLevel(draft => {
        for (const { tx: x, ty: y } of cells) {
          if (x < 0 || x >= draft.width || y < 0 || y >= draft.height) continue;
          const cMinX = x * 16;
          const cMaxX = (x + 1) * 16;
          const cMinY = y * 16;
          const cMaxY = (y + 1) * 16;
          if (brush.kind === 'erase') {
            if (activeLayer !== 'entities') {
              draft.tiles[y][x] = null;
            }
            if (activeLayer !== 'blocks') {
              draft.coins = draft.coins.filter(
                c => !(c.x >= cMinX && c.x < cMaxX && c.y >= cMinY && c.y < cMaxY)
              );
              draft.enemies = draft.enemies.filter(
                e => !(e.x >= cMinX - 4 && e.x < cMaxX + 4 && e.y >= cMinY - 12 && e.y < cMaxY)
              );
            }
          } else if (brush.kind === 'coin') {
            if (draft.coins.length >= EDITOR_MAX_COINS) continue;
            draft.tiles[y][x] = null;
            const exists = draft.coins.some(
              c => Math.floor(c.x / 16) === x && Math.floor(c.y / 16) === y
            );
            if (!exists) {
              draft.coins.push({ x: x * 16 + 8, y: y * 16 });
            }
          } else if (brush.kind === 'tile') {
            const cleanMsg =
              brush.tileType === 'message_block'
                ? sanitizeMessageBlockText(messageBlockDraft) ||
                  'BEM-VINDO AO SUPER MARIO WORLD! BOA SORTE NA FASE!'
                : undefined;
            draft.tiles[y][x] = {
              type: brush.tileType,
              content:
                brush.tileType === 'question'
                  ? brush.content || 'coin'
                  : brush.tileType === 'exclam_yellow'
                  ? brush.content || 'mushroom'
                  : brush.tileType === 'exclam_green'
                  ? brush.content || 'feather'
                  : brush.tileType === 'exclam_red'
                  ? brush.content || 'fireflower'
                  : brush.tileType === 'exclam_pink'
                  ? sanitizeItemContentForAgeRating(brush.content || 'femboy', safeMode)
                  : brush.tileType === 'exclam_blue'
                  ? brush.content || 'leaf'
                  : 'none',
              bumpOffset: 0,
              bumpVel: 0,
              invisible: brush.invisible ? true : undefined,
              message: cleanMsg,
            };
          }
        }
        pruneKeyCavePipeWarps(draft);
        return draft;
      }, { recordUndo: true });
    },
    [currentLevel, activeOption, activeLayer, applyBrushAtCell, updateCurrentLevel, messageBlockDraft, safeMode]
  );

  // Lunar Magic Tool: Hollow Frame / Border Draw & Erase
  const applyFrameBrush = useCallback(
    (startTx: number, startTy: number, endTx: number, endTy: number, forceErase: boolean) => {
      if (!currentLevel) return;
      const minX = Math.max(0, Math.min(startTx, endTx));
      const maxX = Math.min(currentLevel.width - 1, Math.max(startTx, endTx));
      const minY = Math.max(0, Math.min(startTy, endTy));
      const maxY = Math.min(currentLevel.height - 1, Math.max(startTy, endTy));
      const brush: EditorBrushKind = forceErase ? { kind: 'erase' } : activeOption.brush;

      if (brush.kind !== 'erase' && brush.kind !== 'tile' && brush.kind !== 'coin') {
        applyBrushAtCell(endTx, endTy, forceErase);
        return;
      }

      updateCurrentLevel(draft => {
        for (let y = minY; y <= maxY; y++) {
          for (let x = minX; x <= maxX; x++) {
            const onBorder = x === minX || x === maxX || y === minY || y === maxY;
            if (!onBorder) continue;
            const cMinX = x * 16;
            const cMaxX = (x + 1) * 16;
            const cMinY = y * 16;
            const cMaxY = (y + 1) * 16;
            if (brush.kind === 'erase') {
              if (activeLayer !== 'entities') {
                draft.tiles[y][x] = null;
              }
              if (activeLayer !== 'blocks') {
                draft.coins = draft.coins.filter(
                  c => !(c.x >= cMinX && c.x < cMaxX && c.y >= cMinY && c.y < cMaxY)
                );
                draft.enemies = draft.enemies.filter(
                  e => !(e.x >= cMinX - 4 && e.x < cMaxX + 4 && e.y >= cMinY - 12 && e.y < cMaxY)
                );
              }
            } else if (brush.kind === 'coin') {
              if (draft.coins.length >= EDITOR_MAX_COINS) continue;
              draft.tiles[y][x] = null;
              const exists = draft.coins.some(
                c => Math.floor(c.x / 16) === x && Math.floor(c.y / 16) === y
              );
              if (!exists) {
                draft.coins.push({ x: x * 16 + 8, y: y * 16 });
              }
            } else if (brush.kind === 'tile') {
              const cleanMsg =
                brush.tileType === 'message_block'
                  ? sanitizeMessageBlockText(messageBlockDraft) ||
                    'BEM-VINDO AO SUPER MARIO WORLD! BOA SORTE NA FASE!'
                  : undefined;
              draft.tiles[y][x] = {
                type: brush.tileType,
                content:
                  brush.tileType === 'question'
                    ? brush.content || 'coin'
                    : brush.tileType === 'exclam_yellow'
                    ? brush.content || 'mushroom'
                    : brush.tileType === 'exclam_green'
                    ? brush.content || 'feather'
                    : brush.tileType === 'exclam_red'
                    ? brush.content || 'fireflower'
                    : brush.tileType === 'exclam_pink'
                    ? sanitizeItemContentForAgeRating(brush.content || 'femboy', safeMode)
                    : brush.tileType === 'exclam_blue'
                    ? brush.content || 'leaf'
                    : 'none',
                bumpOffset: 0,
                bumpVel: 0,
                invisible: brush.invisible ? true : undefined,
                message: cleanMsg,
              };
            }
          }
        }
        pruneKeyCavePipeWarps(draft);
        return draft;
      }, { recordUndo: true });
    },
    [currentLevel, activeOption, activeLayer, applyBrushAtCell, updateCurrentLevel, messageBlockDraft, safeMode]
  );

  // Lunar Magic Stamps (Prefabs rápidos)
  const applyLunarMagicStamp = useCallback(
    (
      stampId:
        | 'stairs_4x4'
        | 'coin_arc_5'
        | 'exclam_brick_combo'
        | 'note_bridge'
        | 'turn_bridge'
        | 'message_checkpoint'
        | 'smw_goal_castle'
        | 'key_keyhole_pair'
        | 'piranha_pipe'
        | 'lava_bridge'
        | 'platform_chasm'
        | 'secret_key_alcove'
        | 'switch_palace_altar'
    ) => {
      if (!currentLevel) return;
      const baseTx = Math.max(2, Math.min(currentLevel.width - 10, activeScreenIdx * 16 + 3));
      updateCurrentLevel(draft => {
        if (stampId === 'stairs_4x4') {
          for (let step = 0; step < 4; step++) {
            for (let row = 0; row <= step; row++) {
              const x = baseTx + step;
              const y = 12 - row;
              if (x < draft.width && y >= 0) {
                draft.tiles[y][x] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
              }
            }
          }
        } else if (stampId === 'coin_arc_5') {
          const arcOffsets: [number, number][] = [
            [0, 9],
            [1, 8],
            [2, 7],
            [3, 8],
            [4, 9],
          ];
          for (const [dx, ty] of arcOffsets) {
            if (draft.coins.length >= EDITOR_MAX_COINS) break;
            const cx = (baseTx + dx) * 16 + 8;
            const cy = ty * 16;
            if (!draft.coins.some(c => Math.abs(c.x - cx) < 8 && Math.abs(c.y - cy) < 8)) {
              draft.coins.push({ x: cx, y: cy });
            }
          }
        } else if (stampId === 'exclam_brick_combo') {
          const types: TileType[] = ['brick', 'question', 'exclam_yellow', 'question', 'brick'];
          types.forEach((tt, idx) => {
            const x = baseTx + idx;
            if (x < draft.width) {
              draft.tiles[9][x] = {
                type: tt,
                content: tt === 'question' ? 'coin' : tt === 'exclam_yellow' ? 'mushroom' : 'none',
                bumpOffset: 0,
                bumpVel: 0,
              };
            }
          });
        } else if (stampId === 'note_bridge') {
          for (let dx = 0; dx < 5; dx++) {
            const x = baseTx + dx;
            if (x < draft.width) {
              draft.tiles[10][x] = { type: 'note_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
            }
          }
        } else if (stampId === 'turn_bridge') {
          for (let dx = 0; dx < 6; dx++) {
            const x = baseTx + dx;
            if (x < draft.width) {
              draft.tiles[10][x] = { type: 'turn_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
            }
          }
        } else if (stampId === 'message_checkpoint') {
          placeMidwayCheckpointInLevel(draft, baseTx, 12);
          const msgTx = Math.min(draft.width - 2, baseTx + 3);
          draft.tiles[9][msgTx] = {
            type: 'message_block',
            content: 'none',
            bumpOffset: 0,
            bumpVel: 0,
            message:
              sanitizeMessageBlockText(messageBlockDraft) ||
              'PONTO DE CONTROLE ATIVADO! PULE PARA CONTINUAR A JORNADA!',
          };
        } else if (stampId === 'smw_goal_castle') {
          for (let py = 0; py < draft.height; py++) {
            for (let px = 0; px < draft.width; px++) {
              const t = draft.tiles[py][px];
              if (t && (t.type === 'pole' || t.type === 'pole_top')) {
                draft.tiles[py][px] = null;
              }
            }
          }
          const flagTile = Math.max(4, Math.min(draft.width - 9, baseTx));
          draft.tiles[12][flagTile] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
          for (let y = 3; y <= 11; y++) {
            draft.tiles[y][flagTile] = { type: 'pole', content: 'none', bumpOffset: 0, bumpVel: 0 };
          }
          draft.tiles[2][flagTile] = { type: 'pole_top', content: 'none', bumpOffset: 0, bumpVel: 0 };
          draft.flagX = flagTile * 16;

          const cStart = Math.min(draft.width - 6, flagTile + 3);
          for (let cx = cStart; cx <= cStart + 4 && cx < draft.width - 1; cx++) {
            for (let cy = 8; cy <= 12; cy++) {
              draft.tiles[cy][cx] = { type: 'castle_brick', content: 'none', bumpOffset: 0, bumpVel: 0 };
            }
            if ((cx - cStart) % 2 === 0) {
              draft.tiles[7][cx] = { type: 'castle_crenel', content: 'none', bumpOffset: 0, bumpVel: 0 };
            }
          }
          if (cStart + 2 < draft.width - 1) {
            draft.tiles[11][cStart + 2] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
            draft.tiles[12][cStart + 2] = { type: 'castle_door', content: 'none', bumpOffset: 0, bumpVel: 0 };
            draft.castleX = (cStart + 2) * 16;
          }
        } else if (stampId === 'key_keyhole_pair') {
          if (!draft.carryables) draft.carryables = [];
          if (!draft.keyholes) draft.keyholes = [];
          if (draft.carryables.length < EDITOR_MAX_CARRYABLES) {
            draft.carryables.push({ kind: 'key', x: baseTx * 16, y: 12 * 16 });
          }
          if (draft.keyholes.length < EDITOR_MAX_KEYHOLES) {
            draft.keyholes.push({ x: (baseTx + 3) * 16, y: 11 * 16 + 8 });
          }
        } else if (stampId === 'piranha_pipe') {
          if (baseTx + 1 < draft.width) {
            draft.tiles[10][baseTx] = { type: 'pipe_top_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
            draft.tiles[10][baseTx + 1] = { type: 'pipe_top_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
            for (let py = 11; py <= 12; py++) {
              draft.tiles[py][baseTx] = { type: 'pipe_body_left', content: 'none', bumpOffset: 0, bumpVel: 0 };
              draft.tiles[py][baseTx + 1] = { type: 'pipe_body_right', content: 'none', bumpOffset: 0, bumpVel: 0 };
            }
            if (draft.enemies.length < EDITOR_MAX_ENEMIES) {
              draft.enemies = draft.enemies.filter(
                e => !(e.type === 'piranha' && Math.abs(e.x - (baseTx * 16 + 8)) < 16)
              );
              draft.enemies.push({ type: 'piranha', x: baseTx * 16 + 8, y: 10 * 16 });
            }
          }
        } else if (stampId === 'lava_bridge') {
          for (let dx = 0; dx < 6; dx++) {
            const x = baseTx + dx;
            if (x >= draft.width) break;
            draft.tiles[11][x] = { type: 'bridge', content: 'none', bumpOffset: 0, bumpVel: 0 };
            draft.tiles[13][x] = { type: 'lava', content: 'none', bumpOffset: 0, bumpVel: 0 };
            draft.tiles[14][x] = { type: 'lava', content: 'none', bumpOffset: 0, bumpVel: 0 };
            draft.tiles[12][x] = null;
          }
        } else if (stampId === 'platform_chasm') {
          for (let dx = 0; dx < 6; dx++) {
            const x = baseTx + dx;
            if (x >= draft.width) break;
            draft.tiles[13][x] = null;
            draft.tiles[14][x] = null;
          }
          if (!draft.floatingPlatforms) draft.floatingPlatforms = [];
          if (draft.floatingPlatforms.length < EDITOR_MAX_FLOATING_PLATFORMS) {
            draft.floatingPlatforms.push({
              x: (baseTx + 1) * 16,
              y: 11 * 16,
              width: 48,
              axis: 'horizontal',
              range: 36,
              speed: 0.035,
              phase: 0,
            });
          }
        } else if (stampId === 'secret_key_alcove') {
          for (let dx = 0; dx < 6; dx++) {
            const x = baseTx + dx;
            if (x >= draft.width) break;
            draft.tiles[8][x] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
          }
          if (!draft.carryables) draft.carryables = [];
          if (!draft.keyholes) draft.keyholes = [];
          if (draft.carryables.length < EDITOR_MAX_CARRYABLES) {
            draft.carryables.push({ kind: 'key', x: (baseTx + 1) * 16, y: 12 * 16 });
          }
          if (draft.keyholes.length < EDITOR_MAX_KEYHOLES) {
            draft.keyholes.push({ x: (baseTx + 4) * 16, y: 11 * 16 + 8 });
          }
          placeWCoinInLevel(draft, baseTx + 2, 10);
        } else if (stampId === 'switch_palace_altar') {
          for (let dx = 0; dx < 5; dx++) {
            const x = baseTx + dx;
            if (x < draft.width) {
              draft.tiles[12][x] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
            }
          }
          if (baseTx + 2 < draft.width) {
            draft.tiles[11][baseTx + 2] = { type: 'yellow_switch', content: 'none', bumpOffset: 0, bumpVel: 0 };
            draft.tiles[8][baseTx + 1] = { type: 'exclam_yellow', content: 'mushroom', bumpOffset: 0, bumpVel: 0 };
            draft.tiles[8][baseTx + 3] = { type: 'exclam_green', content: 'feather', bumpOffset: 0, bumpVel: 0 };
          }
        }
        return draft;
      }, { recordUndo: true });
      notify(`Carimbo Lunar Magic aplicado na Tela T${String(activeScreenIdx).padStart(2, '0')}!`);
    },
    [currentLevel, activeScreenIdx, updateCurrentLevel, notify, messageBlockDraft]
  );

  // Lunar Magic Tool 2: Flood Fill (Balde de Tinta)
  const applyFloodFillAtCell = useCallback(
    (startTx: number, startTy: number, forceErase: boolean) => {
      if (!currentLevel) return;
      const brush: EditorBrushKind = forceErase ? { kind: 'erase' } : activeOption.brush;
      if (brush.kind !== 'erase' && brush.kind !== 'tile') {
        applyBrushAtCell(startTx, startTy, forceErase);
        return;
      }
      const originTile = currentLevel.tiles[startTy]?.[startTx] ?? null;
      const originKey = originTile ? `${originTile.type}:${originTile.invisible ? 1 : 0}` : 'EMPTY';
      const targetKey =
        brush.kind === 'erase' ? 'EMPTY' : `${brush.tileType}:${brush.invisible ? 1 : 0}`;
      if (originKey === targetKey) return;

      updateCurrentLevel(draft => {
        const visited = new Set<string>();
        const queue: [number, number][] = [[startTx, startTy]];
        let filled = 0;
        const maxCells = 600;
        while (queue.length > 0 && filled < maxCells) {
          const [cx, cy] = queue.shift()!;
          if (cx < 0 || cx >= draft.width || cy < 0 || cy >= draft.height) continue;
          const k = `${cx},${cy}`;
          if (visited.has(k)) continue;
          visited.add(k);
          const cell = draft.tiles[cy]?.[cx] ?? null;
          const cellKey = cell ? `${cell.type}:${cell.invisible ? 1 : 0}` : 'EMPTY';
          if (cellKey !== originKey) continue;

          if (brush.kind === 'erase') {
            draft.tiles[cy][cx] = null;
          } else {
            const cleanMsg =
              brush.tileType === 'message_block'
                ? sanitizeMessageBlockText(messageBlockDraft) ||
                  'BEM-VINDO AO SUPER MARIO WORLD! BOA SORTE NA FASE!'
                : undefined;
            draft.tiles[cy][cx] = {
              type: brush.tileType,
              content:
                brush.tileType === 'question'
                  ? brush.content || 'coin'
                  : brush.tileType === 'exclam_yellow'
                  ? brush.content || 'mushroom'
                  : brush.tileType === 'exclam_green'
                  ? brush.content || 'feather'
                  : brush.tileType === 'exclam_red'
                  ? brush.content || 'fireflower'
                  : brush.tileType === 'exclam_pink'
                  ? sanitizeItemContentForAgeRating(brush.content || 'femboy', safeMode)
                  : brush.tileType === 'exclam_blue'
                  ? brush.content || 'leaf'
                  : 'none',
              bumpOffset: 0,
              bumpVel: 0,
              invisible: brush.invisible ? true : undefined,
              message: cleanMsg,
            };
          }
          filled++;
          queue.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
        }
        pruneKeyCavePipeWarps(draft);
        return draft;
      }, { recordUndo: true });
    },
    [currentLevel, activeOption, applyBrushAtCell, updateCurrentLevel, messageBlockDraft, safeMode]
  );

  // Lunar Magic Tool 3: Eyedropper (Alt+Click or Pipette tool)
  const pickBrushAtCell = useCallback(
    (tx: number, ty: number) => {
      if (!currentLevel) return;
      const cellMinX = tx * 16;
      const cellMaxX = (tx + 1) * 16;
      const cellMinY = ty * 16;
      const cellMaxY = (ty + 1) * 16;

      if (activeLayer !== 'blocks') {
        const enemy = currentLevel.enemies.find(
          e => e.x >= cellMinX - 4 && e.x < cellMaxX + 4 && e.y >= cellMinY - 12 && e.y < cellMaxY
        );
        if (enemy) {
          const match = paletteOptions.find(
            o => o.brush.kind === 'enemy' && o.brush.enemyType === enemy.type
          );
          if (match) {
            setSelectedBrushId(match.id);
            setActiveTab(match.tab);
            setToolMode('pencil');
            notify(`Conta-gotas: ${match.label}`);
            return;
          }
        }
        const coin = currentLevel.coins.find(
          c => c.x >= cellMinX && c.x < cellMaxX && c.y >= cellMinY && c.y < cellMaxY
        );
        if (coin) {
          setSelectedBrushId('coin');
          setActiveTab('items');
          setToolMode('pencil');
          notify('Conta-gotas: Moeda Solta');
          return;
        }
      }
      if (activeLayer !== 'entities') {
        const tile = currentLevel.tiles[ty]?.[tx];
        if (tile) {
          if (tile.type === 'question') {
            setQuestionContent(tile.content || 'coin');
            setInvisibleBlock(Boolean(tile.invisible));
            setSelectedBrushId('tile_question');
            setActiveTab('items');
            setToolMode('pencil');
            notify('Conta-gotas: Bloco ?');
            return;
          }
          if (tile.type === 'message_block') {
            setInvisibleBlock(Boolean(tile.invisible));
            setMessageBlockDraft(tile.message || '');
            setSelectedTileCoord({ tx, ty });
            setSelectedBrushId('tile_message_block');
            setActiveTab('blocks');
            setToolMode('pencil');
            notify('Conta-gotas: Caixa Mensagem');
            return;
          }
          const tileMatch = paletteOptions.find(
            o => o.brush.kind === 'tile' && o.brush.tileType === tile.type
          );
          if (tileMatch) {
            setInvisibleBlock(Boolean(tile.invisible));
            setSelectedTileCoord({ tx, ty });
            setSelectedBrushId(tileMatch.id);
            setActiveTab(tileMatch.tab);
            setToolMode('pencil');
            notify(`Conta-gotas: ${tileMatch.label}`);
            return;
          }
        }
      }
      notify('Célula vazia.');
    },
    [currentLevel, paletteOptions, activeLayer, notify]
  );

  // Lunar Magic Tool 4: Copy & Paste Region
  const copyRegionToClipboard = useCallback(
    (startTx: number, startTy: number, endTx: number, endTy: number) => {
      if (!currentLevel) return;
      const minX = Math.max(0, Math.min(startTx, endTx));
      const maxX = Math.min(currentLevel.width - 1, Math.max(startTx, endTx));
      const minY = Math.max(0, Math.min(startTy, endTy));
      const maxY = Math.min(currentLevel.height - 1, Math.max(startTy, endTy));
      const width = maxX - minX + 1;
      const height = maxY - minY + 1;
      const tiles: (BlockTile | null)[][] = [];
      for (let dy = 0; dy < height; dy++) {
        const row: (BlockTile | null)[] = [];
        for (let dx = 0; dx < width; dx++) {
          const src = currentLevel.tiles[minY + dy]?.[minX + dx];
          row.push(src ? { ...src } : null);
        }
        tiles.push(row);
      }
      const coins = currentLevel.coins
        .filter(c => {
          const ctxTx = Math.floor(c.x / 16);
          const ctxTy = Math.floor(c.y / 16);
          return ctxTx >= minX && ctxTx <= maxX && ctxTy >= minY && ctxTy <= maxY;
        })
        .map(c => ({ dx: Math.floor(c.x / 16) - minX, dy: Math.floor(c.y / 16) - minY }));
      const enemies = currentLevel.enemies
        .filter(e => {
          const etx = Math.floor(e.x / 16);
          const ety = Math.floor(e.y / 16);
          return etx >= minX && etx <= maxX && ety >= minY && ety <= maxY;
        })
        .map(e => ({ type: e.type, dx: Math.floor(e.x / 16) - minX, dy: Math.floor(e.y / 16) - minY }));

      setRegionClipboard({ width, height, tiles, coins, enemies });
      setLastCopiedRect({ minX, minY, maxX, maxY });
      setToolMode('paste');
      notify(`Região ${width}x${height} copiada! Clique para colar ou use Ações de Seleção.`);
    },
    [currentLevel, notify]
  );

  const handleMirrorSelectedRegion = useCallback(() => {
    if (!currentLevel || !lastCopiedRect) return;
    const { minX, minY, maxX, maxY } = lastCopiedRect;
    updateCurrentLevel(
      draft => {
        for (let ty = minY; ty <= maxY; ty++) {
          const row = draft.tiles[ty];
          if (!row) continue;
          const slice = [];
          for (let tx = minX; tx <= maxX; tx++) {
            slice.push(row[tx] ? { ...row[tx]! } : null);
          }
          slice.reverse();
          for (let i = 0; i < slice.length; i++) {
            const t = slice[i];
            if (t) {
              if (t.type === 'pipe_top_left') t.type = 'pipe_top_right';
              else if (t.type === 'pipe_top_right') t.type = 'pipe_top_left';
              else if (t.type === 'pipe_body_left') t.type = 'pipe_body_right';
              else if (t.type === 'pipe_body_right') t.type = 'pipe_body_left';
              else if (t.type === 'pipe_warp_top_left') t.type = 'pipe_warp_top_right';
              else if (t.type === 'pipe_warp_top_right') t.type = 'pipe_warp_top_left';
            }
            row[minX + i] = t;
          }
        }
        const boxMinPx = minX * 16;
        const boxMaxPx = (maxX + 1) * 16;
        const boxMinPy = minY * 16;
        const boxMaxPy = (maxY + 1) * 16;
        draft.coins = draft.coins.map(c =>
          c.x >= boxMinPx && c.x < boxMaxPx && c.y >= boxMinPy && c.y < boxMaxPy
            ? { ...c, x: boxMinPx + boxMaxPx - c.x - 16 }
            : c
        );
        draft.enemies = draft.enemies.map(en =>
          en.x >= boxMinPx && en.x < boxMaxPx && en.y >= boxMinPy && en.y < boxMaxPy
            ? {
                ...en,
                x: boxMinPx + boxMaxPx - en.x - 16,
                facing: en.facing === 'right' ? 'left' : 'right',
              }
            : en
        );
        pruneKeyCavePipeWarps(draft);
        return draft;
      },
      { recordUndo: true }
    );
    notify(`Seleção (${maxX - minX + 1}x${maxY - minY + 1}) espelhada horizontalmente!`);
  }, [currentLevel, lastCopiedRect, updateCurrentLevel, notify]);

  const handleClearSelectedRegion = useCallback(() => {
    if (!currentLevel || !lastCopiedRect) return;
    const { minX, minY, maxX, maxY } = lastCopiedRect;
    updateCurrentLevel(
      draft => {
        for (let ty = minY; ty <= maxY; ty++) {
          for (let tx = minX; tx <= maxX; tx++) {
            if (draft.tiles[ty]) draft.tiles[ty][tx] = null;
          }
        }
        const boxMinPx = minX * 16;
        const boxMaxPx = (maxX + 1) * 16;
        const boxMinPy = minY * 16;
        const boxMaxPy = (maxY + 1) * 16;
        draft.coins = draft.coins.filter(
          c => !(c.x >= boxMinPx && c.x < boxMaxPx && c.y >= boxMinPy && c.y < boxMaxPy)
        );
        draft.enemies = draft.enemies.filter(
          e => !(e.x >= boxMinPx && e.x < boxMaxPx && e.y >= boxMinPy && e.y < boxMaxPy)
        );
        pruneKeyCavePipeWarps(draft);
        return draft;
      },
      { recordUndo: true }
    );
    notify(`Seleção (${maxX - minX + 1}x${maxY - minY + 1}) limpa!`);
  }, [currentLevel, lastCopiedRect, updateCurrentLevel, notify]);

  const handleFillSelectedRegion = useCallback(() => {
    if (!currentLevel || !lastCopiedRect) return;
    const brush = activeOption.brush;
    if (brush.kind !== 'tile') {
      notifyError('Selecione um Bloco ou Terreno na paleta para preencher a seleção!');
      return;
    }
    const { minX, minY, maxX, maxY } = lastCopiedRect;
    updateCurrentLevel(
      draft => {
        const cleanMsg =
          brush.tileType === 'message_block'
            ? sanitizeMessageBlockText(messageBlockDraft) ||
              'BEM-VINDO AO SUPER MARIO WORLD! BOA SORTE NA FASE!'
            : undefined;
        for (let ty = minY; ty <= maxY; ty++) {
          for (let tx = minX; tx <= maxX; tx++) {
            if (!draft.tiles[ty]) continue;
            draft.tiles[ty][tx] = {
              type: brush.tileType,
              content:
                brush.tileType === 'question'
                  ? brush.content || 'coin'
                  : brush.tileType === 'exclam_yellow'
                  ? brush.content || 'mushroom'
                  : brush.tileType === 'exclam_green'
                  ? brush.content || 'feather'
                  : brush.tileType === 'exclam_red'
                  ? brush.content || 'fireflower'
                  : brush.tileType === 'exclam_pink'
                  ? sanitizeItemContentForAgeRating(brush.content || 'femboy', safeMode)
                  : brush.tileType === 'exclam_blue'
                  ? brush.content || 'leaf'
                  : 'none',
              bumpOffset: 0,
              bumpVel: 0,
              invisible: brush.invisible ? true : undefined,
              ...(cleanMsg !== undefined ? { message: cleanMsg } : {}),
            };
          }
        }
        pruneKeyCavePipeWarps(draft);
        return draft;
      },
      { recordUndo: true }
    );
    notify(`Seleção (${maxX - minX + 1}x${maxY - minY + 1}) preenchida com ${activeOption.label}!`);
  }, [currentLevel, lastCopiedRect, activeOption, messageBlockDraft, updateCurrentLevel, notify, notifyError]);

  const pasteClipboardAtCell = useCallback(
    (tx: number, ty: number) => {
      if (!currentLevel || !regionClipboard) return;
      updateCurrentLevel(draft => {
        for (let dy = 0; dy < regionClipboard.height; dy++) {
          const targetY = ty + dy;
          if (targetY < 0 || targetY >= draft.height) continue;
          for (let dx = 0; dx < regionClipboard.width; dx++) {
            const targetX = tx + dx;
            if (targetX < 0 || targetX >= draft.width) continue;
            const srcTile = regionClipboard.tiles[dy][dx];
            draft.tiles[targetY][targetX] = srcTile ? { ...srcTile } : null;
          }
        }
        regionClipboard.coins.forEach(c => {
          const cx = tx + c.dx;
          const cy = ty + c.dy;
          if (cx >= 0 && cx < draft.width && cy >= 0 && cy < draft.height && draft.coins.length < EDITOR_MAX_COINS) {
            draft.coins.push({ x: cx * 16 + 8, y: cy * 16 });
          }
        });
        regionClipboard.enemies.forEach(e => {
          const ex = tx + e.dx;
          const ey = ty + e.dy;
          if (ex >= 0 && ex < draft.width && ey >= 0 && ey < draft.height && draft.enemies.length < EDITOR_MAX_ENEMIES) {
            draft.enemies.push({ type: e.type, x: ex * 16, y: ey * 16 });
          }
        });
        pruneKeyCavePipeWarps(draft);
        return draft;
      }, { recordUndo: true });
      notify(`Carimbo ${regionClipboard.width}x${regionClipboard.height} colado!`);
    },
    [currentLevel, regionClipboard, updateCurrentLevel, notify]
  );

  // Release transient interaction state & canvas backing store when closing editor
  useEffect(() => {
    if (!isOpen) {
      isDrawingRef.current = false;
      lastPaintedCellRef.current = null;
      dragEraseModeRef.current = false;
      strokeSnapshotRef.current = null;
      strokeCommittedRef.current = false;
      rectDragStartRef.current = null;
      setRectSelection(null);
      setLineSelection(null);
      setLastCopiedRect(null);
      setHoverCell(null);
      if (canvasRef.current) {
        canvasRef.current.width = 0;
        canvasRef.current.height = 0;
      }
    }
  }, [isOpen]);

  // Draw only the visible horizontal viewport slice so backing-store width stays <= 2048px (prevents GPU black screen — R1.16.1IZ.4)
  const drawEditorCanvas = useCallback(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas || !currentLevel) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const totalW = currentLevel.width * cellSize;
    const totalH = currentLevel.height * cellSize;
    const scrollEl = scrollContainerRef.current;
    const viewportW = scrollEl?.clientWidth && scrollEl.clientWidth > 0 ? scrollEl.clientWidth : Math.min(totalW, 1280);
    const drawW = Math.max(1, Math.min(totalW, Math.min(EDITOR_MAX_CANVAS_BACKING_WIDTH, Math.max(viewportW + cellSize * 4, 1024))));
    const rawScrollLeft = scrollEl?.scrollLeft ?? 0;
    const offsetX = Math.max(0, Math.min(Math.floor(rawScrollLeft), Math.max(0, totalW - drawW)));

    if (canvas.width !== drawW || canvas.height !== totalH) {
      canvas.width = drawW;
      canvas.height = totalH;
    }
    canvas.style.width = `${drawW}px`;
    canvas.style.height = `${totalH}px`;
    canvas.style.transform = `translateX(${offsetX}px)`;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // Background sky (solid or vertical top-to-bottom Lunar Magic gradient)
    const skyBottom = currentLevel.bgColor || THEME_BG_COLORS[currentLevel.theme] || '#5c94fc';
    if (currentLevel.bgColorTop) {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, totalH);
      skyGrad.addColorStop(0, currentLevel.bgColorTop);
      skyGrad.addColorStop(1, skyBottom);
      ctx.fillStyle = skyGrad;
    } else {
      ctx.fillStyle = skyBottom;
    }
    ctx.fillRect(0, 0, drawW, totalH);

    const startTx = Math.max(0, Math.floor(offsetX / cellSize) - 1);
    const endTx = Math.min(currentLevel.width - 1, Math.ceil((offsetX + drawW) / cellSize) + 1);

    // Draw visible tiles
    for (let ty = 0; ty < currentLevel.height; ty++) {
      const row = currentLevel.tiles[ty];
      if (!row) continue;
      for (let tx = startTx; tx <= endTx; tx++) {
        const block = row[tx];
        if (!block) continue;
        const dx = tx * cellSize - offsetX;
        const dy = ty * cellSize;

        let sprite: HTMLCanvasElement | null = null;
        switch (block.type) {
          case 'ground':
            sprite = atlas.tileGround;
            break;
          case 'underground_ground':
            sprite = atlas.tileGroundUnderground;
            break;
          case 'brick':
            sprite = atlas.tileBrick;
            break;
          case 'underground_brick':
            sprite = atlas.tileBrickUnderground;
            break;
          case 'coral':
            sprite = atlas.tileCoral;
            break;
          case 'sea_ground':
            sprite = atlas.tileSeaGround;
            break;
          case 'ghost_floor':
            sprite = atlas.tileGhostFloor;
            break;
          case 'ghost_brick':
            sprite = atlas.tileGhostBrick;
            break;
          case 'question':
            sprite = atlas.tileQuestionFrames[0];
            break;
          case 'question_empty':
            sprite = atlas.tileQuestionEmpty;
            break;
          case 'exclam_yellow':
            sprite = atlas.tileExclamYellowActive;
            break;
          case 'exclam_green':
            sprite = atlas.tileExclamGreenActive;
            break;
          case 'exclam_red':
            sprite = atlas.tileExclamRedActive;
            break;
          case 'exclam_pink':
            sprite = atlas.tileExclamPinkActive;
            break;
          case 'exclam_blue':
            sprite = atlas.tileExclamBlueActive;
            break;
          case 'yellow_switch':
            sprite = atlas.tileYellowSwitch;
            break;
          case 'yellow_switch_pressed':
            sprite = atlas.tileYellowSwitchPressed;
            break;
          case 'green_switch':
            sprite = atlas.tileGreenSwitch;
            break;
          case 'green_switch_pressed':
            sprite = atlas.tileGreenSwitchPressed;
            break;
          case 'red_switch':
            sprite = atlas.tileRedSwitch;
            break;
          case 'red_switch_pressed':
            sprite = atlas.tileRedSwitchPressed;
            break;
          case 'pink_switch':
            sprite = atlas.tilePinkSwitch;
            break;
          case 'pink_switch_pressed':
            sprite = atlas.tilePinkSwitchPressed;
            break;
          case 'blue_switch':
            sprite = atlas.tileBlueSwitch;
            break;
          case 'blue_switch_pressed':
            sprite = atlas.tileBlueSwitchPressed;
            break;
          case 'hard_block':
            sprite = atlas.tileHardBlock;
            break;
          case 'pipe_top_left':
          case 'pipe_warp_top_left':
            sprite = atlas.pipeTopLeft;
            break;
          case 'pipe_top_right':
          case 'pipe_warp_top_right':
            sprite = atlas.pipeTopRight;
            break;
          case 'pipe_body_left':
            sprite = atlas.pipeBodyLeft;
            break;
          case 'pipe_body_right':
            sprite = atlas.pipeBodyRight;
            break;
          case 'pipe_horiz_top':
            sprite = atlas.pipeHorizTop;
            break;
          case 'pipe_horiz_bottom':
            sprite = atlas.pipeHorizBottom;
            break;
          case 'pipe_horiz_right_top':
            sprite = atlas.pipeHorizRightTop;
            break;
          case 'pipe_horiz_right_bottom':
            sprite = atlas.pipeHorizRightBottom;
            break;
          case 'castle_brick':
          case 'castle_stone':
            sprite = atlas.castleBrick;
            break;
          case 'castle_crenel':
            sprite = atlas.castleCrenel;
            break;
          case 'castle_window':
            sprite = atlas.castleWindow;
            break;
          case 'bonus_block':
            sprite = atlas.tileExclamYellowActive || atlas.tileQuestionEmpty;
            break;
          case 'castle_door':
            sprite = atlas.castleDoor;
            break;
          case 'ghost_door_top':
            sprite = atlas.ghostDoorTop;
            break;
          case 'ghost_door_bottom':
            sprite = atlas.ghostDoorBottom;
            break;
          case 'pole':
            sprite = atlas.flagPoleBody;
            break;
          case 'pole_top':
            sprite = atlas.flagPoleTop;
            break;
          case 'lava':
            sprite = atlas.tileLavaFrames[0];
            break;
          case 'bridge':
            sprite = atlas.tileBridge;
            break;
          case 'axe':
            sprite = atlas.tileAxeFrames[0];
            break;
          case 'grass_ground':
            sprite = atlas.tileGrassGround;
            break;
          case 'dirt':
            sprite = atlas.tileDirt;
            break;
          case 'sand_ground':
            sprite = atlas.tileSandGround;
            break;
          case 'sandstone_brick':
            sprite = atlas.tileSandstoneBrick;
            break;
          case 'snow_ground':
            sprite = atlas.tileSnowGround;
            break;
          case 'ice_block':
            sprite = atlas.tileIceBlock;
            break;
          case 'wood_plank':
            sprite = atlas.tileWoodPlank;
            break;
          case 'moss_stone':
            sprite = atlas.tileMossStone;
            break;
          case 'cloud_block':
            sprite = atlas.tileCloudBlock;
            break;
          case 'obsidian_brick':
            sprite = atlas.tileObsidianBrick;
            break;
          case 'note_block':
            sprite = atlas.tileNoteBlock;
            break;
          case 'turn_block':
            sprite = atlas.tileTurnBlock;
            break;
          case 'message_block':
            sprite = atlas.tileMessageBlock;
            break;
        }

        ctx.save();
        if (activeLayer === 'entities') {
          ctx.globalAlpha = block.invisible ? 0.2 : 0.35;
        } else if (block.invisible) {
          ctx.globalAlpha = 0.45;
        }
        if (sprite) {
          ctx.drawImage(sprite, dx, dy, cellSize, cellSize);
        }
        if (block.invisible) {
          ctx.globalAlpha = activeLayer === 'entities' ? 0.45 : 1;
          ctx.strokeStyle = '#fce078';
          ctx.setLineDash([3, 2]);
          ctx.strokeRect(dx + 1, dy + 1, cellSize - 2, cellSize - 2);
        }
        if (block.type === 'question' && block.content !== 'none' && block.content !== 'coin') {
          const itemSprite =
            block.content === 'mushroom'
              ? atlas.itemMushroomSuper
              : block.content === 'fireflower'
              ? atlas.itemFireFlowerFrames[0]
              : block.content === 'leaf'
              ? atlas.itemSuperLeaf
              : block.content === 'feather'
              ? atlas.itemFeather
              : block.content === 'femboy'
              ? safeMode
                ? atlas.itemFeather
                : atlas.itemFemboy
              : block.content === '1up'
              ? atlas.itemMushroom1Up
              : atlas.itemCoinFrames[0];
          if (itemSprite) {
            const badgeSize = Math.max(8, Math.round(cellSize * 0.55));
            ctx.drawImage(
              itemSprite,
              dx + cellSize - badgeSize,
              dy + cellSize - badgeSize,
              badgeSize,
              badgeSize
            );
          }
        }
        if (showExitsOverlay) {
          if (
            block.type === 'pipe_warp_top_left' &&
            (currentLevel.pipeWarps || []).some(
              pw =>
                pw.toLevel === KEY_CAVE_PIPE_TARGET &&
                Math.floor(pw.from.x / 16) === tx &&
                Math.floor((pw.from.y + pw.from.height) / 16) === ty
            )
          ) {
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 2;
            ctx.strokeRect(dx + 1, dy + 1, cellSize * 2 - 2, cellSize - 2);
            const keyBadge = Math.max(10, Math.round(cellSize * 0.72));
            ctx.drawImage(
              atlas.itemKey,
              dx + cellSize - keyBadge / 2,
              dy + Math.round((cellSize - keyBadge) / 2),
              keyBadge,
              keyBadge
            );
          } else if (
            block.type === 'pipe_warp_top_left' &&
            (currentLevel.pipeWarps || []).some(
              pw =>
                isSurfaceExitPipeWarp(currentLevel, pw) &&
                Math.floor(pw.from.x / 16) === tx &&
                Math.floor((pw.from.y + pw.from.height) / 16) === ty
            )
          ) {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2;
            ctx.strokeRect(dx + 1, dy + 1, cellSize * 2 - 2, cellSize - 2);
            ctx.fillStyle = '#0284c7';
            const badgeSize = Math.max(10, Math.round(cellSize * 0.56));
            const bx = dx + cellSize - badgeSize / 2;
            const by = dy + Math.round((cellSize - badgeSize) / 2);
            ctx.fillRect(bx, by, badgeSize, badgeSize);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(bx + Math.round(badgeSize * 0.4), by + 2, Math.max(2, Math.round(badgeSize * 0.2)), badgeSize - 4);
            ctx.fillRect(bx + 2, by + Math.round(badgeSize * 0.35), badgeSize - 4, Math.max(2, Math.round(badgeSize * 0.2)));
          } else if (
            block.type === 'pipe_warp_top_left' &&
            (currentLevel.pipeWarps || []).some(
              pw =>
                pw.type === 'down' &&
                pw.toLevel !== KEY_CAVE_PIPE_TARGET &&
                !isSurfaceExitPipeWarp(currentLevel, pw) &&
                Math.floor(pw.from.x / 16) === tx &&
                Math.floor((pw.from.y + pw.from.height) / 16) === ty
            )
          ) {
            ctx.strokeStyle = '#c084fc';
            ctx.lineWidth = 2;
            ctx.strokeRect(dx + 1, dy + 1, cellSize * 2 - 2, cellSize - 2);
            ctx.fillStyle = '#7e22ce';
            ctx.fillRect(dx + cellSize - 7, dy + 2, 14, 10);
            ctx.fillStyle = '#fde047';
            ctx.font = 'bold 8px monospace';
            ctx.fillText('W', dx + cellSize - 3, dy + 10);
          } else if (
            block.type === 'pipe_horiz_top' &&
            (currentLevel.pipeWarps || []).some(
              pw =>
                pw.type === 'right' &&
                Math.floor((pw.from.x + pw.from.width) / 16) === tx &&
                Math.floor(pw.from.y / 16) === ty
            )
          ) {
            ctx.strokeStyle = '#c084fc';
            ctx.lineWidth = 2;
            ctx.strokeRect(dx + 1, dy + 1, cellSize - 2, cellSize * 2 - 2);
            ctx.fillStyle = '#7e22ce';
            ctx.fillRect(dx + 2, dy + 2, 12, 10);
            ctx.fillStyle = '#fde047';
            ctx.font = 'bold 8px monospace';
            ctx.fillText('→', dx + 4, dy + 10);
          } else if (
            block.type === 'pipe_horiz_right_top' &&
            (currentLevel.pipeWarps || []).some(
              pw =>
                pw.type === 'left' &&
                Math.floor(pw.from.x / 16) - 1 === tx &&
                Math.floor(pw.from.y / 16) === ty
            )
          ) {
            ctx.strokeStyle = '#c084fc';
            ctx.lineWidth = 2;
            ctx.strokeRect(dx + 1, dy + 1, cellSize - 2, cellSize * 2 - 2);
            ctx.fillStyle = '#7e22ce';
            ctx.fillRect(dx + 2, dy + 2, 12, 10);
            ctx.fillStyle = '#fde047';
            ctx.font = 'bold 8px monospace';
            ctx.fillText('←', dx + 4, dy + 10);
          } else if (block.type === 'ghost_door_top') {
            const matchingDoorWarp = (currentLevel.pipeWarps || []).find(
              pw =>
                pw.type === 'door' &&
                Math.floor(pw.from.x / 16) === tx &&
                Math.floor(pw.from.y / 16) === ty
            );
            if (matchingDoorWarp) {
              const isOutsideExit = isGhostOutsideExitDoorWarp(currentLevel, matchingDoorWarp);
              ctx.strokeStyle = isOutsideExit ? '#10b981' : '#c084fc';
              ctx.lineWidth = 2;
              ctx.strokeRect(dx + 1, dy + 1, cellSize - 2, cellSize * 2 - 2);
              const badgeSize = Math.max(8, Math.round(cellSize * 0.45));
              const bx = dx + cellSize - badgeSize - 1;
              const by = dy + 1;
              ctx.fillStyle = isOutsideExit ? '#059669' : '#7e22ce';
              ctx.fillRect(bx, by, badgeSize, badgeSize);
              ctx.fillStyle = isOutsideExit ? '#ffffff' : '#fde047';
              ctx.fillRect(
                bx + Math.max(1, Math.floor(badgeSize * 0.25)),
                by + Math.max(1, Math.floor(badgeSize * 0.25)),
                Math.max(2, Math.ceil(badgeSize * 0.5)),
                Math.max(2, Math.ceil(badgeSize * 0.5))
              );
            }
          }
        }
        ctx.restore();
      }
    }

    // Draw SMW Points Goal Gate preview (2.5D dual pillar + top arch + grounded pedestal + tape)
    if (currentLevel.flagX > 0 && currentLevel.flagX < currentLevel.width * 16) {
      const fx = (currentLevel.flagX / 16) * cellSize - offsetX;
      if (fx >= -cellSize * 3 && fx <= drawW + cellSize * 2) {
        const frontX = fx + cellSize * 1.25;
        const frontTopOffset = cellSize * 0.375;

        // Top 2.5D connecting beam between back cap and front cap
        ctx.save();
        ctx.strokeStyle = '#181828';
        ctx.lineWidth = Math.max(3, Math.round(cellSize * 0.35));
        ctx.beginPath();
        ctx.moveTo(fx + cellSize * 0.55, 2.45 * cellSize);
        ctx.lineTo(frontX + cellSize * 0.5, 2.45 * cellSize + frontTopOffset);
        ctx.stroke();

        ctx.strokeStyle = '#dce4f2';
        ctx.lineWidth = Math.max(2, Math.round(cellSize * 0.2));
        ctx.beginPath();
        ctx.moveTo(fx + cellSize * 0.55, 2.45 * cellSize);
        ctx.lineTo(frontX + cellSize * 0.5, 2.45 * cellSize + frontTopOffset);
        ctx.stroke();

        // Moving Goal Tape ribbon between pillars
        ctx.drawImage(atlas.flagTriangle, fx + cellSize * 0.55, 4.2 * cellSize, cellSize * 1.15, cellSize * 0.9);

        // Front pillar extending cleanly down to row 13 ground pedestal
        for (let py = 3; py <= 12; py++) {
          ctx.drawImage(
            atlas.flagPoleBody,
            frontX,
            py * cellSize + (py === 3 ? frontTopOffset : 0),
            cellSize,
            py === 3 ? cellSize - frontTopOffset : cellSize
          );
        }
        ctx.drawImage(atlas.flagPoleTop, frontX, 2 * cellSize + frontTopOffset, cellSize, cellSize);

        // Grounded pedestal base under front pillar
        ctx.fillStyle = '#181828';
        ctx.fillRect(frontX + cellSize * 0.08, 12.7 * cellSize, cellSize * 0.84, cellSize * 0.3);
        ctx.fillStyle = '#8494b0';
        ctx.fillRect(frontX + cellSize * 0.14, 12.76 * cellSize, cellSize * 0.72, cellSize * 0.18);
        ctx.restore();
      }
    }

    // Draw standalone coins, W-Coins, Checkpoints & Sprites Layer
    const scale = cellSize / 16;
    if (showSpritesLayer) {
      ctx.save();
      if (activeLayer === 'blocks') {
        ctx.globalAlpha = 0.32;
      }
      currentLevel.coins.forEach(c => {
        const cx = (c.x - 8) * scale - offsetX;
        if (cx < -cellSize || cx > drawW + cellSize) return;
        const cy = c.y * scale;
        ctx.drawImage(atlas.itemCoinFrames[0], cx, cy, cellSize, cellSize);
      });

      (currentLevel.wCoins || []).forEach(wc => {
        const wx = wc.x * scale - offsetX;
        if (wx < -cellSize * 2 || wx > drawW + cellSize * 2) return;
        const wy = wc.y * scale;
        ctx.save();
        ctx.fillStyle = '#f8d838';
        ctx.beginPath();
        ctx.arc(wx + cellSize * 0.56, wy + cellSize * 0.56, cellSize * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#78350f';
        ctx.font = `bold ${Math.max(9, Math.round(10 * scale))}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillText('W', wx + cellSize * 0.56, wy + cellSize * 0.78);
        ctx.restore();
      });

      (currentLevel.checkpoints || []).forEach(cp => {
        if (!cp.visible) return;
        const cx = cp.x * scale - offsetX;
        if (cx < -cellSize * 2 || cx > drawW + cellSize * 2) return;
        const cy = (cp.respawnPos.y + 16) * scale;
        const h = cellSize * 2.1;
        ctx.save();
        ctx.fillStyle = '#dce4f2';
        ctx.fillRect(cx, cy - h, Math.max(2, Math.round(3 * scale)), h);
        ctx.fillRect(cx + cellSize * 0.85, cy - h, Math.max(2, Math.round(3 * scale)), h);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx + 2, cy - cellSize * 0.9, cellSize * 0.85, Math.max(3, Math.round(3 * scale)));
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(cx + 3, cy - cellSize * 0.85, cellSize * 0.75, Math.max(1, Math.round(scale)));
        ctx.restore();
      });

      // Draw floating platforms preview
      (currentLevel.floatingPlatforms || []).forEach(fp => {
        const px = fp.x * scale - offsetX;
        const pw = fp.width * scale;
        if (px + pw < -cellSize || px > drawW + cellSize) return;
        const py = fp.y * scale;
        const ph = (fp.height ?? 10) * scale;
        ctx.save();
        ctx.fillStyle = '#483068';
        ctx.fillRect(px, py, pw, ph);
        ctx.fillStyle = '#9070c8';
        ctx.fillRect(px, py, pw, Math.max(2, Math.round(2 * scale)));
        ctx.strokeStyle = '#c4b5fd';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, pw - 1, ph - 1);
        ctx.fillStyle = '#e9d5ff';
        ctx.font = `${Math.max(8, Math.round(9 * scale))}px monospace`;
        ctx.fillText(fp.axis === 'horizontal' ? '↔' : fp.axis === 'vertical' ? '↕' : '~', px + 4, py + ph - 2);
        ctx.restore();
      });

      // Draw enemies
      currentLevel.enemies.forEach(e => {
        const drawX = (e.type === 'piranha' ? e.x - 4 : e.x) * scale - offsetX;
        if (drawX < -cellSize * 2 || drawX > drawW + cellSize * 2) return;
        const ey = e.y * scale;
        let sprite: HTMLCanvasElement = atlas.goombaWalk1;
        let w = 16;
        let h = 16;

        switch (e.type) {
          case 'koopa':
            sprite = atlas.koopaWalk1;
            h = 24;
            break;
          case 'red_koopa':
            sprite = atlas.redKoopaWalk1;
            h = 24;
            break;
          case 'paratroopa':
            sprite = atlas.paratroopa1;
            h = 24;
            break;
          case 'hammer_bro':
            sprite = atlas.hammerBroWalk1;
            h = 24;
            break;
          case 'piranha':
            sprite = atlas.piranha1;
            break;
          case 'blooper':
            sprite = atlas.blooper1;
            break;
          case 'cheep_cheep':
            sprite = atlas.cheepCheep1;
            break;
          case 'fast_cheep':
            sprite = atlas.fastCheep1;
            break;
          case 'bullet_bill':
            sprite = atlas.bulletBill;
            break;
          case 'lava_bubble':
            sprite = atlas.lavaBubble1;
            break;
          case 'boo':
            sprite = atlas.booChase;
            break;
          case 'dry_bones':
            sprite = atlas.dryBonesWalk1;
            h = 24;
            break;
          case 'bowser':
            sprite = atlas.bowser1;
            w = 24;
            h = 24;
            break;
          case 'spiny':
            sprite = atlas.spiny1;
            break;
          case 'buzzy_beetle':
            sprite = atlas.buzzyBeetle1;
            break;
          case 'monty_mole':
            sprite = atlas.montyMole1;
            break;
          case 'chargin_chuck':
            sprite = atlas.charginChuck1;
            w = 18;
            h = 24;
            break;
          case 'rex':
            sprite = atlas.rexTall1;
            h = 24;
            break;
          case 'thwomp':
            sprite = atlas.thwompIdle;
            w = 24;
            h = 24;
            break;
          case 'spike_top':
            sprite = atlas.spikeTop1;
            break;
          case 'bob_omb':
            sprite = atlas.bobOmb1;
            break;
          case 'para_goomba':
            sprite = atlas.paraGoomba1;
            break;
          case 'swoop':
            sprite = atlas.swoopHang;
            break;
          case 'pokey':
            sprite = atlas.pokey1;
            h = 32;
            break;
          case 'lakitu':
            sprite = atlas.lakitu1;
            h = 24;
            break;
          case 'magikoopa':
            sprite = atlas.magikoopa1;
            h = 24;
            break;
          case 'wiggler':
            sprite = atlas.wiggler1;
            w = 24;
            break;
          case 'torpedo_ted':
            sprite = atlas.torpedoTed1;
            break;
          case 'boom_boom':
            sprite = atlas.boomBoom1;
            w = 24;
            h = 24;
            break;
          case 'galoomba':
            sprite = atlas.galoomba1;
            break;
          case 'chain_chomp':
            sprite = atlas.chainChomp1;
            w = 20;
            h = 20;
            break;
          case 'shy_guy':
            sprite = atlas.shyGuy1;
            break;
          case 'koopatrol':
            sprite = atlas.koopatrol1;
            h = 24;
            break;
          case 'fire_bro':
            sprite = atlas.fireBro1;
            h = 24;
            break;
          case 'boomerang_bro':
            sprite = atlas.boomerangBro1;
            h = 24;
            break;
          case 'fuzzy':
            sprite = atlas.fuzzy1;
            break;
          case 'sumo_bro':
            sprite = atlas.sumoBro1;
            w = 18;
            h = 24;
            break;
          case 'urchin':
            sprite = atlas.urchin1;
            break;
          case 'bowser_jr':
            sprite = atlas.bowserJr1;
            w = 20;
            h = 24;
            break;
        }

        ctx.drawImage(sprite, drawX, ey, w * scale, h * scale);
        if (e.facing === 'right' || e.facing === 'left') {
          ctx.save();
          ctx.fillStyle = e.facing === 'right' ? '#38bdf8' : '#fde047';
          ctx.font = `bold ${Math.max(8, Math.round(8 * scale))}px monospace`;
          ctx.textAlign = 'center';
          ctx.fillText(e.facing === 'right' ? '▶' : '◀', drawX + (w * scale) / 2, Math.max(8, ey - 2));
          ctx.restore();
        }
      });

      // Draw Keyholes & Carryables (Key, Blue P-Switch, Cyan P-Switch)
      (currentLevel.keyholes || []).forEach(kh => {
        const kx = kh.x * scale - offsetX;
        if (kx < -cellSize * 2 || kx > drawW + cellSize * 2) return;
        const ky = kh.y * scale;
        ctx.drawImage(atlas.itemKeyhole, kx, ky, 16 * scale, 24 * scale);
      });

      (currentLevel.carryables || []).forEach(c => {
        const cx = c.x * scale - offsetX;
        if (cx < -cellSize * 2 || cx > drawW + cellSize * 2) return;
        const cy = c.y * scale;
        const sprite =
          c.kind === 'key'
            ? atlas.itemKey
            : c.kind === 'p_switch_blue'
            ? atlas.itemPSwitchBlue
            : atlas.itemPSwitchCyan;
        ctx.drawImage(sprite, cx, cy, cellSize, cellSize);
      });

      // Draw Yoshis placed in non-castle editor stages
      (currentLevel.yoshis || []).forEach(yPos => {
        const yx = yPos.x * scale - offsetX;
        if (yx < -cellSize * 2 || yx > drawW + cellSize * 2) return;
        const yy = yPos.y * scale;
        ctx.drawImage(atlas.yoshiIdle, yx, yy, 20 * scale, 20 * scale);
      });
      ctx.restore();
    }

    // Draw Mario Spawn point marker
    const mx = currentLevel.marioStart.x * scale - offsetX;
    if (mx >= -cellSize && mx <= drawW + cellSize) {
      const my = currentLevel.marioStart.y * scale;
      ctx.drawImage(atlas.marioSmallIdle, mx, my, cellSize, cellSize);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.strokeRect(mx, my, cellSize, cellSize);

      if (currentLevel.entryType === 'pipe') {
        const dirArrow =
          currentLevel.entryPipeDir === 'down'
            ? '↓'
            : currentLevel.entryPipeDir === 'right'
            ? '→'
            : currentLevel.entryPipeDir === 'left'
            ? '←'
            : '↑';
        const badgeText = `CANO ${dirArrow}`;
        ctx.save();
        ctx.font = `bold ${Math.max(9, Math.round(cellSize * 0.36))}px monospace`;
        const bw = ctx.measureText(badgeText).width + 8;
        const bh = Math.max(12, Math.round(cellSize * 0.48));
        const bx = Math.max(2, Math.min(drawW - bw - 2, mx - 2));
        const by = my >= bh + 4 ? my - bh - 3 : my + cellSize + 3;
        ctx.fillStyle = 'rgba(6, 78, 59, 0.94)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#a7f3d0';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, bx + 4, by + bh / 2);
        ctx.restore();
      }
    }

    // Draw grid lines (only visible columns)
    if (showGrid) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let tx = startTx; tx <= endTx + 1; tx++) {
        const x = tx * cellSize - offsetX + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, totalH);
      }
      for (let ty = 0; ty <= currentLevel.height; ty++) {
        const y = ty * cellSize + 0.5;
        ctx.moveTo(0, y);
        ctx.lineTo(drawW, y);
      }
      ctx.stroke();
    }

    // Lunar Magic signature Screen Boundaries (blue vertical dividers every 16 tiles / 256px)
    if (showScreenGuides) {
      ctx.save();
      const firstScreen = Math.max(0, Math.floor(startTx / 16));
      const lastScreen = Math.ceil(endTx / 16);
      for (let scr = firstScreen; scr <= lastScreen; scr++) {
        const col = scr * 16;
        if (col > currentLevel.width) break;
        const sx = col * cellSize - offsetX + 0.5;
        if (sx < -2 || sx > drawW + 2) continue;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, totalH);
        ctx.stroke();

        ctx.fillStyle = 'rgba(12, 74, 110, 0.88)';
        ctx.fillRect(sx + 2, 2, 26, 13);
        ctx.fillStyle = '#bae6fd';
        ctx.font = 'bold 9px monospace';
        ctx.fillText(`T${String(scr).padStart(2, '0')}`, sx + 5, 11);
      }
      ctx.restore();
    }

    // Lunar Magic Tile & Hex Coordinate Ruler Overlay (X:00..FF / Y:0..E)
    if (showHexCoordsOverlay) {
      ctx.save();
      ctx.font = `bold ${cellSize >= 24 ? 9 : 7}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const colStep = cellSize >= 24 ? 1 : 2;
      for (let tx = startTx; tx <= endTx; tx++) {
        if (tx % colStep !== 0) continue;
        const x = tx * cellSize - offsetX;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.fillRect(x + 1, totalH - 12, Math.max(12, cellSize - 2), 11);
        ctx.fillStyle = '#fde68a';
        ctx.fillText(formatHexCoord(tx), x + cellSize / 2, totalH - 11);
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      for (let ty = 0; ty < currentLevel.height; ty++) {
        const y = ty * cellSize;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.fillRect(2, y + Math.max(1, cellSize / 2 - 5), 14, 10);
        ctx.fillStyle = '#93c5fd';
        ctx.fillText(ty.toString(16).toUpperCase(), 5, y + cellSize / 2);
      }
      ctx.restore();
    }

    // Draw Secondary Entrances (#01..#32 - Lunar Magic)
    if (showExitsOverlay && (currentLevel.secondaryEntrances?.length ?? 0) > 0) {
      ctx.save();
      for (const se of currentLevel.secondaryEntrances || []) {
        const sx = se.x * scale - offsetX;
        if (sx < -cellSize * 2 || sx > drawW + cellSize * 2) continue;
        const sy = se.y * scale;
        ctx.fillStyle = 'rgba(8, 51, 68, 0.9)';
        ctx.fillRect(sx, sy, cellSize, cellSize);
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2;
        ctx.strokeRect(sx + 1, sy + 1, cellSize - 2, cellSize - 2);
        ctx.fillStyle = '#a5f3fc';
        ctx.font = `bold ${Math.max(8, Math.round(cellSize * 0.36))}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const arrow =
          se.entryMode === 'pipe'
            ? se.pipeDir === 'down'
              ? '↓'
              : se.pipeDir === 'left'
              ? '←'
              : se.pipeDir === 'right'
              ? '→'
              : '↑'
            : '';
        ctx.fillText(`E${String(se.id).padStart(2, '0')}${arrow}`, sx + cellSize / 2, sy + cellSize / 2);
      }
      ctx.restore();
    }

    // Subtle Darkness Mode indicator in Editor so tiles remain easy to edit
    if (currentLevel.darknessMode) {
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.22)';
      ctx.fillRect(0, 0, drawW, totalH);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(drawW - 142, 4, 136, 15);
      ctx.strokeStyle = '#818cf8';
      ctx.lineWidth = 1;
      ctx.strokeRect(drawW - 142, 4, 136, 15);
      ctx.fillStyle = '#c7d2fe';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(tGame('MODO ESCURO (LANTERNA)'), drawW - 137, 12);
      ctx.restore();
    }

    // Highlight Screen Exit isolation zone (dryFinishStartX)
    if (showExitsOverlay && currentLevel.dryFinishStartX !== undefined) {
      const splitX = currentLevel.dryFinishStartX * scale - offsetX;
      if (splitX >= 0 && splitX <= drawW) {
        ctx.save();
        ctx.strokeStyle = '#10b981';
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(splitX, 0);
        ctx.lineTo(splitX, totalH);
        ctx.stroke();
        ctx.fillStyle = 'rgba(6, 78, 59, 0.9)';
        ctx.fillRect(splitX + 3, 18, 64, 13);
        ctx.fillStyle = '#6ee7b7';
        ctx.font = 'bold 9px monospace';
        ctx.fillText(tGame('SAÍDA TELA'), splitX + 6, 27);
        ctx.restore();
      }
    }
  }, [isOpen, currentLevel, cellSize, showGrid, showScreenGuides, showHexCoordsOverlay, showSpritesLayer, showExitsOverlay, activeLayer, atlas]);

  // Draw Lunar Magic interactive Minimap Strip showing full stage & viewport box
  const drawMinimapCanvas = useCallback(() => {
    const mini = minimapCanvasRef.current;
    if (!isOpen || !mini || !currentLevel) return;
    const ctx = mini.getContext('2d');
    if (!ctx) return;
    const w = mini.width;
    const h = mini.height;
    ctx.fillStyle = currentLevel.bgColor || THEME_BG_COLORS[currentLevel.theme] || '#5c94fc';
    ctx.fillRect(0, 0, w, h);

    const colW = w / Math.max(1, currentLevel.width);
    const rowH = h / Math.max(1, currentLevel.height);
    for (let ty = 0; ty < currentLevel.height; ty++) {
      for (let tx = 0; tx < currentLevel.width; tx++) {
        const tile = currentLevel.tiles[ty]?.[tx];
        if (!tile) continue;
        ctx.fillStyle =
          tile.type === 'lava'
            ? '#ef4444'
            : tile.type.startsWith('pipe')
            ? '#22c55e'
            : tile.type.startsWith('ghost_door')
            ? '#c084fc'
            : tile.type === 'question' || tile.type.startsWith('exclam')
            ? '#facc15'
            : '#d6d3d1';
        ctx.fillRect(tx * colW, ty * rowH, Math.max(1, colW + 0.3), Math.max(1, rowH + 0.3));
      }
    }
    ctx.fillStyle = '#34d399';
    ctx.fillRect((currentLevel.marioStart.x / 16) * colW, (currentLevel.marioStart.y / 16) * rowH, Math.max(3, colW), Math.max(3, rowH));
    if (currentLevel.flagX > 0 && currentLevel.flagX < currentLevel.width * 16) {
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect((currentLevel.flagX / 16) * colW, 2, 2, h - 4);
    }
    const scrollEl = scrollContainerRef.current;
    if (scrollEl && scrollEl.scrollWidth > 0) {
      const vx = (scrollEl.scrollLeft / scrollEl.scrollWidth) * w;
      const vw = Math.max(8, (scrollEl.clientWidth / scrollEl.scrollWidth) * w);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(vx + 0.5, 0.5, Math.min(w - vx - 1, vw), h - 1);
    }
  }, [isOpen, currentLevel]);

  // Render the level editor canvas whenever modal opens or level/zoom/grid updates (hover is CSS overlay — R1.16.1IZ.4)
  useEffect(() => {
    drawEditorCanvas();
    drawMinimapCanvas();
    if (!isOpen) return;
    const rafId = requestAnimationFrame(() => {
      drawEditorCanvas();
      drawMinimapCanvas();
    });
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, currentLevel, cellSize, showGrid, showScreenGuides, showSpritesLayer, showExitsOverlay, activeLayer, atlas, drawEditorCanvas, drawMinimapCanvas]);

  // Redraw viewport slice smoothly on horizontal scroll or container resize
  useEffect(() => {
    if (!isOpen) return;
    const scrollEl = scrollContainerRef.current;
    if (!scrollEl) return;
    let rafId: number | null = null;
    const scheduleDraw = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        drawEditorCanvas();
        drawMinimapCanvas();
      });
    };
    scrollEl.addEventListener('scroll', scheduleDraw, { passive: true });
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(scheduleDraw);
      resizeObserver.observe(scrollEl);
    }
    return () => {
      scrollEl.removeEventListener('scroll', scheduleDraw);
      resizeObserver?.disconnect();
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [isOpen, drawEditorCanvas, drawMinimapCanvas]);

  const getCellFromPointer = (clientX: number, clientY: number) => {
    const wrapper = canvasWrapperRef.current;
    if (!wrapper || !currentLevel) return null;
    const rect = wrapper.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    const tx = Math.floor((relX / rect.width) * currentLevel.width);
    const ty = Math.floor((relY / rect.height) * currentLevel.height);
    if (tx < 0 || tx >= currentLevel.width || ty < 0 || ty >= currentLevel.height) return null;
    return { tx, ty };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const cell = getCellFromPointer(e.clientX, e.clientY);
    if (!cell || !currentLevel) return;
    const isRightErase = e.button === 2;

    if (e.altKey || toolMode === 'eyedropper') {
      pickBrushAtCell(cell.tx, cell.ty);
      return;
    }
    if (e.shiftKey || toolMode === 'inspect') {
      setSelectedTileCoord(cell);
      notify(
        `Inspecionando (${cell.tx}, ${cell.ty}) [Hex 0x${formatHexCoord(cell.tx)}, 0x${formatHexCoord(cell.ty)}]`
      );
      return;
    }
    if (toolMode === 'fill') {
      applyFloodFillAtCell(cell.tx, cell.ty, isRightErase);
      return;
    }
    if (toolMode === 'paste') {
      if (regionClipboard) {
        pasteClipboardAtCell(cell.tx, cell.ty);
      } else {
        notifyError('Nenhuma região copiada! Use Copiar primeiro.');
      }
      return;
    }
    if (toolMode === 'rect' || toolMode === 'frame' || toolMode === 'copy') {
      isDrawingRef.current = true;
      dragEraseModeRef.current = isRightErase;
      rectDragStartRef.current = cell;
      setRectSelection({
        startTx: cell.tx,
        startTy: cell.ty,
        endTx: cell.tx,
        endTy: cell.ty,
        erase: isRightErase,
      });
      return;
    }
    if (toolMode === 'line') {
      isDrawingRef.current = true;
      dragEraseModeRef.current = isRightErase;
      rectDragStartRef.current = cell;
      setLineSelection({
        startTx: cell.tx,
        startTy: cell.ty,
        endTx: cell.tx,
        endTy: cell.ty,
        erase: isRightErase,
      });
      return;
    }

    setSelectedTileCoord(cell);
    isDrawingRef.current = true;
    dragEraseModeRef.current = isRightErase;
    strokeSnapshotRef.current = cloneLevelData(currentLevel);
    strokeCommittedRef.current = false;
    const cellKey = `${cell.tx},${cell.ty},${dragEraseModeRef.current}`;
    lastPaintedCellRef.current = cellKey;
    applyBrushAtCell(cell.tx, cell.ty, dragEraseModeRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cell = getCellFromPointer(e.clientX, e.clientY);
    setHoverCell(cell);
    if (!isDrawingRef.current || !cell) return;
    if ((toolMode === 'rect' || toolMode === 'frame' || toolMode === 'copy') && rectDragStartRef.current) {
      setRectSelection({
        startTx: rectDragStartRef.current.tx,
        startTy: rectDragStartRef.current.ty,
        endTx: cell.tx,
        endTy: cell.ty,
        erase: dragEraseModeRef.current,
      });
      return;
    }
    if (toolMode === 'line' && rectDragStartRef.current) {
      setLineSelection({
        startTx: rectDragStartRef.current.tx,
        startTy: rectDragStartRef.current.ty,
        endTx: cell.tx,
        endTy: cell.ty,
        erase: dragEraseModeRef.current,
      });
      return;
    }
    const cellKey = `${cell.tx},${cell.ty},${dragEraseModeRef.current}`;
    if (lastPaintedCellRef.current !== cellKey) {
      lastPaintedCellRef.current = cellKey;
      applyBrushAtCell(cell.tx, cell.ty, dragEraseModeRef.current);
    }
  };

  const handlePointerUp = () => {
    if (isDrawingRef.current && (toolMode === 'rect' || toolMode === 'frame' || toolMode === 'copy') && rectSelection) {
      if (toolMode === 'copy') {
        copyRegionToClipboard(
          rectSelection.startTx,
          rectSelection.startTy,
          rectSelection.endTx,
          rectSelection.endTy
        );
      } else if (toolMode === 'frame') {
        applyFrameBrush(
          rectSelection.startTx,
          rectSelection.startTy,
          rectSelection.endTx,
          rectSelection.endTy,
          rectSelection.erase
        );
      } else {
        applyRectBrush(
          rectSelection.startTx,
          rectSelection.startTy,
          rectSelection.endTx,
          rectSelection.endTy,
          rectSelection.erase
        );
      }
    } else if (isDrawingRef.current && toolMode === 'line' && lineSelection) {
      applyLineBrush(
        lineSelection.startTx,
        lineSelection.startTy,
        lineSelection.endTx,
        lineSelection.endTy,
        lineSelection.erase
      );
    }
    isDrawingRef.current = false;
    lastPaintedCellRef.current = null;
    dragEraseModeRef.current = false;
    strokeSnapshotRef.current = null;
    strokeCommittedRef.current = false;
    rectDragStartRef.current = null;
    setRectSelection(null);
    setLineSelection(null);
  };

  const handleMinimapJump = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const mini = minimapCanvasRef.current;
    const scrollEl = scrollContainerRef.current;
    if (!mini || !scrollEl) return;
    const rect = mini.getBoundingClientRect();
    if (rect.width <= 0) return;
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    scrollEl.scrollLeft = Math.max(0, frac * scrollEl.scrollWidth - scrollEl.clientWidth / 2);
  };

  const handleNewBlankLevel = () => {
    if (customLevels.length >= EDITOR_MAX_CUSTOM_LEVELS) {
      notifyError(`Limite de ${EDITOR_MAX_CUSTOM_LEVELS} fases na memória atingido. Exclua uma antes.`);
      return;
    }
    const idx = customLevels.length + 1;
    const created = createBlankCustomLevel(`MINHA FASE ${idx}`, 'overworld', 100);
    onUpdateCustomLevels([...customLevels, created], created.id);
    notify('Nova fase criada na memória!');
  };

  const handleDuplicateLevel = () => {
    if (!currentLevel) return;
    if (customLevels.length >= EDITOR_MAX_CUSTOM_LEVELS) {
      notifyError(`Limite de ${EDITOR_MAX_CUSTOM_LEVELS} fases na memória atingido. Exclua uma antes.`);
      return;
    }
    const sanitized = sanitizeCustomLevelEntities(currentLevel).level;
    sanitized.id = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    sanitized.name = `${currentLevel.name.slice(0, 12)} 2`;
    sanitized.isCustom = true;
    onUpdateCustomLevels([...customLevels, sanitized], sanitized.id);
    notify('Cópia criada na memória temporária!');
  };

  const handleDeleteLevel = () => {
    if (!currentLevel) return;
    undoStacksRef.current.delete(currentLevel.id);
    redoStacksRef.current.delete(currentLevel.id);
    setHistoryRevision(r => r + 1);
    const nextCampaignIds = effectiveCampaignIds.filter(id => id !== currentLevel.id);
    if (nextCampaignIds.length !== effectiveCampaignIds.length) {
      setEffectiveCampaignIds(nextCampaignIds);
    }
    const remaining = customLevels.filter(l => l.id !== currentLevel.id);
    if (remaining.length === 0) {
      const fresh = createBlankCustomLevel('MINHA FASE 1', 'overworld', 100);
      onUpdateCustomLevels([fresh], fresh.id);
    } else {
      onUpdateCustomLevels(remaining, remaining[0].id);
    }
    notify('Fase removida da memória.');
  };

  const handleLoadHexLevelIntoEditor = (rawHex: string) => {
    if (customLevels.length >= EDITOR_MAX_CUSTOM_LEVELS) {
      notifyError(`Limite de ${EDITOR_MAX_CUSTOM_LEVELS} fases na memória atingido. Exclua uma antes.`);
      return;
    }
    const resolved = resolveHexLevelTarget(rawHex);
    const { level: sanitized } = sanitizeCustomLevelEntities(resolved.level);
    const copyId = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const remappedWarps = sanitized.pipeWarps?.map(pw =>
      pw.toLevel === sanitized.id ? { ...pw, toLevel: copyId } : pw
    );
    const copy: LevelData = {
      ...sanitized,
      id: copyId,
      hexId: resolved.normalizedHex ?? sanitized.hexId ?? '0105',
      pipeWarps: remappedWarps,
      isCustom: true,
    };
    onUpdateCustomLevels([...customLevels, copy], copy.id);
    if (resolved.redirectedToOverworld) {
      notify(
        `Hex "${rawHex.trim().toUpperCase()}" inválido — redirecionado para Overworld W-1 (0105)!`
      );
    } else {
      notify(`Fase Hex ${resolved.normalizedHex} carregada (${resolved.sourceFile})!`);
    }
  };

  const handleImportTemplate = (sourceId: string) => {
    if (customLevels.length >= EDITOR_MAX_CUSTOM_LEVELS) {
      notifyError(`Limite de ${EDITOR_MAX_CUSTOM_LEVELS} fases na memória atingido. Exclua uma antes.`);
      return;
    }
    if (sourceId.startsWith('hex:')) {
      handleLoadHexLevelIntoEditor(sourceId.slice(4));
      return;
    }
    const isWorldStage = sourceId.startsWith('world:');
    let base: LevelData;
    if (isWorldStage) {
      const worldKey = sourceId.slice('world:'.length);
      base =
        worldKey === 'smw-wiki-1-secret'
          ? createSmwWiki1SecretRoom()
          : createSmwWikiWorldStage(worldKey);
    } else {
      switch (sourceId) {
        case 'world-1-2':
          base = createWorld1_2();
          break;
        case 'world-2-2':
          base = createWorld2_2();
          break;
        case 'world-ghost':
          base = createWorldGhostHouse();
          break;
        case 'world-1-4':
          base = createWorld1_4();
          break;
        case 'secret-vault':
          base = createSecretVault();
          break;
        default:
          base = createWorld1_1();
          break;
      }
    }
    const { level: sanitized, truncated } = sanitizeCustomLevelEntities(base);
    const copyId = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const remappedWarps = sanitized.pipeWarps?.map(pw =>
      pw.toLevel === sanitized.id ? { ...pw, toLevel: copyId } : pw
    );
    const copy: LevelData = {
      ...sanitized,
      id: copyId,
      pipeWarps: remappedWarps,
      name: isWorldStage ? base.name.slice(0, 16) : `EDIT ${base.name}`.slice(0, 16),
      biomeLabel: isWorldStage ? base.biomeLabel : 'FASE EDITADA',
      isCustom: true,
    };
    onUpdateCustomLevels([...customLevels, copy], copy.id);
    notify(
      truncated
        ? `${base.name} carregada (entidades ajustadas ao limite seguro)!`
        : `${base.name} carregada na memória para edição!`
    );
  };

  const handleThemeChange = (theme: LevelData['theme']) => {
    const hadYoshis = (currentLevel?.yoshis?.length ?? 0) > 0;
    const hadGhostDoors = Boolean(
      currentLevel &&
        (currentLevel.tiles.some(row =>
          row.some(t => t?.type === 'ghost_door_top' || t?.type === 'ghost_door_bottom')
        ) ||
          (currentLevel.pipeWarps || []).some(pw => pw.type === 'door'))
    );
    updateCurrentLevel(
      draft => {
        draft.theme = theme;
        draft.bgColor = THEME_BG_COLORS[theme];
        if (theme !== 'ghost_house') {
          pruneGhostDoorWarps(draft);
        }
        if (theme === 'castle') {
          draft.yoshis = undefined;
          const hasAxe = draft.tiles.some(row => row.some(t => t?.type === 'axe'));
          if (!hasAxe) {
            const axeX = Math.max(8, draft.width - 12);
            draft.tiles[12][axeX] = { type: 'hard_block', content: 'none', bumpOffset: 0, bumpVel: 0 };
            draft.tiles[11][axeX] = { type: 'axe', content: 'none', bumpOffset: 0, bumpVel: 0 };
            draft.flagX = 999999;
            draft.castleX = Math.min(draft.width - 2, axeX + 6) * 16;
          }
        }
        return draft;
      },
      { recordUndo: true }
    );
    if (theme !== 'ghost_house' && (selectedBrushId === 'ghost_door_outside' || selectedBrushId === 'ghost_door_map')) {
      setSelectedBrushId('tile_brick');
    }
    if (theme === 'castle' && hadYoshis) {
      notify('Yoshi removido: ele não pode entrar dentro de castelos!');
    } else if (theme !== 'ghost_house' && hadGhostDoors) {
      notify('Portas removidas: elas são exclusivas de Mansões Fantasmas!');
    }
  };

  const handleWidthChange = (newWidth: number) => {
    if (!currentLevel) return;
    const clampedTarget = Math.max(40, Math.min(EDITOR_MAX_LEVEL_WIDTH, newWidth));
    if (clampedTarget === currentLevel.width) return;
    updateCurrentLevel(
      draft => {
        const clamped = clampedTarget;
        const oldW = draft.width;
        const groundType: TileType =
          draft.theme === 'underground'
            ? 'underground_ground'
            : draft.theme === 'underwater'
            ? 'sea_ground'
            : draft.theme === 'castle'
            ? 'castle_stone'
            : draft.theme === 'ghost_house'
            ? 'ghost_floor'
            : draft.theme === 'desert'
            ? 'sand_ground'
            : draft.theme === 'snow'
            ? 'snow_ground'
            : draft.theme === 'sky'
            ? 'cloud_block'
            : draft.theme === 'forest' || draft.theme === 'night' || draft.theme === 'sunset'
            ? 'grass_ground'
            : draft.theme === 'star_world'
            ? 'cloud_block'
            : draft.theme === 'volcano'
            ? 'obsidian_brick'
            : 'ground';

        for (let ty = 0; ty < draft.height; ty++) {
          if (clamped > oldW) {
            for (let tx = oldW; tx < clamped; tx++) {
              if (ty >= 13) {
                draft.tiles[ty][tx] = { type: groundType, content: 'none', bumpOffset: 0, bumpVel: 0 };
              } else if ((draft.theme === 'underground' || draft.theme === 'castle' || draft.theme === 'ghost_house') && ty <= 1) {
                draft.tiles[ty][tx] = {
                  type: draft.theme === 'castle' ? 'castle_stone' : draft.theme === 'ghost_house' ? 'ghost_brick' : 'underground_brick',
                  content: 'none',
                  bumpOffset: 0,
                  bumpVel: 0,
                };
              } else {
                draft.tiles[ty][tx] = null;
              }
            }
          } else {
            draft.tiles[ty] = draft.tiles[ty].slice(0, clamped);
          }
        }
        draft.width = clamped;
        draft.enemies = draft.enemies.filter(e => e.x < clamped * 16 - 8);
        draft.coins = draft.coins.filter(c => c.x < clamped * 16 - 8);
        if (draft.pipeWarps) {
          draft.pipeWarps = draft.pipeWarps.filter(pw => pw.from.x + pw.from.width <= clamped * 16);
          pruneKeyCavePipeWarps(draft);
        }
        draft.marioStart.x = Math.min(draft.marioStart.x, (clamped - 4) * 16);
        if (draft.flagX < 99000 && draft.flagX >= clamped * 16) {
          draft.flagX = (clamped - 8) * 16;
        }
        draft.castleX = Math.min(draft.castleX, (clamped - 2) * 16);
        return draft;
      },
      { recordUndo: true }
    );
  };

  const scrollToFraction = (fraction: number) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({
      left: Math.max(0, (el.scrollWidth - el.clientWidth) * fraction),
      behavior: 'smooth',
    });
  };

  if (!isOpen || !currentLevel) return null;

  const paletteQuery = paletteSearch.trim().toLowerCase();
  const visiblePalette = paletteOptions.filter(opt => {
    if (paletteQuery.length > 0) {
      return (
        opt.label.toLowerCase().includes(paletteQuery) ||
        opt.id.toLowerCase().includes(paletteQuery)
      );
    }
    return opt.tab === activeTab;
  });
  const validationIssues = validateLevelPlayability(
    currentLevel,
    hx => inspectHexLevelTarget(hx).valid
  );
  const validationErrorCount = validationIssues.filter(i => i.severity === 'error').length;
  const levelHasGoal = hasValidStageGoal(currentLevel);
  const entityCounts = getCustomLevelEntityCounts(currentLevel);
  const nearEntityLimit = entityCounts.total >= Math.floor(EDITOR_MAX_TOTAL_ENTITIES * 0.85);
  const atEntityLimit = entityCounts.total >= EDITOR_MAX_TOTAL_ENTITIES;

  const worldReadiness = inspectLevelForWorldMode(currentLevel);

  const handleToggleImmortality = () => {
    const next = !localImmortality;
    setLocalImmortality(next);
    onToggleEditorImmortality?.(next);
    notify(next ? 'Imortalidade ativada para testes!' : 'Imortalidade desativada.');
  };

  const triggerDownloadJson = (jsonText: string, filename: string) => {
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const handleExportLevelFile = () => {
    const json = serializeLevelToFileJson(currentLevel);
    const filename = getWorldStageFilename(currentLevel) || getExportLevelFilename(currentLevel.name);
    triggerDownloadJson(json, filename);
    notify(`Fase exportada: ${filename}`);
  };

  const handleExportWorldModeJson = () => {
    const worldReady = cloneLevelData(currentLevel);
    if (!worldReady.hexId || !normalizeHexLevelCode(worldReady.hexId)) {
      worldReady.hexId = '0105';
    } else {
      worldReady.hexId = normalizeHexLevelCode(worldReady.hexId) || worldReady.hexId;
    }
    if (!worldReady.biomeLabel || !worldReady.biomeLabel.trim()) {
      worldReady.biomeLabel = worldReady.name || 'FASE MODO WORLD';
    }
    const json = serializeLevelToFileJson(worldReady);
    const filename = getWorldStageFilename(worldReady) || `world-${worldReady.hexId}-${getExportLevelFilename(worldReady.name)}`;
    triggerDownloadJson(json, filename);
    notify(
      worldReady.customMidiBgm
        ? `JSON Modo World exportado: ${filename} (HEX ${worldReady.hexId} + MIDI: ${worldReady.customMidiBgm.name})`
        : `JSON Modo World exportado: ${filename} (HEX ${worldReady.hexId})`
    );
  };

  const handleUploadLevelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (customLevels.length >= EDITOR_MAX_CUSTOM_LEVELS) {
        throw new Error(`Limite de ${EDITOR_MAX_CUSTOM_LEVELS} fases na memória atingido. Exclua uma antes.`);
      }
      if (file.size > 2 * 1024 * 1024) {
        throw new Error('Arquivo muito grande (máximo 2 MB).');
      }
      const text = await file.text();
      const imported = parseImportedLevelFile(text);
      onUpdateCustomLevels([...customLevels, imported], imported.id);
      notify(`Fase "${imported.name}" carregada via arquivo!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao importar arquivo de fase.';
      notifyError(msg);
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const buildTestEntryOverrides = (): Partial<StageEntryContext> | undefined => {
    const hasCustom =
      testEntryOnYoshi ||
      testEntryPower !== 'auto' ||
      testEntryCoins > 0 ||
      testEntryYellowSwitch !== 'auto';
    if (!hasCustom) return undefined;
    const overrides: Partial<StageEntryContext> = {};
    if (testEntryOnYoshi) overrides.onYoshi = true;
    if (testEntryPower !== 'auto') overrides.power = testEntryPower;
    if (testEntryCoins > 0) overrides.coins = testEntryCoins;
    if (testEntryYellowSwitch !== 'auto') {
      overrides.yellowSwitchUnlocked = testEntryYellowSwitch === 'on';
    }
    return overrides;
  };

  const launchPlayCurrentLevel = () => {
    stopMidiPreview();
    setShowMissingGoalAlert(false);
    setPendingCampaignStart(false);
    onPlayLevel(cloneLevelData(currentLevel), {
      immortality: localImmortality,
      entryOverrides: buildTestEntryOverrides(),
    });
    onClose();
  };

  const launchPlayFromScreen = (screenIdx: number) => {
    stopMidiPreview();
    const testCopy = cloneLevelData(currentLevel);
    const spawnTx = Math.max(1, Math.min(testCopy.width - 3, screenIdx * 16 + 2));
    let safeTy = 11;
    for (let ty = 3; ty < testCopy.height - 1; ty++) {
      if (testCopy.tiles[ty + 1]?.[spawnTx] && !testCopy.tiles[ty]?.[spawnTx]) {
        safeTy = ty;
        break;
      }
    }
    testCopy.marioStart = { x: spawnTx * 16, y: safeTy * 16 };
    setShowMissingGoalAlert(false);
    setPendingCampaignStart(false);
    onPlayLevel(testCopy, {
      immortality: localImmortality,
      entryOverrides: buildTestEntryOverrides(),
    });
    onClose();
  };

  const launchPlayCampaign = () => {
    if (campaignLevels.length === 0) return;
    stopMidiPreview();
    setShowMissingGoalAlert(false);
    setPendingCampaignStart(false);
    if (onPlayCampaign) {
      onPlayCampaign(
        campaignLevels.map(l => cloneLevelData(l)),
        { immortality: localImmortality }
      );
      onClose();
    } else {
      launchPlayCurrentLevel();
    }
  };

  const handleRequestPlayLevel = () => {
    if (!levelHasGoal) {
      setPendingCampaignStart(false);
      setShowMissingGoalAlert(true);
      return;
    }
    launchPlayCurrentLevel();
  };

  const handleRequestPlayCampaign = () => {
    if (campaignLevels.length === 0) {
      setShowCampaignPanel(true);
      notifyError('Adicione pelo menos 1 fase à Campanha Personalizada.');
      return;
    }
    const missingGoalStage = campaignLevels.find(lvl => !hasValidStageGoal(lvl));
    if (missingGoalStage) {
      onUpdateCustomLevels(customLevels, missingGoalStage.id);
      setPendingCampaignStart(true);
      setShowMissingGoalAlert(true);
      return;
    }
    launchPlayCampaign();
  };

  const handleAddCurrentToCampaign = () => {
    if (!currentLevel) return;
    if (effectiveCampaignIds.length >= EDITOR_MAX_CUSTOM_LEVELS) {
      notifyError(`Limite máximo de ${EDITOR_MAX_CUSTOM_LEVELS} fases na campanha atingido.`);
      return;
    }
    setEffectiveCampaignIds([...effectiveCampaignIds, currentLevel.id]);
    setShowCampaignPanel(true);
    notify(`"${currentLevel.name}" adicionada à campanha!`);
  };

  const handleAddAllToCampaign = () => {
    const ids = customLevels.slice(0, EDITOR_MAX_CUSTOM_LEVELS).map(l => l.id);
    setEffectiveCampaignIds(ids);
    setShowCampaignPanel(true);
    notify(`${ids.length} fase(s) adicionadas à campanha na ordem atual!`);
  };

  const handleMoveCampaignStage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= effectiveCampaignIds.length) return;
    const next = [...effectiveCampaignIds];
    const tmp = next[index];
    next[index] = next[target];
    next[target] = tmp;
    setEffectiveCampaignIds(next);
  };

  const handleRemoveCampaignStage = (index: number) => {
    setEffectiveCampaignIds(effectiveCampaignIds.filter((_, i) => i !== index));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-1 sm:p-1.5 bg-black/92 animate-in fade-in duration-150 select-none">
      <div className="relative w-full max-w-[99vw] xl:max-w-[1680px] bg-stone-900 border-2 border-amber-500/70 rounded-lg shadow-2xl p-1.5 sm:p-2.5 text-stone-100 h-[98vh] max-h-[98vh] flex flex-col gap-1.5 overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1.5 border-b border-stone-800 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <Hammer className="w-4 h-4 text-amber-400 shrink-0" />
            <h2
              title={
                editorSurface === 'world'
                  ? 'Edite ilhas, nós e caminhos retos do Modo World via JSON'
                  : 'Memória temporária (sessão atual) • Fases do editor não registram recordes'
              }
              className="text-xs sm:text-sm font-['Press_Start_2P',monospace] text-amber-400 whitespace-nowrap"
            >
              {editorSurface === 'world' ? 'EDITOR DO MUNDO (SMB3)' : 'EDITOR DE FASES'}
            </h2>
            <div className="flex items-center gap-0.5 bg-stone-950 border border-stone-700 rounded p-0.5">
              <button
                type="button"
                onClick={() => setEditorSurface('level')}
                className={`px-2 py-0.5 rounded text-[9px] font-['Press_Start_2P',monospace] flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                  editorSurface === 'level'
                    ? 'bg-amber-500 text-stone-950 font-bold'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>FASE</span>
              </button>
              <button
                type="button"
                onClick={() => setEditorSurface('world')}
                className={`px-2 py-0.5 rounded text-[9px] font-['Press_Start_2P',monospace] flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                  editorSurface === 'world'
                    ? 'bg-emerald-500 text-stone-950 font-bold'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                <MapIcon className="w-3 h-3" />
                <span>MUNDO (SMB3)</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {statusNotice && (
              <span className="px-2 py-0.5 rounded bg-emerald-950/90 border border-emerald-500/60 text-emerald-300 text-[10px] font-mono">
                {statusNotice}
              </span>
            )}
            {statusError && (
              <span className="px-2 py-0.5 rounded bg-red-950/90 border border-red-500/70 text-red-200 text-[10px] font-mono">
                {statusError}
              </span>
            )}
            {editorSurface === 'level' && (
              <>
                <button
                  type="button"
                  onClick={handleToggleImmortality}
                  title="Permite jogar esta fase sem morrer para inimigos, lava, buracos ou tempo"
                  className={`px-2 py-1 rounded border font-['Press_Start_2P',monospace] text-[8px] sm:text-[9px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                    localImmortality
                      ? 'bg-purple-950/90 border-purple-400 text-purple-200 shadow-lg shadow-purple-950/50'
                      : 'bg-stone-800 hover:bg-stone-700 border-stone-600 text-stone-300'
                  }`}
                >
                  <Shield className={`w-3 h-3 ${localImmortality ? 'text-purple-300 fill-purple-400/30' : 'text-stone-400'}`} />
                  <span>IMORTAL: {localImmortality ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowHeaderPanel(v => !v)}
                  title="Configurações Lunar Magic: Música, Paleta de Céu, Tempo, Velocidade e Colunas"
                  className={`px-2 py-1 rounded border font-['Press_Start_2P',monospace] text-[8px] sm:text-[9px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                    showHeaderPanel
                      ? 'bg-sky-950/90 border-sky-400 text-sky-200'
                      : 'bg-stone-800 hover:bg-stone-700 border-stone-600 text-stone-300'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3 text-sky-400" />
                  <span>HEADER</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowExitsPanel(v => !v)}
                  title="Inspetor de Saídas de Tela, Canos Warp e Portas"
                  className={`px-2 py-1 rounded border font-['Press_Start_2P',monospace] text-[8px] sm:text-[9px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                    showExitsPanel || (currentLevel.pipeWarps?.length ?? 0) > 0
                      ? 'bg-purple-950/90 border-purple-400 text-purple-200'
                      : 'bg-stone-800 hover:bg-stone-700 border-stone-600 text-stone-300'
                  }`}
                >
                  <ArrowRightLeft className="w-3 h-3 text-purple-400" />
                  <span>SAÍDAS ({currentLevel.pipeWarps?.length ?? 0})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSpritesPanel(v => !v)}
                  title="Lista e Gerenciador de Sprites, Inimigos e Plataformas (Lunar Magic)"
                  className={`px-2 py-1 rounded border font-['Press_Start_2P',monospace] text-[8px] sm:text-[9px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                    showSpritesPanel
                      ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                      : 'bg-stone-800 hover:bg-stone-700 border-stone-600 text-stone-300'
                  }`}
                >
                  <List className="w-3 h-3 text-emerald-400" />
                  <span>SPRITES ({currentLevel.enemies.length + (currentLevel.floatingPlatforms?.length ?? 0)})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowStatsPanel(v => !v)}
                  title="Estatísticas da Fase & Orçamento de Entidades (Lunar Magic)"
                  className={`px-2 py-1 rounded border font-['Press_Start_2P',monospace] text-[8px] sm:text-[9px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                    showStatsPanel
                      ? 'bg-cyan-950/90 border-cyan-400 text-cyan-200'
                      : 'bg-stone-800 hover:bg-stone-700 border-stone-600 text-stone-300'
                  }`}
                >
                  <BarChart3 className="w-3 h-3 text-cyan-400" />
                  <span>STATS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowValidatorPanel(v => !v)}
                  title="Validador de Jogabilidade (Lunar Magic) — Verifica Meta, Spawn, Chave/Fechadura, Bowser e Warps"
                  className={`px-2 py-1 rounded border font-['Press_Start_2P',monospace] text-[8px] sm:text-[9px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                    showValidatorPanel
                      ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                      : validationErrorCount > 0
                      ? 'bg-red-950/80 hover:bg-red-900 border-red-500/70 text-red-200'
                      : validationIssues.length > 0
                      ? 'bg-amber-950/80 hover:bg-amber-900 border-amber-500/70 text-amber-200'
                      : 'bg-stone-800 hover:bg-stone-700 border-stone-600 text-emerald-300'
                  }`}
                >
                  <CheckCircle2
                    className={`w-3 h-3 ${
                      validationErrorCount > 0
                        ? 'text-red-400'
                        : validationIssues.length > 0
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }`}
                  />
                  <span>
                    VALIDAR{validationIssues.length > 0 ? ` (${validationIssues.length})` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowJsonHexPanel(v => {
                      const next = !v;
                      if (next && currentLevel) {
                        setRawJsonDraft(serializeLevelToFileJson(currentLevel));
                      }
                      return next;
                    });
                  }}
                  title="Inspetor Bruto JSON / Hex por Tela (Lunar Magic)"
                  className={`px-2 py-1 rounded border font-['Press_Start_2P',monospace] text-[8px] sm:text-[9px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                    showJsonHexPanel
                      ? 'bg-indigo-950/90 border-indigo-400 text-indigo-200'
                      : 'bg-stone-800 hover:bg-stone-700 border-stone-600 text-stone-300'
                  }`}
                >
                  <Code2 className="w-3 h-3 text-indigo-400" />
                  <span>JSON/HEX</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCampaignPanel(v => !v)}
                  title="Montar campanha personalizada em sequência com suas fases editadas"
                  className={`px-2 py-1 rounded border font-['Press_Start_2P',monospace] text-[8px] sm:text-[9px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                    showCampaignPanel || campaignLevels.length > 0
                      ? 'bg-amber-950/90 border-amber-400 text-amber-200'
                      : 'bg-stone-800 hover:bg-stone-700 border-stone-600 text-stone-300'
                  }`}
                >
                  <ListOrdered className="w-3 h-3 text-amber-400" />
                  <span>CAMPANHA ({campaignLevels.length})</span>
                </button>
                {campaignLevels.length > 0 && (
                  <button
                    type="button"
                    onClick={handleRequestPlayCampaign}
                    title="Jogar campanha personalizada do 1º ao último mapa na ordem definida"
                    className="px-2.5 py-1 rounded bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-stone-950 font-['Press_Start_2P',monospace] text-[8px] sm:text-[9px] font-bold shadow-lg flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Crown className="w-3 h-3 fill-stone-950" />
                    <span>JOGAR CAMPANHA</span>
                  </button>
                )}
              </>
            )}
            {onBackToMainMenu && (
              <button
                type="button"
                onClick={onBackToMainMenu}
                title="Voltar para o menu inicial"
                className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 font-['Press_Start_2P',monospace] text-[8px] sm:text-[9px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
              >
                <Home className="w-3 h-3 text-amber-400" />
                <span>MENU INICIAL</span>
              </button>
            )}
            {editorSurface === 'level' && (
              <button
                type="button"
                onClick={handleRequestPlayLevel}
                className="px-2.5 py-1 rounded bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-500 hover:to-green-400 text-stone-950 font-['Press_Start_2P',monospace] text-[9px] font-bold shadow-lg flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3 h-3 fill-stone-950" />
                JOGAR FASE
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Fechar editor"
              className="p-1 rounded hover:bg-stone-800 text-stone-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {editorSurface === 'world' ? (
          <WorldEditorPanel
            worldDraft={worldDraft}
            customLevels={customLevels}
            canUndo={(() => {
              void worldHistoryRev;
              return worldUndoRef.current.length > 0;
            })()}
            canRedo={(() => {
              void worldHistoryRev;
              return worldRedoRef.current.length > 0;
            })()}
            onUndo={handleWorldUndo}
            onRedo={handleWorldRedo}
            onChangeWorldDraft={handleChangeWorldDraft}
            onResetDefault={() => {
              const def = getDefaultWorldMapJson();
              worldUndoRef.current.push(cloneWorldMapJson(worldDraft));
              worldRedoRef.current = [];
              setWorldHistoryRev(r => r + 1);
              setWorldDraft(def);
              onResetWorldMapJson?.();
              notify('Mundo restaurado para o JSON padrão (SMB3)!');
            }}
            onApplyWorld={(openWorldMode: boolean, focusTarget) => {
              if (openWorldMode) {
                stopMidiPreview();
              }
              const snapshot = cloneWorldMapJson(worldDraft);
              onApplyWorldMapJson?.(snapshot, openWorldMode, focusTarget);
              if (!openWorldMode) {
                notify('Mundo JSON aplicado ao Modo World!');
              }
            }}
            onEditStageByHex={(stageRef: string) => {
              if (stageRef.startsWith('custom:')) {
                const targetId = stageRef.slice('custom:'.length);
                if (customLevels.some(l => l.id === targetId)) {
                  onUpdateCustomLevels(customLevels, targetId);
                  setEditorSurface('level');
                  return;
                }
              }
              setEditorSurface('level');
              handleImportTemplate(stageRef);
            }}
            onRegisterCustomLevel={(imported: LevelData) => {
              if (customLevels.some(l => l.id === imported.id)) {
                onUpdateCustomLevels(
                  customLevels.map(l => (l.id === imported.id ? imported : l)),
                  imported.id
                );
                return;
              }
              if (customLevels.length >= EDITOR_MAX_CUSTOM_LEVELS) {
                notifyError(`Limite de ${EDITOR_MAX_CUSTOM_LEVELS} fases na memória atingido. Exclua uma antes.`);
                return;
              }
              onUpdateCustomLevels([...customLevels, imported], imported.id);
            }}
            onUpdateCustomLevelMidi={(levelId, midi) => {
              const nextLevels = customLevels.map(l =>
                l.id === levelId
                  ? {
                      ...l,
                      customMidiBgm: midi
                        ? { ...midi, notes: midi.notes.map(n => ({ ...n })) }
                        : undefined,
                    }
                  : l
              );
              onUpdateCustomLevels(nextLevels, activeCustomLevelId);
            }}
            notify={notify}
            notifyError={notifyError}
            isBureaucrat={isBureaucrat}
            onUploadWorldOnlineWorld={async (worldKey, island) => {
              await uploadWorldOnlineWorld(worldKey, island);
              notify(`Mundo "${worldKey}" enviado para World Online!`);
            }}
          />
        ) : (
          <>
        {/* Slot & Level Metadata Bar */}
        <div className="flex flex-wrap items-center gap-1 bg-stone-950/75 border border-stone-800 rounded p-1.5 shrink-0 text-[11px] font-mono">
          {/* Temporary memory slots */}
          <select
            value={currentLevel.id}
            onChange={e => onUpdateCustomLevels(customLevels, e.target.value)}
            className="w-36 sm:w-44 bg-stone-900 border border-stone-700 rounded px-1.5 py-0.5 text-[11px] text-amber-300 font-bold"
          >
            {customLevels.map(lvl => (
              <option key={lvl.id} value={lvl.id}>
                {lvl.name} ({lvl.theme} • {lvl.width}t)
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleNewBlankLevel}
            title="Nova fase em branco"
            className="px-1.5 py-0.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-emerald-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            Nova
          </button>
          <button
            type="button"
            onClick={handleDuplicateLevel}
            title="Duplicar fase atual"
            className="p-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-sky-300 cursor-pointer"
          >
            <Copy className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={handleDeleteLevel}
            title="Excluir fase atual"
            className="p-1 rounded bg-stone-800 hover:bg-red-950 border border-stone-700 hover:border-red-600 text-red-400 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>

          <input
            type="text"
            maxLength={16}
            value={currentLevel.name}
            onFocus={() => {
              nameUndoArmedRef.current = true;
            }}
            onBlur={() => {
              nameUndoArmedRef.current = true;
            }}
            onChange={e => {
              const nextName = e.target.value.toUpperCase();
              const shouldPush = nameUndoArmedRef.current;
              nameUndoArmedRef.current = false;
              updateCurrentLevel(
                draft => {
                  draft.name = nextName;
                  return draft;
                },
                { recordUndo: shouldPush }
              );
            }}
            placeholder="NOME DA FASE"
            className="w-28 bg-stone-900 border border-stone-700 rounded px-1.5 py-0.5 text-[11px] text-white"
          />

          <select
            value={currentLevel.theme}
            onChange={e => handleThemeChange(e.target.value as LevelData['theme'])}
            className="bg-stone-900 border border-stone-700 rounded px-1.5 py-0.5 text-[11px] text-stone-200"
          >
            <option value="overworld">Superfície</option>
            <option value="underground">Caverna</option>
            <option value="underwater">Água</option>
            <option value="ghost_house">Mansão Fantasma</option>
            <option value="desert">Deserto</option>
            <option value="snow">Neve / Gelo</option>
            <option value="sky">Céu / Nuvens</option>
            <option value="forest">Floresta</option>
            <option value="volcano">Vulcão</option>
            <option value="night">Noite Estrelada</option>
            <option value="sunset">Pôr do Sol</option>
            <option value="star_world">Star World</option>
            <option value="castle">Castelo</option>
          </select>

          <select
            value={currentLevel.width}
            onChange={e => handleWidthChange(Number(e.target.value))}
            className="bg-stone-900 border border-stone-700 rounded px-1.5 py-0.5 text-[11px] text-stone-200"
          >
            {![60, 100, 140, 180, 220, 240, 320, 480, 660, 720].includes(currentLevel.width) && (
              <option value={currentLevel.width}>Atual ({currentLevel.width})</option>
            )}
            <option value={60}>Curta (60)</option>
            <option value={100}>Média (100)</option>
            <option value={140}>Longa (140)</option>
            <option value={180}>Épica (180)</option>
            <option value={220}>Gigante (220)</option>
            <option value={240}>Grande (240)</option>
            <option value={320}>Super Longa (320)</option>
            <option value={480}>Dupla 2× (480)</option>
            <option value={660}>Mega (660)</option>
            <option value={720}>Tripla 3× (720 Máx)</option>
          </select>

          <label
            title="Definir número exato de Telas Lunar Magic (16 cols/tela, máx 45 = 720 cols)"
            className="flex items-center gap-1 bg-stone-900 border border-sky-700/50 rounded px-1.5 py-0.5 text-[10px] text-sky-200"
          >
            <span className="text-sky-400">Telas:</span>
            <input
              type="number"
              min={3}
              max={45}
              value={Math.max(3, Math.min(45, Math.ceil(currentLevel.width / 16)))}
              onChange={e => {
                const screens = Math.max(3, Math.min(45, Number(e.target.value) || 4));
                handleWidthChange(Math.max(40, Math.min(EDITOR_MAX_LEVEL_WIDTH, screens * 16)));
              }}
              className="w-10 bg-stone-950 border border-stone-700 rounded px-1 py-0 text-center text-sky-200 tabular-nums"
            />
          </label>

          <div className="flex flex-wrap items-center gap-1 ml-auto">
            <div className="flex items-center gap-1 bg-stone-900 border border-purple-500/50 rounded px-1 py-0.5">
              <span className="text-[10px] text-purple-300 font-bold">HEX:</span>
              <input
                type="text"
                maxLength={6}
                value={hexStageLoaderInput}
                onChange={e => setHexStageLoaderInput(e.target.value.toUpperCase())}
                placeholder="0105"
                title="Digite o código hexadecimal do arquivo JSON (ex: 0105, 00C5, 00D0, 00D2)"
                className="w-11 bg-stone-950 border border-stone-700 rounded px-1 py-0 text-[10px] text-amber-300 uppercase"
              />
              <button
                type="button"
                onClick={() => handleLoadHexLevelIntoEditor(hexStageLoaderInput)}
                title="Procurar e abrir fase pelo código hexadecimal JSON"
                className="px-1.5 py-0 rounded bg-purple-900/90 hover:bg-purple-800 text-purple-100 text-[10px] font-bold cursor-pointer"
              >
                Abrir
              </button>
            </div>
            <Download className="w-3 h-3 text-stone-400 hidden sm:block" />
            <select
              value=""
              onChange={e => {
                if (e.target.value) handleImportTemplate(e.target.value);
              }}
              className="bg-stone-900 border border-stone-700 rounded px-1.5 py-0.5 text-[11px] text-amber-200 max-w-[165px]"
            >
              <option value="">Lista Hex / Base...</option>
              <optgroup label="Lista de Fases por Hexadecimal (JSON)">
                {CORE_HEX_LEVELS.map(item => (
                  <option key={item.hexId} value={`hex:${item.hexId}`}>
                    [{item.hexId}] {item.label}
                  </option>
                ))}
              </optgroup>
              {EXAMPLE_HEX_LEVELS.length > 0 && (
                <optgroup label={`Mapas Exemplo Hex 0200–02FE (${EXAMPLE_HEX_LEVELS.length} JSONs)`}>
                  {EXAMPLE_HEX_LEVELS.map(item => (
                    <option key={item.hexId} value={`hex:${item.hexId}`}>
                      [{item.hexId}] {item.label}
                    </option>
                  ))}
                </optgroup>
              )}
              {SECONDARY_HEX_LEVELS.length > 0 && (
                <optgroup label={`Mapas Secundários Hex 0300–03FE (${SECONDARY_HEX_LEVELS.length} JSONs)`}>
                  {SECONDARY_HEX_LEVELS.map(item => (
                    <option key={item.hexId} value={`hex:${item.hexId}`}>
                      [{item.hexId}] {item.label}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Modo World (JSON)">
                {WORLD_STAGE_JSON_REGISTRY.map(entry => (
                  <option key={entry.key} value={`world:${entry.key}`}>
                    [{entry.hexId}] {entry.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Fases Clássicas">
                <option value="world-1-1">Mundo 1-1</option>
                <option value="world-1-2">Mundo 1-2</option>
                <option value="world-2-2">Mundo 2-2 (Água)</option>
                <option value="world-ghost">Mansão de Fantasmas</option>
                <option value="world-1-4">Mundo 1-4 (Castelo)</option>
                <option value="secret-vault">Cofre Secreto</option>
              </optgroup>
            </select>

            <button
              type="button"
              onClick={handleExportLevelFile}
              title="Baixar arquivo JSON desta fase"
              className="px-1.5 py-0.5 rounded bg-sky-950/90 hover:bg-sky-900 border border-sky-500/60 text-sky-200 text-[10px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
            >
              <FileDown className="w-3 h-3 text-sky-400" />
              <span>Exportar</span>
            </button>
            <button
              type="button"
              onClick={handleExportWorldModeJson}
              title="Exportar JSON pronto para importar/usar no Modo World (com HEX e Bioma)"
              className={`px-1.5 py-0.5 rounded border text-[10px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                worldReadiness.isReady
                  ? 'bg-emerald-950/90 hover:bg-emerald-900 border-emerald-400/70 text-emerald-200'
                  : 'bg-amber-950/80 hover:bg-amber-900 border-amber-500/60 text-amber-200'
              }`}
            >
              <Globe className="w-3 h-3" />
              <span>Exportar JSON p/ Modo World</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Carregar fase de um arquivo JSON (.smb.json / .json)"
              className="px-1.5 py-0.5 rounded bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-200 text-[10px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
            >
              <Upload className="w-3 h-3 text-emerald-400" />
              <span>Upload</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCloudTitleInput(currentLevel.name || '');
                setCloudError('');
                setCloudSuccess('');
                setShowCloudPublishModal(true);
              }}
              title="Enviar esta fase ou um arquivo JSON para a nuvem Firebase (com Login Google)"
              className="px-1.5 py-0.5 rounded bg-indigo-950/90 hover:bg-indigo-900 border border-indigo-400/70 text-indigo-100 text-[10px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
            >
              <CloudUpload className="w-3 h-3 text-amber-300" />
              <span>Publicar Nuvem</span>
            </button>

            <button
              type="button"
              onClick={() => midiFileInputRef.current?.click()}
              title="Importar arquivo .mid / .midi como música BGM desta fase (em fase de testes)"
              className={`px-1.5 py-0.5 rounded border text-[10px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                currentLevel.customMidiBgm
                  ? 'bg-fuchsia-950/90 hover:bg-fuchsia-900 border-fuchsia-400/80 text-fuchsia-200'
                  : 'bg-stone-800 hover:bg-stone-700 border-fuchsia-500/50 text-fuchsia-200'
              }`}
            >
              <Music className="w-3 h-3 text-fuchsia-400" />
              <span>{currentLevel.customMidiBgm ? 'MIDI (Testes) ✓' : 'Importar .MIDI'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopMidiPreview();
                setShowMidiComposerModal(true);
              }}
              title="Abrir Compositor MIDI estilo Mario Paint (criar trilha do zero, importar e exportar .mid)"
              className="px-1.5 py-0.5 rounded bg-amber-950/90 hover:bg-amber-900 border border-amber-400/70 text-amber-100 text-[10px] flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
            >
              <Stamp className="w-3 h-3 text-amber-300" />
              <span>Compositor MIDI</span>
            </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleUploadLevelFile}
                className="hidden"
              />
              <input
                ref={midiFileInputRef}
                type="file"
                accept=".mid,.midi,audio/midi,audio/x-midi"
                onChange={async e => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    if (file.size > MIDI_MAX_FILE_BYTES) {
                      throw new Error('Arquivo MIDI excede o limite de 512 KB.');
                    }
                    const buffer = await file.arrayBuffer();
                    const parsedMidi = parseMidiFileToCustomBgm(buffer, file.name);
                    stopMidiPreview();
                    updateCurrentLevel(
                      draft => {
                        draft.customMidiBgm = parsedMidi;
                        draft.cloudMidiTrackId = undefined;
                        draft.cloudMidiTrackName = undefined;
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify(
                      `MIDI "${parsedMidi.name}" importado (${parsedMidi.notes.length} notas • ${parsedMidi.bpm} BPM — Em fase de testes)!`
                    );
                  } catch (err) {
                    notifyError(
                      err instanceof Error ? err.message : 'Falha ao importar arquivo .midi.'
                    );
                  } finally {
                    if (midiFileInputRef.current) midiFileInputRef.current.value = '';
                  }
                }}
                className="hidden"
              />
          </div>
        </div>

        {/* Lunar Magic Level Header, Music, Palette, Presets & Column Shifting Panel */}
        {showHeaderPanel && (
          <div className="bg-stone-950/90 border border-sky-500/50 rounded-lg p-2.5 shrink-0 flex flex-col gap-2 text-xs font-mono">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Music className="w-4 h-4 text-sky-400" />
                <span className="font-['Press_Start_2P',monospace] text-[10px] text-sky-300">
                  HEADER DA FASE & PALETA (LUNAR MAGIC)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const col = hoverCell?.tx ?? Math.floor(currentLevel.width / 2);
                    updateCurrentLevel(
                      draft => {
                        insertLevelColumnAt(draft, col);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify(`Coluna inserida em X=${col} (objetos deslocados)!`);
                  }}
                  title="Insere 1 coluna na posição do cursor (ou centro) deslocando blocos, canos, inimigos e bandeira"
                  className="px-2 py-1 rounded bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-200 cursor-pointer"
                >
                  +Col
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (currentLevel.width <= 40) {
                      notifyError('Largura mínima da fase é 40 colunas.');
                      return;
                    }
                    const col = hoverCell?.tx ?? Math.floor(currentLevel.width / 2);
                    updateCurrentLevel(
                      draft => {
                        deleteLevelColumnAt(draft, col);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify(`Coluna X=${col} removida!`);
                  }}
                  title="Remove 1 coluna na posição do cursor (ou centro) puxando o restante da fase"
                  className="px-2 py-1 rounded bg-red-950/90 hover:bg-red-900 border border-red-500/60 text-red-200 cursor-pointer"
                >
                  -Col
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (currentLevel.width + 16 > EDITOR_MAX_LEVEL_WIDTH) {
                      notifyError(`Limite máximo de ${EDITOR_MAX_LEVEL_WIDTH} colunas atingido.`);
                      return;
                    }
                    updateCurrentLevel(
                      draft => {
                        insertLevelScreenAt(draft, activeScreenIdx);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify(`Tela T${String(activeScreenIdx).padStart(2, '0')} (+16 cols) inserida!`);
                  }}
                  title="Insere uma tela inteira de 16 colunas na posição da tela atual (Lunar Magic)"
                  className="px-2 py-1 rounded bg-cyan-950/90 hover:bg-cyan-900 border border-cyan-500/60 text-cyan-200 cursor-pointer"
                >
                  +Tela
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (currentLevel.width - 16 < 40) {
                      notifyError('Largura mínima da fase é 40 colunas.');
                      return;
                    }
                    updateCurrentLevel(
                      draft => {
                        deleteLevelScreenAt(draft, activeScreenIdx);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    const nextMaxScr = Math.max(0, Math.ceil((currentLevel.width - 16) / 16) - 1);
                    if (activeScreenIdx > nextMaxScr) setActiveScreenIdx(nextMaxScr);
                    notify(`Tela T${String(activeScreenIdx).padStart(2, '0')} removida!`);
                  }}
                  title="Remove a tela atual de 16 colunas e puxa o restante da fase"
                  className="px-2 py-1 rounded bg-rose-950/90 hover:bg-rose-900 border border-rose-500/60 text-rose-200 cursor-pointer"
                >
                  -Tela
                </button>
                <div className="flex items-center gap-1 bg-stone-900/90 border border-stone-700 rounded px-1.5 py-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      const totalScr = Math.ceil(currentLevel.width / 16);
                      if (swapScreenTarget < 0 || swapScreenTarget >= totalScr || swapScreenTarget === activeScreenIdx) {
                        notifyError('Escolha outra tela para trocar!');
                        return;
                      }
                      updateCurrentLevel(
                        draft => {
                          swapLevelScreens(draft, activeScreenIdx, swapScreenTarget);
                          return draft;
                        },
                        { recordUndo: true }
                      );
                      notify(
                        `Telas T${String(activeScreenIdx).padStart(2, '0')} ↔ T${String(swapScreenTarget).padStart(2, '0')} trocadas!`
                      );
                    }}
                    title="Trocar todos os blocos e entidades entre duas telas (Lunar Magic Swap Screens)"
                    className="px-1.5 py-0.5 rounded bg-indigo-950 hover:bg-indigo-900 border border-indigo-500/60 text-indigo-200 cursor-pointer"
                  >
                    Trocar T{String(activeScreenIdx).padStart(2, '0')} ↔
                  </button>
                  <select
                    value={swapScreenTarget}
                    onChange={e => setSwapScreenTarget(Number(e.target.value) || 0)}
                    className="bg-stone-950 border border-stone-700 rounded px-1 py-0.5 text-indigo-200"
                  >
                    {Array.from({ length: Math.ceil(currentLevel.width / 16) }, (_, scr) => (
                      <option key={scr} value={scr}>
                        T{String(scr).padStart(2, '0')}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    updateCurrentLevel(
                      draft => {
                        fillScreenStructure(draft, activeScreenIdx, 'floor');
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify(`Chão preenchido na Tela T${String(activeScreenIdx).padStart(2, '0')}!`);
                  }}
                  title="Preenche o chão padrão do tema na tela atual"
                  className="px-1.5 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-emerald-200 cursor-pointer"
                >
                  Chão T{String(activeScreenIdx).padStart(2, '0')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateCurrentLevel(
                      draft => {
                        fillScreenStructure(draft, activeScreenIdx, 'ceiling');
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify(`Teto preenchido na Tela T${String(activeScreenIdx).padStart(2, '0')}!`);
                  }}
                  title="Preenche 2 linhas de teto sólido na tela atual"
                  className="px-1.5 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-amber-200 cursor-pointer"
                >
                  Teto T{String(activeScreenIdx).padStart(2, '0')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateCurrentLevel(
                      draft => {
                        fillScreenStructure(draft, activeScreenIdx, 'walls');
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify(`Paredes laterais criadas na Tela T${String(activeScreenIdx).padStart(2, '0')}!`);
                  }}
                  title="Cria paredes laterais fechando a sala na tela atual"
                  className="px-1.5 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-purple-500/40 text-purple-200 cursor-pointer"
                >
                  Paredes T{String(activeScreenIdx).padStart(2, '0')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    let flipped = 0;
                    updateCurrentLevel(
                      draft => {
                        flipped = flipScreenEnemiesFacing(draft, activeScreenIdx);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify(
                      flipped > 0
                        ? `${flipped} inimigo(s) invertido(s) na Tela T${String(activeScreenIdx).padStart(2, '0')}!`
                        : `Nenhum inimigo na Tela T${String(activeScreenIdx).padStart(2, '0')}.`
                    );
                  }}
                  title="Inverte a direção inicial (esquerda ↔ direita) de todos os inimigos da tela atual"
                  className="px-1.5 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-rose-500/40 text-rose-200 cursor-pointer flex items-center gap-1"
                >
                  <ArrowRightLeft className="w-3 h-3" />
                  <span>Inverter Inimigos T{String(activeScreenIdx).padStart(2, '0')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    let result = { converted: 0, direction: 'coins_to_blocks' as 'coins_to_blocks' | 'blocks_to_coins' };
                    updateCurrentLevel(
                      draft => {
                        result = convertScreenCoinsAndBlocks(draft, activeScreenIdx);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify(
                      result.converted > 0
                        ? `${result.converted} ${
                            result.direction === 'coins_to_blocks'
                              ? 'moeda(s) → bloco(s) giratório(s)'
                              : 'tijolo(s)/giratório(s) → moeda(s)'
                          } na Tela T${String(activeScreenIdx).padStart(2, '0')}!`
                        : `Nada para converter na Tela T${String(activeScreenIdx).padStart(2, '0')}.`
                    );
                  }}
                  title="Converte moedas soltas em blocos giratórios (ou blocos em moedas) na tela atual (estilo P-Switch LM)"
                  className="px-1.5 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-amber-500/40 text-amber-200 cursor-pointer flex items-center gap-1"
                >
                  <Coins className="w-3 h-3" />
                  <span>Moedas ↔ Blocos T{String(activeScreenIdx).padStart(2, '0')}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 text-stone-300">
                <span className="text-stone-400">Música:</span>
                <select
                  value={currentLevel.musicTrack || 'auto'}
                  onChange={e => {
                    const val = e.target.value;
                    updateCurrentLevel(
                      draft => {
                        draft.musicTrack = val === 'auto' ? undefined : (val as LevelData['musicTrack']);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                  }}
                  className="bg-stone-900 border border-stone-700 rounded px-2 py-1 text-sky-200"
                >
                  <option value="auto">Automática (por tema)</option>
                  <option value="overworld">Superfície (SMW/SMB)</option>
                  <option value="underground">Caverna Subterrânea</option>
                  <option value="underwater">Fundo do Mar</option>
                  <option value="ghost_house">Mansão Fantasma</option>
                  <option value="desert">Deserto Dourado</option>
                  <option value="snow">Geleira / Neve</option>
                  <option value="sky">Céu / Nuvens</option>
                  <option value="forest">Floresta Verde</option>
                  <option value="volcano">Cratera Vulcânica</option>
                  <option value="night">Noite Estrelada</option>
                  <option value="sunset">Pôr do Sol Dourado</option>
                  <option value="star_world">Star World</option>
                  <option value="castle">Castelo do Bowser</option>
                  <option value="bonus">Sala Bônus / Palácio</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-stone-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(currentLevel.useBonusBackdrop)}
                  onChange={e =>
                    updateCurrentLevel(
                      draft => {
                        draft.useBonusBackdrop = e.target.checked || undefined;
                        return draft;
                      },
                      { recordUndo: true }
                    )
                  }
                  className="accent-sky-400"
                />
                <span>Fundo Layer 2 Bônus</span>
              </label>

              <label className="flex items-center gap-1.5 text-stone-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(currentLevel.lowGravity)}
                  onChange={e =>
                    updateCurrentLevel(
                      draft => {
                        draft.lowGravity = e.target.checked || undefined;
                        return draft;
                      },
                      { recordUndo: true }
                    )
                  }
                  className="accent-purple-400"
                />
                <span>Gravidade Lunar (Baixa)</span>
              </label>

              <label className="flex items-center gap-1.5 text-stone-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(currentLevel.lockLeftScroll)}
                  onChange={e =>
                    updateCurrentLevel(
                      draft => {
                        draft.lockLeftScroll = e.target.checked || undefined;
                        return draft;
                      },
                      { recordUndo: true }
                    )
                  }
                  className="accent-amber-400"
                />
                <span>Travar Retorno da Câmera</span>
              </label>

              <label className="flex items-center gap-1.5 text-stone-300" title="Auto-Scroll estilo SMW">
                <MoveHorizontal className="w-3.5 h-3.5 text-cyan-400" />
                <span className="text-stone-400">Auto-Scroll:</span>
                <select
                  value={currentLevel.autoScroll || 'none'}
                  onChange={e => {
                    const nextVal = e.target.value as AutoScrollMode;
                    updateCurrentLevel(
                      draft => {
                        draft.autoScroll = nextVal === 'none' ? undefined : nextVal;
                        return draft;
                      },
                      { recordUndo: true }
                    );
                  }}
                  className="bg-stone-900 border border-stone-700 rounded px-2 py-1 text-cyan-200"
                >
                  <option value="none">Desligado</option>
                  <option value="slow">Lento (SMW)</option>
                  <option value="medium">Médio</option>
                  <option value="fast">Rápido</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-stone-300" title="Vento contínuo na fase">
                <Wind className="w-3.5 h-3.5 text-sky-300" />
                <span className="text-stone-400">Vento:</span>
                <select
                  value={currentLevel.windMode || 'none'}
                  onChange={e => {
                    const nextVal = e.target.value as WindMode;
                    updateCurrentLevel(
                      draft => {
                        draft.windMode = nextVal === 'none' ? undefined : nextVal;
                        return draft;
                      },
                      { recordUndo: true }
                    );
                  }}
                  className="bg-stone-900 border border-stone-700 rounded px-2 py-1 text-sky-200"
                >
                  <option value="none">Sem Vento</option>
                  <option value="right">Vento → Direita</option>
                  <option value="left">Vento ← Esquerda</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-stone-300 cursor-pointer" title="Aplica física de gelo escorregadio global na fase">
                <input
                  type="checkbox"
                  checked={Boolean(currentLevel.slipperyFloor)}
                  onChange={e =>
                    updateCurrentLevel(
                      draft => {
                        draft.slipperyFloor = e.target.checked || undefined;
                        return draft;
                      },
                      { recordUndo: true }
                    )
                  }
                  className="accent-cyan-400"
                />
                <Snowflake className="w-3.5 h-3.5 text-cyan-300" />
                <span>Chão Escorregadio (Gelo)</span>
              </label>

              <label className="flex items-center gap-1.5 text-stone-300 cursor-pointer" title="Layer 3 escura com lanterna ao redor do jogador">
                <input
                  type="checkbox"
                  checked={Boolean(currentLevel.darknessMode)}
                  onChange={e =>
                    updateCurrentLevel(
                      draft => {
                        draft.darknessMode = e.target.checked || undefined;
                        return draft;
                      },
                      { recordUndo: true }
                    )
                  }
                  className="accent-indigo-400"
                />
                <Moon className="w-3.5 h-3.5 text-indigo-300" />
                <span>Modo Escuro (Lanterna)</span>
              </label>

              <label
                className="flex items-center gap-1.5 text-stone-300 cursor-pointer"
                title="Ativa física de nado subaquático e tonalidade azul em qualquer tema (Lunar Magic Water Level Flag)"
              >
                <input
                  type="checkbox"
                  checked={Boolean(currentLevel.isWaterLevel)}
                  onChange={e =>
                    updateCurrentLevel(
                      draft => {
                        draft.isWaterLevel = e.target.checked || undefined;
                        return draft;
                      },
                      { recordUndo: true }
                    )
                  }
                  className="accent-sky-400"
                />
                <Waves className="w-3.5 h-3.5 text-sky-400" />
                <span>Modo Água Global</span>
              </label>

              <label
                className="flex items-center gap-1.5 text-stone-300 cursor-pointer"
                title="Remove o limite de tempo (exibe --- no relógio do HUD)"
              >
                <input
                  type="checkbox"
                  checked={Boolean(currentLevel.noTimeLimit)}
                  onChange={e =>
                    updateCurrentLevel(
                      draft => {
                        draft.noTimeLimit = e.target.checked || undefined;
                        return draft;
                      },
                      { recordUndo: true }
                    )
                  }
                  className="accent-emerald-400"
                />
                <TimerOff className="w-3.5 h-3.5 text-emerald-300" />
                <span>Sem Tempo (---)</span>
              </label>

              <label className="flex items-center gap-1.5 text-stone-300" title="Velocidade de rolagem do fundo Layer 2">
                <span className="text-stone-400">Parallax Layer 2:</span>
                <select
                  value={currentLevel.bgParallaxMode || 'normal'}
                  onChange={e => {
                    const nextVal = e.target.value as BgParallaxMode;
                    updateCurrentLevel(
                      draft => {
                        draft.bgParallaxMode = nextVal === 'normal' ? undefined : nextVal;
                        return draft;
                      },
                      { recordUndo: true }
                    );
                  }}
                  className="bg-stone-900 border border-stone-700 rounded px-2 py-1 text-indigo-200"
                >
                  <option value="normal">Normal (1.0x)</option>
                  <option value="fixed">Fixo (0x · Estático)</option>
                  <option value="fast">Rápido (1.85x)</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-stone-300">
                <span className="text-stone-400">Tempo (s):</span>
                <input
                  type="number"
                  min={60}
                  max={999}
                  disabled={Boolean(currentLevel.noTimeLimit)}
                  value={currentLevel.timeLimit}
                  onChange={e => {
                    const next = Math.max(60, Math.min(999, Number(e.target.value) || 300));
                    updateCurrentLevel(
                      draft => {
                        draft.timeLimit = next;
                        return draft;
                      },
                      { recordUndo: true }
                    );
                  }}
                  className="w-16 bg-stone-900 border border-stone-700 rounded px-2 py-1 text-amber-300 disabled:opacity-40"
                />
              </label>

              <label className="flex items-center gap-1.5 text-stone-300">
                <span className="text-stone-400">Vel. Inimigos:</span>
                <select
                  value={String(currentLevel.enemySpeedMultiplier ?? 1)}
                  onChange={e => {
                    const mult = Number(e.target.value);
                    updateCurrentLevel(
                      draft => {
                        draft.enemySpeedMultiplier = mult === 1 ? undefined : mult;
                        return draft;
                      },
                      { recordUndo: true }
                    );
                  }}
                  className="bg-stone-900 border border-stone-700 rounded px-2 py-1 text-amber-200"
                >
                  <option value="0.7">0.7x (Lento)</option>
                  <option value="0.85">0.85x</option>
                  <option value="1">1.0x (Normal)</option>
                  <option value="1.2">1.2x</option>
                  <option value="1.4">1.4x (Rápido)</option>
                  <option value="1.7">1.7x (Turbo)</option>
                  <option value="2">2.0x (Caos)</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-stone-300">
                <span className="text-stone-400">HEX Fase:</span>
                <input
                  type="text"
                  maxLength={6}
                  value={currentLevel.hexId || ''}
                  onChange={e => {
                    const raw = e.target.value.toUpperCase();
                    const normalized = normalizeHexLevelCode(raw);
                    updateCurrentLevel(
                      draft => {
                        draft.hexId = normalized || raw.trim() || undefined;
                        return draft;
                      },
                      { recordUndo: true }
                    );
                  }}
                  placeholder="0105"
                  className="w-16 bg-stone-900 border border-stone-700 rounded px-2 py-1 text-purple-200 uppercase"
                />
              </label>

              <label className="flex items-center gap-1.5 text-stone-300">
                <span className="text-stone-400">Bioma (World):</span>
                <input
                  type="text"
                  maxLength={48}
                  value={currentLevel.biomeLabel || ''}
                  onChange={e => {
                    const nextLabel = e.target.value.slice(0, 48);
                    updateCurrentLevel(
                      draft => {
                        draft.biomeLabel = nextLabel || undefined;
                        return draft;
                      },
                      { recordUndo: true }
                    );
                  }}
                  placeholder="Ex: PLANÍCIE YOSHI"
                  className="w-36 bg-stone-900 border border-stone-700 rounded px-2 py-1 text-amber-200"
                />
              </label>

              <label className="flex items-center gap-1.5 text-stone-300">
                <span className="text-stone-400">Entrada na Fase:</span>
                <select
                  value={currentLevel.entryType || 'normal'}
                  onChange={e => {
                    const nextType = e.target.value as 'normal' | 'pipe';
                    updateCurrentLevel(
                      draft => {
                        draft.entryType = nextType === 'normal' ? undefined : 'pipe';
                        if (nextType === 'pipe' && !draft.entryPipeDir) {
                          draft.entryPipeDir = 'up';
                        }
                        return draft;
                      },
                      { recordUndo: true }
                    );
                  }}
                  className="bg-stone-900 border border-stone-700 rounded px-2 py-1 text-emerald-200"
                >
                  <option value="normal">Normal (Início Padrão)</option>
                  <option value="pipe">Entrando por Cano</option>
                </select>
              </label>

              {currentLevel.entryType === 'pipe' && (
                <label className="flex items-center gap-1.5 text-stone-300">
                  <span className="text-stone-400">Direção do Cano:</span>
                  <select
                    value={currentLevel.entryPipeDir || 'up'}
                    onChange={e => {
                      const nextDir = e.target.value as 'up' | 'down' | 'left' | 'right';
                      updateCurrentLevel(
                        draft => {
                          draft.entryPipeDir = nextDir;
                          return draft;
                        },
                        { recordUndo: true }
                      );
                    }}
                    className="bg-stone-900 border border-stone-700 rounded px-2 py-1 text-amber-200"
                  >
                    <option value="up">Vertical ↑ (Sobe)</option>
                    <option value="down">Vertical ↓ (Desce)</option>
                    <option value="right">Lateral → (Horiz. Dir.)</option>
                    <option value="left">Lateral ← (Horiz. Esq.)</option>
                  </select>
                </label>
              )}

              {/* .MIDI BGM Importer & Cloud MIDI (JSON -> .midi) */}
              <div className="flex flex-wrap items-center gap-1.5 px-2 py-1 rounded bg-fuchsia-950/35 border border-fuchsia-500/45 text-stone-200">
                <Music className="w-3.5 h-3.5 text-fuchsia-400" />
                <span className="text-fuchsia-200 font-bold">BGM .MIDI</span>
                <button
                  type="button"
                  onClick={() => midiFileInputRef.current?.click()}
                  className="px-2 py-0.5 rounded bg-fuchsia-900/80 hover:bg-fuchsia-800 border border-fuchsia-400/60 text-fuchsia-100 cursor-pointer"
                >
                  {currentLevel.customMidiBgm ? 'Trocar Local' : 'Importar .mid / .midi'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopMidiPreview();
                    setShowMidiComposerModal(true);
                  }}
                  title="Criar ou editar trilha MIDI estilo Mario Paint e exportar .mid"
                  className="px-2 py-0.5 rounded bg-amber-900/80 hover:bg-amber-800 border border-amber-400/70 text-amber-100 flex items-center gap-1 cursor-pointer"
                >
                  <Stamp className="w-3 h-3 text-amber-300" />
                  <span>Compositor MIDI</span>
                </button>
                <label className="flex items-center gap-1 text-[11px]">
                  <span className="text-cyan-300 font-bold">Nuvem:</span>
                  <select
                    value={currentLevel.cloudMidiTrackId || ''}
                    onChange={e => {
                      const chosenId = e.target.value;
                      stopMidiPreview();
                      if (!chosenId) {
                        updateCurrentLevel(
                          draft => {
                            draft.cloudMidiTrackId = undefined;
                            draft.cloudMidiTrackName = undefined;
                            return draft;
                          },
                          { recordUndo: true }
                        );
                        notify('MIDI da nuvem desmarcada; som padrão restaurado se não houver MIDI local.');
                        return;
                      }
                      const matched = cloudMidiTracks.find(t => t.trackId === chosenId);
                      updateCurrentLevel(
                        draft => {
                          draft.cloudMidiTrackId = chosenId;
                          draft.cloudMidiTrackName = matched?.title || chosenId;
                          draft.customMidiBgm = undefined;
                          return draft;
                        },
                        { recordUndo: true }
                      );
                      notify(
                        `MIDI na nuvem "${matched?.title || chosenId}" selecionada (será baixada em JSON e compilada para .midi na execução)!`
                      );
                    }}
                    className="bg-stone-900 border border-cyan-500/50 rounded px-1.5 py-0.5 text-cyan-100 max-w-[200px]"
                  >
                    <option value="">-- Som Padrão / Local --</option>
                    {currentLevel.cloudMidiTrackId &&
                      !cloudMidiTracks.some(t => t.trackId === currentLevel.cloudMidiTrackId) && (
                        <option value={currentLevel.cloudMidiTrackId}>
                          ☁ {currentLevel.cloudMidiTrackName || currentLevel.cloudMidiTrackId} (Offline/Indisp.)
                        </option>
                      )}
                    {cloudMidiTracks.map(track => (
                      <option key={track.trackId} value={track.trackId}>
                        ☁ {track.title} ({track.bpm} BPM • {track.notesCount} notas)
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  disabled={cloudMidiBusy}
                  onClick={() => cloudMidiUploadInputRef.current?.click()}
                  title="Enviar um arquivo .mid / .midi para a nuvem em formato JSON (para seleção nos mapas)"
                  className="px-2 py-0.5 rounded bg-cyan-950/90 hover:bg-cyan-900 disabled:opacity-50 border border-cyan-400/60 text-cyan-100 flex items-center gap-1 cursor-pointer"
                >
                  <CloudUpload className="w-3 h-3 text-cyan-300" />
                  <span>{cloudMidiBusy ? 'Enviando...' : 'Subir .MIDI Nuvem'}</span>
                </button>
                <input
                  ref={cloudMidiUploadInputRef}
                  type="file"
                  accept=".mid,.midi,audio/midi,audio/x-midi"
                  onChange={async e => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setCloudMidiBusy(true);
                    try {
                      if (!authUser) {
                        await signInWithGoogle();
                      }
                      const buf = await file.arrayBuffer();
                      const uploaded = await uploadMidiFileToCloud(buf, file.name);
                      setCloudMidiTracks(prev => [
                        uploaded,
                        ...prev.filter(t => t.trackId !== uploaded.trackId),
                      ]);
                      stopMidiPreview();
                      updateCurrentLevel(
                        draft => {
                          draft.cloudMidiTrackId = uploaded.trackId;
                          draft.cloudMidiTrackName = uploaded.title;
                          draft.customMidiBgm = undefined;
                          return draft;
                        },
                        { recordUndo: true }
                      );
                      notify(
                        `MIDI "${uploaded.title}" enviado à nuvem em JSON (${uploaded.notesCount} notas) e vinculado a esta fase!`
                      );
                    } catch (err) {
                      notifyError(formatFirebaseUploadError(err, 'midi'));
                    } finally {
                      setCloudMidiBusy(false);
                      if (cloudMidiUploadInputRef.current) {
                        cloudMidiUploadInputRef.current.value = '';
                      }
                    }
                  }}
                  className="hidden"
                />
                {currentLevel.customMidiBgm && !currentLevel.cloudMidiTrackId && (
                  <button
                    type="button"
                    disabled={cloudMidiBusy}
                    onClick={async () => {
                      if (!currentLevel.customMidiBgm) return;
                      setCloudMidiBusy(true);
                      try {
                        if (!authUser) {
                          await signInWithGoogle();
                        }
                        const uploaded = await uploadCustomMidiJsonToCloud(currentLevel.customMidiBgm);
                        setCloudMidiTracks(prev => [
                          uploaded,
                          ...prev.filter(t => t.trackId !== uploaded.trackId),
                        ]);
                        updateCurrentLevel(
                          draft => {
                            draft.cloudMidiTrackId = uploaded.trackId;
                            draft.cloudMidiTrackName = uploaded.title;
                            draft.customMidiBgm = undefined;
                            return draft;
                          },
                          { recordUndo: true }
                        );
                        notify(`MIDI "${uploaded.title}" publicada na nuvem (JSON) e selecionada!`);
                      } catch (err) {
                        notifyError(formatFirebaseUploadError(err, 'midi'));
                      } finally {
                        setCloudMidiBusy(false);
                      }
                    }}
                    title="Publicar esta MIDI local na nuvem (formato JSON)"
                    className="px-2 py-0.5 rounded bg-indigo-950/90 hover:bg-indigo-900 disabled:opacity-50 border border-indigo-400/60 text-indigo-100 cursor-pointer"
                  >
                    ☁ Publicar Local
                  </button>
                )}
                {(currentLevel.customMidiBgm || currentLevel.cloudMidiTrackId) && (
                  <>
                    <span className="text-[11px] text-emerald-200 font-bold">
                      {currentLevel.cloudMidiTrackId
                        ? `☁ ${currentLevel.cloudMidiTrackName || currentLevel.cloudMidiTrackId} (JSON → .mid)`
                        : `${currentLevel.customMidiBgm!.name} (${currentLevel.customMidiBgm!.bpm} BPM • ${currentLevel.customMidiBgm!.notes.length} notas)`}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (isPreviewingMidi) {
                          stopMidiPreview();
                          return;
                        }
                        const sound = SoundEngine.get();
                        await sound.ensureAudioRunning();
                        if (sound.getStatus().muted) {
                          notify('Aviso: áudio está no mudo no controle de som.');
                        }
                        if (currentLevel.cloudMidiTrackId) {
                          setCloudMidiBusy(true);
                          try {
                            const compiled = await downloadAndCompileCloudMidiTrack(
                              currentLevel.cloudMidiTrackId
                            );
                            if (compiled) {
                              sound.playCustomMidi(compiled.bgm, { bypassMusicDisabled: true });
                              isPreviewingMidiRef.current = true;
                              setIsPreviewingMidi(true);
                              notify(`Prévia compilada (.mid) da nuvem: ${compiled.title}`);
                            } else {
                              sound.playSoundTestMusic(
                                currentLevel.musicTrack ||
                                  (currentLevel.theme as Parameters<typeof sound.playMusic>[0]) ||
                                  'overworld'
                              );
                              isPreviewingMidiRef.current = true;
                              setIsPreviewingMidi(true);
                              notify('MIDI na nuvem ausente/indisponível — executando som padrão.');
                            }
                          } finally {
                            setCloudMidiBusy(false);
                          }
                        } else if (currentLevel.customMidiBgm) {
                          sound.playCustomMidi(currentLevel.customMidiBgm, { bypassMusicDisabled: true });
                          isPreviewingMidiRef.current = true;
                          setIsPreviewingMidi(true);
                        }
                      }}
                      className={`px-2 py-0.5 rounded border cursor-pointer ${
                        isPreviewingMidi
                          ? 'bg-amber-900/90 border-amber-400 text-amber-100'
                          : 'bg-emerald-950 hover:bg-emerald-900 border-emerald-500/60 text-emerald-200'
                      }`}
                    >
                      {isPreviewingMidi ? '⏹ Parar' : '▶ Prévia'}
                    </button>
                    <button
                      type="button"
                      disabled={cloudMidiBusy}
                      onClick={async () => {
                        if (currentLevel.cloudMidiTrackId) {
                          setCloudMidiBusy(true);
                          try {
                            const compiled = await downloadAndCompileCloudMidiTrack(
                              currentLevel.cloudMidiTrackId
                            );
                            if (!compiled) {
                              notifyError('MIDI na nuvem indisponível para compilar em .mid agora.');
                              return;
                            }
                            triggerDownloadCompiledMidiFile(compiled.bgm, compiled.title);
                            notify(`Arquivo "${compiled.title}.mid" compilado da nuvem e baixado!`);
                          } finally {
                            setCloudMidiBusy(false);
                          }
                        } else if (currentLevel.customMidiBgm) {
                          triggerDownloadCompiledMidiFile(
                            currentLevel.customMidiBgm,
                            currentLevel.customMidiBgm.name
                          );
                          notify(`Arquivo "${currentLevel.customMidiBgm.name}.mid" compilado e baixado!`);
                        }
                      }}
                      title="Baixar JSON e compilar em arquivo binário .mid"
                      className="px-2 py-0.5 rounded bg-sky-950/90 hover:bg-sky-900 border border-sky-500/60 text-sky-200 cursor-pointer"
                    >
                      ⬇ Compilar .MID
                    </button>
                    <button
                      type="button"
                      onClick={handleExportWorldModeJson}
                      title="Exportar fase JSON já com esta trilha MIDI vinculada para o Modo World"
                      className="px-2 py-0.5 rounded bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-200 cursor-pointer"
                    >
                      Exportar JSON c/ MIDI
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopMidiPreview();
                        updateCurrentLevel(
                          draft => {
                            draft.customMidiBgm = undefined;
                            draft.cloudMidiTrackId = undefined;
                            draft.cloudMidiTrackName = undefined;
                            return draft;
                          },
                          { recordUndo: true }
                        );
                        notify('BGM MIDI removida; música padrão do tema restaurada.');
                      }}
                      className="px-2 py-0.5 rounded bg-red-950/90 hover:bg-red-900 border border-red-500/50 text-red-200 cursor-pointer"
                    >
                      Remover MIDI
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-800/80">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-stone-400">Paleta Céu:</span>
                <input
                  type="color"
                  value={currentLevel.bgColor || THEME_BG_COLORS[currentLevel.theme] || '#5c94fc'}
                  onChange={e => {
                    const color = e.target.value;
                    updateCurrentLevel(
                      draft => {
                        draft.bgColor = color;
                        return draft;
                      },
                      { recordUndo: true }
                    );
                  }}
                  className="w-7 h-6 rounded border border-stone-600 bg-transparent cursor-pointer"
                />
                {SMW_PALETTE_SWATCHES.map(sw => (
                  <button
                    key={sw.color}
                    type="button"
                    title={sw.label}
                    onClick={() =>
                      updateCurrentLevel(
                        draft => {
                          draft.bgColor = sw.color;
                          return draft;
                        },
                        { recordUndo: true }
                      )
                    }
                    className={`w-5 h-5 rounded border cursor-pointer ${
                      currentLevel.bgColor?.toLowerCase() === sw.color.toLowerCase()
                        ? 'border-white ring-1 ring-amber-400'
                        : 'border-stone-600'
                    }`}
                    style={{ backgroundColor: sw.color }}
                  />
                ))}
                <span className="text-stone-400 ml-1">Topo Gradiente:</span>
                <input
                  type="color"
                  value={currentLevel.bgColorTop || currentLevel.bgColor || THEME_BG_COLORS[currentLevel.theme] || '#1e3a8a'}
                  onChange={e => {
                    const color = e.target.value;
                    updateCurrentLevel(
                      draft => {
                        draft.bgColorTop = color;
                        return draft;
                      },
                      { recordUndo: true }
                    );
                  }}
                  title="Cor superior do gradiente de céu HDMA (Lunar Magic)"
                  className="w-7 h-6 rounded border border-stone-600 bg-transparent cursor-pointer"
                />
                {currentLevel.bgColorTop && (
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentLevel(
                        draft => {
                          draft.bgColorTop = undefined;
                          return draft;
                        },
                        { recordUndo: true }
                      )
                    }
                    className="px-1.5 py-0.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-[10px] text-stone-300 cursor-pointer"
                  >
                    Limpar Gradiente
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-stone-400">Preset Terreno:</span>
                <select
                  value={terrainPreset}
                  onChange={e => setTerrainPreset(e.target.value as TerrainPresetId)}
                  className="bg-stone-900 border border-stone-700 rounded px-2 py-1 text-stone-200"
                >
                  <option value="flat">Planície Clássica</option>
                  <option value="hills_pits">Colinas & Abismos</option>
                  <option value="underwater_tunnels">Túneis Subaquáticos</option>
                  <option value="ghost_maze">Salão / Labirinto Fantasma</option>
                  <option value="castle_lava">Castelo com Lava & Ponte</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    updateCurrentLevel(
                      draft => {
                        applyTerrainPresetToLevel(draft, terrainPreset);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify('Preset de terreno aplicado!');
                  }}
                  className="px-2.5 py-1 rounded bg-sky-900/90 hover:bg-sky-800 border border-sky-500/60 text-sky-100 cursor-pointer"
                >
                  Aplicar
                </button>
              </div>
            </div>

            {/* Lunar Magic Level-Wide Batch Operations: Shift, Mirror, Replace Block, Clear Screen */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-stone-800/80">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-stone-400">Deslocar Mapa:</span>
                <button
                  type="button"
                  onClick={() => {
                    updateCurrentLevel(
                      draft => {
                        shiftLevelTiles(draft, -1, 0);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify('Mapa deslocado 1 bloco para a esquerda!');
                  }}
                  title="Deslocar blocos, moedas e inimigos 1 coluna para a esquerda"
                  className="px-1.5 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 cursor-pointer flex items-center gap-0.5"
                >
                  <ArrowLeft className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateCurrentLevel(
                      draft => {
                        shiftLevelTiles(draft, 1, 0);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify('Mapa deslocado 1 bloco para a direita!');
                  }}
                  title="Deslocar blocos, moedas e inimigos 1 coluna para a direita"
                  className="px-1.5 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 cursor-pointer flex items-center gap-0.5"
                >
                  <ArrowRight className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateCurrentLevel(
                      draft => {
                        shiftLevelTiles(draft, 0, -1);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify('Mapa deslocado 1 bloco para cima!');
                  }}
                  title="Deslocar blocos, moedas e inimigos 1 linha para cima"
                  className="px-1.5 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 cursor-pointer flex items-center gap-0.5"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateCurrentLevel(
                      draft => {
                        shiftLevelTiles(draft, 0, 1);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify('Mapa deslocado 1 bloco para baixo!');
                  }}
                  title="Deslocar blocos, moedas e inimigos 1 linha para baixo"
                  className="px-1.5 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 cursor-pointer flex items-center gap-0.5"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    updateCurrentLevel(
                      draft => {
                        mirrorLevelHorizontally(draft);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify('Mapa espelhado horizontalmente (Lunar Magic)!');
                  }}
                  className="px-2 py-1 rounded bg-indigo-950/90 hover:bg-indigo-900 border border-indigo-500/60 text-indigo-200 cursor-pointer flex items-center gap-1"
                >
                  <FlipHorizontal className="w-3 h-3" />
                  <span>Espelhar ↔</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    updateCurrentLevel(
                      draft => {
                        clearLevelScreenAt(draft, activeScreenIdx, true);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify(`Tela T${String(activeScreenIdx).padStart(2, '0')} limpa (chão preservado)!`);
                  }}
                  className="px-2 py-1 rounded bg-red-950/90 hover:bg-red-900 border border-red-500/60 text-red-200 cursor-pointer"
                >
                  Limpar Tela T{String(activeScreenIdx).padStart(2, '0')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const scrStart = activeScreenIdx * 16;
                    const scrEnd = Math.min(currentLevel.width - 1, scrStart + 15);
                    if (scrStart <= scrEnd) {
                      copyRegionToClipboard(scrStart, 0, scrEnd, currentLevel.height - 1);
                      notify(`Tela T${String(activeScreenIdx).padStart(2, '0')} copiada! Clique no mapa para colar.`);
                    }
                  }}
                  title="Copiar todos os blocos, moedas e inimigos da tela atual para colar em outra tela"
                  className="px-2 py-1 rounded bg-cyan-950/90 hover:bg-cyan-900 border border-cyan-500/60 text-cyan-200 cursor-pointer"
                >
                  Copiar Tela T{String(activeScreenIdx).padStart(2, '0')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateCurrentLevel(
                      draft => {
                        mirrorLevelScreenAt(draft, activeScreenIdx);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify(`Tela T${String(activeScreenIdx).padStart(2, '0')} espelhada (Lunar Magic)!`);
                  }}
                  title="Espelhar apenas os blocos e sprites da tela atual"
                  className="px-2 py-1 rounded bg-indigo-950/90 hover:bg-indigo-900 border border-indigo-400/50 text-indigo-200 cursor-pointer flex items-center gap-1"
                >
                  <FlipHorizontal className="w-3 h-3" />
                  <span>Espelhar T{String(activeScreenIdx).padStart(2, '0')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    let count = 0;
                    updateCurrentLevel(
                      draft => {
                        count = adaptLevelTilesToTheme(draft, draft.theme);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify(`${count} bloco(s) adaptado(s) ao tema "${currentLevel.theme}" (Map16)!`);
                  }}
                  title="Converter blocos de terreno/tijolo existentes para o tileset do tema atual (Map16 Remap)"
                  className="px-2 py-1 rounded bg-teal-950/90 hover:bg-teal-900 border border-teal-500/60 text-teal-200 cursor-pointer flex items-center gap-1"
                >
                  <Palette className="w-3 h-3" />
                  <span>Adaptar Blocos p/ Tema</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    let removed = 0;
                    updateCurrentLevel(
                      draft => {
                        removed = clearLevelSprites(draft);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify(`${removed} sprite(s)/moeda(s) removido(s) (terreno preservado)!`);
                  }}
                  title="Remover todos os inimigos, moedas, plataformas e itens soltos preservando os blocos"
                  className="px-2 py-1 rounded bg-rose-950/90 hover:bg-rose-900 border border-rose-500/60 text-rose-200 cursor-pointer"
                >
                  Limpar Sprites
                </button>
                <select
                  value=""
                  onChange={e => {
                    const val = e.target.value as
                      | 'stairs_4x4'
                      | 'coin_arc_5'
                      | 'exclam_brick_combo'
                      | 'note_bridge'
                      | 'turn_bridge'
                      | 'message_checkpoint'
                      | 'smw_goal_castle'
                      | 'key_keyhole_pair'
                      | 'piranha_pipe'
                      | 'lava_bridge'
                      | 'platform_chasm'
                      | 'secret_key_alcove'
                      | 'switch_palace_altar'
                      | '';
                    if (val) applyLunarMagicStamp(val);
                  }}
                  title="Inserir estrutura pronta (Carimbo Lunar Magic) na tela atual"
                  className="bg-stone-900 border border-amber-500/50 rounded px-1.5 py-1 text-amber-200"
                >
                  <option value="">Carimbos LM...</option>
                  <option value="stairs_4x4">Escada 4×4</option>
                  <option value="coin_arc_5">Arco 5 Moedas</option>
                  <option value="exclam_brick_combo">Conjunto [!] + Tijolos</option>
                  <option value="note_bridge">Ponte Musical (5 Notas)</option>
                  <option value="turn_bridge">Ponte Giratória SMW (6 Blocos)</option>
                  <option value="piranha_pipe">Cano + Planta Piranha</option>
                  <option value="lava_bridge">Ponte sobre Lava</option>
                  <option value="platform_chasm">Abismo + Plataforma Móvel</option>
                  <option value="secret_key_alcove">Nicho Secreto (Chave + Moeda W)</option>
                  <option value="switch_palace_altar">Altar Palácio Switch [!]</option>
                  <option value="message_checkpoint">Checkpoint + Caixa Mensagem</option>
                  <option value="smw_goal_castle">Portal Meta + Castelo SMW</option>
                  <option value="key_keyhole_pair">Chave + Fechadura</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Replace className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-stone-400">Substituir Bloco:</span>
                <select
                  value={replaceFromTile}
                  onChange={e => setReplaceFromTile(e.target.value as TileType)}
                  className="bg-stone-900 border border-stone-700 rounded px-1.5 py-1 text-stone-200"
                >
                  <option value="brick">Tijolo</option>
                  <option value="ground">Chão</option>
                  <option value="grass_ground">Grama</option>
                  <option value="dirt">Terra</option>
                  <option value="sand_ground">Areia</option>
                  <option value="sandstone_brick">Arenito</option>
                  <option value="snow_ground">Neve</option>
                  <option value="ice_block">Gelo</option>
                  <option value="wood_plank">Madeira</option>
                  <option value="moss_stone">Pedra Musgo</option>
                  <option value="cloud_block">Nuvem Sólida</option>
                  <option value="obsidian_brick">Rocha Vulcânica</option>
                  <option value="note_block">Bloco Musical</option>
                  <option value="turn_block">Bloco Giratório [SMW]</option>
                  <option value="message_block">Caixa Mensagem [127]</option>
                  <option value="hard_block">Bloco Duro</option>
                  <option value="question_empty">Bloco Usado</option>
                  <option value="question">Bloco ?</option>
                  <option value="castle_stone">Pedra Castelo</option>
                </select>
                <span className="text-stone-500">→</span>
                <select
                  value={replaceToTile}
                  onChange={e => setReplaceToTile(e.target.value as TileType)}
                  className="bg-stone-900 border border-stone-700 rounded px-1.5 py-1 text-amber-200"
                >
                  <option value="hard_block">Bloco Duro</option>
                  <option value="grass_ground">Grama</option>
                  <option value="dirt">Terra</option>
                  <option value="sand_ground">Areia</option>
                  <option value="sandstone_brick">Arenito</option>
                  <option value="snow_ground">Neve</option>
                  <option value="ice_block">Gelo</option>
                  <option value="wood_plank">Madeira</option>
                  <option value="moss_stone">Pedra Musgo</option>
                  <option value="cloud_block">Nuvem Sólida</option>
                  <option value="obsidian_brick">Rocha Vulcânica</option>
                  <option value="note_block">Bloco Musical</option>
                  <option value="turn_block">Bloco Giratório [SMW]</option>
                  <option value="message_block">Caixa Mensagem [127]</option>
                  <option value="brick">Tijolo</option>
                  <option value="ground">Chão</option>
                  <option value="question_empty">Bloco Usado</option>
                  <option value="question">Bloco ?</option>
                  <option value="castle_stone">Pedra Castelo</option>
                </select>
                <label className="flex items-center gap-1 text-stone-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scopedScreenReplace}
                    onChange={e => setScopedScreenReplace(e.target.checked)}
                    className="accent-amber-400"
                  />
                  <span>Só na T{String(activeScreenIdx).padStart(2, '0')}</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    let count = 0;
                    updateCurrentLevel(
                      draft => {
                        count = scopedScreenReplace
                          ? replaceTileTypeInScreen(draft, activeScreenIdx, replaceFromTile, replaceToTile)
                          : replaceTileTypeInLevel(draft, replaceFromTile, replaceToTile);
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify(
                      scopedScreenReplace
                        ? `${count} bloco(s) substituído(s) na Tela T${String(activeScreenIdx).padStart(2, '0')}!`
                        : `${count} bloco(s) substituído(s) no mapa inteiro!`
                    );
                  }}
                  className="px-2 py-1 rounded bg-amber-600/90 hover:bg-amber-500 text-stone-950 font-bold cursor-pointer"
                >
                  Substituir
                </button>
              </div>
            </div>

            {/* SMB3 Style: Assign which stage Hexadecimal enters each World Map stage slot */}
            <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-stone-800/80">
              <span className="text-[10px] font-bold text-emerald-300">
                INSERIR NO MODO WORLD (SMB3 POR HEX):
              </span>
              <select
                value={smb3AssignIslandId}
                onChange={e => {
                  const islId = e.target.value;
                  setSmb3AssignIslandId(islId);
                  const found = worldDraft.islands.find(i => i.id === islId);
                  if (found?.nodes[0]) {
                    setSmb3AssignNodeId(found.nodes[0].id);
                  }
                }}
                className="bg-stone-900 border border-emerald-600/50 rounded px-1.5 py-1 text-emerald-200 max-w-[160px]"
              >
                {worldDraft.islands.map(isl => (
                  <option key={isl.id} value={isl.id}>
                    {isl.worldType === 'subworld' ? `Sub ${isl.number}` : `M${isl.number}`} · {isl.name}
                  </option>
                ))}
              </select>
              <select
                value={smb3AssignNodeId}
                onChange={e => setSmb3AssignNodeId(e.target.value)}
                className="bg-stone-900 border border-stone-700 rounded px-1.5 py-1 text-amber-200 max-w-[175px]"
              >
                {(
                  worldDraft.islands.find(i => i.id === smb3AssignIslandId)?.nodes ||
                  worldDraft.islands[0]?.nodes ||
                  []
                ).map(nd => (
                  <option key={nd.id} value={nd.id}>
                    {nd.code} · {nd.title}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1 text-stone-300">
                <span>HEX:</span>
                <input
                  type="text"
                  maxLength={6}
                  value={smb3AssignHex}
                  onChange={e => setSmb3AssignHex(e.target.value.toUpperCase().replace(/[^0-9A-F]/g, ''))}
                  placeholder="0115"
                  className="w-14 bg-stone-900 border border-purple-500/60 rounded px-1.5 py-1 text-purple-200 uppercase text-center"
                />
              </label>
              <select
                value=""
                onChange={e => {
                  if (e.target.value) setSmb3AssignHex(e.target.value);
                }}
                className="bg-stone-900 border border-stone-700 rounded px-1.5 py-1 text-sky-200 max-w-[165px]"
              >
                <option value="">Escolher Hex...</option>
                {CORE_HEX_LEVELS.map(h => (
                  <option key={h.hexId} value={h.hexId}>
                    [{h.hexId}] {h.label}
                  </option>
                ))}
                {EXAMPLE_HEX_LEVELS.slice(0, 40).map(h => (
                  <option key={h.hexId} value={h.hexId}>
                    [{h.hexId}] {h.label}
                  </option>
                ))}
                {SECONDARY_HEX_LEVELS.slice(0, 40).map(h => (
                  <option key={h.hexId} value={h.hexId}>
                    [{h.hexId}] {h.label}
                  </option>
                ))}
              </select>
                <button
                  type="button"
                  onClick={() => {
                    const bindCurrentStageToNode = (openWorldMode: boolean) => {
                      if (openWorldMode) {
                        stopMidiPreview();
                      }
                      const levelMidiCopy = currentLevel.customMidiBgm
                        ? {
                            ...currentLevel.customMidiBgm,
                            notes: currentLevel.customMidiBgm.notes.map(n => ({ ...n })),
                          }
                        : undefined;
                      const normLevelHex = normalizeHexLevelCode(currentLevel.hexId);
                      handleChangeWorldDraft(draft => {
                        const isl =
                          draft.islands.find(i => i.id === smb3AssignIslandId) || draft.islands[0];
                        const nd = isl?.nodes.find(n => n.id === smb3AssignNodeId) || isl?.nodes[0];
                        if (nd) {
                          nd.stageKey = `custom:${currentLevel.id}`;
                          if (normLevelHex) nd.hexId = normLevelHex;
                          nd.theme = currentLevel.theme;
                          nd.customMidiBgm = levelMidiCopy;
                          nd.cloudMidiTrackId = currentLevel.cloudMidiTrackId;
                          nd.cloudMidiTrackName = currentLevel.cloudMidiTrackName;
                        }
                      }, true);
                      const nextDraft = cloneWorldMapJson(worldDraft);
                      const isl =
                        nextDraft.islands.find(i => i.id === smb3AssignIslandId) ||
                        nextDraft.islands[0];
                      const nd = isl?.nodes.find(n => n.id === smb3AssignNodeId) || isl?.nodes[0];
                      if (nd) {
                        nd.stageKey = `custom:${currentLevel.id}`;
                        if (normLevelHex) nd.hexId = normLevelHex;
                        nd.theme = currentLevel.theme;
                        nd.customMidiBgm = levelMidiCopy;
                        nd.cloudMidiTrackId = currentLevel.cloudMidiTrackId;
                        nd.cloudMidiTrackName = currentLevel.cloudMidiTrackName;
                        onApplyWorldMapJson?.(nextDraft, openWorldMode, {
                          islandId: isl?.id,
                          nodeId: nd.id,
                        });
                        if (!openWorldMode) {
                          notify(
                            currentLevel.cloudMidiTrackId
                              ? `Fase JSON "${currentLevel.name}" + MIDI Nuvem "${currentLevel.cloudMidiTrackName || currentLevel.cloudMidiTrackId}" vinculada em ${nd.code} (${nd.title})!`
                              : levelMidiCopy
                              ? `Fase JSON "${currentLevel.name}" + MIDI "${levelMidiCopy.name}" vinculada em ${nd.code} (${nd.title})!`
                              : `Fase JSON "${currentLevel.name}" vinculada em ${nd.code} (${nd.title}) no Modo World!`
                          );
                        }
                      }
                    };
                    bindCurrentStageToNode(false);
                  }}
                  title="Vincula esta fase JSON (incluindo sua música .MIDI) diretamente ao nó selecionado do Modo World"
                  className="px-2.5 py-1 rounded bg-fuchsia-700 hover:bg-fuchsia-600 text-white font-bold cursor-pointer"
                >
                  Vincular Fase JSON{currentLevel.customMidiBgm || currentLevel.cloudMidiTrackId ? ' (+MIDI)' : ''} ao Nó
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopMidiPreview();
                    const levelMidiCopy = currentLevel.customMidiBgm
                      ? {
                          ...currentLevel.customMidiBgm,
                          notes: currentLevel.customMidiBgm.notes.map(n => ({ ...n })),
                        }
                      : undefined;
                    const normLevelHex = normalizeHexLevelCode(currentLevel.hexId);
                    handleChangeWorldDraft(draft => {
                      const isl =
                        draft.islands.find(i => i.id === smb3AssignIslandId) || draft.islands[0];
                      const nd = isl?.nodes.find(n => n.id === smb3AssignNodeId) || isl?.nodes[0];
                      if (nd) {
                        nd.stageKey = `custom:${currentLevel.id}`;
                        if (normLevelHex) nd.hexId = normLevelHex;
                        nd.theme = currentLevel.theme;
                        nd.customMidiBgm = levelMidiCopy;
                        nd.cloudMidiTrackId = currentLevel.cloudMidiTrackId;
                        nd.cloudMidiTrackName = currentLevel.cloudMidiTrackName;
                      }
                    }, true);
                    const nextDraft = cloneWorldMapJson(worldDraft);
                    const isl =
                      nextDraft.islands.find(i => i.id === smb3AssignIslandId) ||
                      nextDraft.islands[0];
                    const nd = isl?.nodes.find(n => n.id === smb3AssignNodeId) || isl?.nodes[0];
                    if (nd) {
                      nd.stageKey = `custom:${currentLevel.id}`;
                      if (normLevelHex) nd.hexId = normLevelHex;
                      nd.theme = currentLevel.theme;
                      nd.customMidiBgm = levelMidiCopy;
                      nd.cloudMidiTrackId = currentLevel.cloudMidiTrackId;
                      nd.cloudMidiTrackName = currentLevel.cloudMidiTrackName;
                      onApplyWorldMapJson?.(nextDraft, true, {
                        islandId: isl?.id,
                        nodeId: nd.id,
                      });
                    }
                  }}
                  title="Vincula a fase JSON (+MIDI) ao nó e abre imediatamente o Modo World para executar"
                  className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer flex items-center gap-1"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Executar no Modo World</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const normHex =
                      normalizeHexLevelCode(smb3AssignHex) ||
                      normalizeHexLevelCode(currentLevel.hexId) ||
                      '0105';
                    const normLevelHex = normalizeHexLevelCode(currentLevel.hexId);
                    const sameHexMidi =
                      normLevelHex === normHex ? currentLevel.customMidiBgm : undefined;
                    handleChangeWorldDraft(draft => {
                      const isl =
                        draft.islands.find(i => i.id === smb3AssignIslandId) || draft.islands[0];
                      const nd = isl?.nodes.find(n => n.id === smb3AssignNodeId) || isl?.nodes[0];
                      if (nd) {
                        nd.stageKey = `hex:${normHex}`;
                        nd.hexId = normHex;
                        if (sameHexMidi) {
                          nd.customMidiBgm = {
                            ...sameHexMidi,
                            notes: sameHexMidi.notes.map(n => ({ ...n })),
                          };
                        }
                      }
                    }, true);
                    const nextDraft = cloneWorldMapJson(worldDraft);
                    const isl =
                      nextDraft.islands.find(i => i.id === smb3AssignIslandId) || nextDraft.islands[0];
                    const nd = isl?.nodes.find(n => n.id === smb3AssignNodeId) || isl?.nodes[0];
                    if (nd) {
                      nd.stageKey = `hex:${normHex}`;
                      nd.hexId = normHex;
                      if (sameHexMidi) {
                        nd.customMidiBgm = {
                          ...sameHexMidi,
                          notes: sameHexMidi.notes.map(n => ({ ...n })),
                        };
                      }
                      onApplyWorldMapJson?.(nextDraft, false, {
                        islandId: isl?.id,
                        nodeId: nd.id,
                      });
                      notify(`Hex ${normHex} inserido na fase ${nd.code} (${nd.title}) do Modo World!`);
                    }
                  }}
                  className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer"
                >
                  Inserir Fase Hex
                </button>
                {currentLevel.hexId && (
                  <button
                    type="button"
                    onClick={() => setSmb3AssignHex(normalizeHexLevelCode(currentLevel.hexId) || currentLevel.hexId || '0105')}
                    className="px-2 py-1 rounded bg-purple-950/90 hover:bg-purple-900 border border-purple-500/50 text-purple-200 cursor-pointer"
                  >
                    Usar Hex Atual ({currentLevel.hexId})
                  </button>
                )}
              </div>

            {/* R1.30.U7.1: World-Mode JSON Readiness Checklist (Lunar Magic -> World Mode) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-stone-800/80 text-[10px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`px-1.5 py-0.5 rounded font-bold border ${
                    worldReadiness.isReady
                      ? 'bg-emerald-950/90 border-emerald-500/60 text-emerald-200'
                      : 'bg-amber-950/90 border-amber-500/60 text-amber-200'
                  }`}
                >
                  {worldReadiness.isReady ? 'MODO WORLD: JSON PRONTO' : 'MODO WORLD: CHECKLIST'}
                </span>
                {[
                  { id: 'goal', ok: worldReadiness.hasGoal, label: 'Meta/Saída' },
                  { id: 'hex', ok: worldReadiness.hasHex, label: 'Hex' },
                  { id: 'biome', ok: worldReadiness.hasBiomeLabel, label: 'Bioma' },
                  { id: 'powerups', ok: worldReadiness.hasNoDisallowedPowerUps, label: 'Blocos [!]' },
                  { id: 'yoshi', ok: worldReadiness.hasNoCastleYoshi, label: 'Yoshi/Castelo' },
                ].map(chk => (
                  <span
                    key={chk.id}
                    className={`px-1.5 py-0.5 rounded border ${
                      chk.ok
                        ? 'bg-stone-900 border-emerald-700/50 text-emerald-300'
                        : 'bg-stone-900 border-amber-600/50 text-amber-300'
                    }`}
                  >
                    {chk.ok ? '✓' : '!'} {chk.label}
                  </span>
                ))}
                <span className="text-stone-400">
                  Largura: {currentLevel.width}/{EDITOR_MAX_LEVEL_WIDTH} cols ({Math.ceil(currentLevel.width / 16)} telas)
                </span>
              </div>
              <button
                type="button"
                onClick={handleExportWorldModeJson}
                className="px-2.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-bold cursor-pointer"
              >
                Exportar JSON p/ Modo World
              </button>
            </div>

            {/* R1.26.22M.0: Condições de Entrada na Fase e Efeitos Condicionais */}
            <div className="flex flex-col gap-2 pt-2 border-t border-stone-800/80">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-amber-300">
                  CONDIÇÕES DE ENTRADA DA FASE (R1.26.22M.0) — ({currentLevel.entryConditions?.length ?? 0} regra(s))
                </span>
                <div className="flex flex-wrap items-center gap-2 text-[10px] text-stone-300">
                  <span className="text-stone-400">Simular no Teste:</span>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={testEntryOnYoshi}
                      onChange={e => setTestEntryOnYoshi(e.target.checked)}
                      className="accent-emerald-400"
                    />
                    <span>Com Yoshi</span>
                  </label>
                  <select
                    value={testEntryPower}
                    onChange={e => setTestEntryPower(e.target.value as 'auto' | MarioPower)}
                    className="bg-stone-900 border border-stone-700 rounded px-1.5 py-0.5 text-amber-200"
                  >
                    <option value="auto">Power: Padrão</option>
                    <option value="small">Pequeno</option>
                    <option value="super">Super</option>
                    <option value="fire">Fogo</option>
                    <option value="tanooki">Tanooki</option>
                    <option value="cape">Capa</option>
                    {!safeMode && <option value="femboy">Femboy</option>}
                  </select>
                  <label className="flex items-center gap-1">
                    <span>Moedas:</span>
                    <input
                      type="number"
                      min={0}
                      max={99}
                      value={testEntryCoins}
                      onChange={e => setTestEntryCoins(Math.max(0, Math.min(99, Number(e.target.value) || 0)))}
                      className="w-12 bg-stone-900 border border-stone-700 rounded px-1 py-0.5 text-yellow-200 text-center"
                    />
                  </label>
                  <select
                    value={testEntryYellowSwitch}
                    onChange={e => setTestEntryYellowSwitch(e.target.value as 'auto' | 'on' | 'off')}
                    className="bg-stone-900 border border-stone-700 rounded px-1.5 py-0.5 text-yellow-200"
                  >
                    <option value="auto">[!] Amarelo: Atual</option>
                    <option value="off">[!] Amarelo: Desligado</option>
                    <option value="on">[!] Amarelo: Ligado</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1 text-stone-300">
                  <span className="text-stone-400">Se entrar:</span>
                  <select
                    value={entryCondKind}
                    onChange={e => setEntryCondKind(e.target.value as StageEntryConditionKind)}
                    className="bg-stone-900 border border-stone-700 rounded px-1.5 py-1 text-amber-200"
                  >
                    <option value="with_yoshi">Com Yoshi</option>
                    <option value="without_yoshi">Sem Yoshi</option>
                    <option value="power_is">Com Power-Up específico</option>
                    <option value="without_yellow_switch">Sem [!] Amarelo acionado</option>
                    <option value="with_yellow_switch">Com [!] Amarelo acionado</option>
                    <option value="without_switch_color">Sem botão [!] de cor</option>
                    <option value="with_switch_color">Com botão [!] de cor</option>
                    <option value="coins_at_least">Com moedas &gt;= X</option>
                    <option value="coins_at_most">Com moedas &lt;= X</option>
                  </select>
                </label>

                {entryCondKind === 'power_is' && (
                  <select
                    value={entryCondPower}
                    onChange={e => setEntryCondPower(e.target.value as MarioPower)}
                    className="bg-stone-900 border border-stone-700 rounded px-1.5 py-1 text-emerald-200"
                  >
                    <option value="small">Pequeno</option>
                    <option value="super">Super Cogumelo</option>
                    <option value="fire">Flor de Fogo</option>
                    <option value="tanooki">Folha Tanooki</option>
                    <option value="cape">Capa / Pena</option>
                    {!safeMode && <option value="femboy">Laço Femboy</option>}
                  </select>
                )}

                {(entryCondKind === 'without_switch_color' || entryCondKind === 'with_switch_color') && (
                  <select
                    value={entryCondSwitchColor}
                    onChange={e => setEntryCondSwitchColor(e.target.value as SmwSwitchColor)}
                    className="bg-stone-900 border border-stone-700 rounded px-1.5 py-1 text-yellow-200"
                  >
                    <option value="yellow">Amarelo</option>
                    <option value="green">Verde</option>
                    <option value="red">Vermelho</option>
                    <option value="pink">Rosa</option>
                    <option value="blue">Azul</option>
                  </select>
                )}

                {(entryCondKind === 'coins_at_least' || entryCondKind === 'coins_at_most') && (
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={entryCondCoins}
                    onChange={e => setEntryCondCoins(Math.max(0, Math.min(999, Number(e.target.value) || 0)))}
                    className="w-16 bg-stone-900 border border-stone-700 rounded px-1.5 py-1 text-yellow-200 text-center"
                  />
                )}

                <span className="text-stone-400">Efeitos:</span>
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      'no_coins',
                      'coins_to_blocks',
                      'no_powerups',
                      'blocks_to_coins',
                      'remove_yoshis',
                      'enemies_faster',
                      'low_gravity',
                      'time_halved',
                    ] as StageEntryEffectKind[]
                  ).map(eff => {
                    const active = entryCondEffects.includes(eff);
                    return (
                      <button
                        key={eff}
                        type="button"
                        onClick={() => {
                          setEntryCondEffects(prev =>
                            prev.includes(eff) ? prev.filter(x => x !== eff) : [...prev, eff]
                          );
                        }}
                        className={`px-1.5 py-0.5 rounded border text-[10px] cursor-pointer ${
                          active
                            ? 'bg-amber-600/90 border-amber-400 text-stone-950 font-bold'
                            : 'bg-stone-900 border-stone-700 text-stone-300 hover:border-stone-500'
                        }`}
                      >
                        {describeStageEntryEffect(eff)}
                      </button>
                    );
                  })}
                </div>

                {entryCondEffects.includes('coins_to_blocks') && (
                  <select
                    value={entryCondBlockType}
                    onChange={e =>
                      setEntryCondBlockType(e.target.value as 'brick' | 'hard_block' | 'turn_block')
                    }
                    className="bg-stone-900 border border-stone-700 rounded px-1.5 py-1 text-amber-200"
                  >
                    <option value="brick">Viram Tijolos</option>
                    <option value="turn_block">Viram Blocos Giratórios</option>
                    <option value="hard_block">Viram Blocos Duros</option>
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (entryCondEffects.length === 0) {
                      notifyError('Selecione pelo menos um efeito para a condição de entrada.');
                      return;
                    }
                    const newRule: StageEntryConditionRule = {
                      id: `cond-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                      condition: entryCondKind,
                      ...(entryCondKind === 'power_is' ? { power: entryCondPower } : {}),
                      ...(entryCondKind === 'without_switch_color' || entryCondKind === 'with_switch_color'
                        ? { switchColor: entryCondSwitchColor }
                        : {}),
                      ...(entryCondKind === 'coins_at_least' || entryCondKind === 'coins_at_most'
                        ? { coinThreshold: entryCondCoins }
                        : {}),
                      effects: [...entryCondEffects],
                      ...(entryCondEffects.includes('coins_to_blocks')
                        ? { blockTypeForCoins: entryCondBlockType }
                        : {}),
                    };
                    updateCurrentLevel(
                      draft => {
                        draft.entryConditions = [...(draft.entryConditions ?? []), newRule];
                        return draft;
                      },
                      { recordUndo: true }
                    );
                    notify('Regra de entrada adicionada à fase!');
                  }}
                  className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold cursor-pointer"
                >
                  + Adicionar Condição
                </button>
              </div>

              {currentLevel.entryConditions && currentLevel.entryConditions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {currentLevel.entryConditions.map(rule => (
                    <div
                      key={rule.id}
                      className="flex items-center gap-1.5 px-2 py-1 rounded bg-stone-900/95 border border-amber-500/40 text-[10px] text-amber-200"
                    >
                      <span>{describeStageEntryRule(rule)}</span>
                      <button
                        type="button"
                        title="Remover condição"
                        onClick={() =>
                          updateCurrentLevel(
                            draft => {
                              const nextRules = (draft.entryConditions ?? []).filter(r => r.id !== rule.id);
                              draft.entryConditions = nextRules.length > 0 ? nextRules : undefined;
                              return draft;
                            },
                            { recordUndo: true }
                          )
                        }
                        className="text-red-400 hover:text-red-300 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Lunar Magic Screen Exits & Warps Inspector Panel */}
        {showExitsPanel && (
          <div className="bg-stone-950/90 border border-purple-500/50 rounded-lg p-2.5 shrink-0 flex flex-col gap-2 text-xs font-mono">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-purple-400" />
                <span className="font-['Press_Start_2P',monospace] text-[10px] text-purple-300">
                  SAÍDAS DE TELA & WARPS HEX ({currentLevel.pipeWarps?.length ?? 0})
                </span>
              </div>
              <span className="text-[11px] text-stone-400">
                Canos ↓/→/← e Portas • Destino por HEX JSON (inválido redireciona para Overworld W-1 · 0105)
              </span>
            </div>

            {!currentLevel.pipeWarps || currentLevel.pipeWarps.length === 0 ? (
              <div className="text-[11px] text-stone-400 px-2 py-1.5 rounded bg-stone-900/70 border border-stone-800">
                Nenhuma saída configurada. Na aba <strong className="text-amber-300">Itens & Canos</strong>, use{' '}
                <strong className="text-purple-300">Cano Warp ↓</strong>, <strong className="text-purple-300">Cano Warp →/←</strong> ou{' '}
                <strong className="text-purple-300">Porta</strong>.
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto pr-1">
                {currentLevel.pipeWarps.map((pw, idx) => {
                  const srcTx = Math.floor(pw.from.x / 16);
                  const srcTy = Math.floor(pw.from.y / 16);
                  const destTx = Math.round(pw.toPos.x / 16);
                  const destTy = Math.round(pw.toPos.y / 16);
                  const kindLabel =
                    pw.type === 'door'
                      ? 'Porta ↑'
                      : pw.type === 'right'
                      ? 'Cano →'
                      : pw.type === 'left'
                      ? 'Cano ←'
                      : 'Cano ↓';
                  const effectiveHex =
                    pw.targetHex ?? (pw.toLevel.startsWith('hex:') ? pw.toLevel.slice(4) : '');
                  const hexLookup = effectiveHex ? inspectHexLevelTarget(effectiveHex) : null;
                  const selectVal = pw.targetHex ? `hex:${pw.targetHex}` : pw.toLevel;
                  const hasKnownSelectOption =
                    selectVal === currentLevel.id ||
                    customLevels.some(l => l.id === selectVal) ||
                    ['secret-vault', 'smw-wiki-1-secret', 'world-1-1', 'world-1-2', 'world-2-2', 'world-ghost', 'world-1-4'].includes(selectVal) ||
                    WORLD_STAGE_JSON_REGISTRY.some(e => e.key === selectVal) ||
                    HEX_LEVEL_LIST.some(h => `hex:${h.hexId}` === selectVal);

                  return (
                    <div
                      key={`${idx}-${pw.from.x}-${pw.from.y}`}
                      className="flex flex-wrap items-center gap-2 px-2 py-1.5 rounded bg-stone-900/90 border border-stone-700 text-[11px]"
                    >
                      <span className="px-1.5 py-0.5 rounded bg-purple-900/80 text-purple-200 font-bold">
                        #{idx + 1} {kindLabel}
                      </span>
                      <span className="text-stone-400">
                        Origem ({srcTx}, {srcTy}) • T{String(Math.floor(srcTx / 16)).padStart(2, '0')}
                      </span>

                      <label className="flex items-center gap-1 text-stone-300">
                        <span>Mapa:</span>
                        <select
                          value={hasKnownSelectOption ? selectVal : '__HEX__'}
                          onChange={e => {
                            const val = e.target.value;
                            updateCurrentLevel(
                              draft => {
                                const w = draft.pipeWarps?.[idx];
                                if (!w) return draft;
                                if (val === '__HEX__') {
                                  const keepHex = w.targetHex || '0105';
                                  w.targetHex = keepHex;
                                  w.toLevel = `hex:${keepHex}`;
                                } else if (val.startsWith('hex:')) {
                                  const hx = val.slice(4).toUpperCase();
                                  w.targetHex = hx;
                                  w.toLevel = `hex:${hx}`;
                                } else {
                                  w.toLevel = val;
                                  w.targetHex = undefined;
                                }
                                return draft;
                              },
                              { recordUndo: true }
                            );
                          }}
                          className="bg-stone-950 border border-stone-700 rounded px-1.5 py-0.5 text-purple-200 max-w-[175px]"
                        >
                          <option value="__HEX__">HEX Personalizado (JSON)</option>
                          <option value={currentLevel.id}>Esta mesma fase ({currentLevel.name})</option>
                          {customLevels
                            .filter(l => l.id !== currentLevel.id)
                            .map(l => (
                              <option key={l.id} value={l.id}>
                                {l.name}
                              </option>
                            ))}
                          <optgroup label="Lista Hexadecimal (JSON)">
                            {CORE_HEX_LEVELS.map(item => (
                              <option key={item.hexId} value={`hex:${item.hexId}`}>
                                [{item.hexId}] {item.label}
                              </option>
                            ))}
                          </optgroup>
                          {EXAMPLE_HEX_LEVELS.length > 0 && (
                            <optgroup label={`Mapas Exemplo Hex (${EXAMPLE_HEX_LEVELS.length} JSONs)`}>
                              {EXAMPLE_HEX_LEVELS.map(item => (
                                <option key={item.hexId} value={`hex:${item.hexId}`}>
                                  [{item.hexId}] {item.label}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {SECONDARY_HEX_LEVELS.length > 0 && (
                            <optgroup label={`Mapas Secundários Hex (${SECONDARY_HEX_LEVELS.length} JSONs)`}>
                              {SECONDARY_HEX_LEVELS.map(item => (
                                <option key={item.hexId} value={`hex:${item.hexId}`}>
                                  [{item.hexId}] {item.label}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          <optgroup label="Clássicos & Sub-Áreas">
                            <option value="secret-vault">Cofre Secreto</option>
                            <option value="smw-wiki-1-secret">Caverna da Chave (SMW)</option>
                            <option value="world-1-1">Mundo 1-1</option>
                            <option value="world-1-2">Mundo 1-2</option>
                            <option value="world-2-2">Mundo 2-2</option>
                            <option value="world-ghost">Mansão de Fantasmas</option>
                            <option value="world-1-4">Mundo 1-4</option>
                            {WORLD_STAGE_JSON_REGISTRY.map(entry => (
                              <option key={entry.key} value={entry.key}>
                                {entry.label}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </label>

                      {(currentLevel.secondaryEntrances?.length ?? 0) > 0 && (
                        <label className="flex items-center gap-1 text-cyan-300">
                          <span>Entr. Sec.:</span>
                          <select
                            value=""
                            onChange={e => {
                              const seId = Number(e.target.value);
                              if (!seId) return;
                              const se = (currentLevel.secondaryEntrances || []).find(item => item.id === seId);
                              if (!se) return;
                              updateCurrentLevel(
                                draft => {
                                  const w = draft.pipeWarps?.[idx];
                                  if (!w) return draft;
                                  w.toLevel = draft.id;
                                  w.targetHex = undefined;
                                  w.toPos = { x: se.x, y: se.y };
                                  w.entryMode = se.entryMode;
                                  w.destPipeDir = se.entryMode === 'pipe' ? se.pipeDir || 'up' : undefined;
                                  return draft;
                                },
                                { recordUndo: true }
                              );
                              notify(
                                `Warp #${idx + 1} vinculado à Entrada Secundária #${String(se.id).padStart(2, '0')} (${se.name})!`
                              );
                            }}
                            className="bg-stone-950 border border-cyan-500/50 rounded px-1 py-0.5 text-cyan-200 max-w-[140px]"
                          >
                            <option value="">Vincular E#...</option>
                            {(currentLevel.secondaryEntrances || []).map(se => (
                              <option key={se.id} value={se.id}>
                                #{String(se.id).padStart(2, '0')} · {se.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}

                      <label className="flex items-center gap-1 text-stone-300">
                        <span className="text-purple-300">HEX:</span>
                        <input
                          type="text"
                          maxLength={6}
                          value={effectiveHex}
                          placeholder="00D0"
                          onChange={e => {
                            const nextHex = e.target.value.toUpperCase();
                            updateCurrentLevel(
                              draft => {
                                const w = draft.pipeWarps?.[idx];
                                if (!w) return draft;
                                if (nextHex.trim()) {
                                  w.targetHex = nextHex.trim();
                                  w.toLevel = `hex:${nextHex.trim()}`;
                                } else {
                                  w.targetHex = undefined;
                                  if (w.toLevel.startsWith('hex:')) {
                                    w.toLevel = draft.id;
                                  }
                                }
                                return draft;
                              },
                              { recordUndo: true }
                            );
                          }}
                          className="w-14 bg-stone-950 border border-purple-500/50 rounded px-1 py-0.5 text-amber-200 uppercase"
                        />
                      </label>

                      <label className="flex items-center gap-1 text-stone-300">
                        <span>Entrada:</span>
                        <select
                          value={
                            pw.entryMode === 'normal'
                              ? 'normal'
                              : pw.entryMode === 'pipe'
                              ? `pipe:${pw.destPipeDir || 'up'}`
                              : 'auto'
                          }
                          onChange={e => {
                            const val = e.target.value;
                            updateCurrentLevel(
                              draft => {
                                const w = draft.pipeWarps?.[idx];
                                if (!w) return draft;
                                if (val === 'auto') {
                                  w.entryMode = undefined;
                                  w.destPipeDir = undefined;
                                } else if (val === 'normal') {
                                  w.entryMode = 'normal';
                                  w.destPipeDir = undefined;
                                } else {
                                  w.entryMode = 'pipe';
                                  w.destPipeDir = val.slice(5) as 'up' | 'down' | 'left' | 'right';
                                }
                                return draft;
                              },
                              { recordUndo: true }
                            );
                          }}
                          className="bg-stone-950 border border-stone-700 rounded px-1 py-0.5 text-emerald-200"
                        >
                          <option value="auto">Automática</option>
                          <option value="normal">Normal (Pouso)</option>
                          <option value="pipe:up">Cano Vertical ↑</option>
                          <option value="pipe:down">Cano Vertical ↓</option>
                          <option value="pipe:right">Cano Lateral →</option>
                          <option value="pipe:left">Cano Lateral ←</option>
                        </select>
                      </label>

                      <label className="flex items-center gap-1 text-stone-300">
                        <span>Hex X:</span>
                        <input
                          type="text"
                          maxLength={4}
                          value={formatHexCoord(destTx)}
                          onChange={e => {
                            const parsed = parseHexCoord(e.target.value, EDITOR_MAX_LEVEL_WIDTH);
                            if (parsed === null) return;
                            updateCurrentLevel(
                              draft => {
                                const w = draft.pipeWarps?.[idx];
                                if (w) w.toPos.x = parsed * 16;
                                return draft;
                              },
                              { recordUndo: true }
                            );
                          }}
                          title={`Tile X = ${destTx} (0x${formatHexCoord(destTx)})`}
                          className="w-10 bg-stone-950 border border-stone-700 rounded px-1 py-0.5 text-amber-200 uppercase text-center"
                        />
                      </label>
                      <label className="flex items-center gap-1 text-stone-300">
                        <span>Hex Y:</span>
                        <input
                          type="text"
                          maxLength={3}
                          value={formatHexCoord(destTy)}
                          onChange={e => {
                            const parsed = parseHexCoord(e.target.value, 14);
                            if (parsed === null) return;
                            updateCurrentLevel(
                              draft => {
                                const w = draft.pipeWarps?.[idx];
                                if (w) w.toPos.y = parsed * 16;
                                return draft;
                              },
                              { recordUndo: true }
                            );
                          }}
                          title={`Tile Y = ${destTy} (0x${formatHexCoord(destTy)})`}
                          className="w-10 bg-stone-950 border border-stone-700 rounded px-1 py-0.5 text-amber-200 uppercase text-center"
                        />
                      </label>

                      {hexLookup && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] ${
                            hexLookup.valid
                              ? 'bg-emerald-950/80 border border-emerald-500/40 text-emerald-300'
                              : 'bg-amber-950/90 border border-amber-500/50 text-amber-300'
                          }`}
                        >
                          {hexLookup.valid
                            ? `JSON: ${hexLookup.sourceFile}`
                            : 'Hex inválido → Overworld W-1 (0105)'}
                        </span>
                      )}

                      <div className="flex items-center gap-1 ml-auto">
                        <button
                          type="button"
                          onClick={() => {
                            const scrollEl = scrollContainerRef.current;
                            if (!scrollEl) return;
                            scrollEl.scrollTo({
                              left: Math.max(0, srcTx * cellSize - scrollEl.clientWidth / 2),
                              behavior: 'smooth',
                            });
                          }}
                          className="px-2 py-0.5 rounded bg-sky-950 hover:bg-sky-900 border border-sky-500/60 text-sky-200 cursor-pointer"
                        >
                          Ir
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateCurrentLevel(
                              draft => {
                                if (draft.pipeWarps) {
                                  draft.pipeWarps = draft.pipeWarps.filter((_, i) => i !== idx);
                                }
                                return draft;
                              },
                              { recordUndo: true }
                            )
                          }
                          className="px-2 py-0.5 rounded bg-red-950 hover:bg-red-900 border border-red-500/60 text-red-200 cursor-pointer"
                        >
                          Remover
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Lunar Magic Secondary Entrances (#01..#32) */}
            <div className="pt-2 mt-1 border-t border-stone-800/90 flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-cyan-300 font-bold text-[11px]">
                  <Compass className="w-3.5 h-3.5" />
                  <span>ENTRADAS SECUNDÁRIAS ({currentLevel.secondaryEntrances?.length ?? 0}/{EDITOR_MAX_SECONDARY_ENTRANCES})</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('special');
                    setSelectedBrushId('secondary_entrance');
                    notify('Clique no mapa para posicionar uma Entrada Secundária (#01..#32).');
                  }}
                  className="px-2 py-0.5 rounded bg-cyan-950 hover:bg-cyan-900 border border-cyan-500/60 text-cyan-200 text-[10px] cursor-pointer"
                >
                  + Posicionar Entrada Sec. no Mapa
                </button>
              </div>
              {!currentLevel.secondaryEntrances || currentLevel.secondaryEntrances.length === 0 ? (
                <div className="text-[11px] text-stone-400 px-2 py-1 rounded bg-stone-900/70 border border-stone-800">
                  Nenhuma Entrada Secundária cadastrada. Use a ferramenta <strong className="text-cyan-300">Entrada Secundária (#01..#32)</strong> na aba Meta & Ferramentas.
                </div>
              ) : (
                <div className="flex flex-col gap-1 max-h-32 overflow-y-auto pr-1">
                  {currentLevel.secondaryEntrances.map((se: SecondaryEntrance) => {
                    const seTx = Math.floor(se.x / 16);
                    const seTy = Math.floor(se.y / 16);
                    return (
                      <div
                        key={`se-${se.id}`}
                        className="flex flex-wrap items-center gap-2 px-2 py-1 rounded bg-stone-900/90 border border-cyan-900/60 text-[11px]"
                      >
                        <span className="px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-200 font-bold">
                          E{String(se.id).padStart(2, '0')}
                        </span>
                        <input
                          type="text"
                          maxLength={32}
                          value={se.name}
                          onChange={e => {
                            const nextName = e.target.value.slice(0, 32);
                            updateCurrentLevel(
                              draft => {
                                const target = (draft.secondaryEntrances || []).find(x => x.id === se.id);
                                if (target) target.name = nextName || `Entrada ${String(se.id).padStart(2, '0')}`;
                                return draft;
                              },
                              { recordUndo: true }
                            );
                          }}
                          className="w-32 bg-stone-950 border border-stone-700 rounded px-1.5 py-0.5 text-cyan-100"
                        />
                        <span className="text-stone-400">
                          ({seTx}, {seTy}) · T{String(Math.floor(seTx / 16)).padStart(2, '0')}
                        </span>
                        <select
                          value={se.entryMode === 'pipe' ? `pipe:${se.pipeDir || 'up'}` : 'normal'}
                          onChange={e => {
                            const val = e.target.value;
                            updateCurrentLevel(
                              draft => {
                                const target = (draft.secondaryEntrances || []).find(x => x.id === se.id);
                                if (!target) return draft;
                                if (val === 'normal') {
                                  target.entryMode = 'normal';
                                  target.pipeDir = undefined;
                                } else {
                                  target.entryMode = 'pipe';
                                  target.pipeDir = val.slice(5) as 'up' | 'down' | 'left' | 'right';
                                }
                                return draft;
                              },
                              { recordUndo: true }
                            );
                          }}
                          className="bg-stone-950 border border-stone-700 rounded px-1.5 py-0.5 text-emerald-200"
                        >
                          <option value="normal">Normal</option>
                          <option value="pipe:up">Cano ↑</option>
                          <option value="pipe:down">Cano ↓</option>
                          <option value="pipe:right">Cano →</option>
                          <option value="pipe:left">Cano ←</option>
                        </select>
                        <div className="flex items-center gap-1 ml-auto">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveScreenIdx(Math.floor(seTx / 16));
                              const scrollEl = scrollContainerRef.current;
                              if (scrollEl) {
                                scrollEl.scrollTo({
                                  left: Math.max(0, seTx * cellSize - scrollEl.clientWidth / 2),
                                  behavior: 'smooth',
                                });
                              }
                            }}
                            className="px-2 py-0.5 rounded bg-sky-950 hover:bg-sky-900 border border-sky-500/60 text-sky-200 cursor-pointer"
                          >
                            Ir
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateCurrentLevel(
                                draft => {
                                  if (draft.secondaryEntrances) {
                                    const next = draft.secondaryEntrances.filter(x => x.id !== se.id);
                                    draft.secondaryEntrances = next.length > 0 ? next : undefined;
                                  }
                                  return draft;
                                },
                                { recordUndo: true }
                              )
                            }
                            className="px-2 py-0.5 rounded bg-red-950 hover:bg-red-900 border border-red-500/60 text-red-200 cursor-pointer"
                          >
                            Remover
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Lunar Magic Sprites, Enemies & Moving Platforms List Manager */}
        {showSpritesPanel && (
          <div className="bg-stone-950/90 border border-emerald-500/50 rounded-lg p-2.5 shrink-0 flex flex-col gap-2 text-xs font-mono">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <List className="w-4 h-4 text-emerald-400" />
                <span className="font-['Press_Start_2P',monospace] text-[10px] text-emerald-300">
                  LISTA DE SPRITES & OBJETOS ({currentLevel.enemies.length} INIMIGOS • {currentLevel.floatingPlatforms?.length ?? 0} PLAT.)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {currentLevel.enemies.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      updateCurrentLevel(
                        draft => {
                          draft.enemies = draft.enemies.map(en => ({
                            ...en,
                            facing: en.facing === 'right' ? 'left' : 'right',
                          }));
                          return draft;
                        },
                        { recordUndo: true }
                      );
                      notify('Direção inicial de todos os inimigos invertida!');
                    }}
                    className="px-2 py-0.5 rounded bg-sky-950 hover:bg-sky-900 border border-sky-500/50 text-sky-200 cursor-pointer"
                  >
                    Inverter Direção Todos (◀/▶)
                  </button>
                )}
                <span className="text-[10px] text-stone-400">
                  Yoshis: {currentLevel.yoshis?.length ?? 0} • Moedas W: {currentLevel.wCoins?.length ?? 0} • Checkpoints: {currentLevel.checkpoints?.length ?? 0}
                </span>
              </div>
            </div>

            {currentLevel.enemies.length === 0 && (currentLevel.floatingPlatforms?.length ?? 0) === 0 ? (
              <div className="text-[11px] text-stone-400 px-2 py-1.5 rounded bg-stone-900/70 border border-stone-800">
                Nenhum inimigo ou plataforma flutuante colocada ainda.
              </div>
            ) : (
              <div className="flex flex-col gap-1 max-h-40 overflow-y-auto pr-1">
                {currentLevel.enemies.map((en, idx) => {
                  const tx = Math.floor(en.x / 16);
                  const ty = Math.floor(en.y / 16);
                  const scr = Math.floor(tx / 16);
                  return (
                    <div
                      key={`spr-en-${idx}`}
                      className="flex flex-wrap items-center gap-2 px-2 py-1 rounded bg-stone-900/90 border border-stone-800 text-[11px]"
                    >
                      <span className="px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 font-bold">
                        T{String(scr).padStart(2, '0')}
                      </span>
                      <span className="text-amber-200 font-bold">{en.type}</span>
                      <span className="text-stone-400">
                        ({tx}, {ty}) • Hex ({formatHexCoord(tx)}, {formatHexCoord(ty)})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrentLevel(
                            draft => {
                              const item = draft.enemies[idx];
                              if (item) {
                                item.facing = item.facing === 'right' ? 'left' : 'right';
                              }
                              return draft;
                            },
                            { recordUndo: true }
                          )
                        }
                        className="px-1.5 py-0.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-sky-200 cursor-pointer"
                      >
                        {en.facing === 'right' ? '▶ Dir.' : '◀ Esq.'}
                      </button>
                      <div className="flex items-center gap-1 ml-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTileCoord({ tx, ty });
                            setActiveScreenIdx(scr);
                            const scrollEl = scrollContainerRef.current;
                            if (scrollEl) {
                              scrollEl.scrollTo({
                                left: Math.max(0, tx * cellSize - scrollEl.clientWidth / 2),
                                behavior: 'smooth',
                              });
                            }
                          }}
                          className="px-2 py-0.5 rounded bg-sky-950 hover:bg-sky-900 border border-sky-500/60 text-sky-200 cursor-pointer"
                        >
                          Ir
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateCurrentLevel(
                              draft => {
                                draft.enemies = draft.enemies.filter((_, i) => i !== idx);
                                return draft;
                              },
                              { recordUndo: true }
                            )
                          }
                          className="px-2 py-0.5 rounded bg-red-950 hover:bg-red-900 border border-red-500/60 text-red-200 cursor-pointer"
                        >
                          Remover
                        </button>
                      </div>
                    </div>
                  );
                })}
                {(currentLevel.floatingPlatforms ?? []).map((fp, idx) => {
                  const tx = Math.floor(fp.x / 16);
                  const ty = Math.floor(fp.y / 16);
                  const scr = Math.floor(tx / 16);
                  return (
                    <div
                      key={`spr-fp-${idx}`}
                      className="flex flex-wrap items-center gap-2 px-2 py-1 rounded bg-stone-900/90 border border-purple-900/50 text-[11px]"
                    >
                      <span className="px-1.5 py-0.5 rounded bg-purple-950 text-purple-300 font-bold">
                        PLAT T{String(scr).padStart(2, '0')}
                      </span>
                      <span className="text-purple-200 font-bold">
                        {fp.axis === 'horizontal' ? '↔ Horiz.' : fp.axis === 'vertical' ? '↕ Vert.' : '~ Oscil.'}
                      </span>
                      <span className="text-stone-400">
                        ({tx}, {ty}) • L:{fp.width}px • Alcance:{fp.range}
                      </span>
                      <div className="flex items-center gap-1 ml-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedTileCoord({ tx, ty });
                            setActiveScreenIdx(scr);
                            const scrollEl = scrollContainerRef.current;
                            if (scrollEl) {
                              scrollEl.scrollTo({
                                left: Math.max(0, tx * cellSize - scrollEl.clientWidth / 2),
                                behavior: 'smooth',
                              });
                            }
                          }}
                          className="px-2 py-0.5 rounded bg-sky-950 hover:bg-sky-900 border border-sky-500/60 text-sky-200 cursor-pointer"
                        >
                          Inspecionar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateCurrentLevel(
                              draft => {
                                if (draft.floatingPlatforms) {
                                  const next = draft.floatingPlatforms.filter((_, i) => i !== idx);
                                  draft.floatingPlatforms = next.length > 0 ? next : undefined;
                                }
                                return draft;
                              },
                              { recordUndo: true }
                            )
                          }
                          className="px-2 py-0.5 rounded bg-red-950 hover:bg-red-900 border border-red-500/60 text-red-200 cursor-pointer"
                        >
                          Remover
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Lunar Magic Playability Validator Panel */}
        {showValidatorPanel && (
          <div className="bg-stone-950/92 border border-emerald-500/50 rounded-lg p-2.5 shrink-0 flex flex-col gap-2 text-xs font-mono">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2
                  className={`w-4 h-4 ${
                    validationErrorCount > 0
                      ? 'text-red-400'
                      : validationIssues.length > 0
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                />
                <span className="font-['Press_Start_2P',monospace] text-[10px] text-emerald-300">
                  VALIDADOR DE JOGABILIDADE (LUNAR MAGIC)
                </span>
              </div>
              <span
                className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                  validationErrorCount > 0
                    ? 'bg-red-950 border-red-500/60 text-red-200'
                    : validationIssues.length > 0
                    ? 'bg-amber-950 border-amber-500/60 text-amber-200'
                    : 'bg-emerald-950 border-emerald-500/60 text-emerald-200'
                }`}
              >
                {validationIssues.length === 0
                  ? 'FASE PRONTA · 0 PROBLEMAS'
                  : `${validationErrorCount} ERRO(S) · ${validationIssues.length - validationErrorCount} AVISO(S)`}
              </span>
            </div>

            {validationIssues.length === 0 ? (
              <div className="px-2.5 py-2 rounded bg-emerald-950/35 border border-emerald-500/30 text-emerald-200 text-[11px]">
                Todas as verificações essenciais passaram: entrada do Mário segura, meta de saída configurada, pares Chave/Fechadura e destinos Warp válidos.
              </div>
            ) : (
              <div className="max-h-36 overflow-y-auto flex flex-col gap-1 pr-1">
                {validationIssues.map((issue, idx) => (
                  <div
                    key={`${issue.code}-${issue.tx ?? 'x'}-${issue.ty ?? 'y'}-${idx}`}
                    className={`flex items-center justify-between gap-2 px-2 py-1 rounded border text-[11px] ${
                      issue.severity === 'error'
                        ? 'bg-red-950/45 border-red-500/45 text-red-200'
                        : 'bg-amber-950/35 border-amber-500/45 text-amber-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                          issue.severity === 'error'
                            ? 'bg-red-600 text-white'
                            : 'bg-amber-500 text-stone-950'
                        }`}
                      >
                        {issue.severity === 'error' ? 'ERRO' : 'AVISO'}
                      </span>
                      <span className="truncate">{issue.message}</span>
                    </div>
                    {issue.tx !== undefined && (
                      <button
                        type="button"
                        onClick={() => {
                          const tx = Math.max(0, Math.min(currentLevel.width - 1, issue.tx!));
                          const ty = Math.max(0, Math.min(currentLevel.height - 1, issue.ty ?? 8));
                          setActiveScreenIdx(Math.floor(tx / 16));
                          setSelectedTileCoord({ tx, ty });
                          const scrollEl = scrollContainerRef.current;
                          if (scrollEl) {
                            scrollEl.scrollTo({
                              left: Math.max(0, tx * cellSize - scrollEl.clientWidth / 2),
                              behavior: 'smooth',
                            });
                          }
                        }}
                        className="px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-sky-200 text-[10px] shrink-0 cursor-pointer"
                      >
                        Ir ({formatHexCoord(issue.tx)},{formatHexCoord(issue.ty ?? 0)})
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Lunar Magic Level Statistics & Entity Budget Panel */}
        {showStatsPanel && (() => {
          const stats = computeLevelStatistics(currentLevel);
          const budgets = [
            { label: 'Inimigos', count: stats.enemiesCount, max: EDITOR_MAX_ENEMIES, color: 'bg-rose-500' },
            { label: 'Moedas', count: stats.coinsCount, max: EDITOR_MAX_COINS, color: 'bg-amber-400' },
            { label: 'Plataformas', count: stats.floatingPlatformsCount, max: EDITOR_MAX_FLOATING_PLATFORMS, color: 'bg-purple-400' },
            { label: 'Carregáveis', count: stats.carryablesCount, max: EDITOR_MAX_CARRYABLES, color: 'bg-cyan-400' },
            { label: 'Fechaduras', count: stats.keyholesCount, max: EDITOR_MAX_KEYHOLES, color: 'bg-yellow-400' },
            { label: 'Yoshis', count: stats.yoshisCount, max: EDITOR_MAX_YOSHIS, color: 'bg-emerald-400' },
            { label: 'Entr. Sec.', count: stats.secondaryEntrancesCount, max: EDITOR_MAX_SECONDARY_ENTRANCES, color: 'bg-sky-400' },
          ];
          return (
            <div className="bg-stone-950/90 border border-cyan-500/50 rounded-lg p-2.5 shrink-0 flex flex-col gap-2 text-xs font-mono">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-cyan-400" />
                  <span className="font-['Press_Start_2P',monospace] text-[10px] text-cyan-300">
                    ESTATÍSTICAS & ORÇAMENTO (LUNAR MAGIC)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className={`px-2 py-0.5 rounded border ${stats.hasGoal ? 'bg-emerald-950/90 border-emerald-500/60 text-emerald-200' : 'bg-red-950/90 border-red-500/60 text-red-200'}`}>
                    {stats.hasGoal ? 'Meta: OK' : 'Sem Meta'}
                  </span>
                  {stats.brokenWarpsCount > 0 && (
                    <span className="px-2 py-0.5 rounded bg-amber-950 border border-amber-500/60 text-amber-200">
                      {stats.brokenWarpsCount} Warp(s) c/ Hex inválido
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const sx = Math.floor(currentLevel.marioStart.x / 16);
                      setActiveScreenIdx(Math.floor(sx / 16));
                      scrollContainerRef.current?.scrollTo({
                        left: Math.max(0, sx * cellSize - scrollContainerRef.current.clientWidth / 2),
                        behavior: 'smooth',
                      });
                    }}
                    className="px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-emerald-200 cursor-pointer"
                  >
                    Ir p/ Início
                  </button>
                  {stats.hasGoal && (
                    <button
                      type="button"
                      onClick={() => {
                        const gx = Math.floor(currentLevel.flagX / 16);
                        setActiveScreenIdx(Math.min(stats.totalScreens - 1, Math.floor(gx / 16)));
                        scrollContainerRef.current?.scrollTo({
                          left: Math.max(0, gx * cellSize - scrollContainerRef.current.clientWidth / 2),
                          behavior: 'smooth',
                        });
                      }}
                      className="px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-amber-200 cursor-pointer"
                    >
                      Ir p/ Meta
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {budgets.map(b => {
                  const pct = Math.min(100, Math.round((b.count / Math.max(1, b.max)) * 100));
                  return (
                    <div key={b.label} className="px-2 py-1 rounded bg-stone-900/90 border border-stone-800 flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-stone-400">{b.label}</span>
                        <span className="text-stone-200 font-bold">{b.count}/{b.max}</span>
                      </div>
                      <div className="w-full h-1.5 bg-stone-800 rounded overflow-hidden">
                        <div className={`h-full ${b.color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-300 pt-1 border-t border-stone-800/80">
                <span>Dimensão: <strong className="text-cyan-200">{stats.width}×{stats.height}</strong> ({stats.totalScreens} telas)</span>
                <span>Blocos totais: <strong className="text-amber-200">{stats.totalTiles}</strong></span>
                <span>Sólidos: <strong className="text-stone-100">{stats.solidTiles}</strong></span>
                <span>Blocos ?: <strong className="text-yellow-300">{stats.questionTiles}</strong></span>
                <span>Tijolos/Giratórios: <strong className="text-orange-300">{stats.brickTiles}</strong></span>
                <span>Canos: <strong className="text-emerald-300">{stats.pipeTiles}</strong></span>
                <span>Switch/[!]: <strong className="text-pink-300">{stats.exclamTiles}</strong></span>
                <span>Perigos (Lava): <strong className="text-red-300">{stats.hazardTiles}</strong></span>
                <span>Warps: <strong className="text-purple-300">{stats.pipeWarpsCount}</strong></span>
                <span>Checkpoints: <strong className="text-sky-300">{stats.checkpointsCount}</strong></span>
              </div>
            </div>
          );
        })()}

        {/* Lunar Magic Per-Screen Hex Table & Raw JSON Inspector */}
        {showJsonHexPanel && (() => {
          const stats = computeLevelStatistics(currentLevel);
          return (
            <div className="bg-stone-950/90 border border-indigo-500/50 rounded-lg p-2.5 shrink-0 flex flex-col gap-2 text-xs font-mono">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Code2 className="w-4 h-4 text-indigo-400" />
                  <span className="font-['Press_Start_2P',monospace] text-[10px] text-indigo-300">
                    INSPETOR POR TELA (HEX) & JSON BRUTO
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRawJsonDraft(serializeLevelToFileJson(currentLevel));
                      notify('JSON sincronizado com o estado atual do mapa!');
                    }}
                    className="px-2 py-0.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 cursor-pointer"
                  >
                    Sincronizar do Mapa
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const json = rawJsonDraft || serializeLevelToFileJson(currentLevel);
                      if (navigator.clipboard?.writeText) {
                        void navigator.clipboard.writeText(json).then(
                          () => notify('JSON da fase copiado para a área de transferência!'),
                          () => notifyError('Não foi possível acessar a área de transferência.')
                        );
                      } else {
                        notifyError('Área de transferência indisponível neste navegador.');
                      }
                    }}
                    className="px-2 py-0.5 rounded bg-sky-950 hover:bg-sky-900 border border-sky-500/60 text-sky-200 cursor-pointer"
                  >
                    Copiar JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        const parsed = parseImportedLevelFile(rawJsonDraft);
                        updateCurrentLevel(
                          () => {
                            return { ...parsed, id: currentLevel.id };
                          },
                          { recordUndo: true }
                        );
                        notify('JSON aplicado diretamente no mapa do editor!');
                      } catch (err) {
                        notifyError(err instanceof Error ? err.message : 'JSON inválido para fase.');
                      }
                    }}
                    className="px-2 py-0.5 rounded bg-emerald-950 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-200 cursor-pointer"
                  >
                    Aplicar JSON no Editor
                  </button>
                </div>
              </div>

              <div className="max-h-28 overflow-y-auto rounded border border-stone-800 bg-stone-900/70">
                <table className="w-full text-left text-[10px]">
                  <thead className="bg-stone-900 text-stone-400 sticky top-0">
                    <tr>
                      <th className="px-2 py-1">Tela</th>
                      <th className="px-2 py-1">Intervalo X (Hex)</th>
                      <th className="px-2 py-1">Blocos</th>
                      <th className="px-2 py-1">Inimigos</th>
                      <th className="px-2 py-1">Moedas</th>
                      <th className="px-2 py-1">Warps</th>
                      <th className="px-2 py-1">Entr.Sec.</th>
                      <th className="px-2 py-1 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.screens.map(scr => (
                      <tr key={scr.screenIndex} className="border-t border-stone-800/80 hover:bg-stone-800/50">
                        <td className="px-2 py-0.5 font-bold text-indigo-300">{scr.code}</td>
                        <td className="px-2 py-0.5 text-stone-400">
                          {scr.startTx}..{scr.endTx - 1} [0x{formatHexCoord(scr.startTx)}..0x{formatHexCoord(scr.endTx - 1)}]
                        </td>
                        <td className="px-2 py-0.5 text-amber-200">{scr.blocks}</td>
                        <td className="px-2 py-0.5 text-rose-300">{scr.enemies}</td>
                        <td className="px-2 py-0.5 text-yellow-300">{scr.coins}</td>
                        <td className="px-2 py-0.5 text-purple-300">{scr.warps}</td>
                        <td className="px-2 py-0.5 text-cyan-300">{scr.entrances}</td>
                        <td className="px-2 py-0.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveScreenIdx(scr.screenIndex);
                              scrollContainerRef.current?.scrollTo({
                                left: Math.max(0, scr.startTx * cellSize),
                                behavior: 'smooth',
                              });
                            }}
                            className="px-1.5 py-0.5 rounded bg-sky-950 hover:bg-sky-900 border border-sky-500/50 text-sky-200 cursor-pointer"
                          >
                            Ir
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <textarea
                value={rawJsonDraft}
                onChange={e => setRawJsonDraft(e.target.value)}
                rows={4}
                spellCheck={false}
                className="w-full bg-stone-900 border border-stone-700 rounded p-2 text-[10px] text-indigo-100 font-mono focus:outline-none focus:border-indigo-400"
              />
            </div>
          );
        })()}

        {/* Custom Multi-Map Campaign Builder Panel (R1.16.1B0.4) */}
        {showCampaignPanel && (
          <div className="bg-stone-950/90 border border-amber-500/50 rounded-lg p-2.5 shrink-0 flex flex-col gap-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-amber-400" />
                <span className="font-['Press_Start_2P',monospace] text-[10px] text-amber-300">
                  CAMPANHA PERSONALIZADA ({campaignLevels.length} {campaignLevels.length === 1 ? 'FASE' : 'FASES'})
                </span>
                <span className="hidden md:inline text-[11px] font-mono text-stone-400">
                  • Ao passar de cada mapa, avança para o próximo na sequência abaixo
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                <button
                  type="button"
                  onClick={handleAddCurrentToCampaign}
                  className="px-2.5 py-1 rounded bg-emerald-950/90 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-200 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Fase Atual</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddAllToCampaign}
                  className="px-2.5 py-1 rounded bg-sky-950/90 hover:bg-sky-900 border border-sky-500/60 text-sky-200 cursor-pointer"
                >
                  Add Todas ({customLevels.length})
                </button>
                {campaignLevels.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setEffectiveCampaignIds([])}
                    className="px-2 py-1 rounded bg-stone-800 hover:bg-red-950 border border-stone-700 hover:border-red-600 text-stone-300 hover:text-red-200 cursor-pointer"
                  >
                    Limpar
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRequestPlayCampaign}
                  disabled={campaignLevels.length === 0}
                  className="px-3 py-1 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-stone-950 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-stone-950" />
                  <span>Iniciar ({campaignLevels.length})</span>
                </button>
              </div>
            </div>

            {campaignLevels.length === 0 ? (
              <div className="text-[11px] font-mono text-stone-400 px-2 py-1.5 rounded bg-stone-900/70 border border-stone-800">
                Nenhuma fase adicionada ainda. Clique em <strong className="text-emerald-300">+ Add Fase Atual</strong> ou{' '}
                <strong className="text-sky-300">Add Todas</strong> para montar a sequência da sua campanha.
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 max-h-24 overflow-y-auto">
                {campaignLevels.map((lvl, idx) => (
                  <div
                    key={`${lvl.id}-${idx}`}
                    className={`flex items-center gap-1 px-2 py-1 rounded-md border font-mono text-[11px] ${
                      lvl.id === currentLevel.id
                        ? 'bg-amber-500/15 border-amber-400 text-amber-200'
                        : 'bg-stone-900 border-stone-700 text-stone-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onUpdateCustomLevels(customLevels, lvl.id)}
                      title="Selecionar fase no editor"
                      className="flex items-center gap-1 cursor-pointer hover:underline"
                    >
                      <span className="px-1 rounded bg-amber-500 text-stone-950 font-bold text-[10px]">
                        {idx + 1}
                      </span>
                      <span className="font-bold">{lvl.name}</span>
                    </button>
                    {!hasValidStageGoal(lvl) && (
                      <span title="Fase sem final (Poste ou Machado)">
                        <AlertTriangle className="w-3 h-3 text-amber-400" />
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleMoveCampaignStage(idx, -1)}
                      disabled={idx === 0}
                      title="Mover para antes"
                      className="p-0.5 rounded hover:bg-stone-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveCampaignStage(idx, 1)}
                      disabled={idx === campaignLevels.length - 1}
                      title="Mover para depois"
                      className="p-0.5 rounded hover:bg-stone-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveCampaignStage(idx)}
                      title="Remover da campanha"
                      className="p-0.5 rounded hover:bg-red-950 text-red-400 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tool Tabs & Quick Actions */}
        <div className="flex flex-wrap items-center justify-between gap-1 shrink-0">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setShowPaletteRail(v => !v)}
              title={showPaletteRail ? 'Ocultar painel de paleta para ampliar tela' : 'Mostrar painel de paleta'}
              className={`p-1 rounded border text-[10px] cursor-pointer transition ${
                showPaletteRail
                  ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                  : 'bg-stone-800 border-stone-700 text-stone-300 hover:bg-stone-700'
              }`}
            >
              {showPaletteRail ? <PanelLeftClose className="w-3.5 h-3.5" /> : <PanelLeftOpen className="w-3.5 h-3.5" />}
            </button>
            {(
              [
                { id: 'blocks', label: 'Blocos & Terreno', icon: Layers },
                { id: 'items', label: 'Itens & Canos', icon: Sparkles },
                { id: 'enemies', label: 'Inimigos', icon: Hammer },
                { id: 'special', label: 'Meta & Ferramentas', icon: Flag },
              ] as const
            ).map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    if (!showPaletteRail) setShowPaletteRail(true);
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-mono font-bold flex items-center gap-1 border transition cursor-pointer whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                      : 'bg-stone-800 border-stone-700 text-stone-300 hover:bg-stone-700'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1 text-[11px] font-mono">
            {/* Lunar Magic Paint Modes */}
            <div className="flex items-center gap-0.5 bg-stone-950/70 border border-stone-700/80 rounded p-0.5">
              <button
                type="button"
                onClick={() => setToolMode('pencil')}
                title="Pincel (1x1)"
                className={`px-1.5 py-0.5 rounded flex items-center gap-1 cursor-pointer ${
                  toolMode === 'pencil'
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                <Pencil className="w-3 h-3" />
                <span className="hidden 2xl:inline">Pincel</span>
              </button>
              <button
                type="button"
                onClick={() => setToolMode('rect')}
                title="Retângulo Preenchido (R - Arraste para preencher ou apagar em área)"
                className={`px-1.5 py-0.5 rounded flex items-center gap-1 cursor-pointer ${
                  toolMode === 'rect'
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                <Square className="w-3 h-3" />
                <span className="hidden 2xl:inline">Retângulo</span>
              </button>
              <button
                type="button"
                onClick={() => setToolMode('frame')}
                title="Moldura Oca (F - Arraste para desenhar ou apagar bordas/caixas vazias)"
                className={`px-1.5 py-0.5 rounded flex items-center gap-1 cursor-pointer ${
                  toolMode === 'frame'
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                <Frame className="w-3 h-3" />
                <span className="hidden 2xl:inline">Moldura</span>
              </button>
              <button
                type="button"
                onClick={() => setToolMode('line')}
                title="Linha Reta (L - Arraste entre dois pontos para traçar blocos/moedas)"
                className={`px-1.5 py-0.5 rounded flex items-center gap-1 cursor-pointer ${
                  toolMode === 'line'
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                <Slash className="w-3 h-3" />
                <span className="hidden 2xl:inline">Linha</span>
              </button>
              <button
                type="button"
                onClick={() => setToolMode('fill')}
                title="Balde de Tinta (G - Flood Fill)"
                className={`px-1.5 py-0.5 rounded flex items-center gap-1 cursor-pointer ${
                  toolMode === 'fill'
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                <PaintBucket className="w-3 h-3" />
                <span className="hidden 2xl:inline">Balde</span>
              </button>
              <button
                type="button"
                onClick={() => setToolMode('eyedropper')}
                title="Conta-gotas (I ou Alt+Clique no mapa)"
                className={`px-1.5 py-0.5 rounded flex items-center gap-1 cursor-pointer ${
                  toolMode === 'eyedropper'
                    ? 'bg-amber-500/25 text-amber-200 border border-amber-400/60'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                <Pipette className="w-3 h-3" />
                <span className="hidden 2xl:inline">Pegar</span>
              </button>
              <button
                type="button"
                onClick={() => setToolMode('inspect')}
                title="Inspecionar Célula / Map16 (S ou Shift+Clique para editar moedas/invisível/plataforma/inimigo sem pintar)"
                className={`px-1.5 py-0.5 rounded flex items-center gap-1 cursor-pointer ${
                  toolMode === 'inspect'
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/60'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                <Crosshair className="w-3 h-3" />
                <span className="hidden 2xl:inline">Inspecionar</span>
              </button>
              <button
                type="button"
                onClick={() => setToolMode('copy')}
                title="Copiar Região (M - Arraste para capturar carimbo)"
                className={`px-1.5 py-0.5 rounded flex items-center gap-1 cursor-pointer ${
                  toolMode === 'copy'
                    ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/60'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                <Copy className="w-3 h-3" />
                <span className="hidden 2xl:inline">Copiar</span>
              </button>
              <button
                type="button"
                onClick={() => setToolMode('paste')}
                disabled={!regionClipboard}
                title={
                  regionClipboard
                    ? `Colar Carimbo (${regionClipboard.width}x${regionClipboard.height})`
                    : 'Copie uma região primeiro'
                }
                className={`px-1.5 py-0.5 rounded flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  toolMode === 'paste'
                    ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/60'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                <ClipboardPaste className="w-3 h-3" />
                <span className="hidden 2xl:inline">
                  {regionClipboard ? `Colar ${regionClipboard.width}x${regionClipboard.height}` : 'Colar'}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-0.5 bg-stone-950/70 border border-stone-700/80 rounded p-0.5" title="Camada Ativa (Lunar Magic)">
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'blocks', label: 'Blocos' },
                  { id: 'entities', label: 'Sprites' },
                ] as const
              ).map(layer => (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => setActiveLayer(layer.id)}
                  className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                    activeLayer === layer.id
                      ? 'bg-sky-500/25 text-sky-200 border border-sky-400/60 font-bold'
                      : 'text-stone-400 hover:bg-stone-800'
                  }`}
                >
                  {layer.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              title="Desfazer última ação (Ctrl+Z)"
              className="p-1 rounded border bg-stone-800 hover:bg-stone-700 disabled:opacity-40 disabled:cursor-not-allowed border-stone-700 text-stone-200 flex items-center cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5 text-amber-300" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              title="Refazer ação desfeita (Ctrl+Y)"
              className="p-1 rounded border bg-stone-800 hover:bg-stone-700 disabled:opacity-40 disabled:cursor-not-allowed border-stone-700 text-stone-200 flex items-center cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5 text-sky-300" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedBrushId('mario_start')}
              title="Início (Mário) — Posicionar spawn e configurar entrada normal ou saída de cano"
              className={`px-1.5 py-0.5 rounded border flex items-center gap-1 text-[10px] cursor-pointer whitespace-nowrap ${
                selectedBrushId === 'mario_start'
                  ? 'bg-emerald-950 border-emerald-400 text-emerald-300'
                  : 'bg-stone-800 border-stone-700 text-stone-300 hover:bg-stone-700'
              }`}
            >
              <UserCheck className="w-3 h-3" />
              <span className="hidden sm:inline">Início (Mário)</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedBrushId('erase')}
              title="Borracha (E)"
              className={`px-1.5 py-0.5 rounded border flex items-center gap-1 text-[10px] cursor-pointer whitespace-nowrap ${
                selectedBrushId === 'erase'
                  ? 'bg-red-950 border-red-400 text-red-300'
                  : 'bg-stone-800 border-stone-700 text-stone-300 hover:bg-stone-700'
              }`}
            >
              <Eraser className="w-3 h-3" />
              <span className="hidden sm:inline">Apagar</span>
            </button>

            {/* Layer Visibility Toggles */}
            <button
              type="button"
              onClick={() => setShowScreenGuides(v => !v)}
              title="Divisões de Tela Lunar Magic (T00, T01...)"
              className={`p-1 rounded border cursor-pointer ${
                showScreenGuides
                  ? 'bg-sky-950 border-sky-400/70 text-sky-300'
                  : 'bg-stone-900 border-stone-700 text-stone-500'
              }`}
            >
              <Columns className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowSpritesLayer(v => !v)}
              title="Mostrar/ocultar camada de Sprites (inimigos, moedas, plataformas)"
              className={`p-1 rounded border cursor-pointer ${
                showSpritesLayer
                  ? 'bg-emerald-950 border-emerald-400/70 text-emerald-300'
                  : 'bg-stone-900 border-stone-700 text-stone-500'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowExitsOverlay(v => !v)}
              title="Mostrar/ocultar marcadores de Saídas e Warps"
              className={`p-1 rounded border cursor-pointer ${
                showExitsOverlay
                  ? 'bg-purple-950 border-purple-400/70 text-purple-300'
                  : 'bg-stone-900 border-stone-700 text-stone-500'
              }`}
            >
              <Milestone className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowGrid(g => !g)}
              title="Mostrar/ocultar grade"
              className={`p-1 rounded border cursor-pointer ${
                showGrid
                  ? 'bg-stone-800 border-amber-500/50 text-amber-300'
                  : 'bg-stone-900 border-stone-700 text-stone-500'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowHexCoordsOverlay(v => !v)}
              title="Régua de Coordenadas Hex (X:00..FF / Y:0..E) no canvas"
              className={`px-1.5 py-0.5 rounded border text-[10px] font-bold cursor-pointer ${
                showHexCoordsOverlay
                  ? 'bg-amber-950 border-amber-400/70 text-amber-200'
                  : 'bg-stone-900 border-stone-700 text-stone-400 hover:bg-stone-800'
              }`}
            >
              0x
            </button>
            <button
              type="button"
              onClick={() => setShowShortcutsHelp(v => !v)}
              title="Atalhos de Teclado do Editor (Lunar Magic)"
              className={`p-1 rounded border cursor-pointer ${
                showShortcutsHelp
                  ? 'bg-cyan-950 border-cyan-400/70 text-cyan-200'
                  : 'bg-stone-900 border-stone-700 text-stone-400 hover:bg-stone-800'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCellSize(s => (s === 32 ? 24 : 16))}
              title="Diminuir zoom"
              className="p-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-300 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCellSize(s => (s === 16 ? 24 : 32))}
              title="Aumentar zoom"
              className="p-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-300 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {showShortcutsHelp && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 px-2 py-1 bg-cyan-950/35 border border-cyan-500/45 rounded text-[10px] font-mono text-cyan-100 shrink-0">
            <span className="font-bold text-cyan-300">Atalhos LM:</span>
            <span><strong className="text-amber-300">B</strong> Lápis</span>
            <span><strong className="text-amber-300">R</strong> Retângulo</span>
            <span><strong className="text-amber-300">F</strong> Balde</span>
            <span><strong className="text-amber-300">L</strong> Linha</span>
            <span><strong className="text-amber-300">G</strong> Moldura</span>
            <span><strong className="text-amber-300">I / Alt+Clique</strong> Conta-gotas</span>
            <span><strong className="text-amber-300">S</strong> Selecionar Bloco</span>
            <span><strong className="text-amber-300">M / V</strong> Copiar / Colar</span>
            <span><strong className="text-amber-300">E</strong> Borracha</span>
            <span><strong className="text-amber-300">Botão Dir.</strong> Apagar</span>
            <span><strong className="text-amber-300">Shift+Clique</strong> Mover Spawn</span>
            <span><strong className="text-amber-300">Ctrl+Z / Y</strong> Desfazer / Refazer</span>
            <span><strong className="text-amber-300">PgUp / PgDn</strong> Trocar Tela</span>
          </div>
        )}

        {/* Main Workspace Split: Collapsible Compact Left Palette Rail + Maximized Canvas Area */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-1.5">
          {showPaletteRail && (
            <aside className="w-full md:w-52 lg:w-60 shrink-0 flex flex-col gap-1 bg-stone-950/80 border border-stone-800 rounded-lg p-1.5 max-h-36 md:max-h-none min-h-0">
              <div className="relative flex items-center shrink-0">
                <Search className="w-3 h-3 text-stone-400 absolute left-2 pointer-events-none" />
                <input
                  type="text"
                  value={paletteSearch}
                  onChange={e => setPaletteSearch(e.target.value)}
                  placeholder="Buscar bloco, inimigo, item..."
                  className="w-full pl-6 pr-5 py-0.5 rounded bg-stone-900 border border-stone-700 text-[10px] font-mono text-stone-100 placeholder:text-stone-500 focus:outline-hidden focus:border-amber-400"
                />
                {paletteSearch && (
                  <button
                    type="button"
                    onClick={() => setPaletteSearch('')}
                    title="Limpar busca"
                    className="absolute right-1.5 text-stone-400 hover:text-stone-200 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              {paletteQuery && (
                <span className="text-[9px] font-mono text-amber-300 shrink-0">
                  {visiblePalette.length} resultado(s) em todas as abas
                </span>
              )}
              <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-1 gap-1 pr-0.5 content-start">
                {visiblePalette.map(opt => {
                  const isSelected = selectedBrushId === opt.id;
                  const isThemeLocked = Boolean(opt.requiresTheme && currentLevel.theme !== opt.requiresTheme);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      title={
                        isThemeLocked
                          ? 'Exclusiva do tema Mansão Fantasma'
                          : opt.requiresTheme === 'ghost_house'
                          ? 'Exclusiva de Mansões Fantasmas — acione com Cima (↑) na frente da porta'
                          : opt.label
                      }
                      onClick={() => {
                        if (isThemeLocked) {
                          notifyError('Portas são exclusivas de Mansões Fantasmas! Selecione o tema Mansão Fantasma.');
                          return;
                        }
                        if (paletteQuery) {
                          setActiveTab(opt.tab);
                        }
                        setSelectedBrushId(opt.id);
                      }}
                      className={`px-1.5 py-1 rounded border text-[10px] font-mono flex items-center gap-1.5 text-left transition ${
                        isThemeLocked
                          ? 'bg-stone-900/60 border-stone-800 text-stone-500 opacity-55 cursor-not-allowed'
                          : isSelected
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200 ring-1 ring-amber-400/50 cursor-pointer'
                          : 'bg-stone-800/90 hover:bg-stone-700 border-stone-700 text-stone-300 cursor-pointer'
                      }`}
                    >
                      {opt.id === 'erase' ? (
                        <Eraser className="w-4 h-4 text-red-400 shrink-0" />
                      ) : (
                        <SpriteIcon getCanvas={opt.preview} size={16} />
                      )}
                      <span className="truncate">{opt.label}</span>
                      {isThemeLocked && (
                        <span className="ml-auto text-[8px] px-1 py-0 rounded bg-purple-950/80 border border-purple-700/50 text-purple-300 shrink-0">
                          Só Mansão
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Right Column: Contextual Options + Expanded Tile Canvas + Bottom Bar */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-1">
            {/* Contextual Tool Bar: Início (Mário) — Stage Entry Configuration */}
            {selectedBrushId === 'mario_start' && (
              <div className="flex flex-wrap items-center gap-1.5 px-2 py-1 bg-emerald-950/35 border border-emerald-500/60 rounded text-[10px] font-mono shrink-0">
                <div className="flex items-center gap-1 text-emerald-300 font-bold">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Início (Mário) — Entrada no Mapa:</span>
                </div>
                <span className="text-stone-300 tabular-nums">
                  ({Math.floor(currentLevel.marioStart.x / 16)},{Math.floor(currentLevel.marioStart.y / 16)}) [
                  {formatHexCoord(Math.floor(currentLevel.marioStart.x / 16))},
                  {formatHexCoord(Math.floor(currentLevel.marioStart.y / 16))}]
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentLevel(
                        draft => {
                          draft.entryType = undefined;
                          return draft;
                        },
                        { recordUndo: true }
                      )
                    }
                    className={`px-2 py-0.5 rounded border cursor-pointer ${
                      currentLevel.entryType !== 'pipe'
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100 font-bold'
                        : 'bg-stone-900 border-stone-700 text-stone-300 hover:bg-stone-800'
                    }`}
                  >
                    Normal (Padrão)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentLevel(
                        draft => {
                          draft.entryType = 'pipe';
                          if (!draft.entryPipeDir) draft.entryPipeDir = 'up';
                          return draft;
                        },
                        { recordUndo: true }
                      )
                    }
                    className={`px-2 py-0.5 rounded border cursor-pointer ${
                      currentLevel.entryType === 'pipe'
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100 font-bold'
                        : 'bg-stone-900 border-stone-700 text-stone-300 hover:bg-stone-800'
                    }`}
                  >
                    Saída de Cano
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-stone-400">Olhar:</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentLevel(
                        draft => {
                          draft.entryFacing = undefined;
                          return draft;
                        },
                        { recordUndo: true }
                      )
                    }
                    className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                      currentLevel.entryFacing !== 'left'
                        ? 'bg-sky-500/25 border-sky-400 text-sky-100 font-bold'
                        : 'bg-stone-900 border-stone-700 text-stone-300 hover:bg-stone-800'
                    }`}
                  >
                    ▶ Dir
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentLevel(
                        draft => {
                          draft.entryFacing = 'left';
                          return draft;
                        },
                        { recordUndo: true }
                      )
                    }
                    className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                      currentLevel.entryFacing === 'left'
                        ? 'bg-amber-500/25 border-amber-400 text-amber-100 font-bold'
                        : 'bg-stone-900 border-stone-700 text-stone-300 hover:bg-stone-800'
                    }`}
                  >
                    ◀ Esq
                  </button>
                </div>

                {currentLevel.entryType === 'pipe' && (
                  <>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-stone-400">Dir:</span>
                      {(
                        [
                          { dir: 'up', label: '↑' },
                          { dir: 'down', label: '↓' },
                          { dir: 'right', label: '→' },
                          { dir: 'left', label: '←' },
                        ] as const
                      ).map(opt => (
                        <button
                          key={opt.dir}
                          type="button"
                          onClick={() =>
                            updateCurrentLevel(
                              draft => {
                                draft.entryType = 'pipe';
                                draft.entryPipeDir = opt.dir;
                                return draft;
                              },
                              { recordUndo: true }
                            )
                          }
                          className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                            (currentLevel.entryPipeDir || 'up') === opt.dir
                              ? 'bg-amber-500/25 border-amber-400 text-amber-200 font-bold'
                              : 'bg-stone-900 border-stone-700 text-stone-300 hover:bg-stone-800'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const dir = currentLevel.entryPipeDir || 'up';
                        updateCurrentLevel(
                          draft => {
                            const sx = Math.max(0, Math.min(draft.width - 2, Math.floor(draft.marioStart.x / 16)));
                            const sy = Math.max(0, Math.min(draft.height - 2, Math.floor(draft.marioStart.y / 16)));
                            const makeTile = (type: TileType): BlockTile => ({
                              type,
                              content: 'none',
                              bumpOffset: 0,
                              bumpVel: 0,
                            });
                            if (dir === 'up') {
                              const topY = Math.min(12, Math.max(2, sy + 1));
                              draft.marioStart = { x: sx * 16, y: (topY - 1) * 16 };
                              draft.tiles[topY - 1][sx] = null;
                              draft.tiles[topY][sx] = makeTile('pipe_top_left');
                              draft.tiles[topY][sx + 1] = makeTile('pipe_top_right');
                              for (let py = topY + 1; py <= 12; py++) {
                                draft.tiles[py][sx] = makeTile('pipe_body_left');
                                draft.tiles[py][sx + 1] = makeTile('pipe_body_right');
                              }
                            } else if (dir === 'down') {
                              const lipTy = Math.max(1, Math.min(11, sy - 1));
                              draft.marioStart = { x: sx * 16, y: (lipTy + 1) * 16 };
                              draft.tiles[lipTy + 1][sx] = null;
                              draft.tiles[lipTy][sx] = makeTile('pipe_top_left');
                              draft.tiles[lipTy][sx + 1] = makeTile('pipe_top_right');
                              for (let py = 0; py < lipTy; py++) {
                                draft.tiles[py][sx] = makeTile('pipe_body_left');
                                draft.tiles[py][sx + 1] = makeTile('pipe_body_right');
                              }
                            } else if (dir === 'right') {
                              const alignedSx = Math.max(2, Math.min(draft.width - 2, sx));
                              const topTy = Math.max(1, Math.min(11, sy - 1));
                              draft.marioStart = { x: alignedSx * 16, y: (topTy + 1) * 16 };
                              draft.tiles[topTy + 1][alignedSx] = null;
                              const mouthTx = alignedSx - 1;
                              draft.tiles[topTy][mouthTx] = makeTile('pipe_horiz_right_top');
                              draft.tiles[topTy + 1][mouthTx] = makeTile('pipe_horiz_right_bottom');
                              if (mouthTx - 1 >= 0) {
                                for (let py = Math.max(1, topTy - 1); py <= 12; py++) {
                                  if (!draft.tiles[py][mouthTx - 1]) {
                                    draft.tiles[py][mouthTx - 1] = makeTile('pipe_body_left');
                                  }
                                }
                              }
                            } else {
                              const alignedSx = Math.max(0, Math.min(draft.width - 3, sx));
                              const topTy = Math.max(1, Math.min(11, sy - 1));
                              draft.marioStart = { x: alignedSx * 16, y: (topTy + 1) * 16 };
                              draft.tiles[topTy + 1][alignedSx] = null;
                              const mouthTx = alignedSx + 1;
                              draft.tiles[topTy][mouthTx] = makeTile('pipe_horiz_top');
                              draft.tiles[topTy + 1][mouthTx] = makeTile('pipe_horiz_bottom');
                              if (mouthTx + 1 < draft.width) {
                                for (let py = Math.max(1, topTy - 1); py <= 12; py++) {
                                  if (!draft.tiles[py][mouthTx + 1]) {
                                    draft.tiles[py][mouthTx + 1] = makeTile('pipe_body_right');
                                  }
                                }
                              }
                            }
                            return draft;
                          },
                          { recordUndo: true }
                        );
                        notify(`Cano de entrada (${dir.toUpperCase()}) criado na posição do Mário!`);
                      }}
                      title="Gera automaticamente os blocos do cano alinhados ao Início (Mário)"
                      className="px-2 py-0.5 rounded bg-emerald-900/90 hover:bg-emerald-800 border border-emerald-400/70 text-emerald-100 font-bold cursor-pointer ml-auto"
                    >
                      Criar Cano no Início
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Sub-options for ? Block content & Invisible block flag */}
            {(activeTab === 'items' || activeTab === 'blocks') && (
              <div className="flex flex-wrap items-center gap-2 px-2 py-1 bg-stone-950/60 border border-stone-800 rounded text-[10px] font-mono shrink-0">
                <div className="flex items-center gap-1">
                  <span className="text-stone-400">Bloco ?:</span>
                  <select
                    value={questionContent}
                    onChange={e => {
                      setQuestionContent(e.target.value as ItemContent);
                      setSelectedBrushId('tile_question');
                    }}
                    className="bg-stone-900 border border-stone-700 rounded px-1.5 py-0.5 text-amber-300"
                  >
                    {ITEM_CONTENT_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center gap-1 cursor-pointer text-stone-300">
                  <input
                    type="checkbox"
                    checked={invisibleBlock}
                    onChange={e => setInvisibleBlock(e.target.checked)}
                    className="accent-amber-400"
                  />
                  <EyeOff className="w-3 h-3 text-amber-400" />
                  Bloco Invisível (Tijolo / ?)
                </label>
                {(() => {
                  const selTile =
                    selectedTileCoord &&
                    currentLevel.tiles[selectedTileCoord.ty]?.[selectedTileCoord.tx];
                  const isEditingPlacedMsg = Boolean(selTile && selTile.type === 'message_block');
                  const showMsgInput = selectedBrushId === 'tile_message_block' || isEditingPlacedMsg;
                  if (!showMsgInput) return null;
                  const currentMsgText = isEditingPlacedMsg
                    ? selTile?.message || ''
                    : messageBlockDraft;
                  return (
                    <div className="flex flex-wrap items-center gap-1 px-1.5 py-0.5 rounded bg-stone-900/95 border border-amber-500/50">
                      <span className="text-amber-300 font-bold">
                        {isEditingPlacedMsg && selectedTileCoord
                          ? `Caixa (${selectedTileCoord.tx},${selectedTileCoord.ty}):`
                          : 'Mensagem:'}
                      </span>
                      <input
                        type="text"
                        maxLength={MESSAGE_BLOCK_MAX_LEN}
                        value={currentMsgText}
                        onChange={e => {
                          const nextMsg = e.target.value.slice(0, MESSAGE_BLOCK_MAX_LEN);
                          if (isEditingPlacedMsg && selectedTileCoord) {
                            updateCurrentLevel(
                              draft => {
                                const t = draft.tiles[selectedTileCoord.ty]?.[selectedTileCoord.tx];
                                if (t && t.type === 'message_block') {
                                  t.message = nextMsg;
                                }
                                return draft;
                              },
                              { recordUndo: true }
                            );
                          } else {
                            setMessageBlockDraft(nextMsg);
                          }
                        }}
                        placeholder="Até 127 chars..."
                        className="w-48 sm:w-64 bg-stone-950 border border-stone-700 rounded px-1.5 py-0.5 text-stone-100"
                      />
                      <span
                        className={`text-[9px] font-bold tabular-nums ${
                          currentMsgText.length >= MESSAGE_BLOCK_MAX_LEN
                            ? 'text-red-400'
                            : 'text-emerald-300'
                        }`}
                      >
                        {currentMsgText.length}/{MESSAGE_BLOCK_MAX_LEN}
                      </span>
                    </div>
                  );
                })()}
                {activeTab === 'items' &&
                  (selectedBrushId === 'pipe_warp_map' ||
                    selectedBrushId === 'pipe_warp_horiz' ||
                    selectedBrushId === 'pipe_warp_horiz_left') && (() => {
                    const isHexWarp =
                      warpPipeTargetMapId === '__HEX__' || warpPipeTargetMapId.startsWith('hex:');
                    const currentHexStr = warpPipeTargetMapId.startsWith('hex:')
                      ? warpPipeTargetMapId.slice(4)
                      : warpPipeTargetHex;
                    const hexStatus = isHexWarp ? inspectHexLevelTarget(currentHexStr) : null;
                    return (
                      <div className="flex flex-wrap items-center gap-1 ml-auto">
                        <span className="text-purple-300">Warp:</span>
                        <select
                          value={warpPipeTargetMapId}
                          onChange={e => {
                            const val = e.target.value;
                            setWarpPipeTargetMapId(val);
                            if (val.startsWith('hex:')) {
                              setWarpPipeTargetHex(val.slice(4));
                            }
                          }}
                          className="bg-stone-900 border border-purple-500/50 rounded px-1.5 py-0.5 text-purple-200 max-w-[155px]"
                        >
                          <option value="__HEX__">Digitar Código HEX (JSON)</option>
                          <option value={currentLevel.id}>Esta mesma fase ({currentLevel.name})</option>
                          {customLevels.filter(l => l.id !== currentLevel.id).length > 0 && (
                            <optgroup label="Meus Mapas do Editor">
                              {customLevels
                                .filter(l => l.id !== currentLevel.id)
                                .map(l => (
                                  <option key={l.id} value={l.id}>
                                    {l.name} ({l.theme})
                                  </option>
                                ))}
                            </optgroup>
                          )}
                          <optgroup label="Fases Hexadecimais (JSON)">
                            {CORE_HEX_LEVELS.map(item => (
                              <option key={item.hexId} value={`hex:${item.hexId}`}>
                                [{item.hexId}] {item.label}
                              </option>
                            ))}
                          </optgroup>
                          {EXAMPLE_HEX_LEVELS.length > 0 && (
                            <optgroup label={`Mapas Exemplo Hex (${EXAMPLE_HEX_LEVELS.length} JSONs)`}>
                              {EXAMPLE_HEX_LEVELS.map(item => (
                                <option key={item.hexId} value={`hex:${item.hexId}`}>
                                  [{item.hexId}] {item.label}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {SECONDARY_HEX_LEVELS.length > 0 && (
                            <optgroup label={`Mapas Secundários Hex (${SECONDARY_HEX_LEVELS.length} JSONs)`}>
                              {SECONDARY_HEX_LEVELS.map(item => (
                                <option key={item.hexId} value={`hex:${item.hexId}`}>
                                  [{item.hexId}] {item.label}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          <optgroup label="Sub-Áreas & Mapas Clássicos">
                            <option value="secret-vault">Cofre Secreto (Bônus)</option>
                            <option value="smw-wiki-1-secret">Caverna da Chave (SMW)</option>
                            <option value="world-1-1">Mundo 1-1</option>
                            <option value="world-1-2">Mundo 1-2 (Caverna)</option>
                            <option value="world-2-2">Mundo 2-2 (Água)</option>
                            <option value="world-ghost">Mansão de Fantasmas</option>
                            <option value="world-1-4">Mundo 1-4 (Castelo)</option>
                          </optgroup>
                        </select>
                        {isHexWarp && (
                          <input
                            type="text"
                            maxLength={6}
                            value={currentHexStr}
                            onChange={e => {
                              const v = e.target.value.toUpperCase();
                              setWarpPipeTargetHex(v);
                              setWarpPipeTargetMapId('__HEX__');
                            }}
                            placeholder="00D0"
                            title="Código hexadecimal do arquivo JSON"
                            className="w-12 bg-stone-900 border border-purple-500/60 rounded px-1 py-0.5 text-amber-200 uppercase"
                          />
                        )}
                        <select
                          value={warpPipeEntryMode}
                          onChange={e => setWarpPipeEntryMode(e.target.value as 'normal' | 'pipe')}
                          title="Como Mario aparece no mapa de destino"
                          className="bg-stone-900 border border-stone-700 rounded px-1 py-0.5 text-emerald-200"
                        >
                          <option value="pipe">Entrada: Cano</option>
                          <option value="normal">Entrada: Normal</option>
                        </select>
                        {warpPipeEntryMode === 'pipe' && (
                          <select
                            value={warpPipeDestDir}
                            onChange={e =>
                              setWarpPipeDestDir(e.target.value as 'up' | 'down' | 'left' | 'right')
                            }
                            title="Direção de saída no cano de destino"
                            className="bg-stone-900 border border-stone-700 rounded px-1 py-0.5 text-amber-200"
                          >
                            <option value="up">Sai ↑</option>
                            <option value="down">Sai ↓</option>
                            <option value="right">Sai →</option>
                            <option value="left">Sai ←</option>
                          </select>
                        )}
                        <label className="flex items-center gap-0.5 text-stone-300">
                          <span>HxX:</span>
                          <input
                            type="text"
                            maxLength={4}
                            value={formatHexCoord(warpPipeDestX)}
                            onChange={e => {
                              const parsed = parseHexCoord(e.target.value, EDITOR_MAX_LEVEL_WIDTH);
                              if (parsed !== null) setWarpPipeDestX(parsed);
                            }}
                            className="w-8 bg-stone-900 border border-stone-700 rounded px-1 py-0.5 text-amber-200 uppercase text-center"
                          />
                        </label>
                        <label className="flex items-center gap-0.5 text-stone-300">
                          <span>HxY:</span>
                          <input
                            type="text"
                            maxLength={3}
                            value={formatHexCoord(warpPipeDestY)}
                            onChange={e => {
                              const parsed = parseHexCoord(e.target.value, 14);
                              if (parsed !== null) setWarpPipeDestY(parsed);
                            }}
                            className="w-8 bg-stone-900 border border-stone-700 rounded px-1 py-0.5 text-amber-200 uppercase text-center"
                          />
                        </label>
                        {hexStatus && (
                          <span
                            className={`px-1 py-0.5 rounded text-[9px] ${
                              hexStatus.valid
                                ? 'bg-emerald-950 text-emerald-300 border border-emerald-600/40'
                                : 'bg-amber-950 text-amber-300 border border-amber-500/40'
                            }`}
                          >
                            {hexStatus.valid ? hexStatus.sourceFile : 'Inválido → W-1 (0105)'}
                          </span>
                        )}
                      </div>
                    );
                  })()}
                {activeTab === 'items' && currentLevel.theme === 'ghost_house' && (
                  <div className="flex flex-wrap items-center gap-1 ml-auto">
                    <span className="text-purple-300">Porta (Outro Mapa):</span>
                    <select
                      value={doorTargetMapId}
                      onChange={e => {
                        const val = e.target.value;
                        setDoorTargetMapId(val);
                        if (val.startsWith('hex:')) {
                          setDoorTargetHex(val.slice(4));
                        }
                        setSelectedBrushId('ghost_door_map');
                      }}
                      className="bg-stone-900 border border-purple-500/50 rounded px-1.5 py-0.5 text-purple-200 max-w-[155px]"
                    >
                      <option value="__HEX__">Digitar Código HEX (JSON)</option>
                      {customLevels.filter(l => l.id !== currentLevel.id).length > 0 && (
                        <optgroup label="Meus Mapas do Editor">
                          {customLevels
                            .filter(l => l.id !== currentLevel.id)
                            .map(l => (
                              <option key={l.id} value={l.id}>
                                {l.name} ({l.theme === 'ghost_house' ? 'Mansão' : l.theme})
                              </option>
                            ))}
                        </optgroup>
                      )}
                      <optgroup label="Fases Hexadecimais (JSON)">
                        {CORE_HEX_LEVELS.map(item => (
                          <option key={item.hexId} value={`hex:${item.hexId}`}>
                            [{item.hexId}] {item.label}
                          </option>
                        ))}
                      </optgroup>
                      {EXAMPLE_HEX_LEVELS.length > 0 && (
                        <optgroup label={`Mapas Exemplo Hex (${EXAMPLE_HEX_LEVELS.length} JSONs)`}>
                          {EXAMPLE_HEX_LEVELS.map(item => (
                            <option key={item.hexId} value={`hex:${item.hexId}`}>
                              [{item.hexId}] {item.label}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {SECONDARY_HEX_LEVELS.length > 0 && (
                        <optgroup label={`Mapas Secundários Hex (${SECONDARY_HEX_LEVELS.length} JSONs)`}>
                          {SECONDARY_HEX_LEVELS.map(item => (
                            <option key={item.hexId} value={`hex:${item.hexId}`}>
                              [{item.hexId}] {item.label}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Sub-Áreas & Mapas Clássicos">
                        <option value="secret-vault">Cofre Secreto (Bônus)</option>
                        <option value="smw-wiki-1-secret">Caverna da Chave (SMW)</option>
                        <option value="world-1-1">Mundo 1-1</option>
                        <option value="world-1-2">Mundo 1-2 (Caverna)</option>
                        <option value="world-2-2">Mundo 2-2 (Água)</option>
                        <option value="world-ghost">Mansão de Fantasmas</option>
                        <option value="world-1-4">Mundo 1-4 (Castelo)</option>
                      </optgroup>
                    </select>
                    {(doorTargetMapId === '__HEX__' || doorTargetMapId.startsWith('hex:')) && (
                      <input
                        type="text"
                        maxLength={6}
                        value={doorTargetMapId.startsWith('hex:') ? doorTargetMapId.slice(4) : doorTargetHex}
                        onChange={e => {
                          setDoorTargetHex(e.target.value.toUpperCase());
                          setDoorTargetMapId('__HEX__');
                          setSelectedBrushId('ghost_door_map');
                        }}
                        placeholder="00D2"
                        className="w-12 bg-stone-900 border border-purple-500/60 rounded px-1 py-0.5 text-amber-200 uppercase"
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'enemies' && (
              <div className="flex flex-wrap items-center gap-2 px-2 py-1 bg-stone-950/60 border border-stone-800 rounded text-[10px] font-mono shrink-0">
                <span className="text-stone-400">Direção Inicial do Inimigo:</span>
                <button
                  type="button"
                  onClick={() => setEnemyFacing('left')}
                  className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                    enemyFacing === 'left'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-stone-900 border-stone-700 text-stone-300'
                  }`}
                >
                  ◀ Esquerda
                </button>
                <button
                  type="button"
                  onClick={() => setEnemyFacing('right')}
                  className={`px-1.5 py-0.5 rounded border cursor-pointer ${
                    enemyFacing === 'right'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-stone-900 border-stone-700 text-stone-300'
                  }`}
                >
                  ▶ Direita
                </button>
              </div>
            )}

            {/* Scrollable Tile Canvas (Viewport-windowed backing store <= 2048px — R1.16.1IZ.4) */}
            <div
              ref={scrollContainerRef}
              className="flex-1 min-h-[280px] overflow-x-auto overflow-y-auto rounded-lg border-2 border-stone-700 bg-stone-950"
            >
            <div
              ref={canvasWrapperRef}
              className="relative inline-block"
              style={{
                width: currentLevel.width * cellSize,
                height: currentLevel.height * cellSize,
              }}
            >
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={() => {
                  setHoverCell(null);
                  handlePointerUp();
                }}
                onContextMenu={e => e.preventDefault()}
                className="absolute top-0 left-0 block cursor-crosshair touch-none"
                style={{ imageRendering: 'pixelated' }}
              />
              {rectSelection && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute border-2 border-dashed ${
                    toolMode === 'copy'
                      ? 'border-cyan-400 bg-cyan-400/15'
                      : rectSelection.erase
                      ? 'border-red-400 bg-red-500/20'
                      : 'border-amber-300 bg-amber-400/20'
                  }`}
                  style={{
                    left: Math.min(rectSelection.startTx, rectSelection.endTx) * cellSize,
                    top: Math.min(rectSelection.startTy, rectSelection.endTy) * cellSize,
                    width: (Math.abs(rectSelection.endTx - rectSelection.startTx) + 1) * cellSize,
                    height: (Math.abs(rectSelection.endTy - rectSelection.startTy) + 1) * cellSize,
                  }}
                />
              )}
              {lineSelection &&
                getBresenhamCells(
                  lineSelection.startTx,
                  lineSelection.startTy,
                  lineSelection.endTx,
                  lineSelection.endTy
                ).map((cell, idx) => (
                  <div
                    key={`line-${cell.tx}-${cell.ty}-${idx}`}
                    aria-hidden="true"
                    className={`pointer-events-none absolute border ${
                      lineSelection.erase
                        ? 'border-red-400 bg-red-500/30'
                        : 'border-sky-300 bg-sky-400/30'
                    }`}
                    style={{
                      left: cell.tx * cellSize,
                      top: cell.ty * cellSize,
                      width: cellSize,
                      height: cellSize,
                    }}
                  />
                ))}
              {hoverCell && toolMode === 'paste' && regionClipboard && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute border-2 border-dashed border-cyan-400 bg-cyan-400/15"
                  style={{
                    left: hoverCell.tx * cellSize,
                    top: hoverCell.ty * cellSize,
                    width: Math.min(currentLevel.width - hoverCell.tx, regionClipboard.width) * cellSize,
                    height: Math.min(currentLevel.height - hoverCell.ty, regionClipboard.height) * cellSize,
                  }}
                />
              )}
              {hoverCell && !rectSelection && !lineSelection && !(toolMode === 'paste' && regionClipboard) && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute border-2 ${
                    activeOption.id === 'erase' ? 'border-red-400' : 'border-amber-400'
                  }`}
                  style={{
                    left: hoverCell.tx * cellSize,
                    top: hoverCell.ty * cellSize,
                    width: cellSize,
                    height: cellSize,
                  }}
                />
              )}
            </div>
          </div>

          {/* Marquee Selection Quick Actions Bar */}
          {lastCopiedRect && (
            <div className="flex flex-wrap items-center gap-2 px-2.5 py-1 rounded bg-cyan-950/75 border border-cyan-500/50 shrink-0 text-[10px] font-mono">
              <span className="text-cyan-200 font-bold">
                SELEÇÃO ({lastCopiedRect.minX},{lastCopiedRect.minY})→({lastCopiedRect.maxX},{lastCopiedRect.maxY}) [{lastCopiedRect.maxX - lastCopiedRect.minX + 1}×{lastCopiedRect.maxY - lastCopiedRect.minY + 1}]:
              </span>
              <button
                type="button"
                onClick={handleMirrorSelectedRegion}
                className="px-2 py-0.5 rounded bg-indigo-950 hover:bg-indigo-900 border border-indigo-400/60 text-indigo-200 cursor-pointer flex items-center gap-1"
              >
                <FlipHorizontal className="w-3 h-3" />
                <span>Espelhar Região</span>
              </button>
              <button
                type="button"
                onClick={handleFillSelectedRegion}
                className="px-2 py-0.5 rounded bg-amber-950 hover:bg-amber-900 border border-amber-400/60 text-amber-200 cursor-pointer"
              >
                Preencher c/ Pincel
              </button>
              <button
                type="button"
                onClick={handleClearSelectedRegion}
                className="px-2 py-0.5 rounded bg-red-950 hover:bg-red-900 border border-red-400/60 text-red-200 cursor-pointer"
              >
                Limpar Região
              </button>
              <button
                type="button"
                onClick={() => setLastCopiedRect(null)}
                className="ml-auto text-stone-400 hover:text-stone-200 cursor-pointer"
                title="Fechar barra de seleção"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Lunar Magic Selected Cell / Map16 & Sprite Inspector Bar */}
          {selectedTileCoord && (() => {
            const { tx, ty } = selectedTileCoord;
            if (tx < 0 || tx >= currentLevel.width || ty < 0 || ty >= currentLevel.height) return null;
            const selTile = currentLevel.tiles[ty]?.[tx] ?? null;
            const cMinX = tx * 16;
            const cMaxX = (tx + 1) * 16;
            const cMinY = ty * 16;
            const cMaxY = (ty + 1) * 16;
            const selEnemyIdx = currentLevel.enemies.findIndex(
              e => e.x >= cMinX - 4 && e.x < cMaxX + 4 && e.y >= cMinY - 12 && e.y < cMaxY
            );
            const selEnemy = selEnemyIdx >= 0 ? currentLevel.enemies[selEnemyIdx] : null;
            const selPlatIdx = (currentLevel.floatingPlatforms ?? []).findIndex(
              fp => cMaxX > fp.x && cMinX < fp.x + fp.width && cMaxY > fp.y && cMinY < fp.y + 16
            );
            const selPlat =
              selPlatIdx >= 0 && currentLevel.floatingPlatforms
                ? currentLevel.floatingPlatforms[selPlatIdx]
                : null;
            if (!selTile && !selEnemy && !selPlat) return null;
            const supportsMultiCoin = Boolean(
              selTile &&
                (selTile.type === 'brick' ||
                  selTile.type === 'question' ||
                  selTile.type === 'note_block' ||
                  selTile.type === 'turn_block' ||
                  selTile.type === 'underground_brick' ||
                  selTile.type === 'ghost_brick')
            );
            return (
              <div className="flex flex-wrap items-center gap-2 px-2.5 py-1 rounded bg-stone-950/95 border border-emerald-500/40 shrink-0 text-[10px] font-mono">
                <span className="text-emerald-300 font-bold flex items-center gap-1">
                  <Crosshair className="w-3 h-3" />
                  INSPETOR ({tx},{ty}) [0x{formatHexCoord(tx)},0x{formatHexCoord(ty)}] · T{String(Math.floor(tx / 16)).padStart(2, '0')}
                </span>
                {selTile && (
                  <>
                    <span className="px-1.5 py-0.5 rounded bg-stone-900 border border-stone-700 text-amber-200">
                      Bloco: {selTile.type}
                    </span>
                    <div className="flex items-center gap-1">
                      <select
                        value={inspectorReplaceTile}
                        onChange={e => setInspectorReplaceTile(e.target.value as TileType)}
                        className="bg-stone-900 border border-stone-700 rounded px-1 py-0.5 text-sky-200"
                      >
                        <option value="brick">Tijolo</option>
                        <option value="ground">Chão</option>
                        <option value="hard_block">Bloco Duro</option>
                        <option value="question">Bloco ?</option>
                        <option value="question_empty">Bloco Usado</option>
                        <option value="turn_block">Bloco Giratório</option>
                        <option value="note_block">Bloco Musical</option>
                        <option value="message_block">Caixa Mensagem</option>
                        <option value="ice_block">Gelo</option>
                        <option value="cloud_block">Nuvem Sólida</option>
                        <option value="bridge">Ponte</option>
                        <option value="lava">Lava</option>
                        <option value="castle_stone">Pedra Castelo</option>
                        <option value="ghost_brick">Tijolo Fantasma</option>
                        <option value="exclam_yellow">[!] Amarelo</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrentLevel(
                            draft => {
                              const t = draft.tiles[ty]?.[tx];
                              if (t) {
                                draft.tiles[ty][tx] = {
                                  ...t,
                                  type: inspectorReplaceTile,
                                  content:
                                    inspectorReplaceTile === 'question' && t.content === 'none'
                                      ? 'coin'
                                      : t.content,
                                };
                              }
                              return draft;
                            },
                            { recordUndo: true }
                          )
                        }
                        className="px-1.5 py-0.5 rounded bg-sky-950 hover:bg-sky-900 border border-sky-500/60 text-sky-200 cursor-pointer"
                      >
                        Trocar Bloco
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateCurrentLevel(
                            draft => {
                              if (draft.tiles[ty]) draft.tiles[ty][tx] = null;
                              pruneKeyCavePipeWarps(draft);
                              return draft;
                            },
                            { recordUndo: true }
                          )
                        }
                        className="px-1.5 py-0.5 rounded bg-red-950 hover:bg-red-900 border border-red-500/60 text-red-200 cursor-pointer"
                      >
                        Apagar Bloco
                      </button>
                    </div>
                    <label className="flex items-center gap-1 text-stone-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selTile.invisible)}
                        onChange={e =>
                          updateCurrentLevel(
                            draft => {
                              const t = draft.tiles[ty]?.[tx];
                              if (t) {
                                t.invisible = e.target.checked ? true : undefined;
                              }
                              return draft;
                            },
                            { recordUndo: true }
                          )
                        }
                        className="accent-amber-400"
                      />
                      <span>Invisível</span>
                    </label>
                    {supportsMultiCoin && (
                      <label className="flex items-center gap-1 text-yellow-200">
                        <span>Multi-Moedas:</span>
                        <input
                          type="number"
                          min={1}
                          max={16}
                          value={selTile.coinsLeft ?? 1}
                          onChange={e => {
                            const nextCoins = Math.max(1, Math.min(16, Number(e.target.value) || 1));
                            updateCurrentLevel(
                              draft => {
                                const t = draft.tiles[ty]?.[tx];
                                if (t) {
                                  t.coinsLeft = nextCoins > 1 ? nextCoins : undefined;
                                }
                                return draft;
                              },
                              { recordUndo: true }
                            );
                          }}
                          className="w-11 bg-stone-900 border border-stone-700 rounded px-1 py-0.5 text-center text-yellow-200"
                        />
                      </label>
                    )}
                  </>
                )}
                {selEnemy && (
                  <div className="flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-stone-900 border border-stone-700">
                    <span className="text-rose-300 font-bold">Sprite: {selEnemy.type}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateCurrentLevel(
                          draft => {
                            const en = draft.enemies[selEnemyIdx];
                            if (en) en.facing = en.facing === 'right' ? 'left' : 'right';
                            return draft;
                          },
                          { recordUndo: true }
                        )
                      }
                      className="px-1.5 py-0.5 rounded bg-stone-800 hover:bg-stone-700 text-sky-200 cursor-pointer"
                    >
                      {selEnemy.facing === 'right' ? '▶ Dir.' : '◀ Esq.'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateCurrentLevel(
                          draft => {
                            draft.enemies = draft.enemies.filter((_, i) => i !== selEnemyIdx);
                            return draft;
                          },
                          { recordUndo: true }
                        )
                      }
                      className="px-1.5 py-0.5 rounded bg-red-950 hover:bg-red-900 text-red-200 cursor-pointer"
                    >
                      Remover Sprite
                    </button>
                  </div>
                )}
                {selPlat && (
                  <div className="flex flex-wrap items-center gap-1.5 px-1.5 py-0.5 rounded bg-stone-900 border border-purple-700/60">
                    <span className="text-purple-300 font-bold">Plataforma:</span>
                    <select
                      value={selPlat.axis}
                      onChange={e => {
                        const axis = e.target.value as 'horizontal' | 'vertical' | 'bob';
                        updateCurrentLevel(
                          draft => {
                            if (draft.floatingPlatforms?.[selPlatIdx]) {
                              draft.floatingPlatforms[selPlatIdx].axis = axis;
                            }
                            return draft;
                          },
                          { recordUndo: true }
                        );
                      }}
                      className="bg-stone-950 border border-stone-700 rounded px-1 py-0.5 text-purple-200"
                    >
                      <option value="horizontal">↔ Horiz.</option>
                      <option value="vertical">↕ Vert.</option>
                      <option value="bob">~ Oscil.</option>
                    </select>
                    <label className="flex items-center gap-1 text-stone-300">
                      <span>L:</span>
                      <input
                        type="number"
                        min={24}
                        max={128}
                        step={8}
                        value={selPlat.width}
                        onChange={e => {
                          const w = Math.max(24, Math.min(128, Number(e.target.value) || 48));
                          updateCurrentLevel(
                            draft => {
                              if (draft.floatingPlatforms?.[selPlatIdx]) {
                                draft.floatingPlatforms[selPlatIdx].width = w;
                              }
                              return draft;
                            },
                            { recordUndo: true }
                          );
                        }}
                        className="w-11 bg-stone-950 border border-stone-700 rounded px-1 py-0.5 text-center text-purple-200"
                      />
                    </label>
                    <label className="flex items-center gap-1 text-stone-300">
                      <span>Alc:</span>
                      <input
                        type="number"
                        min={8}
                        max={96}
                        step={4}
                        value={selPlat.range}
                        onChange={e => {
                          const r = Math.max(8, Math.min(96, Number(e.target.value) || 28));
                          updateCurrentLevel(
                            draft => {
                              if (draft.floatingPlatforms?.[selPlatIdx]) {
                                draft.floatingPlatforms[selPlatIdx].range = r;
                              }
                              return draft;
                            },
                            { recordUndo: true }
                          );
                        }}
                        className="w-11 bg-stone-950 border border-stone-700 rounded px-1 py-0.5 text-center text-purple-200"
                      />
                    </label>
                    <label className="flex items-center gap-1 text-stone-300">
                      <span>Vel:</span>
                      <input
                        type="number"
                        min={0.01}
                        max={0.12}
                        step={0.005}
                        value={selPlat.speed}
                        onChange={e => {
                          const sp = Math.max(0.01, Math.min(0.12, Number(e.target.value) || 0.035));
                          updateCurrentLevel(
                            draft => {
                              if (draft.floatingPlatforms?.[selPlatIdx]) {
                                draft.floatingPlatforms[selPlatIdx].speed = sp;
                              }
                              return draft;
                            },
                            { recordUndo: true }
                          );
                        }}
                        className="w-14 bg-stone-950 border border-stone-700 rounded px-1 py-0.5 text-center text-purple-200"
                      />
                    </label>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedTileCoord(null)}
                  className="ml-auto text-stone-400 hover:text-stone-200 cursor-pointer"
                  title="Fechar inspetor"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })()}

          {/* Lunar Magic Screen Navigator + Test From Screen */}
          <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-stone-950/90 border border-stone-800 shrink-0 text-[10px] font-mono">
            <button
              type="button"
              disabled={activeScreenIdx <= 0}
              onClick={() => {
                const nextScr = Math.max(0, activeScreenIdx - 1);
                setActiveScreenIdx(nextScr);
                scrollContainerRef.current?.scrollTo({
                  left: Math.max(0, nextScr * 16 * cellSize),
                  behavior: 'smooth',
                });
              }}
              title="Tela anterior (PageUp)"
              className="p-0.5 rounded bg-stone-900 hover:bg-stone-800 disabled:opacity-35 border border-stone-700 text-sky-300 cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-3 h-3" />
            </button>
            <span className="text-sky-300 font-bold shrink-0">TELAS ({Math.ceil(currentLevel.width / 16)}):</span>
            <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto flex-nowrap">
              {Array.from({ length: Math.ceil(currentLevel.width / 16) }, (_, scr) => (
                <button
                  key={scr}
                  type="button"
                  onClick={() => {
                    setActiveScreenIdx(scr);
                    const scrollEl = scrollContainerRef.current;
                    if (scrollEl) {
                      scrollEl.scrollTo({
                        left: Math.max(0, scr * 16 * cellSize),
                        behavior: 'smooth',
                      });
                    }
                  }}
                  className={`px-1.5 py-0 rounded border shrink-0 cursor-pointer tabular-nums ${
                    activeScreenIdx === scr
                      ? 'bg-sky-500/30 border-sky-400 text-sky-100 font-bold'
                      : 'bg-stone-900 hover:bg-stone-800 border-stone-700 text-stone-300'
                  }`}
                >
                  T{String(scr).padStart(2, '0')}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={activeScreenIdx >= Math.ceil(currentLevel.width / 16) - 1}
              onClick={() => {
                const maxScr = Math.max(0, Math.ceil(currentLevel.width / 16) - 1);
                const nextScr = Math.min(maxScr, activeScreenIdx + 1);
                setActiveScreenIdx(nextScr);
                scrollContainerRef.current?.scrollTo({
                  left: Math.max(0, nextScr * 16 * cellSize),
                  behavior: 'smooth',
                });
              }}
              title="Próxima tela (PageDown)"
              className="p-0.5 rounded bg-stone-900 hover:bg-stone-800 disabled:opacity-35 border border-stone-700 text-sky-300 cursor-pointer shrink-0"
            >
              <ChevronRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => launchPlayFromScreen(activeScreenIdx)}
              title={`Testar fase começando diretamente na Tela T${String(activeScreenIdx).padStart(2, '0')}`}
              className="shrink-0 px-2 py-0.5 rounded bg-emerald-700 hover:bg-emerald-600 border border-emerald-400/60 text-white font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-2.5 h-2.5 fill-white" />
              <span>Testar Desta Tela (T{String(activeScreenIdx).padStart(2, '0')})</span>
            </button>
          </div>

          {/* Combined Minimap + Quick Jump Row */}
          <div className="flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-stone-950 border border-stone-800 shrink-0 text-[10px] font-mono">
            <span className="text-sky-300 font-bold shrink-0">MINIMAPA</span>
            <canvas
              ref={minimapCanvasRef}
              width={600}
              height={20}
              onPointerDown={handleMinimapJump}
              onPointerMove={e => {
                if (e.buttons === 1) handleMinimapJump(e);
              }}
              title="Clique ou arraste no minimapa para navegar pela fase"
              className="flex-1 min-w-0 h-[18px] rounded border border-stone-700 cursor-pointer touch-none"
              style={{ imageRendering: 'pixelated' }}
            />
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => scrollToFraction(0)}
                className="px-1.5 py-0 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 cursor-pointer"
              >
                Início
              </button>
              <button
                type="button"
                onClick={() => scrollToFraction(0.5)}
                className="px-1.5 py-0 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 cursor-pointer"
              >
                Meio
              </button>
              <button
                type="button"
                onClick={() => scrollToFraction(1)}
                className="px-1.5 py-0 rounded bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 cursor-pointer"
              >
                Final
              </button>
            </div>
          </div>

          {/* Compact Status Footer */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono text-stone-400 shrink-0 leading-tight">
            <div className="flex items-center gap-1 min-w-0 truncate">
              <Pencil className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="truncate">
                <strong className="text-amber-300">{activeOption.label}</strong>
                {hoverCell
                  ? ` • (${hoverCell.tx},${hoverCell.ty}) [0x${formatHexCoord(hoverCell.tx)},0x${formatHexCoord(hoverCell.ty)} · T${String(Math.floor(hoverCell.tx / 16)).padStart(2, '0')}]`
                  : ' • Arraste p/ editar • Shift+Clique inspeciona • Dir. apaga'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                title="Limite seguro de entidades para proteger a memória volátil do navegador"
                className={`px-1.5 py-0 rounded border tabular-nums ${
                  atEntityLimit
                    ? 'bg-red-950/90 border-red-500/70 text-red-200'
                    : nearEntityLimit
                    ? 'bg-amber-950/90 border-amber-500/70 text-amber-200'
                    : 'bg-stone-900 border-stone-700 text-stone-300'
                }`}
              >
                Ent: {entityCounts.total}/{EDITOR_MAX_TOTAL_ENTITIES} (Inim {entityCounts.enemies}/{EDITOR_MAX_ENEMIES} • Moed {entityCounts.coins}/{EDITOR_MAX_COINS} • Plat {entityCounts.floatingPlatforms}/{EDITOR_MAX_FLOATING_PLATFORMS})
              </span>
              {!levelHasGoal && (
                <span className="px-1.5 py-0 rounded bg-amber-950/90 border border-amber-500/60 text-amber-300 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                  Sem final (Poste ou Machado)
                </span>
              )}
            </div>
          </div>
          </div>
        </div>
          </>
        )}

        {/* Missing Stage Goal Warning Modal */}
        {showMissingGoalAlert && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Fase sem final específico"
            className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-in fade-in duration-150"
          >
            <div className="w-full max-w-md bg-stone-900 border-2 border-amber-500 rounded-xl shadow-2xl p-5 text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-full bg-amber-500/20 border border-amber-400 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-amber-400" />
              </div>
              <div className="space-y-2">
                <h3 className="font-['Press_Start_2P',monospace] text-xs sm:text-sm text-amber-400 leading-relaxed">
                  FASE SEM FINAL DEFINIDO!
                </h3>
                <p className="text-xs sm:text-sm text-stone-200 font-sans leading-relaxed">
                  Esta fase ainda não possui um <strong>Poste de Bandeira (Mastro + Castelo)</strong> nem um <strong>Machado de Castelo</strong>.
                </p>
                <p className="text-[11px] text-amber-200/85 font-mono">
                  Sem um objetivo final colocado, não será possível encerrar ou vencer a fase durante o jogo.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowMissingGoalAlert(false);
                    setActiveTab('special');
                    setSelectedBrushId('flagpole_goal');
                  }}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-['Press_Start_2P',monospace] text-[10px] font-bold shadow cursor-pointer transition"
                >
                  COLOCAR FINAL
                </button>
                <button
                  type="button"
                  onClick={pendingCampaignStart ? launchPlayCampaign : launchPlayCurrentLevel}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 font-['Press_Start_2P',monospace] text-[10px] cursor-pointer transition"
                >
                  JOGAR MESMO ASSIM
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Firebase Cloud Publish Modal */}
        {showCloudPublishModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Publicar fase na nuvem Firebase"
            className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          >
            <div className="w-full max-w-lg bg-stone-900 border-2 border-indigo-400/80 rounded-2xl shadow-2xl p-5 space-y-4 text-stone-100">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CloudUpload className="w-5 h-5 text-amber-300" />
                  <h3 className="font-['Press_Start_2P',monospace] text-xs text-amber-300">
                    PUBLICAR FASE NA NUVEM (FIREBASE)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCloudPublishModal(false)}
                  className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Google Login Bar */}
              <div className="p-3 rounded-xl bg-stone-950 border border-stone-800 flex flex-wrap items-center justify-between gap-2">
                {authUser ? (
                  <>
                    <div className="flex items-center gap-2 min-w-0">
                      {authUser.photoURL ? (
                        <img
                          src={authUser.photoURL}
                          alt={authUser.displayName || 'Google'}
                          className="w-7 h-7 rounded-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <UserCheck className="w-5 h-5 text-emerald-400" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-mono font-bold text-emerald-300 truncate">
                          {authUser.displayName || 'Jogador Google'}
                        </div>
                        <div className="text-[10px] font-mono text-stone-400 truncate">
                          Conectado com Google
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => signOutGoogle()}
                      className="px-2.5 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-mono flex items-center gap-1 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sair</span>
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-xs font-mono text-amber-200">
                      Entre com sua conta Google para publicar fases na nuvem:
                    </span>
                    <button
                      type="button"
                      disabled={cloudBusy}
                      onClick={async () => {
                        setCloudBusy(true);
                        setCloudError('');
                        try {
                          await signInWithGoogle();
                          const ok = await checkIsBureaucrat();
                          setIsBureaucrat(ok);
                        } catch (err) {
                          setCloudError(err instanceof Error ? err.message : 'Falha no login Google.');
                        } finally {
                          setCloudBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-stone-100 text-stone-900 font-mono text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Entrar com Google</span>
                    </button>
                  </>
                )}
              </div>

              <div className="space-y-2.5 font-mono text-xs">
                <label className="block space-y-1">
                  <span className="text-stone-300">Título da Fase na Comunidade:</span>
                  <input
                    type="text"
                    value={cloudTitleInput}
                    onChange={e => setCloudTitleInput(e.target.value.slice(0, COMMUNITY_TITLE_MAX_LEN))}
                    placeholder={currentLevel.name || 'MINHA FASE'}
                    className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-amber-200 uppercase"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-stone-300">Descrição opcional (até 160 caracteres):</span>
                  <textarea
                    rows={2}
                    value={cloudDescInput}
                    onChange={e => setCloudDescInput(e.target.value.slice(0, COMMUNITY_DESC_MAX_LEN))}
                    placeholder="Ex: Fase desafiadora com segredos e canos!"
                    className="w-full px-3 py-2 rounded-lg bg-stone-950 border border-stone-700 text-stone-200 resize-none"
                  />
                </label>
              </div>

              {cloudError && (
                <div className="p-2.5 rounded-lg bg-red-950/80 border border-red-500/60 text-red-200 text-xs font-mono">
                  {cloudError}
                </div>
              )}
              {cloudSuccess && (
                <div className="p-2.5 rounded-lg bg-emerald-950/80 border border-emerald-500/60 text-emerald-200 text-xs font-mono">
                  {cloudSuccess}
                </div>
              )}

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={cloudBusy || !authUser}
                  onClick={async () => {
                    setCloudBusy(true);
                    setCloudError('');
                    setCloudSuccess('');
                    try {
                      const record = await uploadLevelToFirebase(currentLevel, {
                        titleOverride: cloudTitleInput,
                        description: cloudDescInput,
                      });
                      setCloudSuccess(`Fase "${record.title}" publicada no Firebase!`);
                      notify(`Fase "${record.title}" publicada na nuvem!`);
                    } catch (err) {
                      setCloudError(formatFirebaseUploadError(err, 'community'));
                    } finally {
                      setCloudBusy(false);
                    }
                  }}
                  className="w-full px-4 py-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 disabled:opacity-50 text-white font-['Press_Start_2P',monospace] text-[10px] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CloudUpload className="w-4 h-4 text-amber-300" />
                  <span>{cloudBusy ? 'ENVIANDO...' : 'PUBLICAR FASE ATUAL NA NUVEM'}</span>
                </button>

                <button
                  type="button"
                  disabled={cloudBusy || !authUser}
                  onClick={() => cloudFileInputRef.current?.click()}
                  className="w-full px-4 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 disabled:opacity-50 border border-emerald-500/50 text-emerald-200 font-mono text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-emerald-400" />
                  <span>Enviar Arquivo .JSON Direto para Nuvem</span>
                </button>
                <input
                  ref={cloudFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={async e => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setCloudBusy(true);
                    setCloudError('');
                    setCloudSuccess('');
                    try {
                      if (file.size > 2 * 1024 * 1024) {
                        throw new Error('Arquivo JSON muito grande (máximo 2 MB).');
                      }
                      const raw = await file.text();
                      const { record, parsedLevel } = await uploadJsonLevelToFirebase(raw, {
                        description: cloudDescInput,
                      });
                      if (customLevels.length < EDITOR_MAX_CUSTOM_LEVELS) {
                        onUpdateCustomLevels([...customLevels, parsedLevel], parsedLevel.id);
                      }
                      setCloudSuccess(`Arquivo JSON "${record.title}" publicado no Firebase!`);
                      notify(`JSON "${record.title}" publicado na nuvem!`);
                    } catch (err) {
                      setCloudError(formatFirebaseUploadError(err, 'community'));
                    } finally {
                      setCloudBusy(false);
                      if (cloudFileInputRef.current) cloudFileInputRef.current.value = '';
                    }
                  }}
                  className="hidden"
                />

                {authUser && isBureaucrat && (
                  <div className="mt-2 p-3 rounded-xl bg-teal-950/60 border border-teal-400/70 space-y-2">
                    <div className="flex items-center gap-1.5 text-[10px] font-['Press_Start_2P',monospace] text-teal-200">
                      <Stamp className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>ENVIO OFICIAL — WORLD ONLINE (BUROCRATA)</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
                      <select
                        value={worldOnlineTargetKey}
                        onChange={e => setWorldOnlineTargetKey(e.target.value)}
                        className="flex-1 min-w-[160px] bg-stone-950 border border-teal-500/60 rounded px-2 py-1.5 text-teal-100"
                      >
                        {getCanonicalWorldOnlineStageChoices().map(choice => (
                          <option key={choice.mapKey} value={choice.mapKey}>
                            {choice.label} ({choice.filename})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        maxLength={40}
                        value={worldOnlineTargetKey}
                        onChange={e => setWorldOnlineTargetKey(normalizeWorldOnlineKey(e.target.value))}
                        placeholder="0201 ou wiki-1-overworld"
                        className="w-36 bg-stone-950 border border-teal-500/60 rounded px-2 py-1.5 text-amber-200 text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                      <button
                        type="button"
                        disabled={cloudBusy}
                        onClick={() => worldOnlineMidiInputRef.current?.click()}
                        className="px-2.5 py-1 rounded bg-fuchsia-950/90 hover:bg-fuchsia-900 border border-fuchsia-500/60 text-fuchsia-200 flex items-center gap-1 cursor-pointer"
                      >
                        <Music className="w-3 h-3 text-fuchsia-300" />
                        <span>
                          {worldOnlinePendingMidi
                            ? `MIDI Anexada: ${worldOnlinePendingMidi.name}`
                            : currentLevel.customMidiBgm
                            ? `MIDI da Fase: ${currentLevel.customMidiBgm.name} (Trocar p/ envio)`
                            : 'Anexar .MIDI ao envio'}
                        </span>
                      </button>
                      {worldOnlinePendingMidi && (
                        <button
                          type="button"
                          onClick={() => setWorldOnlinePendingMidi(null)}
                          className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-300 text-[10px] cursor-pointer"
                        >
                          Limpar MIDI Anexa
                        </button>
                      )}
                      <input
                        ref={worldOnlineMidiInputRef}
                        type="file"
                        accept=".mid,.midi,audio/midi,audio/x-midi"
                        onChange={async e => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setCloudError('');
                          try {
                            if (file.size > MIDI_MAX_FILE_BYTES) {
                              throw new Error('Arquivo MIDI excede o limite de 512 KB.');
                            }
                            const buf = await file.arrayBuffer();
                            const parsedMidi = parseMidiFileToCustomBgm(buf, file.name);
                            setWorldOnlinePendingMidi(parsedMidi);
                            setCloudSuccess(
                              `MIDI "${parsedMidi.name}" pronta para ser vinculada ao próximo envio para World Online!`
                            );
                          } catch (err) {
                            setCloudError(
                              err instanceof Error ? err.message : 'Falha ao ler arquivo .midi.'
                            );
                          } finally {
                            if (worldOnlineMidiInputRef.current) {
                              worldOnlineMidiInputRef.current.value = '';
                            }
                          }
                        }}
                        className="hidden"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={cloudBusy}
                        onClick={async () => {
                          setCloudBusy(true);
                          setCloudError('');
                          setCloudSuccess('');
                          try {
                            const key = normalizeWorldOnlineKey(worldOnlineTargetKey || currentLevel.hexId || currentLevel.id);
                            const stageToUpload = worldOnlinePendingMidi
                              ? {
                                  ...cloneLevelData(currentLevel),
                                  customMidiBgm: {
                                    ...worldOnlinePendingMidi,
                                    notes: worldOnlinePendingMidi.notes.map(n => ({ ...n })),
                                  },
                                }
                              : currentLevel;
                            await uploadWorldOnlineStage(key, stageToUpload);
                            setCloudSuccess(`Mapa oficial "${key}" publicado no World Online!`);
                            notify(`World Online: "${key}" enviado!`);
                          } catch (err) {
                            setCloudError(formatFirebaseUploadError(err, 'world_online'));
                          } finally {
                            setCloudBusy(false);
                          }
                        }}
                        className="flex-1 px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-mono text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CloudUpload className="w-3.5 h-3.5 text-amber-300" />
                        <span>Enviar Fase Atual p/ World Online</span>
                      </button>
                      <button
                        type="button"
                        disabled={cloudBusy}
                        onClick={() => worldOnlineFileInputRef.current?.click()}
                        className="px-3 py-2 rounded-lg bg-stone-800 hover:bg-stone-700 disabled:opacity-50 border border-teal-500/60 text-teal-200 font-mono text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-teal-300" />
                        <span>.JSON{worldOnlinePendingMidi ? ' (+MIDI)' : ''} p/ World Online</span>
                      </button>
                      <input
                        ref={worldOnlineFileInputRef}
                        type="file"
                        accept=".json,application/json"
                        onChange={async e => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setCloudBusy(true);
                          setCloudError('');
                          setCloudSuccess('');
                          try {
                            if (file.size > 2 * 1024 * 1024) {
                              throw new Error('Arquivo JSON muito grande (máximo 2 MB).');
                            }
                            const raw = await file.text();
                            const key = normalizeWorldOnlineKey(worldOnlineTargetKey || file.name);
                            if (worldOnlinePendingMidi) {
                              const parsedStage = parseImportedLevelFile(raw);
                              parsedStage.customMidiBgm = {
                                ...worldOnlinePendingMidi,
                                notes: worldOnlinePendingMidi.notes.map(n => ({ ...n })),
                              };
                              await uploadWorldOnlineStage(key, parsedStage, {
                                sourceFilename: file.name,
                              });
                            } else {
                              await uploadWorldOnlineStageFromJsonText(key, raw, file.name);
                            }
                            setCloudSuccess(`Arquivo "${file.name}" publicado em "${key}" no World Online!`);
                            notify(`World Online: "${key}" enviado via JSON!`);
                          } catch (err) {
                            setCloudError(formatFirebaseUploadError(err, 'world_online'));
                          } finally {
                            setCloudBusy(false);
                            if (worldOnlineFileInputRef.current) worldOnlineFileInputRef.current.value = '';
                          }
                        }}
                        className="hidden"
                      />
                    </div>
                  </div>
                )}

                {onOpenCommunityMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCloudPublishModal(false);
                      onClose();
                      onOpenCommunityMode();
                    }}
                    className="w-full px-4 py-2 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-500/60 text-amber-200 font-mono text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Globe className="w-4 h-4 text-amber-300" />
                    <span>Abrir Modo Comunidade (Jogar Fases da Nuvem)</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <MidiComposerModal
          isOpen={showMidiComposerModal}
          initialBgm={currentLevel.customMidiBgm}
          stageTheme={currentLevel.theme}
          stageMusicTrack={currentLevel.musicTrack}
          onApplyToStage={composedBgm => {
            stopMidiPreview();
            updateCurrentLevel(
              draft => {
                draft.customMidiBgm = composedBgm;
                draft.cloudMidiTrackId = undefined;
                draft.cloudMidiTrackName = undefined;
                return draft;
              },
              { recordUndo: true }
            );
            notify(
              `Trilha "${composedBgm.name}" aplicada à fase (${composedBgm.notes.length} notas • ${composedBgm.bpm} BPM)!`
            );
          }}
          onClose={() => setShowMidiComposerModal(false)}
        />
      </div>
    </div>
  );
};
