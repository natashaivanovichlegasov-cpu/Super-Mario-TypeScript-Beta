/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * R1.07.1D9.00 — Mario Paint-style MIDI Composer data model & bidirectional SMF converter.
 * Supports creating tracks from scratch, importing existing .mid/.midi files into an
 * editable stamp grid, live SNES S-DSP auditioning, and exporting binary .mid files.
 */
import {
  compileCustomMidiBgmToStandardMidiBytes,
  CustomMidiBgm,
  MIDI_RICH_MAX_NOTES,
  MidiBgmNote,
  parseMidiFileRichBgm,
  sanitizeCustomMidiBgm,
} from './midiBgm.ts';
import { getSnesInstrumentCatalogEntry } from './snesDsp.ts';

export type MarioPaintStampId =
  | 'mushroom'
  | 'flower'
  | 'star'
  | 'coin'
  | 'yoshi'
  | 'goomba'
  | 'koopa'
  | 'boo'
  | 'feather'
  | 'blue_shell'
  | 'question_block'
  | 'bob_omb';

export interface MarioPaintStampDef {
  id: MarioPaintStampId;
  label: string;
  snesInstrument: string;
  program: number;
  role: 0 | 1 | 2 | 3;
  color: string;
  badgeBg: string;
  pan: number;
  echo: number;
  mod?: number;
}

export const MARIO_PAINT_STAMPS: readonly MarioPaintStampDef[] = [
  {
    id: 'mushroom',
    label: 'Cogumelo',
    snesInstrument: 'Metais SNES',
    program: 56,
    role: 0,
    color: '#ef4444',
    badgeBg: 'bg-red-950 border-red-400 text-red-200',
    pan: 0.12,
    echo: 0.56,
    mod: 0.16,
  },
  {
    id: 'flower',
    label: 'Flor',
    snesInstrument: 'Flauta / Ocarina',
    program: 73,
    role: 0,
    color: '#fb923c',
    badgeBg: 'bg-orange-950 border-orange-400 text-orange-200',
    pan: -0.14,
    echo: 0.68,
    mod: 0.22,
  },
  {
    id: 'star',
    label: 'Estrela',
    snesInstrument: 'Sinos / Celesta',
    program: 11,
    role: 0,
    color: '#facc15',
    badgeBg: 'bg-yellow-950 border-yellow-400 text-yellow-200',
    pan: 0.24,
    echo: 0.72,
  },
  {
    id: 'coin',
    label: 'Moeda',
    snesInstrument: 'Cravo / Harpa',
    program: 6,
    role: 2,
    color: '#f59e0b',
    badgeBg: 'bg-amber-950 border-amber-400 text-amber-200',
    pan: -0.26,
    echo: 0.58,
  },
  {
    id: 'yoshi',
    label: 'Yoshi',
    snesInstrument: 'Steel Drum',
    program: 114,
    role: 0,
    color: '#34d399',
    badgeBg: 'bg-emerald-950 border-emerald-400 text-emerald-200',
    pan: 0.18,
    echo: 0.56,
  },
  {
    id: 'goomba',
    label: 'Goomba',
    snesInstrument: 'Piano Acústico',
    program: 0,
    role: 2,
    color: '#d97706',
    badgeBg: 'bg-stone-800 border-amber-500 text-amber-100',
    pan: -0.18,
    echo: 0.48,
  },
  {
    id: 'koopa',
    label: 'Koopa',
    snesInstrument: 'Guitarra Overdrive',
    program: 29,
    role: 0,
    color: '#22c55e',
    badgeBg: 'bg-green-950 border-green-400 text-green-200',
    pan: 0.22,
    echo: 0.52,
    mod: 0.24,
  },
  {
    id: 'boo',
    label: 'Boo',
    snesInstrument: 'Coro Fantasma',
    program: 52,
    role: 2,
    color: '#c084fc',
    badgeBg: 'bg-purple-950 border-purple-400 text-purple-200',
    pan: -0.32,
    echo: 0.82,
    mod: 0.28,
  },
  {
    id: 'feather',
    label: 'Pena',
    snesInstrument: 'Cordas Orquestra',
    program: 48,
    role: 2,
    color: '#22d3ee',
    badgeBg: 'bg-cyan-950 border-cyan-400 text-cyan-200',
    pan: 0.30,
    echo: 0.76,
    mod: 0.22,
  },
  {
    id: 'blue_shell',
    label: 'Casco',
    snesInstrument: 'Baixo Synth / Slap',
    program: 36,
    role: 1,
    color: '#60a5fa',
    badgeBg: 'bg-blue-950 border-blue-400 text-blue-200',
    pan: 0,
    echo: 0.12,
  },
  {
    id: 'question_block',
    label: 'Bloco [?]',
    snesInstrument: 'Lead 16-Bit',
    program: 80,
    role: 0,
    color: '#38bdf8',
    badgeBg: 'bg-sky-950 border-sky-400 text-sky-200',
    pan: 0.06,
    echo: 0.50,
    mod: 0.14,
  },
  {
    id: 'bob_omb',
    label: 'Bomba',
    snesInstrument: 'Bateria SPC700 (Ch9)',
    program: 0,
    role: 3,
    color: '#fb7185',
    badgeBg: 'bg-rose-950 border-rose-400 text-rose-200',
    pan: 0,
    echo: 0.14,
  },
] as const;

