/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { EnemyType, LevelTheme } from './types.ts';
import { getRepositoryDefaultMidiBgm } from './midiRepo.ts';

export interface CreditSection {
  title: string;
  entries: string[];
}

export interface CreditsJourneyBiome {
  theme: LevelTheme;
  label: string;
  skyTop: string;
  skyBottom: string;
  hillColor: string;
  hillAccent: string;
}

export interface CreditsMonsterEntry {
  type: EnemyType;
  name: string;
  subtitle: string;
}

export interface CreditsCelebrationPlayer {
  id: string;
  size: 'small' | 'super';
  scale: number;
  capOveralls: [number, number, number];
  shirtBoots: [number, number, number];
  xRatio: number;
  jumpPhase: number;
}

export type CreditsPhase = 'journey' | 'castle_arrival' | 'monsters' | 'fim';

export const CREDITS_CASTLE_NAME = 'WikiWorldWeb';
export const CREDITS_BANNER_TEXT = 'OBRIGADO!';
export const CREDITS_FINAL_WORD = 'Fim';

export const CREDITS_SECTIONS: CreditSection[] = [
  {
    title: 'Diretor Geral',
    entries: ['WazzimaGiygg', 'Natasha Ivanovich Legasov'],
  },
  {
    title: 'Direção de Mapa e área',
    entries: ['Collei "Grigory" Ludwig'],
  },
  {
    title: 'Diretor de programação',
    entries: ['Natasha Ivanovich Legasov'],
  },
  {
    title: 'Programador geral e sistemas',
    entries: ['Natasha Ivanovich Legasov'],
  },
  {
    title: 'Ferramentas de programação',
    entries: ['DeepSeek', 'Google AI Studio', 'Google DOCS'],
  },
  {
    title: 'Equipe de programação de background',
    entries: ['"Mafersão" Fantasma da Série 1100'],
  },
  {
    title: 'Equipe de informação',
    entries: ['Collei "Grigory" Ludwig', 'Natasha Ivanovich Legasov', '"RTG"'],
  },
  {
    title: 'Colaboração assistida',
    entries: [
      'Ecossistema WazzimaGiygg',
      'GESPAI (Gestão de Soluções e Projetos na Área da Informação)',
      'MASPIA (Manager in Solution and Projects in Information area)',
      'NukePhoenix Developer',
      'Quatro dois mil e um',
    ],
  },
  {
    title: 'Parcerias',
    entries: [
      'Ecossistema WazzimaGiygg',
      'GESPAI (Gestão de Soluções e Projetos na Área da Informação)',
      'MASPIA (Manager in Solution and Projects in Information area)',
      'NukePhoenix Developer',
      'Quatro dois mil e um',
      'WikiWorldWeb',
    ],
  },
  {
    title: 'Testadores beta',
    entries: ['99X', 'Corobeiniki'],
  },
  {
    title: 'Homenagem e tributo à',
    entries: [
      'Cida (2023)',
      'Geraldina Maria (2012)',
      'Hermelinda (2008)',
      'Iracema (2013)',
      'José Carlos (2009)',
      'Luciano (2024)',
      'Pedro (1987)',
      'Roberto (2026)',
    ],
  },
  {
    title: 'Agradecimentos ao principal patrocinador',
    entries: ['Pedro Henrique "WazzimaGiygg" Cardona Peres'],
  },
  {
    title: 'Agradecimentos à',
    entries: ['Você que jogou este jogo'],
  },
];

