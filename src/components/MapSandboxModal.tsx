/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Eraser,
  ExternalLink,
  Flag,
  FolderOpen,
  Grid3X3,
  Play,
  Plus,
  Redo2,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  Upload,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  THEME_DEFAULT_BG,
  cloneLevelData,
  createBlankCustomLevel,
  getExportLevelFilename,
  normalizeHexLevelCode,
  parseImportedLevelFile,
  serializeLevelToFileJson,
} from '../game/levels.ts';
import {
  auditLevelConfiguration,
  repairLevelConfigurationDefects,
} from '../game/mapConfigAudit.ts';
import { HEX_LEVEL_LIST } from '../game/smwWorldMap.ts';
import type {
  AutoScrollMode,
  BgParallaxMode,
  EnemyType,
  ItemContent,
  LevelData,
  LevelTheme,
  TileType,
  WindMode,
} from '../game/types.ts';

interface MapSandboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  customLevels: LevelData[];
  onSaveToCustomLevels: (level: LevelData) => void;
  onPlayLevel: (level: LevelData, options?: { immortality?: boolean }) => void;
  onOpenFullEditor?: (level: LevelData) => void;
}

type SandboxTab = 'canvas' | 'settings' | 'json' | 'diagnostics';

type SandboxBrush =
  | { kind: 'erase'; label: string; color: string }
  | { kind: 'mario_start'; label: string; color: string }
  | { kind: 'tile'; label: string; color: string; tileType: TileType; content?: ItemContent }
  | { kind: 'pipe_vert'; label: string; color: string; height: 2 | 3 }
  | { kind: 'flagpole'; label: string; color: string }
  | { kind: 'coin'; label: string; color: string }
  | { kind: 'w_coin'; label: string; color: string }
  | { kind: 'enemy'; label: string; color: string; enemyType: EnemyType }
  | { kind: 'yoshi'; label: string; color: string }
  | { kind: 'key'; label: string; color: string }
  | { kind: 'keyhole'; label: string; color: string }
  | { kind: 'checkpoint'; label: string; color: string };

const SANDBOX_THEMES: { id: LevelTheme; label: string }[] = [
  { id: 'overworld', label: 'Planície (Overworld)' },
  { id: 'underground', label: 'Caverna' },
  { id: 'underwater', label: 'Subaquático' },
  { id: 'ghost_house', label: 'Mansão Fantasma' },
  { id: 'castle', label: 'Castelo' },
  { id: 'desert', label: 'Deserto' },
  { id: 'snow', label: 'Neve' },
  { id: 'sky', label: 'Céu' },
  { id: 'forest', label: 'Floresta' },
  { id: 'volcano', label: 'Vulcão' },
  { id: 'night', label: 'Noite' },
  { id: 'sunset', label: 'Crepúsculo' },
  { id: 'star_world', label: 'Mundo Estelar' },
];

const SANDBOX_BRUSH_GROUPS: { group: string; brushes: SandboxBrush[] }[] = [
  {
    group: 'Essenciais',
    brushes: [
      { kind: 'erase', label: 'Borracha', color: '#475569' },
      { kind: 'mario_start', label: 'Início Mário', color: '#ef4444' },
      { kind: 'tile', label: 'Chão', color: '#b45309', tileType: 'ground' },
      { kind: 'tile', label: 'Tijolo', color: '#c2410c', tileType: 'brick' },
      { kind: 'tile', label: '? Moeda', color: '#eab308', tileType: 'question', content: 'coin' },
      { kind: 'tile', label: '? Cogumelo', color: '#f59e0b', tileType: 'question', content: 'mushroom' },
      { kind: 'tile', label: '? Flor', color: '#f97316', tileType: 'question', content: 'fireflower' },
      { kind: 'tile', label: '? Pena', color: '#fde047', tileType: 'question', content: 'feather' },
      { kind: 'tile', label: 'Bloco Duro', color: '#78716c', tileType: 'hard_block' },
      { kind: 'pipe_vert', label: 'Cano 2x', color: '#16a34a', height: 2 },
      { kind: 'pipe_vert', label: 'Cano 3x', color: '#15803d', height: 3 },
      { kind: 'flagpole', label: 'Poste Final', color: '#22c55e' },
      { kind: 'tile', label: 'Machado', color: '#facc15', tileType: 'axe' },
      { kind: 'tile', label: 'Switch [!]', color: '#eab308', tileType: 'yellow_switch' },
    ],
  },
  {
    group: 'Biomas & Terrenos',
    brushes: [
      { kind: 'tile', label: 'Chão Caverna', color: '#0e7490', tileType: 'underground_ground' },
      { kind: 'tile', label: 'Tijolo Cav.', color: '#0369a1', tileType: 'underground_brick' },
      { kind: 'tile', label: 'Pedra Castelo', color: '#57534e', tileType: 'castle_stone' },
      { kind: 'tile', label: 'Lava', color: '#dc2626', tileType: 'lava' },
      { kind: 'tile', label: 'Chão Água', color: '#0284c7', tileType: 'sea_ground' },
      { kind: 'tile', label: 'Chão Fantasma', color: '#581c87', tileType: 'ghost_floor' },
      { kind: 'tile', label: 'Tijolo Fant.', color: '#6b21a8', tileType: 'ghost_brick' },
      { kind: 'tile', label: 'Areia', color: '#d97706', tileType: 'sand_ground' },
      { kind: 'tile', label: 'Neve', color: '#bae6fd', tileType: 'snow_ground' },
      { kind: 'tile', label: 'Nuvem', color: '#e2e8f0', tileType: 'cloud_block' },
      { kind: 'tile', label: 'Grama', color: '#16a34a', tileType: 'grass_ground' },
      { kind: 'tile', label: 'Obsidiana', color: '#27272a', tileType: 'obsidian_brick' },
    ],
  },
  {
    group: 'Itens & Inimigos',
    brushes: [
      { kind: 'coin', label: 'Moeda', color: '#facc15' },
      { kind: 'w_coin', label: 'Moeda W', color: '#f59e0b' },
      { kind: 'yoshi', label: 'Yoshi', color: '#4ade80' },
      { kind: 'key', label: 'Chave', color: '#fbbf24' },
      { kind: 'keyhole', label: 'Fechadura', color: '#eab308' },
      { kind: 'checkpoint', label: 'Checkpoint', color: '#38bdf8' },
      { kind: 'enemy', label: 'Goomba', color: '#92400e', enemyType: 'goomba' },
      { kind: 'enemy', label: 'Koopa', color: '#22c55e', enemyType: 'koopa' },
      { kind: 'enemy', label: 'Koopa Verm.', color: '#ef4444', enemyType: 'red_koopa' },
      { kind: 'enemy', label: 'Paratroopa', color: '#84cc16', enemyType: 'paratroopa' },
      { kind: 'enemy', label: 'Boo', color: '#f1f5f9', enemyType: 'boo' },
      { kind: 'enemy', label: 'Bowser', color: '#14532d', enemyType: 'bowser' },
    ],
  },
];