export const MARIO_PAINT_STAMP_BY_ID = new Map<MarioPaintStampId, MarioPaintStampDef>(
  MARIO_PAINT_STAMPS.map(s => [s.id, s])
);

export interface ComposerDrumLane {
  id: string;
  label: string;
  shortLabel: string;
  midiNote: number;
  color: string;
}

export const COMPOSER_DRUM_LANES: readonly ComposerDrumLane[] = [
  { id: 'kick', label: 'Bumbo (Kick)', shortLabel: 'BMB', midiNote: 36, color: '#f43f5e' },
  { id: 'snare', label: 'Caixa (Snare)', shortLabel: 'CXA', midiNote: 38, color: '#fb923c' },
  { id: 'clap', label: 'Palmas (Clap)', shortLabel: 'PLM', midiNote: 39, color: '#f97316' },
  { id: 'hihat', label: 'Chimbal (HH)', shortLabel: 'HH', midiNote: 42, color: '#facc15' },
  { id: 'tom', label: 'Tom Médio', shortLabel: 'TOM', midiNote: 45, color: '#a3e635' },
  { id: 'bongo', label: 'Bongo Latino', shortLabel: 'BNG', midiNote: 60, color: '#34d399' },
  { id: 'agogo', label: 'Agogô Duplo', shortLabel: 'AGO', midiNote: 67, color: '#2dd4bf' },
  { id: 'cowbell', label: 'Cowbell', shortLabel: 'CWB', midiNote: 56, color: '#38bdf8' },
  { id: 'triangle', label: 'Triângulo', shortLabel: 'TRI', midiNote: 81, color: '#818cf8' },
  { id: 'crash', label: 'Prato (Crash)', shortLabel: 'PRT', midiNote: 49, color: '#c084fc' },
] as const;

export const COMPOSER_MIN_MIDI_NOTE = 48; // C3
export const COMPOSER_MAX_MIDI_NOTE = 84; // C6
export const COMPOSER_DEFAULT_STEPS = 64; // 4 measures of 16 steps (sixteenth grid @ 4 steps/beat)
export const COMPOSER_MAX_STEPS = 4096; // Up to 256 measures to fit full 240s imported MIDIs

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function formatMidiNoteName(midiNote: number): string {
  const m = Math.max(12, Math.min(108, Math.round(midiNote)));
  const octave = Math.floor(m / 12) - 1;
  return `${NOTE_NAMES[m % 12]}${octave}`;
}

export function isSharpMidiNote(midiNote: number): boolean {
  const mod = ((midiNote % 12) + 12) % 12;
  return mod === 1 || mod === 3 || mod === 6 || mod === 8 || mod === 10;
}

