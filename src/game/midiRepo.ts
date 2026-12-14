/**
 * Loads default repository Standard MIDI (.mid) stage soundtracks from src/game/midiLevels/.
 * If a track's .mid file is absent, unreadable, or disabled, returns null so SoundEngine
 * automatically falls back to the project's built-in synthesized chiptune music.
 */
import { CustomMidiBgm, parseMidiFileRichBgm } from './midiBgm.ts';

export type RepoMusicTrack =
  | 'overworld'
  | 'underground'
  | 'underwater'
  | 'castle'
  | 'ghost_house'
  | 'desert'
  | 'snow'
  | 'sky'
  | 'forest'
  | 'volcano'
  | 'night'
  | 'sunset'
  | 'star_world'
  | 'bonus'
  | 'starman'
  | 'credits';

export const REPO_MIDI_TRACKS: readonly RepoMusicTrack[] = [
  'overworld',
  'underground',
  'underwater',
  'castle',
  'ghost_house',
  'desert',
  'snow',
  'sky',
  'forest',
  'volcano',
  'night',
  'sunset',
  'star_world',
  'bonus',
  'starman',
  'credits',
] as const;

export type RepoMidiJingleId = 'stage_clear' | 'keyhole_clear' | 'death' | 'game_over' | '1up';

export const REPO_MIDI_JINGLES: readonly RepoMidiJingleId[] = [
  'stage_clear',
  'keyhole_clear',
  'death',
  'game_over',
  '1up',
] as const;

const TRACK_SET = new Set<string>(REPO_MIDI_TRACKS);
const JINGLE_SET = new Set<string>(REPO_MIDI_JINGLES);
const REPO_MIDI_RAW_MAP = new Map<RepoMusicTrack, Uint8Array>();
const REPO_MIDI_PARSED_MAP = new Map<RepoMusicTrack, CustomMidiBgm>();
const REPO_MIDI_JINGLE_RAW_MAP = new Map<RepoMidiJingleId, Uint8Array>();
const REPO_MIDI_JINGLE_PARSED_MAP = new Map<RepoMidiJingleId, CustomMidiBgm>();

let repoMidiDisabledForTest = false;
const repoMidiOverridesForTest = new Map<RepoMusicTrack, CustomMidiBgm | null>();
const repoMidiJingleOverridesForTest = new Map<RepoMidiJingleId, CustomMidiBgm | null>();

function decodeInlineDataUrlToBytes(dataUrl: string): Uint8Array | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return null;
  const meta = dataUrl.slice(0, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  try {
    if (meta.includes(';base64')) {
      if (typeof atob === 'function') {
        const bin = atob(payload);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) {
          out[i] = bin.charCodeAt(i);
        }
        return out;
      }
      if (typeof Buffer !== 'undefined') {
        return new Uint8Array(Buffer.from(payload, 'base64'));
      }
    } else {
      const decoded = decodeURIComponent(payload);
      const out = new Uint8Array(decoded.length);
      for (let i = 0; i < decoded.length; i++) {
        out[i] = decoded.charCodeAt(i) & 0xff;
      }
      return out;
    }
  } catch {
    return null;
  }
  return null;
}

function registerRepoMidiBytes(trackName: string, bytes: Uint8Array, filename: string) {
  if (bytes.byteLength < 14) return;
  const isTrack = TRACK_SET.has(trackName);
  const isJingle = JINGLE_SET.has(trackName);
  if (!isTrack && !isJingle) return;
  try {
    const parsed = parseMidiFileRichBgm(bytes, filename);
    if (isTrack) {
      const key = trackName as RepoMusicTrack;
      REPO_MIDI_RAW_MAP.set(key, bytes);
      REPO_MIDI_PARSED_MAP.set(key, parsed);
    } else if (isJingle) {
      const key = trackName as RepoMidiJingleId;
      REPO_MIDI_JINGLE_RAW_MAP.set(key, bytes);
      REPO_MIDI_JINGLE_PARSED_MAP.set(key, parsed);
    }
  } catch {
    // Ignore malformed .mid file so fallback music/sfx plays safely
  }
}

let loadedViaViteGlob = false;
try {
  const modules = import.meta.glob('./midiLevels/*.mid', {
    eager: true,
    query: '?inline',
    import: 'default',
  }) as Record<string, string>;
  if (modules && typeof modules === 'object') {
    loadedViaViteGlob = true;
    for (const [modPath, inlineVal] of Object.entries(modules)) {
      const filename = modPath.split('/').pop() || '';
      const stem = filename.replace(/\.(mid|midi)$/i, '').trim();
      if ((!TRACK_SET.has(stem) && !JINGLE_SET.has(stem)) || typeof inlineVal !== 'string') continue;
      const bytes = decodeInlineDataUrlToBytes(inlineVal);
      if (bytes) {
        registerRepoMidiBytes(stem, bytes, filename);
      }
    }
  }
} catch {
  // Node / tsx fallback below
}

