/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Discovers and decodes repository HD digital sound assets across format folders and sibling
 * directories under src/game/:
 * - SMT (Super Mario TypeScript): spcLevels/ (.spc), brrLevels/ (.brr), sf2Levels/ (.sf2), plus .nsf/.m3u
 * - GEW (WazzimaGiygg Ecosystem): xaLevels/ (.xa), strLevels/ (.str), datLevels/ (.dat),
 *   pakLevels/ (.pak), isoLevels/ (.iso), vbLevels/ (.vb), seqLevels/ (.seq), vhLevels/ (.vh)
 *
 * Scans recursively inside src/game/ so audio placed either in format folders (`spcLevels/`)
 * or in other folders (`src/game/*.nsf`, custom folders) is detected and testable.
 */
import {
  ALL_DIGITAL_AUDIO_FORMATS,
  DigitalAudioFormatExt,
  DigitalOrArchiveFormatExt,
  EXTRA_AUDIO_ARCHIVE_FORMATS,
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

export const DIGITAL_FORMAT_PRIORITY: readonly DigitalOrArchiveFormatExt[] = [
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
  '.nsf',
  '.m3u',
] as const;

export const CANONICAL_AUDIO_STEMS: readonly string[] = [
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
  'stage_clear',
  'keyhole_clear',
  'death',
  'game_over',
  '1up',
] as const;

export interface RepoDigitalAssetEntry {
  stem: string;
  normalizedStem: string;
  canonicalStem: string | null;
  aliases: string[];
  ext: DigitalOrArchiveFormatExt;
  folder: string;
  relativePath: string;
  fileName: string;
  ecosystem: 'SMT' | 'GEW';
  rawByteLength: number;
  rawBytes?: Uint8Array;
  parsed: ParsedDigitalAssetResult;
}

const ALL_SUPPORTED_SCAN_EXTS: readonly DigitalOrArchiveFormatExt[] = [
  ...ALL_DIGITAL_AUDIO_FORMATS,
  ...EXTRA_AUDIO_ARCHIVE_FORMATS,
];

const DIGITAL_REPO_MAP = new Map<string, RepoDigitalAssetEntry[]>();
const DIGITAL_ALL_BY_PATH = new Map<string, RepoDigitalAssetEntry>();
const DIGITAL_TEST_OVERRIDE_MAP = new Map<string, RepoDigitalAssetEntry[]>();
const DIGITAL_TEST_ALL_BY_PATH = new Map<string, RepoDigitalAssetEntry>();
let repoDigitalDisabledForTest = false;

function normalizeToken(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function stripTrackNumberPrefix(text: string): string {
  return text
    .trim()
    .replace(/^[\(\[]*\d+[a-z]?[\)\]]*[\s._-]+/i, '')
    .trim();
}

function stripCommonAudioSuffix(norm: string): string {
  return norm.replace(/_(theme|bgm|ost|music|hd|spc|brr|sf2|vab)$/i, '');
}

export function normalizeDigitalAudioStem(
  rawNameOrStem: string,
  ext: DigitalOrArchiveFormatExt
): string {
  const base = (rawNameOrStem.split('/').pop() || rawNameOrStem).trim();
  const extLower = ext.toLowerCase();
  let stripped = base;
  while (stripped.toLowerCase().endsWith(extLower)) {
    stripped = stripped.slice(0, stripped.length - extLower.length);
  }
  return normalizeToken(stripped);
}

function normalizeLookupStem(stem: string): string {
  const strippedMidi = stem.trim().replace(/\.(mid|midi)$/i, '');
  return normalizeToken(strippedMidi);
}

function buildLookupAliases(
  rawStem: string,
  ext: DigitalOrArchiveFormatExt,
  parsed: ParsedDigitalAssetResult
): { aliases: string[]; canonicalStem: string | null } {
  const aliasSet = new Set<string>();
  const addCandidate = (raw: string | undefined | null) => {
    if (!raw || !raw.trim()) return;
    const base = normalizeToken(raw);
    if (base) aliasSet.add(base);
    const noPrefix = normalizeToken(stripTrackNumberPrefix(raw));
    if (noPrefix) aliasSet.add(noPrefix);
    const noSuffix = stripCommonAudioSuffix(base);
    if (noSuffix) aliasSet.add(noSuffix);
    const noBoth = stripCommonAudioSuffix(noPrefix);
    if (noBoth) aliasSet.add(noBoth);
  };

  addCandidate(rawStem);
  if (parsed.spcMeta?.songTitle) {
    addCandidate(parsed.spcMeta.songTitle);
  }
  if (parsed.sf2Meta?.bankName) {
    addCandidate(parsed.sf2Meta.bankName);
  }
  if (parsed.nsfMeta?.songName) {
    addCandidate(parsed.nsfMeta.songName);
  }

  let canonicalStem: string | null = null;
  for (const canonical of CANONICAL_AUDIO_STEMS) {
    if (aliasSet.has(canonical)) {
      canonicalStem = canonical;
      break;
    }
  }
  if (!canonicalStem) {
    for (const candidate of Array.from(aliasSet)) {
      for (const canonical of CANONICAL_AUDIO_STEMS) {
        if (
          candidate === canonical ||
          candidate.endsWith(`_${canonical}`) ||
          candidate.startsWith(`${canonical}_`) ||
          (canonical.length >= 4 && candidate.split('_').includes(canonical))
        ) {
          canonicalStem = canonical;
          aliasSet.add(canonical);
          break;
        }
      }
      if (canonicalStem) break;
    }
  }

  if (aliasSet.size === 0) {
    aliasSet.add(normalizeDigitalAudioStem(rawStem, ext) || rawStem.toLowerCase());
  }

  return { aliases: Array.from(aliasSet), canonicalStem };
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
  for (const key of entry.aliases) {
    const list = targetMap.get(key) || [];
    const filtered = list.filter((item) => item.relativePath !== entry.relativePath);
    filtered.push(entry);
    filtered.sort(
      (a, b) =>
        DIGITAL_FORMAT_PRIORITY.indexOf(a.ext) - DIGITAL_FORMAT_PRIORITY.indexOf(b.ext)
    );
    targetMap.set(key, filtered);
  }
}

function detectSupportedExt(filename: string): DigitalOrArchiveFormatExt | null {
  const lower = filename.trim().toLowerCase();
  return ALL_SUPPORTED_SCAN_EXTS.find((ext) => lower.endsWith(ext)) ?? null;
}

function registerRepoDigitalBytes(
  ext: DigitalOrArchiveFormatExt,
  bytes: Uint8Array,
  filename: string,
  relativePath?: string
): RepoDigitalAssetEntry | null {
  if (!bytes || bytes.byteLength === 0) return null;
  const defaultDir =
    ext in DIGITAL_AUDIO_LEVEL_DIRS
      ? DIGITAL_AUDIO_LEVEL_DIRS[ext as DigitalAudioFormatExt]
      : 'src/game';
  const cleanRel = (relativePath || `${defaultDir}/${filename}`).replace(/^\.\//, '');
  const slashIdx = cleanRel.lastIndexOf('/');
  const folder = slashIdx >= 0 ? cleanRel.slice(0, slashIdx) : 'src/game';
  const rawStem = filename.replace(new RegExp(`(${ext.replace('.', '\\.')})+$`, 'i'), '').trim() || filename;
  const normalizedStem = normalizeDigitalAudioStem(filename, ext);
  if (!normalizedStem) return null;

  try {
    const parsed = loadDigitalAudioPayload(bytes, filename);
    const { aliases, canonicalStem } = buildLookupAliases(rawStem, ext, parsed);
    const entry: RepoDigitalAssetEntry = {
      stem: rawStem,
      normalizedStem: canonicalStem || normalizedStem,
      canonicalStem,
      aliases,
      ext,
      folder,
      relativePath: cleanRel,
      fileName: filename,
      ecosystem: parsed.ecosystem,
      rawByteLength: bytes.byteLength,
      rawBytes: bytes,
      parsed,
    };
    DIGITAL_ALL_BY_PATH.set(cleanRel, entry);
    upsertEntryIntoMap(DIGITAL_REPO_MAP, entry);
    return entry;
  } catch {
    return null;
  }
}

function ingestViteGlobModules(modules: Record<string, string> | undefined) {
  if (!modules || typeof modules !== 'object') return;
  for (const [modPath, inlineVal] of Object.entries(modules)) {
    if (typeof inlineVal !== 'string') continue;
    const filename = modPath.split('/').pop() || '';
    const ext = detectSupportedExt(filename);
    if (!ext) continue;
    const bytes = decodeInlineDataUrlToBytes(inlineVal);
    if (bytes) {
      registerRepoDigitalBytes(ext, bytes, filename, modPath);
    }
  }
}

let loadedViaViteGlob = false;
try {
  // Recursive static literal globs so files in *Levels/, src/game/ root, or any subfolder are bundled
  const globResults = [
    import.meta.glob('./**/*.spc', { eager: true, query: '?inline', import: 'default' }),
    import.meta.glob('./**/*.brr', { eager: true, query: '?inline', import: 'default' }),
    import.meta.glob('./**/*.sf2', { eager: true, query: '?inline', import: 'default' }),
    import.meta.glob('./**/*.xa', { eager: true, query: '?inline', import: 'default' }),
    import.meta.glob('./**/*.str', { eager: true, query: '?inline', import: 'default' }),
    import.meta.glob('./**/*.dat', { eager: true, query: '?inline', import: 'default' }),
    import.meta.glob('./**/*.pak', { eager: true, query: '?inline', import: 'default' }),
    import.meta.glob('./**/*.iso', { eager: true, query: '?inline', import: 'default' }),
    import.meta.glob('./**/*.vb', { eager: true, query: '?inline', import: 'default' }),
    import.meta.glob('./**/*.seq', { eager: true, query: '?inline', import: 'default' }),
    import.meta.glob('./**/*.vh', { eager: true, query: '?inline', import: 'default' }),
    import.meta.glob('./**/*.nsf', { eager: true, query: '?inline', import: 'default' }),
    import.meta.glob('./**/*.m3u', { eager: true, query: '?inline', import: 'default' }),
  ] as Record<string, string>[];

  loadedViaViteGlob = true;
  for (const modMap of globResults) {
    ingestViteGlobModules(modMap);
  }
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
          readdirSync?: (
            p: string,
            opts?: { withFileTypes?: boolean }
          ) => Array<string | { name: string; isDirectory: () => boolean }>;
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

    const walkDigital = (dir: string, depth = 0) => {
      if (depth > 4 || !fsMod.existsSync!(dir)) return;
      const entries = fsMod.readdirSync!(dir, { withFileTypes: true });
      for (const entry of entries) {
        const name = typeof entry === 'string' ? entry : entry.name;
        const full = pathMod.join!(dir, name);
        const isDir =
          typeof entry === 'object' &&
          entry !== null &&
          typeof entry.isDirectory === 'function' &&
          entry.isDirectory();
        if (isDir) {
          if (name === 'worldLevels' || name === 'spriteAssets' || name === 'node_modules') continue;
          walkDigital(full, depth + 1);
        } else {
          const ext = detectSupportedExt(name);
          if (!ext) continue;
          const rel = pathMod.relative ? pathMod.relative(baseGameDir, full).replace(/\\/g, '/') : name;
          const raw = fsMod.readFileSync!(full);
          if (registerRepoDigitalBytes(ext, new Uint8Array(raw), name, rel)) {
            loadedCount++;
          }
        }
      }
    };

    walkDigital(baseGameDir);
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

  const dedup = new Map<string, RepoDigitalAssetEntry>();
  if (DIGITAL_TEST_OVERRIDE_MAP.size > 0) {
    const overrideList = DIGITAL_TEST_OVERRIDE_MAP.get(key) || [];
    for (const item of overrideList) {
      dedup.set(item.relativePath, item);
    }
  }
  const repoList = DIGITAL_REPO_MAP.get(key) || [];
  for (const item of repoList) {
    if (!dedup.has(item.relativePath)) {
      dedup.set(item.relativePath, item);
    }
  }
  return Array.from(dedup.values()).sort(
    (a, b) => DIGITAL_FORMAT_PRIORITY.indexOf(a.ext) - DIGITAL_FORMAT_PRIORITY.indexOf(b.ext)
  );
}

export function hasRepositoryDigitalAssetForStem(stem: string): boolean {
  return getRepositoryDigitalAssetsForStem(stem).length > 0;
}

export function listLoadedRepositoryDigitalAssets(): RepoDigitalAssetEntry[] {
  if (repoDigitalDisabledForTest) return [];
  const seen = new Map<string, RepoDigitalAssetEntry>();
  for (const [k, entry] of DIGITAL_ALL_BY_PATH.entries()) {
    seen.set(k, entry);
  }
  for (const [k, entry] of DIGITAL_TEST_ALL_BY_PATH.entries()) {
    seen.set(k, entry);
  }
  return Array.from(seen.values()).sort(
    (a, b) =>
      DIGITAL_FORMAT_PRIORITY.indexOf(a.ext) - DIGITAL_FORMAT_PRIORITY.indexOf(b.ext) ||
      a.relativePath.localeCompare(b.relativePath)
  );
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
  ext: DigitalOrArchiveFormatExt,
  bytes: Uint8Array,
  fileName?: string,
  folderOverride?: string
): RepoDigitalAssetEntry | null {
  const normalizedStem = normalizeLookupStem(stem);
  if (!normalizedStem) return null;
  const resolvedName = fileName || `${normalizedStem}${ext}`;
  const rawStem = resolvedName.replace(new RegExp(`(${ext.replace('.', '\\.')})+$`, 'i'), '').trim() || stem;
  const parsed = loadDigitalAudioPayload(bytes, resolvedName);
  const { aliases, canonicalStem } = buildLookupAliases(rawStem, ext, parsed);
  if (!aliases.includes(normalizedStem)) {
    aliases.unshift(normalizedStem);
  }
  const folder =
    folderOverride ||
    (ext in DIGITAL_AUDIO_LEVEL_DIRS
      ? DIGITAL_AUDIO_LEVEL_DIRS[ext as DigitalAudioFormatExt]
      : 'src/game');
  const relativePath = `${folder}/${resolvedName}`;
  const entry: RepoDigitalAssetEntry = {
    stem: rawStem,
    normalizedStem: canonicalStem || normalizedStem,
    canonicalStem: canonicalStem || (CANONICAL_AUDIO_STEMS.includes(normalizedStem) ? normalizedStem : null),
    aliases,
    ext,
    folder,
    relativePath,
    fileName: resolvedName,
    ecosystem: parsed.ecosystem,
    rawByteLength: bytes.byteLength,
    rawBytes: bytes,
    parsed,
  };
  DIGITAL_TEST_ALL_BY_PATH.set(relativePath, entry);
  upsertEntryIntoMap(DIGITAL_TEST_OVERRIDE_MAP, entry);
  return entry;
}

export function clearRepositoryDigitalAssetsForTest(stem?: string) {
  if (stem === undefined) {
    DIGITAL_TEST_OVERRIDE_MAP.clear();
    DIGITAL_TEST_ALL_BY_PATH.clear();
    return;
  }
  const key = normalizeLookupStem(stem);
  DIGITAL_TEST_OVERRIDE_MAP.delete(key);
  for (const [k, entry] of Array.from(DIGITAL_TEST_ALL_BY_PATH.entries())) {
    if (entry.aliases.includes(key)) {
      DIGITAL_TEST_ALL_BY_PATH.delete(k);
    }
  }
}
