/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Discovers and decodes repository HD digital sound assets from format-specific folders
 * under src/game/:
 * - SMT (Super Mario TypeScript): spcLevels/ (.spc), brrLevels/ (.brr), sf2Levels/ (.sf2)
 * - GEW (WazzimaGiygg Ecosystem): xaLevels/ (.xa), strLevels/ (.str), datLevels/ (.dat),
 *   pakLevels/ (.pak), isoLevels/ (.iso), vbLevels/ (.vb), seqLevels/ (.seq), vhLevels/ (.vh)
 *
 * When a track or jingle (e.g. `overworld` or `stage_clear`) has a matching file with the same
 * stem in any of these folders as the corresponding `.mid` file in `midiLevels/`, SoundEngine
 * automatically activates Ultra HD digital mode for that track (unless explicitly disabled
 * to `.midi`-only in Settings).
 */
import {
  DigitalAudioFormatExt,
  loadDigitalAudioPayload,
  ParsedDigitalAssetResult,
} from './digitalAudioData.ts';

export const DIGITAL_AUDIO_LEVEL_DIRS: Readonly<Record<DigitalAudioFormatExt, string>> = {
  '.spc': 'spcLevels',
  '.brr': 'brrLevels',
  '.sf2': 'sf2Levels',
  '.xa': 'xaLevels',
  '.str': 'strLevels',
  '.dat': 'datLevels',
  '.pak': 'pakLevels',
  '.iso': 'isoLevels',
  '.vb': 'vbLevels',
  '.seq': 'seqLevels',
  '.vh': 'vhLevels',
};

export const DIGITAL_FORMAT_PRIORITY: readonly DigitalAudioFormatExt[] = [
  '.spc',
  '.sf2',
  '.brr',
  '.xa',
  '.str',
  '.seq',
  '.vh',
  '.vb',
  '.pak',
  '.dat',
  '.iso',
] as const;

export interface RepoDigitalAssetEntry {
  stem: string;
  normalizedStem: string;
  ext: DigitalAudioFormatExt;
  folder: string;
  fileName: string;
  ecosystem: 'SMT' | 'GEW';
  rawByteLength: number;
  parsed: ParsedDigitalAssetResult;
}

const DIGITAL_REPO_MAP = new Map<string, RepoDigitalAssetEntry[]>();
const DIGITAL_TEST_OVERRIDE_MAP = new Map<string, RepoDigitalAssetEntry[]>();
let repoDigitalDisabledForTest = false;

export function normalizeDigitalAudioStem(rawNameOrStem: string, ext: DigitalAudioFormatExt): string {
  const base = (rawNameOrStem.split('/').pop() || rawNameOrStem).trim();
  const extLower = ext.toLowerCase();
  let stripped = base;
  // Strip single or accidental double extension (e.g. "overworld.spc.spc")
  while (stripped.toLowerCase().endsWith(extLower)) {
    stripped = stripped.slice(0, stripped.length - extLower.length);
  }
  return stripped.trim().toLowerCase().replace(/-/g, '_');
}

function normalizeLookupStem(stem: string): string {
  return stem.trim().toLowerCase().replace(/\.(mid|midi)$/i, '').replace(/-/g, '_');
}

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

function upsertEntryIntoMap(
  targetMap: Map<string, RepoDigitalAssetEntry[]>,
  entry: RepoDigitalAssetEntry
) {
  const list = targetMap.get(entry.normalizedStem) || [];
  const filtered = list.filter(
    (item) => !(item.ext === entry.ext && item.fileName === entry.fileName)
  );
  filtered.push(entry);
  filtered.sort(
    (a, b) =>
      DIGITAL_FORMAT_PRIORITY.indexOf(a.ext) - DIGITAL_FORMAT_PRIORITY.indexOf(b.ext)
  );
  targetMap.set(entry.normalizedStem, filtered);
}

