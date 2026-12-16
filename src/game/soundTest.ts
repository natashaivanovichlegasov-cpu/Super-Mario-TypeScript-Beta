/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CustomMidiBgm, parseMidiFileRichBgm } from './midiBgm.ts';
import {
  ALL_DIGITAL_AUDIO_FORMATS,
  DigitalAudioFormatExt,
  DigitalOrArchiveFormatExt,
  EXTRA_AUDIO_ARCHIVE_FORMATS,
  loadDigitalAudioPayload,
  MIDI_AUDIO_FORMATS,
} from './digitalAudioData.ts';
import {
  CANONICAL_AUDIO_STEMS,
  DIGITAL_AUDIO_LEVEL_DIRS,
  getRepositoryDigitalAssetsForStem,
  listLoadedRepositoryDigitalAssets,
  normalizeDigitalAudioStem,
  RepoDigitalAssetEntry,
} from './digitalAudioRepo.ts';
import {
  getRepositoryDefaultMidiBgm,
  getRepositoryDefaultMidiJingle,
  listAllDetectedRepositoryMidiFiles,
  REPO_MIDI_JINGLES,
  REPO_MIDI_TRACKS,
  RepoMidiFileEntry,
  RepoMidiJingleId,
  RepoMusicTrack,
} from './midiRepo.ts';

export type SoundTestJingleId =
  | 'jingle_stage_clear'
  | 'jingle_keyhole_clear'
  | 'jingle_death'
  | 'jingle_game_over';

export type SoundTestEntry =
  | {
      code: string;
      index: number;
      kind: 'music';
      track: RepoMusicTrack;
      label: string;
      subtitle: string;
    }
  | {
      code: string;
      index: number;
      kind: 'jingle';
      jingleId: SoundTestJingleId;
      label: string;
      subtitle: string;
    };

export interface SoundTestCatalogItem {
  entry: SoundTestEntry;
  source: 'midi' | 'chiptune' | 'jingle';
  bpm: number | null;
  durationSec: number | null;
  noteCount: number | null;
  hasDigitalHd: boolean;
  digitalFormats: string[];
  digitalAssets: RepoDigitalAssetEntry[];
}

export interface DigitalRepoSoundTestItem {
  id: string;
  fileName: string;
  folder: string;
  ext: string;
  ecosystem: 'SMT' | 'GEW';
  title: string;
  sampleCount: number;
  mappedTrack: RepoMusicTrack | null;
  mappedJingle: RepoMidiJingleId | null;
  hasSequenceMidi: boolean;
  summary: string;
  entry: RepoDigitalAssetEntry;
}

export interface UnifiedAudioTestItem {
  id: string;
  kind: 'midi' | 'digital';
  origin: 'repo' | 'scanned_folder';
  fileName: string;
  folder: string;
  relativePath: string;
  ext: string;
  title: string;
  subtitle: string;
  mappedTrack: RepoMusicTrack | null;
  mappedJingle: RepoMidiJingleId | null;
  sampleCount: number;
  bpm: number | null;
  durationSec: number | null;
  rawBytes?: Uint8Array;
  midiBgm?: CustomMidiBgm;
  midiEntry?: RepoMidiFileEntry;
  digitalEntry?: RepoDigitalAssetEntry;
}

const MUSIC_DEFINITIONS: ReadonlyArray<{
  track: RepoMusicTrack;
  label: string;
  subtitle: string;
}> = [
  { track: 'overworld', label: 'Overworld (Superfície)', subtitle: 'Tema principal das fases diurnas' },
  { track: 'underground', label: 'Subterrâneo (Caverna)', subtitle: 'Grutas, túneis e cofres secretos' },
  { track: 'underwater', label: 'Aquático (Submarino)', subtitle: 'Valsa das fases de água' },
  { track: 'castle', label: 'Castelo (Rei Koopa)', subtitle: 'Fortalezas, lava e chefes' },
  { track: 'ghost_house', label: 'Mansão de Fantasmas', subtitle: 'Salões assombrados por Boos' },
  { track: 'desert', label: 'Deserto (Mundo 4)', subtitle: 'Dunas áridas e Pokeys' },
  { track: 'snow', label: 'Neve (Mundo 5)', subtitle: 'Geleiras e chão escorregadio' },
  { track: 'sky', label: 'Céu (Nuvens)', subtitle: 'Alturas, pontes e plataformas móveis' },
  { track: 'forest', label: 'Floresta (Bosque)', subtitle: 'Mata densa e Wigglers' },
  { track: 'volcano', label: 'Vulcão (Magma)', subtitle: 'Cratera em erupção' },
  { track: 'night', label: 'Noite Estrelada', subtitle: 'Travessia noturna' },
  { track: 'sunset', label: 'Pôr do Sol', subtitle: 'Entardecer alaranjado' },
  { track: 'star_world', label: 'Star World (Mundo Estrela)', subtitle: 'Fases estelares especiais' },
  { track: 'bonus', label: 'Fase Bônus / Palácios', subtitle: 'Switch Palaces e Bônus dos 100 pts' },
  { track: 'starman', label: 'Estrela Invencível (Starman)', subtitle: 'Tema acelerado de invencibilidade' },
  { track: 'credits', label: 'Créditos Finais', subtitle: 'Encerramento após resgatar a Princesa' },
];