export interface MidiComposerNote {
  id: string;
  step: number;
  midiNote: number;
  durationSteps: number;
  stampId: MarioPaintStampId;
  velocity: number;
  isDrum: boolean;
  customProgram?: number;
}

export interface MidiComposerProject {
  name: string;
  bpm: number;
  stepsPerBeat: number;
  totalSteps: number;
  notes: MidiComposerNote[];
}

export function makeComposerNoteId(step: number, midiNote: number, isDrum: boolean): string {
  return `${isDrum ? 'D' : 'M'}:${step}:${midiNote}`;
}

export function createEmptyComposerProject(
  name = 'Nova Musica SNES',
  bpm = 124,
  totalSteps = COMPOSER_DEFAULT_STEPS
): MidiComposerProject {
  const clampedSteps = Math.max(16, Math.min(COMPOSER_MAX_STEPS, Math.round(totalSteps / 16) * 16));
  return {
    name: name.slice(0, 64) || 'Nova Musica SNES',
    bpm: Math.max(30, Math.min(300, Math.round(bpm))),
    stepsPerBeat: 4,
    totalSteps: clampedSteps,
    notes: [],
  };
}

export function createMarioPaintStarterProject(name = 'Tema Mario Paint SNES'): MidiComposerProject {
  const notes: MidiComposerNote[] = [];
  const add = (
    step: number,
    midiNote: number,
    stampId: MarioPaintStampId,
    durationSteps = 2,
    velocity = 0.85,
    isDrum = false
  ) => {
    notes.push({
      id: makeComposerNoteId(step, midiNote, isDrum),
      step,
      midiNote,
      durationSteps,
      stampId,
      velocity,
      isDrum,
    });
  };

  // Cheerful 64-step (4 bars) 16-bit SMW / Mario Paint style motif
  const melody: Array<[number, number, number]> = [
    [0, 72, 2], [2, 76, 2], [4, 79, 2], [8, 76, 2], [10, 72, 2], [12, 74, 4],
    [16, 74, 2], [18, 77, 2], [20, 81, 2], [24, 79, 2], [26, 77, 2], [28, 76, 4],
    [32, 72, 2], [34, 76, 2], [36, 79, 2], [40, 84, 3], [44, 83, 2], [46, 81, 2],
    [48, 79, 2], [50, 77, 2], [52, 76, 2], [54, 74, 2], [56, 72, 6],
  ];
  for (const [st, m, dur] of melody) {
    add(st, m, 'yoshi', dur, 0.9, false);
  }

  const bassSteps: Array<[number, number]> = [
    [0, 48], [4, 55], [8, 48], [12, 55],
    [16, 50], [20, 55], [24, 50], [28, 55],
    [32, 48], [36, 55], [40, 53], [44, 53],
    [48, 55], [52, 50], [56, 48], [60, 55],
  ];
  for (const [st, m] of bassSteps) {
    add(st, m, 'blue_shell', 2, 0.85, false);
  }

  for (let s = 0; s < 64; s += 2) {
    const b = s % 16;
    if (b === 0 || b === 6 || b === 8) add(s, 36, 'bob_omb', 1, 0.86, true);
    if (b === 4 || b === 12) add(s, 38, 'bob_omb', 1, 0.82, true);
    if (b % 4 === 2) add(s, 42, 'bob_omb', 1, 0.56, true);
    if (b === 10 || b === 14) add(s, 60, 'bob_omb', 1, 0.62, true);
  }

  return {
    name,
    bpm: 124,
    stepsPerBeat: 4,
    totalSteps: 64,
    notes,
  };
}

