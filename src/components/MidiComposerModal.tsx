/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * R1.07.1D9.00 — Mario Paint-style SNES MIDI Track Editor Modal.
 * Lets creators compose songs from scratch with character/item instrument stamps,
 * import existing .mid files, audition SNES S-DSP notes and looping sequences in
 * real time, apply them directly to any stage, or export valid binary .mid files.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eraser,
  FilePlus2,
  Music,
  Play,
  Repeat,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Check,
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
  MARIO_PAINT_STAMP_BY_ID,
  MARIO_PAINT_STAMPS,
  MarioPaintStampId,
  MidiComposerNote,
  MidiComposerProject,
} from '../game/midiComposer.ts';
import { getRepositoryDefaultMidiBgm, RepoMusicTrack } from '../game/midiRepo.ts';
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

interface ComposerPitchRowProps {
  midiNote: number;
  totalSteps: number;
  rowNotes?: Map<number, MidiComposerNote>;
  onCellDown: (step: number, midiNote: number, isDrum: boolean, isRight: boolean) => void;
  onCellEnter: (step: number, midiNote: number, isDrum: boolean) => void;
  onCellContext: (step: number, midiNote: number, isDrum: boolean) => void;
}

const ComposerPitchRow = React.memo<ComposerPitchRowProps>(
  ({ midiNote, totalSteps, rowNotes, onCellDown, onCellEnter, onCellContext }) => {
    const sharp = isSharpMidiNote(midiNote);
    const isC = midiNote % 12 === 0;
    const isStaffLine = STAFF_LINE_NOTES.has(midiNote);
    const noteLabel = formatMidiNoteName(midiNote);

    return (
      <div
        style={{ height: ROW_H }}
        className={`flex border-b ${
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

        <div className="flex relative">
          {Array.from({ length: totalSteps }, (_, step) => {
            const placed = rowNotes?.get(step);
            const isBarStart = step % 16 === 0;
            const isBeatStart = step % 4 === 0;
            const stamp = placed ? MARIO_PAINT_STAMP_BY_ID.get(placed.stampId) : undefined;

            return (
              <div
                key={step}
                style={{ width: CELL_W, height: ROW_H }}
                onMouseDown={e => {
                  e.preventDefault();
                  onCellDown(step, midiNote, false, e.button === 2);
                }}
                onMouseEnter={() => onCellEnter(step, midiNote, false)}
                onContextMenu={e => {
                  e.preventDefault();
                  onCellContext(step, midiNote, false);
                }}
                className={`shrink-0 relative border-r flex items-center justify-center cursor-crosshair ${
                  isBarStart
                    ? 'border-stone-600/80'
                    : isBeatStart
                      ? 'border-stone-700/70'
                      : 'border-stone-800/40'
                } ${sharp ? 'bg-black/25' : ''}`}
              >
                {placed && stamp && (
                  <div
                    style={{
                      width: Math.max(CELL_W - 2, placed.durationSteps * CELL_W - 3),
                      borderColor: stamp.color,
                      backgroundColor: `${stamp.color}2e`,
                    }}
                    className="absolute left-[1px] top-[1px] bottom-[1px] z-10 rounded border flex items-center pl-0.5 pointer-events-none shadow-sm"
                  >
                    <StampPixelIcon stampId={stamp.id} size={14} />
                  </div>
                )}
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
  rowNotes?: Map<number, MidiComposerNote>;
  onCellDown: (step: number, midiNote: number, isDrum: boolean, isRight: boolean) => void;
  onCellEnter: (step: number, midiNote: number, isDrum: boolean) => void;
  onCellContext: (step: number, midiNote: number, isDrum: boolean) => void;
}

const ComposerDrumRow = React.memo<ComposerDrumRowProps>(
  ({ lane, totalSteps, rowNotes, onCellDown, onCellEnter, onCellContext }) => (
    <div style={{ height: DRUM_ROW_H }} className="flex border-b border-stone-800/80">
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

      <div className="flex">
        {Array.from({ length: totalSteps }, (_, step) => {
          const placed = rowNotes?.get(step);
          const isBarStart = step % 16 === 0;
          const isBeatStart = step % 4 === 0;

          return (
            <div
              key={step}
              style={{ width: CELL_W, height: DRUM_ROW_H }}
              onMouseDown={e => {
                e.preventDefault();
                onCellDown(step, lane.midiNote, true, e.button === 2);
              }}
              onMouseEnter={() => onCellEnter(step, lane.midiNote, true)}
              onContextMenu={e => {
                e.preventDefault();
                onCellContext(step, lane.midiNote, true);
              }}
              className={`shrink-0 border-r flex items-center justify-center cursor-pointer ${
                isBarStart
                  ? 'border-stone-600/80'
                  : isBeatStart
                    ? 'border-stone-700/70'
                    : 'border-stone-800/40'
              }`}
            >
              {placed && (
                <div
                  style={{ backgroundColor: lane.color }}
                  className="w-4 h-4 rounded-sm flex items-center justify-center shadow"
                >
                  <StampPixelIcon stampId="bob_omb" size={12} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  )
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
  const [eraserActive, setEraserActive] = useState(false);
  const [noteDurationSteps, setNoteDurationSteps] = useState<1 | 2 | 4>(2);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pointerPaintingRef = useRef<'paint' | 'erase' | null>(null);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const projectRef = useRef(project);
  projectRef.current = project;
  const loopRef = useRef(loopEnabled);
  loopRef.current = loopEnabled;
  const selectedStampRef = useRef(selectedStamp);
  selectedStampRef.current = selectedStamp;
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

  const setPlayheadVisualStep = useCallback((step: number) => {
    currentStepRef.current = step;
    const x = Math.max(0, step) * CELL_W;
    const tx = `translate3d(${x}px, 0, 0)`;
    if (playheadBarRef.current) {
      playheadBarRef.current.style.transform = tx;
    }
    if (headerPlayheadBarRef.current) {
      headerPlayheadBarRef.current.style.transform = tx;
    }
  }, []);

  // Index notes quickly for O(1) playback scheduling and per-row memoized rendering
  const { noteLookup, notesByStep, melodyRowsMap, drumRowsMap } = useMemo(() => {
    const lookup = new Map<string, MidiComposerNote>();
    const byStep = new Map<number, MidiComposerNote[]>();
    const melodyRows = new Map<number, Map<number, MidiComposerNote>>();
    const drumRows = new Map<number, Map<number, MidiComposerNote>>();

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
      let rowMap = targetGroup.get(n.midiNote);
      if (!rowMap) {
        rowMap = new Map<number, MidiComposerNote>();
        targetGroup.set(n.midiNote, rowMap);
      }
      rowMap.set(n.step, n);
    }

    return {
      noteLookup: lookup,
      notesByStep: byStep,
      melodyRowsMap: melodyRows,
      drumRowsMap: drumRows,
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
    if (initialBgm && initialBgm.notes.length > 0) {
      setProject(customMidiBgmToComposerProject(initialBgm));
      setStatusMessage(`Trilha "${initialBgm.name}" carregada para edição.`);
    } else {
      setProject(createMarioPaintStarterProject(`Trilha ${stageTheme}`));
      setStatusMessage('Modelo Mario Paint carregado — clique ou arraste na pauta para compor!');
    }
  }, [isOpen, initialBgm, stageTheme, stopPlayback, setPlayheadVisualStep]);

  // Global mouseup stops drag-painting
  useEffect(() => {
    const stopDrag = () => {
      pointerPaintingRef.current = null;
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
      const stepSec = 60 / Math.max(40, bpm) / 4;
      const isDrum = note.isDrum || stamp.role === 3;
      const previewNote: MidiBgmNote = {
        t: 0,
        d: Math.max(0.08, Math.min(2.4, note.durationSteps * stepSec * 0.94)),
        m: note.midiNote,
        v: note.velocity,
        r: isDrum ? 3 : stamp.role,
        pan: stamp.pan,
        echo: stamp.echo,
        p: !isDrum && stamp.program > 0 ? stamp.program : undefined,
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

    setPlayheadVisualStep(0);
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
          setPlayheadVisualStep(0);
        }
        return;
      }

      const proj = projectRef.current;
      const bpm = Math.max(40, Math.min(240, proj.bpm || 120));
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
          setPlayheadVisualStep(matchedStep);
        }
      }
      playheadRafRef.current = requestAnimationFrame(updatePlayheadFrame);
    };

    scheduleAhead();
    playIntervalRef.current = window.setInterval(scheduleAhead, 25);
    playheadRafRef.current = requestAnimationFrame(updatePlayheadFrame);
  }, [setPlayheadVisualStep, stopPlayback, triggerStepNotes]);

  const activeStampDef = MARIO_PAINT_STAMP_BY_ID.get(selectedStamp) ?? MARIO_PAINT_STAMPS[0];

  const handleCellAction = useCallback(
    (step: number, midiNote: number, isDrumRow: boolean, forceErase = false) => {
      const currentStamp = selectedStampRef.current;
      const isEraser = eraserActiveRef.current;
      const durSteps = noteDurationStepsRef.current;
      const stampToUse: MarioPaintStampId = isDrumRow ? 'bob_omb' : currentStamp;
      const effectiveDrum = isDrumRow || stampToUse === 'bob_omb';
      const targetMidi = effectiveDrum && !isDrumRow ? 60 : midiNote;
      const key = makeComposerNoteId(step, targetMidi, effectiveDrum);

      if (forceErase || isEraser) {
        setProject(prev => ({
          ...prev,
          notes: prev.notes.filter(n => n.id !== key),
        }));
        return;
      }

      const existing = noteLookupRef.current.get(key);
      if (existing && existing.stampId === stampToUse && existing.durationSteps === durSteps) {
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
      handleCellAction(step, midiNote, isDrumRow, isRight);
    },
    [handleCellAction]
  );

  const handleCellEnter = useCallback(
    (step: number, midiNote: number, isDrumRow: boolean) => {
      if (!pointerPaintingRef.current) return;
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
    const rawTrack = (stageMusicTrack || stageTheme || 'overworld') as RepoMusicTrack;
    const repoBgm = getRepositoryDefaultMidiBgm(rawTrack) ?? getRepositoryDefaultMidiBgm('overworld');
    if (!repoBgm) {
      setStatusMessage('Trilha padrão não encontrada; carregando modelo Mario Paint.');
      setProject(createMarioPaintStarterProject());
      return;
    }
    const imported = customMidiBgmToComposerProject(repoBgm);
    setProject(imported);
    setStatusMessage(`Trilha 16-bit "${repoBgm.name}" carregada na grade (${imported.notes.length} notas).`);
  }, [stageMusicTrack, stageTheme, stopPlayback, setPlayheadVisualStep]);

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
      setStatusMessage(`MIDI "${imported.name}" importado (${imported.notes.length} notas • ${imported.bpm} BPM).`);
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
    stopPlayback();
    const bgm = composerProjectToCustomMidiBgm(project);
    onApplyToStage(bgm);
    onClose();
  };

  const handleTranspose = (semitones: number) => {
    setProject(prev => ({
      ...prev,
      notes: prev.notes.map(n => {
        if (n.isDrum) return n;
        const shifted = Math.max(COMPOSER_MIN_MIDI_NOTE, Math.min(COMPOSER_MAX_MIDI_NOTE, n.midiNote + semitones));
        return {
          ...n,
          midiNote: shifted,
          id: makeComposerNoteId(n.step, shifted, false),
        };
      }),
    }));
  };

  const handleAdjustMeasures = (deltaMeasures: number) => {
    const nextSteps = Math.max(16, Math.min(COMPOSER_MAX_STEPS, project.totalSteps + deltaMeasures * 16));
    setProject(prev => ({
      ...prev,
      totalSteps: nextSteps,
      notes: prev.notes.filter(n => n.step < nextSteps),
    }));
  };

  if (!isOpen) return null;

  const gridWidthPx = project.totalSteps * CELL_W;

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
                R1.07.1D9.00 · Clique ou arraste carimbos na pauta · Botão direito apaga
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
              className="px-2 py-1 rounded bg-stone-900 border border-stone-700 text-amber-100 w-40 focus:outline-none focus:border-fuchsia-400"
            />
            <label className="flex items-center gap-1 bg-stone-900 border border-stone-700 rounded px-2 py-1 text-stone-300">
              <span>BPM</span>
              <input
                type="number"
                min={40}
                max={240}
                value={project.bpm}
                onChange={e => {
                  const val = Math.max(40, Math.min(240, Number(e.target.value) || 120));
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

            <div className="flex items-center border border-stone-700 rounded overflow-hidden bg-stone-900">
              <button
                type="button"
                onClick={() => handleAdjustMeasures(-2)}
                className="px-2 py-1 hover:bg-stone-800 text-stone-300 cursor-pointer"
                title="Remover 2 compassos"
              >
                -2C
              </button>
              <span className="px-2 py-1 text-amber-300 border-x border-stone-700">
                {Math.round(project.totalSteps / 16)} Comp.
              </span>
              <button
                type="button"
                onClick={() => handleAdjustMeasures(2)}
                className="px-2 py-1 hover:bg-stone-800 text-stone-300 cursor-pointer"
                title="Adicionar 2 compassos (até 16)"
              >
                +2C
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
              const selected = !eraserActive && selectedStamp === stamp.id;
              return (
                <button
                  key={stamp.id}
                  type="button"
                  onClick={() => {
                    setSelectedStamp(stamp.id);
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
                setProject(createEmptyComposerProject('Nova Musica SNES', project.bpm, 64));
                setPlayheadVisualStep(0);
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
                setProject(createMarioPaintStarterProject());
                setPlayheadVisualStep(0);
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
              {eraserActive ? 'Borracha' : `${activeStampDef.label} (${activeStampDef.snesInstrument})`}
            </span>
            <span className="mx-2 text-stone-700">|</span>
            <span>{project.notes.length} notas na pauta</span>
          </div>
          <div className="text-cyan-300 truncate max-w-[55%]">{statusMessage}</div>
        </div>

        {/* Main Scrollable Staff & Percussion Grid */}
        <div className="flex-1 overflow-auto bg-[#0d1017] select-none relative">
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

            {/* Sticky Step Header / Measure Bar */}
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
              <div className="flex">
                {Array.from({ length: project.totalSteps }, (_, step) => {
                  const isBarStart = step % 16 === 0;
                  const isBeatStart = step % 4 === 0;
                  return (
                    <div
                      key={step}
                      style={{ width: CELL_W }}
                      onClick={() => {
                        setPlayheadVisualStep(step);
                        triggerStepNotes(step);
                      }}
                      className={`h-6 shrink-0 border-r flex items-center justify-center font-mono text-[10px] cursor-pointer ${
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
                rowNotes={melodyRowsMap.get(midiNote)}
                onCellDown={handleCellDown}
                onCellEnter={handleCellEnter}
                onCellContext={handleCellContext}
              />
            ))}

            {/* Pinned Bottom Percussion Lanes (Channel 9 SPC700) */}
            <div className="sticky bottom-0 z-25 border-t-2 border-rose-500/60 bg-stone-950">
              {COMPOSER_DRUM_LANES.map(lane => (
                <ComposerDrumRow
                  key={lane.id}
                  lane={lane}
                  totalSteps={project.totalSteps}
                  rowNotes={drumRowsMap.get(lane.midiNote)}
                  onCellDown={handleCellDown}
                  onCellEnter={handleCellEnter}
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