const JINGLE_DEFINITIONS: ReadonlyArray<{
  jingleId: SoundTestJingleId;
  label: string;
  subtitle: string;
}> = [
  { jingleId: 'jingle_stage_clear', label: 'Fanfarra: Vitória de Fase', subtitle: 'Conclusão normal pelo mastro ou poste' },
  { jingleId: 'jingle_keyhole_clear', label: 'Fanfarra: Fechadura Secreta', subtitle: 'Saída alternativa com Chave + Fechadura' },
  { jingleId: 'jingle_death', label: 'Tema: Perda de Vida', subtitle: 'Jingle clássico ao ser derrotado' },
  { jingleId: 'jingle_game_over', label: 'Tema: Game Over', subtitle: 'Quando todas as vidas terminam' },
];

export const SOUND_TEST_ENTRIES: readonly SoundTestEntry[] = [
  ...MUSIC_DEFINITIONS.map((def, idx) => ({
    code: idx.toString(16).toUpperCase().padStart(2, '0'),
    index: idx,
    kind: 'music' as const,
    track: def.track,
    label: def.label,
    subtitle: def.subtitle,
  })),
  ...JINGLE_DEFINITIONS.map((def, jIdx) => {
    const idx = MUSIC_DEFINITIONS.length + jIdx;
    return {
      code: idx.toString(16).toUpperCase().padStart(2, '0'),
      index: idx,
      kind: 'jingle' as const,
      jingleId: def.jingleId,
      label: def.label,
      subtitle: def.subtitle,
    };
  }),
];

export function stepSoundTestIndex(currentIndex: number, delta: number): number {
  const total = SOUND_TEST_ENTRIES.length;
  if (total === 0) return 0;
  return ((currentIndex + delta) % total + total) % total;
}

export function getSoundTestCatalog(): SoundTestCatalogItem[] {
  return SOUND_TEST_ENTRIES.map(entry => {
    if (entry.kind === 'jingle') {
      const repoJingleId: RepoMidiJingleId | null =
        entry.jingleId === 'jingle_stage_clear'
          ? 'stage_clear'
          : entry.jingleId === 'jingle_keyhole_clear'
          ? 'keyhole_clear'
          : entry.jingleId === 'jingle_death'
          ? 'death'
          : entry.jingleId === 'jingle_game_over'
          ? 'game_over'
          : null;
      const digitalAssets = repoJingleId ? getRepositoryDigitalAssetsForStem(repoJingleId) : [];
      const digitalFormats = Array.from(new Set(digitalAssets.map(a => a.ext)));
      const hasDigitalHd = digitalAssets.length > 0;
      const repoJingle = repoJingleId ? getRepositoryDefaultMidiJingle(repoJingleId) : null;
      if (repoJingle && repoJingle.notes.length > 0) {
        return {
          entry,
          source: 'midi',
          bpm: repoJingle.bpm,
          durationSec: repoJingle.durationSec,
          noteCount: repoJingle.notes.length,
          hasDigitalHd,
          digitalFormats,
          digitalAssets,
        };
      }
      return {
        entry,
        source: 'jingle',
        bpm: null,
        durationSec: null,
        noteCount: null,
        hasDigitalHd,
        digitalFormats,
        digitalAssets,
      };
    }

    const digitalAssets = getRepositoryDigitalAssetsForStem(entry.track);
    const digitalFormats = Array.from(new Set(digitalAssets.map(a => a.ext)));
    const hasDigitalHd = digitalAssets.length > 0;
    const repoMidi = getRepositoryDefaultMidiBgm(entry.track);
    if (repoMidi && repoMidi.notes.length > 0) {
      return {
        entry,
        source: 'midi',
        bpm: repoMidi.bpm,
        durationSec: repoMidi.durationSec,
        noteCount: repoMidi.notes.length,
        hasDigitalHd,
        digitalFormats,
        digitalAssets,
      };
    }
    return {
      entry,
      source: 'chiptune',
      bpm: null,
      durationSec: null,
      noteCount: null,
      hasDigitalHd,
      digitalFormats,
      digitalAssets,
    };
  });
}