function registerRepoDigitalBytes(
  ext: DigitalAudioFormatExt,
  bytes: Uint8Array,
  filename: string
): RepoDigitalAssetEntry | null {
  if (!bytes || bytes.byteLength === 0) return null;
  const folder = DIGITAL_AUDIO_LEVEL_DIRS[ext];
  const rawStem = filename.replace(new RegExp(`(${ext.replace('.', '\\.')})+$`, 'i'), '').trim() || filename;
  const normalizedStem = normalizeDigitalAudioStem(filename, ext);
  if (!normalizedStem) return null;

  try {
    const parsed = loadDigitalAudioPayload(bytes, filename);
    const entry: RepoDigitalAssetEntry = {
      stem: rawStem,
      normalizedStem,
      ext,
      folder,
      fileName: filename,
      ecosystem: parsed.ecosystem,
      rawByteLength: bytes.byteLength,
      parsed,
    };
    upsertEntryIntoMap(DIGITAL_REPO_MAP, entry);
    return entry;
  } catch {
    return null;
  }
}

function ingestViteGlobModules(
  ext: DigitalAudioFormatExt,
  modules: Record<string, string> | undefined
) {
  if (!modules || typeof modules !== 'object') return;
  for (const [modPath, inlineVal] of Object.entries(modules)) {
    if (typeof inlineVal !== 'string') continue;
    const filename = modPath.split('/').pop() || '';
    if (!filename.toLowerCase().endsWith(ext)) continue;
    const bytes = decodeInlineDataUrlToBytes(inlineVal);
    if (bytes) {
      registerRepoDigitalBytes(ext, bytes, filename);
    }
  }
}

let loadedViaViteGlob = false;
try {
  // Static literal globs required by Vite bundler for every digital format folder
  const spcModules = import.meta.glob('./spcLevels/*.spc', {
    eager: true,
    query: '?inline',
    import: 'default',
  }) as Record<string, string>;
  const brrModules = import.meta.glob('./brrLevels/*.brr', {
    eager: true,
    query: '?inline',
    import: 'default',
  }) as Record<string, string>;
  const sf2Modules = import.meta.glob('./sf2Levels/*.sf2', {
    eager: true,
    query: '?inline',
    import: 'default',
  }) as Record<string, string>;
  const xaModules = import.meta.glob('./xaLevels/*.xa', {
    eager: true,
    query: '?inline',
    import: 'default',
  }) as Record<string, string>;
  const strModules = import.meta.glob('./strLevels/*.str', {
    eager: true,
    query: '?inline',
    import: 'default',
  }) as Record<string, string>;
  const datModules = import.meta.glob('./datLevels/*.dat', {
    eager: true,
    query: '?inline',
    import: 'default',
  }) as Record<string, string>;
  const pakModules = import.meta.glob('./pakLevels/*.pak', {
    eager: true,
    query: '?inline',
    import: 'default',
  }) as Record<string, string>;
  const isoModules = import.meta.glob('./isoLevels/*.iso', {
    eager: true,
    query: '?inline',
    import: 'default',
  }) as Record<string, string>;
  const vbModules = import.meta.glob('./vbLevels/*.vb', {
    eager: true,
    query: '?inline',
    import: 'default',
  }) as Record<string, string>;
  const seqModules = import.meta.glob('./seqLevels/*.seq', {
    eager: true,
    query: '?inline',
    import: 'default',
  }) as Record<string, string>;
  const vhModules = import.meta.glob('./vhLevels/*.vh', {
    eager: true,
    query: '?inline',
    import: 'default',
  }) as Record<string, string>;

  loadedViaViteGlob = true;
  ingestViteGlobModules('.spc', spcModules);
  ingestViteGlobModules('.brr', brrModules);
  ingestViteGlobModules('.sf2', sf2Modules);
  ingestViteGlobModules('.xa', xaModules);
  ingestViteGlobModules('.str', strModules);
  ingestViteGlobModules('.dat', datModules);
  ingestViteGlobModules('.pak', pakModules);
  ingestViteGlobModules('.iso', isoModules);
  ingestViteGlobModules('.vb', vbModules);
  ingestViteGlobModules('.seq', seqModules);
  ingestViteGlobModules('.vh', vhModules);
} catch {
  // Node / tsx fallback below
}

