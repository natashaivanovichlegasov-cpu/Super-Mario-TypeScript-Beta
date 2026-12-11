/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * R1.07.1D9.00 — Mario Paint-style SNES MIDI Track Editor Modal.
 * Lets creators compose songs from scratch with character/item instrument stamps,
 * import existing .mid files (up to 256 measures / 4096 steps), audition SNES S-DSP
 * notes and looping sequences in real time, apply them directly to any stage,
 * or export valid binary .mid files.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Eraser,
  Eye,
  FilePlus2,
  Music,
  Play,
  Repeat,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { SoundEngine } from '../game/audio.ts';
import { triggerDownloadCompiledMidiFile } from '../game/cloudMidi.ts';
import { CustomMidiBgm, MIDI_MAX_FILE_BYTES, MidiBgmNote } from '../game/midiBgm.ts';
import {
  COMPOSER_DRUM_LANES,
  COMPOSER_MAX_MIDI_NOTE,
  COMPOSER_MAX_STEPS,
  COMPOSER_MIN_MIDI_NOTE,
  composerProjectToCustomMidiBgm,
  createEmptyComposerProject,
  createMarioPaintStarterProject,
  customMidiBgmToComposerProject,
  formatMidiNoteName,
  importStandardMidiBytesToComposerProject,
  isSharpMidiNote,
  makeComposerNoteId,
  mapProgramAndRoleToStamp,
  MARIO_PAINT_STAMP_BY_ID,
  MARIO_PAINT_STAMPS,
  MarioPaintStampId,
  MidiComposerNote,
  MidiComposerProject,
} from '../game/midiComposer.ts';
import { getRepositoryDefaultMidiBgm, RepoMusicTrack } from '../game/midiRepo.ts';
import {
  getSnesInstrumentCatalogEntry,
  SNES_INSTRUMENT_CATALOG,
  SnesInstrumentCategory,
} from '../game/snesDsp.ts';
import { LevelTheme } from '../game/types.ts';

interface MidiComposerModalProps {
  isOpen: boolean;
  initialBgm?: CustomMidiBgm;
  stageTheme: LevelTheme;
  stageMusicTrack?: LevelTheme | 'bonus';
  onApplyToStage: (bgm: CustomMidiBgm) => void;
  onClose: () => void;
}

const MELODY_PITCHES: number[] = (() => {
  const list: number[] = [];
  for (let m = COMPOSER_MAX_MIDI_NOTE; m >= COMPOSER_MIN_MIDI_NOTE; m--) {
    list.push(m);
  }
  return list;
})();

const STAFF_LINE_NOTES = new Set<number>([64, 67, 71, 74, 77]); // Treble clef E4 G4 B4 D5 F5

const CELL_W = 28;
const ROW_H = 19;
const DRUM_ROW_H = 22;
const LABEL_W = 104;
const VIRTUAL_CHUNK_STEPS = 16;
const VIRTUAL_OVERSCAN_LEFT = 32;
const VIRTUAL_OVERSCAN_RIGHT = 48;

function formatDurationClock(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getStepFromPointerEvent(
  e: React.MouseEvent<HTMLDivElement>,
  totalSteps: number
): number {
  const rect = e.currentTarget.getBoundingClientRect();
  const relX = e.clientX - rect.left;
  return Math.max(0, Math.min(totalSteps - 1, Math.floor(relX / CELL_W)));
}

function StampPixelIcon({ stampId, size = 16 }: { stampId: MarioPaintStampId; size?: number }) {
  switch (stampId) {
    case 'mushroom':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" style={{ imageRendering: 'pixelated' }}>
          <rect x="4" y="2" width="8" height="2" fill="#ef4444" />
          <rect x="2" y="4" width="12" height="5" fill="#dc2626" />
          <rect x="4" y="4" width="2" height="2" fill="#fff7ed" />
          <rect x="10" y="5" width="2" height="2" fill="#fff7ed" />
          <rect x="7" y="3" width="2" height="2" fill="#fff7ed" />
          <rect x="4" y="9" width="8" height="5" fill="#fde68a" />
          <rect x="6" y="10" width="1" height="2" fill="#181018" />
          <rect x="9" y="10" width="1" height="2" fill="#181018" />
        </svg>
      );
    case 'flower':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" style={{ imageRendering: 'pixelated' }}>
          <rect x="3" y="2" width="10" height="6" fill="#fb923c" />
          <rect x="5" y="3" width="6" height="4" fill="#fde047" />
          <rect x="6" y="4" width="4" height="2" fill="#ffffff" />
          <rect x="7" y="8" width="2" height="6" fill="#22c55e" />
          <rect x="4" y="10" width="3" height="2" fill="#16a34a" />
          <rect x="9" y="10" width="3" height="2" fill="#16a34a" />
        </svg>
      );
    case 'star':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" style={{ imageRendering: 'pixelated' }}>
          <rect x="7" y="1" width="2" height="4" fill="#facc15" />
          <rect x="2" y="5" width="12" height="3" fill="#fde047" />
          <rect x="4" y="8" width="8" height="3" fill="#eab308" />
          <rect x="3" y="11" width="4" height="3" fill="#facc15" />
          <rect x="9" y="11" width="4" height="3" fill="#facc15" />
          <rect x="6" y="6" width="1" height="2" fill="#181018" />
          <rect x="9" y="6" width="1" height="2" fill="#181018" />
        </svg>
      );
    case 'coin':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" style={{ imageRendering: 'pixelated' }}>
          <rect x="5" y="2" width="6" height="12" fill="#f59e0b" />
          <rect x="4" y="4" width="8" height="8" fill="#fbbf24" />
          <rect x="7" y="4" width="2" height="8" fill="#fef08a" />
        </svg>
      );
    case 'yoshi':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" style={{ imageRendering: 'pixelated' }}>
          <rect x="3" y="3" width="6" height="5" fill="#22c55e" />
          <rect x="8" y="4" width="6" height="6" fill="#4ade80" />
          <rect x="5" y="2" width="3" height="3" fill="#ffffff" />
          <rect x="6" y="3" width="1" height="1" fill="#181018" />
          <rect x="3" y="8" width="6" height="4" fill="#ffffff" />
          <rect x="2" y="5" width="2" height="3" fill="#ef4444" />
        </svg>
      );
    case 'goomba':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" style={{ imageRendering: 'pixelated' }}>
          <rect x="4" y="2" width="8" height="3" fill="#b45309" />
          <rect x="2" y="5" width="12" height="5" fill="#d97706" />
          <rect x="4" y="6" width="2" height="3" fill="#ffffff" />
          <rect x="10" y="6" width="2" height="3" fill="#ffffff" />
          <rect x="5" y="7" width="1" height="2" fill="#181018" />
          <rect x="10" y="7" width="1" height="2" fill="#181018" />
          <rect x="5" y="10" width="6" height="3" fill="#fde68a" />
          <rect x="3" y="13" width="4" height="2" fill="#451a03" />
          <rect x="9" y="13" width="4" height="2" fill="#451a03" />
        </svg>
      );
    case 'koopa':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" style={{ imageRendering: 'pixelated' }}>
          <rect x="8" y="2" width="5" height="5" fill="#fde047" />
          <rect x="10" y="3" width="1" height="2" fill="#181018" />
          <rect x="3" y="6" width="7" height="7" fill="#22c55e" />
          <rect x="4" y="7" width="5" height="5" fill="#86efac" />
          <rect x="3" y="13" width="4" height="2" fill="#f97316" />
          <rect x="8" y="13" width="4" height="2" fill="#f97316" />
        </svg>
      );
    case 'boo':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" style={{ imageRendering: 'pixelated' }}>
          <rect x="4" y="2" width="8" height="11" fill="#f5f3ff" />
          <rect x="2" y="4" width="12" height="7" fill="#ede9fe" />
          <rect x="5" y="5" width="2" height="2" fill="#181018" />
          <rect x="9" y="5" width="2" height="2" fill="#181018" />
          <rect x="6" y="9" width="4" height="3" fill="#db2777" />
        </svg>
      );
    case 'feather':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" style={{ imageRendering: 'pixelated' }}>
          <rect x="8" y="2" width="5" height="3" fill="#22d3ee" />
          <rect x="5" y="4" width="6" height="4" fill="#67e8f9" />
          <rect x="4" y="7" width="5" height="4" fill="#facc15" />
          <rect x="3" y="11" width="3" height="3" fill="#fef08a" />
        </svg>
      );
    case 'blue_shell':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" style={{ imageRendering: 'pixelated' }}>
          <rect x="4" y="4" width="8" height="4" fill="#3b82f6" />
          <rect x="2" y="7" width="12" height="5" fill="#2563eb" />
          <rect x="5" y="6" width="6" height="3" fill="#93c5fd" />
          <rect x="2" y="11" width="12" height="2" fill="#f8fafc" />
        </svg>
      );
    case 'question_block':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" style={{ imageRendering: 'pixelated' }}>
          <rect x="2" y="2" width="12" height="12" fill="#f59e0b" />
          <rect x="3" y="3" width="10" height="10" fill="#fbbf24" />
          <rect x="6" y="4" width="4" height="2" fill="#ffffff" />
          <rect x="8" y="6" width="2" height="2" fill="#ffffff" />
          <rect x="7" y="8" width="2" height="2" fill="#ffffff" />
          <rect x="7" y="11" width="2" height="1" fill="#ffffff" />
        </svg>
      );
    case 'bob_omb':
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" style={{ imageRendering: 'pixelated' }}>
          <rect x="7" y="1" width="2" height="3" fill="#facc15" />
          <rect x="4" y="4" width="8" height="9" fill="#1e293b" />
          <rect x="3" y="6" width="10" height="5" fill="#0f172a" />
          <rect x="5" y="7" width="2" height="3" fill="#f8fafc" />
          <rect x="9" y="7" width="2" height="3" fill="#f8fafc" />
          <rect x="4" y="13" width="3" height="2" fill="#fb923c" />
          <rect x="9" y="13" width="3" height="2" fill="#fb923c" />
        </svg>
      );
  }
}