export function getDigitalRepoSoundTestCatalog(): DigitalRepoSoundTestItem[] {
  const trackSet = new Set<string>(REPO_MIDI_TRACKS);
  const jingleSet = new Set<string>(REPO_MIDI_JINGLES);

  return listLoadedRepositoryDigitalAssets().map(entry => {
    const mappedTrack =
      entry.canonicalStem && trackSet.has(entry.canonicalStem)
        ? (entry.canonicalStem as RepoMusicTrack)
        : null;
    const mappedJingle =
      entry.canonicalStem && jingleSet.has(entry.canonicalStem)
        ? (entry.canonicalStem as RepoMidiJingleId)
        : null;
    const title =
      entry.parsed.spcMeta?.songTitle ||
      entry.parsed.sf2Meta?.bankName ||
      entry.parsed.nsfMeta?.songName ||
      entry.stem;
    return {
      id: `${entry.folder}/${entry.fileName}`,
      fileName: entry.fileName,
      folder: entry.folder,
      ext: entry.ext,
      ecosystem: entry.ecosystem,
      title,
      sampleCount: entry.parsed.samples.length,
      mappedTrack,
      mappedJingle,
      hasSequenceMidi: Boolean(
        entry.parsed.sequenceMidi && entry.parsed.sequenceMidi.notes.length > 0
      ),
      summary: entry.parsed.summary,
      entry,
    };
  });
}

export function getMultiFolderAudioTestCatalog(): UnifiedAudioTestItem[] {
  const trackSet = new Set<string>(REPO_MIDI_TRACKS);
  const jingleSet = new Set<string>(REPO_MIDI_JINGLES);

  const midiItems: UnifiedAudioTestItem[] = listAllDetectedRepositoryMidiFiles().map((entry) => {
    const ext = entry.fileName.toLowerCase().endsWith('.midi') ? '.midi' : '.mid';
    return {
      id: `midi:${entry.relativePath}`,
      kind: 'midi',
      origin: 'repo',
      fileName: entry.fileName,
      folder: entry.folder,
      relativePath: entry.relativePath,
      ext,
      title: entry.bgm.name || entry.stem,
      subtitle: `${entry.bgm.bpm} BPM · ${entry.bgm.notes.length} notas`,
      mappedTrack: entry.mappedTrack,
      mappedJingle: entry.mappedJingle,
      sampleCount: 0,
      bpm: entry.bgm.bpm,
      durationSec: entry.bgm.durationSec,
      rawBytes: entry.rawBytes,
      midiBgm: entry.bgm,
      midiEntry: entry,
    };
  });

  const digitalItems: UnifiedAudioTestItem[] = listLoadedRepositoryDigitalAssets().map((entry) => {
    const mappedTrack =
      entry.canonicalStem && trackSet.has(entry.canonicalStem)
        ? (entry.canonicalStem as RepoMusicTrack)
        : null;
    const mappedJingle =
      entry.canonicalStem && jingleSet.has(entry.canonicalStem)
        ? (entry.canonicalStem as RepoMidiJingleId)
        : null;
    const title =
      entry.parsed.spcMeta?.songTitle ||
      entry.parsed.sf2Meta?.bankName ||
      entry.parsed.nsfMeta?.songName ||
      entry.stem;
    const seq = entry.parsed.sequenceMidi;
    return {
      id: `digital:${entry.relativePath}`,
      kind: 'digital',
      origin: 'repo',
      fileName: entry.fileName,
      folder: entry.folder,
      relativePath: entry.relativePath,
      ext: entry.ext,
      title,
      subtitle: entry.parsed.summary,
      mappedTrack,
      mappedJingle,
      sampleCount: entry.parsed.samples.length,
      bpm: seq?.bpm ?? null,
      durationSec: seq?.durationSec ?? null,
      rawBytes: entry.rawBytes,
      digitalEntry: entry,
    };
  });

  return [...midiItems, ...digitalItems].sort(
    (a, b) => a.folder.localeCompare(b.folder) || a.fileName.localeCompare(b.fileName)
  );
}