const TILE_FILL_COLORS: Partial<Record<TileType, string>> = {
  ground: '#b45309',
  underground_ground: '#0e7490',
  sea_ground: '#0369a1',
  ghost_floor: '#4c1d95',
  ghost_brick: '#6d28d9',
  brick: '#c2410c',
  underground_brick: '#0284c7',
  coral: '#ec4899',
  question: '#eab308',
  question_empty: '#92400e',
  bonus_block: '#f59e0b',
  hard_block: '#78716c',
  castle_brick: '#64748b',
  castle_stone: '#475569',
  grass_ground: '#15803d',
  dirt: '#713f12',
  sand_ground: '#d97706',
  sandstone_brick: '#b45309',
  snow_ground: '#cbd5e1',
  ice_block: '#7dd3fc',
  wood_plank: '#92400e',
  moss_stone: '#3f6212',
  cloud_block: '#f8fafc',
  obsidian_brick: '#1e293b',
  note_block: '#f472b6',
  turn_block: '#fbbf24',
  message_block: '#38bdf8',
  pipe_top_left: '#16a34a',
  pipe_top_right: '#15803d',
  pipe_warp_top_left: '#22c55e',
  pipe_warp_top_right: '#16a34a',
  pipe_body_left: '#15803d',
  pipe_body_right: '#166534',
  pipe_horiz_top: '#16a34a',
  pipe_horiz_bottom: '#15803d',
  pipe_horiz_right_top: '#16a34a',
  pipe_horiz_right_bottom: '#15803d',
  bridge: '#a16207',
  lava: '#ef4444',
  pole: '#dcfce7',
  pole_top: '#22c55e',
  axe: '#facc15',
  yellow_switch: '#eab308',
  green_switch: '#22c55e',
  red_switch: '#ef4444',
  pink_switch: '#ec4899',
  blue_switch: '#3b82f6',
  ghost_door_top: '#a855f7',
  ghost_door_bottom: '#7e22ce',
};

const KNOWN_HEX_SET = new Set(HEX_LEVEL_LIST.map(h => h.hexId.toUpperCase()));

const SANDBOX_DEFAULT_LEVEL = (): LevelData => {
  const base = createBlankCustomLevel('SANDBOX MAPA 1', 'overworld', 60);
  base.isCustom = true;
  base.biomeLabel = 'SANDBOX DO JOGADOR';
  return base;
};