interface VerticalGridOverlayProps {
  totalSteps: number;
  renderStartStep: number;
  renderEndStep: number;
}

const VerticalGridOverlay = React.memo<VerticalGridOverlayProps>(
  ({ totalSteps, renderStartStep, renderEndStep }) => {
    const start = Math.max(0, renderStartStep);
    const end = Math.min(totalSteps - 1, renderEndStep);
    const lines: React.ReactNode[] = [];
    for (let step = start; step <= end; step++) {
      const isBarEnd = (step + 1) % 16 === 0;
      const isBeatEnd = (step + 1) % 4 === 0;
      lines.push(
        <div
          key={step}
          style={{ left: step * CELL_W, width: CELL_W }}
          className={`absolute top-0 bottom-0 border-r ${
            isBarEnd
              ? 'border-stone-500/75'
              : isBeatEnd
                ? 'border-stone-700/70'
                : 'border-stone-800/45'
          }`}
        />
      );
    }
    return (
      <div
        style={{ left: LABEL_W, width: totalSteps * CELL_W }}
        className="pointer-events-none absolute top-0 bottom-0 z-0"
      >
        {lines}
      </div>
    );
  }
);

interface ComposerPitchRowProps {
  midiNote: number;
  totalSteps: number;
  renderStartStep: number;
  renderEndStep: number;
  rowNotes?: MidiComposerNote[];
  onCellDown: (step: number, midiNote: number, isDrum: boolean, isRight: boolean) => void;
  onCellMove: (step: number, midiNote: number, isDrum: boolean) => void;
  onCellContext: (step: number, midiNote: number, isDrum: boolean) => void;
}

const ComposerPitchRow = React.memo<ComposerPitchRowProps>(
  ({
    midiNote,
    totalSteps,
    renderStartStep,
    renderEndStep,
    rowNotes,
    onCellDown,
    onCellMove,
    onCellContext,
  }) => {
    const sharp = isSharpMidiNote(midiNote);
    const isC = midiNote % 12 === 0;
    const isStaffLine = STAFF_LINE_NOTES.has(midiNote);
    const noteLabel = formatMidiNoteName(midiNote);
    const gridWidthPx = totalSteps * CELL_W;

    const visibleNotes = useMemo(() => {
      if (!rowNotes || rowNotes.length === 0) return [];
      const minStep = Math.max(0, renderStartStep - 8);
      return rowNotes.filter(
        n => n.step <= renderEndStep && n.step + n.durationSteps >= minStep
      );
    }, [rowNotes, renderStartStep, renderEndStep]);

    return (
      <div
        style={{ height: ROW_H }}
        className={`flex border-b relative z-10 ${
          isC
            ? 'border-cyan-500/40'
            : isStaffLine
              ? 'border-indigo-400/35'
              : 'border-stone-800/70'
        }`}
      >
        <div
          style={{ width: LABEL_W, height: ROW_H }}
          className={`sticky left-0 z-20 shrink-0 px-2 flex items-center justify-between border-r border-stone-700 font-mono text-[10px] ${
            sharp
              ? 'bg-stone-950 text-stone-400'
              : isC
                ? 'bg-stone-800 text-cyan-300 font-bold'
                : 'bg-stone-900 text-stone-200'
          }`}
        >
          <span>{noteLabel}</span>
          {isStaffLine && <span className="text-[9px] text-indigo-400">―</span>}
        </div>

        <div
          style={{ width: gridWidthPx, height: ROW_H }}
          onMouseDown={e => {
            e.preventDefault();
            onCellDown(getStepFromPointerEvent(e, totalSteps), midiNote, false, e.button === 2);
          }}
          onMouseMove={e => {
            if (e.buttons === 0) return;
            onCellMove(getStepFromPointerEvent(e, totalSteps), midiNote, false);
          }}
          onContextMenu={e => {
            e.preventDefault();
            onCellContext(getStepFromPointerEvent(e, totalSteps), midiNote, false);
          }}
          className={`relative shrink-0 cursor-crosshair ${sharp ? 'bg-black/25' : ''}`}
        >
          {visibleNotes.map(placed => {
            const stamp = MARIO_PAINT_STAMP_BY_ID.get(placed.stampId);
            if (!stamp) return null;
            const customEntry =
              typeof placed.customProgram === 'number'
                ? getSnesInstrumentCatalogEntry(
                    placed.customProgram,
                    stamp.role === 1 || stamp.role === 2 ? stamp.role : 0
                  )
                : null;
            const accentColor = customEntry?.color ?? stamp.color;
            return (
              <div
                key={placed.id}
                style={{
                  left: placed.step * CELL_W + 1,
                  width: Math.max(CELL_W - 2, placed.durationSteps * CELL_W - 3),
                  borderColor: accentColor,
                  backgroundColor: `${accentColor}2e`,
                }}
                className="absolute top-[1px] bottom-[1px] z-10 rounded border flex items-center pl-0.5 pointer-events-none shadow-sm"
              >
                <StampPixelIcon stampId={stamp.id} size={14} />
              </div>
            );
          })}
        </div>
      </div>
    );
  }
);