export function mapProgramAndRoleToStamp(program: number | undefined, role: 0 | 1 | 2 | 3): MarioPaintStampId {
  if (role === 3) return 'bob_omb';
  if (role === 1) return 'blue_shell';
  const p = typeof program === 'number' && Number.isFinite(program) ? Math.round(program) : -1;
  if (p >= 0 && p <= 5) return 'goomba';
  if (p === 6 || p === 7) return 'coin';
  if (p >= 8 && p <= 15) return 'star';
  if (p >= 24 && p <= 31) return 'koopa';
  if (p >= 32 && p <= 39) return 'blue_shell';
  if (p >= 40 && p <= 51) return 'feather';
  if (p >= 52 && p <= 55) return 'boo';
  if (p >= 56 && p <= 63) return 'mushroom';
  if (p >= 64 && p <= 79) return 'flower';
  if (p >= 112 && p <= 119) return 'yoshi';
  return role === 2 ? 'feather' : 'question_block';
}

function snapDrumMidiToLane(midiNote: number): number {
  if (midiNote === 35 || midiNote === 36) return 36;
  if (midiNote === 39) return 39;
  if (midiNote === 37 || midiNote === 38 || midiNote === 40) return 38;
  if (midiNote === 42 || midiNote === 44 || midiNote === 46 || midiNote === 54 || midiNote === 69 || midiNote === 70 || midiNote === 82) return 42;
  if (midiNote === 41 || midiNote === 43 || midiNote === 45 || midiNote === 47 || midiNote === 48 || midiNote === 50) return 45;
  if (midiNote === 49 || midiNote === 51 || midiNote === 52 || midiNote === 53 || midiNote === 55 || midiNote === 57 || midiNote === 59) return 49;
  if (midiNote === 56) return 56;
  if (midiNote === 67 || midiNote === 68) return 67;
  if (midiNote === 58 || midiNote === 80 || midiNote === 81 || midiNote === 84) return 81;
  return 60;
}

export function composerProjectToCustomMidiBgm(project: MidiComposerProject): CustomMidiBgm {
  const bpm = Math.max(30, Math.min(300, Math.round(project.bpm || 120)));
  const stepsPerBeat = Math.max(1, Math.round(project.stepsPerBeat || 4));
  const stepSec = 60 / bpm / stepsPerBeat;
  const totalSteps = Math.max(16, Math.min(COMPOSER_MAX_STEPS, project.totalSteps || COMPOSER_DEFAULT_STEPS));
  const durationSec = Number(Math.max(0.5, totalSteps * stepSec).toFixed(3));

  const bgmNotes: MidiBgmNote[] = [];
  for (const note of project.notes) {
    if (note.step < 0 || note.step >= totalSteps) continue;
    const stamp = MARIO_PAINT_STAMP_BY_ID.get(note.stampId) ?? MARIO_PAINT_STAMPS[0];
    const isDrum = note.isDrum || stamp.role === 3;
    const t = Number((note.step * stepSec).toFixed(3));
    const d = Number(Math.max(0.06, Math.min(6, note.durationSteps * stepSec * 0.94)).toFixed(3));
    const v = Number(Math.max(0.2, Math.min(1, note.velocity || 0.85)).toFixed(2));
    const m = isDrum
      ? Math.max(27, Math.min(87, Math.round(note.midiNote)))
      : Math.max(12, Math.min(108, Math.round(note.midiNote)));
    const hasCustomProg = !isDrum && typeof note.customProgram === 'number' && Number.isFinite(note.customProgram);
    const customProg = hasCustomProg
      ? Math.max(0, Math.min(127, Math.round(note.customProgram as number)))
      : stamp.program;
    const role: 0 | 1 | 2 | 3 = isDrum
      ? 3
      : hasCustomProg
      ? getSnesInstrumentCatalogEntry(customProg, stamp.role === 1 || stamp.role === 2 ? stamp.role : 0).role
      : stamp.role;

    const item: MidiBgmNote = {
      t,
      d,
      m,
      v,
      r: role,
      pan: stamp.pan,
      echo: stamp.echo,
    };
    if (!isDrum) {
      const exportProg = hasCustomProg && customProg === 0 ? 1 : customProg;
      if (exportProg > 0) {
        item.p = exportProg;
      }
      if (stamp.mod) {
        item.mod = stamp.mod;
      }
    }
    bgmNotes.push(item);
  }

  bgmNotes.sort((a, b) => a.t - b.t || a.r - b.r || b.m - a.m);

  return sanitizeCustomMidiBgm(
    {
      name: (project.name || 'Musica Mario Paint').slice(0, 64),
      bpm,
      durationSec,
      notes: bgmNotes.length > 0 ? bgmNotes : [{ t: 0, d: 0.1, m: 60, v: 0.15, r: 0 }],
      experimental: true,
    },
    { maxNotes: MIDI_RICH_MAX_NOTES }
  ) ?? {
    name: (project.name || 'Musica Mario Paint').slice(0, 64),
    bpm,
    durationSec,
    notes: [{ t: 0, d: 0.1, m: 60, v: 0.15, r: 0 }],
    experimental: true,
  };
}