export const CREDITS_JOURNEY_BIOMES: CreditsJourneyBiome[] = [
  {
    theme: 'overworld',
    label: 'Campos Verdes',
    skyTop: '#4c88f8',
    skyBottom: '#8cc4ff',
    hillColor: '#00a800',
    hillAccent: '#58d838',
  },
  {
    theme: 'underground',
    label: 'Caverna Subterrânea',
    skyTop: '#060812',
    skyBottom: '#141a2e',
    hillColor: '#1b2642',
    hillAccent: '#2b3b62',
  },
  {
    theme: 'underwater',
    label: 'Fundo do Mar',
    skyTop: '#0b3878',
    skyBottom: '#1c6ac4',
    hillColor: '#12509c',
    hillAccent: '#2884d8',
  },
  {
    theme: 'ghost_house',
    label: 'Mansão Fantasma',
    skyTop: '#160d24',
    skyBottom: '#2d1c48',
    hillColor: '#221436',
    hillAccent: '#462c6e',
  },
  {
    theme: 'desert',
    label: 'Deserto Dourado',
    skyTop: '#e07a32',
    skyBottom: '#f8cb78',
    hillColor: '#d08828',
    hillAccent: '#f0b850',
  },
  {
    theme: 'snow',
    label: 'Terras Nevadas',
    skyTop: '#5694dc',
    skyBottom: '#cfe8ff',
    hillColor: '#98c4eb',
    hillAccent: '#eef7ff',
  },
  {
    theme: 'sky',
    label: 'Reino das Nuvens',
    skyTop: '#3282e8',
    skyBottom: '#b0dcff',
    hillColor: '#dceeff',
    hillAccent: '#ffffff',
  },
  {
    theme: 'forest',
    label: 'Floresta Encantada',
    skyTop: '#144428',
    skyBottom: '#34804a',
    hillColor: '#1b5a34',
    hillAccent: '#2e864c',
  },
  {
    theme: 'volcano',
    label: 'Império Vulcânico',
    skyTop: '#240808',
    skyBottom: '#7a1c12',
    hillColor: '#3c1412',
    hillAccent: '#b83814',
  },
  {
    theme: 'night',
    label: 'Noite Estrelada',
    skyTop: '#060a1e',
    skyBottom: '#162456',
    hillColor: '#111d42',
    hillAccent: '#284282',
  },
  {
    theme: 'sunset',
    label: 'Pôr-do-Sol',
    skyTop: '#4c1d52',
    skyBottom: '#f2784b',
    hillColor: '#3a1a3e',
    hillAccent: '#823456',
  },
  {
    theme: 'star_world',
    label: 'Star World',
    skyTop: '#110f3d',
    skyBottom: '#3c2a85',
    hillColor: '#262064',
    hillAccent: '#644ac2',
  },
  {
    theme: 'castle',
    label: 'Rota do Castelo',
    skyTop: '#16121a',
    skyBottom: '#3a2c38',
    hillColor: '#2c242e',
    hillAccent: '#524454',
  },
];

export const CREDITS_MONSTER_CAST: CreditsMonsterEntry[] = [
  { type: 'goomba', name: 'Goomba', subtitle: 'Patrulheiro clássico dos campos' },
  { type: 'para_goomba', name: 'Para-Goomba', subtitle: 'Goomba voador com asas' },
  { type: 'galoomba', name: 'Galoomba', subtitle: 'Criatura redonda arremessável' },
  { type: 'koopa', name: 'Koopa Troopa', subtitle: 'Tartaruga de casco verde' },
  { type: 'red_koopa', name: 'Koopa Vermelho', subtitle: 'Guardião atento das bordas' },
  { type: 'paratroopa', name: 'Koopa Paratroopa', subtitle: 'Koopa alado saltitante' },
  { type: 'koopatrol', name: 'Koopatrol', subtitle: 'Sentinela de elmo e armadura' },
  { type: 'shy_guy', name: 'Shy Guy', subtitle: 'Patrulheiro mascarado das fronteiras' },
  { type: 'piranha', name: 'Planta Piranha', subtitle: 'Emboscada nos canos' },
  { type: 'blooper', name: 'Blooper', subtitle: 'Lula veloz das profundezas' },
  { type: 'cheep_cheep', name: 'Cheep Cheep', subtitle: 'Peixe nadador dos mares' },
  { type: 'fast_cheep', name: 'Cheep Cheep Veloz', subtitle: 'Peixe dourado em alta velocidade' },
  { type: 'urchin', name: 'Urchin', subtitle: 'Ouriço espinhoso dos oceanos' },
  { type: 'torpedo_ted', name: 'Torpedo Ted', subtitle: 'Submarino teleguiado veloz' },
  { type: 'bullet_bill', name: 'Bullet Bill', subtitle: 'Projétil dos canhões de ferro' },
  { type: 'bob_omb', name: 'Bob-omb', subtitle: 'Bomba ambulante de pavio curto' },
  { type: 'boo', name: 'Boo', subtitle: 'Fantasma tímido das mansões' },
  { type: 'swoop', name: 'Swoop', subtitle: 'Morcego mergulhador das cavernas' },
  { type: 'dry_bones', name: 'Dry Bones', subtitle: 'Esqueleto imortal das fortalezas' },
  { type: 'hammer_bro', name: 'Hammer Bro', subtitle: 'Atirador de martelos' },
  { type: 'fire_bro', name: 'Fire Bro', subtitle: 'Lançador de bolas de fogo quicantes' },
  { type: 'boomerang_bro', name: 'Boomerang Bro', subtitle: 'Arremessador de bumerangues' },
  { type: 'sumo_bro', name: 'Sumo Bro', subtitle: 'Guerreiro sísmico de chamas duplas' },
  { type: 'spiny', name: 'Spiny', subtitle: 'Casco espinhoso invulnerável' },
  { type: 'buzzy_beetle', name: 'Buzzy Beetle', subtitle: 'Besouro resistente ao fogo' },
  { type: 'spike_top', name: 'Spike Top', subtitle: 'Besouro blindado com espinho' },
  { type: 'monty_mole', name: 'Monty Mole', subtitle: 'Toupeira saltadora de toca' },
  { type: 'pokey', name: 'Pokey', subtitle: 'Cacto gigante do deserto' },
  { type: 'wiggler', name: 'Wiggler', subtitle: 'Lagarta pacífica que se enfurece' },
  { type: 'lakitu', name: 'Lakitu', subtitle: 'Piloto das nuvens lançador de Spinys' },
  { type: 'chargin_chuck', name: "Chargin' Chuck", subtitle: 'Atacante blindado em investida' },
  { type: 'rex', name: 'Rex', subtitle: 'Dinossauro veloz de dois pisões' },
  { type: 'fuzzy', name: 'Fuzzy', subtitle: 'Criatura elétrica de órbita livre' },
  { type: 'chain_chomp', name: 'Chain Chomp', subtitle: 'Fera metálica presa à corrente' },
  { type: 'thwomp', name: 'Thwomp', subtitle: 'Bloco esmagador de pedra' },
  { type: 'magikoopa', name: 'Magikoopa', subtitle: 'Feiticeiro de magia geométrica' },
  { type: 'lava_bubble', name: 'Podoboo', subtitle: 'Esfera flamejante da lava' },
  { type: 'boom_boom', name: 'Boom Boom', subtitle: 'Mini-chefe giratório dos bastiões' },
  { type: 'bowser_jr', name: 'Bowser Jr.', subtitle: 'Príncipe Koopa do casco espinhoso' },
  { type: 'bowser', name: 'Bowser & Chronus', subtitle: 'Líderes supremos do Castelo Final' },
];