interface ComposerDrumRowProps {
  lane: (typeof COMPOSER_DRUM_LANES)[number];
  totalSteps: number;
  renderStartStep: number;
  renderEndStep: number;
  rowNotes?: MidiComposerNote[];
  onCellDown: (step: number, midiNote: number, isDrum: boolean, isRight: boolean) => void;
  onCellMove: (step: number, midiNote: number, isDrum: boolean) => void;
  onCellContext: (step: number, midiNote: number, isDrum: boolean) => void;
}

const ComposerDrumRow = React.memo<ComposerDrumRowProps>(
  ({
    lane,
    totalSteps,
    renderStartStep,
    renderEndStep,
    rowNotes,
    onCellDown,
    onCellMove,
    onCellContext,
  }) => {
    const gridWidthPx = totalSteps * CELL_W;
    const visibleNotes = useMemo(() => {
      if (!rowNotes || rowNotes.length === 0) return [];
      return rowNotes.filter(
        n => n.step >= renderStartStep && n.step <= renderEndStep
      );
    }, [rowNotes, renderStartStep, renderEndStep]);

    return (
      <div style={{ height: DRUM_ROW_H }} className="flex border-b border-stone-800/80 relative z-10">
        <div
          style={{ width: LABEL_W, height: DRUM_ROW_H }}
          className="sticky left-0 z-30 shrink-0 px-2 bg-stone-900 border-r border-stone-700 flex items-center justify-between font-mono text-[10px]"
        >
          <span className="truncate font-bold" style={{ color: lane.color }}>
            {lane.shortLabel}
          </span>
          <span className="text-[9px] text-stone-400 truncate max-w-[60px]">
            {lane.label.split(' ')[0]}
          </span>
        </div>

        <div
          style={{ width: gridWidthPx, height: DRUM_ROW_H }}
          onMouseDown={e => {
            e.preventDefault();
            onCellDown(getStepFromPointerEvent(e, totalSteps), lane.midiNote, true, e.button === 2);
          }}
          onMouseMove={e => {
            if (e.buttons === 0) return;
            onCellMove(getStepFromPointerEvent(e, totalSteps), lane.midiNote, true);
          }}
          onContextMenu={e => {
            e.preventDefault();
            onCellContext(getStepFromPointerEvent(e, totalSteps), lane.midiNote, true);
          }}
          className="relative shrink-0 cursor-pointer"
        >
          {visibleNotes.map(placed => (
            <div
              key={placed.id}
              style={{
                left: placed.step * CELL_W + (CELL_W - 16) / 2,
                backgroundColor: lane.color,
              }}
              className="absolute top-[3px] w-4 h-4 rounded-sm flex items-center justify-center shadow pointer-events-none"
            >
              <StampPixelIcon stampId="bob_omb" size={12} />
            </div>
          ))}
        </div>
      </div>
    );
  }
);