export function customMidiBgmToComposerProject(bgm: CustomMidiBgm): MidiComposerProject {
  const bpm = Math.max(30, Math.min(300, Math.round(bgm.bpm || 120)));
  const stepsPerBeat = 4;
  const stepSec = 60 / bpm / stepsPerBeat;
  let maxNoteEndStep = 0;
  for (const n of bgm.notes) {
    const startStep = Math.round(n.t / stepSec);
    const durSteps = Math.max(1, Math.min(8, Math.round(n.d / stepSec)));
    if (startStep + durSteps > maxNoteEndStep) {
      maxNoteEndStep = startStep + durSteps;
    }
  }
  const rawSteps = Math.max(
    16,
    Math.ceil((bgm.durationSec || 4) / stepSec),
    maxNoteEndStep
  );
  const totalSteps = Math.min(
    COMPOSER_MAX_STEPS,
    Math.max(16, Math.ceil(rawSteps / 16) * 16)
  );

  const deduped = new Map<string, MidiComposerNote>();
  for (const n of bgm.notes) {
    const step = Math.round(n.t / stepSec);
    if (step < 0 || step >= totalSteps) continue;

    const isDrum = n.r === 3;
    let midiNote = Math.round(n.m);
    if (isDrum) {
      midiNote = snapDrumMidiToLane(midiNote);
    } else {
      // Fold extreme octaves gently into visible staff range C3..C6 when loading huge external MIDIs
      while (midiNote < COMPOSER_MIN_MIDI_NOTE) midiNote += 12;
      while (midiNote > COMPOSER_MAX_MIDI_NOTE) midiNote -= 12;
    }

    const stampId = mapProgramAndRoleToStamp(n.p, n.r);
    const durSteps = Math.max(1, Math.min(8, Math.round(n.d / stepSec)));
    const id = makeComposerNoteId(step, midiNote, isDrum);
    if (!deduped.has(id)) {
      const noteObj: MidiComposerNote = {
        id,
        step,
        midiNote,
        durationSteps: durSteps,
        stampId,
        velocity: Math.max(0.25, Math.min(1, n.v || 0.85)),
        isDrum,
      };
      if (!isDrum && typeof n.p === 'number' && Number.isFinite(n.p) && n.p >= 0) {
        noteObj.customProgram = Math.max(0, Math.min(127, Math.round(n.p)));
      }
      deduped.set(id, noteObj);
    }
  }

  return {
    name: (bgm.name || 'MIDI Importado').slice(0, 64),
    bpm,
    stepsPerBeat,
    totalSteps,
    notes: Array.from(deduped.values()).sort((a, b) => a.step - b.step || b.midiNote - a.midiNote),
  };
}

export function exportComposerProjectToStandardMidiBytes(project: MidiComposerProject): Uint8Array {
  const bgm = composerProjectToCustomMidiBgm(project);
  return compileCustomMidiBgmToStandardMidiBytes(bgm);
}

export function importStandardMidiBytesToComposerProject(
  input: ArrayBuffer | Uint8Array,
  filename = 'importado.mid'
): MidiComposerProject {
  const parsed = parseMidiFileRichBgm(input, filename);
  return customMidiBgmToComposerProject(parsed);
}
