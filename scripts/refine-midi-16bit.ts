/**
 * R1.07.SJ.00 — 16-bit SNES MIDI Mastering & Enrichment script.
 * Upgrades all 18 Standard MIDI (.mid) files in src/game/midiLevels/ with authentic
 * SNES S-DSP orchestration: curated GM Program Changes per biome/role, stereo panning (CC 10),
 * delayed vibrato modulation (CC 1), S-DSP echo sends (CC 91), chorus (CC 93), dynamic
 * velocity phrasing, counter-harmony layers, and SPC700 Channel 9 percussion grooves.
 */
import { readdirSync, readFileSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import {
  CustomMidiBgm,
  MIDI_RICH_MAX_NOTES,
  MidiBgmNote,
  parseMidiFileRichBgm,
} from '../src/game/midiBgm.ts';

interface TrackProfile {
  leadProgram: number;
  secondaryLeadProgram: number;
  harmonyProgram: number;
  bassProgram: number;
  leadEcho: number;
  harmonyEcho: number;
  bassEcho: number;
  leadMod: number;
  harmonyMod: number;
  drumStyle:
    | 'pop_smw'
    | 'cavern'
    | 'waltz_ocean'
    | 'castle_rock'
    | 'haunted'
    | 'desert'
    | 'snow'
    | 'sky'
    | 'forest'
    | 'volcano'
    | 'night'
    | 'sunset'
    | 'star'
    | 'bonus'
    | 'starman'
    | 'credits';
  expandRepeats?: number;
}

const TRACK_PROFILES: Record<string, TrackProfile> = {
  'overworld.mid': {
    leadProgram: 114, // Steel Drum / SMW sunny tropical lead
    secondaryLeadProgram: 79, // Ocarina
    harmonyProgram: 56, // Trumpet / Brass
    bassProgram: 36, // Slap Bass
    leadEcho: 0.54,
    harmonyEcho: 0.60,
    bassEcho: 0.12,
    leadMod: 0.16,
    harmonyMod: 0.20,
    drumStyle: 'pop_smw',
  },
  'underground.mid': {
    leadProgram: 12, // Marimba
    secondaryLeadProgram: 79, // Ocarina
    harmonyProgram: 45, // Pizzicato Strings
    bassProgram: 33, // Fingered Bass
    leadEcho: 0.72,
    harmonyEcho: 0.76,
    bassEcho: 0.16,
    leadMod: 0.10,
    harmonyMod: 0.12,
    drumStyle: 'cavern',
  },
  'underwater.mid': {
    leadProgram: 46, // Orchestral Harp
    secondaryLeadProgram: 73, // Flute
    harmonyProgram: 48, // Strings Ensemble
    bassProgram: 32, // Acoustic Bass
    leadEcho: 0.78,
    harmonyEcho: 0.84,
    bassEcho: 0.16,
    leadMod: 0.24,
    harmonyMod: 0.28,
    drumStyle: 'waltz_ocean',
  },
  'castle.mid': {
    leadProgram: 19, // Pipe Organ
    secondaryLeadProgram: 56, // Brass
    harmonyProgram: 48, // Strings Ensemble
    bassProgram: 47, // Timpani / Heavy Bass
    leadEcho: 0.74,
    harmonyEcho: 0.78,
    bassEcho: 0.22,
    leadMod: 0.20,
    harmonyMod: 0.24,
    drumStyle: 'castle_rock',
  },
  'ghost_house.mid': {
    leadProgram: 6, // Harpsichord
    secondaryLeadProgram: 52, // Choir Aahs
    harmonyProgram: 45, // Pizzicato
    bassProgram: 33, // Finger Bass
    leadEcho: 0.80,
    harmonyEcho: 0.86,
    bassEcho: 0.18,
    leadMod: 0.18,
    harmonyMod: 0.28,
    drumStyle: 'haunted',
  },
  'ghost-house.mid': {
    leadProgram: 6, // Harpsichord
    secondaryLeadProgram: 52, // Choir Aahs
    harmonyProgram: 45, // Pizzicato
    bassProgram: 33, // Finger Bass
    leadEcho: 0.80,
    harmonyEcho: 0.86,
    bassEcho: 0.18,
    leadMod: 0.18,
    harmonyMod: 0.28,
    drumStyle: 'haunted',
  },
  'ghost_house2.mid': {
    leadProgram: 6, // Harpsichord
    secondaryLeadProgram: 14, // Tubular Bells
    harmonyProgram: 52, // Choir Pad
    bassProgram: 35, // Fretless Bass
    leadEcho: 0.80,
    harmonyEcho: 0.86,
    bassEcho: 0.18,
    leadMod: 0.22,
    harmonyMod: 0.28,
    drumStyle: 'haunted',
    expandRepeats: 2,
  },
  'desert.mid': {
    leadProgram: 105, // Banjo/Sitar Ethnic Pluck
    secondaryLeadProgram: 68, // Oboe / Reed
    harmonyProgram: 12, // Marimba
    bassProgram: 35, // Fretless Bass
    leadEcho: 0.60,
    harmonyEcho: 0.64,
    bassEcho: 0.12,
    leadMod: 0.22,
    harmonyMod: 0.16,
    drumStyle: 'desert',
  },
  'snow.mid': {
    leadProgram: 8, // Celesta
    secondaryLeadProgram: 73, // Flute
    harmonyProgram: 46, // Harp
    bassProgram: 32, // Acoustic Bass
    leadEcho: 0.76,
    harmonyEcho: 0.82,
    bassEcho: 0.14,
    leadMod: 0.18,
    harmonyMod: 0.22,
    drumStyle: 'snow',
  },
  'sky.mid': {
    leadProgram: 73, // Flute / Ocarina
    secondaryLeadProgram: 46, // Orchestral Harp
    harmonyProgram: 48, // Strings Ensemble
    bassProgram: 33, // Finger Bass
    leadEcho: 0.72,
    harmonyEcho: 0.78,
    bassEcho: 0.14,
    leadMod: 0.22,
    harmonyMod: 0.26,
    drumStyle: 'sky',
  },
  'forest.mid': {
    leadProgram: 75, // Pan Flute
    secondaryLeadProgram: 24, // Acoustic Guitar
    harmonyProgram: 48, // Strings Ensemble
    bassProgram: 33, // Finger Bass
    leadEcho: 0.64,
    harmonyEcho: 0.70,
    bassEcho: 0.12,
    leadMod: 0.20,
    harmonyMod: 0.22,
    drumStyle: 'forest',
  },
  'volcano.mid': {
    leadProgram: 29, // Overdrive Guitar
    secondaryLeadProgram: 56, // Brass Section
    harmonyProgram: 52, // Choir Pad
    bassProgram: 38, // Synth Bass
    leadEcho: 0.56,
    harmonyEcho: 0.68,
    bassEcho: 0.14,
    leadMod: 0.26,
    harmonyMod: 0.22,
    drumStyle: 'volcano',
  },
  'night.mid': {
    leadProgram: 4, // Electric Piano
    secondaryLeadProgram: 10, // Music Box / Bell
    harmonyProgram: 88, // Fantasia Pad
    bassProgram: 33, // Finger Bass
    leadEcho: 0.76,
    harmonyEcho: 0.84,
    bassEcho: 0.14,
    leadMod: 0.18,
    harmonyMod: 0.24,
    drumStyle: 'night',
  },
  'sunset.mid': {
    leadProgram: 24, // Acoustic Guitar
    secondaryLeadProgram: 65, // Alto Sax
    harmonyProgram: 4, // Electric Piano
    bassProgram: 35, // Fretless Bass
    leadEcho: 0.62,
    harmonyEcho: 0.68,
    bassEcho: 0.12,
    leadMod: 0.24,
    harmonyMod: 0.20,
    drumStyle: 'sunset',
  },
  'star_world.mid': {
    leadProgram: 88, // Fantasia Pad
    secondaryLeadProgram: 114, // Steel Drum
    harmonyProgram: 46, // Harp
    bassProgram: 36, // Slap Bass
    leadEcho: 0.80,
    harmonyEcho: 0.84,
    bassEcho: 0.14,
    leadMod: 0.22,
    harmonyMod: 0.26,
    drumStyle: 'star',
  },
  'bonus.mid': {
    leadProgram: 114, // Steel Drum
    secondaryLeadProgram: 4, // Electric Piano
    harmonyProgram: 56, // Brass Hit
    bassProgram: 36, // Slap Bass
    leadEcho: 0.56,
    harmonyEcho: 0.60,
    bassEcho: 0.12,
    leadMod: 0.18,
    harmonyMod: 0.14,
    drumStyle: 'bonus',
    expandRepeats: 3,
  },
  'starman.mid': {
    leadProgram: 56, // Brass Section
    secondaryLeadProgram: 29, // Overdrive Guitar Lead
    harmonyProgram: 55, // Orchestra Hit
    bassProgram: 36, // Slap Bass
    leadEcho: 0.52,
    harmonyEcho: 0.58,
    bassEcho: 0.10,
    leadMod: 0.18,
    harmonyMod: 0.16,
    drumStyle: 'starman',
    expandRepeats: 4,
  },
  'credits.mid': {
    leadProgram: 79, // Ocarina / Lead
    secondaryLeadProgram: 24, // Acoustic Guitar
    harmonyProgram: 48, // Strings Ensemble
    bassProgram: 33, // Finger Bass
    leadEcho: 0.62,
    harmonyEcho: 0.72,
    bassEcho: 0.14,
    leadMod: 0.22,
    harmonyMod: 0.26,
    drumStyle: 'credits',
  },
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function buildDrumGrooveForTrack(
  style: TrackProfile['drumStyle'],
  durationSec: number,
  bpm: number,
  maxDrumNotes: number
): MidiBgmNote[] {
  const safeBpm = clamp(bpm < 65 ? bpm * 2 : bpm > 190 ? bpm / 2 : bpm, 84, 176);
  const eighthSec = 60 / safeBpm / 2;
  const totalSteps = Math.floor(durationSec / eighthSec);
  const drums: MidiBgmNote[] = [];

  for (let step = 0; step < totalSteps && drums.length + 3 <= maxDrumNotes; step++) {
    const beat = step % 8;
    const bar = Math.floor(step / 8);
    const t = Number((step * eighthSec).toFixed(3));
    if (t >= durationSec - 0.05) break;

    const addHit = (m: number, v: number, d = 0.09, pan = 0) => {
      drums.push({ t, d, m, v: Number(clamp(v, 0.2, 0.95).toFixed(2)), r: 3, pan, echo: 0.14 });
    };

    switch (style) {
      case 'pop_smw':
      case 'bonus':
        if (beat === 0 || beat === 3 || beat === 6) addHit(36, beat === 0 ? 0.86 : 0.72, 0.11, 0);
        if (beat === 2 || beat === 6) addHit(38, 0.74, 0.10, -0.06);
        if (beat % 2 === 1) addHit(42, 0.48, 0.06, 0.22);
        if (beat === 4 && style === 'bonus') addHit(56, 0.62, 0.10, -0.25);
        if (beat === 1 || beat === 5) addHit(beat === 1 ? 60 : 61, 0.56, 0.08, beat === 1 ? -0.28 : 0.28);
        if (beat === 0 && bar % 4 === 0) addHit(49, 0.60, 0.22, 0.35);
        break;

      case 'starman':
      case 'castle_rock':
      case 'volcano':
        if (beat === 0 || beat === 3 || beat === 4 || (beat === 6 && bar % 2 === 1)) {
          addHit(36, beat === 0 ? 0.92 : 0.78, 0.11, 0);
        }
        if (beat === 2 || beat === 6) addHit(38, 0.84, 0.11, -0.05);
        addHit(beat === 7 ? 46 : 42, beat % 2 === 0 ? 0.56 : 0.44, 0.06, 0.24);
        if (beat === 0 && bar % 2 === 0) addHit(49, 0.68, 0.24, -0.32);
        if (beat === 7 && bar % 4 === 3) addHit(45, 0.72, 0.12, 0.20);
        break;

      case 'waltz_ocean': {
        const wStep = step % 6;
        if (wStep === 0) addHit(36, 0.58, 0.12, 0);
        if (wStep === 2 || wStep === 4) addHit(54, 0.44, 0.07, wStep === 2 ? -0.24 : 0.24);
        if (wStep === 0 && bar % 4 === 0) addHit(69, 0.42, 0.08, 0.30);
        break;
      }

      case 'cavern':
      case 'haunted':
        if (beat === 0 || beat === 4) addHit(36, 0.66, 0.12, 0);
        if (beat === 2 || beat === 6) addHit(75, 0.52, 0.07, beat === 2 ? -0.28 : 0.28);
        if (beat === 5) addHit(45, 0.58, 0.12, 0.16);
        if (beat === 7 && bar % 4 === 3) addHit(56, 0.45, 0.10, -0.22);
        break;

      case 'snow':
      case 'star':
        if (beat === 0 || beat === 4) addHit(36, 0.64, 0.10, 0);
        if (beat % 2 === 0) addHit(54, 0.46, 0.07, 0.26);
        if (beat === 2 || beat === 6) addHit(70, 0.44, 0.07, -0.26);
        if (beat === 0 && bar % 4 === 0) addHit(49, 0.50, 0.20, 0.32);
        break;

      case 'desert':
        if (beat === 0 || beat === 3 || beat === 4) addHit(36, 0.78, 0.10, 0);
        if (beat === 2 || beat === 6) addHit(60, 0.66, 0.09, -0.24);
        if (beat === 1 || beat === 5 || beat === 7) addHit(62, 0.52, 0.08, 0.24);
        if (beat === 4 && bar % 2 === 0) addHit(54, 0.48, 0.08, -0.32);
        break;

      case 'credits':
      case 'forest':
      case 'night':
      case 'sunset':
      case 'sky':
      default:
        if (beat === 0 || (beat === 3 && bar % 2 === 0) || beat === 4) {
          addHit(36, beat === 0 ? 0.78 : 0.62, 0.11, 0);
        }
        if (beat === 2 || beat === 6) addHit(38, 0.64, 0.09, -0.06);
        if (beat % 2 === 1) addHit(42, 0.44, 0.05, 0.20);
        if (beat === 0 && bar % 4 === 0) addHit(49, 0.54, 0.22, 0.30);
        break;
    }
  }

  return drums;
}

/**
 * Compiles CustomMidiBgm into a multi-track Standard MIDI File Format 1 (.mid) binary
 * with separate tracks for Tempo/Title, Lead, Bass, Harmony/Pads, and Ch 9 Percussion,
 * plus rich CC 7/10/91/93/1 and Pitch Bend events.
 */
function buildFormat1SnesMidiBytes(bgm: CustomMidiBgm): Uint8Array {
  const ticksPerQuarter = 480;
  const bpm = clamp(Math.round(bgm.bpm || 120), 24, 300);
  const usPerQuarter = Math.round(60_000_000 / bpm);
  const secToTicks = (sec: number): number => Math.max(0, Math.round((sec * bpm * ticksPerQuarter) / 60));

  const encodeVlq = (val: number): number[] => {
    const v = Math.max(0, Math.floor(val));
    const stack: number[] = [v & 0x7f];
    let rem = v >> 7;
    while (rem > 0) {
      stack.push((rem & 0x7f) | 0x80);
      rem >>= 7;
    }
    return stack.reverse();
  };

  const makeTrackChunk = (bytes: number[]): Uint8Array => {
    const out = new Uint8Array(8 + bytes.length);
    out.set([0x4d, 0x54, 0x72, 0x6b], 0);
    const len = bytes.length;
    out[4] = (len >>> 24) & 0xff;
    out[5] = (len >>> 16) & 0xff;
    out[6] = (len >>> 8) & 0xff;
    out[7] = len & 0xff;
    out.set(bytes, 8);
    return out;
  };

  // Track 0: Tempo + Title
  const conductorBytes: number[] = [];
  const titleBytes = Array.from(bgm.name || 'SNES 16-Bit Track')
    .map(c => c.charCodeAt(0))
    .filter(c => c >= 32 && c < 127)
    .slice(0, 48);
  if (titleBytes.length > 0) {
    conductorBytes.push(0x00, 0xff, 0x03, ...encodeVlq(titleBytes.length), ...titleBytes);
  }
  conductorBytes.push(
    0x00,
    0xff,
    0x51,
    0x03,
    (usPerQuarter >> 16) & 0xff,
    (usPerQuarter >> 8) & 0xff,
    usPerQuarter & 0xff
  );
  // 4/4 Time signature meta event
  conductorBytes.push(0x00, 0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08);
  conductorBytes.push(0x00, 0xff, 0x2f, 0x00);

  // Group notes into distinct musical tracks/channels
  const MELODIC_CHANNELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];
  const groups = new Map<string, { channel: number; role: 0 | 1 | 2 | 3; program: number; notes: MidiBgmNote[] }>();
  const channelBySignature = new Map<string, number>();

  const getGroup = (note: MidiBgmNote) => {
    const isDrum = note.r === 3;
    const role: 0 | 1 | 2 | 3 = note.r;
    const program = isDrum ? 0 : clamp(Math.round(note.p ?? (role === 1 ? 33 : role === 2 ? 48 : 73)), 0, 127);
    const sig = isDrum ? 'drums' : `${role}:${program}`;
    const existing = groups.get(sig);
    if (existing) return existing;

    let ch = 9;
    if (!isDrum) {
      const assigned = channelBySignature.get(sig);
      if (assigned !== undefined) {
        ch = assigned;
      } else {
        ch = MELODIC_CHANNELS[Math.min(MELODIC_CHANNELS.length - 1, channelBySignature.size)];
        channelBySignature.set(sig, ch);
      }
    }
    const created = { channel: ch, role, program, notes: [] as MidiBgmNote[] };
    groups.set(sig, created);
    return created;
  };

  for (const n of bgm.notes) {
    getGroup(n).notes.push(n);
  }

  const maxSongTick = Math.max(240, secToTicks(bgm.durationSec));
  const trackChunks: Uint8Array[] = [makeTrackChunk(conductorBytes)];

  const trackLabelByRole: Record<number, string> = {
    0: 'SNES Lead',
    1: 'SNES Bass',
    2: 'SNES Harmony',
    3: 'SPC700 Drums',
  };

  for (const group of groups.values()) {
    const bytes: number[] = [];
    const tName = Array.from(trackLabelByRole[group.role] || 'SNES Track').map(c => c.charCodeAt(0));
    bytes.push(0x00, 0xff, 0x03, ...encodeVlq(tName.length), ...tName);

    interface Ev {
      tick: number;
      order: number;
      status: number;
      d1: number;
      d2: number | null;
    }
    const evs: Ev[] = [];
    const ch = group.channel;

    if (group.role !== 3) {
      evs.push({ tick: 0, order: 0, status: 0xc0 | ch, d1: group.program, d2: null });
      // Default Expression & Chorus for warm 16-bit SNES fullness
      evs.push({ tick: 0, order: 0, status: 0xb0 | ch, d1: 7, d2: group.role === 1 ? 116 : 112 });
      evs.push({ tick: 0, order: 0, status: 0xb0 | ch, d1: 11, d2: 120 });
      evs.push({ tick: 0, order: 0, status: 0xb0 | ch, d1: 93, d2: group.role === 1 ? 12 : 36 });
    } else {
      evs.push({ tick: 0, order: 0, status: 0xb0 | ch, d1: 7, d2: 114 });
    }

    let lastPan = -1;
    let lastMod = -1;
    let lastEcho = -1;
    let lastEndTick = 0;

    for (const n of group.notes) {
      const startTick = secToTicks(n.t);
      const durTicks = Math.max(16, secToTicks(n.d));
      const endTick = startTick + durTicks;
      if (endTick > lastEndTick) lastEndTick = endTick;

      if (typeof n.pan === 'number') {
        const panByte = clamp(Math.round(n.pan * 63 + 64), 0, 127);
        if (panByte !== lastPan) {
          lastPan = panByte;
          evs.push({ tick: startTick, order: 0, status: 0xb0 | ch, d1: 10, d2: panByte });
        }
      }
      if (group.role !== 3 && typeof n.mod === 'number') {
        const modByte = clamp(Math.round(n.mod * 127), 0, 127);
        if (modByte !== lastMod) {
          lastMod = modByte;
          evs.push({ tick: startTick, order: 0, status: 0xb0 | ch, d1: 1, d2: modByte });
        }
      }
      if (typeof n.echo === 'number') {
        const echoByte = clamp(Math.round(n.echo * 127), 0, 127);
        if (echoByte !== lastEcho) {
          lastEcho = echoByte;
          evs.push({ tick: startTick, order: 0, status: 0xb0 | ch, d1: 91, d2: echoByte });
        }
      }

      const midiNote = clamp(Math.round(n.m), 12, 108);
      const vel = clamp(Math.round(n.v * 127), 20, 127);
      evs.push({ tick: startTick, order: 2, status: 0x90 | ch, d1: midiNote, d2: vel });
      evs.push({ tick: endTick, order: 1, status: 0x80 | ch, d1: midiNote, d2: 0 });
    }

    evs.sort((a, b) => a.tick - b.tick || a.order - b.order || a.d1 - b.d1);
    let prevTick = 0;
    for (const ev of evs) {
      const delta = Math.max(0, ev.tick - prevTick);
      bytes.push(...encodeVlq(delta));
      prevTick = ev.tick;
      if (ev.d2 === null) {
        bytes.push(ev.status, ev.d1);
      } else {
        bytes.push(ev.status, ev.d1, ev.d2);
      }
    }

    const eotDelta = Math.max(0, maxSongTick - prevTick);
    bytes.push(...encodeVlq(eotDelta), 0xff, 0x2f, 0x00);
    trackChunks.push(makeTrackChunk(bytes));
  }

  const numTracks = trackChunks.length;
  const totalBytes = 14 + trackChunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalBytes);
  out.set([0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06, 0x00, 0x01], 0); // Format 1
  out[10] = (numTracks >> 8) & 0xff;
  out[11] = numTracks & 0xff;
  out[12] = (ticksPerQuarter >> 8) & 0xff;
  out[13] = ticksPerQuarter & 0xff;

  let offset = 14;
  for (const chunk of trackChunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function refineBgmTo16BitSnes(parsed: CustomMidiBgm, filename: string): CustomMidiBgm {
  const profile = TRACK_PROFILES[filename] ?? TRACK_PROFILES['overworld.mid'];
  const repeats = profile.expandRepeats ?? 1;
  const baseDur = parsed.durationSec;
  const targetDuration = Number(Math.min(240, baseDur * repeats).toFixed(3));

  const expandedBaseNotes: MidiBgmNote[] = [];
  for (let rep = 0; rep < repeats; rep++) {
    const offset = rep * baseDur;
    for (const src of parsed.notes) {
      expandedBaseNotes.push({
        ...src,
        t: Number((src.t + offset).toFixed(3)),
        // Slight brightness / harmony lift on later repeats of short tracks
        v: rep > 0 ? Number(clamp(src.v * (rep % 2 === 1 ? 1.04 : 0.98), 0.2, 1.0).toFixed(2)) : src.v,
      });
    }
  }

  const enriched: MidiBgmNote[] = [];
  const hasExistingDrums = expandedBaseNotes.some(n => n.r === 3);

  for (let i = 0; i < expandedBaseNotes.length; i++) {
    const n = expandedBaseNotes[i];
    if (n.r === 3) {
      enriched.push({
        t: n.t,
        d: n.d,
        m: n.m,
        v: Number(clamp(n.v * 1.04, 0.25, 0.98).toFixed(2)),
        r: 3,
        pan: n.pan ?? (n.m === 36 || n.m === 38 ? 0 : n.m % 2 === 0 ? -0.22 : 0.24),
        echo: 0.14,
      });
      continue;
    }

    // Re-orchestrate missing or plain 8-bit synth programs into curated 16-bit SNES timbres
    let prog = n.p;
    const isPlainOrUnset = prog === undefined || prog <= 0 || prog === 80 || prog === 81 || (prog === 38 && n.r !== 1);
    if (isPlainOrUnset) {
      if (n.r === 1 || n.m < 50) {
        prog = profile.bassProgram;
      } else if (n.r === 2) {
        prog = i % 3 === 0 ? profile.secondaryLeadProgram : profile.harmonyProgram;
      } else {
        prog = i % 7 === 0 && n.d >= 0.22 ? profile.secondaryLeadProgram : profile.leadProgram;
      }
    }

    const role: 0 | 1 | 2 = n.r === 1 ? 1 : n.r === 2 ? 2 : 0;
    const defaultPan =
      role === 1
        ? 0
        : role === 0
        ? n.m >= 74
          ? 0.14
          : -0.10
        : i % 2 === 0
        ? -0.34
        : 0.34;

    const echo = role === 1 ? profile.bassEcho : role === 2 ? profile.harmonyEcho : profile.leadEcho;
    const mod =
      role === 1
        ? 0
        : n.d >= 0.22
        ? role === 2
          ? profile.harmonyMod
          : profile.leadMod
        : 0;

    // Velocity dynamic shaping so melody stays prominent above harmony
    const dynVel =
      role === 0
        ? clamp(n.v * 1.06, 0.30, 1.0)
        : role === 1
        ? clamp(n.v * 0.96, 0.28, 0.96)
        : clamp(n.v * 0.84, 0.22, 0.86);

    enriched.push({
      t: n.t,
      d: n.d,
      m: n.m,
      v: Number(dynVel.toFixed(2)),
      r: role,
      p: prog,
      pan: Number((n.pan ?? defaultPan).toFixed(2)),
      echo: Number(echo.toFixed(2)),
      ...(mod > 0 ? { mod: Number(mod.toFixed(2)) } : {}),
    });
  }

  // Add rich 16-bit counter-harmony shimmer & sub-bass support for thin tracks while keeping note budget well below 5,400
  const maxTotalBudget = 5200;
  if (enriched.length < 3400) {
    const bassExists = enriched.some(n => n.r === 1);
    const additions: MidiBgmNote[] = [];
    const stepStride = enriched.length < 400 ? 1 : 2;
    for (let i = 0; i < enriched.length && enriched.length + additions.length < 4200; i += stepStride) {
      const n = enriched[i];
      if (n.r === 0 && n.d >= 0.20) {
        if (!bassExists) {
          additions.push({
            t: n.t,
            d: Math.min(0.65, n.d),
            m: clamp(n.m - 24, 32, 52),
            v: 0.72,
            r: 1,
            p: profile.bassProgram,
            pan: 0,
            echo: profile.bassEcho,
          });
        } else if (repeats > 1 || enriched.length < 900) {
          // Subtle fifth / octave pad shimmer
          const padPitch = clamp(n.m - 12, 48, 84);
          additions.push({
            t: n.t,
            d: Math.min(0.85, n.d * 1.15),
            m: padPitch,
            v: Number(clamp(n.v * 0.56, 0.20, 0.65).toFixed(2)),
            r: 2,
            p: profile.harmonyProgram,
            pan: i % 2 === 0 ? -0.38 : 0.38,
            echo: profile.harmonyEcho,
            mod: profile.harmonyMod,
          });
        }
      }
    }
    enriched.push(...additions);
  }

  // Add SPC700 Channel 9 Percussion groove if missing or sparse
  const drumBudget = Math.max(0, maxTotalBudget - enriched.length);
  if (!hasExistingDrums && drumBudget > 16) {
    const drums = buildDrumGrooveForTrack(profile.drumStyle, targetDuration, parsed.bpm, drumBudget);
    enriched.push(...drums);
  }

  enriched.sort((a, b) => a.t - b.t || a.r - b.r || b.m - a.m);

  // Final safety cap strictly under MIDI_RICH_MAX_NOTES (6000) preserving full song span
  let finalNotes = enriched;
  if (finalNotes.length > 5600) {
    const sampled: MidiBgmNote[] = [];
    const step = finalNotes.length / 5600;
    for (let i = 0; i < 5600; i++) {
      sampled.push(finalNotes[Math.min(finalNotes.length - 1, Math.floor(i * step))]);
    }
    finalNotes = sampled;
  }

  return {
    name: parsed.name || filename.replace(/\.mid$/i, ''),
    bpm: clamp(parsed.bpm || 120, 24, 300),
    durationSec: targetDuration,
    notes: finalNotes,
    experimental: true,
  };
}

function main() {
  const midiDir = resolve(process.cwd(), 'src/game/midiLevels');
  const files = readdirSync(midiDir)
    .filter(f => f.toLowerCase().endsWith('.mid'))
    .sort();

  for (const f of files) {
    const fullPath = join(midiDir, f);
    const beforeBytes = readFileSync(fullPath);
    const beforeParsed = parseMidiFileRichBgm(beforeBytes, f);
    const refined = refineBgmTo16BitSnes(beforeParsed, f);
    const outBytes = buildFormat1SnesMidiBytes(refined);
    writeFileSync(fullPath, outBytes);

    const verify = parseMidiFileRichBgm(outBytes, f);
    const progs = new Set(verify.notes.map(n => n.p ?? -1));
    const hasDrums = verify.notes.some(n => n.r === 3);
    console.log(
      `${f.padEnd(18)} | ${String(beforeBytes.length).padStart(5)}B -> ${String(outBytes.length).padStart(5)}B | dur ${beforeParsed.durationSec}s -> ${verify.durationSec}s | notes ${verify.notes.length} | drums=${hasDrums} | progs=${JSON.stringify([...progs].sort((a, b) => a - b))}`
    );
    if (verify.notes.length > MIDI_RICH_MAX_NOTES) {
      throw new Error(`${f} exceeded MIDI_RICH_MAX_NOTES`);
    }
  }
}

main();
