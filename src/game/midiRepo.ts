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

export interface RepoMidiFileEntry {
  id: string;
  fileName: string;
  folder: string;
  relativePath: string;
  stem: string;
  bgm: CustomMidiBgm;
  mappedTrack: RepoMusicTrack | null;
  mappedJingle: RepoMidiJingleId | null;
  rawByteLength: number;
  rawBytes?: Uint8Array;
}

const ALL_DETECTED_MIDI_MAP = new Map<string, RepoMidiFileEntry>();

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

function registerRepoMidiBytes(
  trackName: string,
  bytes: Uint8Array,
  filename: string,
  relativePath = `midiLevels/${filename}`
) {
  if (bytes.byteLength < 14) return;
  try {
    const parsed = parseMidiFileRichBgm(bytes, filename);
    if (!parsed || parsed.notes.length === 0) return;

    const cleanRel = relativePath.replace(/^\.\//, '');
    const slashIdx = cleanRel.lastIndexOf('/');
    const folder = slashIdx >= 0 ? cleanRel.slice(0, slashIdx) : 'src/game';
    const isTrack = TRACK_SET.has(trackName);
    const isJingle = JINGLE_SET.has(trackName);

    ALL_DETECTED_MIDI_MAP.set(cleanRel, {
      id: cleanRel,
      fileName: filename,
      folder,
      relativePath: cleanRel,
      stem: trackName,
      bgm: parsed,
      mappedTrack: isTrack ? (trackName as RepoMusicTrack) : null,
      mappedJingle: isJingle ? (trackName as RepoMidiJingleId) : null,
      rawByteLength: bytes.byteLength,
      rawBytes: bytes,
    });

    if (isTrack) {
      const key = trackName as RepoMusicTrack;
      if (!REPO_MIDI_PARSED_MAP.has(key) || folder === 'midiLevels') {
        REPO_MIDI_RAW_MAP.set(key, bytes);
        REPO_MIDI_PARSED_MAP.set(key, parsed);
      }
    } else if (isJingle) {
      const key = trackName as RepoMidiJingleId;
      if (!REPO_MIDI_JINGLE_PARSED_MAP.has(key) || folder === 'midiLevels') {
        REPO_MIDI_JINGLE_RAW_MAP.set(key, bytes);
        REPO_MIDI_JINGLE_PARSED_MAP.set(key, parsed);
      }
    }
  } catch {
    // Ignore malformed .mid file so fallback music/sfx plays safely
  }
}

let loadedViaViteGlob = false;
try {
  const modules = import.meta.glob('./**/*.{mid,midi}', {
    eager: true,
    query: '?inline',
    import: 'default',
  }) as Record<string, string>;
  if (modules && typeof modules === 'object') {
    loadedViaViteGlob = true;
    for (const [modPath, inlineVal] of Object.entries(modules)) {
      if (typeof inlineVal !== 'string') continue;
      const filename = modPath.split('/').pop() || '';
      const stem = filename.replace(/\.(mid|midi)$/i, '').trim();
      const bytes = decodeInlineDataUrlToBytes(inlineVal);
      if (bytes) {
        registerRepoMidiBytes(stem, bytes, filename, modPath);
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
          readdirSync?: (p: string, opts?: { withFileTypes?: boolean }) => Array<string | { name: string; isDirectory: () => boolean }>;
          readFileSync?: (p: string) => Uint8Array;
        }
      | undefined;
    const pathMod = proc.getBuiltinModule?.('path') as
      | {
          resolve?: (...parts: string[]) => string;
          join?: (...parts: string[]) => string;
          dirname?: (p: string) => string;
          relative?: (from: string, to: string) => string;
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
      let baseGameDir = pathMod.resolve(proc.cwd?.() || '.', 'src/game');
      if (import.meta.url && urlMod?.fileURLToPath && pathMod.dirname) {
        const localDir = pathMod.dirname(urlMod.fileURLToPath(import.meta.url));
        if (fsMod.existsSync(localDir)) {
          baseGameDir = localDir;
        }
      }
      const walkMidis = (dir: string, depth = 0) => {
        if (depth > 4 || !fsMod.existsSync!(dir)) return;
        const entries = fsMod.readdirSync!(dir, { withFileTypes: true });
        for (const entry of entries) {
          const name = typeof entry === 'string' ? entry : entry.name;
          const full = pathMod.join!(dir, name);
          const isDir = typeof entry === 'object' && entry !== null && typeof entry.isDirectory === 'function' && entry.isDirectory();
          if (isDir) {
            if (name === 'worldLevels' || name === 'spriteAssets' || name === 'node_modules') continue;
            walkMidis(full, depth + 1);
          } else if (/\.(mid|midi)$/i.test(name)) {
            const stem = name.replace(/\.(mid|midi)$/i, '').trim();
            const rel = pathMod.relative ? pathMod.relative(baseGameDir, full).replace(/\\/g, '/') : name;
            const raw = fsMod.readFileSync!(full);
            registerRepoMidiBytes(stem, new Uint8Array(raw), name, rel);
          }
        }
      };
      walkMidis(baseGameDir);
    }
  } catch {
    // Graceful absence fallback
  }
}

export function listAllDetectedRepositoryMidiFiles(): RepoMidiFileEntry[] {
  if (repoMidiDisabledForTest) return [];
  return Array.from(ALL_DETECTED_MIDI_MAP.values()).sort((a, b) =>
    a.relativePath.localeCompare(b.relativePath)
  );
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