if (!loadedViaViteGlob && typeof process !== 'undefined') {
  try {
    const proc = process as unknown as {
      cwd?: () => string;
      getBuiltinModule?: (name: string) => unknown;
    };
    const fsMod = proc.getBuiltinModule?.('fs') as
      | {
          existsSync?: (p: string) => boolean;
          readdirSync?: (p: string) => string[];
          readFileSync?: (p: string) => Uint8Array;
        }
      | undefined;
    const pathMod = proc.getBuiltinModule?.('path') as
      | {
          resolve?: (...parts: string[]) => string;
          join?: (...parts: string[]) => string;
          dirname?: (p: string) => string;
        }
      | undefined;
    const urlMod = proc.getBuiltinModule?.('url') as
      | { fileURLToPath?: (u: string) => string }
      | undefined;

    if (
      fsMod?.existsSync &&
      fsMod?.readdirSync &&
      fsMod?.readFileSync &&
      pathMod?.join &&
      pathMod?.resolve
    ) {
      let midiDir = pathMod.resolve(proc.cwd?.() || '.', 'src/game/midiLevels');
      if (import.meta.url && urlMod?.fileURLToPath && pathMod.dirname) {
        const localDir = pathMod.join(pathMod.dirname(urlMod.fileURLToPath(import.meta.url)), 'midiLevels');
        if (fsMod.existsSync(localDir)) {
          midiDir = localDir;
        }
      }
      if (fsMod.existsSync(midiDir)) {
        for (const filename of fsMod.readdirSync(midiDir)) {
          if (!/\.(mid|midi)$/i.test(filename)) continue;
          const stem = filename.replace(/\.(mid|midi)$/i, '').trim();
          if (!TRACK_SET.has(stem) && !JINGLE_SET.has(stem)) continue;
          const raw = fsMod.readFileSync(pathMod.join(midiDir, filename));
          registerRepoMidiBytes(stem, new Uint8Array(raw), filename);
        }
      }
    }
  } catch {
    // Graceful absence fallback
  }
}

export function getRepositoryDefaultMidiBgm(track: RepoMusicTrack): CustomMidiBgm | null {
  if (repoMidiDisabledForTest) return null;
  if (repoMidiOverridesForTest.has(track)) {
    const override = repoMidiOverridesForTest.get(track);
    return override
      ? { ...override, notes: override.notes.map(n => ({ ...n })) }
      : null;
  }
  const cached = REPO_MIDI_PARSED_MAP.get(track);
  if (!cached || cached.notes.length === 0) return null;
  return {
    ...cached,
    notes: cached.notes.map(n => ({ ...n })),
  };
}

export function getRepositoryMidiRawBytes(track: RepoMusicTrack): Uint8Array | null {
  if (repoMidiDisabledForTest) return null;
  const cached = REPO_MIDI_RAW_MAP.get(track);
  return cached ? new Uint8Array(cached) : null;
}

export function listLoadedRepositoryMidiTracks(): RepoMusicTrack[] {
  if (repoMidiDisabledForTest) return [];
  return REPO_MIDI_TRACKS.filter(t => REPO_MIDI_PARSED_MAP.has(t));
}

export function getRepositoryDefaultMidiJingle(jingle: RepoMidiJingleId): CustomMidiBgm | null {
  if (repoMidiDisabledForTest) return null;
  if (repoMidiJingleOverridesForTest.has(jingle)) {
    const override = repoMidiJingleOverridesForTest.get(jingle);
    return override
      ? { ...override, notes: override.notes.map(n => ({ ...n })) }
      : null;
  }
  const cached = REPO_MIDI_JINGLE_PARSED_MAP.get(jingle);
  if (!cached || cached.notes.length === 0) return null;
  return {
    ...cached,
    notes: cached.notes.map(n => ({ ...n })),
  };
}

export function getRepositoryMidiJingleRawBytes(jingle: RepoMidiJingleId): Uint8Array | null {
  if (repoMidiDisabledForTest) return null;
  const cached = REPO_MIDI_JINGLE_RAW_MAP.get(jingle);
  return cached ? new Uint8Array(cached) : null;
}

export function listLoadedRepositoryMidiJingles(): RepoMidiJingleId[] {
  if (repoMidiDisabledForTest) return [];
  return REPO_MIDI_JINGLES.filter(j => REPO_MIDI_JINGLE_PARSED_MAP.has(j));
}

export function setRepositoryMidiDisabledForTest(disabled: boolean) {
  repoMidiDisabledForTest = disabled;
}

export function setRepositoryMidiOverrideForTest(
  track: RepoMusicTrack | null,
  bgm?: CustomMidiBgm | null
) {
  if (track === null) {
    repoMidiOverridesForTest.clear();
    return;
  }
  if (bgm === undefined) {
    repoMidiOverridesForTest.delete(track);
  } else {
    repoMidiOverridesForTest.set(track, bgm);
  }
}

export function setRepositoryMidiJingleOverrideForTest(
  jingle: RepoMidiJingleId | null,
  bgm?: CustomMidiBgm | null
) {
  if (jingle === null) {
    repoMidiJingleOverridesForTest.clear();
    return;
  }
  if (bgm === undefined) {
    repoMidiJingleOverridesForTest.delete(jingle);
  } else {
    repoMidiJingleOverridesForTest.set(jingle, bgm);
  }
}