export const MapSandboxModal: React.FC<MapSandboxModalProps> = ({
  isOpen,
  onClose,
  customLevels,
  onSaveToCustomLevels,
  onPlayLevel,
  onOpenFullEditor,
}) => {
  const [level, setLevel] = useState<LevelData>(() => SANDBOX_DEFAULT_LEVEL());
  const [undoStack, setUndoStack] = useState<LevelData[]>([]);
  const [redoStack, setRedoStack] = useState<LevelData[]>([]);
  const [activeTab, setActiveTab] = useState<SandboxTab>('canvas');
  const [selectedBrush, setSelectedBrush] = useState<SandboxBrush>(
    SANDBOX_BRUSH_GROUPS[0].brushes[2]
  );
  const [zoom, setZoom] = useState<number>(1.5);
  const [showGrid, setShowGrid] = useState(true);
  const [hoverCell, setHoverCell] = useState<{ tx: number; ty: number } | null>(null);
  const [newTemplateTheme, setNewTemplateTheme] = useState<LevelTheme>('overworld');
  const [jsonDraft, setJsonDraft] = useState<string>('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrollWrapRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isPaintingRef = useRef(false);
  const paintButtonRef = useRef<number>(0);
  const undoPushedThisStrokeRef = useRef(false);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice(prev => (prev?.text === text ? null : prev));
    }, 3600);
  }, []);

  const commitLevel = useCallback(
    (updater: (prev: LevelData) => LevelData, recordUndo = true) => {
      setLevel(prev => {
        if (recordUndo) {
          setUndoStack(s => [...s.slice(-24), cloneLevelData(prev)]);
          setRedoStack([]);
        }
        return updater(prev);
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setUndoStack(stack => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setLevel(curr => {
        setRedoStack(r => [...r.slice(-24), cloneLevelData(curr)]);
        return cloneLevelData(previous);
      });
      return stack.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack(stack => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1];
      setLevel(curr => {
        setUndoStack(u => [...u.slice(-24), cloneLevelData(curr)]);
        return cloneLevelData(next);
      });
      return stack.slice(0, -1);
    });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isTyping) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))
      ) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, handleUndo, handleRedo]);

  // Sync JSON text when switching into JSON tab
  useEffect(() => {
    if (activeTab === 'json') {
      setJsonDraft(serializeLevelToFileJson(level));
      setJsonError(null);
    }
  }, [activeTab, level]);

  const auditReport = useMemo(
    () => auditLevelConfiguration(level, { knownHexes: KNOWN_HEX_SET }),
    [level]
  );

  const exportedJsonText = useMemo(() => serializeLevelToFileJson(level), [level]);

  const totalBlocks = useMemo(() => {
    let count = 0;
    for (const row of level.tiles) {
      for (const t of row) {
        if (t) count++;
      }
    }
    return count;
  }, [level.tiles]);

  // Render canvas map preview
  useEffect(() => {
    if (!isOpen || activeTab !== 'canvas') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const tilePx = Math.round(16 * zoom);
    canvas.width = level.width * tilePx;
    canvas.height = level.height * tilePx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Sky background
    ctx.fillStyle = level.bgColor || THEME_DEFAULT_BG[level.theme] || '#5c94fc';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Optional screen dividers (every 16 tiles)
    for (let tx = 0; tx < level.width; tx += 16) {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tx * tilePx + 0.5, 0);
      ctx.lineTo(tx * tilePx + 0.5, canvas.height);
      ctx.stroke();

      ctx.fillStyle = 'rgba(15,23,42,0.58)';
      ctx.fillRect(tx * tilePx + 2, 2, 28, 13);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(`T${String(Math.floor(tx / 16)).padStart(2, '0')}`, tx * tilePx + 5, 11);
    }

    // Tiles
    for (let y = 0; y < level.height; y++) {
      const row = level.tiles[y];
      if (!row) continue;
      for (let x = 0; x < level.width; x++) {
        const tile = row[x];
        if (!tile) continue;
        const px = x * tilePx;
        const py = y * tilePx;
        ctx.fillStyle = TILE_FILL_COLORS[tile.type] || '#64748b';
        ctx.fillRect(px, py, tilePx, tilePx);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);

        if (tile.type === 'question' || tile.type === 'bonus_block') {
          ctx.fillStyle = '#451a03';
          ctx.font = `bold ${Math.max(8, Math.floor(tilePx * 0.62))}px monospace`;
          ctx.fillText('?', px + Math.floor(tilePx * 0.28), py + Math.floor(tilePx * 0.76));
        } else if (tile.type === 'axe') {
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(px + tilePx * 0.2, py + tilePx * 0.2, tilePx * 0.6, tilePx * 0.6);
        }
      }
    }

    // Coins
    for (const c of level.coins ?? []) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc((c.x + 8) * zoom, (c.y + 8) * zoom, Math.max(3, tilePx * 0.28), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // W-Coins
    for (const wc of level.wCoins ?? []) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(wc.x * zoom + 2, wc.y * zoom + 2, tilePx - 4, tilePx - 4);
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.max(8, Math.floor(tilePx * 0.5))}px monospace`;
      ctx.fillText('W', wc.x * zoom + tilePx * 0.22, wc.y * zoom + tilePx * 0.74);
    }

    // Yoshis
    for (const yPos of level.yoshis ?? []) {
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(yPos.x * zoom, yPos.y * zoom, tilePx, tilePx);
      ctx.fillStyle = '#052e16';
      ctx.font = `bold ${Math.max(8, Math.floor(tilePx * 0.5))}px monospace`;
      ctx.fillText('Y', yPos.x * zoom + tilePx * 0.25, yPos.y * zoom + tilePx * 0.75);
    }

    // Carryables (key etc.)
    for (const item of level.carryables ?? []) {
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(item.x * zoom + 2, item.y * zoom + 4, tilePx - 4, tilePx - 8);
      ctx.fillStyle = '#451a03';
      ctx.font = `bold ${Math.max(7, Math.floor(tilePx * 0.45))}px monospace`;
      ctx.fillText('K', item.x * zoom + tilePx * 0.28, item.y * zoom + tilePx * 0.74);
    }

    // Keyholes
    for (const kh of level.keyholes ?? []) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.strokeRect(kh.x * zoom + 1, kh.y * zoom + 1, tilePx - 2, tilePx * 1.4);
    }

    // Checkpoints
    for (const cp of level.checkpoints ?? []) {
      const cy = cp.respawnPos?.y ?? 192;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cp.x * zoom + tilePx * 0.35, cy * zoom, 4, tilePx);
      ctx.fillRect(cp.x * zoom + tilePx * 0.35, cy * zoom, tilePx * 0.55, tilePx * 0.4);
    }

    // Enemies
    for (const e of level.enemies ?? []) {
      ctx.fillStyle =
        e.type === 'bowser'
          ? '#14532d'
          : e.type === 'boo'
          ? '#f8fafc'
          : e.type === 'red_koopa'
          ? '#ef4444'
          : e.type === 'koopa' || e.type === 'paratroopa'
          ? '#22c55e'
          : '#92400e';
      ctx.fillRect(e.x * zoom + 1, e.y * zoom + 1, tilePx - 2, tilePx - 2);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.strokeRect(e.x * zoom + 1, e.y * zoom + 1, tilePx - 2, tilePx - 2);
      ctx.fillStyle = e.type === 'boo' ? '#0f172a' : '#fff';
      ctx.font = `bold ${Math.max(7, Math.floor(tilePx * 0.44))}px monospace`;
      ctx.fillText(e.type.slice(0, 1).toUpperCase(), e.x * zoom + tilePx * 0.28, e.y * zoom + tilePx * 0.72);
    }

    // Pipe warps overlay
    for (const pw of level.pipeWarps ?? []) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 2]);
      ctx.strokeRect(pw.from.x * zoom, pw.from.y * zoom, pw.from.width * zoom, pw.from.height * zoom);
      ctx.setLineDash([]);
    }

    // Mario start
    const mx = level.marioStart.x * zoom;
    const my = level.marioStart.y * zoom;
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(mx + 1, my + 1, tilePx - 2, tilePx - 2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(mx + 1, my + 1, tilePx - 2, tilePx - 2);
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${Math.max(8, Math.floor(tilePx * 0.56))}px monospace`;
    ctx.fillText('M', mx + tilePx * 0.22, my + tilePx * 0.76);

    // Flagpole indicator
    if (level.flagX > 0 && level.flagX < level.width * 16) {
      ctx.fillStyle = 'rgba(34,197,94,0.85)';
      ctx.fillRect(level.flagX * zoom, 0, 3, canvas.height);
    }

    // Grid overlay
    if (showGrid) {
      ctx.strokeStyle = 'rgba(15,23,42,0.16)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= level.width; x++) {
        ctx.beginPath();
        ctx.moveTo(x * tilePx + 0.5, 0);
        ctx.lineTo(x * tilePx + 0.5, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y <= level.height; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * tilePx + 0.5);
        ctx.lineTo(canvas.width, y * tilePx + 0.5);
        ctx.stroke();
      }
    }

    // Defect highlights
    for (const d of auditReport.defects) {
      if (d.tx === undefined || d.ty === undefined) continue;
      ctx.strokeStyle = d.severity === 'error' ? '#ef4444' : '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(d.tx * tilePx + 1, d.ty * tilePx + 1, tilePx - 2, tilePx - 2);
    }

    // Hover cursor
    if (hoverCell) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(hoverCell.tx * tilePx + 1, hoverCell.ty * tilePx + 1, tilePx - 2, tilePx - 2);
    }
  }, [isOpen, activeTab, level, zoom, showGrid, hoverCell, auditReport.defects]);

  const applyBrushAt = useCallback(
    (tx: number, ty: number, forceErase: boolean) => {
      if (tx < 0 || tx >= level.width || ty < 0 || ty >= level.height) return;
      const shouldRecord = !undoPushedThisStrokeRef.current;
      undoPushedThisStrokeRef.current = true;
      const px = tx * 16;
      const py = ty * 16;

      commitLevel(prev => {
        const next = cloneLevelData(prev);
        if (forceErase || selectedBrush.kind === 'erase') {
          next.tiles[ty][tx] = null;
          next.enemies = next.enemies.filter(e => Math.floor(e.x / 16) !== tx || Math.floor(e.y / 16) !== ty);
          next.coins = next.coins.filter(c => Math.floor(c.x / 16) !== tx || Math.floor(c.y / 16) !== ty);
          if (next.wCoins) next.wCoins = next.wCoins.filter(c => Math.floor(c.x / 16) !== tx || Math.floor(c.y / 16) !== ty);
          if (next.yoshis) next.yoshis = next.yoshis.filter(y => Math.floor(y.x / 16) !== tx || Math.floor(y.y / 16) !== ty);
          if (next.carryables) next.carryables = next.carryables.filter(c => Math.floor(c.x / 16) !== tx || Math.floor(c.y / 16) !== ty);
          if (next.keyholes) next.keyholes = next.keyholes.filter(k => Math.floor(k.x / 16) !== tx || Math.floor(k.y / 16) !== ty);
          if (next.checkpoints) next.checkpoints = next.checkpoints.filter(c => Math.floor(c.x / 16) !== tx || Math.floor((c.respawnPos?.y ?? 0) / 16) !== ty);
          return next;
        }

        switch (selectedBrush.kind) {
          case 'mario_start':
            next.marioStart = { x: px, y: py };
            next.tiles[ty][tx] = null;
            break;
          case 'tile':
            next.tiles[ty][tx] = {
              type: selectedBrush.tileType,
              content: selectedBrush.content ?? 'none',
              bumpOffset: 0,
              bumpVel: 0,
            };
            break;
          case 'pipe_vert':
            if (tx + 1 < next.width) {
              for (let h = 0; h < selectedBrush.height; h++) {
                const ry = ty + h;
                if (ry >= next.height) break;
                next.tiles[ry][tx] = {
                  type: h === 0 ? 'pipe_top_left' : 'pipe_body_left',
                  content: 'none',
                  bumpOffset: 0,
                  bumpVel: 0,
                };
                next.tiles[ry][tx + 1] = {
                  type: h === 0 ? 'pipe_top_right' : 'pipe_body_right',
                  content: 'none',
                  bumpOffset: 0,
                  bumpVel: 0,
                };
              }
            }
            break;
          case 'flagpole':
            next.flagX = px;
            next.castleX = Math.min((next.width - 2) * 16, px + 80);
            for (let ry = 3; ry <= 12; ry++) {
              next.tiles[ry][tx] = {
                type: ry === 3 ? 'pole_top' : 'pole',
                content: 'none',
                bumpOffset: 0,
                bumpVel: 0,
              };
            }
            break;
          case 'coin':
            if (!next.coins.some(c => Math.floor(c.x / 16) === tx && Math.floor(c.y / 16) === ty)) {
              next.coins.push({ x: px, y: py });
            }
            break;
          case 'w_coin': {
            const list = next.wCoins ? [...next.wCoins] : [];
            if (!list.some(c => Math.floor(c.x / 16) === tx && Math.floor(c.y / 16) === ty)) {
              list.push({ x: px, y: py });
            }
            next.wCoins = list;
            break;
          }
          case 'yoshi': {
            const list = next.yoshis ? [...next.yoshis] : [];
            if (!list.some(y => Math.floor(y.x / 16) === tx && Math.floor(y.y / 16) === ty)) {
              list.push({ x: px, y: py });
            }
            next.yoshis = list;
            break;
          }
          case 'key': {
            const list = next.carryables ? [...next.carryables] : [];
            list.push({ kind: 'key', x: px, y: py });
            next.carryables = list;
            break;
          }
          case 'keyhole': {
            const list = next.keyholes ? [...next.keyholes] : [];
            list.push({ x: px, y: py });
            next.keyholes = list;
            break;
          }
          case 'checkpoint': {
            const list = next.checkpoints ? [...next.checkpoints] : [];
            list.push({ x: px, respawnPos: { x: px, y: py }, visible: true });
            next.checkpoints = list;
            break;
          }
          case 'enemy':
            next.enemies = next.enemies.filter(e => Math.floor(e.x / 16) !== tx || Math.floor(e.y / 16) !== ty);
            next.enemies.push({ type: selectedBrush.enemyType, x: px, y: py });
            break;
        }
        return next;
      }, shouldRecord);
    },
    [level.width, level.height, selectedBrush, commitLevel]
  );

  const getCellFromMouse = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const tilePx = Math.round(16 * zoom);
      const tx = Math.floor((e.clientX - rect.left) / tilePx);
      const ty = Math.floor((e.clientY - rect.top) / tilePx);
      if (tx < 0 || tx >= level.width || ty < 0 || ty >= level.height) return null;
      return { tx, ty };
    },
    [zoom, level.width, level.height]
  );

  const handleExportJson = useCallback(() => {
    const json = serializeLevelToFileJson(level);
    const filename = getExportLevelFilename(level.name || 'sandbox-mapa');
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('ok', `Mapa exportado para ${filename}`);
  }, [level, showToast]);

  const handleCopyJson = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(exportedJsonText);
      setCopiedJson(true);
      showToast('ok', 'JSON copiado para a área de transferência.');
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      showToast('err', 'Não foi possível copiar automaticamente. Use a aba JSON.');
    }
  }, [exportedJsonText, showToast]);

  const handleImportJsonFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = parseImportedLevelFile(text);
        commitLevel(() => ({ ...parsed, isCustom: true }));
        setJsonDraft(serializeLevelToFileJson(parsed));
        showToast('ok', `Mapa "${parsed.name}" importado no Sandbox.`);
      } catch (err) {
        showToast('err', err instanceof Error ? err.message : 'Arquivo JSON inválido.');
      }
    },
    [commitLevel, showToast]
  );

  const handleApplyJsonDraft = useCallback(() => {
    try {
      const parsed = parseImportedLevelFile(jsonDraft);
      commitLevel(() => ({ ...parsed, isCustom: true }));
      setJsonError(null);
      showToast('ok', 'Alterações JSON aplicadas ao Sandbox.');
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : 'JSON inválido para mapa.');
    }
  }, [jsonDraft, commitLevel, showToast]);

  const handleAutoRepair = useCallback(() => {
    const res = repairLevelConfigurationDefects(level);
    if (res.fixesApplied.length === 0) {
      showToast('ok', 'Nenhum defeito automático encontrado nas configurações.');
      return;
    }
    commitLevel(() => res.level);
    showToast('ok', `${res.fixesApplied.length} correção(ões) aplicada(s) automaticamente.`);
  }, [level, commitLevel, showToast]);

  const handleCreateTemplate = useCallback(() => {
    const next = createBlankCustomLevel(`SANDBOX ${newTemplateTheme.toUpperCase().slice(0, 8)}`, newTemplateTheme, 60);
    next.isCustom = true;
    next.biomeLabel = 'SANDBOX DO JOGADOR';
    commitLevel(() => next);
    setActiveTab('canvas');
    showToast('ok', `Novo mapa sandbox (${newTemplateTheme}) criado.`);
  }, [newTemplateTheme, commitLevel, showToast]);

  const handleResizeWidth = useCallback(
    (nextWidthRaw: number) => {
      const targetW = Math.max(20, Math.min(720, Math.floor(nextWidthRaw)));
      commitLevel(prev => {
        const nextTiles = prev.tiles.map((row, y) => {
          const out = row.slice(0, targetW);
          while (out.length < targetW) {
            out.push(
              y >= 13
                ? { type: prev.theme === 'underground' ? 'underground_ground' : 'ground', content: 'none', bumpOffset: 0, bumpVel: 0 }
                : null
            );
          }
          return out;
        });
        return {
          ...prev,
          width: targetW,
          tiles: nextTiles,
        };
      });
    },
    [commitLevel]
  );

  const jumpToTile = useCallback(
    (tx: number) => {
      setActiveTab('canvas');
      window.setTimeout(() => {
        if (scrollWrapRef.current) {
          const tilePx = Math.round(16 * zoom);
          scrollWrapRef.current.scrollLeft = Math.max(0, tx * tilePx - 180);
        }
      }, 30);
    },
    [zoom]
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[140] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-7xl h-[92vh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Header */}
        <div className="px-4 py-3 bg-slate-950/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <Box className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-white truncate">
                  Sandbox de Mapas
                </h2>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-700/60 text-emerald-300">
                  SMT.12.C.1631.7EA
                </span>
                {auditReport.status === 'ok' ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-600/50 text-emerald-300">
                    <CheckCircle2 className="w-3 h-3" /> Válido
                  </span>
                ) : auditReport.status === 'error' ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-600/60 text-rose-300">
                    <XCircle className="w-3 h-3" /> {auditReport.errorsCount} erro(s)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-600/60 text-amber-300">
                    <AlertTriangle className="w-3 h-3" /> {auditReport.warningsCount} aviso(s)
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {level.name} · {level.width}×{level.height} blocos · {totalBlocks} tiles · {level.enemies.length} inimigos · Sem login obrigatório
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportJsonFile}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-sky-400" />
              Importar JSON
            </button>
            <button
              type="button"
              onClick={handleCopyJson}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-300" />}
              {copiedJson ? 'Copiado' : 'Copiar JSON'}
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar JSON
            </button>
            <button
              type="button"
              onClick={() => onPlayLevel(cloneLevelData(level), { immortality: true })}
              className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Testar Fase
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar Sandbox"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Notice banner */}
        {notice && (
          <div
            className={`px-4 py-1.5 text-xs font-medium border-b flex items-center gap-2 ${
              notice.type === 'ok'
                ? 'bg-emerald-950/70 border-emerald-700/60 text-emerald-200'
                : 'bg-rose-950/70 border-rose-700/60 text-rose-200'
            }`}
          >
            {notice.type === 'ok' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Tab Bar + Template Loader */}
        <div className="px-4 py-2 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'canvas', label: 'Visual', icon: Grid3X3 },
                { id: 'settings', label: 'Configurações', icon: SlidersHorizontal },
                { id: 'json', label: 'JSON Bruto', icon: Code2 },
                {
                  id: 'diagnostics',
                  label: `Diagnóstico (${auditReport.errorsCount + auditReport.warningsCount})`,
                  icon: ShieldCheck,
                },
              ] as const
            ).map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition ${
                    isActive
                      ? 'bg-sky-600/25 border border-sky-400/60 text-sky-200'
                      : 'bg-slate-800/70 hover:bg-slate-800 border border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-950/60 border border-slate-700/70 rounded-lg p-1">
              <select
                value={newTemplateTheme}
                onChange={e => setNewTemplateTheme(e.target.value as LevelTheme)}
                aria-label="Tema do novo mapa"
                className="bg-transparent text-xs text-slate-200 px-1.5 py-0.5 focus:outline-none"
              >
                {SANDBOX_THEMES.map(t => (
                  <option key={t.id} value={t.id} className="bg-slate-900 text-slate-100">
                    {t.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleCreateTemplate}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-emerald-300 flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Novo
              </button>
            </div>

            <select
              defaultValue=""
              onChange={e => {
                const val = e.target.value;
                e.target.value = '';
                if (!val) return;
                if (val.startsWith('custom:')) {
                  const found = customLevels.find(c => c.id === val.slice(7));
                  if (found) {
                    commitLevel(() => ({ ...cloneLevelData(found), isCustom: true }));
                    showToast('ok', `Cópia de "${found.name}" carregada no Sandbox.`);
                  }
                } else if (val.startsWith('hex:')) {
                  const entry = HEX_LEVEL_LIST.find(h => h.hexId === val.slice(4));
                  if (entry) {
                    const loaded = entry.loadLevel();
                    commitLevel(() => ({ ...cloneLevelData(loaded), isCustom: true }));
                    showToast('ok', `Base HEX ${entry.hexId} carregada no Sandbox.`);
                  }
                }
              }}
              aria-label="Clonar mapa existente no Sandbox"
              className="bg-slate-950/70 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 max-w-[200px]"
            >
              <option value="">Clonar base...</option>
              {customLevels.length > 0 && (
                <optgroup label="Meus Mapas">
                  {customLevels.map(c => (
                    <option key={c.id} value={`custom:${c.id}`}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Mapas Oficiais HEX">
                {HEX_LEVEL_LIST.slice(0, 40).map(h => (
                  <option key={h.hexId} value={`hex:${h.hexId}`}>
                    {h.hexId} · {h.label.slice(0, 24)}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        </div>

        {/* Main body */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Palette (only visible on canvas tab) */}
          {activeTab === 'canvas' && (
            <aside className="w-56 shrink-0 bg-slate-950/65 border-r border-slate-800 overflow-y-auto p-3 space-y-4">
              {SANDBOX_BRUSH_GROUPS.map(group => (
                <div key={group.group} className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {group.group}
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {group.brushes.map(brush => {
                      const isSel = selectedBrush === brush;
                      return (
                        <button
                          key={brush.label}
                          type="button"
                          onClick={() => setSelectedBrush(brush)}
                          className={`px-2 py-1.5 rounded-lg border text-left text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition ${
                            isSel
                              ? 'bg-sky-600/25 border-sky-400 text-white'
                              : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0 border border-black/40"
                            style={{ backgroundColor: brush.color }}
                          />
                          <span className="truncate">{brush.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div className="pt-2 border-t border-slate-800 text-[10px] text-slate-400 leading-relaxed">
                Clique e arraste para pintar. Botão direito apaga rapidamente. Use Ctrl+Z / Ctrl+Y para desfazer ou refazer.
              </div>
            </aside>
          )}

          {/* Center Workspace */}
          <main className="flex-1 min-w-0 flex flex-col bg-slate-950/40 overflow-hidden">
            {activeTab === 'canvas' && (
              <>
                <div className="px-3 py-1.5 border-b border-slate-800 bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">Pincel:</span>
                    <span className="font-semibold text-sky-300 flex items-center gap-1">
                      {selectedBrush.kind === 'erase' ? (
                        <Eraser className="w-3.5 h-3.5" />
                      ) : selectedBrush.kind === 'flagpole' ? (
                        <Flag className="w-3.5 h-3.5" />
                      ) : null}
                      {selectedBrush.label}
                    </span>
                    {hoverCell && (
                      <span className="font-mono text-[11px] text-slate-400 ml-2">
                        ({hoverCell.tx}, {hoverCell.ty}) · px ({hoverCell.tx * 16}, {hoverCell.ty * 16})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowGrid(v => !v)}
                      className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                        showGrid
                          ? 'bg-slate-800 border-sky-500/60 text-sky-200'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      Grade
                    </button>
                    <select
                      value={zoom}
                      onChange={e => setZoom(Number(e.target.value))}
                      aria-label="Zoom do canvas"
                      className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-200"
                    >
                      <option value={1}>Zoom 1x</option>
                      <option value={1.5}>Zoom 1.5x</option>
                      <option value={2}>Zoom 2x</option>
                    </select>
                    <div className="hidden md:flex items-center gap-1">
                      {Array.from({ length: Math.min(8, Math.ceil(level.width / 16)) }, (_, sIdx) => (
                        <button
                          key={sIdx}
                          type="button"
                          onClick={() => jumpToTile(sIdx * 16 + 2)}
                          className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono text-slate-300 cursor-pointer"
                        >
                          T{String(sIdx).padStart(2, '0')}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div
                  ref={scrollWrapRef}
                  className="flex-1 overflow-auto p-4 flex items-start"
                  onMouseUp={() => {
                    isPaintingRef.current = false;
                    undoPushedThisStrokeRef.current = false;
                  }}
                  onMouseLeave={() => {
                    isPaintingRef.current = false;
                    undoPushedThisStrokeRef.current = false;
                    setHoverCell(null);
                  }}
                >
                  <canvas
                    ref={canvasRef}
                    onContextMenu={e => e.preventDefault()}
                    onMouseDown={e => {
                      const cell = getCellFromMouse(e);
                      if (!cell) return;
                      isPaintingRef.current = true;
                      paintButtonRef.current = e.button;
                      undoPushedThisStrokeRef.current = false;
                      applyBrushAt(cell.tx, cell.ty, e.button === 2);
                    }}
                    onMouseMove={e => {
                      const cell = getCellFromMouse(e);
                      setHoverCell(cell);
                      if (isPaintingRef.current && cell) {
                        applyBrushAt(cell.tx, cell.ty, paintButtonRef.current === 2);
                      }
                    }}
                    className="border border-slate-700 rounded shadow-lg cursor-crosshair shrink-0"
                  />
                </div>
              </>
            )}

            {activeTab === 'settings' && (
              <div className="flex-1 overflow-y-auto p-6">
                <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Nome do Mapa</label>
                    <input
                      type="text"
                      maxLength={16}
                      value={level.name}
                      onChange={e =>
                        commitLevel(prev => ({ ...prev, name: e.target.value.toUpperCase() }), false)
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Rótulo do Bioma</label>
                    <input
                      type="text"
                      maxLength={48}
                      value={level.biomeLabel ?? ''}
                      onChange={e =>
                        commitLevel(prev => ({ ...prev, biomeLabel: e.target.value }), false)
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Tema</label>
                    <select
                      value={level.theme}
                      onChange={e => {
                        const nextTheme = e.target.value as LevelTheme;
                        commitLevel(prev => ({
                          ...prev,
                          theme: nextTheme,
                          bgColor: THEME_DEFAULT_BG[nextTheme] || prev.bgColor,
                        }));
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                    >
                      {SANDBOX_THEMES.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Largura (blocos · 20 a 720)</label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={20}
                        max={720}
                        value={level.width}
                        onChange={e => handleResizeWidth(Number(e.target.value || 40))}
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Tempo Limite (60 a 999s)</label>
                    <input
                      type="number"
                      min={60}
                      max={999}
                      value={level.timeLimit}
                      onChange={e =>
                        commitLevel(
                          prev => ({
                            ...prev,
                            timeLimit: Math.max(60, Math.min(999, Math.round(Number(e.target.value) || 300))),
                          }),
                          false
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Cor do Céu (HEX)</label>
                    <div className="flex gap-2">
                      <input
                        type="color"
                        value={/^#[0-9a-fA-F]{6}$/.test(level.bgColor) ? level.bgColor : '#5c94fc'}
                        onChange={e => commitLevel(prev => ({ ...prev, bgColor: e.target.value }), false)}
                        className="w-12 h-10 rounded bg-slate-900 border border-slate-700 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={level.bgColor}
                        onChange={e => commitLevel(prev => ({ ...prev, bgColor: e.target.value }), false)}
                        className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm font-mono text-white"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Código HEX (Opcional)</label>
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="Ex: 0120"
                      value={level.hexId ?? ''}
                      onChange={e => {
                        const raw = e.target.value.trim();
                        commitLevel(
                          prev => ({
                            ...prev,
                            hexId: raw ? normalizeHexLevelCode(raw) || raw.toUpperCase() : undefined,
                          }),
                          false
                        );
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm font-mono text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Auto-Scroll</label>
                    <select
                      value={level.autoScroll ?? 'none'}
                      onChange={e =>
                        commitLevel(prev => ({ ...prev, autoScroll: e.target.value as AutoScrollMode }), false)
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                    >
                      <option value="none">Desativado</option>
                      <option value="slow">Lento</option>
                      <option value="medium">Médio</option>
                      <option value="fast">Rápido</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Vento</label>
                    <select
                      value={level.windMode ?? 'none'}
                      onChange={e =>
                        commitLevel(prev => ({ ...prev, windMode: e.target.value as WindMode }), false)
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                    >
                      <option value="none">Nenhum</option>
                      <option value="left">Esquerda</option>
                      <option value="right">Direita</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Paralaxe</label>
                    <select
                      value={level.bgParallaxMode ?? 'normal'}
                      onChange={e =>
                        commitLevel(prev => ({ ...prev, bgParallaxMode: e.target.value as BgParallaxMode }), false)
                      }
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
                    >
                      <option value="normal">Normal</option>
                      <option value="fixed">Fixo</option>
                      <option value="fast">Rápido</option>
                    </select>
                  </div>

                  <div className="md:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                    {(
                      [
                        ['isWaterLevel', 'Modo Água'],
                        ['noTimeLimit', 'Sem Tempo'],
                        ['lowGravity', 'Gravidade Baixa'],
                        ['slipperyFloor', 'Piso Escorregadio'],
                        ['darknessMode', 'Escuridão'],
                        ['lockLeftScroll', 'Travar Scroll Esq.'],
                        ['useBonusBackdrop', 'Fundo Bônus'],
                      ] as const
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-slate-200 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(level[key])}
                          onChange={e => commitLevel(prev => ({ ...prev, [key]: e.target.checked }), false)}
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'json' && (
              <div className="flex-1 flex flex-col p-4 gap-2 min-h-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-400">
                    Edite diretamente o JSON do mapa. Clique em <strong className="text-slate-200">Aplicar JSON</strong> para atualizar o Sandbox ou <strong className="text-emerald-300">Exportar JSON</strong> para baixar o arquivo.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const parsed = JSON.parse(jsonDraft);
                          setJsonDraft(JSON.stringify(parsed, null, 2));
                          setJsonError(null);
                        } catch (err) {
                          setJsonError(err instanceof Error ? err.message : 'Erro de sintaxe JSON.');
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs cursor-pointer"
                    >
                      Formatar
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyJsonDraft}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer"
                    >
                      Aplicar JSON
                    </button>
                  </div>
                </div>
                {jsonError && (
                  <div className="px-3 py-2 rounded-lg bg-rose-950/70 border border-rose-700 text-xs text-rose-200">
                    Erro no JSON: {jsonError}
                  </div>
                )}
                <textarea
                  value={jsonDraft}
                  onChange={e => {
                    setJsonDraft(e.target.value);
                    setJsonError(null);
                  }}
                  spellCheck={false}
                  className="flex-1 min-h-0 w-full rounded-xl bg-slate-950 border border-slate-700 p-3 font-mono text-xs text-emerald-200 focus:outline-none focus:border-sky-500 resize-none"
                />
              </div>
            )}

            {activeTab === 'diagnostics' && (
              <div className="flex-1 overflow-y-auto p-6">
                <div className="max-w-3xl mx-auto space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-900 border border-slate-700">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        Verificação de Configurações do Mapa
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {auditReport.errorsCount} erro(s), {auditReport.warningsCount} aviso(s), {auditReport.infoCount} info(s) · {auditReport.pipeWarpsCount} warp(s) verificados
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAutoRepair}
                      className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      Corrigir Defeitos Automaticamente
                    </button>
                  </div>

                  {auditReport.defects.length === 0 ? (
                    <div className="p-8 rounded-xl bg-emerald-950/30 border border-emerald-700/50 text-center space-y-2">
                      <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                      <p className="text-sm font-semibold text-emerald-200">
                        Nenhum defeito de configuração encontrado!
                      </p>
                      <p className="text-xs text-slate-400">
                        Dimensões, spawn do Mário, objetivo final, warps e limites de entidades estão 100% válidos e prontos para exportar em JSON.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {auditReport.defects.map((defect, idx) => (
                        <div
                          key={`${defect.code}-${idx}`}
                          className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                            defect.severity === 'error'
                              ? 'bg-rose-950/40 border-rose-700/60 text-rose-100'
                              : defect.severity === 'warning'
                              ? 'bg-amber-950/35 border-amber-700/60 text-amber-100'
                              : 'bg-sky-950/35 border-sky-700/50 text-sky-100'
                          }`}
                        >
                          <div className="space-y-0.5 text-xs">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/30">
                                {defect.code}
                              </span>
                              {defect.autoFixable && (
                                <span className="text-[10px] text-emerald-300 flex items-center gap-0.5">
                                  <Sparkles className="w-3 h-3" /> Auto-corrigível
                                </span>
                              )}
                            </div>
                            <p>{defect.message}</p>
                          </div>
                          {defect.tx !== undefined && (
                            <button
                              type="button"
                              onClick={() => jumpToTile(defect.tx!)}
                              className="px-2 py-1 rounded bg-black/30 hover:bg-black/50 text-[11px] font-mono shrink-0 cursor-pointer"
                            >
                              Ir ({defect.tx},{defect.ty ?? 0})
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </main>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-slate-950/90 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs flex items-center gap-1 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" /> Desfazer
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs flex items-center gap-1 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" /> Refazer
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const cloned = cloneLevelData(level);
                cloned.isCustom = true;
                onSaveToCustomLevels(cloned);
                showToast('ok', `Mapa "${cloned.name}" salvo em Meus Mapas.`);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-slate-100 flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-amber-400" />
              Salvar em Meus Mapas
            </button>
            {onOpenFullEditor && (
              <button
                type="button"
                onClick={() => {
                  const cloned = cloneLevelData(level);
                  cloned.isCustom = true;
                  onSaveToCustomLevels(cloned);
                  onOpenFullEditor(cloned);
                }}
                className="px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-600 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Abrir no Editor Completo
                <ExternalLink className="w-3 h-3 opacity-80" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