export const CREDITS_CELEBRATION_PLAYERS: CreditsCelebrationPlayer[] = [
  { id: 'p-red-sm', size: 'small', scale: 1.4, capOveralls: [216, 40, 0], shirtBoots: [106, 70, 0], xRatio: 0.08, jumpPhase: 0.2 },
  { id: 'p-green-lg', size: 'super', scale: 2.3, capOveralls: [0, 168, 0], shirtBoots: [24, 96, 24], xRatio: 0.16, jumpPhase: 1.1 },
  { id: 'p-blue-md', size: 'super', scale: 1.65, capOveralls: [32, 112, 232], shirtBoots: [16, 48, 128], xRatio: 0.24, jumpPhase: 2.0 },
  { id: 'p-yellow-sm', size: 'small', scale: 1.2, capOveralls: [248, 196, 24], shirtBoots: [136, 84, 0], xRatio: 0.32, jumpPhase: 2.8 },
  { id: 'p-pink-lg', size: 'super', scale: 2.55, capOveralls: [232, 64, 152], shirtBoots: [136, 24, 88], xRatio: 0.70, jumpPhase: 0.6 },
  { id: 'p-cyan-md', size: 'small', scale: 1.85, capOveralls: [32, 200, 224], shirtBoots: [16, 92, 120], xRatio: 0.78, jumpPhase: 1.7 },
  { id: 'p-purple-sm', size: 'small', scale: 1.35, capOveralls: [152, 64, 224], shirtBoots: [72, 24, 120], xRatio: 0.86, jumpPhase: 2.4 },
  { id: 'p-orange-lg', size: 'super', scale: 2.1, capOveralls: [240, 112, 16], shirtBoots: [120, 44, 0], xRatio: 0.93, jumpPhase: 3.3 },
];

export interface CreditsTimingConfig {
  journeyDurationSec: number;
  castleArrivalDurationSec: number;
  monsterStepSec: number;
  monstersDurationSec: number;
  totalDurationSec: number;
  targetMidiDurationSec: number | null;
}

export const DEFAULT_CREDITS_FALLBACK_DURATION_SEC =
  38 + 9 + CREDITS_MONSTER_CAST.length * 1.4;

const FALLBACK_TIMING_CONFIG: CreditsTimingConfig = {
  journeyDurationSec: 38,
  castleArrivalDurationSec: 9,
  monsterStepSec: 1.4,
  monstersDurationSec: CREDITS_MONSTER_CAST.length * 1.4,
  totalDurationSec: DEFAULT_CREDITS_FALLBACK_DURATION_SEC,
  targetMidiDurationSec: null,
};

