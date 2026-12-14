/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  getRepositoryDefaultMidiBgm,
  getRepositoryDefaultMidiJingle,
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
      const repoJingle = repoJingleId ? getRepositoryDefaultMidiJingle(repoJingleId) : null;
      if (repoJingle && repoJingle.notes.length > 0) {
        return {
          entry,
          source: 'midi',
          bpm: repoJingle.bpm,
          durationSec: repoJingle.durationSec,
          noteCount: repoJingle.notes.length,
        };
      }
      return {
        entry,
        source: 'jingle',
        bpm: null,
        durationSec: null,
        noteCount: null,
      };
    }
    const repoMidi = getRepositoryDefaultMidiBgm(entry.track);
    if (repoMidi && repoMidi.notes.length > 0) {
      return {
        entry,
        source: 'midi',
        bpm: repoMidi.bpm,
        durationSec: repoMidi.durationSec,
        noteCount: repoMidi.notes.length,
      };
    }
    return {
      entry,
      source: 'chiptune',
      bpm: null,
      durationSec: null,
      noteCount: null,
    };
  });
}

export function formatSoundTestDuration(durationSec: number | null): string {
  if (durationSec === null || !Number.isFinite(durationSec) || durationSec <= 0) return '--:--';
  const total = Math.round(durationSec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