export function getDetectedAudioFolders(items: readonly UnifiedAudioTestItem[]): string[] {
  const set = new Set<string>();
  for (const item of items) {
    if (item.folder) set.add(item.folder);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function parseScannedAudioFileBytes(
  bytes: Uint8Array,
  fileName: string,
  relativePath?: string
): UnifiedAudioTestItem | null {
  if (!bytes || bytes.byteLength === 0 || !fileName) return null;
  const cleanRel = (relativePath || fileName).replace(/\\/g, '/').replace(/^\.\//, '');
  const slashIdx = cleanRel.lastIndexOf('/');
  const folder = slashIdx >= 0 ? cleanRel.slice(0, slashIdx) : 'Pasta local';
  const lower = fileName.trim().toLowerCase();

  const midiExt = MIDI_AUDIO_FORMATS.find((ext) => lower.endsWith(ext));
  if (midiExt) {
    try {
      const parsed = parseMidiFileRichBgm(bytes, fileName);
      if (!parsed || parsed.notes.length === 0) return null;
      const stem = fileName.replace(/\.(mid|midi)$/i, '').trim();
      const norm = stem.toLowerCase().replace(/[\s-]+/g, '_');
      const mappedTrack = (REPO_MIDI_TRACKS as readonly string[]).includes(norm)
        ? (norm as RepoMusicTrack)
        : null;
      const mappedJingle = (REPO_MIDI_JINGLES as readonly string[]).includes(norm)
        ? (norm as RepoMidiJingleId)
        : null;
      return {
        id: `local:midi:${cleanRel}`,
        kind: 'midi',
        origin: 'scanned_folder',
        fileName,
        folder,
        relativePath: cleanRel,
        ext: midiExt,
        title: parsed.name || stem,
        subtitle: `${parsed.bpm} BPM · ${parsed.notes.length} notas`,
        mappedTrack,
        mappedJingle,
        sampleCount: 0,
        bpm: parsed.bpm,
        durationSec: parsed.durationSec,
        rawBytes: bytes,
        midiBgm: parsed,
      };
    } catch {
      return null;
    }
  }

  const digitalExts: readonly DigitalOrArchiveFormatExt[] = [
    ...ALL_DIGITAL_AUDIO_FORMATS,
    ...EXTRA_AUDIO_ARCHIVE_FORMATS,
  ];
  const digitalExt = digitalExts.find((ext) => lower.endsWith(ext));
  if (!digitalExt) return null;

  try {
    const parsed = loadDigitalAudioPayload(bytes, fileName);
    const stem = fileName.replace(new RegExp(`(${digitalExt.replace('.', '\\.')})+$`, 'i'), '').trim() || fileName;
    const norm = normalizeDigitalAudioStem(fileName, digitalExt);
    const canonicalStem =
      (CANONICAL_AUDIO_STEMS as readonly string[]).find(
        (c) => norm === c || norm.endsWith(`_${c}`) || norm.startsWith(`${c}_`)
      ) ?? null;
    const resolvedFolder =
      folder === 'Pasta local' && digitalExt in DIGITAL_AUDIO_LEVEL_DIRS
        ? DIGITAL_AUDIO_LEVEL_DIRS[digitalExt as DigitalAudioFormatExt]
        : folder;
    const digitalEntry: RepoDigitalAssetEntry = {
      stem,
      normalizedStem: canonicalStem || norm,
      canonicalStem,
      aliases: canonicalStem && canonicalStem !== norm ? [canonicalStem, norm] : [norm],
      ext: digitalExt,
      folder: resolvedFolder,
      relativePath: cleanRel,
      fileName,
      ecosystem: parsed.ecosystem,
      rawByteLength: bytes.byteLength,
      rawBytes: bytes,
      parsed,
    };
    const trackSet = new Set<string>(REPO_MIDI_TRACKS);
    const jingleSet = new Set<string>(REPO_MIDI_JINGLES);
    const mappedTrack = canonicalStem && trackSet.has(canonicalStem) ? (canonicalStem as RepoMusicTrack) : null;
    const mappedJingle = canonicalStem && jingleSet.has(canonicalStem) ? (canonicalStem as RepoMidiJingleId) : null;
    const title =
      parsed.spcMeta?.songTitle ||
      parsed.sf2Meta?.bankName ||
      parsed.nsfMeta?.songName ||
      stem;
    const seq = parsed.sequenceMidi;

    return {
      id: `local:digital:${cleanRel}`,
      kind: 'digital',
      origin: 'scanned_folder',
      fileName,
      folder,
      relativePath: cleanRel,
      ext: digitalExt,
      title,
      subtitle: parsed.summary,
      mappedTrack,
      mappedJingle,
      sampleCount: parsed.samples.length,
      bpm: seq?.bpm ?? null,
      durationSec: seq?.durationSec ?? null,
      rawBytes: bytes,
      digitalEntry,
    };
  } catch {
    return null;
  }
}

export function getUnifiedAudioItemDownloadBytes(item: UnifiedAudioTestItem): Uint8Array | null {
  return item.rawBytes ?? item.midiEntry?.rawBytes ?? item.digitalEntry?.rawBytes ?? null;
}

export function formatSoundTestDuration(durationSec: number | null): string {
  if (durationSec === null || !Number.isFinite(durationSec) || durationSec <= 0) return '--:--';
  const total = Math.round(durationSec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