export function scanDigitalFoldersFromFs(): number {
  if (typeof process === 'undefined') return 0;
  let loadedCount = 0;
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
      !fsMod?.existsSync ||
      !fsMod?.readdirSync ||
      !fsMod?.readFileSync ||
      !pathMod?.join ||
      !pathMod?.resolve
    ) {
      return 0;
    }

    let baseGameDir = pathMod.resolve(proc.cwd?.() || '.', 'src/game');
    if (import.meta.url && urlMod?.fileURLToPath && pathMod.dirname) {
      const localGameDir = pathMod.dirname(urlMod.fileURLToPath(import.meta.url));
      if (fsMod.existsSync(localGameDir)) {
        baseGameDir = localGameDir;
      }
    }

    for (const [extKey, folderName] of Object.entries(DIGITAL_AUDIO_LEVEL_DIRS) as [
      DigitalAudioFormatExt,
      string,
    ][]) {
      const dirPath = pathMod.join(baseGameDir, folderName);
      if (!fsMod.existsSync(dirPath)) continue;
      for (const filename of fsMod.readdirSync(dirPath)) {
        if (!filename.toLowerCase().endsWith(extKey)) continue;
        const raw = fsMod.readFileSync(pathMod.join(dirPath, filename));
        if (registerRepoDigitalBytes(extKey, new Uint8Array(raw), filename)) {
          loadedCount++;
        }
      }
    }
  } catch {
    // Graceful fallback when fs is unavailable
  }
  return loadedCount;
}

if (!loadedViaViteGlob) {
  scanDigitalFoldersFromFs();
}

export function getRepositoryDigitalAssetsForStem(stem: string): RepoDigitalAssetEntry[] {
  if (repoDigitalDisabledForTest) return [];
  const key = normalizeLookupStem(stem);
  if (!key) return [];
  if (DIGITAL_TEST_OVERRIDE_MAP.has(key)) {
    return [...(DIGITAL_TEST_OVERRIDE_MAP.get(key) || [])];
  }
  const entries = DIGITAL_REPO_MAP.get(key);
  return entries ? [...entries] : [];
}

export function hasRepositoryDigitalAssetForStem(stem: string): boolean {
  return getRepositoryDigitalAssetsForStem(stem).length > 0;
}

export function listLoadedRepositoryDigitalAssets(): RepoDigitalAssetEntry[] {
  if (repoDigitalDisabledForTest) return [];
  const combined = new Map<string, RepoDigitalAssetEntry[]>();
  for (const [k, v] of DIGITAL_REPO_MAP.entries()) {
    combined.set(k, v);
  }
  for (const [k, v] of DIGITAL_TEST_OVERRIDE_MAP.entries()) {
    combined.set(k, v);
  }
  const out: RepoDigitalAssetEntry[] = [];
  for (const entries of combined.values()) {
    out.push(...entries);
  }
  return out;
}

export function listPopulatedDigitalFolders(): string[] {
  const dirs = new Set<string>();
  for (const entry of listLoadedRepositoryDigitalAssets()) {
    dirs.add(entry.folder);
  }
  return Array.from(dirs);
}

export function setRepositoryDigitalDisabledForTest(disabled: boolean) {
  repoDigitalDisabledForTest = disabled;
}

export function registerRepositoryDigitalAssetForTest(
  stem: string,
  ext: DigitalAudioFormatExt,
  bytes: Uint8Array,
  fileName?: string
): RepoDigitalAssetEntry | null {
  const normalizedStem = normalizeLookupStem(stem);
  if (!normalizedStem) return null;
  const resolvedName = fileName || `${normalizedStem}${ext}`;
  const parsed = loadDigitalAudioPayload(bytes, resolvedName);
  const entry: RepoDigitalAssetEntry = {
    stem: normalizedStem,
    normalizedStem,
    ext,
    folder: DIGITAL_AUDIO_LEVEL_DIRS[ext],
    fileName: resolvedName,
    ecosystem: parsed.ecosystem,
    rawByteLength: bytes.byteLength,
    parsed,
  };
  upsertEntryIntoMap(DIGITAL_TEST_OVERRIDE_MAP, entry);
  return entry;
}

export function clearRepositoryDigitalAssetsForTest(stem?: string) {
  if (stem === undefined) {
    DIGITAL_TEST_OVERRIDE_MAP.clear();
    return;
  }
  DIGITAL_TEST_OVERRIDE_MAP.delete(normalizeLookupStem(stem));
}