export function getCreditsTimingForDuration(
  midiDurationSec?: number | null
): CreditsTimingConfig {
  if (
    typeof midiDurationSec !== 'number' ||
    !Number.isFinite(midiDurationSec) ||
    midiDurationSec <= 0
  ) {
    return { ...FALLBACK_TIMING_CONFIG };
  }

  const monsterCount = Math.max(1, CREDITS_MONSTER_CAST.length);
  // Reserve a brief outro cadence window so the final "Fim" screen lands right as credits.mid resolves.
  const finaleReserveSec = Math.min(3.5, Math.max(0.5, midiDurationSec * 0.025));
  const usableSec = Math.max(6, midiDurationSec - finaleReserveSec);

  if (usableSec < 45) {
    const monstersDurationSec = Math.round(usableSec * (28 / 75) * 100) / 100;
    const castleArrivalDurationSec = Math.round(usableSec * (9 / 75) * 100) / 100;
    const journeyDurationSec = Math.max(
      1,
      Math.round((usableSec - monstersDurationSec - castleArrivalDurationSec) * 100) / 100
    );
    const monsterStepSec = monstersDurationSec / monsterCount;
    return {
      journeyDurationSec,
      castleArrivalDurationSec,
      monsterStepSec,
      monstersDurationSec,
      totalDurationSec: Math.round((journeyDurationSec + castleArrivalDurationSec + monstersDurationSec) * 100) / 100,
      targetMidiDurationSec: midiDurationSec,
    };
  }

  // Keep monster step in (0.75, 1.48] so each monster gets ~1.25-1.45s while preserving readable pacing.
  const rawStep = (usableSec * 0.21) / monsterCount;
  const monsterStepSec = Math.round(Math.min(1.48, Math.max(0.95, rawStep)) * 100) / 100;
  const monstersDurationSec = Math.round(monsterCount * monsterStepSec * 100) / 100;
  const remaining = Math.max(2, usableSec - monstersDurationSec);
  const castleArrivalDurationSec = Math.round(remaining * 0.15 * 100) / 100;
  const journeyDurationSec = Math.round((remaining - castleArrivalDurationSec) * 100) / 100;
  const totalDurationSec =
    Math.round((journeyDurationSec + castleArrivalDurationSec + monstersDurationSec) * 100) / 100;

  return {
    journeyDurationSec,
    castleArrivalDurationSec,
    monsterStepSec,
    monstersDurationSec,
    totalDurationSec,
    targetMidiDurationSec: midiDurationSec,
  };
}

export function getCreditsTiming(): CreditsTimingConfig {
  const creditsMidi = getRepositoryDefaultMidiBgm('credits');
  return getCreditsTimingForDuration(creditsMidi?.durationSec ?? null);
}

export const CREDITS_TIMING: CreditsTimingConfig = getCreditsTiming();

export function resolveCreditsPhase(
  elapsedSec: number,
  timing: CreditsTimingConfig = getCreditsTiming()
): {
  phase: CreditsPhase;
  phaseElapsedSec: number;
  journeyProgress: number;
  biomeIndex: number;
  monsterIndex: number;
} {
  const t = Math.max(0, elapsedSec);
  const jDur = timing.journeyDurationSec;
  const cDur = timing.castleArrivalDurationSec;
  const mDur = timing.monstersDurationSec;

  if (t < jDur) {
    const progress = jDur > 0 ? t / jDur : 1;
    const biomeIndex = Math.min(
      CREDITS_JOURNEY_BIOMES.length - 1,
      Math.floor(progress * CREDITS_JOURNEY_BIOMES.length)
    );
    return {
      phase: 'journey',
      phaseElapsedSec: t,
      journeyProgress: progress,
      biomeIndex,
      monsterIndex: 0,
    };
  }

  if (t < jDur + cDur) {
    return {
      phase: 'castle_arrival',
      phaseElapsedSec: t - jDur,
      journeyProgress: 1,
      biomeIndex: CREDITS_JOURNEY_BIOMES.length - 1,
      monsterIndex: 0,
    };
  }

  if (t < jDur + cDur + mDur) {
    const mElapsed = t - (jDur + cDur);
    const monsterIndex = Math.min(
      CREDITS_MONSTER_CAST.length - 1,
      Math.floor(mElapsed / Math.max(0.05, timing.monsterStepSec))
    );
    return {
      phase: 'monsters',
      phaseElapsedSec: mElapsed,
      journeyProgress: 1,
      biomeIndex: CREDITS_JOURNEY_BIOMES.length - 1,
      monsterIndex,
    };
  }

  return {
    phase: 'fim',
    phaseElapsedSec: t - (jDur + cDur + mDur),
    journeyProgress: 1,
    biomeIndex: CREDITS_JOURNEY_BIOMES.length - 1,
    monsterIndex: CREDITS_MONSTER_CAST.length - 1,
  };
}