export const MidiComposerModal: React.FC<MidiComposerModalProps> = ({
  isOpen,
  initialBgm,
  stageTheme,
  stageMusicTrack,
  onApplyToStage,
  onClose,
}) => {
  const [project, setProject] = useState<MidiComposerProject>(() =>
    initialBgm ? customMidiBgmToComposerProject(initialBgm) : createMarioPaintStarterProject()
  );
  const [selectedStamp, setSelectedStamp] = useState<MarioPaintStampId>('mushroom');
  const [selectedProgramOverride, setSelectedProgramOverride] = useState<number | null>(null);
  const [eraserActive, setEraserActive] = useState(false);
  const [noteDurationSteps, setNoteDurationSteps] = useState<1 | 2 | 4>(2);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [followPlayhead, setFollowPlayhead] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [visibleWindow, setVisibleWindow] = useState<{ startStep: number; endStep: number }>({
    startStep: 0,
    endStep: 127,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const gridScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollRafPendingRef = useRef<boolean>(false);
  const pointerPaintingRef = useRef<'paint' | 'erase' | null>(null);
  const lastDragCellRef = useRef<{ step: number; midiNote: number; isDrum: boolean } | null>(null);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const projectRef = useRef(project);
  projectRef.current = project;
  const loopRef = useRef(loopEnabled);
  loopRef.current = loopEnabled;
  const followPlayheadRef = useRef(followPlayhead);
  followPlayheadRef.current = followPlayhead;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const selectedStampRef = useRef(selectedStamp);
  selectedStampRef.current = selectedStamp;
  const selectedProgramOverrideRef = useRef(selectedProgramOverride);
  selectedProgramOverrideRef.current = selectedProgramOverride;
  const eraserActiveRef = useRef(eraserActive);
  eraserActiveRef.current = eraserActive;
  const noteDurationStepsRef = useRef(noteDurationSteps);
  noteDurationStepsRef.current = noteDurationSteps;

  const playIntervalRef = useRef<number | null>(null);
  const playheadRafRef = useRef<number | null>(null);
  const playbackSessionIdRef = useRef<number>(0);
  const currentStepRef = useRef<number>(0);
  const nextScheduleStepRef = useRef<number>(0);
  const nextStepAudioTimeRef = useRef<number>(0);
  const stopAtAudioTimeRef = useRef<number | null>(null);
  const scheduledStepsQueueRef = useRef<Array<{ step: number; audioTime: number }>>([]);
  const playheadBarRef = useRef<HTMLDivElement | null>(null);
  const headerPlayheadBarRef = useRef<HTMLDivElement | null>(null);

  const recomputeVisibleWindow = useCallback((totalStepsOverride?: number) => {
    const total = Math.max(16, totalStepsOverride ?? projectRef.current.totalSteps);
    const scroller = gridScrollRef.current;
    const scrollLeft = scroller ? scroller.scrollLeft : 0;
    const viewportPx = scroller && scroller.clientWidth > 0 ? scroller.clientWidth : 1200;

    const firstVisibleStep = Math.floor(Math.max(0, scrollLeft - LABEL_W) / CELL_W);
    const visibleStepsCount = Math.ceil(viewportPx / CELL_W);
    const chunkBase =
      Math.floor(Math.max(0, firstVisibleStep - VIRTUAL_OVERSCAN_LEFT) / VIRTUAL_CHUNK_STEPS) *
      VIRTUAL_CHUNK_STEPS;
    const startStep = Math.max(0, chunkBase);
    const endStep = Math.min(
      total - 1,
      firstVisibleStep + visibleStepsCount + VIRTUAL_OVERSCAN_RIGHT
    );

    setVisibleWindow(prev =>
      prev.startStep === startStep && prev.endStep === endStep
        ? prev
        : { startStep, endStep }
    );
  }, []);

  const handleGridScroll = useCallback(() => {
    if (scrollRafPendingRef.current) return;
    scrollRafPendingRef.current = true;
    requestAnimationFrame(() => {
      scrollRafPendingRef.current = false;
      recomputeVisibleWindow();
    });
  }, [recomputeVisibleWindow]);

  const setPlayheadVisualStep = useCallback((step: number, allowFollow = false) => {
    currentStepRef.current = step;
    const x = Math.max(0, step) * CELL_W;
    const tx = `translate3d(${x}px, 0, 0)`;
    if (playheadBarRef.current) {
      playheadBarRef.current.style.transform = tx;
    }
    if (headerPlayheadBarRef.current) {
      headerPlayheadBarRef.current.style.transform = tx;
    }
    if (allowFollow && followPlayheadRef.current && gridScrollRef.current) {
      const scroller = gridScrollRef.current;
      const visibleLeft = scroller.scrollLeft;
      const visibleRight = visibleLeft + scroller.clientWidth - LABEL_W - CELL_W * 3;
      if (x < visibleLeft || x > visibleRight) {
        scroller.scrollLeft = Math.max(0, x - CELL_W * 4);
      }
    }
  }, []);

  // Index notes quickly for O(1) playback scheduling and per-row memoized virtualization
  const { noteLookup, notesByStep, melodyRowNotes, drumRowNotes } = useMemo(() => {
    const lookup = new Map<string, MidiComposerNote>();
    const byStep = new Map<number, MidiComposerNote[]>();
    const melodyRows = new Map<number, MidiComposerNote[]>();
    const drumRows = new Map<number, MidiComposerNote[]>();

    for (const n of project.notes) {
      const key = makeComposerNoteId(n.step, n.midiNote, n.isDrum);
      lookup.set(key, n);

      let stepArr = byStep.get(n.step);
      if (!stepArr) {
        stepArr = [];
        byStep.set(n.step, stepArr);
      }
      stepArr.push(n);

      const targetGroup = n.isDrum ? drumRows : melodyRows;
      let rowArr = targetGroup.get(n.midiNote);
      if (!rowArr) {
        rowArr = [];
        targetGroup.set(n.midiNote, rowArr);
      }
      rowArr.push(n);
    }

    return {
      noteLookup: lookup,
      notesByStep: byStep,
      melodyRowNotes: melodyRows,
      drumRowNotes: drumRows,
    };
  }, [project.notes]);

  const noteLookupRef = useRef(noteLookup);
  noteLookupRef.current = noteLookup;
  const notesByStepRef = useRef(notesByStep);
  notesByStepRef.current = notesByStep;

  const stopPlayback = useCallback(
    (stopAudioVoices = true) => {
      playbackSessionIdRef.current += 1;
      if (playIntervalRef.current !== null) {
        window.clearInterval(playIntervalRef.current);
        playIntervalRef.current = null;
      }
      if (playheadRafRef.current !== null) {
        cancelAnimationFrame(playheadRafRef.current);
        playheadRafRef.current = null;
      }
      scheduledStepsQueueRef.current = [];
      stopAtAudioTimeRef.current = null;
      if (stopAudioVoices) {
        SoundEngine.get().stopActiveVoices();
      }
      isPlayingRef.current = false;
      setIsPlaying(false);
    },
    []
  );

  // Sync project cleanly when opening the modal, and release memory + audio voices when closing
  useEffect(() => {
    if (!isOpen) {
      stopPlayback(true);
      setProject(createEmptyComposerProject('Nova Musica SNES', 124, 64));
      return;
    }
    stopPlayback(true);
    setPlayheadVisualStep(0);
    if (gridScrollRef.current) {
      gridScrollRef.current.scrollLeft = 0;
    }
    if (initialBgm && initialBgm.notes.length > 0) {
      const imported = customMidiBgmToComposerProject(initialBgm);
      setProject(imported);
      recomputeVisibleWindow(imported.totalSteps);
      setStatusMessage(
        `Trilha "${initialBgm.name}" carregada (${Math.round(imported.totalSteps / 16)} compassos • ${imported.notes.length} notas).`
      );
    } else {
      const starter = createMarioPaintStarterProject(`Trilha ${stageTheme}`);
      setProject(starter);
      recomputeVisibleWindow(starter.totalSteps);
      setStatusMessage('Modelo Mario Paint carregado — clique ou arraste na pauta para compor!');
    }
  }, [isOpen, initialBgm, stageTheme, stopPlayback, setPlayheadVisualStep, recomputeVisibleWindow]);

  useEffect(() => {
    if (!isOpen) return;
    recomputeVisibleWindow(project.totalSteps);
  }, [isOpen, project.totalSteps, recomputeVisibleWindow]);

  useEffect(() => {
    if (!isOpen) return;
    const onResize = () => recomputeVisibleWindow();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [isOpen, recomputeVisibleWindow]);

  // Global mouseup stops drag-painting
  useEffect(() => {
    const stopDrag = () => {
      pointerPaintingRef.current = null;
      lastDragCellRef.current = null;
    };
    window.addEventListener('mouseup', stopDrag);
    return () => window.removeEventListener('mouseup', stopDrag);
  }, []);

  useEffect(() => {
    return () => stopPlayback(true);
  }, [stopPlayback]);

  const auditionComposerNote = useCallback(
    (note: MidiComposerNote, bpmOverride?: number, targetAudioTime?: number) => {
      const stamp = MARIO_PAINT_STAMP_BY_ID.get(note.stampId) ?? MARIO_PAINT_STAMPS[0];
      const bpm = bpmOverride ?? projectRef.current.bpm;
      const stepSec = 60 / Math.max(30, bpm) / 4;
      const isDrum = note.isDrum || stamp.role === 3;
      const hasCustomProg = !isDrum && typeof note.customProgram === 'number' && Number.isFinite(note.customProgram);
      const effectiveProg = isDrum
        ? undefined
        : hasCustomProg
        ? Math.max(0, Math.min(127, Math.round(note.customProgram as number)))
        : stamp.program;
      const effectiveRole: 0 | 1 | 2 | 3 = isDrum
        ? 3
        : hasCustomProg
        ? getSnesInstrumentCatalogEntry(effectiveProg, stamp.role === 1 || stamp.role === 2 ? stamp.role : 0).role
        : stamp.role;
      const previewNote: MidiBgmNote = {
        t: 0,
        d: Math.max(0.08, Math.min(2.4, note.durationSteps * stepSec * 0.94)),
        m: note.midiNote,
        v: note.velocity,
        r: effectiveRole,
        pan: stamp.pan,
        echo: stamp.echo,
        p: !isDrum && effectiveProg !== undefined && effectiveProg >= 0 ? effectiveProg : undefined,
        mod: !isDrum ? stamp.mod : undefined,
      };
      SoundEngine.get().previewSingleMidiNote(previewNote, targetAudioTime);
    },
    []
  );

  const triggerStepNotes = useCallback(
    (stepIdx: number, targetAudioTime?: number) => {
      const proj = projectRef.current;
      const stepNotes = notesByStepRef.current.get(stepIdx);
      if (!stepNotes || stepNotes.length === 0) return;
      for (const n of stepNotes) {
        auditionComposerNote(n, proj.bpm, targetAudioTime);
      }
    },
    [auditionComposerNote]
  );

  const seekStep = useCallback(
    (step: number) => {
      const clamped = Math.max(0, Math.min(projectRef.current.totalSteps - 1, step));
      setPlayheadVisualStep(clamped, false);
      if (isPlayingRef.current) {
        const audioNow = SoundEngine.get().getAudioCurrentTime();
        SoundEngine.get().stopActiveVoices();
        nextScheduleStepRef.current = clamped;
        scheduledStepsQueueRef.current = [];
        stopAtAudioTimeRef.current = null;
        if (audioNow !== null) {
          nextStepAudioTimeRef.current = audioNow + 0.02;
        }
      } else {
        triggerStepNotes(clamped);
      }
    },
    [setPlayheadVisualStep, triggerStepNotes]
  );

  const startPlayback = useCallback(async () => {
    stopPlayback(true);
    const sessionId = playbackSessionIdRef.current;
    const sound = SoundEngine.get();
    sound.stopMusic();

    const ready = await sound.ensureAudioRunning();
    if (!ready || playbackSessionIdRef.current !== sessionId || !isOpenRef.current) {
      if (!ready && playbackSessionIdRef.current === sessionId && isOpenRef.current) {
        setStatusMessage('Áudio suspenso pelo navegador — clique novamente na grade para ativar.');
      }
      return;
    }

    if (sound.getStatus().muted) {
      setStatusMessage('Reproduzindo (áudio do jogo está silenciado no controle de volume).');
    }

    const startAudioTime = sound.getAudioCurrentTime();
    if (startAudioTime === null) return;

    setPlayheadVisualStep(0, true);
    isPlayingRef.current = true;
    setIsPlaying(true);

    nextScheduleStepRef.current = 0;
    nextStepAudioTimeRef.current = startAudioTime + 0.025;
    stopAtAudioTimeRef.current = null;
    scheduledStepsQueueRef.current = [];

    const scheduleAhead = () => {
      if (playbackSessionIdRef.current !== sessionId || !isOpenRef.current) {
        return;
      }
      const now = sound.getAudioCurrentTime();
      if (now === null) {
        stopPlayback(true);
        return;
      }

      if (stopAtAudioTimeRef.current !== null) {
        if (now >= stopAtAudioTimeRef.current) {
          stopPlayback(false);
          setPlayheadVisualStep(0, false);
        }
        return;
      }

      const proj = projectRef.current;
      const bpm = Math.max(30, Math.min(300, proj.bpm || 120));
      const stepSec = 60 / bpm / 4;
      const maxSteps = Math.max(16, proj.totalSteps);

      // Guard against background-tab timer throttling causing a burst of late steps
      if (nextStepAudioTimeRef.current < now - 0.12) {
        nextStepAudioTimeRef.current = now + 0.015;
      }

      const horizon = now + 0.16;
      let stepsScheduled = 0;
      while (nextStepAudioTimeRef.current <= horizon && stepsScheduled < 16) {
        const stepToPlay = nextScheduleStepRef.current;
        const when = nextStepAudioTimeRef.current;
        triggerStepNotes(stepToPlay, when);
        scheduledStepsQueueRef.current.push({ step: stepToPlay, audioTime: when });

        nextStepAudioTimeRef.current += stepSec;
        stepsScheduled++;

        const upcoming = stepToPlay + 1;
        if (upcoming >= maxSteps) {
          if (loopRef.current) {
            nextScheduleStepRef.current = 0;
          } else {
            stopAtAudioTimeRef.current = nextStepAudioTimeRef.current;
            break;
          }
        } else {
          nextScheduleStepRef.current = upcoming;
        }
      }
    };

    const updatePlayheadFrame = () => {
      if (playbackSessionIdRef.current !== sessionId || !isOpenRef.current) {
        return;
      }
      const audioNow = sound.getAudioCurrentTime();
      const queue = scheduledStepsQueueRef.current;
      if (audioNow !== null && queue.length > 0) {
        let matchedStep: number | null = null;
        while (queue.length > 0 && queue[0].audioTime <= audioNow + 0.012) {
          matchedStep = queue.shift()!.step;
        }
        if (matchedStep !== null && matchedStep !== currentStepRef.current) {
          setPlayheadVisualStep(matchedStep, true);
        }
      }
      playheadRafRef.current = requestAnimationFrame(updatePlayheadFrame);
    };

    scheduleAhead();
    playIntervalRef.current = window.setInterval(scheduleAhead, 25);
    playheadRafRef.current = requestAnimationFrame(updatePlayheadFrame);
  }, [setPlayheadVisualStep, stopPlayback, triggerStepNotes]);

  const activeStampDef = MARIO_PAINT_STAMP_BY_ID.get(selectedStamp) ?? MARIO_PAINT_STAMPS[0];
  const activeCustomEntry =
    selectedProgramOverride !== null && activeStampDef.role !== 3
      ? getSnesInstrumentCatalogEntry(
          selectedProgramOverride,
          activeStampDef.role === 1 || activeStampDef.role === 2 ? activeStampDef.role : 0
        )
      : null;

  const instrumentCategoryGroups = useMemo(() => {
    const labels: Record<SnesInstrumentCategory, string> = {
      teclas: 'Teclas & Órgãos',
      guitarras_baixos: 'Guitarras & Baixos',
      cordas: 'Cordas & Coros',
      metais_sopros: 'Metais & Sopros',
      sintetizador: 'Sintetizadores 16-Bit',
      etnico_perc: 'Étnicos & Percussão',
    };
    const order: SnesInstrumentCategory[] = [
      'teclas',
      'guitarras_baixos',
      'cordas',
      'metais_sopros',
      'sintetizador',
      'etnico_perc',
    ];
    return order.map(cat => ({
      category: cat,
      title: labels[cat],
      items: SNES_INSTRUMENT_CATALOG.filter(entry => entry.category === cat),
    }));
  }, []);

  const handleCellAction = useCallback(
    (step: number, midiNote: number, isDrumRow: boolean, forceErase = false) => {
      const currentStamp = selectedStampRef.current;
      const isEraser = eraserActiveRef.current;
      const durSteps = noteDurationStepsRef.current;
      const stampToUse: MarioPaintStampId = isDrumRow ? 'bob_omb' : currentStamp;
      const effectiveDrum = isDrumRow || stampToUse === 'bob_omb';
      const targetMidi = effectiveDrum && !isDrumRow ? 60 : midiNote;
      const customProg =
        !effectiveDrum && selectedProgramOverrideRef.current !== null
          ? selectedProgramOverrideRef.current
          : undefined;
      const key = makeComposerNoteId(step, targetMidi, effectiveDrum);

      if (forceErase || isEraser) {
        setProject(prev => ({
          ...prev,
          notes: prev.notes.filter(n => n.id !== key),
        }));
        return;
      }

      const existing = noteLookupRef.current.get(key);
      if (
        existing &&
        existing.stampId === stampToUse &&
        existing.durationSteps === durSteps &&
        (existing.customProgram ?? null) === (customProg ?? null)
      ) {
        // Toggle off if exact same note clicked
        setProject(prev => ({
          ...prev,
          notes: prev.notes.filter(n => n.id !== key),
        }));
        return;
      }

      const newNote: MidiComposerNote = {
        id: key,
        step,
        midiNote: targetMidi,
        durationSteps: effectiveDrum ? 1 : durSteps,
        stampId: stampToUse,
        velocity: effectiveDrum ? 0.88 : 0.86,
        isDrum: effectiveDrum,
        ...(customProg !== undefined ? { customProgram: customProg } : {}),
      };
      setProject(prev => ({
        ...prev,
        notes: [...prev.notes.filter(n => n.id !== key), newNote],
      }));
      auditionComposerNote(newNote);
    },
    [auditionComposerNote]
  );

  const handleCellDown = useCallback(
    (step: number, midiNote: number, isDrumRow: boolean, isRight: boolean) => {
      pointerPaintingRef.current = isRight || eraserActiveRef.current ? 'erase' : 'paint';
      lastDragCellRef.current = { step, midiNote, isDrum: isDrumRow };
      handleCellAction(step, midiNote, isDrumRow, isRight);
    },
    [handleCellAction]
  );

  const handleCellMove = useCallback(
    (step: number, midiNote: number, isDrumRow: boolean) => {
      if (!pointerPaintingRef.current) return;
      const prev = lastDragCellRef.current;
      if (prev && prev.step === step && prev.midiNote === midiNote && prev.isDrum === isDrumRow) {
        return;
      }
      lastDragCellRef.current = { step, midiNote, isDrum: isDrumRow };
      handleCellAction(step, midiNote, isDrumRow, pointerPaintingRef.current === 'erase');
    },
    [handleCellAction]
  );

  const handleCellContext = useCallback(
    (step: number, midiNote: number, isDrumRow: boolean) => {
      handleCellAction(step, midiNote, isDrumRow, true);
    },
    [handleCellAction]
  );

  const handleLoadStageRepoTheme = useCallback(() => {
    stopPlayback(true);
    setPlayheadVisualStep(0);
    if (gridScrollRef.current) gridScrollRef.current.scrollLeft = 0;
    const rawTrack = (stageMusicTrack || stageTheme || 'overworld') as RepoMusicTrack;
    const repoBgm = getRepositoryDefaultMidiBgm(rawTrack) ?? getRepositoryDefaultMidiBgm('overworld');
    if (!repoBgm) {
      setStatusMessage('Trilha padrão não encontrada; carregando modelo Mario Paint.');
      const starter = createMarioPaintStarterProject();
      setProject(starter);
      recomputeVisibleWindow(starter.totalSteps);
      return;
    }
    const imported = customMidiBgmToComposerProject(repoBgm);
    setProject(imported);
    recomputeVisibleWindow(imported.totalSteps);
    setStatusMessage(
      `Trilha 16-bit "${repoBgm.name}" carregada (${Math.round(imported.totalSteps / 16)} compassos • ${imported.notes.length} notas).`
    );
  }, [stageMusicTrack, stageTheme, stopPlayback, setPlayheadVisualStep, recomputeVisibleWindow]);

  const handleImportMidiFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > MIDI_MAX_FILE_BYTES) {
        throw new Error('Arquivo MIDI excede o limite de 512 KB.');
      }
      stopPlayback(true);
      const buf = await file.arrayBuffer();
      const imported = importStandardMidiBytesToComposerProject(buf, file.name);
      setProject(imported);
      setPlayheadVisualStep(0);
      if (gridScrollRef.current) gridScrollRef.current.scrollLeft = 0;
      recomputeVisibleWindow(imported.totalSteps);
      setStatusMessage(
        `MIDI "${imported.name}" importado (${Math.round(imported.totalSteps / 16)} compassos • ${imported.notes.length} notas • ${imported.bpm} BPM).`
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Falha ao importar arquivo .mid.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportMidi = () => {
    const bgm = composerProjectToCustomMidiBgm(project);
    triggerDownloadCompiledMidiFile(bgm, project.name || 'mario_paint_snes');
    setStatusMessage(`Arquivo "${bgm.name}.mid" exportado com timbres 16-bit SNES!`);
  };

  const handleApply = () => {
    stopPlayback(true);
    const bgm = composerProjectToCustomMidiBgm(project);
    onApplyToStage(bgm);
    onClose();
  };

  const handleTranspose = (semitones: number) => {
    setProject(prev => ({
      ...prev,
      notes: prev.notes.map(n => {
        if (n.isDrum) return n;
        const shifted = Math.max(
          COMPOSER_MIN_MIDI_NOTE,
          Math.min(COMPOSER_MAX_MIDI_NOTE, n.midiNote + semitones)
        );
        return {
          ...n,
          midiNote: shifted,
          id: makeComposerNoteId(n.step, shifted, false),
        };
      }),
    }));
  };

  const handleAdjustMeasures = (deltaMeasures: number) => {
    const nextSteps = Math.max(
      16,
      Math.min(COMPOSER_MAX_STEPS, project.totalSteps + deltaMeasures * 16)
    );
    setProject(prev => ({
      ...prev,
      totalSteps: nextSteps,
      notes: prev.notes.filter(n => n.step < nextSteps),
    }));
  };

  if (!isOpen) return null;

  const gridWidthPx = project.totalSteps * CELL_W;
  const maxMeasures = Math.round(COMPOSER_MAX_STEPS / 16);
  const currentMeasures = Math.round(project.totalSteps / 16);
  const totalDurationSec = project.totalSteps * (60 / Math.max(30, project.bpm) / 4);
  const headerStart = Math.max(0, visibleWindow.startStep);
  const headerEnd = Math.min(project.totalSteps - 1, visibleWindow.endStep);
  const headerSteps: number[] = [];
  for (let s = headerStart; s <= headerEnd; s++) {
    headerSteps.push(s);
  }

  return (
    <div className="fixed inset-0 z-[120] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-[1360px] h-[92vh] bg-stone-950 border-2 border-fuchsia-500/70 rounded-xl shadow-2xl flex flex-col overflow-hidden text-stone-100">
        {/* Top Bar: Title, Transport, Measures, File I/O */}
        <div className="px-3 py-2.5 bg-gradient-to-r from-stone-900 via-fuchsia-950/50 to-stone-900 border-b border-fuchsia-500/40 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-fuchsia-900/70 border border-fuchsia-400/70 flex items-center justify-center">
              <Music className="w-4 h-4 text-fuchsia-300" />
            </div>
            <div>
              <h2 className="font-mono text-sm font-black tracking-wide text-amber-200 uppercase">
                Compositor MIDI SNES — Estilo Mario Paint
              </h2>
              <p className="font-mono text-[10px] text-stone-400">
                R1.07.1D9.00 · Até {maxMeasures} compassos ({COMPOSER_MAX_STEPS} passos) · Botão direito apaga
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
            <input
              type="text"
              value={project.name}
              maxLength={48}
              onChange={e => setProject(prev => ({ ...prev, name: e.target.value }))}
              placeholder="Nome da Trilha"
              className="px-2 py-1 rounded bg-stone-900 border border-stone-700 text-amber-100 w-36 focus:outline-none focus:border-fuchsia-400"
            />
            <label className="flex items-center gap-1 bg-stone-900 border border-stone-700 rounded px-2 py-1 text-stone-300">
              <span>BPM</span>
              <input
                type="number"
                min={30}
                max={300}
                value={project.bpm}
                onChange={e => {
                  const val = Math.max(30, Math.min(300, Number(e.target.value) || 120));
                  setProject(prev => ({ ...prev, bpm: val }));
                }}
                className="w-12 bg-transparent text-cyan-300 font-bold text-right focus:outline-none"
              />
            </label>

            <button
              type="button"
              onClick={isPlaying ? () => stopPlayback(true) : () => void startPlayback()}
              className={`px-3 py-1 rounded font-bold border flex items-center gap-1.5 cursor-pointer transition ${
                isPlaying
                  ? 'bg-rose-700 hover:bg-rose-600 border-rose-400 text-white'
                  : 'bg-emerald-700 hover:bg-emerald-600 border-emerald-400 text-white'
              }`}
            >
              {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Parar' : 'Tocar'}</span>
            </button>

            <button
              type="button"
              onClick={() => setLoopEnabled(v => !v)}
              title="Repetir trilha em loop"
              className={`px-2 py-1 rounded border flex items-center gap-1 cursor-pointer ${
                loopEnabled
                  ? 'bg-cyan-900/80 border-cyan-400 text-cyan-200'
                  : 'bg-stone-900 border-stone-700 text-stone-400'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Loop</span>
            </button>

            <button
              type="button"
              onClick={() => setFollowPlayhead(v => !v)}
              title="Rolar a pauta automaticamente acompanhando a agulha durante a reprodução"
              className={`px-2 py-1 rounded border flex items-center gap-1 cursor-pointer ${
                followPlayhead
                  ? 'bg-amber-900/70 border-amber-400 text-amber-200'
                  : 'bg-stone-900 border-stone-700 text-stone-400'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Seguir</span>
            </button>

            <div className="flex items-center border border-stone-700 rounded overflow-hidden bg-stone-900">
              <button
                type="button"
                onClick={() => handleAdjustMeasures(-8)}
                className="px-1.5 py-1 hover:bg-stone-800 text-stone-400 cursor-pointer border-r border-stone-800"
                title="Remover 8 compassos"
              >
                -8C
              </button>
              <button
                type="button"
                onClick={() => handleAdjustMeasures(-2)}
                className="px-1.5 py-1 hover:bg-stone-800 text-stone-300 cursor-pointer"
                title="Remover 2 compassos"
              >
                -2C
              </button>
              <span className="px-2 py-1 text-amber-300 border-x border-stone-700 whitespace-nowrap">
                {currentMeasures} Comp. · {formatDurationClock(totalDurationSec)}
              </span>
              <button
                type="button"
                onClick={() => handleAdjustMeasures(2)}
                className="px-1.5 py-1 hover:bg-stone-800 text-stone-300 cursor-pointer border-r border-stone-800"
                title={`Adicionar 2 compassos (até ${maxMeasures})`}
              >
                +2C
              </button>
              <button
                type="button"
                onClick={() => handleAdjustMeasures(8)}
                className="px-1.5 py-1 hover:bg-stone-800 text-cyan-300 cursor-pointer"
                title={`Adicionar 8 compassos (até ${maxMeasures})`}
              >
                +8C
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportMidi}
              className="px-2.5 py-1 rounded bg-amber-900/80 hover:bg-amber-800 border border-amber-400/80 text-amber-100 font-bold flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar .MID</span>
            </button>

            <button
              type="button"
              onClick={handleApply}
              className="px-3 py-1 rounded bg-fuchsia-700 hover:bg-fuchsia-600 border border-fuchsia-300 text-white font-bold flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Aplicar na Fase</span>
            </button>

            <button
              type="button"
              onClick={() => {
                stopPlayback(true);
                onClose();
              }}
              className="p-1.5 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-300 cursor-pointer"
              title="Fechar compositor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mario Paint Instrument Stamp Bar & Project Actions */}
        <div className="px-3 py-2 bg-stone-900/95 border-b border-stone-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {MARIO_PAINT_STAMPS.map(stamp => {
              const selected = !eraserActive && selectedStamp === stamp.id && selectedProgramOverride === null;
              return (
                <button
                  key={stamp.id}
                  type="button"
                  onClick={() => {
                    setSelectedStamp(stamp.id);
                    setSelectedProgramOverride(null);
                    setEraserActive(false);
                    auditionComposerNote({
                      id: 'preview',
                      step: 0,
                      midiNote: stamp.role === 3 ? 38 : stamp.role === 1 ? 48 : 72,
                      durationSteps: 2,
                      stampId: stamp.id,
                      velocity: 0.85,
                      isDrum: stamp.role === 3,
                    });
                  }}
                  title={`${stamp.label} — ${stamp.snesInstrument}`}
                  className={`px-2 py-1 rounded border font-mono text-[11px] flex items-center gap-1.5 cursor-pointer transition ${
                    selected
                      ? `${stamp.badgeBg} ring-2 ring-white/80 font-bold`
                      : 'bg-stone-950/80 border-stone-700 text-stone-300 hover:bg-stone-800'
                  }`}
                >
                  <StampPixelIcon stampId={stamp.id} size={15} />
                  <span>{stamp.label}</span>
                </button>
              );
            })}

            <label className="flex items-center gap-1 bg-stone-950 border border-fuchsia-500/50 rounded px-2 py-1 font-mono text-[11px] text-fuchsia-200">
              <span className="text-[10px] text-fuchsia-300 font-bold whitespace-nowrap">
                S-DSP (48):
              </span>
              <select
                aria-label="Selecionar instrumental S-DSP (48 timbres)"
                value={selectedProgramOverride === null ? '' : String(selectedProgramOverride)}
                onChange={e => {
                  const val = e.target.value;
                  if (val === '') {
                    setSelectedProgramOverride(null);
                    return;
                  }
                  const prog = Number(val);
                  if (!Number.isFinite(prog)) return;
                  const entry = getSnesInstrumentCatalogEntry(prog, 0);
                  const mappedStamp = mapProgramAndRoleToStamp(prog, entry.role);
                  setSelectedStamp(mappedStamp);
                  setSelectedProgramOverride(prog);
                  setEraserActive(false);
                  auditionComposerNote({
                    id: 'preview',
                    step: 0,
                    midiNote: entry.role === 1 ? 48 : 72,
                    durationSteps: 2,
                    stampId: mappedStamp,
                    velocity: 0.88,
                    isDrum: false,
                    customProgram: prog,
                  });
                }}
                className="bg-stone-900 text-amber-200 rounded px-1.5 py-0.5 text-[11px] border border-stone-700 focus:outline-none focus:border-fuchsia-400 max-w-[190px] cursor-pointer"
              >
                <option value="">Padrão do Carimbo</option>
                {instrumentCategoryGroups.map(group => (
                  <optgroup key={group.category} label={group.title}>
                    {group.items.map(item => (
                      <option key={item.preset} value={item.gmProgram}>
                        #{item.gmProgram} · {item.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => setEraserActive(v => !v)}
              className={`px-2.5 py-1 rounded border font-mono text-[11px] flex items-center gap-1 cursor-pointer ${
                eraserActive
                  ? 'bg-rose-900 border-rose-400 text-rose-100 font-bold ring-2 ring-rose-300/70'
                  : 'bg-stone-950 border-stone-700 text-stone-300 hover:bg-stone-800'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Borracha</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
            <div className="flex items-center border border-stone-700 rounded overflow-hidden bg-stone-950">
              <span className="px-2 py-1 text-stone-400 border-r border-stone-800">Duração</span>
              {([1, 2, 4] as const).map(dur => (
                <button
                  key={dur}
                  type="button"
                  onClick={() => setNoteDurationSteps(dur)}
                  className={`px-2 py-1 cursor-pointer ${
                    noteDurationSteps === dur
                      ? 'bg-fuchsia-800 text-white font-bold'
                      : 'text-stone-400 hover:bg-stone-800'
                  }`}
                >
                  {dur === 1 ? '1/16' : dur === 2 ? '1/8' : '1/4'}
                </button>
              ))}
            </div>

            <div className="flex items-center border border-stone-700 rounded overflow-hidden bg-stone-950">
              <button
                type="button"
                onClick={() => handleTranspose(1)}
                className="px-1.5 py-1 hover:bg-stone-800 text-stone-300 flex items-center gap-0.5 cursor-pointer"
                title="Transpor +1 semitom"
              >
                <ArrowUp className="w-3 h-3" />+1
              </button>
              <button
                type="button"
                onClick={() => handleTranspose(-1)}
                className="px-1.5 py-1 hover:bg-stone-800 text-stone-300 border-l border-stone-800 flex items-center gap-0.5 cursor-pointer"
                title="Transpor -1 semitom"
              >
                <ArrowDown className="w-3 h-3" />-1
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                stopPlayback(true);
                const emptyProj = createEmptyComposerProject('Nova Musica SNES', project.bpm, 64);
                setProject(emptyProj);
                setPlayheadVisualStep(0);
                if (gridScrollRef.current) gridScrollRef.current.scrollLeft = 0;
                recomputeVisibleWindow(emptyProj.totalSteps);
                setStatusMessage('Pauta limpa — comece sua música do zero!');
              }}
              className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-stone-200 flex items-center gap-1 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Do Zero</span>
            </button>

            <button
              type="button"
              onClick={() => {
                stopPlayback(true);
                const starter = createMarioPaintStarterProject();
                setProject(starter);
                setPlayheadVisualStep(0);
                if (gridScrollRef.current) gridScrollRef.current.scrollLeft = 0;
                recomputeVisibleWindow(starter.totalSteps);
                setStatusMessage('Tema exemplo Mario Paint restaurado!');
              }}
              className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-amber-200 flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Exemplo</span>
            </button>

            <button
              type="button"
              onClick={handleLoadStageRepoTheme}
              className="px-2 py-1 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-cyan-200 flex items-center gap-1 cursor-pointer"
              title="Carregar a trilha 16-bit padrão do bioma atual na pauta"
            >
              <Music className="w-3.5 h-3.5 text-cyan-400" />
              <span>Trilha do Tema</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2 py-1 rounded bg-indigo-950 hover:bg-indigo-900 border border-indigo-400/70 text-indigo-100 flex items-center gap-1 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-indigo-300" />
              <span>Importar .MID</span>
            </button>

            <button
              type="button"
              onClick={() => {
                stopPlayback(true);
                setPlayheadVisualStep(0);
                setProject(prev => ({ ...prev, notes: [] }));
                setStatusMessage('Todas as notas foram apagadas.');
              }}
              title="Limpar todas as notas"
              className="p-1 rounded bg-stone-800 hover:bg-rose-950 border border-stone-700 hover:border-rose-500 text-stone-400 hover:text-rose-200 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".mid,.midi,audio/midi,audio/x-midi"
              onChange={handleImportMidiFile}
              className="hidden"
            />
          </div>
        </div>

        {/* Info Banner */}
        <div className="px-3 py-1 bg-stone-950 border-b border-stone-800 flex items-center justify-between font-mono text-[11px] text-stone-400">
          <div>
            Carimbo ativo:{' '}
            <span className="text-amber-300 font-bold">
              {eraserActive
                ? 'Borracha'
                : activeCustomEntry
                ? `${activeStampDef.label} · ${activeCustomEntry.label} (S-DSP #${activeCustomEntry.gmProgram})`
                : `${activeStampDef.label} (${activeStampDef.snesInstrument})`}
            </span>
            <span className="mx-2 text-stone-700">|</span>
            <span>{project.notes.length} notas na pauta</span>
          </div>
          <div className="text-cyan-300 truncate max-w-[55%]">{statusMessage}</div>
        </div>

        {/* Main Scrollable Staff & Percussion Grid (horizontally virtualized up to 4096 steps) */}
        <div
          ref={gridScrollRef}
          onScroll={handleGridScroll}
          className="flex-1 overflow-auto bg-[#0d1017] select-none relative"
        >
          <div style={{ width: LABEL_W + gridWidthPx }} className="relative">
            {/* GPU-translated vertical Playhead Highlight Bar (0 grid cell re-renders during playback) */}
            <div
              ref={playheadBarRef}
              style={{
                width: CELL_W,
                left: LABEL_W,
                transform: 'translate3d(0px, 0, 0)',
                willChange: 'transform',
              }}
              className="pointer-events-none absolute top-6 bottom-0 z-20 bg-amber-400/15 border-x border-amber-400/50"
            />

            {/* Single virtualized vertical gridlines layer for melodic lanes */}
            <VerticalGridOverlay
              totalSteps={project.totalSteps}
              renderStartStep={visibleWindow.startStep}
              renderEndStep={visibleWindow.endStep}
            />

            {/* Sticky Step Header / Measure Bar (only visible steps rendered) */}
            <div className="sticky top-0 z-30 flex bg-stone-900 border-b border-stone-700 relative">
              <div
                ref={headerPlayheadBarRef}
                style={{
                  width: CELL_W,
                  left: LABEL_W,
                  transform: 'translate3d(0px, 0, 0)',
                  willChange: 'transform',
                }}
                className="pointer-events-none absolute top-0 bottom-0 z-10 bg-amber-400/35 border-x border-amber-300"
              />
              <div
                style={{ width: LABEL_W }}
                className="sticky left-0 z-40 shrink-0 bg-stone-900 border-r border-stone-700 px-2 py-1 font-mono text-[10px] font-bold text-stone-400 uppercase"
              >
                Pauta / Nota
              </div>
              <div style={{ width: gridWidthPx }} className="relative h-6 shrink-0">
                {headerSteps.map(step => {
                  const isBarStart = step % 16 === 0;
                  const isBeatStart = step % 4 === 0;
                  return (
                    <div
                      key={step}
                      style={{ left: step * CELL_W, width: CELL_W }}
                      onClick={() => seekStep(step)}
                      className={`absolute top-0 bottom-0 border-r flex items-center justify-center font-mono text-[10px] cursor-pointer ${
                        isBarStart
                          ? 'bg-stone-800 text-amber-300 font-bold border-stone-500'
                          : isBeatStart
                            ? 'bg-stone-900 text-stone-400 border-stone-700'
                            : 'bg-stone-950 text-stone-600 border-stone-800/70'
                      }`}
                    >
                      {isBarStart ? `C${step / 16 + 1}` : isBeatStart ? `${(step % 16) / 4 + 1}` : '·'}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Melodic Staff Rows (C6 .. C3) */}
            {MELODY_PITCHES.map(midiNote => (
              <ComposerPitchRow
                key={midiNote}
                midiNote={midiNote}
                totalSteps={project.totalSteps}
                renderStartStep={visibleWindow.startStep}
                renderEndStep={visibleWindow.endStep}
                rowNotes={melodyRowNotes.get(midiNote)}
                onCellDown={handleCellDown}
                onCellMove={handleCellMove}
                onCellContext={handleCellContext}
              />
            ))}

            {/* Pinned Bottom Percussion Lanes (Channel 9 SPC700) */}
            <div className="sticky bottom-0 z-25 border-t-2 border-rose-500/60 bg-stone-950 relative">
              <VerticalGridOverlay
                totalSteps={project.totalSteps}
                renderStartStep={visibleWindow.startStep}
                renderEndStep={visibleWindow.endStep}
              />
              {COMPOSER_DRUM_LANES.map(lane => (
                <ComposerDrumRow
                  key={lane.id}
                  lane={lane}
                  totalSteps={project.totalSteps}
                  renderStartStep={visibleWindow.startStep}
                  renderEndStep={visibleWindow.endStep}
                  rowNotes={drumRowNotes.get(lane.midiNote)}
                  onCellDown={handleCellDown}
                  onCellMove={handleCellMove}
                  onCellContext={handleCellContext}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
